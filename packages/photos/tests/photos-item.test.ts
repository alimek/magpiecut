import { describe, expect, it } from "vite-plus/test";
import type { PhotosItem } from "../src/helper-messages.ts";
import { partsOf, photosItemToAsset } from "../src/photos-item.ts";

const item = (changes: Partial<PhotosItem>): PhotosItem => ({
  durationSeconds: 0,
  height: 3024,
  isFavorite: false,
  isLivePhoto: false,
  isVideo: false,
  localIdentifier: "LOCAL-1",
  requestedAs: [],
  resources: [{ filename: "IMG_0001.HEIC", isLocal: true, role: "photo" }],
  type: "asset",
  width: 4032,
  ...changes,
});

const livePhoto = item({
  durationSeconds: 2.8,
  isLivePhoto: true,
  resources: [
    { filename: "IMG_0002.HEIC", isLocal: true, role: "photo" },
    { filename: "IMG_0002.MOV", isLocal: true, role: "pairedVideo" },
  ],
});

const editedPhoto = item({
  resources: [
    { filename: "IMG_0003.HEIC", isLocal: false, role: "photo" },
    { filename: "FullSizeRender.jpg", isLocal: true, role: "fullSizePhoto" },
  ],
});

describe("turning an item from Photos into an asset", () => {
  it("gives videos and Live Photos a length, and still photos none", () => {
    const video = item({
      durationSeconds: 12.3456,
      isVideo: true,
      resources: [{ filename: "IMG_0004.MOV", isLocal: true, role: "video" }],
    });

    expect(photosItemToAsset(video)).toMatchObject({ durationMs: 12_346, kind: "video" });
    expect(photosItemToAsset(livePhoto)).toMatchObject({ durationMs: 2800, kind: "livePhoto" });
    expect(photosItemToAsset(item({}))).not.toHaveProperty("durationMs");
  });

  it("treats a Live Photo whose video is lost as a still photo", () => {
    const still = photosItemToAsset({ ...livePhoto, resources: livePhoto.resources.slice(0, 1) });

    expect(still.kind).toBe("photo");
    expect(still).not.toHaveProperty("durationMs");
  });

  it("needs both files of a Live Photo on this Mac to call it local", () => {
    const [picture, video] = livePhoto.resources;
    const resources = [picture!, { ...video!, isLocal: false }];

    expect(photosItemToAsset(livePhoto).availability).toBe("local");
    expect(photosItemToAsset({ ...livePhoto, resources }).availability).toBe("cloudOnly");
  });

  it("uses the edited version of a photo under the name the user knows", () => {
    expect(partsOf(editedPhoto).picture?.role).toBe("fullSizePhoto");
    expect(photosItemToAsset(editedPhoto)).toMatchObject({
      availability: "local",
      filename: "IMG_0003.HEIC",
    });
  });

  it("uses the camera's file when Photos keeps no file of the edit, as with slow motion", () => {
    const slowMotion = item({
      isVideo: true,
      resources: [{ filename: "IMG_0005.MOV", isLocal: true, role: "video" }],
    });

    expect(partsOf(slowMotion).video?.role).toBe("video");
  });
});
