import { thumbnailUrl } from "@magpiecut/core";
import type { DescribingState, LibrarySource, PauseReason } from "@magpiecut/core";
import {
  Banner,
  Button,
  FilterChips,
  LazyGrid,
  LibraryProgress,
  MediaThumbnail,
  PlusIcon,
  Progress,
  ScrollArea,
  SearchIcon,
  SidebarRow,
  TextField,
  ThumbnailImage,
} from "@magpiecut/ui";
import { useEffect, useRef, useState } from "react";
import { libraryTotal } from "../../hooks/use-library.ts";
import type { Messages } from "../../i18n/index.ts";
import { modelSteps } from "../../rules/model-steps.ts";
import { formatDurationMs } from "../../rules/edit-rules.ts";
import { Inspector, label, range } from "./inspector.tsx";
import type { LibraryProps } from "./library-screen.tsx";
import { usePage } from "./use-page.ts";
import type { Card, Filter } from "./use-page.ts";

interface Props extends LibraryProps {
  readonly state: DescribingState;
  readonly sources: ReadonlyArray<LibrarySource>;
  readonly total: number;
  readonly revision: number;
  readonly onManage: () => void;
  readonly onResume: () => void;
  readonly onDownload: () => void;
}
function reason(paused: PauseReason, t: Messages) {
  const l = t.library;
  switch (paused) {
    case "consentRequired":
      return l.consent;
    case "paused":
      return l.pausedDetail;
    case "signedOut":
    case "storage":
    case "limitReached":
    case "missing":
      return l[paused];
    default:
      return t.footage.paused.reasons[paused] + ". " + l.pausedDetail;
  }
}
function Queue({
  api,
  state,
  total,
  t,
  tools,
  onResume,
  onDownload,
  onOpenSettings,
  onError,
}: Props) {
  const l = t.library;
  const { done, waiting, failed, paused, cloud, options } = state;
  const pause = async () => {
    const reply = await api.pauseDescribing();
    if (reply._tag === "Error") {
      onError(reply.error);
    }
  };
  const expected = options?.tool;
  const tool = tools.describe;
  const different = tool && tool.tool !== expected;
  const job = tools.jobs?.find((item) => item.role === "describe");
  const { model } = modelSteps(job?.options ?? [], tool);
  const meta = expected
    ? t.tools.fullNames[expected] + (model && !different ? ", " + model.name : "")
    : "";
  const resumeLabel = !tool
    ? t.common.openSettings
    : different
      ? t.footage.paused.continueWith(t.tools.fullNames[tool.tool])
      : l.resume;
  const resume = tool ? onResume : onOpenSettings;
  return (
    <>
      {paused || waiting > 0 ? (
        <LibraryProgress
          label={
            paused
              ? l.paused + " · " + t.footage.describedProgress(done, total)
              : l.progress(done, total)
          }
          detail={paused ? reason(paused, t) : l.progressDetail}
          action={paused ? resumeLabel : l.pause}
          meta={meta}
          value={done}
          max={Math.max(1, total)}
          onAction={paused ? resume : () => void pause()}
        />
      ) : null}
      {paused && paused !== "paused" && tool && (
        <div>
          <Button size="sm" onClick={onOpenSettings}>
            {l.settings}
          </Button>
        </div>
      )}
      {cloud > 0 && (
        <Banner
          title={t.cloudDescribe.title(cloud)}
          action={
            <Button size="sm" onClick={onDownload}>
              {t.cloudDescribe.downloadAndDescribe}
            </Button>
          }
        />
      )}
      {failed > 0 && (
        <Banner
          tone="warning"
          title={l.failed + " · " + l.files(failed)}
          action={
            <Button size="sm" onClick={resume}>
              {different || !tool ? resumeLabel : t.common.retry}
            </Button>
          }
        />
      )}
    </>
  );
}
function Tile({
  card,
  t,
  state,
  selected,
}: {
  readonly card: Card | undefined;
  readonly t: Messages;
  readonly state: DescribingState;
  readonly selected: boolean;
}) {
  if (!card) {
    return (
      <>
        <MediaThumbnail loading />
        <div className="h-16" aria-busy="true" />
      </>
    );
  }
  const { item, status, hit } = card;
  const current = state.current.includes(item.id);
  const fraction = state.progress[item.id];
  const title = hit
    ? (item.durationMs ? range(hit) + " " : "") + label(hit, t)
    : current
      ? t.library.active
      : status === "cloud"
        ? t.common.cloudOnly
        : status === "failed"
          ? t.library.failed
          : status === "waiting"
            ? t.library.waiting
            : (card.summary ?? item.filename);
  return (
    <>
      <MediaThumbnail
        media={<ThumbnailImage src={thumbnailUrl(item.id)} />}
        highlighted={selected}
        duration={
          item.kind === "photo"
            ? t.common.photo
            : item.kind === "livePhoto"
              ? t.common.livePhoto
              : formatDurationMs(item.durationMs)
        }
        cloud={item.availability === "cloudOnly"}
        cloudLabel={t.common.cloudOnly}
        dimmed={status !== "done" && !current}
      />
      <div className="flex h-16 flex-col gap-1 pt-1.5">
        <span
          className={
            status === "done" || current
              ? "line-clamp-2 text-sm font-medium wrap-anywhere"
              : "truncate text-sm text-muted"
          }
        >
          {title}
        </span>
        {current && <Progress ariaLabel={title} value={fraction ?? null} max={1} />}
        <div className="flex justify-between gap-2 text-xs text-muted">
          <span className="truncate font-mono">{item.filename}</span>
          <span>{item.source === "Photos" ? t.common.photos : t.common.disk}</span>
        </div>
      </div>
    </>
  );
}

