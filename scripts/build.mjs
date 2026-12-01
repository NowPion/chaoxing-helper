import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const header = fs.readFileSync(path.join(rootDir, "src/userscript-header.txt"), "utf8").trimEnd();
const outFile = path.join(rootDir, "dist/chaoxing-helper.user.js");

fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: [path.join(rootDir, "src/main.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  outfile: outFile,
  loader: { ".css": "text", ".png": "dataurl" },
  banner: { js: `${header}\n` },
  charset: "utf8",
  minify: false
});

console.log(`Built ${path.relative(rootDir, outFile)}`);
