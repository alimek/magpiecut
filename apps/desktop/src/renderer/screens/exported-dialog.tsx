import { Button, Dialog } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";

export interface ExportedDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly filmName: string;
  readonly durationLabel: string;
  readonly usedShotsCount: number;
  readonly files: ReadonlyArray<string>;
  readonly folderId: string;
  readonly onShowInFinder: (folderId: string) => void;
  readonly t: Messages;
}

export function ExportedDialog({
  open,
  onOpenChange,
  filmName,
  durationLabel,
  usedShotsCount,
  files,
  folderId,
  onShowInFinder,
  t,
}: ExportedDialogProps) {
  const rows: Array<{ readonly left: string; readonly right: string }> = [];

  for (const file of files) {
    if (file.endsWith(".mp4")) {
      rows.push({ left: file, right: t.exportedDialog.readyFilm(durationLabel) });
    } else if (file.includes("Final Cut")) {
      rows.push({ left: file, right: t.exportedDialog.finalcutTimeline });
    } else {
      rows.push({ left: file, right: t.exportedDialog.davinciTimeline });
    }
  }

  rows.push(
    { left: t.exportedDialog.footageRow, right: t.exportedDialog.footageDetail(usedShotsCount) },
    { left: t.exportedDialog.audioRow, right: t.exportedDialog.audioDetail },
    { left: t.exportedDialog.graphicsRow, right: t.exportedDialog.graphicsDetail },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.exportedDialog.title}
      description={t.exportedDialog.savedTo(t.exportDialog.destinationHint(filmName))}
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

      <div className="flex flex-col gap-1 pt-1">
        <h4 className="m-0 text-xs font-semibold text-ink">{t.exportedDialog.howToOpenHeading}</h4>
        <p className="m-0 text-xs text-secondary">{t.exportedDialog.howToOpenBody}</p>
      </div>
    </Dialog>
  );
}
