import type { MediaAsset, MediaSource } from "@magpiecut/core";
import { assetIdOf } from "./asset-id.ts";
import type { PhotosItem, PhotosResource, ResourceRole } from "./helper-messages.ts";

const find = (item: PhotosItem, ...roles: ReadonlyArray<ResourceRole>) =>
  roles
    .map((role) => item.resources.find((resource) => resource.role === role))
    .find((resource) => resource !== undefined);

/** The files that make up one item: a picture, a video, or both for a Live Photo. */
type Parts = {
  readonly picture?: PhotosResource;
  readonly video?: PhotosResource;
};

/**
 * Picks the full-quality files of the version the user sees in Photos. Photos keeps an edited item
 * as the camera's file plus a finished one, and size, length and previews all describe the finished
 * one. Edits without a finished file, such as slow motion, leave only the camera's file.
 */
export const partsOf = (item: PhotosItem): Parts => {
  if (item.isVideo) {
    const video = find(item, "fullSizeVideo", "video");
    return video === undefined ? {} : { video };
  }
  const picture = find(item, "fullSizePhoto", "photo");
  const video = item.isLivePhoto ? find(item, "fullSizePairedVideo", "pairedVideo") : undefined;
  return {
    ...(picture === undefined ? null : { picture }),
    ...(video === undefined ? null : { video }),
  };
};

const kindOf = (item: PhotosItem, parts: Parts): MediaAsset["kind"] => {
  if (item.isVideo) {
    return "video";
  }
  // Without its video, a Live Photo is of no more use to a film than any other photo.
  return parts.video === undefined ? "photo" : "livePhoto";
};

const sourceOf = (item: PhotosItem): MediaSource => ({
  _tag: "Photos",
  ...(item.cloudIdentifier === undefined ? null : { cloudIdentifier: item.cloudIdentifier }),
  localIdentifier: item.localIdentifier,
});

export const photosItemToAsset = (item: PhotosItem): MediaAsset => {
  const parts = partsOf(item);
  const files = [parts.picture, parts.video].filter((part) => part !== undefined);
  const kind = kindOf(item, parts);
  const source = sourceOf(item);
  // The finished file of an edit has a technical name. The user knows the camera's.
  const original = find(item, item.isVideo ? "video" : "photo") ?? files[0];
  const durationMs = Math.round(item.durationSeconds * 1000);

  return {
    availability: files.length > 0 && files.every((file) => file.isLocal) ? "local" : "cloudOnly",
    ...(item.capturedAt === undefined ? null : { capturedAt: item.capturedAt }),
    ...(kind === "photo" || durationMs <= 0 ? null : { durationMs }),
    filename: original?.filename ?? "",
    height: item.height,
    id: assetIdOf(source),
    isFavorite: item.isFavorite,
    kind,
    ...(item.location === undefined ? null : { location: item.location }),
    source,
    width: item.width,
  };
};
