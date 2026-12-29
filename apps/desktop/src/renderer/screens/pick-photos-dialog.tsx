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
import { canConfirmPickerSelection } from "../rules/footage-rules.ts";

interface CommonProps {
  readonly api: DesktopApi;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly photosAccess: PhotosAccess;
  readonly onPhotosAccessChange: (access: PhotosAccess) => void;
  readonly onOpenPhotosSettings: () => void;
  readonly onAddFromDisk: () => void;
  readonly initialAlbumIds?: ReadonlyArray<AlbumId>;
  readonly quality: DescriptionQuality;
  readonly onError: (code: DesktopError) => void;
  readonly t: Messages;
}

interface FilmSelection {
  readonly onAddAlbums?: never;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly onDescriptionsLoaded: (items: ReadonlyArray<AssetDescription>) => void;
  readonly initialSelectedIds: ReadonlyArray<AssetId>;
  readonly onQualityChange: (quality: DescriptionQuality) => void;
  readonly onConfirm: (
    selectedIds: ReadonlyArray<AssetId>,
    chosenAlbumIds: ReadonlyArray<AlbumId>,
    albumTitlesByAsset: ReadonlyMap<AssetId, string>,
  ) => void;
}

type AlbumSelection = { readonly [K in keyof Omit<FilmSelection, "onAddAlbums">]?: never } & {
  readonly onAddAlbums: (albums: ReadonlyArray<Album>) => void;
};
export type PickPhotosDialogProps = CommonProps & (FilmSelection | AlbumSelection);
const noDescriptions: ReadonlyMap<AssetId, AssetDescription> = new Map();

type PickerFilter = "all" | "video" | "livePhoto" | "photo" | "undescribed";

