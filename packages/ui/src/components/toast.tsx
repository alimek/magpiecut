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
    <ToastRegion toaster={controller._toaster} aria-label={regionLabel} className="mc-toast-region">
      {(toastItem) => (
        <SdkToast data-tone={mapTypeToTone(toastItem.type)} className="mc-toast">
          <div className="mc-toast-body">
            <ToastTitle className="mc-toast-title" />
            <ToastDescription className="mc-toast-description" />
          </div>
          <div className="mc-toast-actions">
            {toastItem.action ? <ToastAction className="mc-toast-action" /> : null}
            <ToastClose aria-label={closeLabel} className="mc-toast-close">
              <CloseIcon size={14} />
            </ToastClose>
          </div>
        </SdkToast>
      )}
    </ToastRegion>
  );
}
