import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const extSrcDir = path.join(rootDir, "extension");
const outDir = path.join(rootDir, "dist-ext");
const iconsOutDir = path.join(outDir, "icons");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(iconsOutDir, { recursive: true });

const extensionAliasPlugin = {
  name: "extension-alias",
  setup(buildApi) {
    const globalsTarget = path.join(rootDir, "src/globals.ext.js");
    const gmTarget = path.join(rootDir, "src/gm/extension.js");

    buildApi.onResolve({ filter: /globals\.js$/ }, (args) => {
      const resolved = path.resolve(args.resolveDir, args.path);
      if (resolved === path.join(rootDir, "src/globals.js")) {
        return { path: globalsTarget };
      }
      return null;
    });

    buildApi.onResolve({ filter: /gm\/index\.js$/ }, (args) => {
      const resolved = path.resolve(args.resolveDir, args.path);
      if (resolved === path.join(rootDir, "src/gm/index.js")) {
        return { path: gmTarget };
      }
      return null;
    });
  }
};

// 1. Copy static extension files and icons
for (const file of ["manifest.json", "background.js", "bridge.js", "popup.html", "popup.css"]) {
  fs.copyFileSync(path.join(extSrcDir, file), path.join(outDir, file));
}
for (const icon of ["icon16.png", "icon32.png", "icon48.png", "icon128.png"]) {
  fs.copyFileSync(path.join(rootDir, "assets/icons", icon), path.join(iconsOutDir, icon));
}

// 2. Bundle Popup script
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

// 3. Bundle MAIN world content script (self-contained IIFE with zero window global pollution)
await build({
  entryPoints: [path.join(rootDir, "src/main.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome110"],
  outfile: path.join(outDir, "content-main.js"),
  plugins: [extensionAliasPlugin],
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
