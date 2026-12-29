import { pictureLayout, thumbnailUrl } from "@magpiecut/core";
import type { CutEdit, Project, VideoClip } from "@magpiecut/core";
import { Button, FramedPicture, SegmentedControl } from "@magpiecut/ui";
import type { Messages } from "../../i18n/index.ts";
import { buildFramingEdit, formatFramesShort } from "../../rules/edit-rules.ts";

export interface ShotInspectorProps {
  readonly clip: VideoClip;
  readonly source: { readonly width: number; readonly height: number };
  readonly film: Pick<Project, "width" | "height">;
  readonly fps: number;
  readonly busyReason: string | null;
  readonly onManualEdit: (edit: CutEdit) => Promise<boolean>;
  readonly t: Messages;
}

/** How the picture of the selected shot sits in the film, and why. */
export function ShotInspector({
  clip,
  source,
  film,
  fps,
  busyReason,
  onManualEdit,
  t,
}: ShotInspectorProps) {
  const text = t.edit.framing;
  const layout = pictureLayout(source, film, clip);
  const chosen = layout.reason === "chosen";
  const start = formatFramesShort(clip.startFrame, fps);
  const end = formatFramesShort(clip.startFrame + clip.durationFrames, fps);
  return (
    <section
      aria-label={text.sectionLabel(clip.label)}
      className="flex shrink-0 flex-col gap-2 rounded-md border border-border-subtle bg-card p-2"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium text-ink">{clip.label}</span>
        <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
          {start}–{end}
        </span>
      </div>
      <FramedPicture
        src={thumbnailUrl(clip.assetId)}
        ratio={film.width / film.height}
        place={layout}
        label={layout.mode === "fill" ? text.pictureFills : text.pictureWhole}
      />
      <span className="text-xs font-medium text-muted">{text.heading}</span>
      <SegmentedControl
        ariaLabel={text.heading}
        fill
        value={layout.mode}
        disabled={busyReason !== null}
        onValueChange={(mode) => {
          if ((mode === "fill" || mode === "fit") && mode !== layout.mode) {
            void onManualEdit(buildFramingEdit(clip, mode));
          }
        }}
        options={[
          { value: "fill", label: text.fill },
          { value: "fit", label: text.whole },
        ]}
      />
      <p className="m-0 text-xs text-secondary">{text.reason(layout.reason, layout.mode)}</p>
      {chosen ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          disabled={busyReason !== null}
          onClick={() => void onManualEdit(buildFramingEdit(clip, null))}
        >
          {text.letAppChoose}
        </Button>
      ) : null}
    </section>
  );
}
