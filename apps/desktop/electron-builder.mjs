import { basename } from "node:path";
import { sign } from "@electron/osx-sign";
import updater from "electron-updater/package.json" with { type: "json" };
import { linkLibraries } from "./build/link-libraries.mjs";

/** Our own command-line tools and the only entitlements each of them gets. */
const helperEntitlements = {
  "magpie-audio": "build/audio.plist",
  "magpie-photos": "build/photos.plist",
};

const distribution = process.env.MAGPIECUT_DISTRIBUTION === "true";

export default {
  appId: "pl.alimek.magpiecut",
  directories: { output: "release" },
  files: ["dist/**/*"],
  // Builder checks semver before pnpm resolves the catalog reference.
  extraMetadata: { dependencies: { "electron-updater": updater.version } },
  extraResources: [
    { from: "composition", to: "composition" },

    { from: "../../native/photos-helper/.build/release/magpie-photos", to: "magpie-photos" },
    { from: "../../native/audio-helper/.build/release/magpie-audio", to: "magpie-audio" },
  ],
  // Electron ships 220 language folders, and each one is signed on its own.
  electronLanguages: ["en", "pl"],
  asar: true,
  asarUnpack: ["node_modules/@remotion/compositor-darwin-arm64/**"],
  afterPack: linkLibraries,
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    // ARM requires a valid code directory after changing the executable.
    resetAdHocDarwinSignature: !distribution,
  },
  forceCodeSigning: distribution,
  mac: {
    target: ["dmg", "zip"],
    category: "public.app-category.video",
    minimumSystemVersion: "15.0",
    icon: "build/icon.icns",
    hardenedRuntime: true,
    // macOS holds the app responsible for its Photos helper, so both need the Photos entitlement.
    // The microphone is the same: Chromium records in a helper process that needs nothing itself.
    entitlements: "build/entitlements.app.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    extendInfo: {
      NSSpeechRecognitionUsageDescription:
        "MagpieCut transcribes speech in the videos you choose on this Mac.",
      NSMicrophoneUsageDescription:
        "MagpieCut uses the microphone when you record a line of the voice-over yourself.",
      NSPhotoLibraryUsageDescription:
        "MagpieCut needs access to Photos so you can choose photos and videos for your film.",
    },
    notarize: distribution,
    ...(distribution
      ? {
          type: "distribution",
          // Data files have no signature of their own: the app's signature covers them. Signing each
          // one takes a third of a second and a question to Apple's clock.
          signIgnore: [String.raw`\.(?:asar|bin|dat|icns|ico|nib|pak)$`],
          sign: (options) =>
            sign({
              ...options,
              optionsForFile(file) {
                const defaults = options.optionsForFile(file);
                const entitlements = helperEntitlements[basename(file)];
                return entitlements ? { ...defaults, entitlements } : defaults;
              },
            }),
        }
      : { identity: null }),
  },
  publish: { provider: "github", owner: "alimek", repo: "magpiecut" },
};
