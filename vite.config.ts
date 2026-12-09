import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiPort = Number(process.env.ATLAS_PORT ?? 4417);

export default defineConfig({
  // Served from "/" unless built for a reverse proxy prefix, e.g. VITE_BASE=/atlas/ (see README).
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@shared": fileURLToPath(new URL("./shared", import.meta.url)),
    },
  },
  server: {
    port: 5317,
    strictPort: false,
    proxy: {
      // SSE streams pass through the proxy untouched; the API never buffers them.
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false },
    },
  },
  build: { outDir: "dist", chunkSizeWarningLimit: 2500 },
});
