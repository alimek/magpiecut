import type {
  ClipId,
  Cut,
  DesktopApi,
  DesktopError,
  ExportOptions,
  FilmUse,
  FrameRate,
  JobEvent,
  JobId,
  MusicSource,
  ProjectId,
  Tool,
  ToolBlock,
} from "@magpiecut/core";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { JobStage } from "../i18n/types.ts";
import { createLiveValue } from "./live-value.ts";

export interface ActiveJob {
  readonly jobId: JobId;
  readonly kind: JobEvent["kind"];
  readonly stage: JobStage;
  readonly startedAt: number;
  readonly projectId: ProjectId | null;
}

export interface JobProgress {
  readonly stage: JobStage;
  readonly done: number;
  readonly total: number;
}

export interface ExportedResult {
  readonly folderId: string;
  readonly folderPath: string;
  readonly files: ReadonlyArray<string>;
  readonly use: FilmUse;
}

export interface JobSource {
  readonly projectId: ProjectId;
  /** Missing for a job about the film itself, not about one version of it. */
  readonly version?: number;
}

export type EndedJob = Extract<JobEvent, { _tag: "Completed" | "Cancelled" | "Failed" }>;

export type ToolIssue = { readonly tool: Tool; readonly reason: ToolBlock };
export interface UseJobsOptions {
  readonly api: DesktopApi;

  /** `from` is the film and the version the job started from, once they are known. */
  readonly onCutReady: (
    cut: Cut,
    kind: JobEvent["kind"],
    from: JobSource | null,
    frameRate?: FrameRate,
  ) => void;
  readonly onPrepareEnded: (projectId: ProjectId | null) => void;
  readonly onEnded: (event: EndedJob) => void;
  readonly onError: (code: DesktopError) => void;
}

