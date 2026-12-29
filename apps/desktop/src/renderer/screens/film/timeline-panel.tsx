import { thumbnailUrl } from "@magpiecut/core";
import type { Cut, Project, VideoClip } from "@magpiecut/core";
import { MusicIcon, MicIcon, ThumbnailImage, Timeline } from "@magpiecut/ui";
import type { TimelineClip, TimelineProps, TimelineTrack } from "@magpiecut/ui";
import { useCallback, useMemo } from "react";
import { useLiveValue } from "../../hooks/live-value.ts";
import type { LiveValue } from "../../hooks/live-value.ts";
import type { SoundLevels } from "../../hooks/use-edit-session.ts";
import type { Messages } from "../../i18n/index.ts";
import { translateVideoEdit } from "../../rules/edit-rules.ts";
import type { CutHighlightSet, VideoEdit } from "../../rules/edit-rules.ts";
import { clipWaveform } from "../../rules/waveform.ts";
import type { StageProps } from "./stage.tsx";

function LiveTimeline({
  playhead,
  ...props
}: Omit<TimelineProps, "playheadFrame"> & { readonly playhead: LiveValue<number> }) {
  const playheadFrame = useLiveValue(playhead, (frame) => frame);
  return <Timeline {...props} playheadFrame={playheadFrame} />;
}

export interface TimelinePanelProps {
  readonly project: Project;
  readonly cut: Cut;
  readonly soundLevels: SoundLevels;
  readonly playhead: LiveValue<number>;
  readonly totalFrames: number;
  readonly fps: number;
  readonly changedIds: CutHighlightSet;
  readonly voiceProblemIds: ReadonlySet<string>;
  readonly limitingLineIds: ReadonlyArray<string>;
  readonly selectedClipId: string | null;
  readonly inviteToCreate: boolean;
  readonly inviteToRecord: boolean;
  readonly onSelectClip: (id: string | null) => void;
  readonly onSeek: (frame: number) => void;
  readonly onManualEdit: StageProps["onManualEdit"];
  readonly onClipContextMenu: (clip: VideoClip, fps: number, onJump: () => void) => void;
  readonly onOpen: (panel: "audio" | "music" | "script" | "graphics" | "footage") => void;
  readonly t: Messages;
}

