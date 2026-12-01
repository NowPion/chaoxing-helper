// Fixed top-right dock UI mounted inside a Shadow DOM host on top-level course pages
const DOCK_HOST_ID = "cx-helper-dock-host";
const DOCK_MINIMIZED_KEY = "ui_dock_minimized";
const DOCK_MESSAGE_SOURCE = "cx-helper-dock";
const DEFAULT_FRAME_HEIGHT = 500;
const MIN_FRAME_HEIGHT = 260;
const VIEWPORT_MARGIN = 16;

const DOCK_STYLES = `
  :host {
    all: initial;
    position: fixed !important;
    top: 8px !important;
    right: 8px !important;
    z-index: 2147483647 !important;
    display: block !important;
    pointer-events: none !important;
    font-family: "PingFang SC", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }

  .dock-panel {
    pointer-events: auto;
    width: 400px;
    max-width: calc(100vw - 16px);
    max-height: calc(100vh - 16px);
    border-radius: 14px;
    overflow: hidden;
    background: #f5f7f4;
    border: 1px solid rgba(45, 106, 79, 0.24);
    box-shadow: 0 12px 32px rgba(24, 36, 30, 0.16), 0 2px 8px rgba(24, 36, 30, 0.08);
    transform-origin: top right;
  }

  .dock-panel[hidden] {
    display: none;
  }

  .dock-frame {
    display: block;
    width: 100%;
    height: ${DEFAULT_FRAME_HEIGHT}px;
    max-height: calc(100vh - 16px);
    border: 0;
    background: #f5f7f4;
  }

  .dock-fab {
    pointer-events: auto;
    position: relative;
    width: 46px;
    height: 46px;
    padding: 0;
    border-radius: 14px;
    border: 1px solid #b9dac9;
    background: #ffffff;
    box-shadow: 0 8px 22px rgba(24, 36, 30, 0.16), 0 2px 6px rgba(24, 36, 30, 0.08);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
  }

  .dock-fab[hidden] {
    display: none;
  }

  .dock-fab:hover {
    transform: translateY(-1px) scale(1.04);
    border-color: #2d6a4f;
    box-shadow: 0 10px 26px rgba(45, 106, 79, 0.24);
  }

  .dock-fab:active {
    transform: scale(0.97);
  }

  .dock-fab img {
    width: 32px;
    height: 32px;
    object-fit: contain;
    user-select: none;
    pointer-events: none;
  }

  .fab-dot {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    background: #9fb0a6;
    box-sizing: border-box;
  }

  .fab-dot.is-active {
    background: #1f7a4c;
  }

  .fab-dot.is-error {
    background: #c93b4b;
  }

  .fab-badge {
    position: absolute;
    top: -6px;
    right: -6px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: #1f7a4c;
    color: #ffffff;
    font-size: 10px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
    box-sizing: border-box;
  }

  .fab-badge.is-error {
    background: #c93b4b;
  }

  .fab-badge[hidden] {
    display: none;
  }
`;

