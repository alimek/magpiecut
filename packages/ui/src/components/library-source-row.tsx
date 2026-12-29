import type { ReactNode } from "react";

export function LibrarySourceRow({
  title,
  detail,
  pictures = [],
  action,
}: {
  readonly title: string;
  readonly detail: string;
  readonly pictures?: ReadonlyArray<ReactNode>;
  readonly action: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 p-4">
      {pictures.length > 0 && (
        <div className="flex shrink-0 gap-1">
          {pictures.map((picture, index) => (
            <div
              key={index}
              className="h-thumb-sm-h w-thumb-sm-w overflow-hidden rounded-xs bg-control"
            >
              {picture}
            </div>
          ))}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div title={title} className="truncate text-md font-medium text-ink">
          {title}
        </div>
        <div className="mt-0.5 text-xs text-muted">{detail}</div>
      </div>
      {action}
    </div>
  );
}
