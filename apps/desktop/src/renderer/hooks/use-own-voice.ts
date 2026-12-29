import { RECORDING_TYPE } from "@magpiecut/core";
import type { ClipId, DesktopApi, DesktopError, JobEvent, JobId, ProjectId } from "@magpiecut/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EndedJob } from "./use-jobs.ts";

type FailureReason = NonNullable<Extract<JobEvent, { _tag: "Failed" }>["reason"]>;

/** Why nothing was recorded for the line. The recording it had stays. */
export type VoiceRejection = FailureReason | "noMicrophone";

export type OwnVoiceStep =
  /** Before the first recording, because macOS asks once and remembers a no. */
  | { readonly _tag: "AskingMicrophone" }
  | { readonly _tag: "MicrophoneDenied" }
  | { readonly _tag: "Starting" }
  | { readonly _tag: "Recording"; readonly startedAt: number }
  | { readonly _tag: "Saving" }
  /** The recording is kept until the user saves it or lets it go. */
  | { readonly _tag: "NotSaved"; readonly error: DesktopError }
  | { readonly _tag: "Rejected"; readonly reason: VoiceRejection | null };

export interface OwnVoiceLine {
  readonly projectId: ProjectId;
  readonly version: number;
  readonly lineId: ClipId;
  /** Changed words that aren't in the film yet. The recording brings them in. */
  readonly text: string | null;
  readonly step: OwnVoiceStep;
}

export type VoiceTarget = Pick<OwnVoiceLine, "projectId" | "version" | "lineId" | "text">;

interface UseOwnVoiceOptions {
  readonly api: DesktopApi;
  /** The same line in the version on screen, which can be newer than when recording began. */
  readonly findLine: (projectId: ProjectId, lineId: ClipId) => VoiceTarget | null;
  readonly onStarted: (jobId: JobId, target: VoiceTarget) => void;
  readonly onError: (error: DesktopError) => void;
  /** False when the user can't see the lines, so a problem has to be told elsewhere too. */
  readonly isShown: (projectId: ProjectId) => boolean;
}

/** A line can last 5 minutes. Stopping just before keeps a long recording. */
const LONGEST_RECORDING_MS = 299_000;

const isRejected = (error: DesktopError) =>
  error === "VoiceFileUnusable" || error === "VoiceLineRejected";

