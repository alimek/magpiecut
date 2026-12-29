import { ClipId, thumbnailUrl } from "@magpiecut/core";
import type {
  Cut,
  CutEdit,
  DesktopApi,
  DesktopError,
  LibraryHit,
  Project,
  VideoClip,
} from "@magpiecut/core";
import { Button, SearchIcon, TextField, ThumbnailImage } from "@magpiecut/ui";
import { useEffect, useState } from "react";
import type { Messages } from "../../i18n/index.ts";
import { formatDurationMs } from "../../rules/edit-rules.ts";

const pageSize = 20;

async function find(
  api: DesktopApi,
  project: Project,
  text: string,
  offset: number,
): ReturnType<DesktopApi["search"]> {
  if (project.sourceId !== undefined) {
    return api.search({
      text,
      offset,
      limit: pageSize + 1,
      ...(project.sourceId && { sourceId: project.sourceId }),
    });
  }
  // Old films own a fixed selection, which can include files outside the shared library.
  const result = await api.getDescriptions(project.assetIds);
  if (result._tag === "Error") {
    return result;
  }
  const hits: Array<LibraryHit> = [];
  for (const note of result.value) {
    const moments = note.moments.length
      ? note.moments
      : [
          {
            summary: note.summary,
            startMs: 0,
            endMs: 0,
            quality: "good" as const,
            kind: "scene" as const,
          },
        ];
    for (const moment of moments) {
      if (
        (moment.summary + " " + note.summary).toLocaleLowerCase().includes(text.toLocaleLowerCase())
      ) {
        hits.push({ ...moment, kind: moment.kind ?? "scene", item: note.assetId });
      }
    }
  }
  return { _tag: "Ok", value: hits.slice(offset, offset + pageSize + 1) };
}

export function FootageSearch({
  project,
  cut,
  selected,
  api,
  disabled,
  onEdit,
  onError,
  t,
}: {
  project: Project;
  cut: Cut;
  selected: VideoClip | undefined;
  api: DesktopApi;
  disabled: boolean;
  onEdit: (edit: CutEdit) => Promise<boolean>;
  onError: (error: DesktopError) => void;
  t: Messages;
}) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [hits, setHits] = useState<ReadonlyArray<LibraryHit> | null>(null);
  const [more, setMore] = useState(false);
  const fx = t.film;
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(
      () =>
        void find(api, project, query.trim(), offset).then((result) => {
          if (stale) {
            return;
          }
          if (result._tag === "Error") {
            onError(result.error);
            setHits([]);
            setMore(false);
            return;
          }
          setMore(result.value.length > pageSize);
          setHits((old) => [...(offset ? (old ?? []) : []), ...result.value.slice(0, pageSize)]);
        }),
      150,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [api, project, query, offset, onError]);

  const placeMoment = async (hit: LibraryHit, replace: boolean) => {
    const reply = await api.getAssets([hit.item]);
    if (reply._tag === "Error") {
      return onError(reply.error);
    }
    const item = reply.value[0];
    if (!item) {
      return onError("MediaGone");
    }
    const moving = item.kind === "video" || (item.kind === "livePhoto" && hit.endMs > 0);
    const source = {
      assetId: hit.item,
      label: hit.summary,
      sourceInMs: moving ? hit.startMs : 0,
      ...(item.kind === "livePhoto" && {
        livePart: moving ? ("video" as const) : ("photo" as const),
      }),
    };
    if (replace && selected) {
      return void (await onEdit({ _tag: "Replace", id: selected.id, source }));
    }
    const ms = moving
      ? Math.min((hit.endMs || item.durationMs || 3000) - hit.startMs, 10_000)
      : 3000;
    const durationFrames = Math.max(
      1,
      Math.floor((ms * project.frameRate.numerator) / 1000 / project.frameRate.denominator),
    );
    await onEdit({
      _tag: "Insert",
      index: selected ? cut.video.indexOf(selected) + 1 : cut.video.length,
      clip: { ...source, id: ClipId.make(crypto.randomUUID()), durationFrames },
    });
  };
  return (
    <div className="flex flex-col gap-3">
      <TextField
        ariaLabel={fx.find}
        placeholder={fx.find}
        type="search"
        leadingIcon={<SearchIcon size={14} />}
        value={query}
        onValueChange={(text) => {
          setQuery(text);
          setHits(null);
          setMore(false);
          setOffset(0);
        }}
      />
      {!hits || !hits.length ? (
        <p role="status" className="text-sm text-secondary">
          {hits ? fx.noHits : t.common.loading}
        </p>
      ) : null}
      {hits?.map((hit, index) => (
        <div
          className="flex flex-col gap-2 rounded-md border border-border-subtle bg-card p-2"
          key={hit.item + "-" + index}
        >
          <div className="flex items-start gap-2">
            <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-xs">
              <ThumbnailImage src={thumbnailUrl(hit.item)} />
            </div>
            <div className="text-sm wrap-anywhere text-ink">
              {hit.summary}
              {hit.endMs > 0 ? (
                <p className="text-xs text-muted">
                  {formatDurationMs(hit.startMs)}–{formatDurationMs(hit.endMs)}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button disabled={disabled} size="sm" onClick={() => placeMoment(hit, false)}>
              {selected ? fx.insert : fx.append}
            </Button>
            {selected ? (
              <Button disabled={disabled} size="sm" onClick={() => placeMoment(hit, true)}>
                {fx.replace}
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      {more ? (
        <Button
          size="sm"
          onClick={() => {
            setMore(false);
            setOffset((n) => n + pageSize);
          }}
        >
          {fx.more}
        </Button>
      ) : null}
    </div>
  );
}
