import { thumbnailUrl } from "@magpiecut/core";
import type {
  ClipId,
  Cut,
  CutEdit,
  FootageItem,
  Preview,
  Project,
  VideoClip,
} from "@magpiecut/core";
import { CutPreview } from "@magpiecut/render/preview";
import type { CutPreviewHandle } from "@magpiecut/render/preview";
import {
  Badge,
  Banner,
  Button,
  Conversation,
  FilmIcon,
  IconButton,
  LazyGrid,
  MicIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  PromptField,
  ScrollArea,
  SegmentedControl,
  SidebarRow,
  SkipBackIcon,
  SkipForwardIcon,
  TextField,
  ThumbnailImage,
  Timeline,
  VolumeIcon,
  VolumeMuteIcon,
} from "@magpiecut/ui";
import type {
  ConversationMessage,
  TimelineClip,
  TimelineProps,
  TimelineTrack,
} from "@magpiecut/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { SoundLevels, VoiceOption } from "../hooks/use-edit-session.ts";
import { createLiveValue, useLiveValue } from "../hooks/live-value.ts";
import type { LiveValue } from "../hooks/live-value.ts";
import { useElapsedSeconds } from "../hooks/use-elapsed.ts";
import type { Messages } from "../i18n/index.ts";
import {
  buildExtendLastShotEdit,
  buildRevisionSuggestions,
  computeChangedIds,
  cutDurationFrames,
  describeCutContents,
  extractMusicKeywords,
  findCutVoiceProblems,
  formatElapsedSeconds,
  formatFramesShort,
  sortVoicesByQuality,
  translateVideoEdit,
} from "../rules/edit-rules.ts";
import type { CutVoiceProblem, VideoEdit } from "../rules/edit-rules.ts";
import { clipWaveform } from "../rules/waveform.ts";

export interface EditScreenProps {
  readonly project: Project;
  readonly cut: Cut | null;
  readonly previousCut: Cut | undefined;
  readonly allCuts: ReadonlyArray<Cut>;
  readonly preview: Preview | null;
  readonly soundLevels: SoundLevels;
  readonly assets: ReadonlyArray<FootageItem>;
  readonly changesByCutId: ReadonlyMap<string, ReadonlyArray<string>>;
  readonly reportedVoiceProblems: ReadonlyArray<CutVoiceProblem>;
  readonly voices: ReadonlyArray<VoiceOption>;
  readonly onlyBasicVoices: boolean;
  readonly selectedVoiceId: string;
  readonly onSelectVoiceId: (voiceId: string) => void;
  readonly revising: boolean;
  readonly revisingStartedAt: number | null;
  readonly preparingMedia: boolean;
  readonly recordingVoice: boolean;
  readonly busyReason: string | null;
  readonly onSelectVersion: (version: number) => void;
  readonly onRevise: (instruction: string) => void;
  readonly onManualEdit: (edit: CutEdit) => Promise<boolean>;
  readonly onTimelineClipContextMenu: (clip: VideoClip, fps: number, onJump: () => void) => void;
  readonly onPrepareMedia: () => void;
  readonly onRecordVoiceOver: (
    voiceId: string,
    corrections: ReadonlyArray<{ readonly id: ClipId; readonly text: string }>,
  ) => void;
  readonly onPickMusic: () => void;
  readonly onBackToFootage: () => void;
  readonly updateNotice?: ReactNode;
  readonly t: Messages;
}

type LeftTab = "script" | "footage" | "audio";

