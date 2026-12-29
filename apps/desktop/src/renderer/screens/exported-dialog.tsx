import type { ClipId, Cut, FilmUse } from "@magpiecut/core";
import { Button, Dialog } from "@magpiecut/ui";
import { FilmUseNotice } from "../components/film-use-notice.tsx";
import type { Messages } from "../i18n/index.ts";
import type { CutContents } from "../rules/edit-rules.ts";

export interface ExportedDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly folderPath: string;
  readonly durationLabel: string;
  readonly usedShotsCount: number;
  readonly cut: Cut;
  readonly cutContents: CutContents;
  readonly files: ReadonlyArray<string>;
  readonly folderId: string;
  readonly use: FilmUse;
  readonly onShowInFinder: (folderId: string) => void;
  readonly onCopy: (text: string) => Promise<boolean>;
  readonly onShowLines: (first: ClipId) => void;
  readonly returnsFocus: boolean;
  readonly t: Messages;
}

export function ExportedDialog({
  open,
  onOpenChange,
  folderPath,
  durationLabel,
  usedShotsCount,
  cut,
  cutContents,
  files,
  folderId,
  use,
  onShowInFinder,
  onCopy,
  onShowLines,
  returnsFocus,
  t,
}: ExportedDialogProps) {
  const rows: Array<{ readonly left: string; readonly right: string }> = [];

  const editors: Array<"davinci" | "finalcut"> = [];
  for (const file of files) {
    const lower = file.toLowerCase();
    if (lower.endsWith(".mp4")) {
      rows.push({ left: file, right: t.exportedDialog.readyFilm(durationLabel) });
    } else if (lower.endsWith("(final cut).fcpxml")) {
      rows.push({ left: file, right: t.exportedDialog.finalcutTimeline });
      editors.push("finalcut");
    } else {
      rows.push({ left: file, right: t.exportedDialog.davinciTimeline });
      editors.push("davinci");
    }
  }

  if (editors.length > 0) {
    rows.push({
      left: t.exportedDialog.footageRow,
      right: t.exportedDialog.footageDetail(usedShotsCount),
    });
    if (cutContents.hasVoice || cutContents.hasMusic) {
      rows.push({
        left: t.exportedDialog.audioRow,
        right: t.exportedDialog.audioDetail(cutContents),
      });
    }
    if (cutContents.hasGraphics) {
      rows.push({ left: t.exportedDialog.graphicsRow, right: t.exportedDialog.graphicsDetail });
    }
  }

  const title =
    editors.length === 0
      ? t.exportedDialog.filmReady
      : editors.length === files.length
        ? t.exportedDialog.projectReady
        : t.exportedDialog.filmAndProjectReady;

  return (
    <Dialog
      returnsFocus={returnsFocus}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={t.exportedDialog.savedTo(folderPath)}
      closeLabel={t.common.close}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => onShowInFinder(folderId)}>
            {t.exportedDialog.showInFinder}
          </Button>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            {t.exportedDialog.backToEdit}
          </Button>
        </>
      }
    >
      <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-card">
        {rows.map((row) => (
          <div
            key={row.left}
            className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
          >
            <span className="font-medium text-ink">{row.left}</span>
            <span className="text-right text-xs text-secondary">{row.right}</span>
          </div>
        ))}
      </div>

      <FilmUseNotice cut={cut} use={use} onCopy={onCopy} onShowLines={onShowLines} t={t} />

      {editors.map((editor) => (
        <div key={editor} className="flex flex-col gap-1 pt-1">
          <h4 className="m-0 text-xs font-semibold text-ink">
            {t.exportedDialog.howToOpen[editor].heading}
          </h4>
          <p className="m-0 text-xs text-secondary">{t.exportedDialog.howToOpen[editor].body}</p>
        </div>
      ))}
    </Dialog>
  );
}
