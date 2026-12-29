import { defineConfig } from "@playwright/test";
// Two checkouts can test at the same time with a PORT each.
const port = process.env.PORT ?? "5189";
/** The app with somebody signed in, where it is always this moment. */
export const mockPort = String(Number(port) + 1000);
export const mockNow = "2026-12-16T21:00:00";
export default defineConfig({
  testDir: "./browser",
  use: {
    baseURL: "http://127.0.0.1:" + port,
    channel: process.platform === "darwin" ? "chrome" : undefined,
    reducedMotion: "reduce",
    actionTimeout: 5000,
  },
  webServer: [
    {
      command:
        "node_modules/.bin/vite preview --host 127.0.0.1 --strictPort --port " +
        port,
      url: "http://127.0.0.1:" + port,
      reuseExistingServer: false,
    },
    {
      command: "node platform/mock/server.ts --built",
      env: { PORT: mockPort, NOW: mockNow },
      url: "http://127.0.0.1:" + mockPort,
      reuseExistingServer: false,
    },
  ],
  // Every test has its own page and only reads the built files.
  fullyParallel: true,
  // On GitHub each failure also stands beside its line, for whoever is not signed in.
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  workers: 3,
});
