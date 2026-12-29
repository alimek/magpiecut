import type {
  AlbumId,
  AssetId,
  Cut,
  CutEdit,
  ClipId,
  DescriptionQuality,
  DesktopApi,
  DesktopError,
  FootageItem,
  MenuAction,
  PhotosAccess,
  ProjectId,
  Tool,
  ToolId,
  Tools,
  VideoClip,
} from "@magpiecut/core";
import {
  Banner,
  LogoMark,
  ToastViewport,
  UpdateNotice,
  createToastController,
} from "@magpiecut/ui";
import {
  useCallback,
  useLayoutEffect,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentProps } from "react";
import { CloudDescribeDialog } from "./components/cloud-describe-dialog.tsx";
import { needsDescription } from "@magpiecut/core";
import { SettingsDialog } from "./components/settings-dialog.tsx";
import { LiveJobStatus } from "./components/job-progress.tsx";
import { ToolChoiceDialog } from "./components/tool-choice-dialog.tsx";
import { ToolLine } from "./components/tool-line.tsx";
import { TopBar } from "./components/top-bar.tsx";
import { buildPausedJobModel } from "./rules/tool-rules.ts";
import type { ScreenTab } from "./components/top-bar.tsx";
import { correctionDraft } from "./hooks/correction-draft.ts";
import { useEditSession } from "./hooks/use-edit-session.ts";
import { useLiveValue } from "./hooks/live-value.ts";
import type { LiveValue } from "./hooks/live-value.ts";
import { useExportFolder } from "./hooks/use-export-folder.ts";
import { useJobs } from "./hooks/use-jobs.ts";
import { useOwnVoice } from "./hooks/use-own-voice.ts";
import type { EndedJob, JobProgress } from "./hooks/use-jobs.ts";
import { useProjects } from "./hooks/use-projects.ts";
import { useUpdates } from "./hooks/use-updates.ts";
import { getInitialLanguage, getMessages, persistLanguage } from "./i18n/index.ts";
import type { Language } from "./i18n/index.ts";
import { cutDurationFrames, describeCutContents, formatFramesShort } from "./rules/edit-rules.ts";
import type { RemovedFootageEntry } from "./rules/footage-rules.ts";
import { carryDrafts, changeDraft, NO_LINE_DRAFTS } from "./rules/voice-drafts.ts";
import type { VoiceDrafts } from "./rules/voice-drafts.ts";
import { EditScreen } from "./screens/edit-screen.tsx";
import type { LeftTab } from "./screens/edit-screen.tsx";
import type { Narration } from "./screens/edit/audio-panel.tsx";
import { ExportDialog } from "./screens/export-dialog.tsx";
import type { ExportInfoState } from "./screens/export-dialog.tsx";
import { ExportedDialog } from "./screens/exported-dialog.tsx";
import { FootageScreen } from "./screens/footage-screen.tsx";
import { jobLabel } from "./rules/job-label.ts";
import { LibraryScreen } from "./screens/library/library-screen.tsx";
import { NewFilmScreen } from "./screens/new-film-screen.tsx";
import { PickPhotosDialog } from "./screens/pick-photos-dialog.tsx";

const TEXT_FIELD =
  'textarea,input:not([type]),input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="password"],[type="tel"],[type="number"]),[contenteditable]:not([contenteditable="false"])';
const EMPTY_TOOLS: Tools = { installed: [], describe: null, plan: null, pictures: null };

function isFocusableElement(el: Element | null): el is HTMLElement {
  return el !== null && "focus" in el && typeof el.focus === "function";
}