function formatTimecodeLong(frame: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const clamped = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(clamped / safeFps);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const rem = clamped % safeFps;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

// The playhead moves on every frame. Only these two are drawn again for it.

function PlayheadTime({
  playhead,
  fps,
}: {
  readonly playhead: LiveValue<number>;
  readonly fps: number;
}) {
  const time = useLiveValue(playhead, (frame) => formatTimecodeLong(frame, fps));
  return <span>{time}</span>;
}

function LiveTimeline({
  playhead,
  ...props
}: Omit<TimelineProps, "playheadFrame"> & { readonly playhead: LiveValue<number> }) {
  const playheadFrame = useLiveValue(playhead, (frame) => frame);
  return <Timeline {...props} playheadFrame={playheadFrame} />;
}

export function EditScreen({
  project,
  cut,
  previousCut,
  allCuts,
  preview,
  soundLevels,
  assets,
  changesByCutId,
  reportedVoiceProblems,
  voices,
  onlyBasicVoices,
  selectedVoiceId,
  onSelectVoiceId,
  revising,
  revisingStartedAt,
  preparingMedia,
  recordingVoice,
  busyReason,
  onSelectVersion,
  onRevise,
  onManualEdit,
  onTimelineClipContextMenu,
  onPrepareMedia,
  onRecordVoiceOver,
  onPickMusic,
  onBackToFootage,
  updateNotice,
  t,
}: EditScreenProps) {
  const [leftTab, setLeftTab] = useState<LeftTab>("script");
  const [playhead, setPlayhead] = useState(() => createLiveValue(0));
  const [isPlaying, setIsPlaying] = useState(false);
  // Sound in preview is on by default.
  const [isMuted, setIsMuted] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  // The timeline lives for the whole project. Playback and voice drafts belong to one version.
  const [voiceDrafts, setVoiceDrafts] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(cut?.id);
  if (version !== cut?.id) {
    setVersion(cut?.id);
    setPlayhead(createLiveValue(0));
    setIsPlaying(false);
    setVoiceDrafts({});
  }
  const previewRef = useRef<CutPreviewHandle | null>(null);
  const reviseElapsed = useElapsedSeconds(revising ? revisingStartedAt : null);
  const sortedVoices = useMemo(() => sortVoicesByQuality(voices), [voices]);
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

  // Keyboard playback control (Space to play/pause when not typing in an input)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target !== null &&
        typeof target === "object" &&
        (("tagName" in target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) ||
          ("isContentEditable" in target && target.isContentEditable === true))
      ) {
        return;
      }
      if (!event.defaultPrevented && event.code === "Space" && cut && preview) {
        event.preventDefault();
        previewRef.current?.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cut, preview]);

  const changedIds = useMemo(
    () => computeChangedIds(previousCut, cut ?? undefined),
    [previousCut, cut],
  );

  const voiceProblems = useMemo(
    () => (cut ? findCutVoiceProblems(cut, reportedVoiceProblems) : []),
    [cut, reportedVoiceProblems],
  );

  const voiceProblemIds = useMemo(
    () => new Set<string>(voiceProblems.map((p) => p.lineId)),
    [voiceProblems],
  );

  const tracks: ReadonlyArray<TimelineTrack> = useMemo(
    () => [
      { id: "captions", label: t.edit.tracks.captions, kind: "captions" },
      { id: "video", label: t.edit.tracks.video, kind: "video" },
      { id: "graphics", label: t.edit.tracks.graphics, kind: "graphics" },
      { id: "voiceover", label: t.edit.tracks.voiceover, kind: "voiceover" },
      { id: "music", label: t.edit.tracks.music, kind: "music" },
    ],
    [t],
  );

  const secondsPerFrame = project.frameRate.denominator / project.frameRate.numerator;
  const timelineClips: ReadonlyArray<TimelineClip> = useMemo(() => {
    if (!cut) {
      return [];
    }
    const list: Array<TimelineClip> = [];

    for (const title of cut.titles) {
      list.push({
        id: title.id,
        track: "captions",
        start: title.startFrame,
        end: title.startFrame + title.durationFrames,
        label: title.text,
        highlighted: changedIds.clipIds.has(title.id),
        locked: true,
      });
    }

    for (const clip of cut.video) {
      const thumbUrl = thumbnailUrl(clip.assetId);
      const repeats = clip.durationFrames > 220 ? 3 : 2;
      list.push({
        id: clip.id,
        track: "video",
        start: clip.startFrame,
        end: clip.startFrame + clip.durationFrames,
        label: clip.label,
        highlighted: changedIds.clipIds.has(clip.id),
        thumbnails: Array.from({ length: repeats }, (_, idx) => (
          <ThumbnailImage key={idx} src={thumbUrl} />
        )),
      });
    }

    for (const graphic of cut.graphics) {
      list.push({
        id: graphic.id,
        track: "graphics",
        start: graphic.startFrame,
        end: graphic.startFrame + graphic.durationFrames,
        label: graphic.label,
        highlighted: changedIds.clipIds.has(graphic.id),
        locked: true,
      });
    }

    const waveform = (clip: { readonly path: string; readonly durationFrames: number }) => {
      const levels = soundLevels[clip.path];
      return levels
        ? { waveform: clipWaveform(levels, clip.durationFrames * secondsPerFrame) }
        : null;
    };
    for (const voice of cut.voice) {
      list.push({
        id: voice.id,
        track: "voiceover",
        start: voice.startFrame,
        end: Math.min(totalFrames, voice.startFrame + voice.durationFrames),
        label: voice.text,
        highlighted: changedIds.clipIds.has(voice.id),
        warning: voiceProblemIds.has(voice.id),
        locked: true,
        ...waveform(voice),
      });
    }

    for (const music of cut.music) {
      list.push({
        id: music.id,
        track: "music",
        start: music.startFrame,
        end: Math.min(totalFrames, music.startFrame + music.durationFrames),
        label: music.title,
        highlighted: changedIds.clipIds.has(music.id),
        locked: true,
        ...waveform(music),
      });
    }

    return list;
  }, [cut, changedIds.clipIds, secondsPerFrame, soundLevels, totalFrames, voiceProblemIds]);

  const handleVideoEdit = useCallback(
    async (change: VideoEdit) => {
      const edit = cut && translateVideoEdit(cut.video, change, project.frameRate);
      return edit ? onManualEdit(edit) : false;
    },
    [cut, onManualEdit, project.frameRate],
  );

  const conversationMessages: ReadonlyArray<ConversationMessage> = useMemo(() => {
    if (!cut) {
      return [];
    }
    const durationText = formatFramesShort(totalFrames, fps);
    const deltaSeconds = Math.round(changedIds.durationDeltaFrames / fps);
    const detail =
      previousCut && deltaSeconds !== 0
        ? deltaSeconds < 0
          ? t.edit.versionShorter(Math.abs(deltaSeconds))
          : t.edit.versionLonger(deltaSeconds)
        : t.edit.versionScenesAndShots(cut.scenes.length, cut.video.length);

    const notedChanges = changesByCutId.get(cut.id) ?? [];
    // The conversation is a live region too. Manual versions store the operation tag.
    const { instruction } = cut;
    const prompt =
      previousCut &&
      !changesByCutId.has(cut.id) &&
      (instruction === "Move" || instruction === "Trim" || instruction === "Remove")
        ? t.edit.manualChanges[instruction]
        : instruction;
    const bulletItems = notedChanges.map((text, idx) => ({
      id: `note-${idx}`,
      text,
      changed: Boolean(previousCut),
    }));

    const suggestions = buildRevisionSuggestions(cut, fps, t.edit.suggestions);
    const actions = previousCut
      ? [
          {
            id: "revert",
            label: t.edit.revertToVersion(previousCut.version),
            onClick: () => onSelectVersion(previousCut.version),
          },
        ]
      : suggestions.map((label, idx) => ({
          id: `sug-${idx + 1}`,
          label,
          disabled: Boolean(busyReason),
          onClick: () => onRevise(label),
        }));

    return [
      { id: `u-${cut.id}`, role: "user", text: prompt },
      {
        id: `a-${cut.id}`,
        role: "assistant",
        heading: t.edit.versionReady(cut.version, durationText, detail),
        changes: bulletItems,
        actions,
      },
    ];
  }, [
    cut,
    previousCut,
    totalFrames,
    fps,
    changedIds,
    changesByCutId,
    onSelectVersion,
    onRevise,
    busyReason,
    t,
  ]);

  const musicKeywords = useMemo(
    () => extractMusicKeywords(cut?.musicBrief, project.brief),
    [cut?.musicBrief, project.brief],
  );

  const activeSceneId = useLiveValue(
    playhead,
    (frame) =>
      cut?.scenes.find(
        (scene) => frame >= scene.startFrame && frame < scene.startFrame + scene.durationFrames,
      )?.id,
  );

  if (!cut) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas p-8 text-center">
        <FilmIcon size={28} className="text-muted" />
        <h2 className="m-0 text-lg font-semibold text-ink">{t.edit.noCutTitle}</h2>
        <p className="m-0 max-w-md text-sm text-secondary">{t.edit.noCutDescription}</p>
        <Button variant="primary" onClick={onBackToFootage}>
          {t.app.nav.footage}
        </Button>
      </div>
    );
  }

  const jumpPrevScene = () => {
    const prev = [...cut.scenes].reverse().find((sc) => sc.startFrame < playhead.get() - 5);
    seekToFrame(prev ? prev.startFrame : 0);
  };

  const jumpNextScene = () => {
    const next = cut.scenes.find((sc) => sc.startFrame > playhead.get() + 5);
    seekToFrame(next ? next.startFrame : totalFrames - 1);
  };

  const primaryVoiceProblem = voiceProblems[0];
  const handleExtendLastShot = () => {
    if (!primaryVoiceProblem) {
      return;
    }
    const edit = buildExtendLastShotEdit(cut, primaryVoiceProblem.missingFrames + fps);
    if (edit) {
      void onManualEdit(edit);
    }
  };

  const activeVoiceId = selectedVoiceId || sortedVoices[0]?.id || "";
  const voiceLines = cut.voiceScript ?? cut.voice;
  const handleRerecordVoice = () => {
    const corrections: Array<{ readonly id: ClipId; readonly text: string }> = [];
    for (const line of voiceLines) {
      corrections.push({ id: line.id, text: voiceDrafts[line.id] ?? line.text });
    }
    onRecordVoiceOver(activeVoiceId, corrections);
  };

  const lost = preview?.lost ?? [];
  const lostNames = lost.flatMap(({ filename }) => filename ?? []);
  const missingCloudCount = preview?.missingAssetIds.length ?? 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Top 3-column workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left sidebar: Script / Footage / Audio */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-sidebar p-3">
          <SegmentedControl
            ariaLabel={t.edit.tabs.script}
            value={leftTab}
            onValueChange={(value) => {
              if (value === "script" || value === "footage" || value === "audio") {
                setLeftTab(value);
              }
            }}
            options={[
              { value: "script", label: t.edit.tabs.script },
              { value: "footage", label: t.edit.tabs.footage },
              { value: "audio", label: t.edit.tabs.audio },
            ]}
            fill
            className="mb-3"
          />

          <ScrollArea ariaLabel={t.edit.tabs[leftTab]} className="min-h-0 flex-1">
            {leftTab === "script" ? (
              <div className="flex flex-col gap-1">
                {cut.scenes.map((scene) => {
                  const firstShot = cut.video.find(
                    (clip) =>
                      clip.startFrame >= scene.startFrame &&
                      clip.startFrame < scene.startFrame + scene.durationFrames,
                  );
                  const startLabel = formatFramesShort(scene.startFrame, fps);
                  const endLabel = formatFramesShort(scene.startFrame + scene.durationFrames, fps);
                  return (
                    <SidebarRow
                      key={scene.id}
                      title={scene.name}
                      subtitle={scene.note}
                      meta={`${startLabel}–${endLabel}`}
                      metaChanged={changedIds.sceneIds.has(scene.id)}
                      selected={activeSceneId === scene.id}
                      onClick={() => seekToFrame(scene.startFrame)}
                      thumbnail={
                        firstShot ? (
                          <ThumbnailImage src={thumbnailUrl(firstShot.assetId)} />
                        ) : undefined
                      }
                    />
                  );
                })}
              </div>
            ) : leftTab === "footage" ? (
              <LazyGrid
                items={assets}
                ariaLabel={t.edit.tabs.footage}
                className="grid-cols-1 gap-1"
              >
                {(asset) => {
                  const usedClip = cut.video.find((clip) => clip.assetId === asset.id);
                  return (
                    <SidebarRow
                      title={usedClip?.label ?? asset.filename}
                      subtitle={asset.filename}
                      selected={usedClip?.id === selectedClipId}
                      onClick={() => {
                        if (usedClip) {
                          setSelectedClipId(usedClip.id);
                          seekToFrame(usedClip.startFrame);
                        }
                      }}
                      thumbnail={<ThumbnailImage src={thumbnailUrl(asset.id)} />}
                    />
                  );
                }}
              </LazyGrid>
            ) : (
              <div className="flex flex-col gap-4 pr-1">
                {/* Voice-over section */}
                <section className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <MicIcon size={13} />
                    <span>{t.edit.audioPanel.voiceHeading}</span>
                  </div>

                  <p className="m-0 rounded-md border border-border-subtle bg-card p-2 text-xs text-secondary">
                    {t.edit.audioPanel.voiceLicenceNotice}
                  </p>

                  {onlyBasicVoices ? (
                    <p className="m-0 rounded-md border border-warning/40 bg-warning-bg p-2 text-xs text-warning-ink">
                      {t.edit.audioPanel.onlyBasicNotice}
                    </p>
                  ) : null}

                  {sortedVoices.length > 0 ? (
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted">
                        {t.edit.audioPanel.voicePickerLabel}
                      </span>
                      <select
                        aria-label={t.edit.audioPanel.voicePickerLabel}
                        value={activeVoiceId}
                        onChange={(event) => onSelectVoiceId(event.target.value)}
                        className="h-control-md w-full rounded-md border border-border bg-input px-2.5 text-sm text-ink outline-none focus:border-focus"
                      >
                        {sortedVoices.map((voice) => {
                          const qualityLabel =
                            voice.quality === "premium"
                              ? t.edit.audioPanel.voiceQuality.premium
                              : voice.quality === "enhanced"
                                ? t.edit.audioPanel.voiceQuality.enhanced
                                : t.edit.audioPanel.voiceQuality.standard;
                          return (
                            <option key={voice.id} value={voice.id}>
                              {voice.name} ({qualityLabel})
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  ) : null}

                  {voiceLines.length === 0 ? (
                    <p className="m-0 text-xs text-muted">{t.edit.audioPanel.noVoiceLines}</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <Button
                        size="sm"
                        variant={cutContents?.hasUnrecordedScript ? "primary" : "secondary"}
                        loading={recordingVoice}
                        disabled={sortedVoices.length === 0 || Boolean(busyReason)}
                        {...(busyReason ? { title: busyReason } : null)}
                        onClick={handleRerecordVoice}
                        className="w-full"
                      >
                        {recordingVoice
                          ? t.edit.audioPanel.recordingVoice
                          : t.edit.audioPanel.rerecordVoice}
                      </Button>

                      <span className="text-xs font-medium text-muted">
                        {t.edit.audioPanel.linesHeading}
                      </span>
                      {voiceLines.map((line) => {
                        const hasWarn = voiceProblemIds.has(line.id);
                        return (
                          <div
                            key={line.id}
                            className="flex flex-col gap-1.5 rounded-md border border-border-subtle bg-card p-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs text-muted tabular-nums">
                                {formatFramesShort(line.startFrame, fps)}
                              </span>
                              {hasWarn ? <Badge tone="warning">!</Badge> : null}
                            </div>
                            <TextField
                              ariaLabel={t.edit.audioPanel.linesHeading}
                              value={voiceDrafts[line.id] ?? line.text}
                              onValueChange={(next) =>
                                setVoiceDrafts((prev) => ({ ...prev, [line.id]: next }))
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Music section */}
                <section className="flex flex-col gap-2 border-t border-border-subtle pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <MusicIcon size={13} />
                    <span>{t.edit.audioPanel.musicHeading}</span>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-card p-2 text-xs">
                    <div className="text-muted">{t.edit.audioPanel.currentMusic}</div>
                    <div className="mt-0.5 font-medium text-ink">
                      {cut.music[0]?.title ?? t.edit.audioPanel.noMusicSelected}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={Boolean(busyReason)}
                    {...(busyReason ? { title: busyReason } : null)}
                    onClick={onPickMusic}
                  >
                    {t.edit.audioPanel.pickMusicFile}
                  </Button>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-muted">
                      {t.edit.audioPanel.suggestedKeywords}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {musicKeywords.map((kw) => (
                        <Badge key={kw} tone="neutral">
                          {kw}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </ScrollArea>

          {updateNotice ? <div className="mt-3 shrink-0">{updateNotice}</div> : null}
        </aside>

        {/* Center preview stage */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden px-5 py-4">
          {lost.length > 0 ? (
            <Banner
              tone="warning"
              title={t.edit.lostTitle(lost.length)}
              description={t.edit
                .lostDescription(
                  lostNames.length > 0
                    ? `${lostNames.slice(0, 3).join(", ")}${lostNames.length > 3 ? "…" : "."}`
                    : "",
                )
                .trim()}
              className="w-full max-w-3xl"
            />
          ) : null}

          {missingCloudCount > 0 ? (
            <Banner
              tone="neutral"
              title={t.edit.cloudMissingTitle(missingCloudCount)}
              description={t.edit.cloudMissingDescription}
              className="w-full max-w-3xl"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  loading={preparingMedia}
                  disabled={Boolean(busyReason) && !preparingMedia}
                  {...(busyReason ? { title: busyReason } : null)}
                  onClick={onPrepareMedia}
                >
                  {preparingMedia ? t.edit.downloadingOriginals : t.edit.downloadOriginals}
                </Button>
              }
            />
          ) : null}

          {primaryVoiceProblem ? (
            <Banner
              tone="warning"
              title={t.edit.voiceWarningTitle}
              description={t.edit.voiceWarningDescription(
                (primaryVoiceProblem.missingFrames / fps).toFixed(1),
              )}
              className="w-full max-w-3xl"
              action={
                <>
                  <Button size="sm" variant="secondary" onClick={() => setLeftTab("audio")}>
                    {t.edit.shortenLine}
                  </Button>
                  <Button size="sm" variant="primary" onClick={handleExtendLastShot}>
                    {t.edit.extendLastShot}
                  </Button>
                </>
              }
            />
          ) : null}

          <div className="@container-size flex min-h-0 w-full flex-1 items-center justify-center">
            <div
              className="overflow-hidden rounded-lg border border-border-subtle bg-panel shadow-md"
              // The largest frame of the film's shape that fits between the banners and the controls.
              style={{
                aspectRatio: `${project.width} / ${project.height}`,
                width: `min(100cqw, 100cqh * ${project.width / project.height})`,
              }}
            >
              {preview ? (
                <CutPreview
                  ref={previewRef}
                  aspectRatio={preview.aspectRatio}
                  cut={preview.cut}
                  frameRate={preview.frameRate}
                  width={preview.width}
                  height={preview.height}
                  media={preview.media}
                  mediaUrls={preview.mediaUrls}
                  muted={isMuted}
                  onFrameChange={playhead.set}
                  onPlayStateChange={setIsPlaying}
                />
              ) : (
                <div className="flex size-full items-center justify-center text-sm text-muted">
                  {t.common.working}
                </div>
              )}
            </div>
          </div>

          {/* Transport bar */}
          <div className="flex w-full max-w-3xl items-center justify-between gap-4">
            <div className="font-mono text-xs text-ink tabular-nums">
              <PlayheadTime playhead={playhead} fps={fps} />
              <span className="text-muted"> / {formatTimecodeLong(totalFrames, fps)}</span>
            </div>

            <div className="flex items-center gap-2">
              <IconButton
                icon={<SkipBackIcon size={15} />}
                label={t.edit.prevScene}
                size="sm"
                variant="ghost"
                onClick={jumpPrevScene}
              />
              <IconButton
                icon={isPlaying ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                label={isPlaying ? t.edit.pause : t.edit.play}
                size="md"
                variant="secondary"
                shape="circle"
                onClick={() => previewRef.current?.toggle()}
              />
              <IconButton
                icon={<SkipForwardIcon size={15} />}
                label={t.edit.nextScene}
                size="sm"
                variant="ghost"
                onClick={jumpNextScene}
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">{t.edit.previewMeta(project.height, fps)}</span>
              <IconButton
                icon={isMuted ? <VolumeMuteIcon size={14} /> : <VolumeIcon size={14} />}
                label={isMuted ? t.edit.unmute : t.edit.mute}
                size="sm"
                variant="ghost"
                onClick={() => setIsMuted((prev) => !prev)}
              />
            </div>
          </div>
        </main>

        {/* Right panel: Conversation & version switcher */}
        <aside className="flex w-80 shrink-0 flex-col border-l border-border-subtle bg-sidebar">
          <Conversation
            title={t.edit.conversationTitle}
            className="rounded-none border-0"
            headerActions={
              <div className="flex flex-wrap items-center gap-1">
                {allCuts.map((item) => (
                  <Button
                    key={item.id}
                    size="sm"
                    variant={item.version === cut.version ? "primary" : "ghost"}
                    onClick={() => onSelectVersion(item.version)}
                  >
                    {t.edit.versionLabel(item.version)}
                  </Button>
                ))}
              </div>
            }
            messages={conversationMessages}
            loading={revising}
            loadingLabel={t.edit.thinkingWithElapsed(formatElapsedSeconds(reviseElapsed))}
            footer={
              <PromptField
                placeholder={t.edit.promptPlaceholder}
                ariaLabel={t.edit.promptAriaLabel}
                sendLabel={t.edit.sendLabel}
                loading={revising}
                disabled={Boolean(busyReason)}
                {...(busyReason && !revising ? { description: busyReason } : null)}
                onSubmit={onRevise}
              />
            }
          />
        </aside>
      </div>

      {/* Bottom timeline */}
      <div
        className="shrink-0 border-t border-border-subtle"
        onContextMenu={(event) => {
          const frame = playhead.get();
          const targetClip = selectedClipId
            ? cut.video.find((c) => c.id === selectedClipId)
            : cut.video.find(
                (c) => frame >= c.startFrame && frame < c.startFrame + c.durationFrames,
              );
          if (targetClip) {
            event.preventDefault();
            onTimelineClipContextMenu(targetClip, fps, () => seekToFrame(targetClip.startFrame));
          }
        }}
      >
        {cutContents?.hasUnrecordedScript && leftTab !== "audio" ? (
          <button
            type="button"
            onClick={() => setLeftTab("audio")}
            className="flex w-full cursor-pointer items-center justify-center gap-2 border-0 border-b border-border-subtle bg-panel px-4 py-1.5 text-xs font-medium text-ink transition-colors duration-100 hover:bg-control focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none"
          >
            <MicIcon size={13} className="text-change" />
            <span>{t.edit.recordScriptLaneInvite}</span>
          </button>
        ) : null}
        <LiveTimeline
          ariaLabel={t.edit.timelineAriaLabel}
          tracks={tracks}
          clips={timelineClips}
          sequence={{ track: "video", onEdit: handleVideoEdit, messages: t.edit.timeline }}
          fitLabel={t.edit.fitTimeline}
          totalFrames={totalFrames}
          fps={fps}
          playhead={playhead}
          onPlayheadChange={seekToFrame}
          selectedClipId={selectedClipId}
          onSelectClip={(id) => {
            setSelectedClipId(id);
            if (id && voiceProblemIds.has(id)) {
              setLeftTab("audio");
            }
          }}
          zoomInLabel={t.edit.zoomIn}
          zoomOutLabel={t.edit.zoomOut}
          playheadLabel={t.edit.playheadLabel}
          className="rounded-none border-0"
        />
      </div>
    </div>
  );
}
