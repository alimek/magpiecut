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
  readonly size?: "sm" | "md" | "lg" | "wide" | "xl";
  /** False when what closes the dialog moves focus itself. Otherwise it goes back where it was. */
  readonly returnsFocus?: boolean;
  readonly layout?: "padded" | "edgeToEdge" | "scrollBody";
  readonly className?: string;
}

const DIALOG_SIZES = {
  sm: "max-w-dialog-sm",
  md: "max-w-dialog-md",
  lg: "max-w-dialog-lg",
  wide: "max-w-4xl",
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
  layout = "padded",
  className,
}: DialogProps) {
  const scrollBody = layout === "scrollBody";
  const edgeToEdge = layout === "edgeToEdge";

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
          "fixed inset-6 z-50 m-auto flex max-h-dialog-max flex-col rounded-xl border border-border text-ink shadow-lg",
          scrollBody
            ? "h-fit gap-4 overflow-hidden bg-elevated p-6"
            : edgeToEdge
              ? "h-dialog-max gap-0 overflow-hidden bg-panel p-0"
              : "h-fit gap-4 overflow-auto bg-panel p-6",
          DIALOG_SIZES[size],
          className,
        )}
      >
        <div
          className={cx(
            "flex shrink-0 justify-between gap-3",
            edgeToEdge ? "items-center border-b border-border-subtle px-6 py-4" : "items-start",
          )}
        >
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
        {children ? (
          <div
            className={cx(
              "flex min-h-0 flex-1 flex-col",
              scrollBody
                ? "-mx-1 overflow-y-auto p-1"
                : edgeToEdge
                  ? "gap-0 overflow-hidden"
                  : "gap-3",
            )}
          >
            {children}
          </div>
        ) : null}
        {footer ? (
          <div
            className={cx(
              "flex shrink-0 flex-wrap items-center gap-2",
              edgeToEdge
                ? "justify-between border-t border-border-subtle px-6 py-3.5"
                : "justify-end pt-2",
            )}
          >
            {footer}
          </div>
        ) : null}
      </DialogContent>
    </SdkDialog>
  );
}
