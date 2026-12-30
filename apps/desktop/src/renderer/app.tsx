import { musicSource } from "@magpiecut/core";
import type {
  Cut,
  CutEdit,
  ClipId,
  DesktopApi,
  DesktopError,
  MenuAction,
  PhotosAccess,
  ProjectId,
  ToolId,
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

import { SettingsDialog } from "./components/settings-dialog.tsx";
import { LiveJobStatus } from "./components/job-progress.tsx";
import { ToolChoiceDialog } from "./components/tool-choice-dialog.tsx";

import { TopBar } from "./components/top-bar.tsx";
import { buildPausedJobModel } from "./rules/tool-rules.ts";
import type { ScreenTab } from "./components/top-bar.tsx";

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
import {
  cutDurationFrames,
  describeCutContents,
  formatFramesShort,
  voiceLanguage,
} from "./rules/edit-rules.ts";

import { carryDrafts, changeDraft, NO_LINE_DRAFTS } from "./rules/voice-drafts.ts";
import type { VoiceDrafts } from "./rules/voice-drafts.ts";
import { Stage } from "./screens/film/stage.tsx";
import type { Details } from "./screens/film/stage.tsx";
import type { Narration } from "./screens/film/audio-panel.tsx";
import { NewFilm } from "./screens/film/new-film.tsx";
import { FilmConversation } from "./screens/film/chat.tsx";
import { RenameFilm } from "./screens/film/rename.tsx";
import { useChat, draftKey } from "./hooks/use-chat.ts";
import { useTools } from "./hooks/use-tools.ts";
import { LibraryScreen } from "./screens/library/library-screen.tsx";
import { ExportDialog } from "./screens/export-dialog.tsx";
import type { ExportInfoState } from "./screens/export-dialog.tsx";
import { ExportedDialog } from "./screens/exported-dialog.tsx";

import { jobLabel } from "./rules/job-label.ts";

const TEXT_FIELD =
  'textarea,input:not([type]),input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="password"],[type="tel"],[type="number"]),[contenteditable]:not([contenteditable="false"])';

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

function ConnectedApp({ api, language, onLanguageChange }: ConnectedAppProps) {
  const t = useMemo(() => getMessages(language), [language]);
  const toaster = useMemo(() => createToastController(), []);

  const [activeTab, setActiveTab] = useState<ScreenTab>("library");
  // Kept here, because the edit screen goes away when another tab opens.
  const [editTab, setEditTab] = useState<Details>(null);
  // The lines that limit the film stay marked until the user leaves them.
  const [limitsShownFrom, setLimitsShownFrom] = useState<ClipId | null>(null);
  const [voiceDrafts, setVoiceDrafts] = useState<VoiceDrafts>(() => new Map());

  const [musicSettings, setMusicSettings] = useState(false);
  const [sound, setSound] = useState<boolean | null>(null);
  const [preferredMusic, setPreferredMusic] = useState(() =>
    localStorage.getItem("magpiecut.musicSource"),
  );
  useEffect(() => {
    let checking = false;
    const check = async () => {
      if (checking) {
        return;
      }
      checking = true;
      const reply = await api.hasSound();
      checking = false;
      setSound(reply._tag === "Ok" && reply.value);
    };
    const refresh = () => void check();
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [api]);
  const [hasMusicKey, setHasMusicKey] = useState(false);
  useEffect(() => {
    void api.hasMusicKey().then((reply) => {
      if (reply._tag === "Ok") {
        setHasMusicKey(reply.value);
      }
    });
  }, [api]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInfoState, setExportInfoState] = useState<ExportInfoState | null>(null);
  const exportLookupSeqRef = useRef(0);
  const filmMainRef = useRef<HTMLElement>(null);
  const libraryMainRef = useRef<HTMLElement>(null);
  const shouldFocusTabRef = useRef(false);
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
      } else {
        filmMainRef.current?.querySelector("textarea")?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab]);
  const [photosAccess, setPhotosAccess] = useState<PhotosAccess>("notDetermined");
  const [appVersion, setAppVersion] = useState("");

  const showError = useCallback(
    (code: DesktopError) => {
      toaster.show(t.errors[code], { tone: "error" });
    },
    [toaster, t],
  );

  const { tools, toolsLoaded, choosingModel, changeTools, reloadTools, chooseEditor } = useTools(
    api,
    showError,
  );

  const openSettings = useCallback(() => {
    setMusicSettings(false);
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
    onError: showError,
    onProjectLoaded: useCallback(
      (project) => {
        if (!project) {
          setCutVersionRef.current(null);
          setEditTab(null);
          setLimitsShownFrom(null);
          switchTab("film");
          return;
        }
        const saved = localStorage.getItem("magpiecut.version." + project.id);
        const cut = project.cuts.find(({ id }) => id === saved) ?? project.cuts.at(-1);
        setCutVersionRef.current(cut?.version ?? null);
        switchTab("film", false);
        setEditTab(null);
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
  const showEditTab = useCallback((tab: Details) => {
    setEditTab(tab);
    setLimitsShownFrom(null);
  }, []);
  const edit = useEditSession({
    api,
    activeProject: proj.activeProject,
    voiceLanguage: voiceLanguage(proj.activeProject?.brief.voiceLanguage, language),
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

    onCutReady: (cut, kind, source) => {
      if (!source || source.version === cut.version) {
        return;
      }
      appendCutToProject(source.projectId, cut);
      const parent = kind === "createMusic" ? cut.parentVersion : source.version;
      const from = proj.projects
        .find((p) => p.id === source.projectId)
        ?.cuts.find((c) => c.version === parent);
      if (from) {
        setVoiceDrafts((old) => carryDrafts(old, from.id, cut));
      }
      if (
        source.projectId === proj.activeProjectId &&
        (parent === edit.activeCut?.version || source.version === edit.activeCut?.version)
      ) {
        edit.setActiveCutVersion(cut.version);
      }
    },
    onPrepareEnded: useCallback((jobProjectId) => {
      if (jobProjectId && jobProjectId !== activeProjectIdRef.current) {
        return;
      }
      refreshPreviewRef.current();
    }, []),
    onEnded: (event) => {
      if (event.kind === "pictures") {
        void reloadTools();
      }
      if (voiceEndRef.current(event)) {
        return;
      }
      if (event._tag === "Cancelled") {
        toaster.show(t.common.cancelled, { tone: "neutral" });
      } else if (event._tag === "Failed") {
        if (event.error === "MusicUnusable" && event.reason === "tooShort") {
          toaster.show(t.edit.audioPanel.musicTooShort, { tone: "error" });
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

  const chat = useChat(
    api,
    (project, version, from) => {
      proj.save(project);
      const parent = project.cuts.find((c) => c.version === from);
      const next = project.cuts.find((c) => c.version === version);
      if (parent && next) {
        setVoiceDrafts((old) => carryDrafts(old, parent.id, next));
      }
      if (
        next &&
        project.id === proj.activeProjectId &&
        (edit.activeCut?.version ?? null) === from
      ) {
        edit.setActiveCutVersion(next.version);
      }
    },
    reloadTools,
  );
  const busy = !!jobs.activeJob || !!chat.working;
  const makingMusic = !!jobs.music && !jobs.music.error;
  const music = jobs.music?.projectId === proj.activeProjectId ? jobs.music : null;
  // A focus check can finish during a failed request. Keep its explanation and let
  // the user explicitly switch to Google, even if Codex just lost its sign-in.
  const offerSound = !!sound || music?.provider === "chatgpt";
  const selectedMusic = musicSource(offerSound, hasMusicKey, preferredMusic);
  const updates = useUpdates({
    api,
    busy: busy || makingMusic,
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
      projectId === proj.activeProjectId &&
      activeTab === "film" &&
      (editTab === "audio" || editTab === "music"),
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
    void api.setUnsaved(narrationUnsaved);
  }, [api, narrationUnsaved]);

  // Bootstrap startup data (reads nothing from Photos on start)
  useEffect(() => {
    let active = true;
    const stopTools = api.onToolsChanged(() => void reloadTools());
    void reloadTools();
    void Promise.all([api.photosAccess(), api.getAppVersion()]).then(
      ([accessReply, versionReply]) => {
        if (!active) {
          return;
        }
        if (accessReply._tag === "Ok") {
          setPhotosAccess(accessReply.value);
        }
        if (versionReply._tag === "Ok") {
          setAppVersion(versionReply.value);
        }
      },
    );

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
  }, [api, reloadTools]);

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
  }, [activeTab, activeCut?.id, jobs.activeJob, proj.activeProjectId]);
  const canUndo = activeTab === "film" && !!edit.previousCut;
  const canRedo = activeTab === "film" && edit.canRedo;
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
        films: proj.projects.map(({ id, name }) => ({ id, name })),
        activeFilm: proj.activeProjectId,
        canChangeFilm: !!proj.activeProjectId && !busy && !modal,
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
  }, [api, language, canOpenExport, canUndo, canRedo, proj.projects, proj.activeProjectId, busy]);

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
    setActiveTab("film");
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
    setActiveTab("film");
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
      proj.open(null);
    } else if (typeof action === "object") {
      proj.selectProject(action.openFilm);
    } else if (action === "rename-film" && !busy) {
      proj.setRenaming(proj.activeProject);
    } else if (action === "delete-film" && !busy && proj.activeProject) {
      void proj.remove(proj.activeProject);
    } else if (action === "export") {
      void openExportDialog();
    }
  });
  useEffect(() => api.onMenuAction((action) => handleMenuAction(action)), [api]);

  // The window waits with closing while something typed isn't saved.

  const hasNarrationUnsaved = useEffectEvent(() => narrationUnsaved);
  useEffect(() => {
    let asking = false;
    const agrees = async (question: typeof t.closeNarration) => {
      const reply = await api.confirmAction({ ...question, destructive: true });
      return reply._tag === "Ok" && reply.value;
    };
    const saveOrAsk = async () => {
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
  }, [api, t]);

  // Close export modal once Exported arrives
  const exportDialogOpen = exportOpen && !jobs.exportedResult;
  const exportFolder = useExportFolder({
    api,
    projectId: exportDialogOpen ? (proj.activeProject?.id ?? null) : null,
    onError: showError,
  });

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

  const handleFilmContextMenu = useCallback(
    async (projectId: ProjectId) => {
      const reply = await api.showContextMenu([
        { id: "open", label: t.contextMenu.openFilm },
        { id: "new", label: t.contextMenu.newFilm },
        { id: "rename", label: t.film.rename, disabled: busy },
        { id: "delete", label: t.film.remove, disabled: busy, destructive: true },
      ]);
      if (reply._tag !== "Ok" || !reply.value) {
        return;
      }
      if (reply.value === "open") {
        proj.selectProject(projectId);
      } else if (reply.value === "new") {
        proj.open(null);
      } else {
        const project = proj.projects.find((p) => p.id === projectId);
        if (project && !busy) {
          if (reply.value === "rename") {
            proj.setRenaming(project);
          } else if (reply.value === "delete") {
            await proj.remove(project);
          }
        }
      }
    },
    [api, t, proj, busy],
  );
  const busyReason = chat.working
    ? t.common.working
    : jobs.activeJob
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
                  onClick: () => void updates.checkForUpdates(),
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

  const handleManualEdit = useCallback(
    async (operation: CutEdit) => {
      if (busyReason) {
        showWarning(busyReason);
        return false;
      }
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
    [api, t, edit, showWarning, busyReason],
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

  const recovery = (cut: Cut, projectId: ProjectId) => {
    const issue = jobs.skipped.get(cut.id);
    const role = "pictures";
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
        tone="neutral"
        title={text.skipped}
        description={description}
        action={
          <ToolChoiceDialog
            model={model}
            onOpenToolGuide={(toolId) => void handleOpenToolGuide(toolId)}
            t={t}
            disabled={!!busyReason}
            label={text.another}
            title={text.pictureTitle}
            description={description}
            onContinue={async (tool) => {
              const reply = await api.chooseTool(role, tool);
              if (reply._tag !== "Ok") {
                showError(reply.error);
                return false;
              }
              changeTools(reply.value);
              // A declined native confirmation returns the previous assignment.
              const choice = reply.value.jobs.find((item) => item.role === role);
              if (choice?.preference !== tool || choice.selected !== tool || choice.lastFailure) {
                return false;
              }
              await jobs.makePicture(projectId, cut.version, tool, null);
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

  const model = {
    api,
    t,
    tools,
    toolsLoaded,
    choosingModel,
    onModel: chooseEditor,
    onSettings: openSettings,
    onError: showError,
  };
  const shared = {
    ...model,
    projects: proj.projects,
    onOpen: proj.selectProject,
    busy,
    onLibrary: () => switchTab("library"),
    notice: updateNoticeNode,
  };
  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <span className="sr-only" role="status">
        {activeTab === "film" && activeCut ? t.edit.versionLabel(activeCut.version) : ""}
      </span>
      <TopBar
        status={
          jobs.activeJob && (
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
            : (proj.activeProject?.name ?? t.newFilm.newFilmButton)
        }
        activeTab={exportDialogOpen || jobs.exportedResult ? "export" : activeTab}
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
          onToolsChange={changeTools}
          onError={showError}
          onOpenSettings={openSettings}
          updateNotice={updateNoticeNode}
          onOpenToolGuide={(id) => void handleOpenToolGuide(id)}
          photosAccess={photosAccess}
          onPhotosAccessChange={setPhotosAccess}
          onOpenPhotosSettings={() => void handleOpenPhotosSettings()}
          onUse={(item) => {
            const key = draftKey(proj.activeProjectId);
            localStorage.setItem(
              key,
              [localStorage.getItem(key), t.film.useFile(item.filename)].filter(Boolean).join("\n"),
            );
            switchTab("film");
          }}
        />
      ) : (
        <section ref={filmMainRef} className="flex min-h-0 min-w-0 flex-1">
          {!proj.activeProject ? (
            <NewFilm
              {...shared}
              damagedCount={proj.damagedCount}
              onContext={(id) => void handleFilmContextMenu(id)}
              onCreate={(project, request) => {
                proj.save(project);
                proj.open(project);
                void chat.send(project.id, null, request, tools.plan?.tool ?? null);
              }}
            />
          ) : (
            <div key={proj.activeProject.id} className="flex min-h-0 min-w-0 flex-1">
              <FilmConversation
                {...shared}
                project={proj.activeProject}
                cut={activeCut}
                chat={chat}
                onVersion={edit.setActiveCutVersion}
                onNew={() => proj.open(null)}
                onRename={() => proj.setRenaming(proj.activeProject)}
                onDelete={() => {
                  if (proj.activeProject) {
                    void proj.remove(proj.activeProject);
                  }
                }}
              />
              <Stage
                project={proj.activeProject}
                api={api}
                onError={showError}
                cut={edit.activeCut}
                previousCut={edit.previousCut}

                preview={edit.activePreview}
                soundLevels={edit.soundLevels}
                details={editTab}
                onOpen={showEditTab}
                music={{
                  source: music && makingMusic ? music.provider : selectedMusic,
                  both: offerSound && hasMusicKey,
                  choose: (value) => {
                    localStorage.setItem("magpiecut.musicSource", value);
                    setPreferredMusic(value);
                  },
                  making: !!music && makingMusic,
                  disabled: busy || makingMusic || sound === null,
                  ...(music && { description: music.description }),
                  ...(music?.error && music.provider === selectedMusic && { error: music.error }),
                  create: (description) => {
                    if (proj.activeProject && activeCut && selectedMusic) {
                      void jobs.createMusic(
                        proj.activeProject.id,
                        activeCut.version,
                        selectedMusic,
                        description,
                      );
                    }
                  },
                  cancel: () => {
                    if (music?.jobId) {
                      void api.cancelJob(music.jobId);
                    }
                  },
                  setup: () => {
                    openSettings();
                    setMusicSettings(true);
                  },
                }}
                narration={narration}
                limitsShownFrom={limitsShownFrom}
                voices={edit.voices}
                onlyBasicVoices={edit.onlyBasicVoices}
                selectedVoiceId={edit.selectedVoiceId}
                onSelectVoiceId={edit.setSelectedVoiceId}
                notice={activeCut && recovery(activeCut, proj.activeProject.id)}
                preparingMedia={jobs.activeJob?.kind === "prepare"}
                recordingVoice={
                  jobs.activeJob?.kind === "voice" && ownVoice.line?.step._tag !== "Saving"
                }
                busyReason={busyReason}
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
                pictureTool={tools.pictures ? t.tools.names[tools.pictures] : null}
                onSettings={openSettings}
                onPicture={(shotId, description) => {
                  if (proj.activeProject && edit.activeCut && tools.pictures) {
                    void jobs.makePicture(
                      proj.activeProject.id,
                      edit.activeCut.version,
                      tools.pictures,
                      { shotId, description },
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
                t={t}
              />
            </div>
          )}
        </section>
      )}
      {proj.renaming ? (
        <RenameFilm
          name={proj.renaming.name}
          onSave={(name) => void proj.rename(name)}
          onClose={() => proj.setRenaming(null)}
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

      <SettingsDialog
        musicKey={{ saved: hasMusicKey, onChange: setHasMusicKey, focus: musicSettings }}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        language={language}
        onLanguageChange={onLanguageChange}
        tools={tools}
        toolsLoaded={toolsLoaded}
        appVersion={appVersion}
        updates={updates}
        api={api}
        onToolsChange={changeTools}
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
