import { LoaderIcon } from "../icons.tsx";
import { Button } from "./button.tsx";

export function JobStatus({
  label,
  detail,
  cancel,
  onCancel,
}: {
  readonly label: string;
  readonly detail: string;
  readonly cancel: string;
  readonly onCancel: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm text-secondary">
      <LoaderIcon size={14} className="shrink-0 animate-spin motion-reduce:animate-none" />
      <span role="status" className="truncate" title={label}>
        {label}
      </span>
      <span aria-live="off" className="shrink-0 font-mono text-xs tabular-nums">
        {detail}
      </span>
      <Button variant="ghost" className="ml-auto" size="sm" onClick={onCancel}>
        {cancel}
      </Button>
    </div>
  );
}
