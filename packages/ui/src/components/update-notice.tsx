import { AlertCircleIcon, DownloadIcon, LoaderIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Button } from "./button.tsx";
import { Progress } from "./progress.tsx";

export type UpdateNoticeTone = "downloading" | "ready" | "installing" | "failed";

export interface UpdateNoticeAction {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly title?: string;
}

export interface UpdateNoticeProps {
  readonly tone: UpdateNoticeTone;
  readonly title: string;
  readonly description?: string;
  readonly progress?: number | null;
  readonly progressLabel?: string;
  readonly notesLabel?: string;
  readonly notes?: string;
  readonly busyNote?: string;
  readonly primaryAction?: UpdateNoticeAction;
  readonly secondaryAction?: UpdateNoticeAction;
  readonly className?: string;
}

function renderIcon(tone: UpdateNoticeTone) {
  switch (tone) {
    case "downloading":
    case "ready":
      return <DownloadIcon size={14} className="mt-0.5 shrink-0 text-secondary" />;
    case "installing":
      return (
        <LoaderIcon
          size={14}
          className="mt-0.5 shrink-0 animate-spin text-secondary motion-reduce:animate-none"
        />
      );
    case "failed":
      return <AlertCircleIcon size={14} className="mt-0.5 shrink-0 text-danger" />;
  }
}

export function UpdateNotice({
  tone,
  title,
  description,
  progress,
  progressLabel,
  notesLabel,
  notes,
  busyNote,
  primaryAction,
  secondaryAction,
  className,
}: UpdateNoticeProps) {
  const hasNotes = Boolean(notes && notes.trim().length > 0);
  const role = tone === "failed" ? "alert" : "status";

  return (
    <section
      aria-label={title}
      role={role}
      className={cx(
        "flex flex-col gap-2.5 rounded-lg border p-3 text-ink",
        tone === "failed" ? "border-danger/40 bg-danger-bg" : "border-border bg-card",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        {renderIcon(tone)}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-sm font-semibold text-ink">{title}</p>
          {description ? <p className="mt-0.5 mb-0 text-xs text-secondary">{description}</p> : null}
        </div>
      </div>

      {progress !== undefined ? (
        <Progress
          value={progress}
          max={100}
          ariaLabel={progressLabel ?? title}
          {...(progress !== null ? { valueLabel: `${Math.round(progress)}%` } : null)}
          tone="neutral"
        />
      ) : null}

      {hasNotes ? (
        <div className="flex flex-col gap-1">
          {notesLabel ? <span className="text-xs font-medium text-muted">{notesLabel}</span> : null}
          <div
            tabIndex={0}
            role="region"
            aria-label={notesLabel ?? title}
            className="max-h-24 overflow-y-auto rounded-md border border-border-subtle bg-panel px-2.5 py-2 text-xs break-words whitespace-pre-line text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {notes}
          </div>
        </div>
      ) : null}

      {busyNote ? <p className="m-0 text-xs text-warning-ink">{busyNote}</p> : null}

      {primaryAction || secondaryAction ? (
        <div className="flex flex-col gap-1.5">
          {primaryAction ? (
            <Button
              size="sm"
              variant="primary"
              disabled={primaryAction.disabled ?? false}
              {...(primaryAction.title !== undefined ? { title: primaryAction.title } : null)}
              onClick={primaryAction.onClick}
              className="w-full"
            >
              {primaryAction.label}
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={secondaryAction.disabled ?? false}
              {...(secondaryAction.title !== undefined ? { title: secondaryAction.title } : null)}
              onClick={secondaryAction.onClick}
              className="w-full"
            >
              {secondaryAction.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
