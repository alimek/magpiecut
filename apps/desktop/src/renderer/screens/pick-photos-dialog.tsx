import type { Album, AlbumId, AssetDescription, AssetId } from "@magpiecut/core";
import {
  Banner,
  Button,
  Dialog,
  FilterChips,
  MediaThumbnail,
  ScrollArea,
  SearchIcon,
  SegmentedControl,
  SidebarRow,
  TextField,
  computeCheckedState,
} from "@magpiecut/ui";
import { useMemo, useState } from "react";
import type { DescriptionQuality, FootageItem, PhotosAccess } from "../api/contract.ts";
import type { Messages } from "../i18n/index.ts";
import { formatDurationMs } from "../rules/edit-rules.ts";

export interface PickPhotosDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly photosAccess: PhotosAccess;
  readonly onRequestPhotosAccess: () => void;
  readonly albums: ReadonlyArray<Album>;
  readonly assetsByAlbum: ReadonlyMap<AlbumId, ReadonlyArray<FootageItem>>;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly initialSelectedIds: ReadonlyArray<AssetId>;
  readonly quality: DescriptionQuality;
  readonly onQualityChange: (quality: DescriptionQuality) => void;
  readonly onConfirm: (selectedIds: ReadonlyArray<AssetId>) => void;
  readonly resolveThumbnailUrl: (assetId: AssetId) => string;
  readonly t: Messages;
}

type PickerFilter = "all" | "video" | "livePhoto" | "photo" | "undescribed";

