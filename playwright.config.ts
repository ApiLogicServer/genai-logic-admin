import { defineConfig } from "@playwright/test";

// Needs a scratch copy of nw_sample on 5656, serving this build: see README.md, "Test".
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  workers: 4,
  use: { baseURL: process.env.ADMIN_SERVER || "http://localhost:5656", channel: "chrome", viewport: { width: 1400, height: 900 }, screenshot: "only-on-failure", actionTimeout: 6_000 },
});
