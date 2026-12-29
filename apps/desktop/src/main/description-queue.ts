import { requestSize, toolFailureReason } from "@magpiecut/ai";
import type { FootageNotDescribed, ToolFailed, ToolTimedOut } from "@magpiecut/ai";
import type { AssetId, DescribingOptions, LibraryEntry, PauseReason } from "@magpiecut/core";

/** How many requests the queue prepares at once. A model on this Mac answers them one by one. */
export const requestsAtOnce = (options: DescribingOptions) => (options.tool === "own" ? 2 : 10);
// Videos take longest. Photos keep most of the places, so a few long videos can't hold them up.
const videosBesidePhotos = 3;

type Waiting = (
  media: "photo" | "video",
  limit: number,
  afterId: AssetId | undefined,
) => ReadonlyArray<LibraryEntry>;

/**
 * Hands out one request at a time: photos together, or one video. It goes through the library
 * once, so an item that stays waiting can't come back in the same pass.
 */
export function descriptionRequests(waiting: Waiting) {
  const after: { photo?: AssetId; video?: AssetId } = {};
  let videos = 0;
  const take = (media: "photo" | "video", options: DescribingOptions) => {
    const limit = media === "video" ? 1 : requestSize(options.quality, options.tool === "own");
    const items = waiting(media, limit, after[media]).map(({ item }) => item);
    const last = items.at(-1);
    if (!last) {
      return undefined;
    }
    after[media] = last.id;
    if (media === "video") {
      videos++;
    }
    return {
      options,
      ids: items.map(({ id }) => id),
      // A cloud item is waiting only after its individual approval.
      downloads: new Set(
        items.flatMap((item) => (item.availability === "cloudOnly" ? [item.id] : [])),
      ),
      finish: () => {
        if (media === "video") {
          videos--;
        }
      },
    };
  };
  return (options: DescribingOptions) =>
    (videos < Math.min(videosBesidePhotos, requestsAtOnce(options) - 1)
      ? take("video", options)
      : undefined) ??
    take("photo", options) ??
    take("video", options);
}
export type DescriptionRequest = NonNullable<ReturnType<ReturnType<typeof descriptionRequests>>>;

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
