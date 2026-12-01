import { md5 } from "../../globals.js";
import { getResourceText } from "../../runtime/bridge-client.js";
import Font from "../../vendor/typr.js";

function base64ToArrayBuffer(base64) {
  const data = window.atob(base64);
  const buffer = new ArrayBuffer(data.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < data.length; ++i) {
    bytes[i] = data.charCodeAt(i);
  }
  return buffer;
}

export function decrypt(iframeDocument) {
  const elements = iframeDocument.querySelectorAll(".font-cxsecret");
  if (!elements.length)
    return;
  const styles = iframeDocument.querySelectorAll("style");
  let tip;
  for (let i = 0; i < styles.length; i++) {
    if (styles[i].textContent?.includes("font-cxsecret")) {
      tip = styles[i];
      break;
    }
  }
  if (!tip)
    return;
  const fontData = tip.textContent?.match(/base64,([\w\W]+?)'/)?.[1];
  if (!fontData)
    return;

  const usedCodes = new Set();
  for (let i = 0; i < elements.length; i++) {
    const text = elements[i].textContent || "";
    for (let j = 0; j < text.length; j++) {
      const code = text.charCodeAt(j);
      if (code >= 19968 && code < 40870)
        usedCodes.add(code);
    }
  }
  if (!usedCodes.size) {
    elements.forEach((el) => el.classList.remove("font-cxsecret"));
    return;
  }

  const fontBuffer = base64ToArrayBuffer(fontData);
  const font = new Font(fontBuffer);
  const table = JSON.parse(getResourceText("ttf"));
  const match = {};
  usedCodes.forEach((code) => {
    const glyph = font.codeToGlyph(code);
    if (!glyph)
      return;
    const path = font.glyphToPath(glyph);
    const hash = md5(JSON.stringify(path)).slice(24);
    if (table[hash] !== undefined)
      match[code] = table[hash];
  });

  const matchEntries = Object.entries(match).map(([key, targetCode]) => [
    new RegExp(String.fromCharCode(Number(key)), "g"),
    String.fromCharCode(targetCode)
  ]);

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    let html = el.innerHTML;
    for (const [regExp, value] of matchEntries) {
      html = html.replace(regExp, value);
    }
    el.innerHTML = html;
    el.classList.remove("font-cxsecret");
  }
}
