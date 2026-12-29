import { thumbnailUrl } from "@magpiecut/core";
import type { Messages } from "../../i18n/index.ts";
import type { Cut, CutEdit } from "@magpiecut/core";
import { Select, SidebarRow, ThumbnailImage } from "@magpiecut/ui";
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
  t,
  onEdit,
  disabled,
}: {
  readonly cut: Cut;
  readonly fps: number;
  readonly changedIds: CutHighlightSet;
  readonly playhead: LiveValue<number>;
  t: Messages;
  onEdit: (edit: CutEdit) => Promise<boolean>;
  disabled: boolean;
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
          <div key={scene.id} className="flex flex-col gap-1">
            <SidebarRow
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
            {activeSceneId === scene.id ? (
              <Select
                label={t.film.resize}
                value={String(scene.durationFrames)}
                disabled={disabled}
                options={[
                  ...new Set([
                    scene.durationFrames,
                    scene.durationFrames - fps,
                    scene.durationFrames + fps,
                  ]),
                ]
                  .filter((n) => n > 0)
                  .sort((a, b) => a - b)
                  .map((n) => ({ value: String(n), label: Number((n / fps).toFixed(2)) + " s" }))}
                onValueChange={(n) =>
                  void onEdit({ _tag: "ResizeScene", id: scene.id, durationFrames: Number(n) })
                }
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
