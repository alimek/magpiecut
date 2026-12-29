import { toolFailureReason } from "@magpiecut/ai";
import type { FootageNotDescribed, ToolFailed, ToolTimedOut } from "@magpiecut/ai";
import type { AssetId, DescribingOptions, LibraryEntry, PauseReason } from "@magpiecut/core";

// Match describeFootage: own models have a context limit and get one item per request.
const requestSize = (options: DescribingOptions) =>
  options.quality === "high" || options.tool === "own" ? 1 : 4;
const concurrent = 2;
export const runLimit = (options: DescribingOptions) => concurrent * requestSize(options);

/** One snapshot of the queue settings per run. A change interrupts it before the next snapshot. */
export function descriptionRun(options: DescribingOptions, entries: ReadonlyArray<LibraryEntry>) {
  const items: Array<LibraryEntry["item"]> = [];
  let requests = 0;
  let room = 0;
  for (const { item, status } of entries) {
    if (status !== "waiting") {
      continue;
    }
    const single = item.kind === "video";
    if (single || room === 0) {
      if (requests === concurrent) {
        break;
      }
      requests++;
      room = single ? 1 : requestSize(options);
    }
    items.push(item);
    room--;
  }
  return {
    options,
    ids: items.map((item) => item.id),
    // A cloud item is waiting only after its individual approval.
    downloads: new Set(
      items.flatMap((item) => (item.availability === "cloudOnly" ? [item.id] : [])),
    ),
  };
}

type Recovery = {
  failed: ReadonlyArray<AssetId>;
  retry: ReadonlyArray<AssetId>;
  pause: PauseReason | null;
  consecutive: number;
};

export function recoverRun(
  error: FootageNotDescribed | ToolFailed | ToolTimedOut,
  unfinished: ReadonlyArray<AssetId>,
  isolated: boolean,
  consecutive: number,
): Recovery {
  const none: Recovery = { failed: [], retry: [], pause: null, consecutive: 0 };
  if (error._tag === "FootageNotDescribed") {
    const missing = new Set(error.items.map((item) => item.assetId));
    return { ...none, failed: unfinished.filter((id) => missing.has(id)) };
  }
  const reason =
    toolFailureReason(error.message) ??
    (/\bENOENT\b|command not found/iu.test(error.message) ? "missing" : null);
  if (reason) {
    return { ...none, pause: reason };
  }
  if (!isolated) {
    return { ...none, retry: unfinished, consecutive };
  }
  // A bad file must not strand the whole library, but don't keep calling a broken tool.
  return {
    ...none,
    failed: unfinished,
    consecutive: consecutive + 1,
    pause: consecutive + 1 >= 3 ? "failed" : null,
  };
}
