import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: ["CHANGELOG.md", ".release-please-manifest.json", "pnpm-lock.yaml"],
    sortTailwindcss: {
      functions: ["cx"],
      stylesheet: "packages/ui/src/theme.css",
    },
  },
  lint: {
    env: cloudflare.env,
    extends: [cloudflare],
    ignorePatterns: [...cloudflare.ignorePatterns, "**/dist/**", "**/.build/**"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    options: { typeAware: true, typeCheck: true },
    rules: {
      "no-console": ["error", { allow: ["error"] }],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
  },
  run: { cache: true },
  staged: { "*": "vp check --fix", "*.swift": "swift format lint --strict" },
});
