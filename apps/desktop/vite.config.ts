import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  base: "./",
  build: { emptyOutDir: true, outDir: "../../dist/renderer" },
  pack: [
    {
      deps: {
        alwaysBundle: [/^@magpiecut\//, /^@effect\//, /^effect(?:\/|$)/],
        neverBundle: ["electron", "@remotion/renderer", "@remotion/bundler"],
      },
      dts: false,
      define: { "process.env.MAGPIECUT_PREBUNDLED": "true" },
      entry: { index: "src/main/index.ts" },
      format: "esm",
      outDir: "dist/main",
    },
    {
      // A sandboxed preload script has to be CommonJS.
      deps: { alwaysBundle: ["effect", "@magpiecut/core"], neverBundle: ["electron"] },
      dts: false,
      entry: { index: "src/preload/index.ts" },
      format: "cjs",
      outDir: "dist/preload",
    },
  ],
  plugins: [tailwindcss(), react()],
  root: "src/renderer",
  test: { root: import.meta.dirname, include: ["tests/**/*.test.ts"] },
});
