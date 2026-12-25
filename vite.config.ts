import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// `npm run dev` serves the app on 5173 and passes everything else to a running GenAI-Logic project.
const server = process.env.ADMIN_SERVER || "http://localhost:5656";

export default defineConfig({
  base: "/admin-app/", // where admin_loader.py serves the build
  plugins: [react()],
  build: { outDir: "build", chunkSizeWarningLimit: 2500 },
  server: {
    proxy: Object.fromEntries(
      ["/api", "/ui", "/dashboard", "/project_summary", "/admin-app/home.js"].map((path) => [path, server])),
  },
  test: { include: ["tests/**/*.test.ts"] },
});
