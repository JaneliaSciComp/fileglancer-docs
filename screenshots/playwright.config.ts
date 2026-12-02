import { defineConfig } from '@playwright/test';

// Drives a Fileglancer instance that is already running. Start it yourself;
// see screenshots/README.md.
export default defineConfig({
  testDir: '.',
  outputDir: '.results',
  reporter: 'list',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: process.env.FG_URL ?? 'http://127.0.0.1:7878',
    viewport: { width: 1100, height: 800 },
    launchOptions: {
      // Neuroglancer needs WebGL, which headless Chromium only has through
      // the software renderer.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    }
  }
});
