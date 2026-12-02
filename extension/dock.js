// Fixed top-right dock UI mounted inside a Shadow DOM host on top-level course pages
const DOCK_HOST_ID = "cx-helper-dock-host";
const DOCK_MINIMIZED_KEY = "ui_dock_minimized";
const DOCK_FAB_POS_KEY = "ui_dock_fab_pos";
const DOCK_MESSAGE_SOURCE = "cx-helper-dock";
const DEFAULT_FRAME_HEIGHT = 500;
const MIN_FRAME_HEIGHT = 260;
const VIEWPORT_MARGIN = 16;
const FAB_SIZE = 46;
const FAB_MARGIN = 8;
const DRAG_THRESHOLD_PX = 4;

const DOCK_STYLES = `
  :host {
    all: initial;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    display: block !important;
    pointer-events: none !important;
    font-family: "PingFang SC", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }

  .dock-panel {
    position: fixed;
    top: 8px;
    right: 8px;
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
    position: fixed;
    top: 8px;
    right: 8px;
    pointer-events: auto;
    width: ${FAB_SIZE}px;
    height: ${FAB_SIZE}px;
    padding: 0;
    border-radius: 14px;
    border: 1px solid #b9dac9;
    background: #ffffff;
    box-shadow: 0 8px 22px rgba(24, 36, 30, 0.16), 0 2px 6px rgba(24, 36, 30, 0.08);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: grab;
    touch-action: none;
    user-select: none;
    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
  }

  .dock-fab[hidden] {
    display: none;
  }

  .dock-fab:hover:not(.is-dragging) {
    transform: translateY(-1px) scale(1.04);
    border-color: #2d6a4f;
    box-shadow: 0 10px 26px rgba(45, 106, 79, 0.24);
  }

  .dock-fab.is-dragging {
    cursor: grabbing;
    transition: none;
    transform: scale(1.06);
    border-color: #2d6a4f;
    box-shadow: 0 14px 32px rgba(45, 106, 79, 0.28);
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
    pointer-events: none;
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
    pointer-events: none;
  }

  .fab-badge.is-error {
    background: #c93b4b;
  }

  .fab-badge[hidden] {
    display: none;
  }
`;

const clampFabPos = (pos) => {
  const maxX = Math.max(FAB_MARGIN, window.innerWidth - FAB_SIZE - FAB_MARGIN);
  const maxY = Math.max(FAB_MARGIN, window.innerHeight - FAB_SIZE - FAB_MARGIN);
  return {
    x: Math.round(Math.min(maxX, Math.max(FAB_MARGIN, Number(pos.x) || FAB_MARGIN))),
    y: Math.round(Math.min(maxY, Math.max(FAB_MARGIN, Number(pos.y) || FAB_MARGIN)))
  };
};

