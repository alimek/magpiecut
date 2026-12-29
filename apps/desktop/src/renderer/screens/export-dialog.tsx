import type {
  ClipId,
  Cut,
  DesktopApi,
  DesktopError,
  ExportFormat,
  ExportOptions,
  ProjectId,
} from "@magpiecut/core";
import { Banner, Button, Checkbox, Dialog, Progress, SegmentedControl } from "@magpiecut/ui";
import { useState } from "react";
import { FilmUseNotice } from "../components/film-use-notice.tsx";
import type { Messages } from "../i18n/index.ts";
import type { JobStage } from "../i18n/types.ts";
import type { CutContents } from "../rules/edit-rules.ts";

type ExportInfo = Extract<
  Awaited<ReturnType<DesktopApi["getExportInfo"]>>,
  { _tag: "Ok" }
>["value"];

export type ExportInfoState =
  | { readonly _tag: "loading"; readonly projectId: ProjectId; readonly version: number }
  | {
      readonly _tag: "ready";
      readonly projectId: ProjectId;
      readonly version: number;
      readonly info: ExportInfo;
    }
  | {
      readonly _tag: "error";
      readonly projectId: ProjectId;
      readonly version: number;
      readonly error: DesktopError;
    };

export interface ExportDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly projectId: ProjectId;
  readonly filmName: string;
  readonly version: number;
  readonly cut: Cut;
  readonly cutContents: CutContents;
  readonly exportInfoState: ExportInfoState | null;
  readonly onRetryExportInfo: () => void;
  readonly exportingJob: {
    readonly stage: JobStage;
    readonly done: number;
    readonly total: number;
  } | null;
  readonly busyReason: string | null;
  readonly onExport: (options: ExportOptions) => void;
  readonly onCancelJob: () => void;
  readonly onCopy: (text: string) => Promise<boolean>;
  readonly onShowLines: (first: ClipId) => void;
  readonly returnsFocus: boolean;
  readonly t: Messages;
}

