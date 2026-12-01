export const sleep = (second) => new Promise((resolve) => setTimeout(resolve, second * 1e3));

const pad = (n) => (n < 10 ? `0${n}` : n.toString());

export const formatDateTime = (dt) => {
  const hours = dt.getHours();
  const minutes = dt.getMinutes();
  const seconds = dt.getSeconds();
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

export const getDateTime = () => formatDateTime(new Date());

export function extractRawTextFromElement(element) {
  if (!element)
    return "";
  const visit = (node) => {
    if (node.nodeType === 3 || node.nodeType === 4)
      return node.nodeValue || "";
    if (node.nodeType === 11) {
      return Array.from(node.childNodes).map(visit).join("");
    }
    if (node.nodeType !== 1)
      return "";
    const tag = node.tagName.toLowerCase();
    if (tag === "img") {
      const src = node.getAttribute("src");
      return src == null ? "<img>" : `<img src="${src}">`;
    }
    if (tag === "br")
      return "\n";
    return Array.from(node.childNodes).map(visit).join("");
  };
  return visit(element);
}

export function extractRawTextFromHtml(html, ownerDocument) {
  if (html == null || html === "")
    return "";
  const documentRef = ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!documentRef)
    return html;
  const container = documentRef.createElement("div");
  container.innerHTML = html;
  return extractRawTextFromElement(container);
}

export function stripOptionLabel(text) {
  if (text == null)
    return "";
  return text.replace(/^\s*[A-Za-z]\s*[.．、:：\]\)]/, "");
}

export function stripQuestionTypeLabel(text) {
  if (text == null)
    return "";
  return text.replace(
    /^\s*[【\[]\s*(?:(?:单选|多选|单项选择|多项选择|选择|判断|填空|简答|问答|论述|计算|分析|阅读理解|完形填空|排序|连线|其它|其他)题|名词解释)\s*[】\]]/u,
    ""
  );
}

export function extractJudgementToken(element, text = "") {
  const values = [text];
  if (element) {
    const collect = (candidate) => values.push(
      candidate.getAttribute("aria-label") || "",
      candidate.getAttribute("data") || "",
      candidate.getAttribute("data-value") || "",
      candidate.getAttribute("value") || "",
      candidate.getAttribute("title") || "",
      candidate.textContent || ""
    );
    collect(element);
    if (typeof element.querySelectorAll === "function") {
      element.querySelectorAll("[aria-label],[data],[data-value],[value],[title]").forEach(collect);
    }
  }
  const normalizeValue = (value) => value.trim().toLowerCase().replace(/^[a-z0-9]+[.．、:：\]\)]\s*/i, "").replace(/[\s.．、:：()[\]{}]/g, "");
  for (const value of values) {
    const normalized = normalizeValue(value);
    if (/^(?:正确|是|对|√|t|true|right)$/.test(normalized) || /^(?:正确|是|对)选择$/.test(normalized))
      return "对";
    if (/^(?:错误|否|错|×|x|f|false|wrong)$/.test(normalized) || /^(?:错误|否|错)选择$/.test(normalized))
      return "错";
  }
  return "";
}

export const escapeHtmlText = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

export const sanitizeDisplayHtml = (raw) => {
  const placeholders = [];
  const withPlaceholders = String(raw ?? "").replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (_match, src) => {
    const trimmed = String(src || "").trim();
    if (/^(?:https?:\/\/|\/|data:image\/)/i.test(trimmed)) {
      const token = `__IMG_PLACEHOLDER_${placeholders.length}__`;
      placeholders.push(`<img src="${escapeHtmlText(trimmed)}" style="max-width:100%;max-height:120px;vertical-align:middle;" />`);
      return token;
    }
    return "[图片]";
  }).replace(/<br\s*\/?>/gi, "\n");
  let escaped = escapeHtmlText(withPlaceholders).replace(/\n/g, "<br/>");
  placeholders.forEach((tag, idx) => {
    escaped = escaped.replace(`__IMG_PLACEHOLDER_${idx}__`, tag);
  });
  return escaped;
};