export function App() {
  const api = typeof window !== "undefined" ? window.magpie : undefined;
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const t = useMemo(() => getMessages(language), [language]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  if (!api) {
    return (
      <main className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-canvas p-8 text-center text-ink">
        <LogoMark size={48} />
        <h1 className="m-0 text-xl font-semibold">{t.app.bridgeUnavailableTitle}</h1>
        <p className="m-0 max-w-md text-md text-secondary">{t.app.bridgeUnavailableDescription}</p>
      </main>
    );
  }

  return (
    <ConnectedApp
      api={api}
      language={language}
      onLanguageChange={(next) => {
        setLanguage(next);
        persistLanguage(next);
      }}
    />
  );
}

/** An export reports many times a second. Only the dialog is drawn again for it. */
function LiveExportDialog({
  exporting,
  progress,
  ...props
}: Omit<ComponentProps<typeof ExportDialog>, "exportingJob"> & {
  readonly exporting: boolean;
  readonly progress: LiveValue<JobProgress | null>;
}) {
  const job = useLiveValue(progress, (value) => value);
  return <ExportDialog {...props} exportingJob={exporting ? job : null} />;
}

interface ConnectedAppProps {
  readonly api: DesktopApi;
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
}

/** A running job can hold up a save. After this long the user decides. */
const SAVE_BEFORE_CLOSE_MS = 5000;

function ConnectedApp({ api, language, onLanguageChange }: ConnectedAppProps) {
  const t = useMemo(() => getMessages(language), [language]);
  const toaster = useMemo(() => createToastController(), []);

  const [activeTab, setActiveTab] = useState<ScreenTab>("library");
  // Kept here, because the edit screen goes away when another tab opens.
  const [editTab, setEditTab] = useState<LeftTab>("script");
  // The lines that limit the film stay marked until the user leaves them.
  const [limitsShownFrom, setLimitsShownFrom] = useState<ClipId | null>(null);
  const [voiceDrafts, setVoiceDrafts] = useState<VoiceDrafts>(() => new Map());
  const [filmUnsaved, setFilmUnsaved] = useState(false);
  const [pickPhotosOpen, setPickPhotosOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInfoState, setExportInfoState] = useState<ExportInfoState | null>(null);
  const exportLookupSeqRef = useRef(0);
  const [descriptionQuality, setDescriptionQuality] = useState<DescriptionQuality>("automatic");
  const libraryMainRef = useRef<HTMLElement | null>(null);
  const filmMainRef = useRef<HTMLElement | null>(null);
  const footageMainRef = useRef<HTMLElement | null>(null);
  const pickerReturnFocusRef = useRef<HTMLElement | null>(null);
  const shouldFocusTabRef = useRef(false);
  const [rememberedAlbums, setRememberedAlbums] = useState<
    ReadonlyMap<string, ReadonlyArray<AlbumId>>
  >(() => new Map());
  const [albumTitlesByAsset, setAlbumTitlesByAsset] = useState<ReadonlyMap<AssetId, string>>(
    () => new Map(),
  );
  // Only advances when switching to another film or starting a new one (not when autosave assigns
  // an ID to the current draft), so open UI like Chosen files and Undo stays intact.
  const [filmSessionKey, setFilmSessionKey] = useState(0);

  const switchTab = useCallback((tab: ScreenTab, moveFocus = true) => {
    shouldFocusTabRef.current = moveFocus;
    setActiveTab(tab);
  }, []);

  useEffect(() => {
    if (!shouldFocusTabRef.current) {
      return;
    }
    shouldFocusTabRef.current = false;
    const frame = requestAnimationFrame(() => {
      if (activeTab === "library") {
        libraryMainRef.current?.focus();
      } else if (activeTab === "film") {
        filmMainRef.current?.focus();
      } else if (activeTab === "footage") {
        footageMainRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab]);

  const openPickPhotos = useCallback(() => {
    const active = document.activeElement;
    pickerReturnFocusRef.current = isFocusableElement(active) ? active : null;
    setPickPhotosOpen(true);
  }, []);

  const handlePickPhotosOpenChange = useCallback(
    (next: boolean) => {
      setPickPhotosOpen(next);
      if (!next) {
        const target = pickerReturnFocusRef.current;
        requestAnimationFrame(() => {
          if (target?.isConnected) {
            target.focus();
          } else if (activeTab === "film") {
            filmMainRef.current?.focus();
          } else if (activeTab === "footage") {
            footageMainRef.current?.focus();
          }
        });
      }
    },
    [activeTab],
  );

  const [tools, setTools] = useState<Tools>(EMPTY_TOOLS);
  const [toolsLoaded, setToolsLoaded] = useState(false);
  const [toolGuides, setToolGuides] = useState<
    ReadonlyArray<{ readonly id: Tool; readonly name: string }>
  >([]);
  const [photosAccess, setPhotosAccess] = useState<PhotosAccess>("notDetermined");
  const [appVersion, setAppVersion] = useState("");

  const [cloudPromptIds, setCloudPromptIds] = useState<{
    readonly cloudIds: ReadonlyArray<AssetId>;
    readonly localIds: ReadonlyArray<AssetId>;
  } | null>(null);

  const showError = useCallback(
    (code: DesktopError) => {
      toaster.show(t.errors[code], { tone: "error" });
    },
    [toaster, t],
  );

  const reloadTools = useCallback(async () => {
    const reply = await api.getTools();
    if (reply._tag === "Ok") {
      setTools(reply.value);
    }
    setToolsLoaded(true);
  }, [api]);

  const openSettings = useCallback(() => {
    setSettingsOpen(true);
    void reloadTools();
  }, [reloadTools]);

  const showWarning = useCallback(
    (message: string) => {
      toaster.show(message, { tone: "warning" });
    },
    [toaster],
  );

  const setCutVersionRef = useRef<(version: number | null) => void>(() => {});
  const refreshPreviewRef = useRef<() => void>(() => {});
  const activeProjectIdRef = useRef<ProjectId | null>(null);

  const proj = useProjects({
    api,
    language,
    onError: showError,
    onWarning: showWarning,
    onUnsavedChange: setFilmUnsaved,
    onProjectLoaded: useCallback(
      (project) => {
        const saved = localStorage.getItem("magpiecut.version." + project.id);
        const cut = project.cuts.find(({ id }) => id === saved) ?? project.cuts.at(-1);
        setCutVersionRef.current(cut?.version ?? null);
        switchTab(cut ? "edit" : "film", false);
        setEditTab("script");
        setLimitsShownFrom(null);
      },
      [switchTab],
    ),
    t,
  });

  const { appendCutToProject } = proj;
  const showCut = useCallback(
    (projectId: ProjectId, cut: Cut, from: Cut) => {
      appendCutToProject(projectId, cut);
      setVoiceDrafts((prev) => carryDrafts(prev, from.id, cut));
    },
    [appendCutToProject],
  );
  const showEditTab = useCallback((tab: LeftTab) => {
    setEditTab(tab);
    setLimitsShownFrom(null);
  }, []);
  const edit = useEditSession({
    api,
    activeProject: proj.activeProject,
    voiceLanguage: proj.brief.voiceLanguage,
    onCutCreated: showCut,
    onError: showError,
  });

  useEffect(() => {
    setCutVersionRef.current = edit.setActiveCutVersion;
    refreshPreviewRef.current = edit.refreshPreview;
    activeProjectIdRef.current = proj.activeProjectId;
  }, [edit.setActiveCutVersion, edit.refreshPreview, proj.activeProjectId]);

  const showJobError = useCallback(
    (code: DesktopError) => {
      showError(code);
      if (code === "ToolFailed" || code === "ToolTimedOut" || code === "ToolMissing") {
        void reloadTools();
      }
    },
    [showError, reloadTools],
  );
  const voiceEndRef = useRef<(event: EndedJob) => boolean>(() => false);
  const jobs = useJobs({
    api,
    onDescribed: proj.mergeDescription,
    onCutReady: useCallback(
      (cut, kind, source, frameRate) => {
        if (source) {
          if (source.version === cut.version) {
            return;
          }
          appendCutToProject(source.projectId, cut, frameRate);
        } else {
          void proj.reloadProjects(false);
        }
        const from = proj.projects
          .find(({ id }) => id === source?.projectId)
          ?.cuts.find(({ version }) => version === source?.version);
        if (from) {
          setVoiceDrafts((prev) => carryDrafts(prev, from.id, cut));
        }
        if (source && source.projectId !== activeProjectIdRef.current) {
          return;
        }
        if (source?.version && source.version !== edit.activeCut?.version) {
          return;
        }
        edit.setActiveCutVersion(cut.version);
        if (kind === "plan") {
          const title = cut.titles.find(({ style }) => style === "opening")?.text;
          if (title && ["", t.newFilm.newFilmButton].includes(proj.filmName.trim())) {
            proj.updateFilmName(title.replaceAll(/\s+/g, " ").trim());
          }
          switchTab("edit", false);
        }
      },
      [proj, edit, switchTab, appendCutToProject, t],
    ),
    onPrepareCompleted: useCallback((jobProjectId) => {
      if (jobProjectId && jobProjectId !== activeProjectIdRef.current) {
        return;
      }
      refreshPreviewRef.current();
    }, []),
    onEnded: (event) => {
      if (event.kind === "revise" || event.kind === "pictures" || event.kind === "plan") {
        void reloadTools();
      }
      if (event.kind === "revise") {
        return;
      }
      if (voiceEndRef.current(event)) {
        return;
      }
      if (event._tag === "Completed" && event.kind === "describe") {
        void reloadTools();
      } else if (event._tag === "Cancelled") {
        toaster.show(t.common.cancelled, { tone: "neutral" });
      } else if (event._tag === "Failed") {
        if (event.error === "MusicUnusable" && event.reason === "tooShort") {
          toaster.show(t.edit.audioPanel.musicTooShort, { tone: "error" });
        } else if (
          activeTab === "footage" &&
          event.kind === "describe" &&
          (event.error === "ToolFailed" || event.error === "ToolTimedOut")
        ) {
          // The banner on this screen says it, with "Choose what's next".
          void reloadTools();
        } else if (event.filenames?.length) {
          // Stays until it's closed: the user needs the name to find the shots.
          toaster.show(t.unreadableFiles.title(event.filenames), {
            description: t.unreadableFiles.description(event.filenames.length),
            duration: Infinity,
            tone: "error",
          });
        } else {
          showJobError(event.error);
        }
      }
    },
    onError: showJobError,
  });

  const updates = useUpdates({
    api,
    busy: jobs.activeJob !== null,
    onError: showError,
  });

  const { activeCut } = edit;
  const lineDrafts = (activeCut && voiceDrafts.get(activeCut.id)) ?? NO_LINE_DRAFTS;
  const findLine = (projectId: ProjectId, lineId: ClipId) =>
    activeCut && projectId === proj.activeProjectId
      ? { projectId, version: activeCut.version, lineId, text: lineDrafts.get(lineId) ?? null }
      : null;
  const ownVoice = useOwnVoice({
    api,
    findLine,
    onStarted: (jobId, { projectId, version }) =>
      jobs.trackJob(jobId, "voice", { stage: "recording", done: 0, total: 1 }, projectId, version),
    onError: showError,
    isShown: (projectId) =>
      projectId === proj.activeProjectId && activeTab === "edit" && editTab === "audio",
  });
  useEffect(() => {
    voiceEndRef.current = ownVoice.handleEnd;
  }, [ownVoice.handleEnd]);

  const withLine = (lineId: ClipId, run: typeof ownVoice.record) => {
    const target = proj.activeProjectId && findLine(proj.activeProjectId, lineId);
    if (target) {
      void run(target);
    }
  };
  const narration: Narration = {
    drafts: lineDrafts,
    // Lines of two films can have the same ID.
    own: ownVoice.line?.projectId === proj.activeProjectId ? ownVoice : { ...ownVoice, line: null },
    onDraftChange: (lineId, text) => {
      if (activeCut) {
        setVoiceDrafts((prev) => changeDraft(prev, activeCut, lineId, text));
      }
    },
    onApplyLine: ({ id, recording }) => {
      const text = lineDrafts.get(id);
      if (!proj.activeProjectId || !activeCut || text === undefined) {
        return;
      }
      // The voice that spoke the line speaks its new words. Nobody else can speak for the user.
      if (recording && edit.voices.some((voice) => voice.id === recording.voiceId)) {
        void jobs.startVoiceOver(proj.activeProjectId, activeCut.version, recording.voiceId, [
          { id, text },
        ]);
      } else {
        void edit.applyChange((project, version) =>
          api.correctVoiceLine(project, version, id, text),
        );
      }
    },
    onRecordLine: (lineId) => withLine(lineId, ownVoice.record),
    onContinueRecording: (lineId) => withLine(lineId, ownVoice.start),
    onImportLine: (lineId) => withLine(lineId, ownVoice.importFile),
    onRemoveRecording: (lineId) =>
      void edit.applyChange((project, version) => api.removeRecording(project, version, lineId)),
    getRecordingUrl: async (lineId) => {
      if (!proj.activeProjectId || !activeCut) {
        return null;
      }
      const reply = await api.getRecordingUrl(proj.activeProjectId, activeCut.version, lineId);
      if (reply._tag === "Ok") {
        return reply.value;
      }
      showError(reply.error);
      return null;
    },
  };

  // Words and recordings that only this window has.
  const narrationUnsaved = voiceDrafts.size > 0 || ownVoice.unsaved;
  useEffect(() => {
    void api.setUnsaved(filmUnsaved || narrationUnsaved);
  }, [api, filmUnsaved, narrationUnsaved]);

  // Bootstrap startup data (reads nothing from Photos on start)
  useEffect(() => {
    let active = true;
    const stopTools = api.onToolsChanged(() => {
      void api.getTools().then((reply) => {
        if (!active) {
          return;
        }
        if (reply._tag === "Ok") {
          setTools(reply.value);
        }
        setToolsLoaded(true);
      });
    });
    void Promise.all([
      api.getTools(),
      api.getToolGuides(),
      api.photosAccess(),
      api.getAppVersion(),
    ]).then(([toolsReply, guidesReply, accessReply, versionReply]) => {
      if (!active) {
        return;
      }
      if (toolsReply._tag === "Ok") {
        setTools(toolsReply.value);
      }
      setToolsLoaded(true);
      if (guidesReply._tag === "Ok") {
        setToolGuides(guidesReply.value.map(({ id, name }) => ({ id, name })));
      }
      if (accessReply._tag === "Ok") {
        setPhotosAccess(accessReply.value);
      }
      if (versionReply._tag === "Ok") {
        setAppVersion(versionReply.value);
      }
    });
    void proj.reloadProjects(true);
    let checkingPhotos = false;
    const onWindowFocus = () => {
      if (checkingPhotos) {
        return;
      }
      checkingPhotos = true;
      void api
        .photosAccess()
        .then((reply) => {
          if (active && reply._tag === "Ok") {
            setPhotosAccess(reply.value);
          }
        })
        .finally(() => {
          checkingPhotos = false;
        });
    };
    window.addEventListener("focus", onWindowFocus);
    return () => {
      active = false;
      stopTools();
      window.removeEventListener("focus", onWindowFocus);
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  const canOpenExport = Boolean(proj.activeProject && edit.activeCut);

  // Switching films or replacing the focused control (Send, Cancel, a retry) removes it.
  const lastFocused = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const last = lastFocused.current;
    if (document.activeElement === document.body && last && !last.isConnected) {
      lastFocused.current = null;
      document
        .querySelector<HTMLElement>('nav [role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
    }
  }, [activeTab, activeCut?.id, jobs.activeJob, proj.activeProjectId, jobs.corrections]);
  const canUndo = activeTab === "edit" && !!edit.previousCut;
  const canRedo = activeTab === "edit" && edit.canRedo;
  // Give native text controls their own undo manager. A sheet never changes the cut behind it.
  useEffect(() => {
    let last: string | undefined;
    const sync = () => {
      const focused = document.activeElement;
      const textFocus = !!focused?.closest(TEXT_FIELD);
      const modal = !!focused?.closest('[role="dialog"],[role="listbox"]');
      const mode = textFocus ? "text" : modal ? "modal" : "history";
      if (mode === last) {
        return;
      }
      last = mode;
      void api.setMenuState({
        language,
        canExport: canOpenExport,
        textFocus,
        canUndo: canUndo && !modal,
        canRedo: canRedo && !modal,
      });
    };
    const afterFocus = () => {
      lastFocused.current = document.activeElement;
      sync();
    };
    const afterBlur = () => queueMicrotask(sync);
    sync();
    document.addEventListener("focusin", afterFocus);
    document.addEventListener("focusout", afterBlur);
    return () => {
      document.removeEventListener("focusin", afterFocus);
      document.removeEventListener("focusout", afterBlur);
    };
  }, [api, language, canOpenExport, canUndo, canRedo]);

  const fetchExportInfo = useCallback(
    async (projectId: ProjectId, version: number) => {
      const seq = exportLookupSeqRef.current + 1;
      exportLookupSeqRef.current = seq;
      setExportInfoState({ _tag: "loading", projectId, version });
      const infoReply = await api.getExportInfo(projectId, version);
      if (exportLookupSeqRef.current !== seq) {
        return;
      }
      if (infoReply._tag === "Ok") {
        setExportInfoState({ _tag: "ready", projectId, version, info: infoReply.value });
      } else {
        setExportInfoState({ _tag: "error", projectId, version, error: infoReply.error });
      }
    },
    [api],
  );

  const copyText = async (text: string) => {
    const reply = await api.copyText(text);
    if (reply._tag !== "Ok") {
      showError(reply.error);
    }
    return reply._tag === "Ok";
  };

  const openExportDialog = useCallback(async () => {
    if (!proj.activeProject || !edit.activeCut) {
      return;
    }
    setActiveTab("edit");
    setLimitsShownFrom(null);
    setExportOpen(true);
    await fetchExportInfo(proj.activeProject.id, edit.activeCut.version);
  }, [proj.activeProject, edit.activeCut, fetchExportInfo]);

  const closeExport = () => {
    exportLookupSeqRef.current += 1;
    setExportOpen(false);
    setExportInfoState(null);
    jobs.clearExportedResult();
  };

  const showLimitingLines = (first: ClipId) => {
    closeExport();
    setActiveTab("edit");
    setEditTab("audio");
    setLimitsShownFrom(first);
  };

  // Listen for native macOS application menu shortcuts (⌘N, ⌘,, ⌘E)
  const handleMenuAction = useEffectEvent((action: MenuAction) => {
    if (action === "undo" || action === "redo") {
      if (document.activeElement?.closest(TEXT_FIELD + ',[role="dialog"],[role="listbox"]')) {
        return;
      }
      if (action === "undo" && canUndo) {
        edit.undo();
      }
      if (action === "redo" && canRedo) {
        edit.redo();
      }
    } else if (action === "settings") {
      openSettings();
    } else if (action === "new-film") {
      void proj.startNewFilm().then((ok) => {
        if (ok) {
          setFilmSessionKey((n) => n + 1);
          edit.setActiveCutVersion(null);
          switchTab("film", true);
        }
      });
    } else if (action === "export") {
      void openExportDialog();
    }
  });
  useEffect(() => api.onMenuAction((action) => handleMenuAction(action)), [api]);

  // The window waits with closing while something typed isn't saved.
  const { flushProjectUpdate } = proj;
  const hasNarrationUnsaved = useEffectEvent(() => narrationUnsaved);
  useEffect(() => {
    let asking = false;
    const agrees = async (question: typeof t.closeUnsaved) => {
      const reply = await api.confirmAction({ ...question, destructive: true });
      return reply._tag === "Ok" && reply.value;
    };
    const saveOrAsk = async () => {
      const saved = await Promise.race([
        flushProjectUpdate(),
        new Promise<false>((resolve) => {
          setTimeout(resolve, SAVE_BEFORE_CLOSE_MS, false);
        }),
      ]);
      if (!saved) {
        return agrees(t.closeUnsaved);
      }
      return !hasNarrationUnsaved() || agrees(t.closeNarration);
    };
    return api.onCloseRequested(() => {
      if (asking) {
        return;
      }
      asking = true;
      void saveOrAsk()
        .then((close) => api.answerClose(close))
        .finally(() => {
          asking = false;
        });
    });
  }, [api, t, flushProjectUpdate]);

  // Close export modal once Exported arrives
  const exportDialogOpen = exportOpen && !jobs.exportedResult;
  const exportFolder = useExportFolder({
    api,
    projectId: exportDialogOpen ? (proj.activeProject?.id ?? null) : null,
    onError: showError,
  });

  const requireAiConsent = useCallback(
    (role: "describe" | "plan", action: () => void, toolsOverride?: Tools) => {
      const current = (toolsOverride ?? tools)[role];
      if (!current) {
        showError("ToolMissing");
        return;
      }
      void api.requestAiConsent(role, current.tool).then((reply) => {
        if (reply._tag !== "Ok") {
          showError(reply.error);
        } else if (reply.value) {
          action();
        }
      });
    },
    [api, tools, showError],
  );
  const runDescribeIds = useCallback(
    async (
      ids: ReadonlyArray<AssetId>,
      quality: DescriptionQuality,
      downloads: ReadonlyArray<AssetId> = [],
    ) => {
      if (ids.length === 0) {
        switchTab("footage", true);
        return;
      }
      const project = await proj.ensureProjectExists();
      if (!project) {
        return;
      }
      switchTab("footage", true);
      await jobs.startDescribe(ids, quality, language, downloads, project.id);
    },
    [proj, jobs, language, switchTab],
  );

  const requestDescribe = useCallback(
    (targetIds?: ReadonlyArray<AssetId>, toolsOverride?: Tools) => {
      const candidateIds = targetIds ?? proj.selectedAssetIds;
      const candidates = new Set(candidateIds);
      const undescribedAssets = proj.selectedAssets.filter(
        (item) =>
          candidates.has(item.id) &&
          needsDescription(proj.descriptions.get(item.id), descriptionQuality),
      );
      if (undescribedAssets.length === 0) {
        switchTab("footage", true);
        return;
      }
      const cloudIds = undescribedAssets.flatMap((a) =>
        a.availability === "cloudOnly" ? [a.id] : [],
      );
      const localIds = undescribedAssets.flatMap((a) => (a.availability === "local" ? [a.id] : []));
      if (cloudIds.length > 0) {
        setCloudPromptIds({ cloudIds, localIds });
        return;
      }
      requireAiConsent(
        "describe",
        () => {
          void runDescribeIds(localIds, descriptionQuality);
        },
        toolsOverride,
      );
    },
    [
      proj.selectedAssetIds,
      proj.descriptions,
      proj.selectedAssets,
      requireAiConsent,
      runDescribeIds,
      descriptionQuality,
      switchTab,
    ],
  );

  const handleContinueDescribeWithTool = useCallback(
    async (toolId: ToolId): Promise<boolean> => {
      const reply = await api.chooseTool("describe", toolId);
      if (reply._tag !== "Ok") {
        showError(reply.error);
        return false;
      }
      setTools(reply.value);
      // Native consent was cancelled or the tool is unavailable: never send footage.
      if (reply.value.describe?.tool !== toolId) {
        return false;
      }
      requestDescribe(undefined, reply.value);
      return true;
    },
    [api, showError, requestDescribe],
  );

  const handleOpenToolGuide = useCallback(
    async (toolId: ToolId) => {
      const reply = await api.openToolGuide(toolId);
      if (reply._tag !== "Ok") {
        showError(reply.error);
      }
    },
    [api, showError],
  );

  const handleOpenPhotosSettings = useCallback(async () => {
    const reply = await api.openPhotosSettings();
    if (reply._tag !== "Ok") {
      showError(reply.error);
    }
  }, [api, showError]);

  const { removeAsset, removeAllAssets, restoreAssets } = proj;

  const handleRemoveAsset = useCallback(
    async (assetId: AssetId) => {
      await removeAsset(assetId);
      toaster.show(t.footage.removedToast, { tone: "neutral" });
    },
    [removeAsset, toaster, t],
  );

  const handleRemoveFilmAsset = useCallback(
    (assetId: AssetId) => {
      void removeAsset(assetId);
    },
    [removeAsset],
  );

  const handleRemoveAllFilmAssets = useCallback(() => {
    void removeAllAssets();
  }, [removeAllAssets]);

  const handleRestoreFilmAssets = useCallback(
    (entries: ReadonlyArray<RemovedFootageEntry>) => {
      void restoreAssets(entries);
    },
    [restoreAssets],
  );

  const handleFilmContextMenu = useCallback(
    async (projectId: ProjectId) => {
      const reply = await api.showContextMenu([
        { id: "open", label: t.contextMenu.openFilm },
        { id: "new", label: t.contextMenu.newFilm },
      ]);
      if (reply._tag !== "Ok" || !reply.value) {
        return;
      }
      if (reply.value === "open") {
        const ok = await proj.selectProject(projectId);
        if (ok) {
          setFilmSessionKey((n) => n + 1);
        }
      } else if (reply.value === "new") {
        const ok = await proj.startNewFilm();
        if (ok) {
          setFilmSessionKey((n) => n + 1);
          edit.setActiveCutVersion(null);
        }
      }
    },
    [api, t, proj, edit],
  );

  const busyReason = jobs.activeJob
    ? t.common.busyReason(jobLabel(jobs.activeJob.kind, jobs.activeJob.stage, t))
    : null;

  const updateNoticeNode = (() => {
    if (!updates.visible) {
      return null;
    }
    const { state } = updates;
    if (state._tag === "Downloading") {
      return (
        <UpdateNotice
          tone="downloading"
          title={t.updates.downloadingTitle(state.version)}
          progress={state.percent}
        />
      );
    }
    if (state._tag === "Ready") {
      return (
        <UpdateNotice
          tone="ready"
          title={t.updates.readyTitle(state.version)}
          notesLabel={t.updates.whatsNew}
          notes={state.notes}
          {...(busyReason ? { busyNote: t.updates.busyNote } : null)}
          primaryAction={{
            label: t.updates.restartAndInstall,
            onClick: () => void updates.installNow(),
            disabled: !updates.canInstall,
            ...(busyReason ? { title: busyReason } : null),
          }}
          secondaryAction={{
            label: t.updates.later,
            onClick: updates.dismiss,
          }}
        />
      );
    }
    if (state._tag === "Installing") {
      return <UpdateNotice tone="installing" title={t.updates.installingTitle} progress={null} />;
    }
    if (state._tag === "Failed") {
      return (
        <UpdateNotice
          tone="failed"
          title={t.updates.failedTitle}
          description={t.updates.reasons[state.reason]}
          {...(state.reason !== "ReadOnly"
            ? {
                primaryAction: {
                  label: t.common.retry,
                  onClick: () => void updates.retryCheck(),
                },
              }
            : null)}
          secondaryAction={{
            label: t.common.dismiss,
            onClick: updates.dismiss,
          }}
        />
      );
    }
    return null;
  })();

  const handleAssetContextMenu = useCallback(
    async (asset: FootageItem, isDescribed: boolean) => {
      const items = [
        { id: "inspect", label: t.contextMenu.inspectClip },
        ...(!isDescribed && tools.describe && !busyReason
          ? [{ id: "describe", label: t.contextMenu.describeClip }]
          : []),
        { id: "remove", label: t.contextMenu.removeFromFilm, destructive: true },
      ];
      const reply = await api.showContextMenu(items);
      if (reply._tag !== "Ok" || !reply.value) {
        return;
      }
      if (reply.value === "describe") {
        requestDescribe([asset.id]);
      } else if (reply.value === "remove") {
        void handleRemoveAsset(asset.id);
      }
    },
    [api, t, tools.describe, busyReason, requestDescribe, handleRemoveAsset],
  );

  const handleManualEdit = useCallback(
    async (operation: CutEdit) => {
      if (operation._tag === "Remove") {
        const clip = edit.activeCut?.video.find((shot) => shot.id === operation.id);
        if (!clip || !edit.activeCut) {
          return false;
        }
        if (edit.activeCut.video.length === 1) {
          showWarning(t.edit.lastShot);
          return false;
        }
        const confirm = await api.confirmAction({
          title: t.contextMenu.confirmRemoveTitle,
          message: t.contextMenu.confirmRemoveMessage(clip.label),
          confirmLabel: t.contextMenu.confirmRemoveAction,
          cancelLabel: t.common.cancel,
          destructive: true,
        });
        if (confirm._tag !== "Ok" || !confirm.value) {
          return false;
        }
      }
      return edit.applyManualEdit(operation);
    },
    [api, t, edit, showWarning],
  );

  const handleTimelineClipContextMenu = useCallback(
    async (clip: VideoClip, fps: number, onJump: () => void) => {
      const reply = await api.showContextMenu([
        { id: "jump", label: t.contextMenu.jumpToClip },
        {
          id: "shorter",
          label: t.contextMenu.trimShorter,
          disabled: clip.durationFrames <= fps,
        },
        { id: "longer", label: t.contextMenu.trimLonger },
        { id: "remove", label: t.contextMenu.removeClip, destructive: true },
      ]);
      if (reply._tag !== "Ok" || !reply.value) {
        return;
      }
      if (reply.value === "jump") {
        onJump();
      } else if (reply.value === "shorter") {
        await handleManualEdit({
          _tag: "Trim",
          id: clip.id,
          sourceInMs: clip.sourceInMs,
          durationFrames: Math.max(1, clip.durationFrames - fps),
        });
      } else if (reply.value === "longer") {
        await handleManualEdit({
          _tag: "Trim",
          id: clip.id,
          sourceInMs: clip.sourceInMs,
          durationFrames: clip.durationFrames + fps,
        });
      } else if (reply.value === "remove") {
        await handleManualEdit({ _tag: "Remove", id: clip.id });
      }
    },
    [api, t, handleManualEdit],
  );

  const correction = activeCut ? jobs.corrections.get(activeCut.id) : undefined;
  // The conversation already shows this job, with its own Cancel.
  const correctionShown = activeTab === "edit" && !!correction && !correction.error;
  const recovery = (cut: Cut, projectId: ProjectId) => {
    const paused = correction?.pause;
    const issue = paused ?? jobs.skipped.get(cut.id);
    const role = paused ? "plan" : "pictures";
    const model = issue && buildPausedJobModel(role, tools, issue);
    if (!issue || !model) {
      return null;
    }
    const text = t.history;
    const description =
      t.tools.fullNames[issue.tool] + " · " + t.footage.paused.reasons[issue.reason] + ".";
    return (
      <Banner
        className="w-full max-w-3xl"
        tone={paused ? "warning" : "neutral"}
        title={paused ? text.paused : text.skipped}
        description={description + (paused ? " " + text.unchanged(cut.version) : "")}
        action={
          <ToolChoiceDialog
            model={model}
            onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
            t={t}
            disabled={!!busyReason}
            label={paused ? text.choose : text.another}
            title={paused ? text.planTitle : text.pictureTitle}
            description={description}
            onContinue={async (tool) => {
              const draft = paused ? correctionDraft(cut).read().trim() : "";
              if (paused && !draft) {
                return false;
              }
              const reply = await api.chooseTool(role, tool);
              if (reply._tag !== "Ok") {
                showError(reply.error);
                return false;
              }
              setTools(reply.value);
              // A declined native confirmation returns the previous assignment.
              const choice = reply.value.jobs.find((item) => item.role === role);
              if (choice?.preference !== tool || choice.selected !== tool || choice.lastFailure) {
                return false;
              }
              if (paused && correction) {
                await jobs.startRevise(projectId, cut, draft, tool);
              } else {
                await jobs.retryPictures(projectId, cut.version, tool);
              }
              return true;
            }}
          />
        }
      />
    );
  };

  const activeFps = proj.activeProject
    ? proj.activeProject.frameRate.numerator / proj.activeProject.frameRate.denominator
    : 25;
  const activeDurationLabel = edit.activeCut
    ? formatFramesShort(cutDurationFrames(edit.activeCut), activeFps)
    : "0:00";
  const activeCutContents = useMemo(
    () => (edit.activeCut ? describeCutContents(edit.activeCut) : null),
    [edit.activeCut],
  );

  const photosSelectedIds = useMemo(() => {
    const diskIds = new Set(
      proj.selectedAssets.flatMap((item) => (item.source === "Disk" ? [item.id] : [])),
    );
    return proj.selectedAssetIds.filter((id) => !diskIds.has(id));
  }, [proj.selectedAssetIds, proj.selectedAssets]);

  const usedInCutsByAsset = useMemo(() => {
    const map = new Map<AssetId, Array<number>>();
    for (const cut of proj.activeProject?.cuts ?? []) {
      const seenInCut = new Set<AssetId>();
      for (const clip of cut.video) {
        if (seenInCut.has(clip.assetId)) {
          continue;
        }
        seenInCut.add(clip.assetId);
        const list = map.get(clip.assetId);
        if (list) {
          list.push(cut.version);
        } else {
          map.set(clip.assetId, [cut.version]);
        }
      }
    }
    return map;
  }, [proj.activeProject?.cuts]);

  const projectAlbumKey = proj.activeProjectId ?? "__draft__";

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <span className="sr-only" role="status">
        {activeTab === "edit" && activeCut ? t.edit.versionLabel(activeCut.version) : ""}
      </span>
      <TopBar
        status={
          jobs.activeJob &&
          !correctionShown && (
            <LiveJobStatus
              job={jobs.activeJob}
              progress={jobs.progress}
              onCancel={() => void jobs.cancelJob()}
              t={t}
            />
          )
        }
        filmTitle={
          activeTab === "library"
            ? t.app.name
            : proj.filmName || proj.activeProject?.name || t.app.name
        }
        activeTab={exportDialogOpen || jobs.exportedResult ? "export" : activeTab}
        canOpenFootage={proj.selectedAssets.length > 0 || proj.activeProject !== null}
        canOpenEdit={canOpenExport}
        canOpenExport={canOpenExport}
        onSelectTab={(tab, reason) => {
          if (tab === "export") {
            void openExportDialog();
          } else {
            switchTab(tab, reason !== "list-navigation");
            setLimitsShownFrom(null);
          }
        }}
        onOpenSettings={openSettings}
        t={t}
      />

      {activeTab === "library" ? (
        <LibraryScreen
          api={api}
          mainRef={libraryMainRef}
          t={t}
          language={language}
          tools={tools}
          toolsLoaded={toolsLoaded}
          onToolsChange={setTools}
          onError={showError}
          onOpenSettings={openSettings}
          updateNotice={updateNoticeNode}
          onOpenToolGuide={(id) => void handleOpenToolGuide(id)}
          photosAccess={photosAccess}
          onPhotosAccessChange={setPhotosAccess}
          onOpenPhotosSettings={() => void handleOpenPhotosSettings()}
          onUse={(item, description) => {
            if (description) {
              proj.mergeDescription(description);
            }
            void proj
              .restoreAssets([{ item, index: proj.selectedAssets.length }])
              .then(() => switchTab("film"));
          }}
        />
      ) : activeTab === "film" ? (
        <NewFilmScreen
          projects={proj.projects}
          activeProjectId={proj.activeProjectId}
          filmSessionKey={filmSessionKey}
          damagedCount={proj.damagedCount}
          saveFailed={proj.saveFailed}
          filmName={proj.filmName}
          brief={proj.brief}
          onFilmNameChange={proj.updateFilmName}
          onBriefChange={proj.updateBrief}
          onFlushBrief={() => void proj.flushProjectUpdate()}
          onSelectProject={(id) =>
            void proj.selectProject(id).then((ok) => {
              if (ok) {
                setFilmSessionKey((n) => n + 1);
              }
            })
          }
          onFilmContextMenu={(id) => void handleFilmContextMenu(id)}
          onStartNewFilm={() =>
            void proj.startNewFilm().then((ok) => {
              if (ok) {
                setFilmSessionKey((n) => n + 1);
                edit.setActiveCutVersion(null);
              }
            })
          }
          selectedAssets={proj.selectedAssets}
          albumTitlesByAsset={albumTitlesByAsset}
          descriptions={proj.descriptions}
          quality={descriptionQuality}
          photosAccess={photosAccess}
          onOpenPhotosSettings={() => void handleOpenPhotosSettings()}
          onOpenPickPhotos={openPickPhotos}
          onAddFromDisk={() => void proj.addFromDisk()}
          onRemoveAsset={handleRemoveFilmAsset}
          onRemoveAllAssets={handleRemoveAllFilmAssets}
          onRestoreAssets={handleRestoreFilmAssets}
          tools={tools}
          toolsLoaded={toolsLoaded}
          toolGuides={toolGuides}
          onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
          onOpenSettings={openSettings}
          updateNotice={updateNoticeNode}
          mainRef={filmMainRef}
          onPrimaryAction={() => requestDescribe()}
          primaryBusy={jobs.activeJob?.kind === "describe"}
          busyReason={busyReason}
          t={t}
        />
      ) : activeTab === "footage" ? (
        <FootageScreen
          assets={proj.selectedAssets}
          descriptions={proj.descriptions}
          usedInCutsByAsset={usedInCutsByAsset}
          tools={tools}
          toolsLoaded={toolsLoaded}
          quality={descriptionQuality}
          describing={jobs.activeJob?.kind === "describe"}
          planning={jobs.activeJob?.kind === "plan"}
          planningStartedAt={jobs.activeJob?.kind === "plan" ? jobs.activeJob.startedAt : null}
          progress={jobs.progress}
          busyReason={busyReason}
          canDescribe={tools.describe !== null}
          canPlan={tools.plan !== null}
          mainRef={footageMainRef}
          onCancelJob={() => void jobs.cancelJob()}
          onDescribeRemaining={() => requestDescribe()}
          onContinueDescribeWithTool={handleContinueDescribeWithTool}
          onRetryDescribeWithTool={() => requestDescribe()}
          onRemoveAsset={(assetId) => void handleRemoveAsset(assetId)}
          onAssetContextMenu={(asset, described) => void handleAssetContextMenu(asset, described)}
          onAddFootage={openPickPhotos}
          onBuildFilm={() =>
            requireAiConsent("plan", () => {
              void proj.ensureProjectExists().then((project) => {
                if (project) {
                  void jobs.startPlan(project.id);
                }
              });
            })
          }
          onOpenSettings={openSettings}
          onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
          t={t}
        />
      ) : proj.activeProject ? (
        <EditScreen
          key={proj.activeProject.id}
          project={proj.activeProject}
          cut={edit.activeCut}
          previousCut={edit.previousCut}
          allCuts={proj.activeProject.cuts}
          preview={edit.activePreview}
          soundLevels={edit.soundLevels}
          assets={proj.selectedAssets}
          changesByCutId={jobs.changesByCutId}
          leftTab={editTab}
          onLeftTabChange={showEditTab}
          narration={narration}
          limitsShownFrom={limitsShownFrom}
          voices={edit.voices}
          onlyBasicVoices={edit.onlyBasicVoices}
          selectedVoiceId={edit.selectedVoiceId}
          onSelectVoiceId={edit.setSelectedVoiceId}
          notice={activeCut && recovery(activeCut, proj.activeProject.id)}
          correction={correction}
          onCancel={() => void jobs.cancelJob()}
          onEditRequest={() => {
            if (activeCut) {
              jobs.updateCorrection(activeCut.id, null);
            }
          }}
          revisingStartedAt={jobs.activeJob?.kind === "revise" ? jobs.activeJob.startedAt : null}
          preparingMedia={jobs.activeJob?.kind === "prepare"}
          recordingVoice={jobs.activeJob?.kind === "voice" && ownVoice.line?.step._tag !== "Saving"}
          busyReason={busyReason}
          canRevise={tools.plan !== null}
          revisionToolLine={
            (busyReason && jobs.activeJob?.kind !== "revise") ||
            (correction?.pause && tools.plan === null) ? undefined : (
              <ToolLine
                job={{ kind: "revise" }}
                tools={tools}
                toolsLoaded={toolsLoaded}
                layout="stacked"
                onOpenSettings={openSettings}
                onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
                t={t}
              />
            )
          }
          onSelectVersion={edit.setActiveCutVersion}
          onBack={edit.undo}
          onRevise={(instruction) => {
            if (!proj.activeProject || !edit.activeCut) {
              return;
            }
            void jobs.startRevise(
              proj.activeProject.id,
              edit.activeCut,
              instruction,
              // The one the line under the field names.
              tools.plan?.tool ?? null,
            );
          }}
          onManualEdit={handleManualEdit}
          onTimelineClipContextMenu={(clip, fps, onJump) =>
            void handleTimelineClipContextMenu(clip, fps, onJump)
          }
          onPrepareMedia={() => {
            if (proj.activeProject && edit.activeCut) {
              void jobs.startPrepare(proj.activeProject.id, edit.activeCut.version);
            }
          }}
          onRecordVoiceOver={(voiceId, corrections) => {
            if (proj.activeProject && edit.activeCut) {
              void jobs.startVoiceOver(
                proj.activeProject.id,
                edit.activeCut.version,
                voiceId,
                corrections,
              );
            }
          }}
          onPickMusic={() => {
            if (proj.activeProject && edit.activeCut) {
              void jobs.startPickMusic(proj.activeProject.id, edit.activeCut.version);
            }
          }}
          onRemoveMusic={() =>
            void edit.applyChange((project, version) => api.removeMusic(project, version))
          }
          onBackToFootage={() => switchTab("footage", true)}
          updateNotice={updateNoticeNode}
          t={t}
        />
      ) : null}

      {pickPhotosOpen ? (
        <PickPhotosDialog
          api={api}
          open={pickPhotosOpen}
          onOpenChange={handlePickPhotosOpenChange}
          photosAccess={photosAccess}
          onPhotosAccessChange={setPhotosAccess}
          onOpenPhotosSettings={() => void handleOpenPhotosSettings()}
          onAddFromDisk={() => void proj.addFromDisk()}
          descriptions={proj.descriptions}
          onDescriptionsLoaded={proj.mergeDescriptions}
          initialSelectedIds={photosSelectedIds}
          initialAlbumIds={rememberedAlbums.get(projectAlbumKey) ?? []}
          quality={descriptionQuality}
          onQualityChange={setDescriptionQuality}
          onConfirm={(ids, chosenAlbumIds, confirmedAlbumTitles) => {
            setRememberedAlbums((prev) => new Map(prev).set(projectAlbumKey, chosenAlbumIds));
            if (confirmedAlbumTitles.size > 0) {
              setAlbumTitlesByAsset((prev) => {
                const next = new Map(prev);
                for (const [assetId, title] of confirmedAlbumTitles) {
                  next.set(assetId, title);
                }
                return next;
              });
            }
            handlePickPhotosOpenChange(false);
            void proj.confirmPhotosSelection(ids);
          }}
          onError={showError}
          t={t}
        />
      ) : null}

      {proj.activeProject && edit.activeCut && activeCutContents ? (
        <LiveExportDialog
          // Not the bare id: the Edit screen beside it has that key.
          key={`export-${proj.activeProject.id}`}
          open={exportDialogOpen}
          onOpenChange={(next) => (next ? setExportOpen(true) : closeExport())}
          projectId={proj.activeProject.id}
          filmName={proj.activeProject.name}
          version={edit.activeCut.version}
          cut={edit.activeCut}
          cutContents={activeCutContents}
          exportInfoState={exportInfoState}
          onRetryExportInfo={() => {
            if (proj.activeProject && edit.activeCut) {
              void fetchExportInfo(proj.activeProject.id, edit.activeCut.version);
            }
          }}
          folder={exportFolder.folder}
          onChangeFolder={() => void exportFolder.choose()}
          exporting={jobs.activeJob?.kind === "export"}
          progress={jobs.progress}
          busyReason={busyReason}
          onExport={(options) => {
            toaster.dismiss();
            if (proj.activeProject && edit.activeCut) {
              void jobs.startExport(proj.activeProject.id, edit.activeCut.version, options);
            }
          }}
          onCancelJob={() => void jobs.cancelJob()}
          onCopy={copyText}
          onShowLines={showLimitingLines}
          returnsFocus={limitsShownFrom === null}
          t={t}
        />
      ) : null}

      {proj.activeProject && edit.activeCut && activeCutContents && jobs.exportedResult ? (
        <ExportedDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              closeExport();
            }
          }}
          folderPath={jobs.exportedResult.folderPath}
          durationLabel={activeDurationLabel}
          usedShotsCount={edit.activeCut.video.length}
          cut={edit.activeCut}
          cutContents={activeCutContents}
          files={jobs.exportedResult.files}
          folderId={jobs.exportedResult.folderId}
          use={jobs.exportedResult.use}
          onCopy={copyText}
          onShowLines={showLimitingLines}
          returnsFocus={limitsShownFrom === null}
          onShowInFinder={(folderId) => void api.showInFinder(folderId)}
          t={t}
        />
      ) : null}

      {cloudPromptIds ? (
        <CloudDescribeDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setCloudPromptIds(null);
            }
          }}
          cloudCount={cloudPromptIds.cloudIds.length}
          localCount={cloudPromptIds.localIds.length}
          onDownloadAll={() => {
            const all = [...cloudPromptIds.localIds, ...cloudPromptIds.cloudIds];
            setCloudPromptIds(null);
            requireAiConsent("describe", () => {
              void runDescribeIds(all, descriptionQuality, cloudPromptIds.cloudIds);
            });
          }}
          onSkipCloud={() => {
            const local = [...cloudPromptIds.localIds];
            setCloudPromptIds(null);
            requireAiConsent("describe", () => {
              void runDescribeIds(local, descriptionQuality);
            });
          }}
          t={t}
        />
      ) : null}

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        language={language}
        onLanguageChange={onLanguageChange}
        tools={tools}
        toolsLoaded={toolsLoaded}
        appVersion={appVersion}
        api={api}
        onToolsChange={setTools}
        reloadTools={reloadTools}
        showError={showError}
        onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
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
