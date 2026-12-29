import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  root: resolve(import.meta.dirname, "gallery"),
  plugins: [tailwindcss(), react()],
  server: {
    port: 5179,
    strictPort: false,
  },
  test: {
    root: import.meta.dirname,
    include: ["tests/**/*.test.ts"],
  },
});
