import {
  AlbumId,
  AssetId,
  ClipId,
  CutId,
  ProjectId,
  editCut as applyCoreCutEdit,
} from "@magpiecut/core";
import type {
  Album,
  AssetDescription,
  Brief,
  Cut,
  CutEdit,
  MediaAsset,
  Project,
  ResolvedMedia,
} from "@magpiecut/core";
import { Result, Schema } from "effect";
import type {
  DescriptionQuality,
  DesktopError,
  ExportInfo,
  ExportOptions,
  FootageItem,
  JobEvent,
  JobId,
  JobKind,
  Language,
  PhotosAccess,
  Preview,
  RendererDesktopApi,
  Reply,
  ToolId,
  ToolRole,
  Tools,
  VoiceCorrection,
  VoiceOption,
  VoiceProblem,
} from "../api/contract.ts";
import { createScenicSvgUrl } from "./artwork.ts";
import type { ArtVariant } from "./artwork.ts";

export type DevScenarioId =
  | "default"
  | "emptyLibrary"
  | "noPhotosAccess"
  | "limitedPhotosAccess"
  | "noAiTool"
  | "oneAiTool"
  | "damagedProjects"
  | "cloudOnlyAndVoiceWarning"
  | "failNextJob"
  | "slowWork";

export interface DevMockController {
  readonly api: RendererDesktopApi;
  readonly getScenario: () => DevScenarioId;
  readonly setScenario: (scenario: DevScenarioId) => void;
  readonly getThumbnailUrl: (assetId: string) => string;
}

const ok = <T>(value: T): Reply<T> => ({ _tag: "Ok", value });
const err = (error: DesktopError): Reply<never> => ({ _tag: "Error", error });

const asAssetId = Schema.decodeUnknownSync(AssetId);
const asAlbumId = Schema.decodeUnknownSync(AlbumId);
const asProjectId = Schema.decodeUnknownSync(ProjectId);
const asCutId = Schema.decodeUnknownSync(CutId);
const asClipId = Schema.decodeUnknownSync(ClipId);

interface SeedAsset {
  readonly item: FootageItem;
  readonly albumId: AlbumId | null;
  readonly art: ArtVariant;
  readonly seed: number;
  readonly description?: AssetDescription;
}

const FPS = { numerator: 25, denominator: 1 } as const;

function mk(
  id: string,
  albumId: string | null,
  filename: string,
  kind: "video" | "photo" | "livePhoto",
  source: "Photos" | "Disk",
  availability: "local" | "cloudOnly",
  durationMs: number | undefined,
  art: ArtVariant,
  seed: number,
  desc?: {
    summary: string;
    details: string;
    moments: ReadonlyArray<{
      startMs: number;
      endMs: number;
      summary: string;
      quality: "strong" | "good" | "skip";
    }>;
  },
): SeedAsset {
  return {
    item: {
      id: asAssetId(id),
      filename,
      kind,
      source,
      availability,
      ...(durationMs !== undefined ? { durationMs } : null),
      width: 1920,
      height: 1080,
      isFavorite: seed % 3 === 0,
      capturedAt: `2026-06-${String(12 + (seed % 5)).padStart(2, "0")}T19:${String(10 + ((seed * 7) % 48)).padStart(2, "0")}:00Z`,
      location: { latitude: 67.93, longitude: 13.08 },
    },
    albumId: albumId ? asAlbumId(albumId) : null,
    art,
    seed,
    ...(desc
      ? {
          description: {
            assetId: asAssetId(id),
            describedAt: "2026-06-20T10:00:00Z",
            summary: desc.summary,
            details: desc.details,
            inputQuality: "preview",
            model: "claude-sonnet-4",
            moments: [...desc.moments],
          },
        }
      : null),
  };
}

