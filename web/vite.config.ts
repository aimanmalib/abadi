import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Started from the create-qorechain-dapp template. The site talks only to its own server (/api, see
// src/server/app.ts), which reads the chain; in development /api is forwarded to a local server.
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ["viem", "@scure/base", "@noble/hashes", "@noble/curves"] },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8797", "/go": "http://127.0.0.1:8797" }, fs: { allow: [".."] } },
  build: { chunkSizeWarningLimit: 2000 },
});
