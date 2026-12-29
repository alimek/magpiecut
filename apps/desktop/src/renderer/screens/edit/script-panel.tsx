import { thumbnailUrl } from "@magpiecut/core";
import type { Cut } from "@magpiecut/core";
import { SidebarRow, ThumbnailImage } from "@magpiecut/ui";
import { useLiveValue } from "../../hooks/live-value.ts";
import type { LiveValue } from "../../hooks/live-value.ts";
import { formatFramesShort } from "../../rules/edit-rules.ts";
import type { CutHighlightSet } from "../../rules/edit-rules.ts";

export function ScriptPanel({
  cut,
  fps,
  changedIds,
  playhead,
  onSeek,
}: {
  readonly cut: Cut;
  readonly fps: number;
  readonly changedIds: CutHighlightSet;
  readonly playhead: LiveValue<number>;
  readonly onSeek: (frame: number) => void;
}) {
  const activeSceneId = useLiveValue(
    playhead,
    (frame) =>
      cut.scenes.find(
        (scene) => frame >= scene.startFrame && frame < scene.startFrame + scene.durationFrames,
      )?.id,
  );
  return (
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
            onClick={() => onSeek(scene.startFrame)}
            thumbnail={
              firstShot ? <ThumbnailImage src={thumbnailUrl(firstShot.assetId)} /> : undefined
            }
          />
        );
      })}
    </div>
  );
}
