import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The FastAPI server has no CORS rules, so the dev server forwards /api to it.
// Same-origin requests also keep the bearer token away from other sites.
const api = process.env.PAPERLOOM_API ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: { "/api": { target: api, changeOrigin: true, timeout: 0, proxyTimeout: 0 } },
  },
  preview: { port: 5180, proxy: { "/api": { target: api, changeOrigin: true } } },
});
