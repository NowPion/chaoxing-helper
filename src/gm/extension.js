import elementPlusCss from "element-plus/dist/index.css";
import ttfTableData from "../../assets/table.json";

const TO_BRIDGE_EVENT = "cx-helper:to-bridge";
const TO_MAIN_EVENT = "cx-helper:to-main";

const resources = {
  ElementPlusStyle: elementPlusCss,
  ttf: JSON.stringify(ttfTableData)
};

const memoryStore = Object.create(null);
const pendingRequests = new Map();
const configListeners = new Set();
let reqSeq = 0;
let storageReady = false;
let resolveStorageReady;

const storageReadyPromise = new Promise((resolve) => {
  resolveStorageReady = resolve;
});

const markStorageReady = () => {
  if (storageReady)
    return;
  storageReady = true;
  resolveStorageReady();
};

const postToBridge = (detail) => {
  window.dispatchEvent(new CustomEvent(TO_BRIDGE_EVENT, { detail }));
};

const base64ToBlob = (base64, mimeType) => {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || "application/octet-stream" });
};

window.addEventListener(TO_MAIN_EVENT, (event) => {
  const detail = event?.detail;
  if (!detail || typeof detail !== "object")
    return;

  if (detail.type === "storage-init" || detail.type === "storage-sync") {
    const items = detail.items || {};
    for (const [k, v] of Object.entries(items)) {
      if (v === undefined || v === null)
        delete memoryStore[k];
      else
        memoryStore[k] = v;
    }
    if (detail.type === "storage-init") {
      markStorageReady();
    } else if (Object.prototype.hasOwnProperty.call(items, "config") && typeof items.config === "string") {
      configListeners.forEach((fn) => {
        try {
          fn(items.config);
        } catch {
        }
      });
    }
    return;
  }

  if (detail.type === "http-response") {
    const entry = pendingRequests.get(detail.id);
    if (!entry)
      return;
    pendingRequests.delete(detail.id);
    if (detail.outcome === "load") {
      const responseObj = {
        status: detail.status,
        statusText: detail.statusText || "",
        responseHeaders: detail.responseHeaders || "",
        responseText: detail.responseText || "",
        response: detail.isBlob && detail.blobBase64
          ? base64ToBlob(detail.blobBase64, detail.mimeType)
          : (detail.responseText || "")
      };
      entry.onload?.(responseObj);
    } else if (detail.outcome === "timeout") {
      entry.ontimeout?.();
    } else if (detail.outcome === "abort") {
      entry.onabort?.();
    } else {
      entry.onerror?.(new Error(detail.error || "Network error"));
    }
  }
});

// Request initial snapshot from ISOLATED bridge (and fallback after 1.5s if unavailable)
postToBridge({ type: "storage-init-request" });
setTimeout(markStorageReady, 1500);

export const whenStorageReady = () => storageReadyPromise;

export const onExternalConfigChange = (listener) => {
  configListeners.add(listener);
  return () => configListeners.delete(listener);
};

export const _GM_getResourceText = (name) => resources[name] ?? "";

export const _GM_getValue = (key, defaultValue) => (
  Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : defaultValue
);

export const _GM_setValue = (key, value) => {
  memoryStore[key] = value;
  postToBridge({ type: "storage-set", key, value });
};

export const _GM_info = {
  script: {
    name: "chaoxing-helper",
    author: "NowPion",
    namespace: "chaoxing-helper",
    version: "0.3.0",
    description: "超星学习通 / 知到智慧树网课辅助 Chrome 扩展（本地 Magpie AI 答题）"
  }
};

export const _GM_xmlhttpRequest = (details) => {
  const id = `req_${Date.now()}_${++reqSeq}`;
  pendingRequests.set(id, details);
  postToBridge({
    type: "http-request",
    id,
    url: details.url,
    method: details.method || "GET",
    headers: details.headers || {},
    data: details.data,
    timeout: details.timeout || 6e4,
    responseType: details.responseType || "text"
  });
  return {
    abort() {
      const entry = pendingRequests.get(id);
      if (entry) {
        pendingRequests.delete(id);
        postToBridge({ type: "http-abort", id });
        entry.onabort?.();
      }
    }
  };
};

export const _unsafeWindow = typeof window !== "undefined" ? window : globalThis;

export const getScriptInfo = () => ({ ..._GM_info.script });