function buildSeedAssets(): ReadonlyArray<SeedAsset> {
  return [
    mk("asset-drone-coast", null, "DRONE_0041.MP4", "video", "Disk", "local", 38_000, "road", 1, {
      summary: "Slow drone sweep along the winding coast road",
      details: "Wide aerial view following the road beside steep cliffs and dark blue water.",
      moments: [
        { startMs: 2000, endMs: 14_000, summary: "Smooth glide over bridge", quality: "strong" },
        { startMs: 18_000, endMs: 30_000, summary: "Turn toward bay", quality: "good" },
      ],
    }),
    mk(
      "asset-red-cabins",
      "album-harbor",
      "CLIP_2056.MOV",
      "video",
      "Photos",
      "cloudOnly",
      21_000,
      "harbor",
      2,
      {
        summary: "Red fishing cabins on stilts over calm harbor water",
        details: "Steady handheld framing with crisp reflections and quiet harbor ambience.",
        moments: [
          { startMs: 1000, endMs: 12_000, summary: "Calm reflection in water", quality: "strong" },
          { startMs: 13_000, endMs: 20_000, summary: "Slight pan to dock", quality: "good" },
        ],
      },
    ),
    mk(
      "asset-mountain-road",
      "album-road",
      "CLIP_2062.MOV",
      "video",
      "Photos",
      "local",
      72_000,
      "road",
      3,
      {
        summary: "Driving a mountain pass through the windshield",
        details: "Snow-dusted peaks ahead with soft overcast light and steady forward motion.",
        moments: [
          {
            startMs: 4000,
            endMs: 18_000,
            summary: "Straight stretch toward peaks",
            quality: "strong",
          },
          { startMs: 42_000, endMs: 56_000, summary: "Curve around cliffside", quality: "good" },
        ],
      },
    ),
    mk(
      "asset-ridge-jacket",
      "album-trail",
      "CLIP_2117.MOV",
      "video",
      "Photos",
      "cloudOnly",
      44_000,
      "ridge",
      4,
      {
        summary: "Hiker in yellow jacket standing on the ridge overlooking the fjord",
        details: "Wide shot from behind. Wind audible, nobody speaks. Soft cloud light.",
        moments: [
          {
            startMs: 3000,
            endMs: 13_000,
            summary: "Stands still as clouds part",
            quality: "strong",
          },
          {
            startMs: 21_000,
            endMs: 28_000,
            summary: "Turns head slightly toward camera",
            quality: "good",
          },
          {
            startMs: 36_000,
            endMs: 44_000,
            summary: "Camera bumped while stepping",
            quality: "skip",
          },
        ],
      },
    ),
    mk(
      "asset-wet-boots",
      "album-trail",
      "CLIP_2120.MOV",
      "video",
      "Photos",
      "local",
      16_000,
      "ridge",
      5,
      {
        summary: "Close-up of hiking boots stepping across wet granite",
        details: "Low-angle detail shot showing texture of rock and puddles.",
        moments: [
          { startMs: 1000, endMs: 9000, summary: "Steady step onto ridge", quality: "strong" },
        ],
      },
    ),
    mk(
      "asset-steaming-mug",
      "album-camp",
      "CLIP_2138.HEIC",
      "livePhoto",
      "Photos",
      "local",
      3000,
      "campfire",
      6,
      {
        summary: "Steaming enamel mug held outside the tent at sunset",
        details: "Warm evening rim light with soft steam rising against the valley.",
        moments: [
          { startMs: 0, endMs: 3000, summary: "Steam curling in golden light", quality: "strong" },
        ],
      },
    ),
    mk(
      "asset-beach-waves",
      "album-road",
      "CLIP_2151.MOV",
      "video",
      "Photos",
      "cloudOnly",
      52_000,
      "beach",
      7,
      {
        summary: "Waves rolling onto an empty white-sand beach with peaks behind",
        details: "Wide tripod framing with rhythmic surf and bright horizon.",
        moments: [
          {
            startMs: 5000,
            endMs: 19_000,
            summary: "Clean wave breaks smoothly",
            quality: "strong",
          },
          { startMs: 30_000, endMs: 40_000, summary: "Foam receding", quality: "good" },
        ],
      },
    ),
    mk(
      "asset-seagull-harbor",
      "album-harbor",
      "CLIP_2164.MOV",
      "video",
      "Photos",
      "local",
      9000,
      "harbor",
      8,
      {
        summary: "Seagull gliding low across the harbor",
        details: "Crisp tracking shot with fishing boats out of focus below.",
        moments: [
          { startMs: 1000, endMs: 7000, summary: "Wings level in frame", quality: "strong" },
        ],
      },
    ),
    mk(
      "asset-campfire-dusk",
      "album-camp",
      "CLIP_2190.MOV",
      "video",
      "Photos",
      "cloudOnly",
      94_000,
      "campfire",
      9,
      {
        summary: "Two travelers laughing beside a crackling campfire at dusk",
        details: "Warm firelight against deep twilight blue sky.",
        moments: [
          {
            startMs: 10_000,
            endMs: 28_000,
            summary: "Warm glow and sparks rising",
            quality: "strong",
          },
          { startMs: 52_000, endMs: 70_000, summary: "Quiet moment by embers", quality: "good" },
        ],
      },
    ),
    mk(
      "asset-dried-cod",
      "album-harbor",
      "CLIP_2203.HEIC",
      "photo",
      "Photos",
      "local",
      undefined,
      "harbor",
      10,
      {
        summary: "Wooden drying racks lined up near the pier",
        details: "Still photograph with crisp coastal textures and slate sky.",
        moments: [],
      },
    ),
    mk(
      "asset-boat-dawn",
      "album-harbor",
      "CLIP_2218.MOV",
      "video",
      "Photos",
      "cloudOnly",
      27_000,
      "fjord",
      11,
      {
        summary: "Small fishing boat leaving harbor at dawn",
        details: "Golden sunrise reflecting across ripples as the boat crosses frame.",
        moments: [
          {
            startMs: 3000,
            endMs: 16_000,
            summary: "Boat silhouette in sun path",
            quality: "strong",
          },
        ],
      },
    ),
    mk(
      "asset-aurora-peaks",
      "album-camp",
      "CLIP_2240.MOV",
      "video",
      "Photos",
      "cloudOnly",
      41_000,
      "aurora",
      12,
      {
        summary: "Green northern lights rippling above dark peaks, locked tripod",
        details: "Clean time-lapse style motion with starry sky and sharp mountain ridge.",
        moments: [
          {
            startMs: 2000,
            endMs: 26_000,
            summary: "Bright green ribbon overhead",
            quality: "strong",
          },
        ],
      },
    ),
    mk(
      "asset-fjord-overlook",
      "album-trail",
      "CLIP_2251.MOV",
      "video",
      "Photos",
      "local",
      33_000,
      "fjord",
      13,
      {
        summary: "Wide panorama of the fjord from the upper saddle",
        details: "Slow pan from snowfields down to tiny harbor roofs.",
        moments: [
          { startMs: 4000, endMs: 20_000, summary: "Smooth reveal of the bay", quality: "strong" },
        ],
      },
    ),
    mk(
      "asset-blurry-pocket",
      "album-road",
      "CLIP_2259.MOV",
      "video",
      "Photos",
      "local",
      8000,
      "road",
      14,
      {
        summary: "Accidental shaky clip pointing at the car floor",
        details: "Out of focus and heavily shaken; better skipped.",
        moments: [{ startMs: 0, endMs: 8000, summary: "Shaky and out of focus", quality: "skip" }],
      },
    ),
    // Undescribed items so the user can experience describing new files
    mk(
      "asset-undesc-1",
      "album-road",
      "CLIP_2264.MOV",
      "video",
      "Photos",
      "cloudOnly",
      19_000,
      "road",
      15,
    ),
    mk(
      "asset-undesc-2",
      "album-trail",
      "CLIP_2271.HEIC",
      "photo",
      "Photos",
      "local",
      undefined,
      "ridge",
      16,
    ),
    mk(
      "asset-undesc-3",
      "album-camp",
      "CLIP_2280.MOV",
      "video",
      "Photos",
      "cloudOnly",
      24_000,
      "campfire",
      17,
    ),
    mk(
      "asset-other-lake",
      "album-lakes",
      "LAKE_0104.MOV",
      "video",
      "Photos",
      "local",
      31_000,
      "beach",
      18,
    ),
    mk(
      "asset-other-winter",
      "album-winter",
      "SNOW_0312.MOV",
      "video",
      "Photos",
      "local",
      28_000,
      "aurora",
      19,
    ),
  ];
}

