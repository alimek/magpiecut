import { signAsync } from "@electron/osx-sign";
import updater from "electron-updater/package.json" with { type: "json" };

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
  ],
  asar: true,
  asarUnpack: ["node_modules/@remotion/compositor-darwin-arm64/**"],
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
    minimumSystemVersion: "14.0",
    icon: "build/icon.png",
    hardenedRuntime: true,
    // macOS holds the app responsible for its Photos helper, so both need the Photos entitlement.
    entitlements: "build/entitlements.app.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    extendInfo: {
      NSPhotoLibraryUsageDescription:
        "MagpieCut needs access to Photos so you can choose photos and videos for your film.",
    },
    notarize: distribution,
    ...(distribution
      ? {
          type: "distribution",
          binaries: [
            "Contents/Resources/magpie-photos",
            ...["ffmpeg", "ffprobe", "remotion"].map(
              (file) =>
                "Contents/Resources/app.asar.unpacked/node_modules/@remotion/compositor-darwin-arm64/" +
                file,
            ),
          ],
          sign: (options) =>
            signAsync({
              ...options,
              optionsForFile(file) {
                const defaults = options.optionsForFile(file);
                return file.endsWith("/magpie-photos")
                  ? { ...defaults, entitlements: "build/photos.plist" }
                  : defaults;
              },
            }),
        }
      : { identity: null }),
  },
  publish: { provider: "github", owner: "alimek", repo: "magpiecut" },
};
