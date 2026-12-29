import { ToolFailed, toolFailureReason } from "@magpiecut/ai";
import { randomUUID } from "node:crypto";
import { DesktopError, JobEvent } from "@magpiecut/core";

import { recordError } from "./error-log";
import { Cause, Effect, Exit, Fiber, Option, Schema } from "effect";

export function failure(cause: Cause.Cause<unknown>): DesktopError {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause));
  if (Schema.is(ToolFailed)(error) && error.serverError) {
    return error.serverError;
  }
  const code = typeof error === "object" && error !== null && "_tag" in error ? error._tag : error;
  return Schema.is(DesktopError)(code) ? code : "Unexpected";
}
type Progress = Extract<JobEvent, { _tag: "Progress" }>;
export type Report = (stage: Progress["stage"], done: number, total: number) => void;
type DataEvent = Extract<JobEvent, { _tag: "Chat" | "CutReady" | "Exported" }>;
type Payload<T> = T extends DataEvent ? Omit<T, "jobId" | "kind"> : never;
export type Publish = (event: Payload<DataEvent>) => void;
export function jobs(
  send: (event: JobEvent) => void,
  updates: { installing: () => boolean; setBusy: (busy: boolean) => void },
) {
  const active = new Map<string, Fiber.Fiber<void, unknown>>();
  // Music can wait for the network alongside one foreground job.
  let musicJob: string | undefined;
  // Once an atomic project save starts it must finish. A late Cancel must never announce
  // a rollback after the file has already been replaced.
  const committing = new Set<string>();
  const start = (
    kind: JobEvent["kind"],
    work: (
      report: Report,
      publish: Publish,
      beginCommit: () => void,
    ) => Effect.Effect<void, unknown>,
  ) =>
    Effect.gen(function* () {
      const music = kind === "createMusic";
      const occupied = music ? !!musicJob : active.size > (musicJob ? 1 : 0);
      if (occupied || updates.installing()) {
        return yield* Effect.fail("Busy" as const);
      }
      const jobId = randomUUID();
      const publish = (event: Payload<DataEvent> | Omit<Progress, "jobId" | "kind">) => {
        if (active.has(jobId)) {
          send({ ...event, jobId, kind });
        }
      };
      const report: Report = (stage, done, total) =>
        publish({ _tag: "Progress", stage, done, total });
      const fiber = Effect.runFork(
        Effect.yieldNow.pipe(
          Effect.andThen(() =>
            work(report, publish, () => {
              committing.add(jobId);
            }),
          ),
        ),
      );
      active.set(jobId, fiber);
      if (music) {
        musicJob = jobId;
      }
      updates.setBusy(true);
      fiber.addObserver((exit) => {
        committing.delete(jobId);
        active.delete(jobId);
        if (music) {
          musicJob = undefined;
        }
        updates.setBusy(active.size > 0);
        if (Exit.isSuccess(exit)) {
          send({ _tag: "Completed", jobId, kind });
        } else if (Cause.hasInterrupts(exit.cause)) {
          send({ _tag: "Cancelled", jobId, kind });
        } else {
          recordError(kind, Cause.squash(exit.cause));
          const detail = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
          const fields = typeof detail === "object" && detail !== null ? detail : {};
          const event = { _tag: "Failed" as const, jobId, kind, error: failure(exit.cause) };
          const message =
            event.error === "ToolFailed" &&
            "message" in fields &&
            typeof fields.message === "string"
              ? fields.message
              : "";
          const reason = toolFailureReason(message);
          const extras = {
            ...(reason && { reason }),
            ...event,
            ...("lineId" in fields && { lineId: fields.lineId }),
            ...("tool" in fields && { tool: fields.tool }),
            ...("reason" in fields && { reason: fields.reason }),
            ...("filenames" in fields && { filenames: fields.filenames }),
            ...("items" in fields &&
              Array.isArray(fields.items) && {
                assetIds: fields.items.map((item: unknown) =>
                  typeof item === "object" && item !== null && "assetId" in item
                    ? item.assetId
                    : null,
                ),
              }),
          };
          send(Schema.is(JobEvent)(extras) ? extras : event);
        }
      });
      return jobId;
    });
  return {
    start,
    cancel: (id: string) =>
      Effect.suspend(() => {
        const job = active.get(id);
        return job && !committing.has(id) ? Fiber.interrupt(job) : Effect.void;
      }),
    stop: () =>
      Effect.forEach(
        [...active],
        ([id, job]) =>
          committing.has(id) ? Fiber.await(job).pipe(Effect.asVoid) : Fiber.interrupt(job),
        { discard: true },
      ),
  };
}