function buildCutV1(): Cut {
  return {
    id: asCutId("cut-v1"),
    version: 1,
    createdAt: "2026-06-20T12:00:00Z",
    instruction:
      "Start with the coast road, then the hike, and finish with the campfire and aurora. Calm first-person voice-over.",
    scenes: [
      {
        id: asClipId("sc-road"),
        startFrame: 0,
        durationFrames: 450,
        name: "Road",
        note: "Drone, windshield, and beach.",
      },
      {
        id: asClipId("sc-harbor"),
        startFrame: 450,
        durationFrames: 400,
        name: "Harbor",
        note: "Red cabins, seagull, and racks.",
      },
      {
        id: asClipId("sc-hike"),
        startFrame: 850,
        durationFrames: 600,
        name: "Hike",
        note: "Voice-over goes quiet on the ridge.",
      },
      {
        id: asClipId("sc-camp"),
        startFrame: 1450,
        durationFrames: 450,
        name: "Camp",
        note: "Steaming mug and campfire.",
      },
      {
        id: asClipId("sc-aurora"),
        startFrame: 1900,
        durationFrames: 350,
        name: "Aurora",
        note: "Long final shot, music only.",
      },
    ],
    video: [
      {
        id: asClipId("v-1"),
        startFrame: 0,
        durationFrames: 175,
        assetId: asAssetId("asset-drone-coast"),
        label: "Road",
        sourceInMs: 2000,
      },
      {
        id: asClipId("v-2"),
        startFrame: 175,
        durationFrames: 150,
        assetId: asAssetId("asset-mountain-road"),
        label: "Car",
        sourceInMs: 4000,
      },
      {
        id: asClipId("v-3"),
        startFrame: 325,
        durationFrames: 125,
        assetId: asAssetId("asset-beach-waves"),
        label: "Beach",
        sourceInMs: 5000,
      },
      {
        id: asClipId("v-4"),
        startFrame: 450,
        durationFrames: 175,
        assetId: asAssetId("asset-red-cabins"),
        label: "Cabins",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-5"),
        startFrame: 625,
        durationFrames: 115,
        assetId: asAssetId("asset-seagull-harbor"),
        label: "Seagull",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-6"),
        startFrame: 740,
        durationFrames: 110,
        assetId: asAssetId("asset-dried-cod"),
        label: "Pier",
        sourceInMs: 0,
      },
      {
        id: asClipId("v-7"),
        startFrame: 850,
        durationFrames: 125,
        assetId: asAssetId("asset-wet-boots"),
        label: "Boots",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-8"),
        startFrame: 975,
        durationFrames: 250,
        assetId: asAssetId("asset-ridge-jacket"),
        label: "On the ridge",
        sourceInMs: 3000,
      },
      {
        id: asClipId("v-9"),
        startFrame: 1225,
        durationFrames: 225,
        assetId: asAssetId("asset-fjord-overlook"),
        label: "Fjord above",
        sourceInMs: 4000,
      },
      {
        id: asClipId("v-10"),
        startFrame: 1450,
        durationFrames: 200,
        assetId: asAssetId("asset-steaming-mug"),
        label: "Mug",
        sourceInMs: 0,
      },
      {
        id: asClipId("v-11"),
        startFrame: 1650,
        durationFrames: 250,
        assetId: asAssetId("asset-campfire-dusk"),
        label: "Campfire",
        sourceInMs: 10_000,
      },
      {
        id: asClipId("v-12"),
        startFrame: 1900,
        durationFrames: 350,
        assetId: asAssetId("asset-aurora-peaks"),
        label: "Aurora",
        sourceInMs: 2000,
      },
    ],
    titles: [
      {
        id: asClipId("t-1"),
        startFrame: 35,
        durationFrames: 110,
        style: "opening",
        text: "North Coast 2026",
      },
      {
        id: asClipId("t-2"),
        startFrame: 950,
        durationFrames: 260,
        style: "subtitle",
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("t-3"),
        startFrame: 2050,
        durationFrames: 160,
        style: "closing",
        text: "Credits",
      },
    ],
    graphics: [
      {
        id: asClipId("g-1"),
        startFrame: 450,
        durationFrames: 160,
        path: "graphics/route-map.svg",
        label: "Route map",
      },
    ],
    voice: [
      {
        id: asClipId("vo-1"),
        startFrame: 100,
        durationFrames: 200,
        path: "voice/line-1.m4a",
        text: "We left early while the road was still empty.",
      },
      {
        id: asClipId("vo-2"),
        startFrame: 470,
        durationFrames: 210,
        path: "voice/line-2.m4a",
        text: "Down at the harbor the water lay like glass.",
      },
      {
        id: asClipId("vo-3"),
        startFrame: 950,
        durationFrames: 140,
        path: "voice/line-3.m4a",
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("vo-4"),
        startFrame: 1500,
        durationFrames: 180,
        path: "voice/line-4.m4a",
        text: "By dusk the fire warmed our hands.",
      },
      {
        id: asClipId("vo-5"),
        startFrame: 1720,
        durationFrames: 190,
        path: "voice/line-5.m4a",
        text: "Then the sky turned green above the peaks.",
      },
    ],
    voiceScript: [
      {
        id: asClipId("vo-1"),
        startFrame: 100,
        durationFrames: 200,
        text: "We left early while the road was still empty.",
      },
      {
        id: asClipId("vo-2"),
        startFrame: 470,
        durationFrames: 210,
        text: "Down at the harbor the water lay like glass.",
      },
      {
        id: asClipId("vo-3"),
        startFrame: 950,
        durationFrames: 140,
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("vo-4"),
        startFrame: 1500,
        durationFrames: 180,
        text: "By dusk the fire warmed our hands.",
      },
      {
        id: asClipId("vo-5"),
        startFrame: 1720,
        durationFrames: 190,
        text: "Then the sky turned green above the peaks.",
      },
    ],
    music: [
      {
        id: asClipId("m-1"),
        startFrame: 0,
        durationFrames: 2250,
        path: "music/folk-guitar.m4a",
        gainDb: -12,
        title: "Acoustic folk guitar, 112 BPM",
      },
    ],
    musicBrief: {
      description: "Warm acoustic guitar, gentle coastal travel mood",
      tempoBpm: 112,
    },
  };
}

