import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./browser",
  use: {
    baseURL: "http://127.0.0.1:5189",
    channel: process.platform === "darwin" ? "chrome" : undefined,
    reducedMotion: "reduce",
    actionTimeout: 5000,
  },
  webServer: {
    command:
      "node_modules/.bin/vite preview --host 127.0.0.1 --port 5189 --strictPort",
    url: "http://127.0.0.1:5189",
    reuseExistingServer: false,
  },
  // Every test has its own page and only reads the built files.
  fullyParallel: true,
  workers: 3,
});
