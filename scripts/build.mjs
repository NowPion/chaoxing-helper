import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const extSrcDir = path.join(rootDir, "extension");
const outDir = path.join(rootDir, "dist");
const iconsOutDir = path.join(outDir, "icons");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(iconsOutDir, { recursive: true });

for (const file of ["manifest.json", "background.js", "bridge.js", "popup.html", "popup.css"]) {
  fs.copyFileSync(path.join(extSrcDir, file), path.join(outDir, file));
}
for (const icon of ["icon16.png", "icon32.png", "icon48.png", "icon128.png"]) {
  fs.copyFileSync(path.join(rootDir, "assets/icons", icon), path.join(iconsOutDir, icon));
}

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
  loader: { ".css": "text", ".png": "dataurl", ".json": "json" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "__VUE_OPTIONS_API__": "true",
    "__VUE_PROD_DEVTOOLS__": "false",
    "__VUE_PROD_HYDRATION_MISMATCH_DETAILS__": "false"
  },
  charset: "utf8",
  minify: true
});

console.log(`Built Chrome MV3 extension in ${path.relative(rootDir, outDir)}/`);
