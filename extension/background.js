// MV3 Background Service Worker: proxies OpenAI-compatible API requests & course image fetches without CORS issues
const activeControllers = new Map();

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object")
    return false;

  if (message.type === "http-abort") {
    const entry = activeControllers.get(message.id);
    if (entry) {
      entry.abortedByCaller = true;
      entry.controller.abort();
      activeControllers.delete(message.id);
    }
    return false;
  }

  if (message.type === "http-request") {
    const controller = new AbortController();
    const state = { controller, timedOut: false, abortedByCaller: false };
    activeControllers.set(message.id, state);

    const timeoutMs = Number(message.timeout) > 0 ? Number(message.timeout) : 6e4;
    const timeoutId = setTimeout(() => {
      state.timedOut = true;
      controller.abort();
    }, timeoutMs);

    const method = (message.method || "GET").toUpperCase();
    const fetchOptions = {
      method,
      headers: message.headers || {},
      signal: controller.signal,
      credentials: message.responseType === "blob" ? "include" : "omit"
    };
    if (message.data !== undefined && method !== "GET" && method !== "HEAD") {
      fetchOptions.body = message.data;
    }

    fetch(message.url, fetchOptions)
      .then(async (res) => {
        clearTimeout(timeoutId);
        activeControllers.delete(message.id);
        const mimeType = res.headers.get("content-type") || "";
        if (message.responseType === "blob") {
          const buffer = await res.arrayBuffer();
          sendResponse({
            outcome: "load",
            status: res.status,
            statusText: res.statusText,
            isBlob: true,
            mimeType,
            blobBase64: arrayBufferToBase64(buffer)
          });
          return;
        }
        const responseText = await res.text();
        sendResponse({
          outcome: "load",
          status: res.status,
          statusText: res.statusText,
          responseText
        });
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        activeControllers.delete(message.id);
        if (state.timedOut) {
          sendResponse({ outcome: "timeout" });
        } else if (state.abortedByCaller || error?.name === "AbortError") {
          sendResponse({ outcome: "abort" });
        } else {
          sendResponse({ outcome: "error", error: error?.message || String(error) });
        }
      });

    return true;
  }

  return false;
});
