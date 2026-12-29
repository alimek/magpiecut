import { AlertCircleIcon } from "../icons.tsx";
import { Button } from "./button.tsx";

/** A failed request can be sent again or returned to the field. */
export function CorrectionStatus({
  title,
  reason,
  retry,
  edit,
  busy,
  onRetry,
  onEdit,
}: {
  readonly title: string;
  readonly reason: string;
  readonly retry: string;
  readonly edit: string;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onEdit: () => void;
}) {
  return (
    <div className="flex items-start gap-2">
      <AlertCircleIcon size={14} className="mt-0.5 shrink-0 text-danger" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div role="status">
          <p className="m-0 text-md font-medium text-ink">{title}</p>
          <p className="mt-0.5 mb-0 text-xs text-secondary">{reason}</p>
        </div>
        <div className="mt-1 flex gap-2">
          <Button size="sm" disabled={busy} onClick={onRetry}>
            {retry}
          </Button>
          <Button size="sm" variant="ghost" onClick={onEdit}>
            {edit}
          </Button>
        </div>
      </div>
    </div>
  );
}
