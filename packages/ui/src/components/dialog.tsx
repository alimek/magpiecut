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
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly closeLabel?: string;
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}

export function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
  closeLabel = "Close dialog",
  size = "md",
  className,
}: DialogProps) {
  return (
    <SdkDialog
      {...(open !== undefined ? { open } : {})}
      {...(defaultOpen !== undefined ? { defaultOpen } : {})}
      {...(onOpenChange !== undefined ? { onOpenChange: (next) => onOpenChange(next) } : {})}
    >
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogBackdrop className="mc-dialog-backdrop" />
      <DialogContent data-size={size} className={cx("mc-dialog-content", className)}>
        <div className="mc-dialog-header">
          <div>
            <DialogTitle className="mc-dialog-title">{title}</DialogTitle>
            {description ? (
              <DialogDescription className="mc-dialog-description">{description}</DialogDescription>
            ) : null}
          </div>
          <DialogClose
            aria-label={closeLabel}
            className="mc-button mc-icon-button"
            data-variant="ghost"
            data-size="sm"
          >
            <CloseIcon size={15} />
          </DialogClose>
        </div>
        <div className="mc-dialog-body">{children}</div>
        {footer ? <div className="mc-dialog-footer">{footer}</div> : null}
      </DialogContent>
    </SdkDialog>
  );
}
