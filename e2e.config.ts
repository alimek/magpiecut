import { electron } from "@e2e-dev/electron";
import type { E2EConfig } from "e2e";

export default {
  // Exact steps only: there is no model, so there is nothing to replay.
  cache: "off",
  // A test that passes only the second time is a failure.
  retries: 0,
  targets: [{ engine: electron({ app: { appPath: "apps/desktop" } }), name: "desktop" }],
  tests: "e2e/**/*.e2e.ts",
  timeout: 90_000,
  // The tests open real windows, which would compete for focus.
  workers: 1,
} satisfies E2EConfig;