/** Records one line at a time, or takes a file for it. What the user sees is in `line.step`. */
export function useOwnVoice({ api, findLine, onStarted, onError, isShown }: UseOwnVoiceOptions) {
  const [line, setLine] = useState<OwnVoiceLine | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const take = useRef<Uint8Array | null>(null);
  /** Changes when the user gives up, so that a late answer about the microphone is ignored. */
  const attempt = useRef(0);
  /** The job that saves, and the last one that ended: it can end before we know its ID. */
  const job = useRef<JobId | null>(null);
  const waitingForJob = useRef(false);
  const ended = useRef<EndedJob | null>(null);
  const latest = useRef({ findLine, isShown, line });
  useEffect(() => {
    latest.current = { findLine, isShown, line };
  }, [findLine, isShown, line]);

  /** True when the line says what happened. */
  const settle = useCallback((event: EndedJob, target: VoiceTarget): boolean => {
    job.current = null;
    if (event._tag === "Failed" && isRejected(event.error)) {
      take.current = null;
      setLine({ ...target, step: { _tag: "Rejected", reason: event.reason ?? null } });
      return latest.current.isShown(target.projectId);
    }
    if (event._tag === "Failed" && take.current) {
      setLine({ ...target, step: { _tag: "NotSaved", error: event.error } });
      return latest.current.isShown(target.projectId);
    }
    take.current = null;
    setLine(null);
    return false;
  }, []);

  const follow = useCallback(
    (jobId: JobId, target: VoiceTarget) => {
      const over = ended.current;
      if (over?.jobId !== jobId) {
        job.current = jobId;
        onStarted(jobId, target);
      } else if (!settle(over, target) && over._tag === "Failed") {
        onError(over.error);
      }
    },
    [onStarted, onError, settle],
  );

  const save = useCallback(
    async (target: VoiceTarget, bytes: Uint8Array) => {
      take.current = bytes;
      const now = latest.current.findLine(target.projectId, target.lineId) ?? target;
      setLine({ ...now, step: { _tag: "Saving" } });
      const { projectId, version, lineId, text } = now;
      const reply = await api.recordVoiceLine(projectId, version, lineId, bytes, text);
      if (reply._tag === "Ok") {
        follow(reply.value, now);
        return;
      }
      setLine({ ...now, step: { _tag: "NotSaved", error: reply.error } });
      if (!latest.current.isShown(projectId)) {
        onError(reply.error);
      }
    },
    [api, follow, onError],
  );

  const start = useCallback(
    async (target: VoiceTarget) => {
      attempt.current += 1;
      const mine = attempt.current;
      setLine({ ...target, step: { _tag: "Starting" } });
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const release = () => stream.getTracks().forEach((track) => track.stop());
        if (attempt.current !== mine) {
          release();
          return;
        }
        const made = new MediaRecorder(stream, { mimeType: RECORDING_TYPE });
        const parts: Array<Blob> = [];
        const limit = setTimeout(() => made.stop(), LONGEST_RECORDING_MS);
        made.addEventListener("dataavailable", ({ data }) => parts.push(data));
        // Also when the microphone is unplugged: what was said until then is worth keeping.
        made.addEventListener("stop", () => {
          clearTimeout(limit);
          release();
          recorder.current = null;
          if (attempt.current === mine) {
            void new Blob(parts)
              .arrayBuffer()
              .then((data) =>
                data.byteLength > 0
                  ? save(target, new Uint8Array(data))
                  : setLine({ ...target, step: { _tag: "Rejected", reason: "nothingSpoken" } }),
              );
          }
        });
        made.start();
        recorder.current = made;
        setLine({ ...target, step: { _tag: "Recording", startedAt: Date.now() } });
      } catch (error) {
        if (attempt.current === mine) {
          const denied = error instanceof DOMException && error.name === "NotAllowedError";
          setLine({
            ...target,
            step: denied
              ? { _tag: "MicrophoneDenied" }
              : { _tag: "Rejected", reason: "noMicrophone" },
          });
        }
      }
    },
    [save],
  );

  const record = useCallback(
    async (target: VoiceTarget) => {
      const reply = await api.microphoneAccess();
      if (reply._tag !== "Ok") {
        onError(reply.error);
      } else if (reply.value === "granted") {
        await start(target);
      } else {
        const denied = reply.value === "denied";
        setLine({ ...target, step: { _tag: denied ? "MicrophoneDenied" : "AskingMicrophone" } });
      }
    },
    [api, start, onError],
  );

  const stop = useCallback(() => recorder.current?.stop(), []);

  const discard = useCallback(() => {
    attempt.current += 1;
    take.current = null;
    recorder.current?.stop();
    setLine(null);
  }, []);

  /** Leaving the lines ends a recording and keeps it. A question nobody answered goes away. */
  const leave = useCallback(() => {
    const step = latest.current.line?.step._tag;
    if (step === "Recording") {
      recorder.current?.stop();
    } else if (step !== "Saving" && step !== "NotSaved") {
      attempt.current += 1;
      setLine(null);
    }
  }, []);

  /** True when the user doesn't have to be told about the end of this job any more. */
  const handleEnd = useCallback(
    (event: EndedJob): boolean => {
      ended.current = event;
      const { line: current } = latest.current;
      if (event.jobId === job.current && current) {
        return settle(event, current);
      }
      // Only our own jobs fail like this. `follow` tells the user once it knows the job.
      return (
        waitingForJob.current && event._tag === "Failed" && event.error === "VoiceFileUnusable"
      );
    },
    [settle],
  );

  const importFile = useCallback(
    async (target: VoiceTarget) => {
      take.current = null;
      waitingForJob.current = true;
      const { projectId, version, lineId, text } = target;
      const reply = await api.importVoiceLine(projectId, version, lineId, text);
      waitingForJob.current = false;
      if (reply._tag !== "Ok") {
        onError(reply.error);
      } else if (reply.value !== null) {
        setLine({ ...target, step: { _tag: "Saving" } });
        follow(reply.value, target);
      }
    },
    [api, follow, onError],
  );

  const retry = useCallback(() => {
    const { line: current } = latest.current;
    if (current && take.current) {
      void save(current, take.current);
    }
  }, [save]);

  const openSettings = useCallback(() => void api.openMicrophoneSettings(), [api]);

  // The user comes back from System Settings, where they may have allowed the microphone.
  const denied = line?.step._tag === "MicrophoneDenied";
  useEffect(() => {
    if (!denied) {
      return;
    }
    const check = () =>
      void api.microphoneAccess().then((reply) => {
        if (reply._tag === "Ok" && reply.value === "granted") {
          setLine((current) => (current?.step._tag === "MicrophoneDenied" ? null : current));
        }
      });
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [api, denied]);

  return {
    line,
    /** A recording that would be lost now. */
    unsaved:
      line?.step._tag === "Recording" ||
      line?.step._tag === "Saving" ||
      line?.step._tag === "NotSaved",
    record,
    start,
    stop,
    discard,
    leave,
    retry,
    importFile,
    openSettings,
    handleEnd,
  };
}

export type OwnVoice = ReturnType<typeof useOwnVoice>;
