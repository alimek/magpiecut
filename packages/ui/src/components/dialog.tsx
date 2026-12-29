import {
  Dialog as SdkDialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import type { ReactElement, ReactNode } from "react";
import { CloseIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export interface DialogProps {
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly trigger?: ReactElement;
  readonly title: string;
  readonly description?: string;
  readonly headerAction?: ReactNode;
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
  readonly closeLabel?: string;
  readonly size?: "sm" | "md" | "lg" | "xl";
  /** False when what closes the dialog moves focus itself. Otherwise it goes back where it was. */
  readonly returnsFocus?: boolean;
  readonly className?: string;
}

const DIALOG_SIZES = {
  sm: "max-w-dialog-sm",
  md: "max-w-dialog-md",
  lg: "max-w-dialog-lg",
  xl: "max-w-dialog-xl",
} as const;

export function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  title,
  description,
  headerAction,
  children,
  footer,
  closeLabel = "Close dialog",
  size = "md",
  returnsFocus = true,
  className,
}: DialogProps) {
  return (
    <SdkDialog
      {...(open !== undefined ? { open } : null)}
      {...(defaultOpen !== undefined ? { defaultOpen } : null)}
      {...(onOpenChange !== undefined ? { onOpenChange: (next) => onOpenChange(next) } : null)}
    >
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogBackdrop className="fixed inset-0 z-50 bg-scrim backdrop-blur-xs" />
      <DialogContent
        finalFocus={returnsFocus ? "trigger" : "none"}
        className={cx(
          "fixed inset-6 z-50 m-auto flex h-fit max-h-dialog-max flex-col gap-4 overflow-auto rounded-xl border border-border bg-panel p-6 text-ink shadow-lg",
          DIALOG_SIZES[size],
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle className="m-0 text-lg font-semibold text-ink">{title}</DialogTitle>
            {description ? (
              <DialogDescription className="mt-1 mb-0 text-md text-secondary">
                {description}
              </DialogDescription>
            ) : null}
          </div>
          {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
          <DialogClose
            aria-label={closeLabel}
            className="inline-flex size-control-sm shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-secondary transition-colors duration-100 hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
          >
            <CloseIcon size={15} />
          </DialogClose>
        </div>
        {children ? <div className="flex min-h-0 flex-1 flex-col gap-3">{children}</div> : null}
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">{footer}</div>
        ) : null}
      </DialogContent>
    </SdkDialog>
  );
}