function buildCutV2(withVoiceOverflow = false): Cut {
  const closingVoiceDuration = withVoiceOverflow ? 420 : 190;
  return {
    id: asCutId("cut-v2"),
    version: 2,
    createdAt: "2026-06-20T12:14:00Z",
    instruction: "Shorten the opening and switch to calmer music",
    scenes: [
      {
        id: asClipId("sc-road"),
        startFrame: 0,
        durationFrames: 225,
        name: "Road",
        note: "Shorter opening, beach removed.",
      },
      {
        id: asClipId("sc-harbor"),
        startFrame: 225,
        durationFrames: 400,
        name: "Harbor",
        note: "Red cabins, seagull, and racks.",
      },
      {
        id: asClipId("sc-hike"),
        startFrame: 625,
        durationFrames: 600,
        name: "Hike",
        note: "Voice-over goes quiet on the ridge.",
      },
      {
        id: asClipId("sc-camp"),
        startFrame: 1225,
        durationFrames: 450,
        name: "Camp",
        note: "Steaming mug and campfire.",
      },
      {
        id: asClipId("sc-aurora"),
        startFrame: 1675,
        durationFrames: 350,
        name: "Aurora",
        note: "Long final shot, music only.",
      },
    ],
    video: [
      {
        id: asClipId("v-1"),
        startFrame: 0,
        durationFrames: 120,
        assetId: asAssetId("asset-drone-coast"),
        label: "Road",
        sourceInMs: 2000,
      },
      {
        id: asClipId("v-2"),
        startFrame: 120,
        durationFrames: 105,
        assetId: asAssetId("asset-mountain-road"),
        label: "Car",
        sourceInMs: 4000,
      },
      {
        id: asClipId("v-4"),
        startFrame: 225,
        durationFrames: 175,
        assetId: asAssetId("asset-red-cabins"),
        label: "Cabins",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-5"),
        startFrame: 400,
        durationFrames: 115,
        assetId: asAssetId("asset-seagull-harbor"),
        label: "Seagull",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-6"),
        startFrame: 515,
        durationFrames: 110,
        assetId: asAssetId("asset-dried-cod"),
        label: "Pier",
        sourceInMs: 0,
      },
      {
        id: asClipId("v-7"),
        startFrame: 625,
        durationFrames: 125,
        assetId: asAssetId("asset-wet-boots"),
        label: "Boots",
        sourceInMs: 1000,
      },
      {
        id: asClipId("v-8"),
        startFrame: 750,
        durationFrames: 250,
        assetId: asAssetId("asset-ridge-jacket"),
        label: "On the ridge",
        sourceInMs: 3000,
      },
      {
        id: asClipId("v-9"),
        startFrame: 1000,
        durationFrames: 225,
        assetId: asAssetId("asset-fjord-overlook"),
        label: "Fjord above",
        sourceInMs: 4000,
      },
      {
        id: asClipId("v-10"),
        startFrame: 1225,
        durationFrames: 200,
        assetId: asAssetId("asset-steaming-mug"),
        label: "Mug",
        sourceInMs: 0,
      },
      {
        id: asClipId("v-11"),
        startFrame: 1425,
        durationFrames: 250,
        assetId: asAssetId("asset-campfire-dusk"),
        label: "Campfire",
        sourceInMs: 10_000,
      },
      {
        id: asClipId("v-12"),
        startFrame: 1675,
        durationFrames: 350,
        assetId: asAssetId("asset-aurora-peaks"),
        label: "Aurora",
        sourceInMs: 2000,
      },
    ],
    titles: [
      {
        id: asClipId("t-1"),
        startFrame: 25,
        durationFrames: 95,
        style: "opening",
        text: "North Coast 2026",
      },
      {
        id: asClipId("t-2"),
        startFrame: 725,
        durationFrames: 260,
        style: "subtitle",
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("t-3"),
        startFrame: 1840,
        durationFrames: 160,
        style: "closing",
        text: "Credits",
      },
    ],
    graphics: [
      {
        id: asClipId("g-1"),
        startFrame: 225,
        durationFrames: 160,
        path: "graphics/route-map.svg",
        label: "Route map",
      },
    ],
    voice: [
      {
        id: asClipId("vo-1"),
        startFrame: 50,
        durationFrames: 175,
        path: "voice/line-1.m4a",
        text: "We left early while the road was still empty.",
      },
      {
        id: asClipId("vo-2"),
        startFrame: 245,
        durationFrames: 210,
        path: "voice/line-2.m4a",
        text: "Down at the harbor the water lay like glass.",
      },
      {
        id: asClipId("vo-3"),
        startFrame: 725,
        durationFrames: 140,
        path: "voice/line-3.m4a",
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("vo-4"),
        startFrame: 1275,
        durationFrames: 180,
        path: "voice/line-4.m4a",
        text: "By dusk the fire warmed our hands.",
      },
      {
        id: asClipId("vo-5"),
        startFrame: 1700,
        durationFrames: closingVoiceDuration,
        path: "voice/line-5.m4a",
        text: withVoiceOverflow
          ? "Then the whole northern sky lit up in slow green ribbons while we sat watching in silence until midnight."
          : "Then the sky turned green above the peaks.",
      },
    ],
    voiceScript: [
      {
        id: asClipId("vo-1"),
        startFrame: 50,
        durationFrames: 175,
        text: "We left early while the road was still empty.",
      },
      {
        id: asClipId("vo-2"),
        startFrame: 245,
        durationFrames: 210,
        text: "Down at the harbor the water lay like glass.",
      },
      {
        id: asClipId("vo-3"),
        startFrame: 725,
        durationFrames: 140,
        text: "Only up on the ridge did it go quiet.",
      },
      {
        id: asClipId("vo-4"),
        startFrame: 1275,
        durationFrames: 180,
        text: "By dusk the fire warmed our hands.",
      },
      {
        id: asClipId("vo-5"),
        startFrame: 1700,
        durationFrames: closingVoiceDuration,
        text: withVoiceOverflow
          ? "Then the whole northern sky lit up in slow green ribbons while we sat watching in silence until midnight."
          : "Then the sky turned green above the peaks.",
      },
    ],
    music: [
      {
        id: asClipId("m-1"),
        startFrame: 0,
        durationFrames: 2025,
        path: "music/calm-piano.m4a",
        gainDb: -14,
        title: "Calm piano, 72 BPM",
      },
    ],
    musicBrief: {
      description: "Calm solo piano, minimal Nordic atmosphere",
      tempoBpm: 72,
    },
  };
}

