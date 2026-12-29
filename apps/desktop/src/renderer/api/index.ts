import { thumbnailUrl } from "@magpiecut/core";
import type { AssetId } from "@magpiecut/core";
import type { DevScenarioId } from "../dev/mock-api.ts";

const VALID_SCENARIOS = new Set<string>([
  "default",
  "emptyLibrary",
  "noPhotosAccess",
  "limitedPhotosAccess",
  "noAiTool",
  "oneAiTool",
  "damagedProjects",
  "cloudOnlyAndVoiceWarning",
  "failNextJob",
  "slowWork",
]);

function parseScenario(value: string | null | undefined): DevScenarioId {
  switch (value) {
    case "emptyLibrary":
    case "noPhotosAccess":
    case "limitedPhotosAccess":
    case "noAiTool":
    case "oneAiTool":
    case "damagedProjects":
    case "cloudOnlyAndVoiceWarning":
    case "failNextJob":
    case "slowWork":
      return value;
    default:
      return VALID_SCENARIOS.has(value ?? "") ? "default" : "default";
  }
}
import { isFullDesktopApi } from "./contract.ts";
import type { DesktopError, RendererDesktopApi, Reply } from "./contract.ts";

export interface ApiBinding {
  readonly api: RendererDesktopApi;
  readonly isDevMock: boolean;
  readonly isBridgeUnavailable: boolean;
  readonly resolveThumbnailUrl: (assetId: AssetId) => string;
  readonly setDevScenario?: (scenario: string) => void;
  readonly getDevScenario?: () => string;
}

const unavailable = <T>(error: DesktopError = "Unexpected"): Promise<Reply<T>> =>
  Promise.resolve({ _tag: "Error", error });

const EMPTY_BRIDGE_API: RendererDesktopApi = {
  getTools: async () => ({
    _tag: "Ok",
    value: { installed: [], describe: null, plan: null, pictures: null },
  }),
  chooseTool: () => unavailable("ToolMissing"),
  photosAccess: async () => ({ _tag: "Ok", value: "notDetermined" }),
  requestPhotosAccess: () => unavailable("NoPhotosAccess"),
  listAlbums: async () => ({ _tag: "Ok", value: [] }),
  listAssets: async () => ({ _tag: "Ok", value: [] }),
  getAssets: async () => ({ _tag: "Ok", value: [] }),
  pickFilesFromDisk: async () => ({ _tag: "Ok", value: { assets: [], unusableCount: 0 } }),
  listProjects: async () => ({ _tag: "Ok", value: { projects: [], damagedCount: 0 } }),
  getProject: () => unavailable("ProjectMissing"),
  createProject: () => unavailable("StorageFailed"),
  setFootage: () => unavailable("StorageFailed"),
  getDescriptions: async () => ({ _tag: "Ok", value: [] }),
  describe: () => unavailable("ToolMissing"),
  planCut: () => unavailable("ToolMissing"),
  reviseCut: () => unavailable("ToolMissing"),
  editCut: () => unavailable("CutMissing"),
  prepareMedia: () => unavailable("NotOnThisMac"),
  getPreview: () => unavailable("CutMissing"),
  getExportInfo: () => unavailable("CutMissing"),
  exportCut: () => unavailable("RenderFailed"),
  listVoices: async () => ({ _tag: "Ok", value: { voices: [], onlyBasic: true } }),
  recordVoiceOver: () => unavailable("Unexpected"),
  pickMusic: async () => ({ _tag: "Ok", value: null }),
  showInFinder: () => unavailable("Unexpected"),
  cancelJob: async () => ({ _tag: "Ok", value: undefined }),
  onJobEvent: () => () => {},
};

/**
 * Resolve the DesktopApi for the window.
 * In production builds (`import.meta.env.DEV === false`), the dev mock module is
 * never imported and is completely stripped from the bundle.
 */
export async function resolveDesktopApi(): Promise<ApiBinding> {
  if (typeof window !== "undefined" && isFullDesktopApi(window.magpie)) {
    return {
      api: window.magpie,
      isDevMock: false,
      isBridgeUnavailable: false,
      resolveThumbnailUrl: (assetId) => thumbnailUrl(assetId),
    };
  }

  if (import.meta.env.DEV) {
    const { createDevMockDesktopApi } = await import("../dev/mock-api.ts");
    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const initialScenario = parseScenario(params?.get("scenario"));
    const mock = createDevMockDesktopApi(initialScenario);
    return {
      api: mock.api,
      isDevMock: true,
      isBridgeUnavailable: false,
      resolveThumbnailUrl: (assetId) => mock.getThumbnailUrl(assetId),
      setDevScenario: (next) => mock.setScenario(parseScenario(next)),
      getDevScenario: () => mock.getScenario(),
    };
  }

  return {
    api: EMPTY_BRIDGE_API,
    isDevMock: false,
    isBridgeUnavailable: true,
    resolveThumbnailUrl: (assetId) => thumbnailUrl(assetId),
  };
}
