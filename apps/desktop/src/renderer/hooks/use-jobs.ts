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
import { useCallback, useEffect, useState } from "react";
import type { Language } from "../i18n/index.ts";
import type { JobStage } from "../i18n/types.ts";
import type { CutVoiceProblem } from "../rules/edit-rules.ts";

export interface ActiveJob {
  readonly jobId: JobId;
  readonly kind: JobEvent["kind"];
  readonly stage: JobStage;
  readonly done: number;
  readonly total: number;
}

export interface ExportedResult {
  readonly folderId: string;
  readonly folderPath: string;
  readonly files: ReadonlyArray<string>;
}

export interface UseJobsOptions {
  readonly api: DesktopApi;
  readonly onDescribed: (description: AssetDescription) => void;
  readonly onCutReady: (cut: Cut, kind: JobEvent["kind"]) => void;
  readonly onPrepareCompleted: () => void;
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

  useEffect(() => {
    return api.onJobEvent((event) => {
      switch (event._tag) {
        case "Progress":
          setActiveJob({
            jobId: event.jobId,
            kind: event.kind,
            stage: event.stage,
            done: event.done,
            total: event.total,
          });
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
          onCutReady(event.cut, event.kind);
          break;
        case "Exported":
          setExportedResult({
            folderId: event.folderId,
            folderPath: event.folderPath,
            files: event.files,
          });
          break;
        case "Completed":
          setActiveJob(null);
          if (event.kind === "prepare") {
            onPrepareCompleted();
          }
          break;
        case "Cancelled":
          setActiveJob(null);
          onCancelled();
          break;
        case "Failed":
          setActiveJob(null);
          onError(event.error);
          break;
      }
    });
  }, [api, onDescribed, onCutReady, onPrepareCompleted, onCancelled, onError]);

  const startDescribe = useCallback(
    async (assetIds: ReadonlyArray<AssetId>, quality: DescriptionQuality, language: Language) => {
      const reply = await api.describe(assetIds, quality, language);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return false;
      }
      setActiveJob({
        jobId: reply.value,
        kind: "describe",
        stage: "describing",
        done: 0,
        total: assetIds.length,
      });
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
      setActiveJob({
        jobId: reply.value,
        kind: "plan",
        stage: "planning",
        done: 0,
        total: 1,
      });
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
      setActiveJob({
        jobId: reply.value,
        kind: "revise",
        stage: "planning",
        done: 0,
        total: 1,
      });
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
      setActiveJob({
        jobId: reply.value,
        kind: "prepare",
        stage: "downloading",
        done: 0,
        total: 1,
      });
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
      setActiveJob({
        jobId: reply.value,
        kind: "voice",
        stage: "recording",
        done: 0,
        total: Math.max(1, corrections.length),
      });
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
        setActiveJob({
          jobId: reply.value,
          kind: "music",
          stage: "music",
          done: 0,
          total: 1,
        });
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
      setActiveJob({
        jobId: reply.value,
        kind: "export",
        stage: "copying",
        done: 0,
        total: 1,
      });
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
