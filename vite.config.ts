import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

function readPackageVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function readAndroidVersionCode(): string {
  try {
    const gradle = fs.readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8');
    const match = gradle.match(/versionCode\s+(\d+)/);
    return match?.[1] || '1';
  } catch {
    return '1';
  }
}

function readShortCommitHash(): string {
  if (process.env.GITHUB_SHA) {
    return process.env.GITHUB_SHA.slice(0, 7);
  }
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

const appVersion = readPackageVersion();
const appBuildNumber = process.env.GITHUB_RUN_NUMBER || readAndroidVersionCode();
const appCommitHash = readShortCommitHash();
const appBuildDate = new Date().toISOString();

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './', // Essential for GitHub Pages relative asset paths
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_NUMBER__: JSON.stringify(appBuildNumber),
    __APP_COMMIT_HASH__: JSON.stringify(appCommitHash),
    __APP_BUILD_DATE__: JSON.stringify(appBuildDate)
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
  },
  server: {
    port: 5173,
    host: true
  }
});