const isValidPos = (val) => val && typeof val === "object" && Number.isFinite(Number(val.x)) && Number.isFinite(Number(val.y));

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
  let fabPos = null;
  let lastDesiredHeight = DEFAULT_FRAME_HEIGHT;
  let frameLoaded = false;
  let destroyed = false;
  let extensionOrigin = "";

  const applyFrameHeight = () => {
    if (!frameEl)
      return;
    const maxHeight = Math.max(MIN_FRAME_HEIGHT, window.innerHeight - VIEWPORT_MARGIN);
    const clamped = Math.min(Math.max(lastDesiredHeight, MIN_FRAME_HEIGHT), maxHeight);
    frameEl.style.height = `${clamped}px`;
  };

  const requestFrameMeasure = () => {
    if (!frameLoaded || !frameEl?.contentWindow || !extensionOrigin)
      return;
    try {
      frameEl.contentWindow.postMessage({ source: DOCK_MESSAGE_SOURCE, type: "measure" }, extensionOrigin);
    } catch {
    }
  };

  const applyFabPosition = () => {
    if (!fabEl)
      return;
    if (!fabPos) {
      fabEl.style.left = "";
      fabEl.style.top = "8px";
      fabEl.style.right = "8px";
      return;
    }
    const clamped = clampFabPos(fabPos);
    fabPos = clamped;
    fabEl.style.left = `${clamped.x}px`;
    fabEl.style.top = `${clamped.y}px`;
    fabEl.style.right = "auto";
  };

  const persistFabPosition = () => {
    if (!fabPos || !isContextValid())
      return;
    try {
      chrome.storage.local.set({ [DOCK_FAB_POS_KEY]: fabPos });
    } catch {
    }
  };

  const renderVisibility = () => {
    if (!panelEl || !fabEl)
      return;
    panelEl.hidden = minimized;
    fabEl.hidden = !minimized;
    if (minimized) {
      applyFabPosition();
    } else {
      applyFrameHeight();
      requestFrameMeasure();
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
    if (minimized) {
      if (fabPos)
        applyFabPosition();
    } else {
      applyFrameHeight();
    }
  };

  const bindFabDrag = (buttonEl) => {
    let activePointerId = null;
    let startClientX = 0;
    let startClientY = 0;
    let startLeft = 0;
    let startTop = 0;
    let moved = false;
    let suppressNextClick = false;

    const finishDrag = (e) => {
      if (activePointerId === null || (e && e.pointerId !== activePointerId))
        return;
      try {
        buttonEl.releasePointerCapture(activePointerId);
      } catch {
      }
      activePointerId = null;
      buttonEl.classList.remove("is-dragging");
      if (moved) {
        suppressNextClick = true;
        persistFabPosition();
        setTimeout(() => {
          suppressNextClick = false;
        }, 0);
      }
    };

    buttonEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse")
        return;
      const rect = buttonEl.getBoundingClientRect();
      activePointerId = e.pointerId;
      startClientX = e.clientX;
      startClientY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;
      moved = false;
      try {
        buttonEl.setPointerCapture(e.pointerId);
      } catch {
      }
    });

    buttonEl.addEventListener("pointermove", (e) => {
      if (activePointerId === null || e.pointerId !== activePointerId)
        return;
      const dx = e.clientX - startClientX;
      const dy = e.clientY - startClientY;
      if (!moved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX)
          return;
        moved = true;
        buttonEl.classList.add("is-dragging");
      }
      fabPos = clampFabPos({ x: startLeft + dx, y: startTop + dy });
      applyFabPosition();
    });

    buttonEl.addEventListener("pointerup", finishDrag);
    buttonEl.addEventListener("pointercancel", finishDrag);

    buttonEl.addEventListener("click", (e) => {
      if (suppressNextClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClick = false;
        return;
      }
      setMinimized(false, true);
    });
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
    host.style.cssText = "position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;margin:0!important;padding:0!important;pointer-events:none!important;";
    const shadow = host.attachShadow({ mode: "closed" });

    const styleEl = document.createElement("style");
    styleEl.textContent = DOCK_STYLES;

    panelEl = document.createElement("div");
    panelEl.className = "dock-panel";

    frameLoaded = false;
    frameEl = document.createElement("iframe");
    frameEl.className = "dock-frame";
    frameEl.title = "chaoxing-helper";
    frameEl.addEventListener("load", () => {
      frameLoaded = true;
      if (!minimized)
        requestFrameMeasure();
    });
    frameEl.src = popupUrl;
    panelEl.appendChild(frameEl);

    fabEl = document.createElement("button");
    fabEl.type = "button";
    fabEl.className = "dock-fab";
    fabEl.title = "点击展开，按住可拖动位置";
    fabEl.setAttribute("aria-label", "展开或拖动 chaoxing-helper");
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

    bindFabDrag(fabEl);

    shadow.appendChild(styleEl);
    shadow.appendChild(panelEl);
    shadow.appendChild(fabEl);
    parent.appendChild(host);

    renderVisibility();

    try {
      chrome.storage.local.get([DOCK_MINIMIZED_KEY, DOCK_FAB_POS_KEY], (items) => {
        if (destroyed || !isContextValid() || chrome.runtime.lastError)
          return;
        if (isValidPos(items?.[DOCK_FAB_POS_KEY])) {
          fabPos = clampFabPos(items[DOCK_FAB_POS_KEY]);
          applyFabPosition();
        }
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
      if (Object.prototype.hasOwnProperty.call(changes, DOCK_FAB_POS_KEY)) {
        const nextPos = changes[DOCK_FAB_POS_KEY].newValue;
        if (isValidPos(nextPos)) {
          fabPos = clampFabPos(nextPos);
          applyFabPosition();
        }
      }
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