export function TimelinePanel({
  project,
  cut,
  soundLevels,
  playhead,
  totalFrames,
  fps,
  changedIds,
  voiceProblemIds,
  limitingLineIds,
  selectedClipId,
  inviteToCreate,
  inviteToRecord,
  onSelectClip,
  onSeek,
  onManualEdit,
  onClipContextMenu,
  onOpen,
  t,
}: TimelinePanelProps) {
  const tracks: ReadonlyArray<TimelineTrack> = useMemo(
    () => [
      {
        id: "captions",
        label: t.edit.tracks.captions,
        kind: "captions",
        onActivate: () => onOpen("script"),
      },
      {
        id: "video",
        label: t.edit.tracks.video,
        kind: "video",
        onActivate: () => onOpen("footage"),
      },
      {
        id: "graphics",
        label: t.edit.tracks.graphics,
        kind: "graphics",
        onActivate: () => onOpen("graphics"),
      },
      {
        id: "voiceover",
        label: t.edit.tracks.voiceover,
        kind: "voiceover",
        onActivate: () => onOpen("audio"),
      },
      { id: "music", label: t.edit.tracks.music, kind: "music", onActivate: () => onOpen("music") },
    ],
    [t, onOpen],
  );

  const secondsPerFrame = project.frameRate.denominator / project.frameRate.numerator;
  const timelineClips: ReadonlyArray<TimelineClip> = useMemo(() => {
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

    for (const [index, clip] of cut.video.entries()) {
      const fx = t.film;
      const effects = [
        clip.speedPercent && clip.speedPercent + "% " + fx.speed.toLowerCase(),
        clip.colour && (typeof clip.colour === "string" ? fx.looks[clip.colour] : fx.colour),
        clip.movement && fx.moves[clip.movement],
        clip.sound && (clip.sound.muted ? fx.mute : fx.sound),
        cut.fadeInFrames && index === 0 && fx.fadeIn,
        cut.fadeOutFrames && index === cut.video.length - 1 && fx.fadeOut,
      ]
        .filter(Boolean)
        .join(" · ");
      const transition = cut.video[index + 1]?.transitionIn;
      const onClick = () => {
        onSelectClip(clip.id);
        onSeek(clip.startFrame);
      };
      const thumbUrl = thumbnailUrl(clip.assetId);
      const repeats = clip.durationFrames > 220 ? 3 : 2;
      list.push({
        id: clip.id,
        track: "video",
        start: clip.startFrame,
        end: clip.startFrame + clip.durationFrames,
        label: clip.label,
        ...(effects && { effect: { label: effects, onClick } }),
        ...(transition && {
          transition: {
            label:
              fx.transitions[transition.kind] +
              " · " +
              Number((transition.durationFrames / fps).toFixed(2)) +
              " s",
            onClick,
          },
        }),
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
    const recorded = new Set(cut.voice.map((voice) => voice.id));
    for (const line of cut.voiceScript ?? []) {
      if (!recorded.has(line.id) && line.startFrame < totalFrames) {
        list.push({
          id: line.id,
          track: "voiceover",
          start: line.startFrame,
          end: Math.min(totalFrames, line.startFrame + line.durationFrames),
          label: line.text,
          locked: true,
          warning: voiceProblemIds.has(line.id),
        });
      }
    }
    for (const voice of cut.voice) {
      list.push({
        id: voice.id,
        track: "voiceover",
        start: voice.startFrame,
        end: Math.min(totalFrames, voice.startFrame + voice.durationFrames),
        label: voice.text,
        highlighted: changedIds.clipIds.has(voice.id),
        marked: limitingLineIds.includes(voice.id),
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
  }, [
    cut,
    changedIds.clipIds,
    limitingLineIds,
    secondsPerFrame,
    soundLevels,
    totalFrames,
    voiceProblemIds,
    onSeek,
    onSelectClip,
    t,
    fps,
  ]);

  const handleVideoEdit = useCallback(
    async (change: VideoEdit) => {
      const edit = translateVideoEdit(cut.video, change, project.frameRate);
      return edit ? onManualEdit(edit) : false;
    },
    [cut, onManualEdit, project.frameRate],
  );

  // The timeline draws its clips again only when one of these changes, not when a word is typed.
  const sequence = useMemo(
    () => ({ track: "video", onEdit: handleVideoEdit, messages: t.edit.timeline }),
    [handleVideoEdit, t],
  );

  return (
    <div
      className="shrink-0 border-t border-border-subtle"
      onContextMenu={(event) => {
        const frame = playhead.get();
        const targetClip = selectedClipId
          ? cut.video.find((c) => c.id === selectedClipId)
          : cut.video.find((c) => frame >= c.startFrame && frame < c.startFrame + c.durationFrames);
        if (targetClip) {
          event.preventDefault();
          onClipContextMenu(targetClip, fps, () => onSeek(targetClip.startFrame));
        }
      }}
    >
      {inviteToRecord || inviteToCreate ? (
        <button
          type="button"
          onClick={() => onOpen(inviteToRecord ? "audio" : "music")}
          className="flex w-full cursor-pointer items-center justify-center gap-2 border-0 border-b border-border-subtle bg-panel px-4 py-1.5 text-xs font-medium text-ink transition-colors duration-100 hover:bg-control focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none"
        >
          {inviteToRecord ? (
            <MicIcon size={13} className="text-change" />
          ) : (
            <MusicIcon size={13} className="text-change" />
          )}
          <span>{inviteToRecord ? t.edit.recordScriptLaneInvite : t.edit.musicLaneInvite}</span>
        </button>
      ) : null}
      <LiveTimeline
        ariaLabel={t.edit.timelineAriaLabel}
        tracks={tracks}
        clips={timelineClips}
        sequence={sequence}
        fitLabel={t.edit.fitTimeline}
        totalFrames={totalFrames}
        fps={fps}
        playhead={playhead}
        onPlayheadChange={onSeek}
        selectedClipId={selectedClipId}
        onSelectClip={onSelectClip}
        zoomInLabel={t.edit.zoomIn}
        zoomOutLabel={t.edit.zoomOut}
        playheadLabel={t.edit.playheadLabel}
        className="rounded-none border-0"
      />
    </div>
  );
}
