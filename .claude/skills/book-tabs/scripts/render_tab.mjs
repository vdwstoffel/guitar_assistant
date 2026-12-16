#!/usr/bin/env node
// Render an AlphaTex tab to a PNG (notation + tab, like the book) so it can
// be compared side by side with the book page before it is saved.
//
//   node render_tab.mjs tab.tex out.png [--width 1300]
//
// alphaTab lays the score out as SVG in node; the cached Playwright
// chrome-headless-shell rasterises it (no ImageMagick on this machine).

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");
const dist = resolve(repo, "node_modules/@coderline/alphatab/dist");
const alphaTab = await import(resolve(dist, "alphaTab.mjs"));

const args = process.argv.slice(2);
const [texFile, outPng] = args.filter((a) => !a.startsWith("--"));
const wIdx = args.indexOf("--width");
const width = wIdx >= 0 ? Number(args[wIdx + 1]) : 1300;
if (!texFile || !outPng) {
  console.error("usage: node render_tab.mjs <file.tex> <out.png> [--width 1300]");
  process.exit(2);
}

function findHeadlessChrome() {
  const base = resolve(homedir(), ".cache/ms-playwright");
  const builds = existsSync(base)
    ? readdirSync(base).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()
    : [];
  for (const b of builds) {
    for (const sub of readdirSync(resolve(base, b))) {
      const bin = resolve(base, b, sub, "chrome-headless-shell");
      if (existsSync(bin)) return bin;
    }
  }
  throw new Error(`no chrome-headless-shell under ${base}`);
}

const settings = new alphaTab.Settings();
settings.core.engine = "svg";
settings.core.enableLazyLoading = false;
// alphaTab prints a default "f" under the first note; books don't
settings.notation.elements.set(alphaTab.NotationElement.EffectDynamics, false);
const importer = new alphaTab.importer.AlphaTexImporter();
importer.initFromString(readFileSync(texFile, "utf8"), settings);
const score = importer.readScore();

const renderer = new alphaTab.rendering.ScoreRenderer(settings);
renderer.width = width;
const parts = [];
renderer.partialRenderFinished.on((e) => parts.push(e));
renderer.error.on((e) => {
  console.error("render error:", e);
  process.exit(1);
});

const done = new Promise((ok) => renderer.renderFinished.on(ok));
renderer.renderScore(score, [0]);
const finished = await done;

const height = Math.ceil(finished.totalHeight) + 20;
const font = pathToFileURL(resolve(dist, "font/Bravura.woff2")).href;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'alphaTab'; src: url('${font}') format('woff2'); }
html, body { margin: 0; background: #fff; }
.at { font-family: 'alphaTab'; font-size: 34px; font-style: normal; font-weight: normal;
      line-height: 1; overflow: visible !important; }
.part { position: absolute; }
</style></head><body>
${parts
  .map(
    (p) =>
      `<div class="part" style="left:${p.x}px;top:${p.y}px;width:${p.width}px;height:${p.height}px">${p.renderResult}</div>`
  )
  .join("\n")}
</body></html>`;

const htmlFile = outPng.replace(/\.png$/i, "") + ".render.html";
writeFileSync(htmlFile, html);
execFileSync(
  findHeadlessChrome(),
  [
    "--no-sandbox",
    "--hide-scrollbars",
    "--virtual-time-budget=2000",
    `--window-size=${width},${height}`,
    `--screenshot=${resolve(outPng)}`,
    pathToFileURL(resolve(htmlFile)).href,
  ],
  { stdio: ["ignore", "ignore", "pipe"] }
);
console.log(`${outPng} (${width}x${height}, ${score.masterBars.length} bars)`);
