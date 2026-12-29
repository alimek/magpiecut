import { thumbnailUrl } from "@magpiecut/core";
import type { Cut, FootageItem, VideoClip } from "@magpiecut/core";
import { LazyGrid, SidebarRow, ThumbnailImage } from "@magpiecut/ui";
import type { Messages } from "../../i18n/index.ts";

export function FootagePanel({
  cut,
  assets,
  selectedClipId,
  onSelectShot,
  t,
}: {
  readonly cut: Cut;
  readonly assets: ReadonlyArray<FootageItem>;
  readonly selectedClipId: string | null;
  readonly onSelectShot: (clip: VideoClip) => void;
  readonly t: Messages;
}) {
  return (
    <LazyGrid items={assets} ariaLabel={t.edit.tabs.footage} className="grid-cols-1 gap-1">
      {(asset) => {
        const usedClip = cut.video.find((clip) => clip.assetId === asset.id);
        return (
          <SidebarRow
            title={usedClip?.label ?? asset.filename}
            subtitle={asset.filename}
            selected={usedClip?.id === selectedClipId}
            onClick={() => {
              if (usedClip) {
                onSelectShot(usedClip);
              }
            }}
            thumbnail={<ThumbnailImage src={thumbnailUrl(asset.id)} />}
          />
        );
      }}
    </LazyGrid>
  );
}
