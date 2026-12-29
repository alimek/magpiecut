import { thumbnailUrl } from "@magpiecut/core";
import type {
  Album,
  AlbumId,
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
  SidebarRow,
  TextField,
  ThumbnailImage,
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
  readonly onOpenPhotosSettings: () => void;
  readonly onAddFromDisk: () => void;
  readonly initialAlbumIds?: ReadonlyArray<AlbumId>;
  readonly onError: (code: DesktopError) => void;
  readonly t: Messages;
  readonly onAddAlbums: (albums: ReadonlyArray<Album>) => void;
}

type PickerFilter = "all" | "video" | "livePhoto" | "photo";

export function PickPhotosDialog({
  api,
  onAddAlbums,
  open,
  onOpenChange,
  photosAccess,
  onPhotosAccessChange,
  onOpenPhotosSettings,
  onAddFromDisk,
  initialAlbumIds = [],
  onError,
  t,
}: PickPhotosDialogProps) {
  const title = t.library.pick;
  const group = t.library.albums;
  const [albums, setAlbums] = useState<ReadonlyArray<Album>>([]);
  const [albumsLoaded, setAlbumsLoaded] = useState(false);
  const [assetsByAlbum, setAssetsByAlbum] = useState<Map<AlbumId, ReadonlyArray<FootageItem>>>(
    () => new Map(),
  );
  const [loadingAlbumIds, setLoadingAlbumIds] = useState<Set<AlbumId>>(() => new Set());
  const [chosenAlbumIds, setChosenAlbumIds] = useState<ReadonlyArray<AlbumId>>([]);
  const [browsedAlbumId, setBrowsedAlbumId] = useState<AlbumId | null>(null);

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
    [api, onError],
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
      // Browsing, not opening the picker, loads the contents of an album.
      setAlbums(reply.value.filter((album) => !initialAlbumsRef.current.includes(album.id)));
    });
    return () => {
      cancelled = true;
    };
  }, [open, hasAccess, api, onError]);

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

  const chosen = useMemo(() => new Set(chosenAlbumIds), [chosenAlbumIds]);
  const chosenAlbums = useMemo(
    () => filteredAlbums.filter((album) => chosen.has(album.id)),
    [filteredAlbums, chosen],
  );

  const otherAlbums = useMemo(
    () => filteredAlbums.filter((album) => !chosen.has(album.id)),
    [filteredAlbums, chosen],
  );

  // Always in the order of the list, so nothing jumps when an album is chosen or cleared.
  const visibleAlbums = useMemo(
    () => albums.filter((album) => chosen.has(album.id) || album.id === browsedAlbumId),
    [albums, chosen, browsedAlbumId],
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
    }
    return { all: loadedVisibleItems.length, videos, livePhotos, photos };
  }, [loadedVisibleItems]);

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

  const toggleAlbum = (albumId: AlbumId, selected: boolean) => {
    setChosenAlbumIds((prev) =>
      selected ? [...prev, albumId] : prev.filter((id) => id !== albumId),
    );
    openAlbum(albumId);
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
          description={isDenied ? t.pickPhotos.accessDeniedDescription : t.library.access}
        />
      </Dialog>
    );
  }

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
        <div className="flex w-full items-center gap-3">
          <span className="flex-1 text-sm text-secondary">{t.library.pickHint}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={!chosenAlbumIds.length}
            onClick={() => onAddAlbums(albums.filter((a) => chosen.has(a.id)))}
          >
            {t.library.addAlbums(chosenAlbumIds.length)}
          </Button>
        </div>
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
                {chosenAlbums.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    <div className="px-2 text-xs font-medium text-muted">{group}</div>
                    <LazyGrid items={chosenAlbums} ariaLabel={group} className="grid-cols-1 gap-1">
                      {(album) => (
                        <SidebarRow
                          title={album.title}
                          meta={String(album.assetCount)}
                          checked
                          onCheckedChange={(next) => toggleAlbum(album.id, next)}
                          selected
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
                          onCheckedChange={(next) => toggleAlbum(album.id, next)}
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
                  value === "photo"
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
                    const allSelected = chosen.has(album.id);
                    const selectedInAlbum = allSelected ? allItems.length : 0;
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
                              onClick={() => toggleAlbum(album.id, !allSelected)}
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
                              const durationLabel =
                                item.kind === "livePhoto"
                                  ? t.common.livePhoto
                                  : item.kind === "photo"
                                    ? t.common.photo
                                    : formatDurationMs(item.durationMs);

                              return (
                                <button
                                  type="button"
                                  aria-pressed={allSelected}
                                  aria-label={album.title + " · " + item.filename}
                                  onClick={() => toggleAlbum(album.id, !allSelected)}
                                  className="block w-full rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                                >
                                  <MediaThumbnail
                                    media={<ThumbnailImage src={thumbnailUrl(item.id)} />}
                                    selectable={false}
                                    selected={allSelected}
                                    dimmed={!allSelected}
                                    cloud={item.availability === "cloudOnly"}
                                    cloudLabel={t.common.cloudOnly}
                                    duration={durationLabel}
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
