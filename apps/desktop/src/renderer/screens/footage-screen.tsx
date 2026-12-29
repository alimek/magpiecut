import { descriptionCounts, needsDescription, thumbnailUrl } from "@magpiecut/core";
import type { AssetDescription, AssetId, FootageItem, DescriptionQuality } from "@magpiecut/core";
import {
  Banner,
  Button,
  CloudIcon,
  FilterChips,
  ImageIcon,
  LazyGrid,
  MediaThumbnail,
  Progress,
  ScrollArea,
  SearchIcon,
  TextField,
  ThumbnailImage,
} from "@magpiecut/ui";
import { useMemo, useState } from "react";
import { useLiveValue } from "../hooks/live-value.ts";
import type { LiveValue } from "../hooks/live-value.ts";
import { useElapsedSeconds } from "../hooks/use-elapsed.ts";
import type { JobProgress } from "../hooks/use-jobs.ts";
import type { Messages } from "../i18n/index.ts";
import { formatDurationMs, formatElapsedSeconds } from "../rules/edit-rules.ts";

export interface FootageScreenProps {
  readonly assets: ReadonlyArray<FootageItem>;
  readonly quality: DescriptionQuality;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly describing: boolean;
  readonly planning: boolean;
  readonly planningStartedAt?: number | null;
  readonly progress: LiveValue<JobProgress | null>;
  readonly busyReason?: string | null;
  readonly canDescribe: boolean;
  readonly canPlan: boolean;
  readonly onCancelJob: () => void;
  readonly onDescribeRemaining: () => void;
  readonly onAssetContextMenu: (asset: FootageItem, isDescribed: boolean) => void;
  readonly onAddFootage: () => void;
  readonly onBuildFilm: () => void;
  readonly t: Messages;
}

type FootageFilter = "all" | "video" | "photo" | "skipped";

function isSkippedAsset(desc: AssetDescription | undefined): boolean {
  if (!desc || desc.moments.length === 0) {
    return false;
  }
  return desc.moments.every((m) => m.quality === "skip");
}

function JobProgressBar({
  progress,
  label,
}: {
  readonly progress: LiveValue<JobProgress | null>;
  readonly label: (job: Pick<JobProgress, "done" | "total">) => string;
}) {
  const { done, total } = useLiveValue(progress, (job) => job) ?? { done: 0, total: 0 };
  return (
    <Progress
      value={total > 0 ? done : null}
      max={Math.max(1, total)}
      label={label({ done, total })}
      valueLabel=""
      tone="accent"
    />
  );
}