export function createDockController({ isContextValid }) {
  if (window !== window.top) {
    return {
      toggle: () => {},
      expand: () => {},
      updateState: () => {},
      syncStorageChange: () => {},
      destroy: () => {}
    };
  }

  let host = null;
  let panelEl = null;
  let frameEl = null;
  let fabEl = null;
  let fabDotEl = null;
  let fabBadgeEl = null;
  let minimized = false;
  let lastDesiredHeight = DEFAULT_FRAME_HEIGHT;
  let destroyed = false;
  let extensionOrigin = "";

  const applyFrameHeight = () => {
    if (!frameEl)
      return;
    const maxHeight = Math.max(MIN_FRAME_HEIGHT, window.innerHeight - VIEWPORT_MARGIN);
    const clamped = Math.min(Math.max(lastDesiredHeight, MIN_FRAME_HEIGHT), maxHeight);
    frameEl.style.height = `${clamped}px`;
  };

  const renderVisibility = () => {
    if (!panelEl || !fabEl)
      return;
    panelEl.hidden = minimized;
    fabEl.hidden = !minimized;
    if (!minimized) {
      applyFrameHeight();
      try {
        frameEl?.contentWindow?.postMessage({ source: DOCK_MESSAGE_SOURCE, type: "measure" }, extensionOrigin || "*");
      } catch {
      }
    }
  };

  const setMinimized = (nextMinimized, persist = true) => {
    minimized = Boolean(nextMinimized);
    renderVisibility();
    if (persist && isContextValid()) {
      try {
        chrome.storage.local.set({ [DOCK_MINIMIZED_KEY]: minimized });
      } catch {
      }
    }
  };

  const handleWindowMessage = (event) => {
    if (destroyed || !frameEl || event.source !== frameEl.contentWindow)
      return;
    if (extensionOrigin && event.origin !== extensionOrigin)
      return;
    const data = event.data;
    if (!data || data.source !== DOCK_MESSAGE_SOURCE)
      return;

    if (data.type === "minimize") {
      setMinimized(true, true);
    } else if (data.type === "resize" && Number.isFinite(Number(data.height))) {
      lastDesiredHeight = Math.ceil(Number(data.height));
      applyFrameHeight();
    }
  };

  const handleWindowResize = () => {
    if (!minimized) {
      applyFrameHeight();
    }
  };

  const mountDom = () => {
    if (destroyed || host || !isContextValid())
      return;
    const parent = document.documentElement;
    if (!parent)
      return;

    const existing = document.getElementById(DOCK_HOST_ID);
    if (existing)
      existing.remove();

    let popupUrl;
    let iconUrl;
    try {
      popupUrl = chrome.runtime.getURL("popup.html?mode=dock");
      iconUrl = chrome.runtime.getURL("icons/icon48.png");
      extensionOrigin = new URL(popupUrl).origin;
    } catch {
      return;
    }

    host = document.createElement("div");
    host.id = DOCK_HOST_ID;
    host.style.cssText = "position:fixed!important;top:8px!important;right:8px!important;z-index:2147483647!important;display:block!important;width:auto!important;height:auto!important;margin:0!important;padding:0!important;pointer-events:none!important;";
    const shadow = host.attachShadow({ mode: "closed" });

    const styleEl = document.createElement("style");
    styleEl.textContent = DOCK_STYLES;

    panelEl = document.createElement("div");
    panelEl.className = "dock-panel";

    frameEl = document.createElement("iframe");
    frameEl.className = "dock-frame";
    frameEl.src = popupUrl;
    frameEl.title = "chaoxing-helper";
    panelEl.appendChild(frameEl);

    fabEl = document.createElement("button");
    fabEl.type = "button";
    fabEl.className = "dock-fab";
    fabEl.title = "点击展开 chaoxing-helper";
    fabEl.setAttribute("aria-label", "展开 chaoxing-helper");
    fabEl.hidden = true;

    const imgEl = document.createElement("img");
    imgEl.src = iconUrl;
    imgEl.alt = "chaoxing-helper";
    imgEl.draggable = false;

    fabDotEl = document.createElement("span");
    fabDotEl.className = "fab-dot";

    fabBadgeEl = document.createElement("span");
    fabBadgeEl.className = "fab-badge";
    fabBadgeEl.hidden = true;

    fabEl.appendChild(imgEl);
    fabEl.appendChild(fabDotEl);
    fabEl.appendChild(fabBadgeEl);

    fabEl.addEventListener("click", () => setMinimized(false, true));

    shadow.appendChild(styleEl);
    shadow.appendChild(panelEl);
    shadow.appendChild(fabEl);
    parent.appendChild(host);

    renderVisibility();

    try {
      chrome.storage.local.get([DOCK_MINIMIZED_KEY], (items) => {
        if (destroyed || !isContextValid() || chrome.runtime.lastError)
          return;
        if (typeof items?.[DOCK_MINIMIZED_KEY] === "boolean") {
          minimized = items[DOCK_MINIMIZED_KEY];
          renderVisibility();
        }
      });
    } catch {
    }
  };

  window.addEventListener("message", handleWindowMessage);
  window.addEventListener("resize", handleWindowResize);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountDom, { once: true });
  } else {
    mountDom();
  }

  return {
    toggle() {
      if (destroyed)
        return;
      if (!host)
        mountDom();
      setMinimized(!minimized, true);
    },

    expand() {
      if (destroyed)
        return;
      if (!host)
        mountDom();
      setMinimized(false, true);
    },

    updateState(state) {
      if (destroyed || !fabDotEl || !fabBadgeEl)
        return;
      if (!state) {
        fabDotEl.className = "fab-dot";
        fabBadgeEl.hidden = true;
        return;
      }
      const questions = Array.isArray(state.questions) ? state.questions : [];
      const failedCount = questions.filter((q) => q.answerStatus === "error").length;
      const doneCount = questions.filter((q) => q.answerStatus === "success").length;

      if (failedCount > 0) {
        fabDotEl.className = "fab-dot is-error";
        fabBadgeEl.className = "fab-badge is-error";
        fabBadgeEl.textContent = `!${failedCount}`;
        fabBadgeEl.hidden = false;
      } else if (doneCount > 0) {
        fabDotEl.className = "fab-dot is-active";
        fabBadgeEl.className = "fab-badge";
        fabBadgeEl.textContent = String(doneCount);
        fabBadgeEl.hidden = false;
      } else {
        fabDotEl.className = "fab-dot is-active";
        fabBadgeEl.hidden = true;
      }
    },

    syncStorageChange(changes) {
      if (destroyed)
        return;
      if (Object.prototype.hasOwnProperty.call(changes, DOCK_MINIMIZED_KEY)) {
        const nextVal = Boolean(changes[DOCK_MINIMIZED_KEY].newValue);
        if (nextVal !== minimized) {
          minimized = nextVal;
          renderVisibility();
        }
      }
    },

    destroy() {
      if (destroyed)
        return;
      destroyed = true;
      window.removeEventListener("message", handleWindowMessage);
      window.removeEventListener("resize", handleWindowResize);
      if (host) {
        host.remove();
        host = null;
      }
      panelEl = null;
      frameEl = null;
      fabEl = null;
      fabDotEl = null;
      fabBadgeEl = null;
    }
  };
}
