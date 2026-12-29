import { CutId } from "@magpiecut/core";
import type React from "react";
import { Composition } from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import { computeCutDurationFrames, frameRateToFps } from "../rules.ts";
import type { FilmCompositionInput } from "../types.ts";
import { FILM_COMPOSITION_ID } from "./constants.ts";
import { FilmComposition } from "./FilmComposition.tsx";

const defaultCompositionInput: FilmCompositionInput = {
  aspectRatio: "16:9",
  cut: {
    createdAt: "1970-01-01T00:00:00.000Z",
    graphics: [],
    id: CutId.make("default"),
    instruction: "",
    music: [],
    scenes: [],
    titles: [],
    version: 1,
    video: [],
    voice: [],
  },
  frameRate: { denominator: 1, numerator: 25 },
  height: 1080,
  media: [],
  mediaUrls: { assets: {}, generated: {} },
  width: 1920,
};

const calculateMetadata: CalculateMetadataFunction<FilmCompositionInput> = ({ props }) => ({
  durationInFrames: Math.max(1, computeCutDurationFrames(props.cut)),
  fps: frameRateToFps(props.frameRate),
  height: props.height,
  width: props.width,
});

export const RemotionRoot: React.FC = () => (
  <Composition
    calculateMetadata={calculateMetadata}
    component={FilmComposition}
    defaultProps={defaultCompositionInput}
    durationInFrames={1}
    fps={25}
    height={1080}
    id={FILM_COMPOSITION_ID}
    width={1920}
  />
);
