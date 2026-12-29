import { FrameRate } from "@magpiecut/core";
import { Schema } from "effect";

const Identifiers = Schema.Struct({
  cloudIdentifier: Schema.optionalKey(Schema.String),
  localIdentifier: Schema.String,
});

const Place = Schema.Struct({ latitude: Schema.Finite, longitude: Schema.Finite });

const ResourceRole = Schema.Literals([
  "photo",
  "video",
  "pairedVideo",
  "fullSizePhoto",
  "fullSizeVideo",
  "fullSizePairedVideo",
]);
export type ResourceRole = typeof ResourceRole.Type;

const PhotosResource = Schema.Struct({
  filename: Schema.String,
  isLocal: Schema.Boolean,
  role: ResourceRole,
});
export type PhotosResource = typeof PhotosResource.Type;

const AccessMessage = Schema.Struct({
  access: Schema.Literals(["granted", "limited", "denied", "notDetermined"]),
  type: Schema.Literal("access"),
});

const AlbumMessage = Schema.Struct({
  assetCount: Schema.Int,
  cover: Schema.optionalKey(Identifiers),
  id: Schema.String,
  title: Schema.String,
  type: Schema.Literal("album"),
});

export const PhotoContext = Schema.Struct({
  albums: Schema.Array(Schema.String),
  caption: Schema.optionalKey(Schema.String),
  keywords: Schema.optionalKey(Schema.Array(Schema.String)),
});
export type PhotoContext = typeof PhotoContext.Type;

const AssetMessage = Schema.Struct({
  context: Schema.optionalKey(PhotoContext),
  ...Identifiers.fields,
  capturedAt: Schema.optionalKey(Schema.String),
  durationSeconds: Schema.Finite,
  height: Schema.Int,
  isFavorite: Schema.Boolean,
  isLivePhoto: Schema.Boolean,
  isVideo: Schema.Boolean,
  location: Schema.optionalKey(Place),
  /** Which of the identifiers we asked for led to this item. */
  requestedAs: Schema.Array(Schema.String),
  resources: Schema.Array(PhotosResource),
  type: Schema.Literal("asset"),
  width: Schema.Int,
});
/** An item as Photos describes it, before it becomes a `MediaAsset`. */
export type PhotosItem = typeof AssetMessage.Type;

/** Photos can give some picture of this item without a download. */
const HasPictureMessage = Schema.Struct({
  localIdentifier: Schema.String,
  type: Schema.Literal("hasPicture"),
});

const ProgressMessage = Schema.Struct({
  fraction: Schema.Finite,
  type: Schema.Literal("progress"),
});

const SampleMessage = Schema.Struct({
  type: Schema.Literal("sample"),
  sheets: Schema.Array(Schema.Array(Schema.Int)),
  changes: Schema.Array(Schema.Int),
  hasAudio: Schema.Boolean,
  audioLeadMs: Schema.Int,
  framesPerSecond: Schema.optionalKey(Schema.Finite),
});

const ImageMessage = Schema.Struct({
  atMs: Schema.optionalKey(Schema.Int),
  framesPerSecond: Schema.optionalKey(Schema.Finite),
  height: Schema.Int,
  path: Schema.String,
  type: Schema.Literal("image"),
  width: Schema.Int,
});

const PictureMessage = Schema.Struct({
  cameraTime: Schema.optionalKey(Schema.String),
  capturedAt: Schema.optionalKey(Schema.String),
  height: Schema.Int,
  location: Schema.optionalKey(Place),
  path: Schema.String,
  type: Schema.Literal("picture"),
  width: Schema.Int,
});
export type PictureFile = typeof PictureMessage.Type;

const VideoMessage = Schema.Struct({
  capturedAt: Schema.optionalKey(Schema.String),
  durationMs: Schema.Int.check(Schema.isGreaterThan(0)),
  frameRate: Schema.optionalKey(FrameRate),
  hasAudio: Schema.Boolean,
  height: Schema.Int,
  path: Schema.String,
  type: Schema.Literal("video"),
  width: Schema.Int,
});
export type VideoFile = typeof VideoMessage.Type;

const NotVideoMessage = Schema.Struct({
  path: Schema.String,
  reason: Schema.String,
  type: Schema.Literal("notVideo"),
});

const NotPictureMessage = Schema.Struct({
  path: Schema.String,
  type: Schema.Literal("notPicture"),
});

const ErrorMessage = Schema.Struct({
  code: Schema.Literals([
    "accessDenied",
    "albumNotFound",
    "assetNotFound",
    "downloadFailed",
    "invalidArguments",
    "notOnThisMac",
    "unexpected",
    "unreadable",
    "writeFailed",
  ]),
  message: Schema.String,
  type: Schema.Literal("error"),
});
export type HelperProblem = typeof ErrorMessage.Type;

/** One line of the helper's output. Mirrors `Output.swift`. */
export const HelperMessage = Schema.fromJsonString(
  Schema.Union([
    Schema.Struct({ type: Schema.Literal("change") }),
    Schema.Struct({ type: Schema.Literal("file"), path: Schema.String, stamp: Schema.String }),
    Schema.Struct({
      type: Schema.Literal("place"),
      name: Schema.String,
      timeZone: Schema.optionalKey(Schema.String),
    }),
    AccessMessage,
    AlbumMessage,
    AssetMessage,
    HasPictureMessage,
    ProgressMessage,
    ImageMessage,
    SampleMessage,
    PictureMessage,
    NotPictureMessage,
    VideoMessage,
    NotVideoMessage,
    ErrorMessage,
  ]),
);
export type HelperMessage = typeof HelperMessage.Type;
