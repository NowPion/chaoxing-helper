// ISOLATED world bridge script: connects MAIN world content script with chrome.storage & Service Worker
(() => {
  const TO_BRIDGE_EVENT = "cx-helper:to-bridge";
  const TO_MAIN_EVENT = "cx-helper:to-main";
  const STORAGE_KEYS = ["config", "globalConfig", "local_ai_answer_cache_v1"];
  const pendingRetryResponses = new Map();
  let retrySeq = 0;

  const sendToMain = (detail) => {
    window.dispatchEvent(new CustomEvent(TO_MAIN_EVENT, { detail }));
  };

  const pushInitialStorage = () => {
    chrome.storage.local.get(STORAGE_KEYS, (items) => {
      if (chrome.runtime.lastError)
        return;
      sendToMain({ type: "storage-init", items: items || {} });
    });
  };

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local")
      return;
    const updated = {};
    let hasRelevant = false;
    for (const key of STORAGE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        updated[key] = changes[key].newValue;
        hasRelevant = true;
      }
    }
    if (hasRelevant) {
      sendToMain({ type: "storage-sync", items: updated });
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "retry-failed") {
      const requestId = `retry_${Date.now()}_${++retrySeq}`;
      pendingRetryResponses.set(requestId, sendResponse);
      sendToMain({ type: "retry-failed", requestId });
      setTimeout(() => {
        const responder = pendingRetryResponses.get(requestId);
        if (responder) {
          pendingRetryResponses.delete(requestId);
          responder({ total: 0, succeeded: 0, timedOut: true });
        }
      }, 12e4);
      return true;
    }
    return false;
  });

  window.addEventListener(TO_BRIDGE_EVENT, (event) => {
    const detail = event?.detail;
    if (!detail || typeof detail !== "object")
      return;

    if (detail.type === "storage-init-request") {
      pushInitialStorage();
      return;
    }

    if (detail.type === "storage-set") {
      if (typeof detail.key === "string") {
        chrome.storage.local.set({ [detail.key]: detail.value });
      }
      return;
    }

    if (detail.type === "tab-state-update") {
      chrome.runtime.sendMessage({ type: "tab-state-update", state: detail.state }, () => {
        void chrome.runtime.lastError;
      });
      return;
    }

    if (detail.type === "retry-failed-result") {
      const responder = pendingRetryResponses.get(detail.requestId);
      if (responder) {
        pendingRetryResponses.delete(detail.requestId);
        responder({ total: detail.total || 0, succeeded: detail.succeeded || 0 });
      }
      return;
    }

    if (detail.type === "http-request") {
      chrome.runtime.sendMessage({
        type: "http-request",
        id: detail.id,
        url: detail.url,
        method: detail.method,
        headers: detail.headers,
        data: detail.data,
        timeout: detail.timeout,
        responseType: detail.responseType
      }, (response) => {
        if (chrome.runtime.lastError) {
          sendToMain({
            type: "http-response",
            id: detail.id,
            outcome: "error",
            error: chrome.runtime.lastError.message
          });
          return;
        }
        sendToMain({
          type: "http-response",
          id: detail.id,
          ...(response || { outcome: "error", error: "Empty response from background worker" })
        });
      });
      return;
    }

    if (detail.type === "http-abort") {
      chrome.runtime.sendMessage({ type: "http-abort", id: detail.id });
    }
  });

  pushInitialStorage();
})();