export function ExportDialog({
  open,
  onOpenChange,
  projectId,
  filmName,
  version,
  cut,
  cutContents,
  exportInfoState,
  onRetryExportInfo,
  exportingJob,
  busyReason,
  onExport,
  onCancelJob,
  onCopy,
  onShowLines,
  returnsFocus,
  t,
}: ExportDialogProps) {
  const [includeMp4, setIncludeMp4] = useState(true);
  const [includeDavinci, setIncludeDavinci] = useState(true);
  const [includeFinalcut, setIncludeFinalcut] = useState(false);
  const [resolution, setResolution] = useState<ExportOptions["resolution"]>("2160p");
  const [codec, setCodec] = useState<ExportOptions["codec"]>("h265");

  const selectedFormats: Array<ExportFormat> = [];
  if (includeMp4) {
    selectedFormats.push("mp4");
  }
  if (includeDavinci) {
    selectedFormats.push("davinci");
  }
  if (includeFinalcut) {
    selectedFormats.push("finalcut");
  }

  const matchesCurrentVersion =
    exportInfoState !== null &&
    exportInfoState.projectId === projectId &&
    exportInfoState.version === version;
  const readyInfo =
    matchesCurrentVersion && exportInfoState._tag === "ready" ? exportInfoState.info : null;
  const lookupError =
    matchesCurrentVersion && exportInfoState._tag === "error" ? exportInfoState.error : null;

  const hasTruncatedVoice = (readyInfo?.truncatedVoiceIds.length ?? 0) > 0;

  const description = readyInfo
    ? readyInfo.cloudItems > 0
      ? t.exportDialog.cloudNotice(readyInfo.cloudItems)
      : t.exportDialog.localNotice(readyInfo.usedItems)
    : lookupError
      ? t.exportDialog.lookupFailedTitle
      : t.exportDialog.checkingFiles;

  const resolutionDisplay = resolution === "2160p" ? "4K" : "1080p";
  const codecDisplay = codec === "h265" ? "H.265" : "H.264";

  const handleExportClick = () => {
    const first = selectedFormats[0];
    if (!first || !readyInfo) {
      return;
    }
    onExport({
      downloadToken: readyInfo.downloadToken,
      formats: [first, ...selectedFormats.slice(1)],
      resolution,
      codec,
    });
  };

  return (
    <Dialog
      returnsFocus={returnsFocus}
      open={open}
      onOpenChange={(next) => {
        if (!exportingJob) {
          onOpenChange(next);
        }
      }}
      title={t.exportDialog.title(filmName, version)}
      description={description}
      closeLabel={t.common.close}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-4">
          <span className="truncate font-mono text-xs text-muted">
            {busyReason && !exportingJob ? busyReason : t.exportDialog.destinationHint(filmName)}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {exportingJob ? (
              <Button variant="secondary" onClick={onCancelJob}>
                {t.common.cancel}
              </Button>
            ) : (
              <>
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                  {t.common.cancel}
                </Button>
                <Button
                  variant="primary"
                  disabled={!readyInfo || selectedFormats.length === 0 || Boolean(busyReason)}
                  {...(busyReason ? { title: busyReason } : null)}
                  onClick={handleExportClick}
                >
                  {readyInfo?.use.allows === "private"
                    ? t.exportDialog.exportAnywayButton
                    : t.exportDialog.exportButton}
                </Button>
              </>
            )}
          </div>
        </div>
      }
    >
      {lookupError ? (
        <Banner
          tone="danger"
          title={t.exportDialog.lookupFailedTitle}
          description={t.errors[lookupError]}
          action={
            <Button size="sm" variant="secondary" onClick={onRetryExportInfo}>
              {t.common.retry}
            </Button>
          }
        />
      ) : null}

      {hasTruncatedVoice ? (
        <Banner
          tone="warning"
          title={t.exportDialog.voiceWarningTitle}
          description={t.exportDialog.voiceWarningDescription}
          action={
            <Button size="sm" variant="secondary" onClick={() => onOpenChange(false)}>
              {t.exportDialog.backToFix}
            </Button>
          }
        />
      ) : null}

      {readyInfo ? (
        <FilmUseNotice
          cut={cut}
          use={readyInfo.use}
          onCopy={onCopy}
          onShowLines={onShowLines}
          t={t}
        />
      ) : null}

      <div className="flex flex-col gap-2">
        {/* MP4 option */}
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
          <div className="flex items-start justify-between gap-3">
            <Checkbox
              checked={includeMp4}
              onCheckedChange={setIncludeMp4}
              disabled={Boolean(exportingJob)}
              label={t.exportDialog.mp4Title}
              description={t.exportDialog.mp4Description(
                resolutionDisplay,
                codecDisplay,
                cutContents,
              )}
            />
            <span className="font-mono text-xs text-muted">.mp4</span>
          </div>
          {includeMp4 ? (
            <div className="flex flex-wrap items-center gap-4 pl-6">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted">{t.exportDialog.resolutionLabel}</span>
                <SegmentedControl
                  ariaLabel={t.exportDialog.resolutionLabel}
                  value={resolution}
                  disabled={Boolean(exportingJob)}
                  onValueChange={(value) => {
                    if (value === "1080p" || value === "2160p") {
                      setResolution(value);
                    }
                  }}
                  options={[
                    { value: "1080p", label: "1080p" },
                    { value: "2160p", label: "4K" },
                  ]}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted">{t.exportDialog.codecLabel}</span>
                <SegmentedControl
                  ariaLabel={t.exportDialog.codecLabel}
                  value={codec}
                  disabled={Boolean(exportingJob)}
                  onValueChange={(value) => {
                    if (value === "h264" || value === "h265") {
                      setCodec(value);
                    }
                  }}
                  options={[
                    { value: "h264", label: "H.264" },
                    { value: "h265", label: "H.265" },
                  ]}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* DaVinci Resolve */}
        <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
          <Checkbox
            checked={includeDavinci}
            onCheckedChange={setIncludeDavinci}
            disabled={Boolean(exportingJob)}
            label={t.exportDialog.davinciTitle}
            description={t.exportDialog.davinciDescription}
          />
          <span className="font-mono text-xs text-muted">.fcpxml</span>
        </div>

        {/* Final Cut Pro */}
        <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
          <Checkbox
            checked={includeFinalcut}
            onCheckedChange={setIncludeFinalcut}
            disabled={Boolean(exportingJob)}
            label={t.exportDialog.finalcutTitle}
            description={t.exportDialog.finalcutDescription}
          />
          <span className="font-mono text-xs text-muted">.fcpxml</span>
        </div>
      </div>

      {/* Included vs manual finish columns (only when a timeline project is selected) */}
      {includeDavinci || includeFinalcut ? (
        <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
          <div className="flex flex-col gap-1">
            <h4 className="m-0 font-semibold text-ink">{t.exportDialog.includedHeading}</h4>
            {t.exportDialog.includedItems(cutContents).map((item) => (
              <span key={item} className="text-secondary">
                {item}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <h4 className="m-0 font-semibold text-ink">{t.exportDialog.finishHeading}</h4>
            {t.exportDialog.finishItems.map((item) => (
              <span key={item} className="text-secondary">
                {item}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {exportingJob ? (
        <div className="pt-1">
          <Progress
            value={exportingJob.total > 0 ? exportingJob.done : null}
            max={Math.max(1, exportingJob.total)}
            label={t.jobStages[exportingJob.stage]}
            tone="accent"
          />
        </div>
      ) : null}
    </Dialog>
  );
}
