/// <reference types="vitest/config" />
import { replaceManropePreload } from "./scripts/manrope-preload.mjs";
import { buildConsentPendingData, consentPendingScript } from "./src/consent/consent-pending.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

const MANROPE_PRELOAD = "__MANROPE_LATIN_PRELOAD__";

const buildSha = (): string => {
  const fromEnv = process.env.VITE_BUILD_SHA || process.env.GITHUB_SHA;
  if (fromEnv) return fromEnv.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim().slice(0, 7);
  } catch {
    return "dev";
  }
};

const buildKind = (): string => {
  if (process.env.VITE_BUILD_KIND) return process.env.VITE_BUILD_KIND;
  if (process.env.GITHUB_EVENT_NAME === "pull_request") return "preview";
  if (process.env.GITHUB_REF === "refs/heads/main") return "live";
  return "dev";
};

const manropePreload = (): Plugin => {
  let manropeFont: string | undefined;
  return {
    name: "manrope-preload",
    apply: "build",
  transformIndexHtml(html) {
    return {
      html,
      tags: [
        {
          tag: "link",
          injectTo: "head",
          attrs: {
            rel: "preload",
            as: "font",
            type: "font/woff2",
            crossorigin: "anonymous",
            href: MANROPE_PRELOAD,
          },
        },
      ],
    };
  },
  generateBundle(_options, bundle) {
    const font = Object.values(bundle).find(
      (item) =>
        item.type === "asset" &&
        item.fileName.includes("manrope-latin-wght-normal") &&
        item.fileName.endsWith(".woff2")
    );
    if (!font) {
      throw new Error("Could not resolve the emitted Manrope latin font preload");
    }
    manropeFont = font.fileName;
  },
  writeBundle(options) {
    const outputDir = options.dir;
    if (!outputDir || !manropeFont) {
      throw new Error("Could not resolve the built Manrope latin font preload");
    }
    const htmlPath = path.join(outputDir, "index.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    fs.writeFileSync(htmlPath, replaceManropePreload(html, manropeFont));
  },
  };
};

const consentPending = (): Plugin => ({
  name: "consent-pending",
  transformIndexHtml() {
    return buildConsentPendingData()
      .then(consentPendingScript)
      .then((children) => [
        {
          tag: "script",
          injectTo: "head-prepend" as const,
          attrs: { "data-consent-init": "true" },
          children,
        },
      ]);
  },
});

const cspBootstrap = (): Plugin => ({
  name: "csp-bootstrap",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, { bundle }) {
      const appEntries = Object.values(bundle ?? {}).filter(
        (item) =>
          item.type === "chunk" &&
          item.name === "index" &&
          item.facadeModuleId?.replaceAll("\\", "/").endsWith("/index.html")
      );
      if (appEntries.length !== 1 || appEntries[0].fileName !== "app.js") {
        throw new Error("Could not resolve the stable application entry at /app.js");
      }
      const bootstrapTags = [...html.matchAll(/<script\b(?=[^>]*\bid=["']csp-bootstrap-template["'])[^>]*>([\s\S]*?)<\/script>/gi)];
      if (bootstrapTags.length !== 1) {
        throw new Error(`Expected one application bootstrap template, found ${bootstrapTags.length}`);
      }
      const appScriptPattern = /<script\b(?=[^>]*\bsrc=["']\/app\.js["'])[^>]*>\s*<\/script>/gi;
      if ((html.match(appScriptPattern) ?? []).length !== 1) {
        throw new Error("Could not resolve the parser-inserted application entry script");
      }
      const bootstrap = `<script data-csp-bootstrap="true">${bootstrapTags[0][1]}</script>`;
      return html
        .replace(bootstrapTags[0][0], bootstrap)
        .replaceAll(appScriptPattern, "")
        .replaceAll(/<link\b(?=[^>]*\brel=["']modulepreload["'])[^>]*>\s*/gi, "");
    },
  },
});

export default defineConfig({
  define: {
    "import.meta.env.VITE_BUILD_SHA": JSON.stringify(buildSha()),
    "import.meta.env.VITE_BUILD_KIND": JSON.stringify(buildKind()),
  },
  plugins: [react(), manropePreload(), consentPending(), cspBootstrap()],
  envPrefix: "VITE_",
  server: { port: 3000 },
  build: {
    target: "baseline-widely-available",
    sourcemap: true,
    rolldownOptions: {
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "index" &&
          chunk.facadeModuleId?.replaceAll("\\", "/").endsWith("/index.html")
            ? "app.js"
            : "assets/[name]-[hash].js",
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    env: {
      VITE_FIREBASE_APIKEY: "test-api-key",
      VITE_FIREBASE_AUTHDOMAIN: "test.firebaseapp.com",
      VITE_FIREBASE_PROJECTID: "test-project",
      VITE_FIREBASE_STORAGEBUCKET: "test.appspot.com",
      VITE_FIREBASE_MESSAGINGSENDERID: "1234567890",
      VITE_FIREBASE_APPID: "1:1234567890:web:test",
    },
  },
});
