import { thumbnailUrl } from "@magpiecut/core";
import type {
  Album,
  DescriptionQuality,
  DescribingState,
  LibraryCounts,
  LibrarySource,
  Tool,
} from "@magpiecut/core";
import {
  Banner,
  Button,
  LibrarySourceRow,
  PlusIcon,
  ScrollArea,
  SegmentedControl,
  Select,
  ThumbnailImage,
  ToolGuideCard,
  ToolGuideRow,
} from "@magpiecut/ui";
import { useEffect, useState } from "react";
import { isEditingTool, isToolOptionSelectable } from "../../rules/tool-rules.ts";
import { ToolLine } from "../../components/tool-line.tsx";
import { libraryTotal } from "../../hooks/use-library.ts";
import { PickPhotosDialog } from "../pick-photos-dialog.tsx";
import type { LibraryProps } from "./library-screen.tsx";

interface Props extends LibraryProps {
  readonly sources: ReadonlyArray<LibrarySource>;
  readonly state: DescribingState;
  readonly busy: boolean;
  readonly onRefresh: () => Promise<void>;
  readonly onBack: () => void;
  readonly onStart: (quality: DescriptionQuality, local: number, cloud: boolean) => Promise<void>;
}

export function Sources(props: Props) {
  const { api, state, sources, t, tools, onError, onBack, onRefresh, photosAccess } = props;
  const l = t.library;
  const [picker, setPicker] = useState(false);
  const [quality, setQuality] = useState<DescriptionQuality>(state.options?.quality ?? "automatic");
  const [estimate, setEstimate] = useState<{
    state: DescribingState;
    counts: LibraryCounts;
  } | null>(null);
  const [changing, setChanging] = useState(false);
  const busy = changing || props.busy;
  const whole = sources.find((s) => s.kind === "Photos");
  const albums = sources.filter((s) => s.kind === "Album");
  const disk = sources.filter((s) => s.kind === "Folder" || s.kind === "File");
  const access = photosAccess === "granted" || photosAccess === "limited";
  const adding = !!state.options;
  const alternate = quality !== (state.options?.quality ?? "automatic");
  useEffect(() => {
    if (!alternate) {
      return;
    }
    let active = true;
    void api.libraryCounts({ quality }).then((reply) => {
      if (!active) {
        return;
      }
      if (reply._tag === "Ok") {
        setEstimate({ state, counts: reply.value });
      } else {
        onError(reply.error);
      }
    });
    return () => {
      active = false;
    };
  }, [api, state, alternate, quality, onError]);
  const counts = alternate ? (estimate?.state === state ? estimate.counts : null) : state;
  const count = counts ? libraryTotal(counts) - counts.done : 0;
  const empty = !libraryTotal(state);
  const change = async (action: () => Promise<boolean>, back = false) => {
    if (busy) {
      return;
    }
    setChanging(true);
    try {
      if (await action()) {
        await onRefresh();
        if (back && adding) {
          onBack();
        }
      }
    } finally {
      setChanging(false);
    }
  };
  const checked = async (promise: ReturnType<typeof api.removeSource>) => {
    const reply = await promise;
    if (reply._tag === "Ok") {
      return true;
    }
    onError(reply.error);
    return false;
  };
  const addDisk = () => change(() => checked(api.pickDiskSources()), true);
  const remove = (source: LibrarySource) =>
    change(async () => {
      const reply = await api.confirmAction({
        title: l.removeSource(source.kind === "Photos" ? l.whole : source.name),
        message: (source.kind === "Photos" ? l.keepAlbums(albums.length) + " " : "") + l.keep,
        confirmLabel: l.remove,
        cancelLabel: t.common.cancel,
        destructive: true,
      });
      if (reply._tag === "Error") {
        onError(reply.error);
        return false;
      }
      return reply.value && checked(api.removeSource(source.id));
    });
  const includeAllPhotos = () =>
    change(async () => {
      if (!access) {
        if (photosAccess === "denied") {
          props.onOpenPhotosSettings();
          return false;
        }
        const request = await api.requestPhotosAccess();
        if (request._tag === "Error") {
          onError(request.error);
          return false;
        }
        props.onPhotosAccessChange(request.value);
        if (request.value !== "limited" && request.value !== "granted") {
          return false;
        }
      }
      if (adding) {
        const reply = await api.confirmAction({
          title: l.chooseWhole,
          message: l.wholeDetail,
          confirmLabel: l.whole,
          cancelLabel: t.common.cancel,
        });
        if (reply._tag === "Error") {
          onError(reply.error);
          return false;
        }
        if (!reply.value) {
          return false;
        }
      }
      return checked(api.addPhotosSource({ _tag: "Photos" }));
    }, true);
  const addAlbums = (chosen: ReadonlyArray<Album>) =>
    change(async () => {
      setPicker(false);
      for (const album of chosen) {
        if (
          !(await checked(
            api.addPhotosSource({ _tag: "Album", albumId: album.id, title: album.title }),
          ))
        ) {
          return false;
        }
      }
      return true;
    }, true);
  const row = (s: LibrarySource) => {
    const fromDisk = s.kind === "Folder" || s.kind === "File";
    const detail = s.unavailable
      ? l.unavailable + " · " + (fromDisk ? l.missingDisk : l.missingPhotos)
      : s.reading
        ? l.reading
        : [
            l.files(s.count),
            s.cloud ? l.cloud(s.cloud) : "",
            s.kind === "Folder" ? l.automatic : "",
          ]
            .filter(Boolean)
            .join(" · ");
    return (
      <LibrarySourceRow
        key={s.id}
        pictures={
          s.unavailable
            ? []
            : s.covers.map((id) => <ThumbnailImage key={id} src={thumbnailUrl(id)} />)
        }
        title={
          s.kind === "Folder" ? l.folder + " · " + s.name : s.kind === "Photos" ? l.whole : s.name
        }
        detail={detail}
        action={
          <Button
            disabled={busy}
            size="sm"
            aria-label={l.remove + " " + s.name}
            onClick={() => remove(s)}
          >
            {l.remove}
          </Button>
        }
      />
    );
  };
  const job = tools.jobs?.find((j) => j.role === "describe");
  const choices =
    job?.options.flatMap((option) => {
      if (!isEditingTool(option) || !isToolOptionSelectable(option)) {
        return [];
      }
      const tool = option.id;
      const models = option.models?.length ? [...new Set(option.models)] : [null];
      return models.map((model) => ({
        tool,
        model,
        value: JSON.stringify([tool, model]),
        label: model
          ? option.name +
            ", " +
            (tool === "claude" ? model.charAt(0).toUpperCase() + model.slice(1) : model)
          : option.name,
      }));
    }) ?? [];
  const choose = (tool: Tool, model: string | null) =>
    change(async () => {
      const reply = await api.chooseModel("describe", tool, model);
      if (reply._tag === "Error") {
        onError(reply.error);
        return false;
      }
      props.onToolsChange(reply.value);
      return true;
    });
  const current = choices.find(
    (c) => c.tool === tools.describe?.tool && (!c.model || c.model === tools.describe.model),
  );
  const local = job?.options.some((o) => o.id === tools.describe?.tool && o.copies === "local");
  const limited = photosAccess === "limited";
  return (
    <>
      <ScrollArea ariaLabel={l.title} className="min-w-0 flex-1">
        <div className="mx-auto flex w-full max-w-180 flex-col gap-6 py-10">
          <div>
            <h1 className="m-0 text-2xl font-semibold">{adding ? l.add : l.title}</h1>
            <p className="mt-2 text-md text-secondary">{adding ? l.adding : l.intro}</p>
          </div>
          {props.updateNotice}
          {props.toolsLoaded && !tools.installed.length && !tools.describe && (
            <ToolGuideCard
              title={t.tools.noneInstalledTitle}
              description={t.tools.noneInstalledDescription}
              footerNote={t.tools.guideFooterNote}
            >
              {(["claude", "codex", "antigravity"] as const).map((id) => (
                <ToolGuideRow
                  key={id}
                  name={t.tools.fullNames[id]}
                  description={t.tools.guideDescriptions[id]}
                  actionLabel={t.tools.installGuide}
                  onAction={() => props.onOpenToolGuide(id)}
                />
              ))}
              <ToolGuideRow
                name={t.tools.fullNames.own}
                description={t.settings.server.hint}
                actionLabel={t.common.openSettings}
                inApp
                onAction={props.onOpenSettings}
              />
            </ToolGuideCard>
          )}
          <section className="divide-y divide-border-subtle rounded-lg border border-border bg-card">
            <LibrarySourceRow
              title={l.photos}
              detail={
                whole
                  ? l.wholeHint
                  : l.albumsCount(albums.length) +
                    (albums.some((source) => source.reading)
                      ? " · " + l.reading
                      : ", " + l.files(state.fromPhotos))
              }
              action={
                <SegmentedControl
                  disabled={busy}
                  ariaLabel={l.photos}
                  value={whole ? "whole" : "albums"}
                  onValueChange={(value) => {
                    if (value === "whole" && !whole) {
                      void includeAllPhotos();
                    } else if (value === "albums" && whole) {
                      void remove(whole);
                    }
                  }}
                  options={[
                    { value: "albums", label: l.albums },
                    { value: "whole", label: l.whole },
                  ]}
                />
              }
            />
            {limited || photosAccess === "denied" ? (
              <Banner
                tone="warning"
                title={limited ? t.pickPhotos.limitedNoticeTitle : t.pickPhotos.accessDeniedTitle}
                description={
                  limited
                    ? t.pickPhotos.limitedNoticeDescription
                    : t.pickPhotos.accessDeniedDescription
                }
                action={
                  <Button size="sm" onClick={props.onOpenPhotosSettings}>
                    {t.pickPhotos.openSystemSettings}
                  </Button>
                }
              />
            ) : null}
            {whole ? row(whole) : albums.map(row)}
            {!whole && (
              <div className="px-4 py-3">
                <Button
                  size="sm"
                  disabled={busy}
                  variant="ghost"
                  leadingIcon={<PlusIcon size={14} />}
                  onClick={() => setPicker(true)}
                >
                  {l.addAlbum}
                </Button>
              </div>
            )}
          </section>
          <section className="divide-y divide-border-subtle rounded-lg border border-border bg-card">
            {disk.map(row)}
            <LibrarySourceRow
              title={l.disk}
              detail={l.diskHint}
              action={
                <Button disabled={busy} size="sm" onClick={addDisk}>
                  {l.addDisk}
                </Button>
              }
            />
          </section>
          {adding ? (
            <div>
              <Button onClick={onBack}>{l.back}</Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label={l.model}
                  value={current?.value ?? ""}
                  disabled={busy || !choices.length}
                  options={
                    current
                      ? choices
                      : [{ value: "", label: l.settings, disabled: true }, ...choices]
                  }
                  onValueChange={(v) => {
                    const c = choices.find((option) => option.value === v);
                    if (c) {
                      void choose(c.tool, c.model);
                    }
                  }}
                />
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-secondary">{l.quality}</span>
                  <SegmentedControl
                    fill
                    disabled={busy}
                    ariaLabel={l.quality}
                    value={quality}
                    onValueChange={(v) => {
                      setEstimate(null);
                      setQuality(v === "quick" ? "quick" : "automatic");
                    }}
                    options={[
                      { value: "quick", label: t.pickPhotos.qualityQuick },
                      { value: "automatic", label: l.automaticQuality },
                    ]}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-6 border-t border-border-subtle pt-4">
                <div className="min-w-0 text-xs text-secondary">
                  {empty && tools.describe ? (
                    l.start
                  ) : local ? (
                    <span>{l.local} </span>
                  ) : (
                    <ToolLine
                      tools={tools}
                      toolsLoaded={props.toolsLoaded}
                      job={{ count, renew: counts?.renew ?? 0, quality }}
                      onOpenSettings={props.onOpenSettings}
                      onOpenToolGuide={props.onOpenToolGuide}
                      t={t}
                    />
                  )}
                  {!empty && tools.describe && l.speech}
                </div>
                <Button
                  loading={busy || state.scanning}
                  disabled={
                    busy || state.scanning || !counts || !libraryTotal(counts) || !tools.describe
                  }
                  size="lg"
                  variant="primary"
                  onClick={() =>
                    props.onStart(quality, count - (counts?.cloud ?? 0), !!counts?.cloud)
                  }
                >
                  {empty ? l.describe : count ? t.newFilm.describeCta(count) : l.browse}
                </Button>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
      {picker && (
        <PickPhotosDialog
          api={api}
          open
          onOpenChange={setPicker}
          photosAccess={photosAccess}
          onPhotosAccessChange={props.onPhotosAccessChange}
          onOpenPhotosSettings={props.onOpenPhotosSettings}
          onAddFromDisk={() => void addDisk()}
          initialAlbumIds={albums.flatMap((a) => (a.albumId ? [a.albumId] : []))}
          onAddAlbums={(albums) => void addAlbums(albums)}
          onError={onError}
          t={t}
        />
      )}
    </>
  );
}
