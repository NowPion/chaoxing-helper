import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const extSrcDir = path.join(rootDir, "extension");
const outDir = path.join(rootDir, "dist");
const iconsOutDir = path.join(outDir, "icons");
const guidesOutDir = path.join(outDir, "guides");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(iconsOutDir, { recursive: true });
fs.mkdirSync(guidesOutDir, { recursive: true });

for (const file of ["manifest.json", "background.js", "popup.html", "popup.css"]) {
  fs.copyFileSync(path.join(extSrcDir, file), path.join(outDir, file));
}
for (const icon of ["icon16.png", "icon32.png", "icon48.png", "icon128.png"]) {
  fs.copyFileSync(path.join(rootDir, "assets/icons", icon), path.join(iconsOutDir, icon));
}
for (const guide of ["deepseek-recharge.png", "deepseek-apikey.png"]) {
  fs.copyFileSync(path.join(rootDir, "assets/guides", guide), path.join(guidesOutDir, guide));
}

await build({
  entryPoints: [path.join(extSrcDir, "bridge.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome110"],
  outfile: path.join(outDir, "bridge.js"),
  charset: "utf8",
  minify: true
});

await build({
  entryPoints: [path.join(extSrcDir, "popup.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome110"],
  outfile: path.join(outDir, "popup.js"),
  charset: "utf8",
  minify: true
});

await build({
  entryPoints: [path.join(rootDir, "src/main.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome110"],
  outfile: path.join(outDir, "content-main.js"),
  loader: { ".json": "json" },
  charset: "utf8",
  minify: true
});

console.log(`Built Chrome MV3 extension in ${path.relative(rootDir, outDir)}/`);
