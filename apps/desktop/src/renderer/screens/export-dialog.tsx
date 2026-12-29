import type {
  ClipId,
  Cut,
  DesktopApi,
  DesktopError,
  ExportFolder,
  ExportFormat,
  ExportOptions,
  ProjectId,
} from "@magpiecut/core";
import {
  Banner,
  Button,
  Checkbox,
  Dialog,
  Disclosure,
  Progress,
  SegmentedControl,
} from "@magpiecut/ui";
import { useState } from "react";
import type { ReactNode } from "react";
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
  /** Null until the app knows it. */
  readonly folder: ExportFolder | null;
  readonly onChangeFolder: () => void;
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
  folder,
  onChangeFolder,
  exportingJob,
  busyReason,
  onExport,
  onCancelJob,
  onCopy,
  onShowLines,
  returnsFocus,
  t,
}: ExportDialogProps) {
  const [includeFilm, setIncludeFilm] = useState(true);
  const [includeProject, setIncludeProject] = useState(false);
  const [editor, setEditor] = useState<Exclude<ExportFormat, "mp4">>("davinci");
  /** Null leaves it to the footage. */
  const [chosenResolution, setChosenResolution] = useState<ExportOptions["resolution"] | null>(
    null,
  );
  const [codec, setCodec] = useState<ExportOptions["codec"]>("h264");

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

  const footageResolution = readyInfo?.resolution ?? null;
  const resolution = chosenResolution ?? footageResolution;
  const exporting = exportingJob !== null;
  const formats: ReadonlyArray<ExportFormat> = [
    ...(includeFilm ? ["mp4" as const] : []),
    ...(includeProject ? [editor] : []),
  ];

  const handleExportClick = () => {
    const [first, ...rest] = formats;
    if (!first || !readyInfo || !resolution) {
      return;
    }
    onExport({
      downloadToken: readyInfo.downloadToken,
      formats: [first, ...rest],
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
          <span className="truncate text-xs text-muted">
            {busyReason && !exporting ? busyReason : null}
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
                  disabled={
                    !readyInfo ||
                    !folder ||
                    folder.problem !== undefined ||
                    formats.length === 0 ||
                    Boolean(busyReason)
                  }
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
      {/* Scrolls by itself, so the folder, its warning and the buttons stay in view in a small window. */}
      <div className="-mx-6 flex min-h-0 flex-col gap-3 overflow-y-auto px-6">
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
          <ExportOption
            checked={includeFilm}
            onCheckedChange={setIncludeFilm}
            disabled={exporting}
            title={t.exportDialog.filmTitle}
            description={t.exportDialog.filmDescription(
              resolution && {
                resolution,
                codec,
                likeFootage: resolution === footageResolution,
              },
              cutContents,
            )}
            extension=".mp4"
          >
            <Disclosure label={t.exportDialog.moreOptions}>
              <div className="flex flex-wrap gap-4">
                <Setting label={t.exportDialog.resolutionLabel}>
                  <SegmentedControl
                    ariaLabel={t.exportDialog.resolutionLabel}
                    value={resolution ?? ""}
                    disabled={exporting || !resolution}
                    onValueChange={(value) => {
                      if (value === "1080p" || value === "2160p") {
                        setChosenResolution(value);
                      }
                    }}
                    options={[
                      { value: "1080p", label: "1080p" },
                      { value: "2160p", label: "4K" },
                    ]}
                  />
                </Setting>
                <Setting label={t.exportDialog.codecLabel}>
                  <SegmentedControl
                    ariaLabel={t.exportDialog.codecLabel}
                    value={codec}
                    disabled={exporting}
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
                </Setting>
              </div>
              <p className="m-0 text-xs text-muted">{t.exportDialog.codecNote}</p>
            </Disclosure>
          </ExportOption>

          <ExportOption
            checked={includeProject}
            onCheckedChange={setIncludeProject}
            disabled={exporting}
            title={t.exportDialog.projectTitle}
            description={t.exportDialog.projectDescription}
            extension=".fcpxml"
          >
            <Setting label={t.exportDialog.editorLabel}>
              <SegmentedControl
                ariaLabel={t.exportDialog.editorLabel}
                value={editor}
                disabled={exporting}
                onValueChange={(value) => {
                  if (value === "davinci" || value === "finalcut") {
                    setEditor(value);
                  }
                }}
                options={[
                  { value: "davinci", label: "DaVinci Resolve" },
                  { value: "finalcut", label: "Final Cut Pro" },
                ]}
              />
            </Setting>
          </ExportOption>
        </div>

        {/* Included vs manual finish columns (only when a timeline project is selected) */}
        {includeProject ? (
          <div className="grid grid-cols-2 gap-4 pt-1">
            <TextList
              heading={t.exportDialog.includedHeading}
              items={t.exportDialog.includedItems(cutContents)}
            />
            <TextList heading={t.exportDialog.finishHeading} items={t.exportDialog.finishItems} />
          </div>
        ) : null}
      </div>

      <FolderRow folder={folder} disabled={exporting} onChange={onChangeFolder} t={t} />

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

interface ExportOptionProps {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly disabled: boolean;
  readonly title: string;
  readonly description: string;
  readonly extension: string;
  /** Shown while the option is ticked. */
  readonly children: ReactNode;
}

function ExportOption({
  checked,
  onCheckedChange,
  disabled,
  title,
  description,
  extension,
  children,
}: ExportOptionProps) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <Checkbox
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          label={title}
          description={description}
        />
        <span className="font-mono text-xs text-muted">{extension}</span>
      </div>
      {checked ? <div className="pl-6">{children}</div> : null}
    </div>
  );
}

function Setting({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}

interface TextListProps {
  readonly heading: string;
  readonly items: ReadonlyArray<string>;
}

function TextList({ heading, items }: TextListProps) {
  return (
    <div className="flex flex-col gap-1 text-xs">
      <h3 className="m-0 font-semibold text-ink">{heading}</h3>
      <ul className="m-0 list-none p-0 text-secondary">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

interface FolderRowProps {
  readonly folder: ExportFolder | null;
  readonly disabled: boolean;
  readonly onChange: () => void;
  readonly t: Messages;
}

function FolderRow({ folder, disabled, onChange, t }: FolderRowProps) {
  return (
    <>
      <div className="flex items-center gap-2 text-secondary">
        <span className="shrink-0 text-sm">{t.exportDialog.saveIn}</span>
        <span className="min-w-0 flex-1 font-mono text-xs wrap-anywhere select-text">
          {folder?.path}
        </span>
        <Button
          size="sm"
          className="shrink-0"
          aria-label={t.exportDialog.changeFolderLabel}
          disabled={disabled}
          onClick={onChange}
        >
          {t.exportDialog.changeFolder}
        </Button>
      </div>
      {folder?.problem ? <Banner tone="danger" title={t.errors[folder.problem]} /> : null}
    </>
  );
}