export function Browser(props: Props) {
  const { api, t, state, sources, revision, total, onError, onManage } = props;
  const l = t.library;
  const [selectedSource, setSource] = useState<string>();
  const source = sources.find((s) => s.id === selectedSource);
  const [input, setInput] = useState("");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selection, setSelection] = useState<{ index: number; card: Card }>();
  const toolbar = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const close = () => {
    setSelection(undefined);
    lastFocus.current?.focus();
  };
  useEffect(() => {
    const timer = setTimeout(() => setText(input.trim().slice(0, 512)), input ? 160 : 0);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) {
        return;
      }
      if (event.metaKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        const field = toolbar.current?.querySelector("input");
        field?.focus();
        field?.select();
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (selection) {
          close();
        } else if (input) {
          setInput("");
        } else {
          setFilter("all");
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [selection, input]);
  const page = usePage(api, source?.id, filter, text, revision, onError);
  const counts = page.counts ?? state;
  const all = libraryTotal(counts);
  const options = [
    { value: "all", label: t.footage.filters.all, count: all },
    { value: "video", label: t.footage.filters.videos, count: counts.videos },
    { value: "photo", label: t.footage.filters.photos, count: all - counts.videos },
    { value: "waiting", label: l.waiting, count: counts.waiting },
    { value: "cloud", label: "iCloud", count: counts.cloud },
    { value: "failed", label: l.failed, count: counts.failed },
  ] as const;
  const count = text ? page.hits?.moments : options.find((o) => o.value === filter)?.count;
  const selectSource = (id?: string) => {
    setSource(id);
    setSelection(undefined);
    setFilter("all");
  };
  const latest = selection && page.cardAt(selection.index);
  const selected =
    latest &&
    latest.item.id === selection?.card.item.id &&
    latest.hit?.startMs === selection.card.hit?.startMs
      ? latest
      : selection?.card;
  return (
    <>
      <aside className="flex w-64 shrink-0 flex-col gap-2 border-r border-border-subtle bg-sidebar p-3">
        <ScrollArea ariaLabel={t.app.nav.library} className="min-h-0 flex-1">
          <div className="flex flex-col gap-1">
            <SidebarRow
              title={l.everything}
              selected={!source}
              subtitle={l.files(total)}
              onClick={() => selectSource()}
            />
            {sources.map((s) => {
              const cover = s.covers[0];
              const origin =
                s.kind === "Folder"
                  ? l.folder
                  : s.kind === "File"
                    ? t.common.disk
                    : s.kind === "Photos"
                      ? l.whole
                      : t.common.photos;
              return (
                <SidebarRow
                  key={s.id}
                  selected={s === source}
                  title={s.kind === "Photos" ? l.photos : s.name}
                  subtitle={
                    s.unavailable
                      ? l.unavailable
                      : origin + ", " + (s.reading ? l.reading : s.count)
                  }
                  thumbnail={
                    cover && !s.unavailable ? <ThumbnailImage src={thumbnailUrl(cover)} /> : null
                  }
                  onClick={() => selectSource(s.id)}
                />
              );
            })}
            <div>
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<PlusIcon size={14} />}
                onClick={onManage}
              >
                {l.add}
              </Button>
            </div>
          </div>
        </ScrollArea>
        {props.updateNotice}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
        {!selected && <Queue {...props} />}
        {source?.unavailable && (
          <Banner
            title={l.unavailable}
            tone="warning"
            description={
              source.albumId || source.kind === "Photos" ? l.missingPhotos : l.missingDisk
            }
            action={
              <Button size="sm" onClick={onManage}>
                {l.add}
              </Button>
            }
          />
        )}
        <div ref={toolbar} className="flex flex-wrap items-center gap-3">
          <TextField
            type="search"
            size="sm"
            ariaLabel={l.search}
            placeholder={l.search}
            value={input}
            onValueChange={(v) => {
              setInput(v);
              setSelection(undefined);
            }}
            clearable
            clearLabel={t.common.dismiss}
            leadingIcon={<SearchIcon size={14} />}
            className="w-80 max-w-full"
          />
          {text ? (
            <span role="status" className="text-sm text-muted">
              {page.hits ? l.hits(page.hits.moments, page.hits.files) : t.common.loading}
            </span>
          ) : (
            <FilterChips
              size="sm"
              ariaLabel={t.footage.searchAriaLabel}
              value={[filter]}
              options={options.filter(
                (o) => o.count > 0 || o.value === filter || o.value === "all",
              )}
              onValueChange={(values) => {
                setSelection(undefined);
                setFilter(options.find((o) => o.value === values[0])?.value ?? "all");
              }}
            />
          )}
        </div>
        {count === 0 ? (
          <div role="status" className="m-auto text-center">
            <h2 className="text-lg font-medium">{l.empty}</h2>
            <p className="mt-2 text-sm text-secondary">{l.emptyDetail}</p>
          </div>
        ) : count ? (
          <div key={page.key} className="min-h-44 flex-1 overflow-y-auto px-1 pb-4">
            <LazyGrid
              count={count}
              ariaLabel={t.app.nav.library}
              onRangeChange={page.onRangeChange}
              className={
                selected
                  ? "grid-cols-2 gap-4 xl:grid-cols-3"
                  : "grid-cols-3 gap-4 xl:grid-cols-4 2xl:grid-cols-5"
              }
              onSelect={(index) => {
                const card = page.cardAt(index);
                if (card) {
                  lastFocus.current = document.activeElement?.closest("button") ?? null;
                  setSelection({ index, card });
                }
              }}
            >
              {(index) => (
                <Tile
                  card={page.cardAt(index)}
                  t={t}
                  state={state}
                  selected={selection?.index === index}
                />
              )}
            </LazyGrid>
          </div>
        ) : null}
      </div>
      {selected && (
        <Inspector
          retryLabel={
            !props.tools.describe
              ? t.common.openSettings
              : props.tools.describe.tool !== state.options?.tool
                ? t.footage.paused.continueWith(t.tools.fullNames[props.tools.describe.tool])
                : t.common.retry
          }
          key={selected.item.id + "-" + selection?.index}
          {...props}
          card={selected}
          onClose={close}
        />
      )}
    </>
  );
}
