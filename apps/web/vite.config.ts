import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Relative asset paths so the built app can be served from a project
 * subdirectory, which is how GitHub Pages hosts it.
 */
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
    target: "es2022",
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
