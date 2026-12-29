import type {
  AssetDescription,
  DescriptionQuality,
  DescribingOptions,
  DesktopApi,
  DesktopError,
  FootageItem,
  PhotosAccess,
  ToolId,
  Tools,
} from "@magpiecut/core";
import { Button } from "@magpiecut/ui";
import { useState } from "react";
import type { ReactNode, Ref } from "react";
import { CloudDescribeDialog } from "../../components/cloud-describe-dialog.tsx";
import { useLibrary } from "../../hooks/use-library.ts";
import type { Language, Messages } from "../../i18n/index.ts";
import { Sources } from "./sources.tsx";
import { Browser } from "./browser.tsx";

export interface LibraryProps {
  readonly api: DesktopApi;
  readonly t: Messages;
  readonly mainRef: Ref<HTMLElement>;
  readonly language: Language;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly photosAccess: PhotosAccess;
  readonly updateNotice: ReactNode;
  readonly onPhotosAccessChange: (access: PhotosAccess) => void;
  readonly onOpenPhotosSettings: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenToolGuide: (id: ToolId) => void;
  readonly onToolsChange: (tools: Tools) => void;
  readonly onError: (code: DesktopError) => void;
  readonly onUse: (item: FootageItem, description?: AssetDescription) => void;
}

type Offer = { token: string; count: number; local: number; options: DescribingOptions | null };
export function LibraryScreen(props: LibraryProps) {
  const { api, t, onError, tools, language } = props;
  const { state, sources, revision, total, error, refresh } = useLibrary(api, onError);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState<Offer | null>(null);
  const run = async (action: () => Promise<void>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await action();
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const apply = async (options: DescribingOptions | null, token?: string) => {
    setOffer(null);
    if (options) {
      const response = await api.resumeDescribing(options);
      if (response._tag === "Error") {
        if (response.error !== "ConsentRequired") {
          onError(response.error);
        }
        return;
      }
    }
    if (token) {
      const response = await api.acceptDownloads(token);
      if (response._tag === "Error") {
        onError(response.error);
      }
    }
    setAdding(false);
  };
  const start = (
    quality: DescriptionQuality,
    local: number,
    includeCloud: boolean,
    downloadsOnly = false,
  ) =>
    run(async () => {
      if (!tools.describe && !downloadsOnly) {
        props.onOpenSettings();
        return;
      }
      const options =
        downloadsOnly || !tools.describe ? null : { tool: tools.describe.tool, quality, language };
      if (includeCloud) {
        const result = await api.offerDownloads(quality);
        if (result._tag === "Error") {
          onError(result.error);
          return;
        }
        if (result.value.count) {
          setOffer({ ...result.value, local, options });
          return;
        }
      }
      await apply(options);
    });
  const setup = state && (!state.options || !sources.length || adding);
  return (
    <main
      ref={props.mainRef}
      tabIndex={-1}
      aria-label={t.app.nav.library}
      className="flex min-h-0 flex-1 outline-none"
    >
      {!state ? (
        <div className="m-auto text-md text-secondary" role="status">
          {error ? <Button onClick={refresh}>{t.common.retry}</Button> : t.common.loading}
        </div>
      ) : setup ? (
        <Sources
          {...props}
          sources={sources}
          state={state}
          busy={busy}
          onBack={() => setAdding(false)}
          onStart={start}
          onRefresh={refresh}
        />
      ) : (
        <Browser
          {...props}
          state={state}
          sources={sources}
          total={total}
          revision={revision}
          onManage={() => setAdding(true)}
          onResume={() => void start(state.options?.quality ?? "automatic", state.waiting, false)}
          onDownload={() => void start(state.options?.quality ?? "automatic", 0, true, true)}
        />
      )}
      {offer && (
        <CloudDescribeDialog
          t={t}
          open
          onOpenChange={(open) => {
            if (!open) {
              setOffer(null);
            }
          }}
          cloudCount={offer.count}
          localCount={offer.local}
          onDownloadAll={() => void run(() => apply(offer.options, offer.token))}
          onSkipCloud={() => void run(() => apply(offer.options))}
        />
      )}
    </main>
  );
}