export function useJobs({ api, onCutReady, onPrepareEnded, onEnded, onError }: UseJobsOptions) {
  const [music, setMusic] = useState<{
    projectId: ProjectId;
    description: string;
    provider: MusicSource;
    jobId?: JobId;
    error?: DesktopError;
  } | null>(null);
  const musicSource = useRef<JobSource | null>(null);
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);
  const [progress] = useState(() => createLiveValue<JobProgress | null>(null));
  const [exportedResult, setExportedResult] = useState<ExportedResult | null>(null);
  const [skipped, setSkipped] = useState<ReadonlyMap<string, ToolIssue>>(new Map());
  const jobSourceRef = useRef<Map<JobId, JobSource>>(new Map());

  /** The project comes with the reply to a start, which can arrive after the first progress. */
  const trackJob = useCallback(
    (
      jobId: JobId,
      kind: JobEvent["kind"],
      { stage, done, total }: JobProgress,
      projectId: ProjectId | null,
      version?: number,
    ) => {
      if (projectId && !jobSourceRef.current.has(jobId)) {
        jobSourceRef.current.set(jobId, {
          projectId,
          ...(version !== undefined && { version }),
        });
      }
      progress.set({ stage, done, total });
      setActiveJob((prev) => {
        const same = prev?.jobId === jobId ? prev : null;
        const project = projectId ?? same?.projectId ?? null;
        return same?.stage === stage && same.projectId === project
          ? same
          : { jobId, kind, stage, startedAt: same?.startedAt ?? Date.now(), projectId: project };
      });
    },
    [progress],
  );

  const handleEvent = useEffectEvent((event: JobEvent) => {
    if (event.kind === "chat") {
      return;
    }
    if (event.kind === "createMusic") {
      if (event._tag === "CutReady") {
        onCutReady(event.cut, event.kind, musicSource.current);
      } else if (
        event._tag === "Completed" ||
        event._tag === "Failed" ||
        event._tag === "Cancelled"
      ) {
        musicSource.current = null;
        setMusic((old) => (old && event._tag === "Failed" ? { ...old, error: event.error } : null));
      }
      return;
    }
    const source = jobSourceRef.current.get(event.jobId) ?? null;
    const projectId = source?.projectId ?? null;
    switch (event._tag) {
      case "Chat":
        break;
      case "Progress":
        progress.set(event);
        break;
      case "CutReady":
        if (event.pictureSkipped) {
          const issue = event.pictureSkipped;
          setSkipped((old) => new Map(old).set(event.cut.id, issue));
        }
        onCutReady(event.cut, event.kind, source, event.frameRate);
        break;
      case "Exported":
        setExportedResult({
          folderId: event.folderId,
          folderPath: event.folderPath,
          files: event.files,
          use: event.use,
        });
        break;
      case "Completed":
      case "Cancelled":
      case "Failed":
        jobSourceRef.current.delete(event.jobId);
        setActiveJob(null);
        // What was downloaded before a stop or a bad file is there to be shown.
        if (event.kind === "prepare") {
          onPrepareEnded(projectId);
        }
        onEnded(event);
        break;
    }
  });
  useEffect(() => api.onJobEvent((event) => handleEvent(event)), [api]);

  const makePicture = async (
    projectId: ProjectId,
    version: number,
    tool: Tool,
    picture: { shotId: ClipId; description: string } | null,
  ) => {
    const reply = await api.makePicture(projectId, version, tool, picture);
    if (reply._tag !== "Ok") {
      return onError(reply.error);
    }
    trackJob(reply.value, "pictures", { stage: "drawing", done: 0, total: 1 }, projectId, version);
  };

  const startPrepare = useCallback(
    async (projectId: ProjectId, version: number) => {
      const reply = await api.prepareMedia(projectId, version);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "prepare", { stage: "downloading", done: 0, total: 1 }, projectId);
      return true;
    },
    [api, trackJob, onError],
  );

  const startVoiceOver = useCallback(
    async (
      projectId: ProjectId,
      version: number,
      voiceId: string,
      corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
    ) => {
      const reply = await api.recordVoiceOver(projectId, version, voiceId, corrections);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(
        reply.value,
        "voice",
        { stage: "recording", done: 0, total: Math.max(1, corrections.length) },
        projectId,
        version,
      );
      return true;
    },
    [api, trackJob, onError],
  );

  async function createMusic(
    projectId: ProjectId,
    version: number,
    provider: MusicSource,
    description: string,
  ) {
    if (musicSource.current) {
      return;
    }
    const source = { projectId, version };
    musicSource.current = source;
    setMusic({ projectId, provider, description });
    const result = await api.createMusic(projectId, version, provider, description);
    // A fast failure can arrive before the reply to the start.
    if (musicSource.current !== source) {
      return;
    }
    if (result._tag === "Error") {
      musicSource.current = null;
      setMusic({ projectId, provider, description, error: result.error });
      return;
    }
    setMusic({ projectId, provider, description, jobId: result.value });
  }

  const startPickMusic = useCallback(
    async (projectId: ProjectId, version: number) => {
      const reply = await api.pickMusic(projectId, version);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      if (reply.value) {
        trackJob(reply.value, "music", { stage: "music", done: 0, total: 1 }, projectId, version);
      }
      return true;
    },
    [api, trackJob, onError],
  );

  const startExport = useCallback(
    async (projectId: ProjectId, version: number, options: ExportOptions) => {
      const reply = await api.exportCut(projectId, version, options);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "export", { stage: "copying", done: 0, total: 1 }, projectId);
      return true;
    },
    [api, trackJob, onError],
  );

  const cancelJob = useCallback(async () => {
    if (!activeJob) {
      return;
    }
    await api.cancelJob(activeJob.jobId);
  }, [api, activeJob]);

  const clearExportedResult = useCallback(() => {
    setExportedResult(null);
  }, []);

  return {
    activeJob,
    progress,
    trackJob,
    exportedResult,
    makePicture,
    skipped,
    startPrepare,
    startVoiceOver,
    startPickMusic,
    music,
    createMusic,
    startExport,
    cancelJob,
    clearExportedResult,
  };
}