export function createDevMockDesktopApi(
  initialScenario: DevScenarioId = "default",
): DevMockController {
  let scenario: DevScenarioId = initialScenario;
  let photosAccessState: PhotosAccess = "granted";
  let toolsState: Tools = {
    installed: [
      { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
      { id: "codex", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: true },
      { id: "antigravity", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: true },
    ],
    describe: { tool: "claude", model: "claude-sonnet-4" },
    plan: { tool: "claude", model: "claude-sonnet-4" },
    pictures: "codex",
  };

  const seedAssets = buildSeedAssets();
  const assetMap = new Map<AssetId, FootageItem>();
  const artMap = new Map<string, string>();
  const descriptions = new Map<AssetId, AssetDescription>();

  for (const entry of seedAssets) {
    assetMap.set(entry.item.id, { ...entry.item });
    artMap.set(entry.item.id, createScenicSvgUrl(entry.seed, entry.art));
    if (entry.description) {
      descriptions.set(entry.item.id, entry.description);
    }
  }
  const mapGraphicUrl = createScenicSvgUrl(99, "map");

  const albums: ReadonlyArray<Album> = [
    {
      id: asAlbumId("album-road"),
      title: "Coast road",
      assetCount: 4,
      coverAssetId: asAssetId("asset-mountain-road"),
    },
    {
      id: asAlbumId("album-harbor"),
      title: "Harbor village",
      assetCount: 4,
      coverAssetId: asAssetId("asset-red-cabins"),
    },
    {
      id: asAlbumId("album-trail"),
      title: "Ridge trail",
      assetCount: 4,
      coverAssetId: asAssetId("asset-ridge-jacket"),
    },
    {
      id: asAlbumId("album-camp"),
      title: "Evening camp",
      assetCount: 4,
      coverAssetId: asAssetId("asset-campfire-dusk"),
    },
    {
      id: asAlbumId("album-lakes"),
      title: "Summer lakes",
      assetCount: 1,
      coverAssetId: asAssetId("asset-other-lake"),
    },
    {
      id: asAlbumId("album-winter"),
      title: "Winter peaks",
      assetCount: 1,
      coverAssetId: asAssetId("asset-other-winter"),
    },
  ];

  const mainProjectAssetIds = seedAssets
    .filter(
      (entry) =>
        entry.albumId !== asAlbumId("album-lakes") && entry.albumId !== asAlbumId("album-winter"),
    )
    .map((entry) => entry.item.id);

  let projects: Array<Project> = [];
  let damagedCount = 0;
  let downloadedAssets = new Set<AssetId>();
  let failNextJob = false;

  const listeners = new Set<(event: JobEvent) => void>();
  const activeTimers = new Map<JobId, Array<ReturnType<typeof setTimeout>>>();
  let jobCounter = 1;

  const emit = (event: JobEvent) => {
    for (const listener of listeners) {
      listener(event);
    }
  };

  const clearJobTimers = (jobId: JobId) => {
    const timers = activeTimers.get(jobId);
    if (timers) {
      for (const timer of timers) {
        clearTimeout(timer);
      }
      activeTimers.delete(jobId);
    }
  };

  const schedule = (jobId: JobId, delayMs: number, fn: () => void) => {
    const multiplier = scenario === "slowWork" ? 3 : 1;
    const timer = setTimeout(fn, delayMs * multiplier);
    const list = activeTimers.get(jobId) ?? [];
    list.push(timer);
    activeTimers.set(jobId, list);
  };

  const resetForScenario = (next: DevScenarioId) => {
    for (const jobId of activeTimers.keys()) {
      clearJobTimers(jobId);
    }
    scenario = next;
    failNextJob = next === "failNextJob";
    damagedCount = next === "damagedProjects" ? 2 : 0;
    downloadedAssets = new Set();

    if (next === "noPhotosAccess") {
      photosAccessState = "denied";
    } else if (next === "limitedPhotosAccess") {
      photosAccessState = "limited";
    } else {
      photosAccessState = "granted";
    }

    if (next === "noAiTool") {
      toolsState = { installed: [], describe: null, plan: null, pictures: null };
    } else if (next === "oneAiTool") {
      toolsState = {
        installed: [
          { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
        ],
        describe: { tool: "claude", model: "claude-sonnet-4" },
        plan: { tool: "claude", model: "claude-sonnet-4" },
        pictures: null,
      };
    } else {
      toolsState = {
        installed: [
          { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
          { id: "codex", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: true },
          {
            id: "antigravity",
            canAnswerAsJson: true,
            canLookAtPictures: true,
            canMakePictures: true,
          },
        ],
        describe: { tool: "claude", model: "claude-sonnet-4" },
        plan: { tool: "claude", model: "claude-sonnet-4" },
        pictures: "codex",
      };
    }

    if (next === "emptyLibrary") {
      projects = [];
      return;
    }

    const withVoiceOverflow = next === "cloudOnlyAndVoiceWarning";
    projects = [
      {
        id: asProjectId("proj-north-coast"),
        name: "North Coast 2026",
        schemaVersion: 1,
        width: 1920,
        height: 1080,
        frameRate: FPS,
        assetIds: mainProjectAssetIds,
        brief: {
          prompt:
            "Film from our North Coast trip. Start calm on the road and coastline, then the hike, and finish by the campfire and aurora. First-person voice-over, understated.",
          lengthSeconds: 90,
          aspectRatio: "16:9",
          pace: "calm",
          voiceLanguage: "en",
        },
        cuts: [buildCutV1(), buildCutV2(withVoiceOverflow)],
      },
      {
        id: asProjectId("proj-summer-lakes"),
        name: "Summer Lakes",
        schemaVersion: 1,
        width: 1920,
        height: 1080,
        frameRate: FPS,
        assetIds: [asAssetId("asset-other-lake"), asAssetId("asset-beach-waves")],
        brief: {
          prompt: "Short weekend film by the lakes, warm sunlight and acoustic pace.",
          lengthSeconds: 60,
          aspectRatio: "16:9",
          pace: "calm",
          voiceLanguage: "en",
        },
        cuts: [buildCutV1()],
      },
      {
        id: asProjectId("proj-winter-peaks"),
        name: "Winter Peaks",
        schemaVersion: 1,
        width: 1920,
        height: 1080,
        frameRate: FPS,
        assetIds: [asAssetId("asset-other-winter"), asAssetId("asset-aurora-peaks")],
        brief: {
          prompt: "Crisp winter ridge trek with night skies.",
          lengthSeconds: 90,
          aspectRatio: "16:9",
          pace: "dynamic",
          voiceLanguage: "none",
        },
        cuts: [],
      },
    ];
  };

  resetForScenario(initialScenario);

  const api: RendererDesktopApi = {
    async getTools() {
      return ok(toolsState);
    },

    async chooseTool(role: ToolRole, toolId: ToolId | null) {
      if (toolId !== null && !toolsState.installed.some((item) => item.id === toolId)) {
        return err("ToolMissing");
      }
      const modelByTool: Record<ToolId, string> = {
        claude: "claude-sonnet-4",
        codex: "gpt-5-codex",
        antigravity: "gemini-pro",
      };
      if (role === "pictures") {
        toolsState = { ...toolsState, pictures: toolId };
      } else if (role === "describe") {
        toolsState = {
          ...toolsState,
          describe: toolId ? { tool: toolId, model: modelByTool[toolId] } : null,
        };
      } else {
        toolsState = {
          ...toolsState,
          plan: toolId ? { tool: toolId, model: modelByTool[toolId] } : null,
        };
      }
      return ok(toolsState);
    },

    async photosAccess() {
      return ok(photosAccessState);
    },

    async requestPhotosAccess() {
      photosAccessState = "granted";
      return ok(photosAccessState);
    },

    async listAlbums() {
      if (photosAccessState === "denied") {
        return err("NoPhotosAccess");
      }
      if (photosAccessState === "limited") {
        return ok(albums.slice(0, 2));
      }
      return ok(albums);
    },

    async listAssets(albumId: AlbumId) {
      if (photosAccessState === "denied") {
        return err("NoPhotosAccess");
      }
      const items = seedAssets
        .filter((entry) => entry.albumId === albumId)
        .map((entry) => assetMap.get(entry.item.id) ?? entry.item);
      return ok(items);
    },

    async getAssets(assetIds: ReadonlyArray<AssetId>) {
      const items: Array<FootageItem> = [];
      for (const id of assetIds) {
        const found = assetMap.get(id);
        if (found) {
          items.push(found);
        }
      }
      return ok(items);
    },

    async pickFilesFromDisk() {
      const nextId = asAssetId(`asset-disk-${assetMap.size + 1}`);
      const added: FootageItem = {
        id: nextId,
        filename: `DRONE_${String(100 + assetMap.size).padStart(4, "0")}.MP4`,
        kind: "video",
        source: "Disk",
        availability: "local",
        durationMs: 26_000,
        width: 1920,
        height: 1080,
        isFavorite: false,
        capturedAt: "2026-06-18T17:20:00Z",
      };
      assetMap.set(nextId, added);
      artMap.set(nextId, createScenicSvgUrl(assetMap.size + 30, "fjord"));
      return ok({ assets: [added], unusableCount: 0 });
    },

    async listProjects() {
      return ok({ projects: [...projects], damagedCount });
    },

    async getProject(projectId: ProjectId) {
      const found = projects.find((p) => p.id === projectId);
      return found ? ok(found) : err("ProjectMissing");
    },

    async createProject(name: string, brief: Brief, assetIds: ReadonlyArray<AssetId>) {
      const id = asProjectId(`proj-${Date.now()}`);
      const dims =
        brief.aspectRatio === "9:16"
          ? { width: 1080, height: 1920 }
          : brief.aspectRatio === "1:1"
            ? { width: 1080, height: 1080 }
            : { width: 1920, height: 1080 };
      const created: Project = {
        id,
        name: name.trim() || "Untitled Film",
        schemaVersion: 1,
        ...dims,
        frameRate: FPS,
        assetIds: [...assetIds],
        brief,
        cuts: [],
      };
      projects = [created, ...projects];
      return ok(created);
    },

    async setFootage(projectId: ProjectId, assetIds: ReadonlyArray<AssetId>) {
      const idx = projects.findIndex((p) => p.id === projectId);
      if (idx < 0) {
        return err("ProjectMissing");
      }
      const current = projects[idx];
      if (!current) {
        return err("ProjectMissing");
      }
      const updated: Project = { ...current, assetIds: [...assetIds] };
      projects = projects.map((p, i) => (i === idx ? updated : p));
      return ok(updated);
    },

    async getDescriptions(assetIds: ReadonlyArray<AssetId>) {
      const out: Array<AssetDescription> = [];
      for (const id of assetIds) {
        const desc = descriptions.get(id);
        if (desc) {
          out.push(desc);
        }
      }
      return ok(out);
    },

    async describe(assetIds: ReadonlyArray<AssetId>, quality: DescriptionQuality, _lang: Language) {
      if (!toolsState.describe) {
        return err("ToolMissing");
      }
      const jobId = `job-desc-${jobCounter++}`;
      const kind: JobKind = "describe";

      if (failNextJob) {
        failNextJob = false;
        schedule(jobId, 350, () => {
          emit({ _tag: "Failed", jobId, kind, error: "ToolFailed" });
          activeTimers.delete(jobId);
        });
        return ok(jobId);
      }

      const targets = assetIds.filter((id) => !descriptions.has(id));
      const total = Math.max(1, targets.length);
      emit({ _tag: "Progress", jobId, kind, stage: "describing", done: 0, total });

      targets.forEach((assetId, index) => {
        schedule(jobId, (index + 1) * 420, () => {
          const item = assetMap.get(assetId);
          const desc: AssetDescription = {
            assetId,
            describedAt: new Date().toISOString(),
            summary: item
              ? `Scenic shot from ${item.filename.replace(/\.[^.]+$/, "")}`
              : "Scenic outdoor shot",
            details: "Steady framing with balanced exposure and natural outdoor ambience.",
            inputQuality: quality === "high" ? "high" : "preview",
            model: toolsState.describe?.model ?? "claude-sonnet-4",
            moments:
              item?.kind === "photo"
                ? []
                : [
                    {
                      startMs: 1000,
                      endMs: 9000,
                      summary: "Clean opening motion",
                      quality: "strong",
                    },
                  ],
          };
          descriptions.set(assetId, desc);
          emit({ _tag: "Described", jobId, kind, description: desc });
          emit({ _tag: "Progress", jobId, kind, stage: "describing", done: index + 1, total });
        });
      });

      schedule(jobId, (targets.length + 1) * 420, () => {
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });

      return ok(jobId);
    },

    async planCut(projectId: ProjectId) {
      if (!toolsState.plan) {
        return err("ToolMissing");
      }
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const jobId = `job-plan-${jobCounter++}`;
      const kind: JobKind = "plan";

      if (failNextJob) {
        failNextJob = false;
        schedule(jobId, 400, () => {
          emit({ _tag: "Failed", jobId, kind, error: "ToolTimedOut" });
          activeTimers.delete(jobId);
        });
        return ok(jobId);
      }

      emit({ _tag: "Progress", jobId, kind, stage: "planning", done: 0, total: 3 });
      schedule(jobId, 350, () => {
        emit({ _tag: "Progress", jobId, kind, stage: "planning", done: 1, total: 3 });
      });
      schedule(jobId, 700, () => {
        emit({ _tag: "Progress", jobId, kind, stage: "planning", done: 2, total: 3 });
      });
      schedule(jobId, 1050, () => {
        const nextVersion = project.cuts.length + 1;
        const baseCut = buildCutV1();
        const newCut: Cut = {
          ...baseCut,
          id: asCutId(`cut-v${nextVersion}-${Date.now()}`),
          version: nextVersion,
          createdAt: new Date().toISOString(),
          instruction: project.brief.prompt,
        };
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, cuts: [...p.cuts, newCut] } : p,
        );
        emit({
          _tag: "CutReady",
          jobId,
          kind,
          cut: newCut,
          changes: [
            "Skipped blurry or duplicate clips.",
            "Voice-over pauses on the ridge so natural wind comes through.",
            "Added a route map graphic for the harbor transition.",
          ],
        });
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });

      return ok(jobId);
    },

    async reviseCut(projectId: ProjectId, fromVersion: number, instruction: string) {
      if (!toolsState.plan) {
        return err("ToolMissing");
      }
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const baseCut = project.cuts.find((c) => c.version === fromVersion);
      if (!baseCut) {
        return err("CutMissing");
      }

      const jobId = `job-revise-${jobCounter++}`;
      const kind: JobKind = "revise";

      if (failNextJob) {
        failNextJob = false;
        schedule(jobId, 350, () => {
          emit({ _tag: "Failed", jobId, kind, error: "ToolFailed" });
          activeTimers.delete(jobId);
        });
        return ok(jobId);
      }

      emit({ _tag: "Progress", jobId, kind, stage: "planning", done: 0, total: 2 });
      schedule(jobId, 500, () => {
        emit({ _tag: "Progress", jobId, kind, stage: "planning", done: 1, total: 2 });
      });
      schedule(jobId, 950, () => {
        const nextVersion = project.cuts.reduce((m, c) => Math.max(m, c.version), 0) + 1;
        const trimmedVideo = baseCut.video.map((clip, i) =>
          i === 0 ? { ...clip, durationFrames: Math.max(75, clip.durationFrames - 40) } : clip,
        );
        let cursor = 0;
        const repacked = trimmedVideo.map((clip) => {
          const placed = { ...clip, startFrame: cursor };
          cursor += clip.durationFrames;
          return placed;
        });
        const newCut: Cut = {
          ...baseCut,
          id: asCutId(`cut-v${nextVersion}-${Date.now()}`),
          version: nextVersion,
          createdAt: new Date().toISOString(),
          instruction,
          video: repacked,
          music: baseCut.music.map((m) => ({
            ...m,
            durationFrames: cursor,
            title: "Calm piano, 72 BPM",
          })),
        };
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, cuts: [...p.cuts, newCut] } : p,
        );
        const voiceProblems: Array<VoiceProblem> = [];
        for (const line of newCut.voice) {
          const over = line.startFrame + line.durationFrames - cursor;
          if (over > 0) {
            voiceProblems.push({ clipId: line.id, kind: "truncated", overrunFrames: over });
          }
        }
        emit({
          _tag: "CutReady",
          jobId,
          kind,
          cut: newCut,
          changes: [
            `Applied: "${instruction}".`,
            "Tightened the opening shot by 1.6 s.",
            "Adjusted soundtrack length to match the new duration.",
          ],
          ...(voiceProblems.length > 0 ? { voiceProblems } : null),
        });
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });

      return ok(jobId);
    },

    async editCut(projectId: ProjectId, fromVersion: number, edit: CutEdit) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const baseCut = project.cuts.find((c) => c.version === fromVersion);
      if (!baseCut) {
        return err("CutMissing");
      }

      const coreAssets = new Map<AssetId, MediaAsset>();
      for (const [id, item] of assetMap.entries()) {
        coreAssets.set(id, {
          ...item,
          source:
            item.source === "Photos"
              ? { _tag: "Photos", localIdentifier: id }
              : { _tag: "Disk", path: item.filename },
        });
      }

      const nextVersion = project.cuts.reduce((m, c) => Math.max(m, c.version), 0) + 1;
      const result = applyCoreCutEdit(baseCut, edit, {
        id: asCutId(`cut-v${nextVersion}-${Date.now()}`),
        createdAt: new Date().toISOString(),
        instruction:
          edit._tag === "Move" ? "Reordered shot on timeline" : "Trimmed shot on timeline",
        assets: coreAssets,
        frameRate: project.frameRate,
      });

      if (Result.isFailure(result)) {
        return err("InvalidRequest");
      }

      const nextCut: Cut = { ...result.success, version: nextVersion };
      projects = projects.map((p) =>
        p.id === projectId ? { ...p, cuts: [...p.cuts, nextCut] } : p,
      );
      return ok(nextCut);
    },

    async prepareMedia(projectId: ProjectId, version: number) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const cut = project.cuts.find((c) => c.version === version);
      if (!cut) {
        return err("CutMissing");
      }

      const jobId = `job-prep-${jobCounter++}`;
      const kind: JobKind = "prepare";
      const cloudIds = [
        ...new Set(
          cut.video
            .map((v) => v.assetId)
            .filter(
              (id) => assetMap.get(id)?.availability === "cloudOnly" && !downloadedAssets.has(id),
            ),
        ),
      ];

      if (failNextJob) {
        failNextJob = false;
        schedule(jobId, 350, () => {
          emit({ _tag: "Failed", jobId, kind, error: "DownloadFailed" });
          activeTimers.delete(jobId);
        });
        return ok(jobId);
      }

      const total = Math.max(1, cloudIds.length);
      emit({ _tag: "Progress", jobId, kind, stage: "copying", done: 0, total });
      cloudIds.forEach((assetId, index) => {
        schedule(jobId, (index + 1) * 320, () => {
          downloadedAssets.add(assetId);
          const existing = assetMap.get(assetId);
          if (existing) {
            assetMap.set(assetId, { ...existing, availability: "local" });
          }
          emit({ _tag: "Progress", jobId, kind, stage: "copying", done: index + 1, total });
        });
      });
      schedule(jobId, (cloudIds.length + 1) * 320, () => {
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });
      return ok(jobId);
    },

    async getPreview(projectId: ProjectId, version: number) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const cut = project.cuts.find((c) => c.version === version);
      if (!cut) {
        return err("CutMissing");
      }

      const assetsRecord: Record<string, string> = {};
      const media: Array<ResolvedMedia> = [];
      const missingAssetIds: Array<AssetId> = [];

      const uniqueIds = [...new Set(cut.video.map((v) => v.assetId))];
      for (const id of uniqueIds) {
        const item = assetMap.get(id);
        const url = artMap.get(id) ?? createScenicSvgUrl(1, "fjord");
        assetsRecord[id] = url;
        // Intentionally omit durationMs so Remotion renders SVG stills cleanly & silently in dev
        media.push({
          assetId: id,
          width: item?.width ?? 1920,
          height: item?.height ?? 1080,
          hasAudio: false,
          path: item?.filename ?? `${id}.svg`,
        });
        if (item?.availability === "cloudOnly" && !downloadedAssets.has(id)) {
          missingAssetIds.push(id);
        }
      }

      const generated: Record<string, string> = {};
      for (const g of cut.graphics) {
        generated[g.path] = mapGraphicUrl;
      }

      const preview: Preview = {
        aspectRatio: project.brief.aspectRatio,
        cut,
        frameRate: project.frameRate,
        width: project.width,
        height: project.height,
        media,
        mediaUrls: { assets: assetsRecord, generated },
        ...(missingAssetIds.length > 0 ? { missingAssetIds } : null),
      };
      return ok(preview);
    },

    async getExportInfo(projectId: ProjectId, version: number) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const cut = project.cuts.find((c) => c.version === version);
      if (!cut) {
        return err("CutMissing");
      }

      const uniqueIds = [...new Set(cut.video.map((v) => v.assetId))];
      const cloudItems = uniqueIds.filter(
        (id) => assetMap.get(id)?.availability === "cloudOnly" && !downloadedAssets.has(id),
      ).length;
      const filmEnd = cut.video.reduce((m, c) => Math.max(m, c.startFrame + c.durationFrames), 0);
      const truncatedVoiceIds = cut.voice
        .filter((v) => v.startFrame + v.durationFrames > filmEnd)
        .map((v) => v.id);

      const info: ExportInfo = {
        cloudItems,
        usedItems: uniqueIds.length,
        truncatedVoiceIds,
      };
      return ok(info);
    },

    async exportCut(projectId: ProjectId, version: number, options: ExportOptions) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const cut = project.cuts.find((c) => c.version === version);
      if (!cut) {
        return err("CutMissing");
      }

      const jobId = `job-export-${jobCounter++}`;
      const kind: JobKind = "export";

      if (failNextJob) {
        failNextJob = false;
        schedule(jobId, 400, () => {
          emit({ _tag: "Failed", jobId, kind, error: "RenderFailed" });
          activeTimers.delete(jobId);
        });
        return ok(jobId);
      }

      const stages: ReadonlyArray<{
        stage: "copying" | "preparing" | "rendering" | "encoding" | "timeline";
        delay: number;
      }> = [
        { stage: "copying", delay: 250 },
        { stage: "preparing", delay: 500 },
        { stage: "rendering", delay: 850 },
        { stage: "encoding", delay: 1200 },
        { stage: "timeline", delay: 1450 },
      ];
      stages.forEach((step, idx) => {
        schedule(jobId, step.delay, () => {
          emit({
            _tag: "Progress",
            jobId,
            kind,
            stage: step.stage,
            done: idx + 1,
            total: stages.length,
          });
        });
      });

      schedule(jobId, 1700, () => {
        const files: Array<string> = [];
        if (options.formats.includes("mp4")) {
          files.push(`${project.name} v${version}.mp4`);
        }
        if (options.formats.includes("davinci")) {
          files.push(`${project.name} v${version}.fcpxml`);
        }
        if (options.formats.includes("finalcut")) {
          files.push(`${project.name} v${version} (Final Cut).fcpxml`);
        }
        emit({
          _tag: "Exported",
          jobId,
          kind,
          folderId: `export-${project.id}-v${version}`,
          files,
        });
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });

      return ok(jobId);
    },

    async listVoices(language: string) {
      const isPl = language.toLowerCase().startsWith("pl");
      const voices: ReadonlyArray<VoiceOption> = isPl
        ? [
            {
              id: "pl-zosia-enhanced",
              name: "Zosia (Enhanced)",
              language: "pl-PL",
              quality: "enhanced",
              provider: "macos",
            },
            {
              id: "pl-krzysztof-basic",
              name: "Krzysztof (Basic)",
              language: "pl-PL",
              quality: "basic",
              provider: "macos",
            },
          ]
        : [
            {
              id: "en-samantha-enhanced",
              name: "Samantha (Enhanced)",
              language: "en-US",
              quality: "enhanced",
              provider: "macos",
            },
            {
              id: "en-daniel-enhanced",
              name: "Daniel (Enhanced)",
              language: "en-GB",
              quality: "enhanced",
              provider: "macos",
            },
            {
              id: "en-alex-basic",
              name: "Alex (Basic)",
              language: "en-US",
              quality: "basic",
              provider: "macos",
            },
          ];
      return ok({ voices, onlyBasic: false });
    },

    async recordVoiceOver(
      projectId: ProjectId,
      fromVersion: number,
      _voiceId: string,
      corrections: ReadonlyArray<VoiceCorrection>,
    ) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const baseCut = project.cuts.find((c) => c.version === fromVersion);
      if (!baseCut) {
        return err("CutMissing");
      }

      const jobId = `job-voice-${jobCounter++}`;
      const kind: JobKind = "voice";
      emit({ _tag: "Progress", jobId, kind, stage: "recording", done: 0, total: 2 });

      schedule(jobId, 450, () => {
        emit({ _tag: "Progress", jobId, kind, stage: "recording", done: 1, total: 2 });
      });

      schedule(jobId, 850, () => {
        const correctionMap = new Map(corrections.map((c) => [c.clipId, c.text]));
        const nextVersion = project.cuts.reduce((m, c) => Math.max(m, c.version), 0) + 1;
        const filmEnd = baseCut.video.reduce(
          (m, c) => Math.max(m, c.startFrame + c.durationFrames),
          0,
        );

        const nextVoice = baseCut.voice.map((line) => {
          const updatedText = correctionMap.get(line.id);
          if (updatedText === undefined) {
            return line;
          }
          // Estimate duration from word count (~10 frames per word at 25 fps, min 75 frames)
          const words = updatedText.trim().split(/\s+/).filter(Boolean).length;
          const estimatedFrames = Math.max(75, words * 16);
          return { ...line, text: updatedText, durationFrames: estimatedFrames };
        });

        const nextScript = (baseCut.voiceScript ?? []).map((line) => {
          const updated = nextVoice.find((v) => v.id === line.id);
          return updated
            ? { ...line, text: updated.text, durationFrames: updated.durationFrames }
            : line;
        });

        const newCut: Cut = {
          ...baseCut,
          id: asCutId(`cut-v${nextVersion}-${Date.now()}`),
          version: nextVersion,
          createdAt: new Date().toISOString(),
          instruction: "Updated voice-over recording",
          voice: nextVoice,
          voiceScript: nextScript,
        };
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, cuts: [...p.cuts, newCut] } : p,
        );

        const voiceProblems: Array<VoiceProblem> = [];
        for (const line of nextVoice) {
          const over = line.startFrame + line.durationFrames - filmEnd;
          if (over > 0) {
            voiceProblems.push({ clipId: line.id, kind: "truncated", overrunFrames: over });
          }
        }

        emit({
          _tag: "CutReady",
          jobId,
          kind,
          cut: newCut,
          changes: ["Re-recorded voice-over with updated lines."],
          ...(voiceProblems.length > 0 ? { voiceProblems } : null),
        });
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });

      return ok(jobId);
    },

    async pickMusic(projectId: ProjectId, fromVersion: number) {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        return err("ProjectMissing");
      }
      const baseCut = project.cuts.find((c) => c.version === fromVersion);
      if (!baseCut) {
        return err("CutMissing");
      }

      const jobId = `job-music-${jobCounter++}`;
      const kind: JobKind = "music";
      schedule(jobId, 450, () => {
        const nextVersion = project.cuts.reduce((m, c) => Math.max(m, c.version), 0) + 1;
        const filmEnd = baseCut.video.reduce(
          (m, c) => Math.max(m, c.startFrame + c.durationFrames),
          0,
        );
        const newCut: Cut = {
          ...baseCut,
          id: asCutId(`cut-v${nextVersion}-${Date.now()}`),
          version: nextVersion,
          createdAt: new Date().toISOString(),
          instruction: "Selected new music track",
          music: [
            {
              id: asClipId("m-1"),
              startFrame: 0,
              durationFrames: filmEnd,
              path: "music/nordic-ambient.m4a",
              gainDb: -14,
              title: "Nordic ambient strings, 68 BPM",
            },
          ],
        };
        projects = projects.map((p) =>
          p.id === projectId ? { ...p, cuts: [...p.cuts, newCut] } : p,
        );
        emit({
          _tag: "CutReady",
          jobId,
          kind,
          cut: newCut,
          changes: ["Replaced soundtrack with Nordic ambient strings (68 BPM)."],
        });
        emit({ _tag: "Completed", jobId, kind });
        activeTimers.delete(jobId);
      });
      return ok(jobId);
    },

    async showInFinder(_folderId: string) {
      return ok(undefined);
    },

    async cancelJob(jobId: JobId) {
      clearJobTimers(jobId);
      emit({ _tag: "Cancelled", jobId, kind: "describe" });
      return ok(undefined);
    },

    onJobEvent(listener: (event: JobEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    api,
    getScenario: () => scenario,
    setScenario: (next: DevScenarioId) => resetForScenario(next),
    getThumbnailUrl: (assetId: string) =>
      artMap.get(assetId) ?? createScenicSvgUrl(assetId.length, "fjord"),
  };
}
