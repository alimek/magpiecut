import { Button } from "./button.tsx";
import { Progress } from "./progress.tsx";

export interface LibraryProgressProps {
  readonly label: string;
  readonly meta: string;
  readonly detail: string;
  readonly value: number | null;
  readonly max: number;
  readonly action: string;
  readonly onAction: () => void;
}

export function LibraryProgress({
  label,
  meta,
  detail,
  value,
  max,
  action,
  onAction,
}: LibraryProgressProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex min-w-0 grow basis-60 flex-col gap-2 text-xs wrap-anywhere text-muted">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-md font-medium text-ink">{label}</span>
          <span>{meta}</span>
        </div>
        <Progress ariaLabel={label} value={value} max={max} />
        <span>{detail}</span>
      </div>
      <Button onClick={onAction}>{action}</Button>
    </div>
  );
}
