import type {
  Album,
  AlbumId,
  AssetDescription,
  AssetId,
  Brief,
  Cut,
  CutEdit,
  Project,
  ProjectId,
} from "@magpiecut/core";
import { ToastViewport, createToastController } from "@magpiecut/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveDesktopApi } from "./api/index.ts";
import type { ApiBinding } from "./api/index.ts";
import type {
  DescriptionQuality,
  ExportInfo,
  ExportOptions,
  FootageItem,
  JobEvent,
  JobId,
  JobKind,
  JobStage,
  Language,
  PhotosAccess,
  Preview,
  ToolId,
  ToolRole,
  Tools,
  VoiceCorrection,
  VoiceOption,
  VoiceProblem,
} from "./api/contract.ts";
import { ConsentDialog } from "./components/consent-dialog.tsx";
import { SettingsDialog } from "./components/settings-dialog.tsx";
import { TopBar } from "./components/top-bar.tsx";
import type { ScreenTab } from "./components/top-bar.tsx";
import { getInitialLanguage, getMessages, persistLanguage } from "./i18n/index.ts";
import { cutDurationFrames, formatFramesShort } from "./rules/edit-rules.ts";
import { EditScreen } from "./screens/edit-screen.tsx";
import { ExportDialog } from "./screens/export-dialog.tsx";
import { ExportedDialog } from "./screens/exported-dialog.tsx";
import { FootageScreen } from "./screens/footage-screen.tsx";
import { NewFilmScreen } from "./screens/new-film-screen.tsx";
import { PickPhotosDialog } from "./screens/pick-photos-dialog.tsx";

const DEFAULT_BRIEF: Brief = {
  prompt: "",
  lengthSeconds: 90,
  aspectRatio: "16:9",
  pace: "calm",
  voiceLanguage: "en",
};

const EMPTY_TOOLS: Tools = {
  installed: [],
  describe: null,
  plan: null,
  pictures: null,
};

interface ActiveJob {
  readonly jobId: JobId;
  readonly kind: JobKind;
  readonly stage: JobStage;
  readonly done: number;
  readonly total: number;
}

interface ExportedResult {
  readonly folderId: string;
  readonly files: ReadonlyArray<string>;
}

function readConsentAccepted(): boolean {
  try {
    return window.localStorage.getItem("magpiecut.aiConsent") === "1";
  } catch {
    return false;
  }
}

function writeConsentAccepted(): void {
  try {
    window.localStorage.setItem("magpiecut.aiConsent", "1");
  } catch {
    // Ignore storage access errors
  }
}

