import { thumbnailUrl, needsDescription, descriptionCounts } from "@magpiecut/core";
import type {
  Album,
  AlbumId,
  AssetDescription,
  AssetId,
  DescriptionQuality,
  DesktopApi,
  DesktopError,
  FootageItem,
  PhotosAccess,
} from "@magpiecut/core";
import {
  Banner,
  Button,
  Dialog,
  FilterChips,
  LazyGrid,
  LoaderIcon,
  MediaThumbnail,
  ScrollArea,
  SearchIcon,
  SegmentedControl,
  SidebarRow,
  TextField,
  ThumbnailImage,
  computeCheckedState,
} from "@magpiecut/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Messages } from "../i18n/index.ts";
import { formatDurationMs } from "../rules/edit-rules.ts";

export interface PickPhotosDialogProps {
  readonly api: DesktopApi;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly photosAccess: PhotosAccess;
  readonly onPhotosAccessChange: (access: PhotosAccess) => void;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly onDescriptionsLoaded: (items: ReadonlyArray<AssetDescription>) => void;
  readonly initialSelectedIds: ReadonlyArray<AssetId>;
  readonly quality: DescriptionQuality;
  readonly onQualityChange: (quality: DescriptionQuality) => void;
  readonly onConfirm: (selectedIds: ReadonlyArray<AssetId>) => void;
  readonly onError: (code: DesktopError) => void;
  readonly t: Messages;
}

type PickerFilter = "all" | "video" | "livePhoto" | "photo" | "undescribed";

