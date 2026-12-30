import { filmUse, findVoiceProblems } from "@magpiecut/core";
import type {
  ClipId,
  Cut,
  CutEdit,
  DesktopApi,
  DesktopError,
  Preview,
  Project,
  VideoClip,
} from "@magpiecut/core";
import type { CutPreviewHandle } from "@magpiecut/render/preview";
import { TextField, Button, FilmIcon, ScrollArea, CloseIcon, IconButton } from "@magpiecut/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createLiveValue } from "../../hooks/live-value.ts";
import type { SoundLevels, VoiceOption } from "../../hooks/use-edit-session.ts";
import { useListen } from "../../hooks/use-listen.ts";
import { useSpaceToPlay } from "../../hooks/use-space-to-play.ts";
import type { Messages } from "../../i18n/index.ts";
import {
  computeChangedIds,
  cutDurationFrames,
  describeCutContents,
  findCutVoiceProblems,
  findFilmLimit,
  firstClearFrame,
} from "../../rules/edit-rules.ts";
import type { MusicControls } from "./music-maker.tsx";
import { AudioPanel } from "./audio-panel.tsx";
import type { Narration } from "./audio-panel.tsx";
import { ShotEffects } from "./shot-effects.tsx";
import { FootageSearch } from "./footage-search.tsx";
import { PreviewPanel } from "./preview-panel.tsx";
import { ScriptPanel } from "./script-panel.tsx";
import { ShotInspector } from "./shot-inspector.tsx";
import { TimelinePanel } from "./timeline-panel.tsx";

export interface StageProps {
  readonly project: Project;
  readonly cut: Cut | null;
  readonly previousCut: Cut | undefined;

  readonly preview: Preview | null;
  readonly soundLevels: SoundLevels;
  readonly api: DesktopApi;
  readonly onError: (error: DesktopError) => void;
  readonly details: Details;
  readonly onOpen: (tab: Details) => void;
  readonly music: MusicControls;
  readonly narration: Narration;
  /** The first line that limited the film when the user asked to see them. Null shows none. */
  readonly limitsShownFrom: ClipId | null;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly notice?: ReactNode;
  readonly preparingMedia: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
  readonly onManualEdit: (edit: CutEdit) => Promise<boolean>;
  readonly onTimelineClipContextMenu: (clip: VideoClip, fps: number, onJump: () => void) => void;
  readonly onPrepareMedia: () => void;
  readonly onRecordVoiceOver: (
    voiceId: string,
    corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
  ) => void;
  readonly pictureTool: string | null;
  readonly onPicture: (shotId: ClipId, description: string) => void;
  readonly onSettings: () => void;
  readonly onPickMusic: () => void;
  readonly onRemoveMusic: () => void;
  readonly t: Messages;
}

