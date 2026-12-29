import type {
  AssetDescription,
  AssetId,
  ClipId,
  Cut,
  DescriptionQuality,
  DesktopApi,
  DesktopError,
  ExportOptions,
  JobEvent,
  JobId,
  ProjectId,
} from "@magpiecut/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "../i18n/index.ts";
import type { JobStage } from "../i18n/types.ts";
import type { CutVoiceProblem } from "../rules/edit-rules.ts";

export interface ActiveJob {
  readonly jobId: JobId;
  readonly kind: JobEvent["kind"];
  readonly stage: JobStage;
  readonly done: number;
  readonly total: number;
  readonly startedAt: number;
  readonly projectId: ProjectId | null;
}

export interface ExportedResult {
  readonly folderId: string;
  readonly folderPath: string;
  readonly files: ReadonlyArray<string>;
}

export interface UseJobsOptions {
  readonly api: DesktopApi;
  readonly onDescribed: (description: AssetDescription) => void;
  readonly onCutReady: (cut: Cut, kind: JobEvent["kind"], projectId: ProjectId | null) => void;
  readonly onPrepareCompleted: (projectId: ProjectId | null) => void;
  readonly onCancelled: () => void;
  readonly onError: (code: DesktopError) => void;
}

export function useJobs({
  api,
  onDescribed,
  onCutReady,
  onPrepareCompleted,
  onCancelled,
  onError,
}: UseJobsOptions) {
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);
  const [changesByCutId, setChangesByCutId] = useState<Map<string, ReadonlyArray<string>>>(
    () => new Map(),
  );
  const [voiceProblemsByCutId, setVoiceProblemsByCutId] = useState<
    Map<string, ReadonlyArray<CutVoiceProblem>>
  >(() => new Map());
  const [exportedResult, setExportedResult] = useState<ExportedResult | null>(null);
  const jobProjectRef = useRef<Map<JobId, ProjectId>>(new Map());

  useEffect(() => {
    return api.onJobEvent((event) => {
      const projectId = jobProjectRef.current.get(event.jobId) ?? null;
      switch (event._tag) {
        case "Progress":
          setActiveJob((prev) => ({
            jobId: event.jobId,
            kind: event.kind,
            stage: event.stage,
            done: event.done,
            total: event.total,
            startedAt: prev?.jobId === event.jobId ? prev.startedAt : Date.now(),
            projectId: projectId ?? (prev?.jobId === event.jobId ? prev.projectId : null),
          }));
          break;
        case "Described":
          onDescribed(event.description);
          break;
        case "CutReady":
          setChangesByCutId((prev) => {
            const next = new Map(prev);
            next.set(event.cut.id, event.changes);
            return next;
          });
          setVoiceProblemsByCutId((prev) => {
            const next = new Map(prev);
            next.set(event.cut.id, event.voiceProblems);
            return next;
          });
          onCutReady(event.cut, event.kind, projectId);
          break;
        case "Exported":
          setExportedResult({
            folderId: event.folderId,
            folderPath: event.folderPath,
            files: event.files,
          });
          break;
        case "Completed":
          jobProjectRef.current.delete(event.jobId);
          setActiveJob(null);
          if (event.kind === "prepare") {
            onPrepareCompleted(projectId);
          }
          break;
        case "Cancelled":
          jobProjectRef.current.delete(event.jobId);
          setActiveJob(null);
          onCancelled();
          break;
        case "Failed":
          jobProjectRef.current.delete(event.jobId);
          setActiveJob(null);
          onError(event.error);
          break;
      }
    });
  }, [api, onDescribed, onCutReady, onPrepareCompleted, onCancelled, onError]);

  const trackJob = (
    jobId: JobId,
    kind: JobEvent["kind"],
    stage: JobStage,
    total: number,
    projectId: ProjectId | null,
  ) => {
    if (projectId) {
      jobProjectRef.current.set(jobId, projectId);
    }
    setActiveJob({
      jobId,
      kind,
      stage,
      done: 0,
      total,
      startedAt: Date.now(),
      projectId,
    });
  };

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
      trackJob(reply.value, "describe", "describing", assetIds.length, projectId);
      return true;
    },
    [api, onError],
  );

  const startPlan = useCallback(
    async (projectId: ProjectId) => {
      const reply = await api.planCut(projectId);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "plan", "planning", 0, projectId);
      return true;
    },
    [api, onError],
  );

  const startRevise = useCallback(
    async (projectId: ProjectId, version: number, instruction: string) => {
      const reply = await api.reviseCut(projectId, version, instruction);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "revise", "planning", 0, projectId);
      return true;
    },
    [api, onError],
  );

  const startPrepare = useCallback(
    async (projectId: ProjectId, version: number) => {
      const reply = await api.prepareMedia(projectId, version);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "prepare", "downloading", 1, projectId);
      return true;
    },
    [api, onError],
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
      trackJob(reply.value, "voice", "recording", Math.max(1, corrections.length), projectId);
      return true;
    },
    [api, onError],
  );

  const startPickMusic = useCallback(
    async (projectId: ProjectId, version: number) => {
      const reply = await api.pickMusic(projectId, version);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      if (reply.value) {
        trackJob(reply.value, "music", "music", 1, projectId);
      }
      return true;
    },
    [api, onError],
  );

  const startExport = useCallback(
    async (projectId: ProjectId, version: number, options: ExportOptions) => {
      const reply = await api.exportCut(projectId, version, options);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      trackJob(reply.value, "export", "copying", 1, projectId);
      return true;
    },
    [api, onError],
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
    changesByCutId,
    voiceProblemsByCutId,
    exportedResult,
    startDescribe,
    startPlan,
    startRevise,
    startPrepare,
    startVoiceOver,
    startPickMusic,
    startExport,
    cancelJob,
    clearExportedResult,
  };
}