export function FootageScreen({
  assets,
  descriptions,
  quality,
  describing,
  planning,
  planningStartedAt = null,
  progress,
  busyReason = null,
  canDescribe,
  canPlan,
  onCancelJob,
  onDescribeRemaining,
  onAssetContextMenu,
  onAddFootage,
  onBuildFilm,
  t,
}: FootageScreenProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FootageFilter>("all");
  const [selectedId, setSelectedId] = useState<AssetId | null>(() => assets[0]?.id ?? null);
  const planningElapsed = useElapsedSeconds(planning ? planningStartedAt : null);

  const {
    send: remainingCount,
    renew,
    reuse,
  } = useMemo(
    () =>
      descriptionCounts(
        assets.map((item) => item.id),
        descriptions,
        quality,
      ),
    [assets, descriptions, quality],
  );
  const describedCount = renew + reuse;

  const counts = useMemo(() => {
    let videos = 0;
    let photos = 0;
    let skipped = 0;
    for (const item of assets) {
      if (item.kind === "video") {
        videos += 1;
      } else {
        photos += 1;
      }
      if (isSkippedAsset(descriptions.get(item.id))) {
        skipped += 1;
      }
    }
    return { all: assets.length, videos, photos, skipped };
  }, [assets, descriptions]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((item) => {
      const desc = descriptions.get(item.id);
      if (filter === "video" && item.kind !== "video") {
        return false;
      }
      if (filter === "photo" && item.kind === "video") {
        return false;
      }
      if (filter === "skipped" && !isSkippedAsset(desc)) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.filename.toLowerCase().includes(q) ||
        (desc?.summary.toLowerCase().includes(q) ?? false) ||
        (desc?.details.toLowerCase().includes(q) ?? false)
      );
    });
  }, [assets, descriptions, filter, search]);

  const effectiveSelectedId =
    selectedId && assets.some((item) => item.id === selectedId)
      ? selectedId
      : (filteredAssets[0]?.id ?? assets[0]?.id ?? null);

  const selectedAsset = assets.find((item) => item.id === effectiveSelectedId) ?? null;
  const selectedDesc = selectedAsset ? descriptions.get(selectedAsset.id) : undefined;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Main footage browser */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden bg-canvas p-5">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <TextField
              type="search"
              value={search}
              onValueChange={setSearch}
              placeholder={t.footage.searchPlaceholder}
              ariaLabel={t.footage.searchAriaLabel}
              leadingIcon={<SearchIcon size={14} />}
              clearable
              className="w-56"
            />
            <FilterChips
              ariaLabel={t.app.nav.footage}
              value={[filter]}
              onValueChange={(next) => {
                const value = next[0];
                if (
                  value === "all" ||
                  value === "video" ||
                  value === "photo" ||
                  value === "skipped"
                ) {
                  setFilter(value);
                } else {
                  setFilter("all");
                }
              }}
              options={[
                { value: "all", label: t.footage.filters.all, count: counts.all },
                { value: "video", label: t.footage.filters.videos, count: counts.videos },
                { value: "photo", label: t.footage.filters.photos, count: counts.photos },
                { value: "skipped", label: t.footage.filters.skipped, count: counts.skipped },
              ]}
            />
          </div>

          <div className="flex items-center gap-3">
            {describing ? (
              <div className="flex items-center gap-2">
                <div className="w-40">
                  <JobProgressBar
                    progress={progress}
                    label={({ done, total }) => t.footage.describingProgress(done, total)}
                  />
                </div>
                <Button size="sm" variant="ghost" onClick={onCancelJob}>
                  {t.common.cancel}
                </Button>
              </div>
            ) : (
              <div className="w-36">
                <Progress
                  value={describedCount}
                  max={Math.max(1, assets.length)}
                  label={t.footage.describedProgress(describedCount, assets.length)}
                  valueLabel=""
                  tone="positive"
                />
              </div>
            )}

            {remainingCount > 0 && !describing ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canDescribe || Boolean(busyReason)}
                {...(busyReason ? { title: busyReason } : null)}
                onClick={onDescribeRemaining}
              >
                {t.footage.describeRemaining(remainingCount, renew)}
              </Button>
            ) : null}

            <Button size="sm" variant="secondary" onClick={onAddFootage}>
              {t.footage.addFootage}
            </Button>
          </div>
        </div>

        {/* Nothing described yet banner */}
        {assets.length > 0 && describedCount === 0 && !describing ? (
          <Banner
            tone="neutral"
            title={t.footage.nothingDescribedTitle}
            description={t.footage.nothingDescribedDescription}
            action={
              <Button
                size="sm"
                variant="primary"
                disabled={!canDescribe || Boolean(busyReason)}
                {...(busyReason ? { title: busyReason } : null)}
                onClick={onDescribeRemaining}
              >
                {t.footage.describeRemaining(remainingCount, renew)}
              </Button>
            }
          />
        ) : null}

        {/* Grid */}
        <ScrollArea ariaLabel={t.app.nav.footage} className="min-h-0 flex-1 pr-2">
          {filteredAssets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-panel px-6 py-12 text-center">
              <ImageIcon size={24} className="text-muted" />
              <p className="m-0 text-base font-medium text-ink">{t.footage.emptyTitle}</p>
              <p className="m-0 text-sm text-secondary">{t.footage.emptyDescription}</p>
            </div>
          ) : (
            <LazyGrid
              items={filteredAssets}
              ariaLabel={t.app.nav.footage}
              className="mb-6 grid-cols-3 gap-4 xl:grid-cols-4 2xl:grid-cols-5"
            >
              {(item) => {
                const desc = descriptions.get(item.id);
                const isSelected = item.id === effectiveSelectedId;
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
                    onClick={() => setSelectedId(item.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setSelectedId(item.id);
                      onAssetContextMenu(item, !needsDescription(desc, quality));
                    }}
                    className="flex w-full flex-col gap-1.5 rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <MediaThumbnail
                      media={<ThumbnailImage src={thumbnailUrl(item.id)} />}
                      highlighted={isSelected}
                      duration={durationLabel}
                    />
                    <div className="line-clamp-2 min-h-[2lh] text-sm font-medium text-ink">
                      {desc?.summary ?? t.footage.notDescribedYet}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="truncate font-mono">{item.filename}</span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        {item.availability === "cloudOnly" ? <CloudIcon size={12} /> : null}
                        <span>{item.source === "Photos" ? t.common.photos : t.common.disk}</span>
                      </span>
                    </div>
                  </button>
                );
              }}
            </LazyGrid>
          )}
        </ScrollArea>
      </div>

      {/* Right inspector */}
      <aside
        aria-label={t.footage.inspectorAriaLabel}
        className="flex w-80 shrink-0 flex-col border-l border-border-subtle bg-sidebar"
      >
        <ScrollArea ariaLabel={t.footage.inspectorAriaLabel} className="min-h-0 flex-1 p-5">
          {selectedAsset ? (
            <div className="flex flex-col gap-4">
              <div className="aspect-video w-full overflow-hidden rounded-lg bg-card">
                <ThumbnailImage src={thumbnailUrl(selectedAsset.id)} />
              </div>

              <div className="flex flex-col gap-1.5">
                <h2 className="m-0 text-lg font-semibold text-ink">
                  {selectedDesc?.summary ?? selectedAsset.filename}
                </h2>
                <p className="m-0 text-sm text-secondary">
                  {selectedDesc?.details ?? t.footage.notDescribedYet}
                </p>
              </div>

              {selectedDesc && selectedDesc.moments.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h3 className="m-0 text-xs font-medium text-muted">{t.footage.momentsHeading}</h3>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {selectedDesc.moments.map((moment, idx) => (
                      <li
                        key={`${moment.startMs}-${idx}`}
                        className="flex items-start justify-between gap-2 text-xs"
                      >
                        <span className="shrink-0 font-mono text-muted tabular-nums">
                          {formatDurationMs(moment.startMs)}–{formatDurationMs(moment.endMs)}
                        </span>
                        <span className="min-w-0 flex-1 text-ink">{moment.summary}</span>
                        <span
                          className={
                            moment.quality === "strong"
                              ? "shrink-0 font-medium text-positive"
                              : moment.quality === "good"
                                ? "shrink-0 text-secondary"
                                : "shrink-0 text-muted"
                          }
                        >
                          {t.footage.momentQuality[moment.quality]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <dl className="m-0 flex flex-col gap-2 border-t border-border-subtle pt-4 text-xs">
                {selectedAsset.capturedAt ? (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">{t.footage.meta.recorded}</dt>
                    <dd className="m-0 text-right text-secondary">
                      {t.common.dateTime(selectedAsset.capturedAt)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">{t.footage.meta.fileId}</dt>
                  <dd className="m-0 text-right font-mono text-secondary">
                    {selectedAsset.filename}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">{t.footage.meta.source}</dt>
                  <dd className="m-0 text-right text-secondary">
                    {selectedAsset.source === "Photos" ? t.common.photos : t.common.disk}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">{t.footage.meta.original}</dt>
                  <dd className="m-0 text-right text-secondary">
                    {selectedAsset.availability === "cloudOnly"
                      ? t.footage.meta.inCloud
                      : t.footage.meta.onThisMac}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="m-0 text-sm text-secondary">{t.footage.inspectorEmpty}</p>
          )}
        </ScrollArea>

        <div className="flex flex-col gap-3 border-t border-border-subtle p-5">
          <p className="m-0 text-xs text-muted">
            {busyReason && !planning ? busyReason : t.footage.footerNote}
          </p>
          {planning ? (
            <div className="flex flex-col gap-2">
              <Progress
                value={null}
                label={t.footage.buildingFilm}
                valueLabel={formatElapsedSeconds(planningElapsed)}
                tone="accent"
              />
              <Button variant="secondary" onClick={onCancelJob} className="w-full">
                {t.common.cancel}
              </Button>
            </div>
          ) : (
            <Button
              variant="primary"
              disabled={!canPlan || describedCount === 0 || Boolean(busyReason)}
              {...(busyReason ? { title: busyReason } : null)}
              onClick={onBuildFilm}
              className="w-full"
            >
              {t.footage.buildFilm}
            </Button>
          )}
        </div>
      </aside>
    </div>
  );
}
