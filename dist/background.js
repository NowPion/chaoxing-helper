// MV3 Background Service Worker: proxies OpenAI-compatible API requests, course images & per-tab status
const activeControllers = new Map();
const TAB_STATE_PREFIX = "tab_state_";

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session?.remove(`${TAB_STATE_PREFIX}${tabId}`);
});

chrome.action.onClicked.addListener(async (tab) => {
  const tabId = tab?.id;
  if (tabId === undefined)
    return;

  const toggled = await new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, { type: "toggle-dock" }, { frameId: 0 }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        resolve(false);
        return;
      }
      resolve(true);
    });
  });

  if (toggled)
    return;

  try {
    await chrome.storage.local.set({ ui_dock_minimized: false });
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["bridge.js"]
    });
  } catch {
    chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object")
    return false;

  if (message.type === "tab-state-update") {
    const tabId = sender.tab?.id;
    if (tabId !== undefined && message.state) {
      chrome.storage.session?.set({ [`${TAB_STATE_PREFIX}${tabId}`]: message.state });
      const failedCount = Array.isArray(message.state.questions)
        ? message.state.questions.filter((q) => q.answerStatus === "error").length
        : 0;
      const doneCount = Array.isArray(message.state.questions)
        ? message.state.questions.filter((q) => q.answerStatus === "success").length
        : 0;
      if (failedCount > 0) {
        chrome.action.setBadgeText({ tabId, text: `!${failedCount}` });
        chrome.action.setBadgeBackgroundColor({ tabId, color: "#dc2626" });
      } else if (doneCount > 0) {
        chrome.action.setBadgeText({ tabId, text: String(doneCount) });
        chrome.action.setBadgeBackgroundColor({ tabId, color: "#15803d" });
      } else {
        chrome.action.setBadgeText({ tabId, text: "" });
      }
    }
    return false;
  }

  if (message.type === "get-tab-state") {
    const tabId = message.tabId ?? sender.tab?.id;
    if (tabId === undefined) {
      sendResponse({ state: null });
      return false;
    }
    chrome.storage.session?.get([`${TAB_STATE_PREFIX}${tabId}`], (items) => {
      sendResponse({ state: items?.[`${TAB_STATE_PREFIX}${tabId}`] || null });
    });
    return true;
  }

  if (message.type === "retry-failed-tab") {
    const tabId = message.tabId ?? sender.tab?.id;
    if (tabId === undefined) {
      sendResponse({ ok: false, error: "no_tab" });
      return false;
    }
    chrome.tabs.sendMessage(tabId, { type: "retry-failed" }, (res) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      sendResponse({ ok: true, ...(res || {}) });
    });
    return true;
  }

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
