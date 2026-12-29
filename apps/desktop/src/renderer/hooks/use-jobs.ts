import type {
  AssetDescription,
  AssetId,
  ClipId,
  Cut,
  DescriptionQuality,
  DesktopApi,
  DesktopError,
  ExportOptions,
  FilmUse,
  FrameRate,
  JobEvent,
  JobId,
  ProjectId,
  Tool,
  ToolBlock,
} from "@magpiecut/core";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Language } from "../i18n/index.ts";
import type { JobStage } from "../i18n/types.ts";
import { blockedCorrection } from "../rules/tool-rules.ts";
import { correctionDraft } from "./correction-draft.ts";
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
export type Correction = {
  readonly text: string;
  readonly tool: Tool | null;
  readonly error?: DesktopError | "cancelled";
  readonly pause?: ToolIssue;
};

export interface UseJobsOptions {
  readonly api: DesktopApi;
  readonly onDescribed: (description: AssetDescription) => void;
  /** `from` is the film and the version the job started from, once they are known. */
  readonly onCutReady: (
    cut: Cut,
    kind: JobEvent["kind"],
    from: JobSource | null,
    frameRate?: FrameRate,
  ) => void;
  readonly onPrepareCompleted: (projectId: ProjectId | null) => void;
  readonly onEnded: (event: EndedJob) => void;
  readonly onError: (code: DesktopError) => void;
}

export function useJobs({
  api,
  onDescribed,
  onCutReady,
  onPrepareCompleted,
  onEnded,
  onError,
}: UseJobsOptions) {
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);
  const [progress] = useState(() => createLiveValue<JobProgress | null>(null));
  const [changesByCutId, setChangesByCutId] = useState<Map<string, ReadonlyArray<string>>>(
    () => new Map(),
  );
  const [exportedResult, setExportedResult] = useState<ExportedResult | null>(null);
  const [corrections, setCorrections] = useState<ReadonlyMap<string, Correction>>(new Map());
  const [skipped, setSkipped] = useState<ReadonlyMap<string, ToolIssue>>(new Map());
  const pending = useRef<{ cut: Cut; request: Correction } | null>(null);
  const updateCorrection = useCallback((id: string, request: Correction | null) => {
    setCorrections((old) => {
      const next = new Map(old);
      if (request) {
        next.set(id, request);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);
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
    const source = jobSourceRef.current.get(event.jobId) ?? null;
    const projectId = source?.projectId ?? null;
    switch (event._tag) {
      case "Chat":
        break;
      case "Progress":
        progress.set(event);
        break;
      case "Described":
        onDescribed(event.description);
        break;
      case "CutReady":
        if (event.pictureSkipped) {
          const issue = event.pictureSkipped;
          setSkipped((old) => new Map(old).set(event.cut.id, issue));
        }
        if (event.kind === "revise" && pending.current) {
          updateCorrection(pending.current.cut.id, null);
          correctionDraft(pending.current.cut).clearRequest();
          pending.current = null;
        }
        if (source?.version !== event.cut.version) {
          setChangesByCutId((prev) => {
            const next = new Map(prev);
            next.set(event.cut.id, event.changes);
            return next;
          });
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
        jobSourceRef.current.delete(event.jobId);
        setActiveJob(null);
        if (event.kind === "prepare") {
          onPrepareCompleted(projectId);
        }
        onEnded(event);
        break;
      case "Cancelled":
      case "Failed":
        if (event.kind === "revise" && pending.current) {
          const { cut, request } = pending.current;
          const pause =
            event._tag === "Failed" &&
            event.tool &&
            (event.reason === "signedOut" || event.reason === "limitReached")
              ? { tool: event.tool, reason: event.reason }
              : undefined;
          if (pause) {
            correctionDraft(cut).restore(request.text);
          }
          updateCorrection(cut.id, {
            ...request,
            error: event._tag === "Cancelled" ? "cancelled" : event.error,
            ...(pause && { pause }),
          });
          pending.current = null;
        }
        jobSourceRef.current.delete(event.jobId);
        setActiveJob(null);
        onEnded(event);
        break;
    }
  });
  useEffect(() => api.onJobEvent((event) => handleEvent(event)), [api]);

  const startDescribe = useCallback(
    async (
      assetIds: ReadonlyArray<AssetId>,
      quality: DescriptionQuality,
      language: Language,
      downloads: ReadonlyArray<AssetId>,
      projectId: ProjectId | null = null,
    ) => {
      const reply = await api.describe(assetIds, quality, language, downloads);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(
        reply.value,
        "describe",
        { stage: "describing", done: 0, total: assetIds.length },
        projectId,
      );
      return true;
    },
    [api, trackJob, onError],
  );

  const startPlan = useCallback(
    async (projectId: ProjectId) => {
      const reply = await api.planCut(projectId);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "plan", { stage: "planning", done: 0, total: 0 }, projectId);
      return true;
    },
    [api, trackJob, onError],
  );

  const startRevise = async (projectId: ProjectId, cut: Cut, text: string, tool: Tool | null) => {
    if (pending.current) {
      return;
    }
    const request = { text, tool };
    correctionDraft(cut).submit(text);
    pending.current = { cut, request };
    updateCorrection(cut.id, request);
    const fail = async (error: NonNullable<Correction["error"]>) => {
      const tools = error === "ToolMissing" ? await api.getTools() : null;
      const pause =
        tools?._tag === "Ok"
          ? blockedCorrection(
              tools.value.jobs.find((item) => item.role === "plan"),
              tool,
            )
          : undefined;
      if (pause) {
        correctionDraft(cut).restore(text);
      }
      pending.current = null;
      updateCorrection(cut.id, { ...request, error, ...(pause && { pause }) });
    };
    if (!tool) {
      return fail("ToolMissing");
    }
    const consent = await api.requestAiConsent("plan", tool);
    if (consent._tag !== "Ok") {
      return fail(consent.error);
    }
    if (!consent.value) {
      return fail("cancelled");
    }
    const reply = await api.reviseCut(projectId, cut.version, text, tool);
    if (reply._tag !== "Ok") {
      return fail(reply.error);
    }
    trackJob(
      reply.value,
      "revise",
      { stage: "planning", done: 0, total: 1 },
      projectId,
      cut.version,
    );
  };

  const retryPictures = async (projectId: ProjectId, version: number, tool: Tool) => {
    const reply = await api.retryPictures(projectId, version, tool);
    if (reply._tag !== "Ok") {
      return onError(reply.error);
    }
    trackJob(reply.value, "pictures", { stage: "planning", done: 0, total: 1 }, projectId, version);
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
    changesByCutId,
    exportedResult,
    startDescribe,
    startPlan,
    startRevise,
    retryPictures,
    corrections,
    updateCorrection,
    skipped,
    startPrepare,
    startVoiceOver,
    startPickMusic,
    startExport,
    cancelJob,
    clearExportedResult,
  };
}