export function PickPhotosDialog({
  api,
  onAddAlbums,
  open,
  onOpenChange,
  photosAccess,
  onPhotosAccessChange,
  onOpenPhotosSettings,
  onAddFromDisk,
  descriptions = noDescriptions,
  onDescriptionsLoaded,
  initialSelectedIds = [],
  initialAlbumIds = [],
  quality,
  onQualityChange,
  onConfirm,
  onError,
  t,
}: PickPhotosDialogProps) {
  const wholeAlbums = !!onAddAlbums;
  const title = wholeAlbums ? t.library.pick : t.pickPhotos.title;
  const group = wholeAlbums ? t.library.albums : t.pickPhotos.inThisFilm;
  const [albums, setAlbums] = useState<ReadonlyArray<Album>>([]);
  const [albumsLoaded, setAlbumsLoaded] = useState(false);
  const [assetsByAlbum, setAssetsByAlbum] = useState<Map<AlbumId, ReadonlyArray<FootageItem>>>(
    () => new Map(),
  );
  const [loadingAlbumIds, setLoadingAlbumIds] = useState<Set<AlbumId>>(() => new Set());
  const [chosenAlbumIds, setChosenAlbumIds] = useState<ReadonlyArray<AlbumId>>(
    () => initialAlbumIds,
  );
  const [browsedAlbumId, setBrowsedAlbumId] = useState<AlbumId | null>(null);

  const [selectedSet, setSelectedSet] = useState<Set<AssetId>>(() => new Set(initialSelectedIds));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");
  const loadsRef = useRef<Map<AlbumId, Promise<ReadonlyArray<FootageItem>>>>(new Map());
  const sectionRefs = useRef<Map<AlbumId, HTMLElement>>(new Map());
  const scrollToRef = useRef<AlbumId | null>(null);
  const initialAlbumsRef = useRef(initialAlbumIds);

  const hasAccess = photosAccess === "granted" || photosAccess === "limited";
  const loadingAlbums = open && hasAccess && !albumsLoaded;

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
          if (!wholeAlbums && ids.length > 0) {
            const descReply = await api.getDescriptions(ids);
            if (descReply._tag === "Ok") {
              onDescriptionsLoaded?.(descReply.value);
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
    [api, onDescriptionsLoaded, onError, wholeAlbums],
  );

  // Only list albums when the picker opens with access (never on app startup)
  useEffect(() => {
    if (!open || !hasAccess) {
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
      if (wholeAlbums) {
        // Don't load the first smart album (potentially the entire Photos library) on open.
        setAlbums(reply.value.filter((album) => !initialAlbumsRef.current.includes(album.id)));
        setChosenAlbumIds([]);
        return;
      }
      setAlbums(reply.value);
      const validIds = new Set(reply.value.map((album) => album.id));
      const remembered = initialAlbumsRef.current.filter((id) => validIds.has(id));
      if (remembered.length > 0) {
        setChosenAlbumIds(remembered);
        for (const id of remembered) {
          void loadAlbumAssets(id);
        }
      } else {
        const first = reply.value[0];
        if (first) {
          setBrowsedAlbumId(first.id);
          void loadAlbumAssets(first.id);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, hasAccess, api, loadAlbumAssets, onError, wholeAlbums]);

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

  const inFilmAlbumIdSet = useMemo(() => {
    if (wholeAlbums) {
      return new Set(chosenAlbumIds);
    }
    const ids = new Set<AlbumId>();
    for (const album of albums) {
      const items = assetsByAlbum.get(album.id);
      if (items) {
        if (items.some((item) => selectedSet.has(item.id))) {
          ids.add(album.id);
        }
      } else if (chosenAlbumIds.includes(album.id)) {
        ids.add(album.id);
      }
    }
    return ids;
  }, [albums, assetsByAlbum, selectedSet, chosenAlbumIds, wholeAlbums]);

  const inFilmAlbums = useMemo(
    () => filteredAlbums.filter((album) => inFilmAlbumIdSet.has(album.id)),
    [filteredAlbums, inFilmAlbumIdSet],
  );

  const otherAlbums = useMemo(
    () => filteredAlbums.filter((album) => !inFilmAlbumIdSet.has(album.id)),
    [filteredAlbums, inFilmAlbumIdSet],
  );

  // Always in the order of the list, so nothing jumps when an album is chosen or cleared.
  const visibleAlbums = useMemo(
    () => albums.filter((album) => inFilmAlbumIdSet.has(album.id) || album.id === browsedAlbumId),
    [albums, inFilmAlbumIdSet, browsedAlbumId],
  );

  useEffect(() => {
    const section = scrollToRef.current && sectionRefs.current.get(scrollToRef.current);
    if (section) {
      scrollToRef.current = null;
      section.scrollIntoView({ block: "start" });
    }
  }, [visibleAlbums]);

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

  const showAlbum = (albumId: AlbumId) => {
    const section = sectionRefs.current.get(albumId);
    if (section) {
      section.scrollIntoView({ block: "start" });
    } else {
      scrollToRef.current = albumId;
    }
  };
  const openAlbum = (albumId: AlbumId) => {
    void loadAlbumAssets(albumId);
    showAlbum(albumId);
    setBrowsedAlbumId(albumId);
  };

  const toggleAsset = (albumId: AlbumId, id: AssetId) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    // Without its last item the album leaves the film, but it must stay on the screen.
    setBrowsedAlbumId(albumId);
    setChosenAlbumIds((prev) => (prev.includes(albumId) ? prev : [...prev, albumId]));
  };

  const toggleAlbum = async (albumId: AlbumId, selectAll: boolean) => {
    if (selectAll) {
      setChosenAlbumIds((prev) => (prev.includes(albumId) ? prev : [...prev, albumId]));
    } else {
      setChosenAlbumIds((prev) => prev.filter((id) => id !== albumId));
      setBrowsedAlbumId(albumId);
    }
    if (wholeAlbums) {
      openAlbum(albumId);
      return;
    }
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

  const handleClearSelection = () => {
    const fallbackAlbum = visibleAlbums[0]?.id ?? albums[0]?.id ?? null;
    setSelectedSet(new Set());
    setChosenAlbumIds([]);
    if (fallbackAlbum) {
      setBrowsedAlbumId(fallbackAlbum);
    }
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

  if (!hasAccess) {
    const isDenied = photosAccess === "denied";
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        closeLabel={t.common.close}
        size="md"
        layout="padded"
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
                onAddFromDisk();
              }}
            >
              {t.pickPhotos.addFromDisk}
            </Button>
            {isDenied ? (
              <Button variant="primary" onClick={onOpenPhotosSettings}>
                {t.pickPhotos.openSystemSettings}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => void handleRequestAccess()}>
                {t.pickPhotos.allowPhotos}
              </Button>
            )}
          </div>
        }
      >
        <Banner
          tone={isDenied ? "warning" : "neutral"}
          title={isDenied ? t.pickPhotos.accessDeniedTitle : t.pickPhotos.accessNeededTitle}
          description={
            isDenied
              ? t.pickPhotos.accessDeniedDescription
              : wholeAlbums
                ? t.library.access
                : t.pickPhotos.accessNeededDescription
          }
        />
      </Dialog>
    );
  }

  const removesAll = selectedIdsArray.length === 0 && initialSelectedIds.length > 0;
  const canConfirm = canConfirmPickerSelection(selectedIdsArray.length, initialSelectedIds.length);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      closeLabel={t.common.close}
      size="xl"
      layout="edgeToEdge"
      headerAction={
        <TextField
          size="sm"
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
        onAddAlbums ? (
          <div className="flex w-full items-center gap-3">
            <span className="flex-1 text-sm text-secondary">{t.library.pickHint}</span>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={!chosenAlbumIds.length}
              onClick={() => onAddAlbums(albums.filter((a) => inFilmAlbumIdSet.has(a.id)))}
            >
              {t.library.addAlbums(chosenAlbumIds.length)}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">
                  {removesAll
                    ? t.pickPhotos.nothingSelected
                    : t.pickPhotos.footerSelected(selectedIdsArray.length, toDescribe, renew)}
                </span>
                {selectedIdsArray.length > 0 ? (
                  <Button size="sm" variant="ghost" onClick={handleClearSelection}>
                    {t.pickPhotos.clearSelection}
                  </Button>
                ) : null}
              </div>
              <span className="text-xs text-muted">
                {removesAll
                  ? t.pickPhotos.filesLeaveFilm(initialSelectedIds.length)
                  : t.pickPhotos.footerDetails(alreadyDescribed, loadedCloudOnlySelected)}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {removesAll ? null : (
                <div className="flex flex-col items-end gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-secondary">{t.pickPhotos.qualityLabel}</span>
                    <SegmentedControl
                      ariaLabel={t.pickPhotos.qualityLabel}
                      value={quality}
                      onValueChange={(value) => {
                        if (value === "quick" || value === "automatic" || value === "high") {
                          onQualityChange?.(value);
                        }
                      }}
                      options={[
                        { value: "quick", label: t.pickPhotos.qualityQuick },
                        { value: "automatic", label: t.pickPhotos.qualityAuto },
                        { value: "high", label: t.pickPhotos.qualityHigh },
                      ]}
                    />
                  </div>
                  <span className="text-xs text-muted">{t.pickPhotos.qualityHint}</span>
                </div>
              )}

              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {t.common.cancel}
              </Button>
              <Button
                variant="primary"
                disabled={!canConfirm}
                onClick={() => {
                  const albumTitlesByAsset = new Map<AssetId, string>();
                  for (const album of albums) {
                    const items = assetsByAlbum.get(album.id);
                    if (!items) {
                      continue;
                    }
                    for (const item of items) {
                      if (selectedSet.has(item.id) && !albumTitlesByAsset.has(item.id)) {
                        albumTitlesByAsset.set(item.id, album.title);
                      }
                    }
                  }
                  onConfirm?.(selectedIdsArray, [...inFilmAlbumIdSet], albumTitlesByAsset);
                }}
              >
                {removesAll
                  ? t.pickPhotos.removeFromFilm
                  : t.pickPhotos.useSelected(selectedIdsArray.length)}
              </Button>
            </div>
          </>
        )
      }
    >
      {loadingAlbums ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-sm text-secondary">
          <LoaderIcon size={16} className="animate-spin motion-reduce:animate-none" />
          <span>{t.common.loading}</span>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left album sidebar on bg-sidebar, edge-to-edge */}
          <aside className="flex w-76 shrink-0 flex-col border-r border-border-subtle bg-sidebar p-3">
            <ScrollArea ariaLabel={group} className="min-h-0 flex-1">
              <div className="flex flex-col gap-4">
                {inFilmAlbums.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    <div className="px-2 text-xs font-medium text-muted">{group}</div>
                    <LazyGrid items={inFilmAlbums} ariaLabel={group} className="grid-cols-1 gap-1">
                      {(album) => {
                        const loaded = assetsByAlbum.get(album.id);
                        const selectedInAlbum = loaded
                          ? loaded.filter((item) => selectedSet.has(item.id)).length
                          : 0;
                        const checked = wholeAlbums
                          ? true
                          : loaded
                            ? computeCheckedState(selectedInAlbum, loaded.length)
                            : true;
                        return (
                          <SidebarRow
                            title={album.title}
                            meta={
                              loaded && !wholeAlbums
                                ? t.pickPhotos.albumCount(selectedInAlbum, loaded.length)
                                : String(album.assetCount)
                            }
                            checked={checked}
                            onCheckedChange={(next) => void toggleAlbum(album.id, next)}
                            selected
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
                          onCheckedChange={(next) => {
                            showAlbum(album.id);
                            void toggleAlbum(album.id, next);
                          }}
                          selected={browsedAlbumId === album.id}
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
          </aside>

          {/* Right asset grid for chosen & browsed albums */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-5 pb-0">
            {photosAccess === "limited" ? (
              <Banner
                tone="neutral"
                title={t.pickPhotos.limitedNoticeTitle}
                description={t.pickPhotos.limitedNoticeDescription}
                action={
                  <Button size="sm" variant="secondary" onClick={onOpenPhotosSettings}>
                    {t.pickPhotos.openSystemSettings}
                  </Button>
                }
              />
            ) : null}

            <FilterChips
              size="sm"
              ariaLabel={title}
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
                ...(wholeAlbums
                  ? []
                  : [
                      {
                        value: "undescribed",
                        label: t.pickPhotos.filters.undescribed,
                        count: counts.undescribed,
                      },
                    ]),
              ]}
            />

            <ScrollArea ariaLabel={title} className="min-h-0 flex-1 pr-2">
              {visibleAlbums.length === 0 ? (
                <p className="m-0 py-8 text-center text-sm text-muted">
                  {t.pickPhotos.openAlbumHint}
                </p>
              ) : (
                <div className="flex flex-col gap-5 pb-5">
                  {visibleAlbums.map((album) => {
                    const isLoading = loadingAlbumIds.has(album.id);
                    const allItems = assetsByAlbum.get(album.id) ?? [];
                    const items = allItems.filter(matchesFilter);
                    const selectedInAlbum = wholeAlbums
                      ? inFilmAlbumIdSet.has(album.id)
                        ? allItems.length
                        : 0
                      : allItems.filter((item) => selectedSet.has(item.id)).length;
                    const allSelected = selectedInAlbum === allItems.length && allItems.length > 0;

                    return (
                      <section
                        key={album.id}
                        ref={(node) => {
                          if (node) {
                            sectionRefs.current.set(album.id, node);
                          } else {
                            sectionRefs.current.delete(album.id);
                          }
                        }}
                        className="flex flex-col gap-2"
                      >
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
                          <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4 xl:grid-cols-6">
                            {Array.from({ length: 6 }, (_, idx) => (
                              <MediaThumbnail key={idx} loading />
                            ))}
                          </div>
                        ) : items.length === 0 ? (
                          <p className="m-0 text-xs text-muted">{t.pickPhotos.emptyTitle}</p>
                        ) : (
                          <LazyGrid
                            items={items}
                            ariaLabel={album.title}
                            className="grid-cols-3 gap-2.5 md:grid-cols-4 xl:grid-cols-6"
                          >
                            {(item) => {
                              const isSelected = wholeAlbums
                                ? allSelected
                                : selectedSet.has(item.id);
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
                                  aria-label={
                                    wholeAlbums
                                      ? album.title + " · " + item.filename
                                      : item.filename
                                  }
                                  onClick={() =>
                                    wholeAlbums
                                      ? void toggleAlbum(album.id, !allSelected)
                                      : toggleAsset(album.id, item.id)
                                  }
                                  className="block w-full rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                                >
                                  <MediaThumbnail
                                    media={<ThumbnailImage src={thumbnailUrl(item.id)} />}
                                    selectable={!wholeAlbums}
                                    selected={isSelected}
                                    dimmed={!isSelected}
                                    cloud={item.availability === "cloudOnly"}
                                    cloudLabel={t.common.cloudOnly}
                                    duration={durationLabel}
                                    {...(!wholeAlbums && isDescribed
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