export type Details = "script" | "shot" | "audio" | "music" | "footage" | "graphics" | null;
export function Stage({
  project,
  cut,
  previousCut,

  preview,
  soundLevels,
  api,
  onError,
  details,
  onOpen,
  music,
  narration,
  limitsShownFrom,
  voices,
  onlyBasicVoices,
  selectedVoiceId,
  onSelectVoiceId,
  notice,
  preparingMedia,
  recordingVoice,
  busyReason,
  onManualEdit,
  onTimelineClipContextMenu,
  onPrepareMedia,
  onRecordVoiceOver,
  onPickMusic,
  onRemoveMusic,
  pictureTool,
  onPicture,
  onSettings,
  t,
}: StageProps) {
  const [artwork, setArtwork] = useState("");
  const [playhead] = useState(() => createLiveValue(0));
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const previewRef = useRef<CutPreviewHandle | null>(null);
  const cutContents = useMemo(() => (cut ? describeCutContents(cut) : null), [cut]);

  const fps = Math.max(1, Math.round(project.frameRate.numerator / project.frameRate.denominator));
  const totalFrames = useMemo(() => (cut ? Math.max(1, cutDurationFrames(cut)) : 1), [cut]);

  const seekToFrame = useCallback(
    (frame: number) => {
      const clamped = Math.max(0, Math.min(totalFrames - 1, Math.round(frame)));
      playhead.set(clamped);
      previewRef.current?.seekTo(clamped);
    },
    [playhead, totalFrames],
  );

  const listening = useListen(narration.getRecordingUrl);
  const recordingStep = narration.own.line?.step._tag;
  const playLocked = recordingStep === "Starting" || recordingStep === "Recording";
  const togglePlay = () => {
    if (!playLocked) {
      listening.stop();
      previewRef.current?.toggle();
    }
  };
  const editorRef = useRef<HTMLDivElement>(null);
  useSpaceToPlay(editorRef, togglePlay);

  const changedIds = useMemo(
    () => computeChangedIds(previousCut, cut ?? undefined),
    [previousCut, cut],
  );

  const voiceProblems = useMemo(
    () => (cut ? findCutVoiceProblems(cut, findVoiceProblems(cut, project.frameRate)) : []),
    [cut, project.frameRate],
  );

  const voiceProblemIds = useMemo(
    () => new Set<string>(voiceProblems.map((p) => p.lineId)),
    [voiceProblems],
  );

  const limitingLineIds = useMemo(
    () =>
      cut && limitsShownFrom !== null ? (findFilmLimit(cut, filmUse(cut))?.lineIds ?? []) : [],
    [cut, limitsShownFrom],
  );

  const selectClip = useCallback(
    (id: string | null) => {
      setSelectedClipId(id);
      if (!id) {
        onOpen(null);
        return;
      }
      const shot = cut?.video.find((clip) => clip.id === id);
      if (cut && shot) {
        const frame = playhead.get();
        const shown = shot.startFrame <= frame && frame < shot.startFrame + shot.durationFrames;
        // The picture should show the shot whose settings are open.
        if (!shown && !previewRef.current?.isPlaying()) {
          seekToFrame(firstClearFrame(cut, shot));
        }
        onOpen("shot");
      } else if (cut?.graphics.some((clip) => clip.id === id)) {
        onOpen("graphics");
      } else if (cut?.music.some((clip) => clip.id === id)) {
        onOpen("music");
      } else if (
        cut?.voiceScript?.some((line) => line.id === id) ||
        cut?.voice.some((line) => line.id === id)
      ) {
        onOpen("audio");
      } else {
        onOpen("script");
      }
    },
    [cut, onOpen, playhead, seekToFrame],
  );

  useEffect(() => {
    if (!details) {
      return;
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')
      ) {
        selectClip(null);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [details, selectClip]);

  if (!cut) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas p-8 text-center">
        <FilmIcon size={28} className="text-muted" />
        <p className="m-0 max-w-md text-sm text-secondary">{t.film.preview}</p>
      </div>
    );
  }

  const selectedClip = cut.video.find(({ id }) => id === selectedClipId);
  const selectedSource = preview?.media.find((item) => item.assetId === selectedClip?.assetId);
  const graphic = cut.graphics.find(({ id }) => id === selectedClipId);
  const targetFrame = graphic?.startFrame ?? playhead.get();
  const target =
    selectedClip ??
    cut.video.find(
      (clip) =>
        clip.startFrame <= targetFrame && targetFrame < clip.startFrame + clip.durationFrames,
    ) ??
    cut.video[0];
  const title =
    details === "graphics"
      ? t.edit.tracks.graphics
      : details === "shot"
        ? t.film.shot
        : details === "music"
          ? t.edit.tabs.audio
          : details
            ? t.edit.tabs[details]
            : "";
  const focusedLineId =
    cut.voiceScript?.find((line) => line.id === selectedClipId)?.id ?? limitsShownFrom;
  return (
    <div ref={editorRef} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <PreviewPanel
          notice={notice}
          project={project}
          cut={cut}
          preview={preview}
          previewRef={previewRef}
          playhead={playhead}
          totalFrames={totalFrames}
          fps={fps}
          voiceProblem={voiceProblems[0]}
          preparingMedia={preparingMedia}
          busyReason={busyReason}
          playLocked={playLocked}
          onTogglePlay={togglePlay}
          onSeek={seekToFrame}
          onManualEdit={onManualEdit}
          onPrepareMedia={onPrepareMedia}
          onShortenLine={() => selectClip(voiceProblems[0]?.lineId ?? null)}
          t={t}
        />

        {details && (details !== "shot" || selectedClip) ? (
          <aside
            aria-label={title}
            className="flex w-70 shrink-0 flex-col gap-3 border-l border-border-subtle bg-sidebar p-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-md font-semibold text-ink">{title}</h2>
              <IconButton
                variant="ghost"
                size="sm"
                label={t.common.close}
                icon={<CloseIcon size={14} />}
                onClick={() => selectClip(null)}
              />
            </div>
            <ScrollArea ariaLabel={title} className="min-h-0 flex-1">
              {details === "graphics" ? (
                <div className="flex flex-col gap-3">
                  {graphic && <p className="text-sm text-secondary">{graphic.label}</p>}
                  {pictureTool && target ? (
                    <>
                      <TextField
                        label={t.film.artwork(target.label)}
                        value={artwork}
                        onValueChange={setArtwork}
                      />
                      <Button
                        disabled={!!busyReason || !artwork.trim() || artwork.length > 1000}
                        onClick={() => onPicture(target.id, artwork.trim())}
                      >
                        {t.film.draw(pictureTool)}
                      </Button>
                    </>
                  ) : (
                    <Button onClick={onSettings}>
                      {t.settings.picturesRole} · {t.app.settingsLabel}
                    </Button>
                  )}
                </div>
              ) : details === "script" ? (
                <ScriptPanel
                  t={t}
                  onEdit={onManualEdit}
                  disabled={!!busyReason}
                  cut={cut}
                  fps={fps}
                  changedIds={changedIds}
                  playhead={playhead}
                  onSeek={seekToFrame}
                />
              ) : details === "footage" ? (
                <FootageSearch
                  api={api}
                  project={project}
                  cut={cut}
                  selected={selectedClip}
                  onEdit={onManualEdit}
                  onError={onError}
                  disabled={!!busyReason}
                  t={t}
                />
              ) : details === "shot" && selectedClip ? (
                <div className="flex flex-col gap-4">
                  {selectedSource ? (
                    <ShotInspector
                      clip={selectedClip}
                      source={selectedSource}
                      film={project}
                      fps={fps}
                      busyReason={busyReason}
                      onManualEdit={onManualEdit}
                      t={t}
                    />
                  ) : null}
                  <ShotEffects
                    clip={selectedClip}
                    cut={cut}
                    moving={
                      selectedClip.livePart !== "photo" &&
                      (selectedClip.livePart === "video" || !!selectedSource?.durationMs)
                    }
                    fps={fps}
                    disabled={!!busyReason}
                    onEdit={onManualEdit}
                    t={t}
                  />
                  <Button onClick={() => onOpen("footage")}>{t.film.find}</Button>
                </div>
              ) : (
                <AudioPanel
                  cut={cut}
                  music={music}
                  fps={fps}
                  voices={voices}
                  onlyBasicVoices={onlyBasicVoices}
                  selectedVoiceId={selectedVoiceId}
                  onSelectVoiceId={onSelectVoiceId}
                  voiceProblems={voiceProblems}
                  hasUnrecordedScript={cutContents?.hasUnrecordedScript ?? false}
                  recordingVoice={recordingVoice}
                  busyReason={busyReason}
                  narration={narration}
                  listening={listening}
                  limitingLineIds={limitingLineIds}
                  focusedLineId={focusedLineId}
                  musicSelected={details === "music"}
                  onLevel={(gainDb) => void onManualEdit({ _tag: "SetMusicLevel", gainDb })}
                  onSilenceFilm={() => previewRef.current?.pause()}
                  onRecordVoiceOver={onRecordVoiceOver}
                  onPickMusic={onPickMusic}
                  onRemoveMusic={onRemoveMusic}
                  t={t}
                />
              )}
            </ScrollArea>
          </aside>
        ) : null}
      </div>

      <TimelinePanel
        project={project}
        cut={cut}
        soundLevels={soundLevels}
        playhead={playhead}
        totalFrames={totalFrames}
        fps={fps}
        changedIds={changedIds}
        voiceProblemIds={voiceProblemIds}
        limitingLineIds={limitingLineIds}
        selectedClipId={selectedClipId}
        inviteToCreate={
          music.source !== null &&
          !music.making &&
          !!cut.musicBrief &&
          !cut.music.length &&
          details !== "audio" &&
          details !== "music"
        }
        inviteToRecord={
          Boolean(cutContents?.hasUnrecordedScript) && details !== "audio" && details !== "music"
        }
        onSelectClip={selectClip}
        onSeek={seekToFrame}
        onManualEdit={onManualEdit}
        onClipContextMenu={onTimelineClipContextMenu}
        onOpen={onOpen}
        t={t}
      />
    </div>
  );
}
