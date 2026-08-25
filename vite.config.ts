import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// STANDALONE=1 inlines JS/CSS into one HTML file that runs from file://,
// so the console can be opened without Node or a local server.
const standalone = process.env.STANDALONE === "1";

export default defineConfig({
  plugins: [react(), ...(standalone ? [viteSingleFile()] : [])],
  base: standalone ? "./" : "/",
  build: standalone
    ? {
        outDir: "dist-standalone",
        assetsInlineLimit: 100_000_000,
        cssCodeSplit: false,
      }
    : {},
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
