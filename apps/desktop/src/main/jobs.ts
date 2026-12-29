import { randomUUID } from "node:crypto";
import { DesktopError } from "@magpiecut/core";
import type { JobEvent } from "@magpiecut/core";
import { Cause, Effect, Exit, Fiber, Option, Schema } from "effect";

export function failure(cause: Cause.Cause<unknown>): DesktopError {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause));
  const code = typeof error === "object" && error !== null && "_tag" in error ? error._tag : error;
  return Schema.is(DesktopError)(code) ? code : "Unexpected";
}
type Progress = Extract<JobEvent, { _tag: "Progress" }>;
export type Report = (stage: Progress["stage"], done: number, total: number) => void;
type DataEvent = Extract<JobEvent, { _tag: "CutReady" | "Described" | "Exported" }>;
type Payload<T> = T extends DataEvent ? Omit<T, "jobId" | "kind"> : never;
export type Publish = (event: Payload<DataEvent>) => void;
export function jobs(send: (event: JobEvent) => void) {
  const active = new Map<string, Fiber.Fiber<void, unknown>>();
  const start = (
    kind: JobEvent["kind"],
    work: (report: Report, publish: Publish) => Effect.Effect<void, unknown>,
  ) =>
    Effect.gen(function* () {
      if (active.size) {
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
        Effect.yieldNow.pipe(Effect.andThen(() => work(report, publish))),
      );
      active.set(jobId, fiber);
      fiber.addObserver((exit) => {
        active.delete(jobId);
        if (Exit.isSuccess(exit)) {
          send({ _tag: "Completed", jobId, kind });
        } else if (Cause.hasInterrupts(exit.cause)) {
          send({ _tag: "Cancelled", jobId, kind });
        } else {
          send({ _tag: "Failed", jobId, kind, error: failure(exit.cause) });
        }
      });
      return jobId;
    });
  return {
    start,
    busy: () => active.size > 0,
    cancel: (id: string) =>
      Effect.suspend(() => {
        const job = active.get(id);
        return job ? Fiber.interrupt(job) : Effect.void;
      }),
    stop: () => Fiber.interruptAll([...active.values()]),
  };
}
