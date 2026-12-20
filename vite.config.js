import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base: the same build works on GitHub Pages (/LazyStudy/) and on the Node server (/).
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:8787", changeOrigin: true } }
  }
});
