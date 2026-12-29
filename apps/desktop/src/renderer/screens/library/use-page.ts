import type {
  DesktopApi,
  DesktopError,
  LibraryEntry,
  LibraryHit,
  LibraryPage,
} from "@magpiecut/core";
import { useCallback, useEffect, useState } from "react";

export type Card = LibraryEntry & { readonly hit?: LibraryHit };
export type Filter = "all" | "video" | "photo" | "waiting" | "cloud" | "failed";

type Page = {
  key: string;
  offset: number;
  cards: ReadonlyArray<Card | undefined>;
};

// Fetch the pages touching the viewport, including the spare rows LazyGrid draws.
const size = 80;
export function usePage(
  api: DesktopApi,
  sourceId: string | undefined,
  filter: Filter,
  text: string,
  revision: number,
  onError: (error: DesktopError) => void,
) {
  const key = JSON.stringify([sourceId, filter, text]);
  const [range, setRange] = useState({ key, first: 0, last: 0 });
  const [page, setPage] = useState<Page>();
  const [hits, setHits] = useState({ key, moments: 0, files: 0 });
  const [counts, setCounts] = useState<Awaited<ReturnType<DesktopApi["libraryCounts"]>>>();
  const onRangeChange = useCallback(
    (start: number, end: number) => {
      const first = Math.floor(start / size);
      const last = Math.floor(end / size);
      setRange((old) =>
        old.key === key && old.first === first && old.last === last ? old : { first, last, key },
      );
    },
    [key],
  );
  const offset = range.key === key ? range.first * size : 0;
  const limit = range.key === key ? Math.min(200, (range.last - range.first + 1) * size) : size;
  useEffect(() => {
    let active = true;
    const source = sourceId ? { sourceId } : {};
    if (text) {
      void api.countMatches({ ...source, text }).then((reply) => {
        if (!active) {
          return;
        }
        if (reply._tag === "Ok") {
          setHits({ key, ...reply.value });
        } else {
          onError(reply.error);
        }
      });
    } else if (sourceId) {
      void api.libraryCounts(source).then((reply) => {
        if (!active) {
          return;
        }
        setCounts(reply);
        if (reply._tag === "Error") {
          onError(reply.error);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [api, key, onError, sourceId, text, revision]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const scope = { ...(sourceId && { sourceId }), limit, offset };
      if (text) {
        const result = await api.search({ ...scope, text });
        if (!active) {
          return;
        }
        if (result._tag === "Error") {
          onError(result.error);
          return;
        }
        const assets = await api.getAssets([...new Set(result.value.map((hit) => hit.item))]);
        if (!active) {
          return;
        }
        if (assets._tag === "Error") {
          onError(assets.error);
          return;
        }
        const byId = new Map(assets.value.map((item) => [item.id, item]));
        const cards = result.value.map((hit): Card | undefined => {
          const item = byId.get(hit.item);
          return item && { item, hit, status: "done", summary: hit.summary };
        });
        setPage({ key, offset, cards });
      } else {
        const selection: LibraryPage =
          filter === "all"
            ? {}
            : filter === "photo" || filter === "video"
              ? { media: filter }
              : { status: filter };
        const result = await api.listLibrary({ ...scope, ...selection });
        if (!active) {
          return;
        }
        if (result._tag === "Error") {
          onError(result.error);
          return;
        }
        setPage({ key, offset, cards: result.value });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [api, key, filter, sourceId, limit, offset, text, onError, revision]);
  const cardAt = (index: number) =>
    page?.key === key ? page.cards[index - page.offset] : undefined;
  return {
    key,
    cardAt,
    onRangeChange,
    hits: hits.key === key ? hits : null,
    counts: sourceId && counts?._tag === "Ok" ? counts.value : null,
  };
}
