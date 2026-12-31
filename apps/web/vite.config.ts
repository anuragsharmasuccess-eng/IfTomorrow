import { createReadStream, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** The 0.8.0 model assets, shared rather than duplicated into this package. */
const AI_ASSETS = resolve(__dirname, "../../dist/ai");

const TYPES: Record<string, string> = {
  ".wasm": "application/wasm",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".txt": "text/plain; charset=utf-8",
  ".onnx": "application/octet-stream",
};

/**
 * Serves /ai/* from the repository's dist/ai during development.
 *
 * The model is 21.9 MiB and the runtime 10.7 MiB. Copying them into this
 * package would put 33 MB of identical bytes in the repository twice, so the
 * dev server streams them from where they already live and the production image
 * copies them into the web root. The content types matter: a .wasm served as
 * anything else will not compile.
 */
function serveModelAssets(): Plugin {
  return {
    name: "iftomorrow-model-assets",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith("/ai/")) return next();

        // Resolve inside the asset directory, so a traversal cannot escape it.
        const requested = normalize(decodeURIComponent(url.slice("/ai/".length))).replace(
          /^(\.\.(\/|\\|$))+/,
          "",
        );
        const file = join(AI_ASSETS, requested);
        if (!file.startsWith(AI_ASSETS)) {
          response.statusCode = 403;
          return response.end("Forbidden");
        }

        try {
          const stats = statSync(file);
          if (!stats.isFile()) throw new Error("not a file");
          response.setHeader(
            "content-type",
            TYPES[extname(file)] ?? "application/octet-stream",
          );
          response.setHeader("content-length", String(stats.size));
          response.setHeader("x-content-type-options", "nosniff");
          return createReadStream(file).pipe(response);
        } catch {
          response.statusCode = 404;
          return response.end(
            "Model assets not found. They live in dist/ai at the repository root.",
          );
        }
      });
    },
  };
}

/**
 * Relative asset paths so the built app can be served from a project
 * subdirectory, which is how GitHub Pages hosts it.
 */
export default defineConfig({
  plugins: [react(), serveModelAssets()],
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
    target: "es2022",
  },
  worker: {
    // The worker is a module worker, same-origin, as the content policy requires.
    format: "es",
  },
  optimizeDeps: {
    // Pre-bundling the runtime rewrites the paths it uses to locate its own
    // WASM binaries, which then 404.
    exclude: ["onnxruntime-web"],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Real inference against the 21.9 MiB model is slow on a cold start.
    testTimeout: 120_000,
  },
});
