import { ChevronDownIcon } from "../icons.tsx";

export interface PickerButtonProps {
  readonly label: string;
  readonly value: string;
  readonly onClick: () => void;
}

/** Shows what is chosen, like a closed list. It opens a dialog to choose something else. */
export function PickerButton({ label, value, onClick }: PickerButtonProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`${label}: ${value}`}
      onClick={onClick}
      className="flex h-control-md w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-input px-3 text-left font-sans text-sm font-medium text-ink transition-colors duration-100 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
    >
      <span className="truncate">{value}</span>
      <ChevronDownIcon size={14} className="shrink-0 text-muted" />
    </button>
  );
}
