import type {
  AssetDescription,
  AssetId,
  Brief,
  DesktopApi,
  DesktopError,
  FootageItem,
  Project,
  ProjectId,
} from "@magpiecut/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Language, Messages } from "../i18n/index.ts";

function makeDefaultBrief(language: Language): Brief {
  return {
    prompt: "",
    lengthSeconds: 90,
    aspectRatio: "16:9",
    pace: "calm",
    voiceLanguage: language,
  };
}

export interface UseProjectsOptions {
  readonly api: DesktopApi;
  readonly language: Language;
  readonly onError: (code: DesktopError) => void;
  readonly onWarning: (message: string) => void;
  readonly onProjectLoaded: (project: Project) => void;
  readonly t: Messages;
}

export function useProjects({
  api,
  language,
  onError,
  onWarning,
  onProjectLoaded,
  t,
}: UseProjectsOptions) {
  const [projects, setProjects] = useState<ReadonlyArray<Project>>([]);
  const [damagedCount, setDamagedCount] = useState(0);
  const [activeProjectId, setActiveProjectId] = useState<ProjectId | null>(null);
  const [filmName, setFilmName] = useState("");
  const [brief, setBrief] = useState<Brief>(() => makeDefaultBrief(language));
  const [selectedAssetIds, setSelectedAssetIds] = useState<ReadonlyArray<AssetId>>([]);
  const [selectedAssets, setSelectedAssets] = useState<ReadonlyArray<FootageItem>>([]);
  const [descriptions, setDescriptions] = useState<Map<AssetId, AssetDescription>>(() => new Map());

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef<{ projectId: ProjectId; name: string; brief: Brief } | null>(null);

  const flushProjectUpdate = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = dirtyRef.current;
    if (!pending) {
      return;
    }
    dirtyRef.current = null;
    const reply = await api.updateProject(pending.projectId, {
      name: pending.name,
      brief: pending.brief,
    });
    if (reply._tag === "Ok") {
      setProjects((prev) => prev.map((p) => (p.id === reply.value.id ? reply.value : p)));
    } else {
      onError(reply.error);
    }
  }, [api, onError]);

  const scheduleProjectSave = useCallback(
    (projectId: ProjectId, nextName: string, nextBrief: Brief) => {
      dirtyRef.current = { projectId, name: nextName, brief: nextBrief };
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void flushProjectUpdate();
      }, 400);
    },
    [flushProjectUpdate],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const mergeDescriptions = useCallback((found: ReadonlyArray<AssetDescription>) => {
    if (found.length === 0) {
      return;
    }
    setDescriptions((prev) => {
      const next = new Map(prev);
      for (const description of found) {
        next.set(description.assetId, description);
      }
      return next;
    });
  }, []);

  // The film the user looks at now. Answers for a film they have left are dropped.
  const openedRef = useRef<ProjectId | null>(null);

  const loadProjectDetails = useCallback(
    async (project: Project) => {
      openedRef.current = project.id;
      setActiveProjectId(project.id);
      setFilmName(project.name);
      setBrief(project.brief);
      setSelectedAssetIds(project.assetIds);
      setSelectedAssets([]);
      onProjectLoaded(project);

      const [assetsReply, descReply] = await Promise.all([
        api.getAssets(project.assetIds),
        api.getDescriptions(project.assetIds),
      ]);
      if (openedRef.current !== project.id) {
        return;
      }

      if (assetsReply._tag === "Ok") {
        setSelectedAssets(assetsReply.value);
      }
      if (descReply._tag === "Ok") {
        mergeDescriptions(descReply.value);
      }
    },
    [api, mergeDescriptions, onProjectLoaded],
  );

  const reloadProjects = useCallback(
    async (selectFirstIfNone = false) => {
      const reply = await api.listProjects();
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return;
      }
      setProjects(reply.value.projects);
      setDamagedCount(reply.value.damagedCount);
      if (selectFirstIfNone) {
        const first = reply.value.projects[0];
        if (first) {
          await loadProjectDetails(first);
        }
      }
    },
    [api, loadProjectDetails, onError],
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const updateFilmName = useCallback(
    (nextName: string) => {
      setFilmName(nextName);
      if (activeProjectId) {
        scheduleProjectSave(activeProjectId, nextName, brief);
      }
    },
    [activeProjectId, brief, scheduleProjectSave],
  );

  const updateBrief = useCallback(
    (nextBrief: Brief) => {
      setBrief(nextBrief);
      if (activeProjectId) {
        scheduleProjectSave(activeProjectId, filmName, nextBrief);
      }
    },
    [activeProjectId, filmName, scheduleProjectSave],
  );

  const selectProject = useCallback(
    async (projectId: ProjectId) => {
      await flushProjectUpdate();
      const found = projects.find((p) => p.id === projectId);
      if (found) {
        await loadProjectDetails(found);
      }
    },
    [flushProjectUpdate, loadProjectDetails, projects],
  );

  const startNewFilm = useCallback(async () => {
    await flushProjectUpdate();
    openedRef.current = null;
    setActiveProjectId(null);
    setFilmName("");
    setBrief(makeDefaultBrief(language));
    setSelectedAssetIds([]);
    setSelectedAssets([]);
  }, [flushProjectUpdate, language]);

  const ensureProjectExists = useCallback(async (): Promise<Project | null> => {
    await flushProjectUpdate();
    if (activeProject) {
      return activeProject;
    }
    const created = await api.createProject(
      filmName.trim() || t.newFilm.newFilmButton,
      brief,
      selectedAssetIds,
    );
    if (created._tag !== "Ok") {
      onError(created.error);
      return null;
    }
    setProjects((prev) => [created.value, ...prev]);
    openedRef.current = created.value.id;
    setActiveProjectId(created.value.id);
    return created.value;
  }, [flushProjectUpdate, activeProject, api, filmName, t, brief, selectedAssetIds, onError]);

  const confirmPhotosSelection = useCallback(
    async (nextPhotoIds: ReadonlyArray<AssetId>) => {
      const diskIds = selectedAssets.flatMap((a) => (a.source === "Disk" ? [a.id] : []));
      const merged = [...new Set([...nextPhotoIds, ...diskIds])];
      setSelectedAssetIds(merged);

      const [assetsReply, descReply] = await Promise.all([
        api.getAssets(merged),
        api.getDescriptions(merged),
      ]);
      if (assetsReply._tag === "Ok") {
        setSelectedAssets(assetsReply.value);
      }
      if (descReply._tag === "Ok") {
        mergeDescriptions(descReply.value);
      }

      if (activeProject) {
        const updated = await api.setFootage(activeProject.id, merged);
        if (updated._tag === "Ok") {
          setProjects((prev) => prev.map((p) => (p.id === updated.value.id ? updated.value : p)));
        } else {
          onError(updated.error);
        }
      }
    },
    [selectedAssets, api, activeProject, mergeDescriptions, onError],
  );

  const addFromDisk = useCallback(async () => {
    const reply = await api.pickFilesFromDisk();
    if (reply._tag !== "Ok") {
      onError(reply.error);
      return;
    }
    if (reply.value.unusableCount > 0) {
      onWarning(t.newFilm.unusableFilesToast(reply.value.unusableCount));
    }
    if (reply.value.assets.length === 0) {
      return;
    }

    const merged = [...new Set([...selectedAssetIds, ...reply.value.assets.map((a) => a.id)])];
    setSelectedAssetIds(merged);
    setSelectedAssets((prev) => {
      const byId = new Map(prev.map((a) => [a.id, a]));
      for (const item of reply.value.assets) {
        byId.set(item.id, item);
      }
      return [...byId.values()];
    });

    const descReply = await api.getDescriptions(merged);
    if (descReply._tag === "Ok") {
      mergeDescriptions(descReply.value);
    }

    if (activeProject) {
      const updated = await api.setFootage(activeProject.id, merged);
      if (updated._tag === "Ok") {
        setProjects((prev) => prev.map((p) => (p.id === updated.value.id ? updated.value : p)));
      } else {
        onError(updated.error);
      }
    }
  }, [api, selectedAssetIds, activeProject, mergeDescriptions, onError, onWarning, t]);

  const mergeDescription = useCallback(
    (description: AssetDescription) => mergeDescriptions([description]),
    [mergeDescriptions],
  );

  const appendCutToProject = useCallback(
    (projectId: ProjectId, nextCut: Project["cuts"][number]) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, cuts: [...p.cuts, nextCut] } : p)),
      );
    },
    [],
  );

  return {
    projects,
    damagedCount,
    activeProjectId,
    activeProject,
    filmName,
    brief,
    selectedAssetIds,
    selectedAssets,
    descriptions,
    updateFilmName,
    updateBrief,
    flushProjectUpdate,
    reloadProjects,
    selectProject,
    startNewFilm,
    ensureProjectExists,
    confirmPhotosSelection,
    addFromDisk,
    mergeDescription,
    mergeDescriptions,
    appendCutToProject,
  };
}
