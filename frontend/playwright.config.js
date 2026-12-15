import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:8317",
    channel: process.platform === "win32" ? "msedge" : undefined,
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: process.env.TEST_PYTHON
      ? process.env.TEST_PYTHON + " ../tests/browser_server.py"
      : "python ../tests/browser_server.py",
    url: "http://127.0.0.1:8317",
    timeout: 120000,
  },
});