export function PickPhotosDialog({
  api,
  open,
  onOpenChange,
  photosAccess,
  onPhotosAccessChange,
  descriptions,
  onDescriptionsLoaded,
  initialSelectedIds,
  quality,
  onQualityChange,
  onConfirm,
  onError,
  t,
}: PickPhotosDialogProps) {
  const [albums, setAlbums] = useState<ReadonlyArray<Album>>([]);
  const [albumsLoaded, setAlbumsLoaded] = useState(false);
  const [assetsByAlbum, setAssetsByAlbum] = useState<Map<AlbumId, ReadonlyArray<FootageItem>>>(
    () => new Map(),
  );
  const [loadingAlbumIds, setLoadingAlbumIds] = useState<Set<AlbumId>>(() => new Set());
  const [openedAlbumIds, setOpenedAlbumIds] = useState<ReadonlyArray<AlbumId>>([]);

  const [selectedSet, setSelectedSet] = useState<Set<AssetId>>(() => new Set(initialSelectedIds));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");
  const loadsRef = useRef<Map<AlbumId, Promise<ReadonlyArray<FootageItem>>>>(new Map());
  const loadingAlbums =
    open && (photosAccess === "granted" || photosAccess === "limited") && !albumsLoaded;

  // Everything here stays the same between renders: the effect below must run once per opening,
  // or each loaded album would throw the user back to the first one.
  const loadAlbumAssets = useCallback(
    (albumId: AlbumId): Promise<ReadonlyArray<FootageItem>> => {
      const known = loadsRef.current.get(albumId);
      if (known) {
        return known;
      }
      const load = async () => {
        setLoadingAlbumIds((prev) => new Set(prev).add(albumId));
        try {
          const reply = await api.listAssets(albumId);
          if (reply._tag !== "Ok") {
            loadsRef.current.delete(albumId);
            onError(reply.error);
            return [];
          }
          setAssetsByAlbum((prev) => new Map(prev).set(albumId, reply.value));
          const ids = reply.value.map((item) => item.id);
          if (ids.length > 0) {
            const descReply = await api.getDescriptions(ids);
            if (descReply._tag === "Ok") {
              onDescriptionsLoaded(descReply.value);
            }
          }
          return reply.value;
        } finally {
          setLoadingAlbumIds((prev) => {
            const next = new Set(prev);
            next.delete(albumId);
            return next;
          });
        }
      };
      const loading = load();
      loadsRef.current.set(albumId, loading);
      return loading;
    },
    [api, onDescriptionsLoaded, onError],
  );

  // Only list albums when the picker opens (never on app startup)
  useEffect(() => {
    if (!open || (photosAccess !== "granted" && photosAccess !== "limited")) {
      return;
    }
    let cancelled = false;
    void api.listAlbums().then((reply) => {
      if (cancelled) {
        return;
      }
      setAlbumsLoaded(true);
      if (reply._tag !== "Ok") {
        onError(reply.error);
        return;
      }
      setAlbums(reply.value);
      const first = reply.value[0];
      if (first) {
        setOpenedAlbumIds([first.id]);
        void loadAlbumAssets(first.id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, photosAccess, api, loadAlbumAssets, onError]);

  const handleRequestAccess = async () => {
    const reply = await api.requestPhotosAccess();
    if (reply._tag !== "Ok") {
      onError(reply.error);
      return;
    }
    onPhotosAccessChange(reply.value);
  };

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
        const items = assetsByAlbum.get(album.id);
        return items ? items.some((item) => selectedSet.has(item.id)) : false;
      }),
    [filteredAlbums, assetsByAlbum, selectedSet],
  );

  const otherAlbums = useMemo(
    () => filteredAlbums.filter((album) => !inFilmAlbums.some((a) => a.id === album.id)),
    [filteredAlbums, inFilmAlbums],
  );

  const visibleAlbums = useMemo(
    () => albums.filter((album) => openedAlbumIds.includes(album.id)),
    [albums, openedAlbumIds],
  );

  const loadedVisibleItems = useMemo(() => {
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
    for (const item of loadedVisibleItems) {
      if (item.kind === "video") {
        videos += 1;
      }
      if (item.kind === "livePhoto") {
        livePhotos += 1;
      }
      if (item.kind === "photo") {
        photos += 1;
      }
      if (needsDescription(descriptions.get(item.id), quality)) {
        undescribed += 1;
      }
    }
    return { all: loadedVisibleItems.length, videos, livePhotos, photos, undescribed };
  }, [loadedVisibleItems, descriptions, quality]);

  // True counts across all selected IDs (including ones from albums not currently loaded)
  const selectedIdsArray = useMemo(() => [...selectedSet], [selectedSet]);
  const {
    send: toDescribe,
    renew,
    reuse: alreadyDescribed,
  } = useMemo(
    () => descriptionCounts(selectedIdsArray, descriptions, quality),
    [selectedIdsArray, descriptions, quality],
  );

  const loadedCloudOnlySelected = useMemo(() => {
    const seen = new Set<AssetId>();
    let count = 0;
    for (const list of assetsByAlbum.values()) {
      for (const item of list) {
        if (selectedSet.has(item.id) && !seen.has(item.id)) {
          seen.add(item.id);
          if (item.availability === "cloudOnly") {
            count += 1;
          }
        }
      }
    }
    return count;
  }, [assetsByAlbum, selectedSet]);

  const openAlbum = (albumId: AlbumId) => {
    setOpenedAlbumIds([albumId]);
    void loadAlbumAssets(albumId);
  };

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

  const toggleAlbum = async (albumId: AlbumId, selectAll: boolean) => {
    setOpenedAlbumIds((prev) => (prev.includes(albumId) ? prev : [...prev.slice(-2), albumId]));
    const items = await loadAlbumAssets(albumId);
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
      return needsDescription(descriptions.get(item.id), quality);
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
              {t.pickPhotos.footerSelected(selectedIdsArray.length, toDescribe, renew)}
            </span>
            <span className="text-xs text-muted">
              {t.pickPhotos.footerDetails(alreadyDescribed, loadedCloudOnlySelected)}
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
              disabled={selectedIdsArray.length === 0}
              onClick={() => onConfirm(selectedIdsArray)}
            >
              {t.pickPhotos.useSelected(selectedIdsArray.length)}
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
            <Button variant="primary" size="sm" onClick={() => void handleRequestAccess()}>
              {t.pickPhotos.allowPhotos}
            </Button>
          }
        />
      ) : loadingAlbums ? (
        <div className="flex h-96 items-center justify-center gap-2 text-sm text-secondary">
          <LoaderIcon size={16} className="animate-spin motion-reduce:animate-none" />
          <span>{t.common.loading}</span>
        </div>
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
                  <LazyGrid
                    items={inFilmAlbums}
                    ariaLabel={t.pickPhotos.inThisFilm}
                    className="grid-cols-1 gap-1"
                  >
                    {(album) => {
                      const loaded = assetsByAlbum.get(album.id);
                      const selectedInAlbum = loaded
                        ? loaded.filter((item) => selectedSet.has(item.id)).length
                        : 0;
                      const checked = loaded
                        ? computeCheckedState(selectedInAlbum, loaded.length)
                        : false;
                      return (
                        <SidebarRow
                          title={album.title}
                          meta={
                            loaded
                              ? t.pickPhotos.albumCount(selectedInAlbum, loaded.length)
                              : String(album.assetCount)
                          }
                          checked={checked}
                          onCheckedChange={(next) => void toggleAlbum(album.id, next)}
                          selected={openedAlbumIds.includes(album.id)}
                          onClick={() => openAlbum(album.id)}
                          thumbnail={
                            album.coverAssetId ? (
                              <ThumbnailImage src={thumbnailUrl(album.coverAssetId)} />
                            ) : undefined
                          }
                        />
                      );
                    }}
                  </LazyGrid>
                </div>
              ) : null}

              {otherAlbums.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <div className="px-2 text-xs font-medium text-muted">
                    {t.pickPhotos.otherAlbums}
                  </div>
                  <LazyGrid
                    items={otherAlbums}
                    ariaLabel={t.pickPhotos.otherAlbums}
                    className="grid-cols-1 gap-1"
                  >
                    {(album) => (
                      <SidebarRow
                        title={album.title}
                        meta={String(album.assetCount)}
                        checked={false}
                        onCheckedChange={(next) => void toggleAlbum(album.id, next)}
                        selected={openedAlbumIds.includes(album.id)}
                        onClick={() => openAlbum(album.id)}
                        thumbnail={
                          album.coverAssetId ? (
                            <ThumbnailImage src={thumbnailUrl(album.coverAssetId)} />
                          ) : undefined
                        }
                      />
                    )}
                  </LazyGrid>
                </div>
              ) : null}
            </div>
          </ScrollArea>

          {/* Right asset grid for opened albums */}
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
              {visibleAlbums.length === 0 ? (
                <p className="m-0 py-8 text-center text-sm text-muted">
                  {t.pickPhotos.openAlbumHint}
                </p>
              ) : (
                <div className="flex flex-col gap-5 pb-4">
                  {visibleAlbums.map((album) => {
                    const isLoading = loadingAlbumIds.has(album.id);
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
                              {isLoading
                                ? t.pickPhotos.loadingAlbum
                                : t.pickPhotos.albumSelectedSummary(
                                    selectedInAlbum,
                                    allItems.length,
                                  )}
                            </span>
                          </div>
                          {!isLoading ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleAlbum(album.id, !allSelected)}
                            >
                              {allSelected ? t.pickPhotos.deselectAlbum : t.pickPhotos.selectAlbum}
                            </Button>
                          ) : null}
                        </div>

                        {isLoading ? (
                          <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4 lg:grid-cols-5">
                            {Array.from({ length: 5 }, (_, idx) => (
                              <MediaThumbnail key={idx} loading />
                            ))}
                          </div>
                        ) : items.length === 0 ? (
                          <p className="m-0 text-xs text-muted">{t.pickPhotos.emptyTitle}</p>
                        ) : (
                          <LazyGrid
                            items={items}
                            ariaLabel={album.title}
                            className="grid-cols-3 gap-2.5 md:grid-cols-4 lg:grid-cols-5"
                          >
                            {(item) => {
                              const isSelected = selectedSet.has(item.id);
                              const isDescribed = !needsDescription(
                                descriptions.get(item.id),
                                quality,
                              );
                              const durationLabel =
                                item.kind === "livePhoto"
                                  ? t.common.livePhoto
                                  : item.kind === "photo"
                                    ? t.common.photo
                                    : formatDurationMs(item.durationMs);

                              return (
                                <button
                                  type="button"
                                  aria-pressed={isSelected}
                                  aria-label={item.filename}
                                  onClick={() => toggleAsset(item.id)}
                                  className="block w-full rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                                >
                                  <MediaThumbnail
                                    media={<ThumbnailImage src={thumbnailUrl(item.id)} />}
                                    selectable
                                    selected={isSelected}
                                    dimmed={!isSelected}
                                    cloud={item.availability === "cloudOnly"}
                                    cloudLabel={t.common.cloudOnly}
                                    duration={durationLabel}
                                    {...(isDescribed
                                      ? {
                                          badge: t.pickPhotos.describedBadge,
                                          badgeTone: "positive",
                                        }
                                      : null)}
                                  />
                                </button>
                              );
                            }}
                          </LazyGrid>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      )}
    </Dialog>
  );
}
