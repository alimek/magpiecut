import type {
  AssetDescription,
  AssetId,
  Brief,
  DesktopApi,
  DesktopError,
  FootageItem,
  FrameRate,
  Project,
  ProjectId,
} from "@magpiecut/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Language, Messages } from "../i18n/index.ts";
import { restoreRemovedAssets } from "../rules/footage-rules.ts";
import type { RemovedFootageEntry } from "../rules/footage-rules.ts";

function makeDefaultBrief(language: Language): Brief {
  return {
    prompt: "",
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
  /** Whether something typed isn't saved yet. */
  readonly onUnsavedChange: (unsaved: boolean) => void;
  readonly t: Messages;
}

export function useProjects({
  api,
  language,
  onError,
  onWarning,
  onProjectLoaded,
  onUnsavedChange,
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
  const [saveFailed, setSaveFailed] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revisionRef = useRef(0);
  // The film the user looks at now, or null for a new one that isn't saved yet. Answers for a film
  // they have left are dropped.
  const openedRef = useRef<ProjectId | null>(null);
  const createdRef = useRef<Project | null>(null);
  const dirtyRef = useRef<{
    readonly projectId: ProjectId | null;
    readonly assetIds: ReadonlyArray<AssetId>;
    readonly name: string;
    readonly brief: Brief;
    readonly revision: number;
  } | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);

  const flushProjectUpdate = useCallback(async (): Promise<boolean> => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const runSerialized = async (): Promise<boolean> => {
      while (dirtyRef.current !== null) {
        const snapshot = dirtyRef.current;
        const name = snapshot.name.trim() || t.newFilm.newFilmButton;
        const projectId = snapshot.projectId ?? openedRef.current;
        const reply = projectId
          ? await api.updateProject(projectId, { name, brief: snapshot.brief })
          : await api.createProject(name, snapshot.brief, snapshot.assetIds);
        if (reply._tag !== "Ok") {
          setSaveFailed(true);
          onError(reply.error);
          return false;
        }
        if (projectId) {
          setProjects((prev) => prev.map((p) => (p.id === reply.value.id ? reply.value : p)));
        } else {
          createdRef.current = reply.value;
          openedRef.current = reply.value.id;
          setProjects((prev) => [reply.value, ...prev]);
          setActiveProjectId(reply.value.id);
        }
        setSaveFailed(false);
        if (dirtyRef.current?.revision === snapshot.revision) {
          dirtyRef.current = null;
          onUnsavedChange(false);
        }
      }
      return true;
    };

    if (inFlightRef.current !== null) {
      const priorOk = await inFlightRef.current;
      if (!priorOk) {
        return false;
      }
      if (dirtyRef.current === null) {
        return true;
      }
    }

    const task = runSerialized();
    inFlightRef.current = task;
    try {
      return await task;
    } finally {
      if (inFlightRef.current === task) {
        inFlightRef.current = null;
      }
    }
  }, [api, onError, onUnsavedChange, t]);

  const scheduleProjectSave = useCallback(
    (
      projectId: ProjectId | null,
      nextName: string,
      nextBrief: Brief,
      assetIds: ReadonlyArray<AssetId>,
    ) => {
      // A new film is worth saving once it says something.
      if (!projectId && !nextName.trim() && !nextBrief.prompt.trim() && !assetIds.length) {
        return;
      }
      revisionRef.current += 1;
      if (dirtyRef.current === null) {
        onUnsavedChange(true);
      }
      dirtyRef.current = {
        projectId,
        assetIds,
        name: nextName,
        brief: nextBrief,
        revision: revisionRef.current,
      };
      setSaveFailed(false);
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void flushProjectUpdate();
      }, 400);
    },
    [onUnsavedChange, flushProjectUpdate],
  );

  useEffect(() => {
    const flushNow = () => {
      void flushProjectUpdate();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
      flushNow();
    };
  }, [flushProjectUpdate]);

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
      } else {
        onError(descReply.error);
      }
    },
    [api, mergeDescriptions, onProjectLoaded, onError],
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
      if (selectFirstIfNone && reply.value.newerCount) {
        onError("NewerFile");
      }
      if (selectFirstIfNone) {
        const last = localStorage.getItem("magpiecut.lastFilm");
        const first =
          reply.value.projects.find((project) => project.id === last) ?? reply.value.projects[0];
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
      scheduleProjectSave(activeProjectId, nextName, brief, selectedAssetIds);
    },
    [activeProjectId, brief, selectedAssetIds, scheduleProjectSave],
  );

  const updateBrief = useCallback(
    (nextBrief: Brief) => {
      setBrief(nextBrief);
      scheduleProjectSave(activeProjectId, filmName, nextBrief, selectedAssetIds);
    },
    [activeProjectId, filmName, selectedAssetIds, scheduleProjectSave],
  );

  const selectProject = useCallback(
    async (projectId: ProjectId): Promise<boolean> => {
      const saved = await flushProjectUpdate();
      if (!saved) {
        return false;
      }
      const found = projects.find((p) => p.id === projectId);
      if (found) {
        await loadProjectDetails(found);
      }
      return true;
    },
    [flushProjectUpdate, loadProjectDetails, projects],
  );

  const startNewFilm = useCallback(async (): Promise<boolean> => {
    const saved = await flushProjectUpdate();
    if (!saved) {
      return false;
    }
    openedRef.current = null;
    setActiveProjectId(null);
    setFilmName("");
    setBrief(makeDefaultBrief(language));
    setSelectedAssetIds([]);
    setSelectedAssets([]);
    setSaveFailed(false);
    return true;
  }, [flushProjectUpdate, language]);

  const ensureProjectExists = useCallback(async (): Promise<Project | null> => {
    if (!openedRef.current) {
      scheduleProjectSave(null, filmName, brief, selectedAssetIds);
    }
    const saved = await flushProjectUpdate();
    if (!saved) {
      return null;
    }
    const id = openedRef.current;
    return projects.find((p) => p.id === id) ?? createdRef.current;
  }, [flushProjectUpdate, scheduleProjectSave, filmName, brief, selectedAssetIds, projects]);

  // Footage goes to the open film, or starts a new one.
  const saveFootage = useCallback(
    async (assetIds: ReadonlyArray<AssetId>) => {
      const saved = await flushProjectUpdate();
      if (!saved) {
        return;
      }
      const id = openedRef.current;
      if (!id) {
        scheduleProjectSave(null, filmName, brief, assetIds);
        return;
      }
      const updated = await api.setFootage(id, assetIds);
      if (updated._tag === "Ok") {
        setProjects((prev) => prev.map((p) => (p.id === updated.value.id ? updated.value : p)));
      } else {
        onError(updated.error);
      }
    },
    [api, brief, filmName, flushProjectUpdate, onError, scheduleProjectSave],
  );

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

      await saveFootage(merged);
    },
    [selectedAssets, api, mergeDescriptions, saveFootage],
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

    const replaced = new Set(reply.value.replaced);
    const merged = [
      ...new Set([
        ...selectedAssetIds.filter((id) => !replaced.has(id)),
        ...reply.value.assets.map((a) => a.id),
      ]),
    ];
    setSelectedAssetIds(merged);
    setSelectedAssets((prev) => {
      const byId = new Map(prev.filter((a) => !replaced.has(a.id)).map((a) => [a.id, a]));
      for (const item of reply.value.assets) {
        byId.set(item.id, item);
      }
      return [...byId.values()];
    });

    const descReply = await api.getDescriptions(merged);
    if (descReply._tag === "Ok") {
      mergeDescriptions(descReply.value);
    }

    await saveFootage(merged);
  }, [api, selectedAssetIds, mergeDescriptions, onError, onWarning, saveFootage, t]);

  const removeAsset = useCallback(
    async (assetId: AssetId) => {
      const nextIds = selectedAssetIds.filter((id) => id !== assetId);
      if (nextIds.length === selectedAssetIds.length) {
        return;
      }
      setSelectedAssetIds(nextIds);
      setSelectedAssets((prev) => prev.filter((item) => item.id !== assetId));
      await saveFootage(nextIds);
    },
    [selectedAssetIds, saveFootage],
  );

  const removeAllAssets = useCallback(async () => {
    if (selectedAssetIds.length === 0) {
      return;
    }
    setSelectedAssetIds([]);
    setSelectedAssets([]);
    await saveFootage([]);
  }, [selectedAssetIds.length, saveFootage]);

  const restoreAssets = useCallback(
    async (entries: ReadonlyArray<RemovedFootageEntry>) => {
      if (entries.length === 0) {
        return;
      }
      const nextAssets = restoreRemovedAssets(selectedAssets, entries);
      if (nextAssets === selectedAssets) {
        return;
      }
      const nextIds = nextAssets.map((item) => item.id);
      setSelectedAssets(nextAssets);
      setSelectedAssetIds(nextIds);
      await saveFootage(nextIds);
    },
    [selectedAssets, saveFootage],
  );

  const mergeDescription = useCallback(
    (description: AssetDescription) => mergeDescriptions([description]),
    [mergeDescriptions],
  );

  const appendCutToProject = useCallback(
    (projectId: ProjectId, nextCut: Project["cuts"][number], frameRate?: FrameRate) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId && !p.cuts.some((c) => c.id === nextCut.id)
            ? {
                ...p,
                ...(frameRate && { frameRate }),
                changedAt: nextCut.createdAt,
                cuts: [...p.cuts, nextCut],
              }
            : p,
        ),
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
    saveFailed,
    updateFilmName,
    updateBrief,
    flushProjectUpdate,
    reloadProjects,
    selectProject,
    startNewFilm,
    ensureProjectExists,
    confirmPhotosSelection,
    addFromDisk,
    removeAsset,
    removeAllAssets,
    restoreAssets,
    mergeDescription,
    mergeDescriptions,
    appendCutToProject,
  };
}
