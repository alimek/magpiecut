import { Button, Dialog } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import type { CutContents } from "../rules/edit-rules.ts";

export interface ExportedDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly folderPath: string;
  readonly durationLabel: string;
  readonly usedShotsCount: number;
  readonly cutContents: CutContents;
  readonly files: ReadonlyArray<string>;
  readonly folderId: string;
  readonly onShowInFinder: (folderId: string) => void;
  readonly t: Messages;
}

export function ExportedDialog({
  open,
  onOpenChange,
  folderPath,
  durationLabel,
  usedShotsCount,
  cutContents,
  files,
  folderId,
  onShowInFinder,
  t,
}: ExportedDialogProps) {
  const rows: Array<{ readonly left: string; readonly right: string }> = [];

  for (const file of files) {
    const lower = file.toLowerCase();
    if (lower.endsWith(".mp4")) {
      rows.push({ left: file, right: t.exportedDialog.readyFilm(durationLabel) });
    } else if (lower.includes("final cut") || lower.includes("finalcut")) {
      rows.push({ left: file, right: t.exportedDialog.finalcutTimeline });
    } else {
      rows.push({ left: file, right: t.exportedDialog.davinciTimeline });
    }
  }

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
  if (cutContents.hasGraphics || cutContents.hasTitles) {
    rows.push({
      left: t.exportedDialog.graphicsRow,
      right: t.exportedDialog.graphicsDetail(cutContents),
    });
  }

  const hasTimelineExport = files.some((file) => file.toLowerCase().endsWith(".fcpxml"));

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.exportedDialog.title}
      description={t.exportedDialog.savedTo(folderPath)}
      closeLabel={t.common.close}
      size="md"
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

      {hasTimelineExport ? (
        <div className="flex flex-col gap-1 pt-1">
          <h4 className="m-0 text-xs font-semibold text-ink">
            {t.exportedDialog.howToOpenHeading}
          </h4>
          <p className="m-0 text-xs text-secondary">{t.exportedDialog.howToOpenBody}</p>
        </div>
      ) : null}
    </Dialog>
  );
}
