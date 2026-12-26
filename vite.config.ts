import { defineConfig } from "vite";

export default defineConfig({
  // Relative URLs: the site is served from /bike3d/ on GitHub Pages.
  base: "./",
  // three.js alone is above the default 500 kB warning threshold.
  build: { chunkSizeWarningLimit: 900 },
});