export function App() {
  const [binding, setBinding] = useState<ApiBinding | null>(null);
  const [devScenario, setDevScenario] = useState<string>("default");
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const t = useMemo(() => getMessages(language), [language]);
  const toaster = useMemo(() => createToastController(), []);

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState<ScreenTab>("film");
  const [pickPhotosOpen, setPickPhotosOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportedResult, setExportedResult] = useState<ExportedResult | null>(null);

  // First-use AI consent
  const [consentAccepted, setConsentAccepted] = useState<boolean>(readConsentAccepted);
  const [consentOpen, setConsentOpen] = useState(false);
  const pendingAiActionRef = useRef<(() => void) | null>(null);

  // Core data
  const [tools, setTools] = useState<Tools>(EMPTY_TOOLS);
  const [photosAccess, setPhotosAccess] = useState<PhotosAccess>("notDetermined");
  const [projects, setProjects] = useState<ReadonlyArray<Project>>([]);
  const [damagedCount, setDamagedCount] = useState(0);
  const [activeProjectId, setActiveProjectId] = useState<ProjectId | null>(null);

  // Draft / active film form
  const [filmName, setFilmName] = useState("");
  const [brief, setBrief] = useState<Brief>(DEFAULT_BRIEF);
  const [selectedAssetIds, setSelectedAssetIds] = useState<ReadonlyArray<AssetId>>([]);
  const [selectedAssets, setSelectedAssets] = useState<ReadonlyArray<FootageItem>>([]);
  const [descriptions, setDescriptions] = useState<Map<AssetId, AssetDescription>>(() => new Map());
  const [descriptionQuality, setDescriptionQuality] = useState<DescriptionQuality>("automatic");

  // Photos albums cache
  const [albums, setAlbums] = useState<ReadonlyArray<Album>>([]);
  const [assetsByAlbum, setAssetsByAlbum] = useState<Map<AlbumId, ReadonlyArray<FootageItem>>>(
    () => new Map(),
  );

  // Edit & preview state
  const [activeCutVersion, setActiveCutVersion] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [changesByCutId, setChangesByCutId] = useState<Map<string, ReadonlyArray<string>>>(
    () => new Map(),
  );
  const [voiceProblemsByCutId, setVoiceProblemsByCutId] = useState<
    Map<string, ReadonlyArray<VoiceProblem>>
  >(() => new Map());
  const [voices, setVoices] = useState<ReadonlyArray<VoiceOption>>([]);
  const [onlyBasicVoices, setOnlyBasicVoices] = useState(false);
  const [selectedVoiceId, setSelectedVoiceId] = useState("");

  // Export info
  const [exportInfo, setExportInfo] = useState<ExportInfo | null>(null);

  // Active background job
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const handleLanguageChange = useCallback((next: Language) => {
    setLanguage(next);
    persistLanguage(next);
  }, []);

  const showError = useCallback(
    (code: keyof typeof t.errors) => {
      toaster.show(t.errors[code], { tone: "error" });
    },
    [toaster, t],
  );

  const loadAlbumsAndAssets = useCallback(async (api: ApiBinding["api"]) => {
    const albumsReply = await api.listAlbums();
    if (albumsReply._tag !== "Ok") {
      setAlbums([]);
      setAssetsByAlbum(new Map());
      return;
    }
    setAlbums(albumsReply.value);
    const entries = await Promise.all(
      albumsReply.value.map(async (album) => {
        const res = await api.listAssets(album.id);
        return [album.id, res._tag === "Ok" ? res.value : []] as const;
      }),
    );
    const map = new Map<AlbumId, ReadonlyArray<FootageItem>>(entries);
    setAssetsByAlbum(map);

    const allIds = entries.flatMap(([, list]) => list.map((item) => item.id));
    if (allIds.length > 0) {
      const descReply = await api.getDescriptions(allIds);
      if (descReply._tag === "Ok") {
        setDescriptions((prev) => {
          const next = new Map(prev);
          for (const d of descReply.value) {
            next.set(d.assetId, d);
          }
          return next;
        });
      }
    }
  }, []);

  const loadProjectDetails = useCallback(async (api: ApiBinding["api"], project: Project) => {
    setActiveProjectId(project.id);
    setFilmName(project.name);
    setBrief(project.brief);
    setSelectedAssetIds(project.assetIds);

    const [assetsReply, descReply] = await Promise.all([
      api.getAssets(project.assetIds),
      api.getDescriptions(project.assetIds),
    ]);

    if (assetsReply._tag === "Ok") {
      setSelectedAssets(assetsReply.value);
    }
    if (descReply._tag === "Ok") {
      setDescriptions((prev) => {
        const next = new Map(prev);
        for (const d of descReply.value) {
          next.set(d.assetId, d);
        }
        return next;
      });
    }

    const latest = project.cuts.at(-1);
    setActiveCutVersion(latest ? latest.version : null);
  }, []);

  const bootstrapData = useCallback(
    async (currentBinding: ApiBinding) => {
      const { api } = currentBinding;
      const [toolsReply, accessReply, projectsReply] = await Promise.all([
        api.getTools(),
        api.photosAccess(),
        api.listProjects(),
      ]);

      if (toolsReply._tag === "Ok") {
        setTools(toolsReply.value);
      }
      if (accessReply._tag === "Ok") {
        setPhotosAccess(accessReply.value);
        if (accessReply.value === "granted" || accessReply.value === "limited") {
          void loadAlbumsAndAssets(api);
        }
      }
      if (projectsReply._tag === "Ok") {
        setProjects(projectsReply.value.projects);
        setDamagedCount(projectsReply.value.damagedCount);
        const first = projectsReply.value.projects[0];
        if (first) {
          await loadProjectDetails(api, first);
        } else {
          setActiveProjectId(null);
          setFilmName("");
          setBrief(DEFAULT_BRIEF);
          setSelectedAssetIds([]);
          setSelectedAssets([]);
          setActiveCutVersion(null);
          setPreview(null);
        }
      }
    },
    [loadAlbumsAndAssets, loadProjectDetails],
  );

  // Resolve DesktopApi once on mount and bootstrap initial data
  useEffect(() => {
    let active = true;
    void resolveDesktopApi().then(async (resolved) => {
      if (!active) {
        return;
      }
      setBinding(resolved);
      if (resolved.getDevScenario) {
        setDevScenario(resolved.getDevScenario());
      }
      await bootstrapData(resolved);
    });
    return () => {
      active = false;
    };
  }, [bootstrapData]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const activeCut: Cut | null = useMemo(() => {
    if (!activeProject || activeProject.cuts.length === 0) {
      return null;
    }
    if (activeCutVersion !== null) {
      return (
        activeProject.cuts.find((c) => c.version === activeCutVersion) ??
        activeProject.cuts.at(-1) ??
        null
      );
    }
    return activeProject.cuts.at(-1) ?? null;
  }, [activeProject, activeCutVersion]);

  const previousCut: Cut | undefined = useMemo(() => {
    if (!activeProject || !activeCut) {
      return undefined;
    }
    const idx = activeProject.cuts.findIndex((c) => c.id === activeCut.id);
    return idx > 0 ? activeProject.cuts[idx - 1] : undefined;
  }, [activeProject, activeCut]);

  // Load preview whenever active project / cut changes
  useEffect(() => {
    if (!binding || !activeProject || !activeCut) {
      return;
    }
    let cancelled = false;
    void binding.api.getPreview(activeProject.id, activeCut.version).then((reply) => {
      if (cancelled) {
        return;
      }
      if (reply._tag === "Ok") {
        setPreview(reply.value);
      } else {
        setPreview(null);
        showError(reply.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [binding, activeProject, activeCut, showError]);

  const activePreview =
    activeProject && activeCut && preview?.cut.id === activeCut.id ? preview : null;

  // Load voices for the active brief language
  useEffect(() => {
    if (!binding) {
      return;
    }
    const voiceLang = brief.voiceLanguage === "pl" ? "pl" : "en";
    let cancelled = false;
    void binding.api.listVoices(voiceLang).then((reply) => {
      if (cancelled || reply._tag !== "Ok") {
        return;
      }
      setVoices(reply.value.voices);
      setOnlyBasicVoices(reply.value.onlyBasic);
      setSelectedVoiceId((prev) =>
        reply.value.voices.some((v) => v.id === prev) ? prev : (reply.value.voices[0]?.id ?? ""),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [binding, brief.voiceLanguage]);

  // Subscribe to job events
  useEffect(() => {
    if (!binding) {
      return;
    }
    const { api } = binding;
    const unsubscribe = api.onJobEvent((event: JobEvent) => {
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
          setDescriptions((prev) => {
            const next = new Map(prev);
            next.set(event.description.assetId, event.description);
            return next;
          });
          break;
        case "CutReady":
          setChangesByCutId((prev) => {
            const next = new Map(prev);
            next.set(event.cut.id, event.changes);
            return next;
          });
          if (event.voiceProblems && event.voiceProblems.length > 0) {
            setVoiceProblemsByCutId((prev) => {
              const next = new Map(prev);
              next.set(event.cut.id, event.voiceProblems ?? []);
              return next;
            });
          }
          void api.listProjects().then((reply) => {
            if (reply._tag === "Ok") {
              setProjects(reply.value.projects);
            }
          });
          setActiveCutVersion(event.cut.version);
          if (event.kind === "plan") {
            setActiveTab("edit");
          }
          break;
        case "Exported":
          setExportOpen(false);
          setExportedResult({ folderId: event.folderId, files: event.files });
          break;
        case "Completed":
          setActiveJob(null);
          if (event.kind === "prepare" && activeProject && activeCut) {
            void api.getPreview(activeProject.id, activeCut.version).then((reply) => {
              if (reply._tag === "Ok") {
                setPreview(reply.value);
              }
            });
          }
          break;
        case "Cancelled":
          setActiveJob(null);
          toaster.show(t.common.cancelled, { tone: "neutral" });
          break;
        case "Failed":
          setActiveJob(null);
          showError(event.error);
          break;
      }
    });
    return unsubscribe;
  }, [binding, activeProject, activeCut, toaster, t, showError]);

  const requireAiConsent = useCallback(
    (action: () => void) => {
      if (consentAccepted) {
        action();
        return;
      }
      pendingAiActionRef.current = action;
      setConsentOpen(true);
    },
    [consentAccepted],
  );

  const handleConfirmConsent = useCallback(() => {
    setConsentAccepted(true);
    writeConsentAccepted();
    setConsentOpen(false);
    const pending = pendingAiActionRef.current;
    pendingAiActionRef.current = null;
    pending?.();
  }, []);

  const ensureProjectExists = useCallback(async (): Promise<Project | null> => {
    if (!binding) {
      return null;
    }
    if (activeProject) {
      return activeProject;
    }
    const created = await binding.api.createProject(
      filmName.trim() || t.newFilm.newFilmButton,
      brief,
      selectedAssetIds,
    );
    if (created._tag !== "Ok") {
      showError(created.error);
      return null;
    }
    setProjects((prev) => [created.value, ...prev]);
    setActiveProjectId(created.value.id);
    return created.value;
  }, [binding, activeProject, filmName, brief, selectedAssetIds, t, showError]);

  const handleRequestPhotosAccess = useCallback(async () => {
    if (!binding) {
      return;
    }
    const reply = await binding.api.requestPhotosAccess();
    if (reply._tag !== "Ok") {
      showError(reply.error);
      return;
    }
    setPhotosAccess(reply.value);
    if (reply.value === "granted" || reply.value === "limited") {
      await loadAlbumsAndAssets(binding.api);
    }
  }, [binding, loadAlbumsAndAssets, showError]);

  const handleOpenPickPhotos = useCallback(async () => {
    if (!binding) {
      return;
    }
    setPickPhotosOpen(true);
    if (photosAccess === "granted" || photosAccess === "limited") {
      await loadAlbumsAndAssets(binding.api);
    }
  }, [binding, photosAccess, loadAlbumsAndAssets]);

  const handleConfirmPhotos = useCallback(
    async (nextIds: ReadonlyArray<AssetId>) => {
      if (!binding) {
        return;
      }
      setPickPhotosOpen(false);
      // Preserve any Disk assets already selected
      const diskIds = selectedAssets.filter((a) => a.source === "Disk").map((a) => a.id);
      const merged = [...new Set([...nextIds, ...diskIds])];
      setSelectedAssetIds(merged);

      const assetsReply = await binding.api.getAssets(merged);
      if (assetsReply._tag === "Ok") {
        setSelectedAssets(assetsReply.value);
      }

      if (activeProject) {
        const updated = await binding.api.setFootage(activeProject.id, merged);
        if (updated._tag === "Ok") {
          setProjects((prev) => prev.map((p) => (p.id === updated.value.id ? updated.value : p)));
        }
      }
    },
    [binding, selectedAssets, activeProject],
  );

  const handleAddFromDisk = useCallback(async () => {
    if (!binding) {
      return;
    }
    const reply = await binding.api.pickFilesFromDisk();
    if (reply._tag !== "Ok") {
      showError(reply.error);
      return;
    }
    if (reply.value.unusableCount > 0) {
      toaster.show(t.newFilm.unusableFilesToast(reply.value.unusableCount), { tone: "warning" });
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

    if (activeProject) {
      const updated = await binding.api.setFootage(activeProject.id, merged);
      if (updated._tag === "Ok") {
        setProjects((prev) => prev.map((p) => (p.id === updated.value.id ? updated.value : p)));
      }
    }
  }, [binding, selectedAssetIds, activeProject, showError, toaster, t]);

  const startDescribe = useCallback(async () => {
    if (!binding) {
      return;
    }
    const undescribed = selectedAssetIds.filter((id) => !descriptions.has(id));
    if (undescribed.length === 0) {
      setActiveTab("footage");
      return;
    }
    await ensureProjectExists();
    setActiveTab("footage");
    const reply = await binding.api.describe(undescribed, descriptionQuality, language);
    if (reply._tag !== "Ok") {
      showError(reply.error);
      return;
    }
    setActiveJob({
      jobId: reply.value,
      kind: "describe",
      stage: "describing",
      done: 0,
      total: undescribed.length,
    });
  }, [
    binding,
    selectedAssetIds,
    descriptions,
    ensureProjectExists,
    descriptionQuality,
    language,
    showError,
  ]);

  const handlePrimaryNewFilmAction = useCallback(() => {
    const undescribedCount = selectedAssetIds.filter((id) => !descriptions.has(id)).length;
    if (undescribedCount > 0) {
      requireAiConsent(() => {
        void startDescribe();
      });
    } else {
      void ensureProjectExists().then(() => setActiveTab("footage"));
    }
  }, [selectedAssetIds, descriptions, requireAiConsent, startDescribe, ensureProjectExists]);

  const handleBuildFilm = useCallback(() => {
    if (!binding) {
      return;
    }
    requireAiConsent(() => {
      void (async () => {
        const project = await ensureProjectExists();
        if (!project) {
          return;
        }
        const reply = await binding.api.planCut(project.id);
        if (reply._tag !== "Ok") {
          showError(reply.error);
          return;
        }
        setActiveJob({
          jobId: reply.value,
          kind: "plan",
          stage: "planning",
          done: 0,
          total: 3,
        });
      })();
    });
  }, [binding, requireAiConsent, ensureProjectExists, showError]);

  const handleRevise = useCallback(
    (instruction: string) => {
      if (!binding || !activeProject || !activeCut) {
        return;
      }
      requireAiConsent(() => {
        void (async () => {
          const reply = await binding.api.reviseCut(
            activeProject.id,
            activeCut.version,
            instruction,
          );
          if (reply._tag !== "Ok") {
            showError(reply.error);
            return;
          }
          setActiveJob({
            jobId: reply.value,
            kind: "revise",
            stage: "planning",
            done: 0,
            total: 2,
          });
        })();
      });
    },
    [binding, activeProject, activeCut, requireAiConsent, showError],
  );

  const handleManualEdit = useCallback(
    async (edit: CutEdit) => {
      if (!binding || !activeProject || !activeCut) {
        return;
      }
      const reply = await binding.api.editCut(activeProject.id, activeCut.version, edit);
      if (reply._tag !== "Ok") {
        showError(reply.error);
        return;
      }
      const nextCut = reply.value;
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProject.id ? { ...p, cuts: [...p.cuts, nextCut] } : p)),
      );
      setActiveCutVersion(nextCut.version);
    },
    [binding, activeProject, activeCut, showError],
  );

  const handlePrepareMedia = useCallback(async () => {
    if (!binding || !activeProject || !activeCut) {
      return;
    }
    const reply = await binding.api.prepareMedia(activeProject.id, activeCut.version);
    if (reply._tag !== "Ok") {
      showError(reply.error);
      return;
    }
    setActiveJob({
      jobId: reply.value,
      kind: "prepare",
      stage: "copying",
      done: 0,
      total: 1,
    });
  }, [binding, activeProject, activeCut, showError]);

  const handleRecordVoiceOver = useCallback(
    async (voiceId: string, corrections: ReadonlyArray<VoiceCorrection>) => {
      if (!binding || !activeProject || !activeCut) {
        return;
      }
      const reply = await binding.api.recordVoiceOver(
        activeProject.id,
        activeCut.version,
        voiceId,
        corrections,
      );
      if (reply._tag !== "Ok") {
        showError(reply.error);
        return;
      }
      setActiveJob({
        jobId: reply.value,
        kind: "voice",
        stage: "recording",
        done: 0,
        total: 2,
      });
    },
    [binding, activeProject, activeCut, showError],
  );

  const handlePickMusic = useCallback(async () => {
    if (!binding || !activeProject || !activeCut) {
      return;
    }
    const reply = await binding.api.pickMusic(activeProject.id, activeCut.version);
    if (reply._tag !== "Ok") {
      showError(reply.error);
      return;
    }
    if (reply.value) {
      setActiveJob({
        jobId: reply.value,
        kind: "music",
        stage: "preparing",
        done: 0,
        total: 1,
      });
    }
  }, [binding, activeProject, activeCut, showError]);

  const handleOpenExport = useCallback(async () => {
    if (!binding || !activeProject || !activeCut) {
      return;
    }
    setActiveTab("edit");
    setExportOpen(true);
    const infoReply = await binding.api.getExportInfo(activeProject.id, activeCut.version);
    if (infoReply._tag === "Ok") {
      setExportInfo(infoReply.value);
    } else {
      showError(infoReply.error);
    }
  }, [binding, activeProject, activeCut, showError]);

  const handleStartExport = useCallback(
    async (options: ExportOptions) => {
      if (!binding || !activeProject || !activeCut) {
        return;
      }
      const reply = await binding.api.exportCut(activeProject.id, activeCut.version, options);
      if (reply._tag !== "Ok") {
        showError(reply.error);
        return;
      }
      setActiveJob({
        jobId: reply.value,
        kind: "export",
        stage: "copying",
        done: 0,
        total: 5,
      });
    },
    [binding, activeProject, activeCut, showError],
  );

  const handleCancelJob = useCallback(async () => {
    if (!binding || !activeJob) {
      return;
    }
    await binding.api.cancelJob(activeJob.jobId);
  }, [binding, activeJob]);

  const handleChooseTool = useCallback(
    async (role: ToolRole, toolId: ToolId | null) => {
      if (!binding) {
        return;
      }
      const reply = await binding.api.chooseTool(role, toolId);
      if (reply._tag === "Ok") {
        setTools(reply.value);
      } else {
        showError(reply.error);
      }
    },
    [binding, showError],
  );

  const handleSelectTab = useCallback(
    (tab: ScreenTab) => {
      if (tab === "export") {
        void handleOpenExport();
        return;
      }
      setActiveTab(tab);
    },
    [handleOpenExport],
  );

  const handleSelectProject = useCallback(
    (projectId: ProjectId) => {
      if (!binding) {
        return;
      }
      const found = projects.find((p) => p.id === projectId);
      if (found) {
        void loadProjectDetails(binding.api, found);
      }
    },
    [binding, projects, loadProjectDetails],
  );

  const handleStartNewFilm = useCallback(() => {
    setActiveProjectId(null);
    setFilmName("");
    setBrief(DEFAULT_BRIEF);
    setSelectedAssetIds([]);
    setSelectedAssets([]);
    setActiveCutVersion(null);
    setPreview(null);
    setActiveTab("film");
  }, []);

  const handleSelectDevScenario = useCallback(
    (scenario: string) => {
      if (!binding?.setDevScenario) {
        return;
      }
      binding.setDevScenario(scenario);
      setDevScenario(scenario);
      setExportOpen(false);
      setExportedResult(null);
      setActiveJob(null);
      void bootstrapData(binding);
    },
    [binding, bootstrapData],
  );

  const photosSummary = useMemo(() => {
    let albumCount = 0;
    let totalInSelectedAlbums = 0;
    const selectedSet = new Set(selectedAssetIds);
    for (const album of albums) {
      const items = assetsByAlbum.get(album.id) ?? [];
      if (items.some((item) => selectedSet.has(item.id))) {
        albumCount += 1;
        totalInSelectedAlbums += items.length;
      }
    }
    return { albumCount, totalInSelectedAlbums };
  }, [albums, assetsByAlbum, selectedAssetIds]);

  const resolveThumb = useCallback(
    (assetId: AssetId) => binding?.resolveThumbnailUrl(assetId) ?? "",
    [binding],
  );

  const activeFps = activeProject
    ? activeProject.frameRate.numerator / activeProject.frameRate.denominator
    : 25;
  const activeDurationLabel = activeCut
    ? formatFramesShort(cutDurationFrames(activeCut), activeFps)
    : "0:00";

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <TopBar
        filmTitle={filmName || activeProject?.name || t.app.name}
        activeTab={exportOpen || exportedResult ? "export" : activeTab}
        canOpenFootage={selectedAssets.length > 0 || activeProject !== null}
        canOpenEdit={Boolean(activeProject && activeCut)}
        canOpenExport={Boolean(activeProject && activeCut)}
        onSelectTab={handleSelectTab}
        onOpenSettings={() => setSettingsOpen(true)}
        isDevMock={Boolean(binding?.isDevMock)}
        devScenario={devScenario}
        onSelectDevScenario={handleSelectDevScenario}
        t={t}
      />

      {activeTab === "film" ? (
        <NewFilmScreen
          projects={projects}
          activeProjectId={activeProjectId}
          damagedCount={damagedCount}
          filmName={filmName}
          brief={brief}
          onFilmNameChange={setFilmName}
          onBriefChange={setBrief}
          onSelectProject={handleSelectProject}
          onStartNewFilm={handleStartNewFilm}
          selectedAssets={selectedAssets}
          photosAlbumCount={photosSummary.albumCount}
          photosTotalInAlbums={photosSummary.totalInSelectedAlbums}
          descriptions={descriptions}
          photosAccess={photosAccess}
          onRequestPhotosAccess={() => void handleRequestPhotosAccess()}
          onOpenPickPhotos={() => void handleOpenPickPhotos()}
          onAddFromDisk={() => void handleAddFromDisk()}
          tools={tools}
          onOpenSettings={() => setSettingsOpen(true)}
          onPrimaryAction={handlePrimaryNewFilmAction}
          primaryBusy={activeJob?.kind === "describe"}
          isBridgeUnavailable={Boolean(binding?.isBridgeUnavailable)}
          resolveThumbnailUrl={resolveThumb}
          t={t}
        />
      ) : activeTab === "footage" ? (
        <FootageScreen
          assets={selectedAssets}
          descriptions={descriptions}
          describingJob={
            activeJob?.kind === "describe" ? { done: activeJob.done, total: activeJob.total } : null
          }
          planningJob={
            activeJob?.kind === "plan" ? { done: activeJob.done, total: activeJob.total } : null
          }
          canDescribe={tools.describe !== null}
          canPlan={tools.plan !== null}
          onCancelJob={() => void handleCancelJob()}
          onDescribeRemaining={() => requireAiConsent(() => void startDescribe())}
          onAddFootage={() => void handleOpenPickPhotos()}
          onBuildFilm={handleBuildFilm}
          resolveThumbnailUrl={resolveThumb}
          t={t}
        />
      ) : activeProject ? (
        <EditScreen
          key={activeCut?.id ?? "empty"}
          project={activeProject}
          cut={activeCut}
          previousCut={previousCut}
          allCuts={activeProject.cuts}
          preview={activePreview}
          assets={selectedAssets}
          changesByCutId={changesByCutId}
          reportedVoiceProblems={activeCut ? (voiceProblemsByCutId.get(activeCut.id) ?? []) : []}
          voices={voices}
          onlyBasicVoices={onlyBasicVoices}
          selectedVoiceId={selectedVoiceId}
          onSelectVoiceId={setSelectedVoiceId}
          revising={activeJob?.kind === "revise"}
          preparingMedia={activeJob?.kind === "prepare"}
          recordingVoice={activeJob?.kind === "voice"}
          onSelectVersion={setActiveCutVersion}
          onRevise={handleRevise}
          onManualEdit={(edit) => void handleManualEdit(edit)}
          onPrepareMedia={() => void handlePrepareMedia()}
          onRecordVoiceOver={(voiceId, corrections) =>
            void handleRecordVoiceOver(voiceId, corrections)
          }
          onPickMusic={() => void handlePickMusic()}
          onBackToFootage={() => setActiveTab("footage")}
          resolveThumbnailUrl={resolveThumb}
          t={t}
        />
      ) : null}

      {/* Screen 2: Pick from Photos */}
      {pickPhotosOpen ? (
        <PickPhotosDialog
          open={pickPhotosOpen}
          onOpenChange={setPickPhotosOpen}
          photosAccess={photosAccess}
          onRequestPhotosAccess={() => void handleRequestPhotosAccess()}
          albums={albums}
          assetsByAlbum={assetsByAlbum}
          descriptions={descriptions}
          initialSelectedIds={selectedAssetIds}
          quality={descriptionQuality}
          onQualityChange={setDescriptionQuality}
          onConfirm={(ids) => void handleConfirmPhotos(ids)}
          resolveThumbnailUrl={resolveThumb}
          t={t}
        />
      ) : null}

      {/* Screen 6: Export */}
      {activeProject && activeCut ? (
        <ExportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          filmName={activeProject.name}
          version={activeCut.version}
          exportInfo={exportInfo}
          exportingJob={
            activeJob?.kind === "export"
              ? { stage: activeJob.stage, done: activeJob.done, total: activeJob.total }
              : null
          }
          onExport={(options) => void handleStartExport(options)}
          onCancelJob={() => void handleCancelJob()}
          t={t}
        />
      ) : null}

      {/* Screen 7: Exported */}
      {activeProject && activeCut && exportedResult ? (
        <ExportedDialog
          open={Boolean(exportedResult)}
          onOpenChange={(open) => {
            if (!open) {
              setExportedResult(null);
            }
          }}
          filmName={activeProject.name}
          durationLabel={activeDurationLabel}
          usedShotsCount={activeCut.video.length}
          files={exportedResult.files}
          folderId={exportedResult.folderId}
          onShowInFinder={(folderId) => void binding?.api.showInFinder(folderId)}
          t={t}
        />
      ) : null}

      {/* First-use AI consent dialog */}
      <ConsentDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        tools={tools}
        onConfirm={handleConfirmConsent}
        onOpenSettings={() => {
          setConsentOpen(false);
          setSettingsOpen(true);
        }}
        t={t}
      />

      {/* Settings dialog */}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        language={language}
        onLanguageChange={handleLanguageChange}
        tools={tools}
        onChooseTool={(role, toolId) => void handleChooseTool(role, toolId)}
        t={t}
      />

      <ToastViewport
        controller={toaster}
        closeLabel={t.common.dismiss}
        regionLabel={t.common.notifications}
      />
    </div>
  );
}
