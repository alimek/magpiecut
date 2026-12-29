import { Button } from "@ui-sdk/react/button";
import type { ReactNode } from "react";

export interface ChatShotProps {
  readonly picture: ReactNode;
  readonly label: string;
  readonly range: string;
  readonly onClick: () => void;
}

export function ChatShot({ picture, label, range, onClick }: ChatShotProps) {
  return (
    <Button
      type="button"
      onClick={onClick}
      className="flex w-fit max-w-full cursor-pointer flex-col gap-1 rounded-xs text-left font-mono text-xs wrap-anywhere text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className="sr-only">{label} </span>
      <span
        aria-hidden="true"
        className="relative aspect-video h-15 max-w-full overflow-hidden rounded-xs bg-card"
      >
        {picture}
      </span>
      {range}
    </Button>
  );
}

export function ChatShots({ children }: { readonly children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}
