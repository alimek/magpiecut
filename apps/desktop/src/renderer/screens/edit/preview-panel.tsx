import type { Cut, Preview, Project } from "@magpiecut/core";
import { CutPreview } from "@magpiecut/render/preview";
import type { CutPreviewHandle } from "@magpiecut/render/preview";
import {
  Banner,
  Button,
  IconButton,
  LoaderIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  VolumeMuteIcon,
} from "@magpiecut/ui";
import { useState } from "react";
import type { RefObject } from "react";
import { useLiveValue } from "../../hooks/live-value.ts";
import type { LiveValue } from "../../hooks/live-value.ts";
import type { Messages } from "../../i18n/index.ts";
import { buildExtendLastShotEdit } from "../../rules/edit-rules.ts";
import type { CutVoiceProblem } from "../../rules/edit-rules.ts";
import type { EditScreenProps } from "../edit-screen.tsx";

function formatTimecodeLong(frame: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const clamped = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(clamped / safeFps);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const rem = clamped % safeFps;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

// The playhead moves on every frame. Only the time and the timeline are drawn again for it.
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

export interface PreviewPanelProps {
  readonly project: Project;
  readonly cut: Cut;
  readonly preview: Preview | null;
  readonly previewRef: RefObject<CutPreviewHandle | null>;
  readonly playhead: LiveValue<number>;
  readonly totalFrames: number;
  readonly fps: number;
  readonly voiceProblem: CutVoiceProblem | undefined;
  readonly notice?: React.ReactNode;
  readonly preparingMedia: boolean;
  readonly busyReason: string | null;
  /** The microphone is on, so the film must stay quiet. */
  readonly playLocked: boolean;
  readonly onTogglePlay: () => void;
  readonly onSeek: (frame: number) => void;
  readonly onManualEdit: EditScreenProps["onManualEdit"];
  readonly onPrepareMedia: () => void;
  readonly onShortenLine: () => void;
  readonly t: Messages;
}

/** The film, what is wrong with it, and the buttons that play it. */
export function PreviewPanel({
  project,
  cut,
  preview,
  previewRef,
  playhead,
  totalFrames,
  fps,
  voiceProblem,
  notice,
  preparingMedia,
  busyReason,
  playLocked,
  onTogglePlay,
  onSeek,
  onManualEdit,
  onPrepareMedia,
  onShortenLine,
  t,
}: PreviewPanelProps) {
  // Another version is another player, and that one starts paused.
  const [playingCutId, setPlayingCutId] = useState<string | null>(null);
  const isPlaying = preview !== null && playingCutId === preview.cut.id;
  // Sound in preview is on by default.
  const [isMuted, setIsMuted] = useState(false);

  const jumpPrevScene = () => {
    const prev = [...cut.scenes].reverse().find((sc) => sc.startFrame < playhead.get() - 5);
    onSeek(prev ? prev.startFrame : 0);
  };

  const jumpNextScene = () => {
    const next = cut.scenes.find((sc) => sc.startFrame > playhead.get() + 5);
    onSeek(next ? next.startFrame : totalFrames - 1);
  };

  const handleExtendLastShot = () => {
    if (!voiceProblem) {
      return;
    }
    const edit = buildExtendLastShotEdit(cut, voiceProblem.missingFrames + fps);
    if (edit) {
      void onManualEdit(edit);
    }
  };

  const pictureWidth = `min(100cqw, (100cqh - var(--spacing-control-md) - 0.75rem) * ${project.width / project.height})`;
  const lost = preview?.lost ?? [];
  const lostNames = lost.flatMap(({ filename }) => filename ?? []);
  const missingCloudCount = preview?.missingAssetIds.length ?? 0;

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden px-5 py-4">
      {notice}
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

      {voiceProblem ? (
        <Banner
          tone="warning"
          title={t.edit.voiceWarningTitle}
          description={t.edit.voiceWarningDescription(
            (voiceProblem.missingFrames / fps).toFixed(1),
          )}
          className="w-full max-w-3xl"
          action={
            <>
              <Button size="sm" variant="secondary" onClick={onShortenLine}>
                {t.edit.shortenLine}
              </Button>
              <Button size="sm" variant="primary" onClick={handleExtendLastShot}>
                {t.edit.extendLastShot}
              </Button>
            </>
          }
        />
      ) : null}

      <div className="@container-size flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-3">
        {/* The largest frame of the film's shape that fits above the controls, which are as wide. */}
        <div
          className="shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-panel shadow-md"
          style={{
            aspectRatio: `${project.width} / ${project.height}`,
            width: pictureWidth,
          }}
        >
          {preview ? (
            <CutPreview
              // Another version opens where the last one was.
              key={preview.cut.id}
              initialFrame={Math.min(playhead.get(), totalFrames - 1)}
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
              onPlayStateChange={(playing) => setPlayingCutId(playing ? preview.cut.id : null)}
            />
          ) : (
            <div
              role="status"
              className="flex size-full items-center justify-center gap-2 text-sm text-muted"
            >
              <LoaderIcon size={16} className="animate-spin motion-reduce:animate-none" />
              {t.common.working}
            </div>
          )}
        </div>

        <div
          className="@container flex h-control-md min-w-56 shrink-0 items-center justify-between gap-4"
          style={{ width: pictureWidth }}
        >
          <div className="font-mono text-xs whitespace-nowrap text-ink tabular-nums">
            <PlayheadTime playhead={playhead} fps={fps} />
            <span className="hidden text-muted @xs:inline">
              {" "}
              / {formatTimecodeLong(totalFrames, fps)}
            </span>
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
              disabled={playLocked || preview === null}
              onClick={onTogglePlay}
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
            <span className="hidden text-xs whitespace-nowrap text-muted @md:inline">
              {t.edit.previewMeta(project.height, fps)}
            </span>
            <IconButton
              icon={isMuted ? <VolumeMuteIcon size={14} /> : <VolumeIcon size={14} />}
              label={isMuted ? t.edit.unmute : t.edit.mute}
              size="sm"
              variant="ghost"
              onClick={() => setIsMuted((prev) => !prev)}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