export function PickPhotosDialog({
  open,
  onOpenChange,
  photosAccess,
  onRequestPhotosAccess,
  albums,
  assetsByAlbum,
  descriptions,
  initialSelectedIds,
  quality,
  onQualityChange,
  onConfirm,
  resolveThumbnailUrl,
  t,
}: PickPhotosDialogProps) {
  const [selectedSet, setSelectedSet] = useState<Set<AssetId>>(() => new Set(initialSelectedIds));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");
  const [focusedAlbumId, setFocusedAlbumId] = useState<AlbumId | null>(null);

  const filteredAlbums = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return albums;
    }
    return albums.filter((album) => album.title.toLowerCase().includes(q));
  }, [albums, search]);

  const inFilmAlbums = useMemo(
    () =>
      filteredAlbums.filter((album) => {
        const items = assetsByAlbum.get(album.id) ?? [];
        return items.some((item) => selectedSet.has(item.id));
      }),
    [filteredAlbums, assetsByAlbum, selectedSet],
  );

  const otherAlbums = useMemo(
    () => filteredAlbums.filter((album) => !inFilmAlbums.some((a) => a.id === album.id)),
    [filteredAlbums, inFilmAlbums],
  );

  const visibleAlbums = useMemo(() => {
    if (focusedAlbumId) {
      return albums.filter((a) => a.id === focusedAlbumId);
    }
    return inFilmAlbums.length > 0 ? inFilmAlbums : filteredAlbums.slice(0, 2);
  }, [focusedAlbumId, albums, inFilmAlbums, filteredAlbums]);

  const visibleItemsFlat = useMemo(() => {
    const out: Array<FootageItem> = [];
    for (const album of visibleAlbums) {
      for (const item of assetsByAlbum.get(album.id) ?? []) {
        out.push(item);
      }
    }
    return out;
  }, [visibleAlbums, assetsByAlbum]);

  const counts = useMemo(() => {
    let videos = 0;
    let livePhotos = 0;
    let photos = 0;
    let undescribed = 0;
    for (const item of visibleItemsFlat) {
      if (item.kind === "video") {
        videos += 1;
      }
      if (item.kind === "livePhoto") {
        livePhotos += 1;
      }
      if (item.kind === "photo") {
        photos += 1;
      }
      if (!descriptions.has(item.id)) {
        undescribed += 1;
      }
    }
    return { all: visibleItemsFlat.length, videos, livePhotos, photos, undescribed };
  }, [visibleItemsFlat, descriptions]);

  const selectedItems = useMemo(() => {
    const out: Array<FootageItem> = [];
    const seen = new Set<AssetId>();
    for (const list of assetsByAlbum.values()) {
      for (const item of list) {
        if (selectedSet.has(item.id) && !seen.has(item.id)) {
          seen.add(item.id);
          out.push(item);
        }
      }
    }
    return out;
  }, [assetsByAlbum, selectedSet]);

  const alreadyDescribed = selectedItems.filter((item) => descriptions.has(item.id)).length;
  const toDescribe = selectedItems.length - alreadyDescribed;
  const cloudOnlyCount = selectedItems.filter((item) => item.availability === "cloudOnly").length;

  const toggleAsset = (id: AssetId) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAlbum = (albumId: AlbumId, selectAll: boolean) => {
    const items = assetsByAlbum.get(albumId) ?? [];
    setSelectedSet((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (selectAll) {
          next.add(item.id);
        } else {
          next.delete(item.id);
        }
      }
      return next;
    });
  };

  const matchesFilter = (item: FootageItem) => {
    if (filter === "video") {
      return item.kind === "video";
    }
    if (filter === "livePhoto") {
      return item.kind === "livePhoto";
    }
    if (filter === "photo") {
      return item.kind === "photo";
    }
    if (filter === "undescribed") {
      return !descriptions.has(item.id);
    }
    return true;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.pickPhotos.title}
      closeLabel={t.common.close}
      size="xl"
      headerAction={
        <TextField
          type="search"
          value={search}
          onValueChange={setSearch}
          placeholder={t.pickPhotos.searchPlaceholder}
          ariaLabel={t.pickPhotos.searchAriaLabel}
          leadingIcon={<SearchIcon size={14} />}
          clearable
          className="w-60"
        />
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-ink">
              {t.pickPhotos.footerSelected(selectedItems.length, toDescribe)}
            </span>
            <span className="text-xs text-muted">
              {t.pickPhotos.footerDetails(alreadyDescribed, cloudOnlyCount)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end gap-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs text-secondary">{t.pickPhotos.qualityLabel}</span>
                <SegmentedControl
                  ariaLabel={t.pickPhotos.qualityLabel}
                  value={quality}
                  onValueChange={(value) => {
                    if (value === "automatic" || value === "high") {
                      onQualityChange(value);
                    }
                  }}
                  options={[
                    { value: "automatic", label: t.pickPhotos.qualityAuto },
                    { value: "high", label: t.pickPhotos.qualityHigh },
                  ]}
                />
              </div>
              <span className="text-xs text-muted">{t.pickPhotos.qualityHint}</span>
            </div>

            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={selectedItems.length === 0}
              onClick={() => onConfirm([...selectedSet])}
            >
              {t.pickPhotos.useSelected(selectedItems.length)}
            </Button>
          </div>
        </div>
      }
    >
      {photosAccess === "denied" || photosAccess === "notDetermined" ? (
        <Banner
          tone="warning"
          title={t.pickPhotos.accessNeededTitle}
          description={t.pickPhotos.accessNeededDescription}
          action={
            <Button variant="primary" size="sm" onClick={onRequestPhotosAccess}>
              {t.pickPhotos.allowPhotos}
            </Button>
          }
        />
      ) : (
        <div className="flex h-128 min-h-0 gap-4 overflow-hidden">
          {/* Left album sidebar */}
          <ScrollArea
            ariaLabel={t.pickPhotos.inThisFilm}
            className="w-60 shrink-0 border-r border-border-subtle pr-3"
          >
            <div className="flex flex-col gap-4">
              {inFilmAlbums.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <div className="px-2 text-xs font-medium text-muted">
                    {t.pickPhotos.inThisFilm}
                  </div>
                  {inFilmAlbums.map((album) => {
                    const items = assetsByAlbum.get(album.id) ?? [];
                    const selectedInAlbum = items.filter((item) => selectedSet.has(item.id)).length;
                    const checked = computeCheckedState(selectedInAlbum, items.length);
                    return (
                      <SidebarRow
                        key={album.id}
                        title={album.title}
                        meta={t.pickPhotos.albumCount(selectedInAlbum, items.length)}
                        checked={checked}
                        onCheckedChange={(next) => toggleAlbum(album.id, next)}
                        selected={focusedAlbumId === album.id}
                        onClick={() =>
                          setFocusedAlbumId((prev) => (prev === album.id ? null : album.id))
                        }
                        thumbnail={
                          album.coverAssetId ? (
                            <img
                              src={resolveThumbnailUrl(album.coverAssetId)}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : undefined
                        }
                      />
                    );
                  })}
                </div>
              ) : null}

              {otherAlbums.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <div className="px-2 text-xs font-medium text-muted">
                    {t.pickPhotos.otherAlbums}
                  </div>
                  {otherAlbums.map((album) => {
                    return (
                      <SidebarRow
                        key={album.id}
                        title={album.title}
                        meta={String(album.assetCount)}
                        checked={false}
                        onCheckedChange={(next) => toggleAlbum(album.id, next)}
                        selected={focusedAlbumId === album.id}
                        onClick={() =>
                          setFocusedAlbumId((prev) => (prev === album.id ? null : album.id))
                        }
                        thumbnail={
                          album.coverAssetId ? (
                            <img
                              src={resolveThumbnailUrl(album.coverAssetId)}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : undefined
                        }
                      />
                    );
                  })}
                </div>
              ) : null}
            </div>
          </ScrollArea>

          {/* Right asset grid grouped by album */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <FilterChips
              ariaLabel={t.pickPhotos.title}
              value={[filter]}
              onValueChange={(next) => {
                const value = next[0];
                if (
                  value === "all" ||
                  value === "video" ||
                  value === "livePhoto" ||
                  value === "photo" ||
                  value === "undescribed"
                ) {
                  setFilter(value);
                } else {
                  setFilter("all");
                }
              }}
              options={[
                { value: "all", label: t.pickPhotos.filters.all, count: counts.all },
                { value: "video", label: t.pickPhotos.filters.videos, count: counts.videos },
                {
                  value: "livePhoto",
                  label: t.pickPhotos.filters.livePhotos,
                  count: counts.livePhotos,
                },
                { value: "photo", label: t.pickPhotos.filters.photos, count: counts.photos },
                {
                  value: "undescribed",
                  label: t.pickPhotos.filters.undescribed,
                  count: counts.undescribed,
                },
              ]}
            />

            <ScrollArea ariaLabel={t.pickPhotos.title} className="min-h-0 flex-1 pr-2">
              <div className="flex flex-col gap-5 pb-4">
                {visibleAlbums.map((album) => {
                  const allItems = assetsByAlbum.get(album.id) ?? [];
                  const items = allItems.filter(matchesFilter);
                  const selectedInAlbum = allItems.filter((item) =>
                    selectedSet.has(item.id),
                  ).length;
                  const allSelected = selectedInAlbum === allItems.length && allItems.length > 0;

                  return (
                    <section key={album.id} className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <h3 className="m-0 text-md font-semibold text-ink">{album.title}</h3>
                          <span className="text-xs text-muted">
                            {t.pickPhotos.albumSelectedSummary(selectedInAlbum, allItems.length)}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleAlbum(album.id, !allSelected)}
                        >
                          {allSelected ? t.pickPhotos.deselectAlbum : t.pickPhotos.selectAlbum}
                        </Button>
                      </div>

                      {items.length === 0 ? (
                        <p className="m-0 text-xs text-muted">{t.pickPhotos.emptyTitle}</p>
                      ) : (
                        <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4 lg:grid-cols-5">
                          {items.map((item) => {
                            const isSelected = selectedSet.has(item.id);
                            const isDescribed = descriptions.has(item.id);
                            const durationLabel =
                              item.kind === "livePhoto"
                                ? t.common.livePhoto
                                : item.kind === "photo"
                                  ? t.common.photo
                                  : formatDurationMs(item.durationMs);

                            return (
                              <button
                                key={item.id}
                                type="button"
                                aria-pressed={isSelected}
                                aria-label={item.filename}
                                onClick={() => toggleAsset(item.id)}
                                className="rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                              >
                                <MediaThumbnail
                                  media={
                                    <img
                                      src={resolveThumbnailUrl(item.id)}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  }
                                  selectable
                                  selected={isSelected}
                                  dimmed={!isSelected}
                                  cloud={item.availability === "cloudOnly"}
                                  cloudLabel={t.common.cloudOnly}
                                  duration={durationLabel}
                                  {...(isDescribed
                                    ? { badge: t.pickPhotos.describedBadge, badgeTone: "positive" }
                                    : null)}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </div>
      )}
    </Dialog>
  );
}
