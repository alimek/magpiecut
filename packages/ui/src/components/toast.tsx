import {
  Toast as SdkToast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from "@ui-sdk/react/toast";
import type { Toaster } from "@ui-sdk/react/toast";
import type { ReactNode } from "react";
import { CloseIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { renderToneIcon } from "./banner.tsx";

export type ToastTone = "neutral" | "positive" | "warning" | "error";

export interface ToastOptions {
  readonly description?: string;
  readonly tone?: ToastTone;
  readonly duration?: number;
  readonly action?: {
    readonly label: string;
    readonly onAction: () => void;
  };
}

/**
 * Opaque controller handle so callers never depend on @ui-sdk/react types.
 */
export interface ToastController {
  readonly show: (title: string, options?: ToastOptions) => string;
  readonly dismiss: (id?: string) => void;
  /** @internal */
  readonly _toaster: Toaster<ReactNode>;
}

function mapToneToType(
  tone: ToastTone | undefined,
): "info" | "success" | "warning" | "error" | undefined {
  if (tone === "positive") {
    return "success";
  }
  if (tone === "warning") {
    return "warning";
  }
  if (tone === "error") {
    return "error";
  }
  if (tone === "neutral") {
    return "info";
  }
  return undefined;
}

function mapTypeToTone(type: string | undefined): ToastTone {
  if (type === "success") {
    return "positive";
  }
  if (type === "warning") {
    return "warning";
  }
  if (type === "error") {
    return "error";
  }
  return "neutral";
}

const ICON_TONES: Record<ToastTone, string> = {
  neutral: "text-secondary",
  positive: "text-positive",
  warning: "text-warning",
  error: "text-danger",
};

export function createToastController(): ToastController {
  const toaster = createToaster();

  return {
    show(title, options) {
      const sdkType = mapToneToType(options?.tone);
      return toaster(title, {
        ...(options?.description !== undefined ? { description: options.description } : null),
        ...(sdkType !== undefined ? { type: sdkType } : null),
        ...(options?.duration !== undefined ? { duration: options.duration } : null),
        ...(options?.action !== undefined ? { action: options.action } : null),
      });
    },
    dismiss(id) {
      toaster.dismiss(id);
    },
    _toaster: toaster,
  };
}

export interface ToastViewportProps {
  readonly controller: ToastController;
  readonly closeLabel?: string;
  readonly regionLabel?: string;
}

export function ToastViewport({
  controller,
  closeLabel = "Dismiss notification",
  regionLabel = "Notifications",
}: ToastViewportProps) {
  return (
    <ToastRegion
      toaster={controller._toaster}
      aria-label={regionLabel}
      className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-toast max-w-full flex-col gap-2"
    >
      {(toastItem) => {
        const tone = mapTypeToTone(toastItem.type);
        return (
          <SdkToast
            data-tone={tone}
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-lg border border-border bg-elevated px-4 py-3 text-ink shadow-md data-positive:border-positive data-warning:border-warning data-error:border-danger"
          >
            <span className={cx("mt-0.5 shrink-0", ICON_TONES[tone])} aria-hidden="true">
              {renderToneIcon(tone === "error" ? "danger" : tone)}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <ToastTitle className="text-md font-medium text-ink" />
              <ToastDescription className="text-sm text-secondary" />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {toastItem.action ? (
                <ToastAction className="h-badge-md cursor-pointer rounded-sm border border-border bg-control px-2 text-xs font-medium text-ink hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-focus" />
              ) : null}
              <ToastClose
                aria-label={closeLabel}
                className="inline-flex size-badge-md cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-muted hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
              >
                <CloseIcon size={14} />
              </ToastClose>
            </div>
          </SdkToast>
        );
      }}
    </ToastRegion>
  );
}
