import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const git = (...args: string[]) => {
  try { return execFileSync("git", args, { cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return ""; } // no git: the version and date are enough
};
// what the home page shows: the version is package.json's, the commit is the source it was built from
const changed = git("status", "--porcelain", "--", "src", "public", "index.html", "package.json", "package-lock.json", "vite.config.ts");
const appInfo = {
  version: JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version as string,
  commit: git("rev-parse", "--short", "HEAD") + (changed ? " + uncommitted changes" : ""),
  built: new Date().toISOString().slice(0, 10),
};

// `npm run dev` serves the app on 5173 and passes everything else to a running GenAI-Logic project.
const server = process.env.ADMIN_SERVER || "http://localhost:5656";

export default defineConfig({
  base: "/admin-app/", // where admin_loader.py serves the build
  plugins: [react()],
  define: { __APP_INFO__: JSON.stringify(appInfo) },
  build: { outDir: "build", chunkSizeWarningLimit: 2500 },
  server: {
    proxy: Object.fromEntries(
      ["/api", "/ui", "/dashboard", "/project_summary", "/page_help", "/page_suggestions", "/admin_apps", "/admin-app/home.js"].map((path) => [path, server])),
  },
  test: { include: ["tests/**/*.test.ts"] },
});
