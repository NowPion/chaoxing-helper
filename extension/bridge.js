// ISOLATED world bridge script: connects MAIN world content script with chrome.storage, Service Worker & docked UI
import { createDockController } from "./dock.js";

(() => {
  if (window.__CX_HELPER_BRIDGE_READY__)
    return;
  window.__CX_HELPER_BRIDGE_READY__ = true;

  const TO_BRIDGE_EVENT = "cx-helper:to-bridge";
  const TO_MAIN_EVENT = "cx-helper:to-main";
  const STORAGE_KEYS = ["config", "globalConfig", "local_ai_answer_cache_v1"];
  const pendingRetryResponses = new Map();
  let retrySeq = 0;
  let tornDown = false;
  let dock = null;

  const isContextValid = () => {
    if (tornDown)
      return false;
    try {
      return Boolean(chrome?.runtime?.id);
    } catch {
      return false;
    }
  };

  const teardown = () => {
    if (tornDown)
      return;
    tornDown = true;
    window.removeEventListener(TO_BRIDGE_EVENT, handleBridgeEvent);
    pendingRetryResponses.clear();
    dock?.destroy();
  };

  dock = createDockController({ isContextValid });

  const sendToMain = (detail) => {
    window.dispatchEvent(new CustomEvent(TO_MAIN_EVENT, { detail }));
  };

  const pushInitialStorage = () => {
    if (!isContextValid())
      return teardown();
    try {
      chrome.storage.local.get(STORAGE_KEYS, (items) => {
        if (!isContextValid() || chrome.runtime.lastError)
          return;
        sendToMain({ type: "storage-init", items: items || {} });
      });
    } catch {
      teardown();
    }
  };

  const safeSendMessage = (payload, onSuccess, onInvalid) => {
    if (!isContextValid()) {
      teardown();
      onInvalid?.("扩展已重新加载，请刷新当前课程页面");
      return;
    }
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        if (!isContextValid()) {
          teardown();
          onInvalid?.("扩展已重新加载，请刷新当前课程页面");
          return;
        }
        if (chrome.runtime.lastError) {
          onInvalid?.(chrome.runtime.lastError.message);
          return;
        }
        onSuccess?.(response);
      });
    } catch {
      teardown();
      onInvalid?.("扩展已重新加载，请刷新当前课程页面");
    }
  };

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (!isContextValid())
        return teardown();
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
      dock?.syncStorageChange(changes);
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isContextValid()) {
        teardown();
        return false;
      }
      if (message?.type === "toggle-dock" && window === window.top) {
        dock?.toggle();
        sendResponse({ ok: true });
        return false;
      }
      if (message?.type === "expand-dock" && window === window.top) {
        dock?.expand();
        sendResponse({ ok: true });
        return false;
      }
      if (message?.type === "retry-failed") {
        const requestId = `retry_${Date.now()}_${++retrySeq}`;
        pendingRetryResponses.set(requestId, sendResponse);
        sendToMain({ type: "retry-failed", requestId });
        setTimeout(() => {
          const responder = pendingRetryResponses.get(requestId);
          if (responder) {
            pendingRetryResponses.delete(requestId);
            try {
              responder({ total: 0, succeeded: 0, timedOut: true });
            } catch {
            }
          }
        }, 12e4);
        return true;
      }
      return false;
    });
  } catch {
    teardown();
    return;
  }

  function handleBridgeEvent(event) {
    const detail = event?.detail;
    if (!detail || typeof detail !== "object")
      return;

    if (!isContextValid()) {
      teardown();
      if (detail.type === "http-request") {
        sendToMain({
          type: "http-response",
          id: detail.id,
          outcome: "error",
          error: "扩展已重新加载，请刷新当前课程页面"
        });
      }
      return;
    }

    if (detail.type === "storage-init-request") {
      pushInitialStorage();
      return;
    }

    if (detail.type === "storage-set") {
      if (typeof detail.key === "string") {
        try {
          chrome.storage.local.set({ [detail.key]: detail.value });
        } catch {
          teardown();
        }
      }
      return;
    }

    if (detail.type === "tab-state-update") {
      dock?.updateState(detail.state);
      safeSendMessage({ type: "tab-state-update", state: detail.state });
      return;
    }

    if (detail.type === "retry-failed-result") {
      const responder = pendingRetryResponses.get(detail.requestId);
      if (responder) {
        pendingRetryResponses.delete(detail.requestId);
        try {
          responder({ total: detail.total || 0, succeeded: detail.succeeded || 0 });
        } catch {
        }
      }
      return;
    }

    if (detail.type === "http-request") {
      safeSendMessage(
        {
          type: "http-request",
          id: detail.id,
          url: detail.url,
          method: detail.method,
          headers: detail.headers,
          data: detail.data,
          timeout: detail.timeout,
          responseType: detail.responseType
        },
        (response) => {
          sendToMain({
            type: "http-response",
            id: detail.id,
            ...(response || { outcome: "error", error: "Empty response from background worker" })
          });
        },
        (errMsg) => {
          sendToMain({
            type: "http-response",
            id: detail.id,
            outcome: "error",
            error: errMsg
          });
        }
      );
      return;
    }

    if (detail.type === "http-abort") {
      safeSendMessage({ type: "http-abort", id: detail.id });
    }
  }

  window.addEventListener(TO_BRIDGE_EVENT, handleBridgeEvent);
  pushInitialStorage();
})();
