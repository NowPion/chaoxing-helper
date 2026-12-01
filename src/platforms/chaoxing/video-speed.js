export const MIN_PLAYBACK_RATE = 0.5;
export const MAX_PLAYBACK_RATE = 16;
export const DEFAULT_PLAYBACK_RATE = 1;
const LONG_PRESS_MS = 300;
const SEEK_STEP_SECONDS = 5;
const TOAST_STYLE_ID = "cx-helper-speed-toast-style";
const TOAST_CLASS = "cx-helper-speed-toast";

export const clampPlaybackRate = (rate) => {
  const num = Number(rate);
  if (!Number.isFinite(num))
    return DEFAULT_PLAYBACK_RATE;
  const clamped = Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, num));
  return Math.round(clamped * 100) / 100;
};

export const stepPlaybackRate = (currentRate, delta) => {
  const base = clampPlaybackRate(currentRate);
  if (delta > 0 && base === 1)
    return clampPlaybackRate(1.5);
  return clampPlaybackRate(base + delta);
};

const isInInputElement = (event) => {
  const target = event?.target;
  if (!target || target.nodeType !== 1)
    return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable)
    return true;
  if (typeof target.closest === "function") {
    const editorSelectors = [".editor", "#editor", ".ace_editor", "#ace_editor", ".monaco-editor", "#monaco-editor", ".CodeMirror", "#CodeMirror", ".edui-editor"];
    if (editorSelectors.some((sel) => target.closest(sel)))
      return true;
  }
  return false;
};

const showSpeedToast = (targetDoc, message) => {
  try {
    const doc = targetDoc || document;
    if (!doc?.head || !doc?.body)
      return;
    if (!doc.getElementById(TOAST_STYLE_ID)) {
      const style = doc.createElement("style");
      style.id = TOAST_STYLE_ID;
      style.textContent = `
        .${TOAST_CLASS} {
          position: fixed;
          top: 10%;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(24, 36, 30, 0.88);
          color: #fff;
          padding: 7px 15px;
          border-radius: 999px;
          z-index: 2147483647;
          pointer-events: none;
          font-size: 13px;
          font-weight: 600;
          line-height: 1.4;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
          transition: opacity 0.25s ease;
        }
      `;
      doc.head.appendChild(style);
    }

    doc.querySelectorAll(`.${TOAST_CLASS}`).forEach((el) => el.remove());

    const el = doc.createElement("div");
    el.className = TOAST_CLASS;
    el.textContent = message;

    const fullscreenEl = doc.fullscreenElement
      || doc.webkitFullscreenElement
      || doc.mozFullScreenElement
      || doc.msFullscreenElement;
    (fullscreenEl || doc.body).appendChild(el);

    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 260);
    }, 1500);
  } catch {
  }
};

export const attachVideoSpeedController = ({
  mediaElement,
  mediaDocument,
  topDocument = document,
  signal,
  getConfiguredRate,
  isShortcutsEnabled,
  subscribeConfig,
  log
}) => {
  if (!mediaElement)
    return { dispose: () => {}, syncConfiguredRate: () => {} };

  let disposed = false;
  let desiredRate = clampPlaybackRate(getConfiguredRate?.() ?? DEFAULT_PLAYBACK_RATE);
  let holdTargetRate = Math.max(2, desiredRate);
  let originalRateBeforeHold = desiredRate;
  let isHoldingBoost = false;
  let arrowDownAt = 0;
  let applying = false;

  const toastDoc = topDocument || mediaDocument;

  const applyRate = (rate, silent = true) => {
    if (disposed || !mediaElement.isConnected)
      return;
    const next = clampPlaybackRate(rate);
    applying = true;
    try {
      if (Math.abs(mediaElement.playbackRate - next) > 0.01) {
        mediaElement.playbackRate = next;
      }
      if ("defaultPlaybackRate" in mediaElement) {
        mediaElement.defaultPlaybackRate = next;
      }
    } catch {
    } finally {
      applying = false;
    }
    if (!silent) {
      showSpeedToast(toastDoc, `当前播放倍速：${next}x`);
    }
  };

  const enforceDesiredRate = () => {
    if (disposed || applying)
      return;
    const activeTarget = isHoldingBoost ? holdTargetRate : desiredRate;
    if (Math.abs(mediaElement.playbackRate - activeTarget) > 0.01) {
      applyRate(activeTarget, true);
    }
  };

  const syncConfiguredRate = () => {
    if (disposed)
      return;
    const configured = clampPlaybackRate(getConfiguredRate?.() ?? DEFAULT_PLAYBACK_RATE);
    if (configured !== desiredRate) {
      desiredRate = configured;
      if (!isHoldingBoost) {
        applyRate(desiredRate, true);
      }
      log?.(`视频倍速已更新为 ${desiredRate}x`, "primary");
    }
  };

  const handleKeyDown = (event) => {
    if (disposed || !isShortcutsEnabled?.() || isInInputElement(event))
      return;

    if (event.code === "ArrowRight") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!arrowDownAt) {
        arrowDownAt = Date.now();
      }
      if (!isHoldingBoost && Date.now() - arrowDownAt >= LONG_PRESS_MS) {
        isHoldingBoost = true;
        originalRateBeforeHold = desiredRate;
        applyRate(holdTargetRate, true);
        showSpeedToast(toastDoc, `长按加速：${holdTargetRate}x`);
      }
      return;
    }

    if (event.code === "BracketRight") {
      event.preventDefault();
      event.stopImmediatePropagation();
      desiredRate = stepPlaybackRate(desiredRate, 0.5);
      applyRate(desiredRate, false);
      log?.(`快捷键调速：${desiredRate}x`, "primary");
      return;
    }

    if (event.code === "BracketLeft") {
      event.preventDefault();
      event.stopImmediatePropagation();
      desiredRate = stepPlaybackRate(desiredRate, -0.5);
      applyRate(desiredRate, false);
      log?.(`快捷键调速：${desiredRate}x`, "primary");
      return;
    }

    if (event.code === "KeyP" || event.key?.toLowerCase() === "p") {
      event.preventDefault();
      event.stopImmediatePropagation();
      desiredRate = 1;
      applyRate(1, true);
      showSpeedToast(toastDoc, "已恢复 1.0x 正常倍速");
      log?.("快捷键恢复 1.0x 倍速", "primary");
      return;
    }

    if (event.code === "Equal") {
      event.preventDefault();
      event.stopImmediatePropagation();
      holdTargetRate = clampPlaybackRate(holdTargetRate + 0.5);
      showSpeedToast(toastDoc, `长按目标倍速：${holdTargetRate}x`);
      return;
    }

    if (event.code === "Minus") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (holdTargetRate > MIN_PLAYBACK_RATE) {
        holdTargetRate = clampPlaybackRate(holdTargetRate - 0.5);
        showSpeedToast(toastDoc, `长按目标倍速：${holdTargetRate}x`);
      } else {
        showSpeedToast(toastDoc, `倍速已达到最小值 ${MIN_PLAYBACK_RATE}x`);
      }
    }
  };

  const handleKeyUp = (event) => {
    if (disposed || !isShortcutsEnabled?.() || isInInputElement(event))
      return;

    if (event.code === "ArrowRight") {
      event.preventDefault();
      event.stopImmediatePropagation();
      const pressDuration = arrowDownAt ? Date.now() - arrowDownAt : 0;
      if (arrowDownAt && pressDuration < LONG_PRESS_MS) {
        try {
          mediaElement.currentTime = Math.min(
            Number.isFinite(mediaElement.duration) ? mediaElement.duration : mediaElement.currentTime + SEEK_STEP_SECONDS,
            mediaElement.currentTime + SEEK_STEP_SECONDS
          );
          showSpeedToast(toastDoc, `快进 ${SEEK_STEP_SECONDS} 秒`);
        } catch {
        }
      }
      if (isHoldingBoost) {
        isHoldingBoost = false;
        desiredRate = originalRateBeforeHold;
        applyRate(desiredRate, true);
        showSpeedToast(toastDoc, `恢复 ${desiredRate}x 倍速`);
      }
      arrowDownAt = 0;
    }
  };

  const docs = [...new Set([topDocument, mediaDocument].filter(Boolean))];
  docs.forEach((doc) => {
    doc.addEventListener("keydown", handleKeyDown, true);
    doc.addEventListener("keyup", handleKeyUp, true);
  });

  mediaElement.addEventListener("ratechange", enforceDesiredRate);
  mediaElement.addEventListener("loadedmetadata", enforceDesiredRate);
  mediaElement.addEventListener("playing", enforceDesiredRate);

  const unsubscribeConfig = subscribeConfig?.(syncConfiguredRate);

  const dispose = () => {
    if (disposed)
      return;
    disposed = true;
    docs.forEach((doc) => {
      doc.removeEventListener("keydown", handleKeyDown, true);
      doc.removeEventListener("keyup", handleKeyUp, true);
    });
    mediaElement.removeEventListener("ratechange", enforceDesiredRate);
    mediaElement.removeEventListener("loadedmetadata", enforceDesiredRate);
    mediaElement.removeEventListener("playing", enforceDesiredRate);
    unsubscribeConfig?.();
    signal?.removeEventListener("abort", dispose);
  };

  signal?.addEventListener("abort", dispose, { once: true });

  applyRate(desiredRate, true);
  if (desiredRate !== 1) {
    log?.(`已应用视频倍速：${desiredRate}x`, "primary");
  }

  return { dispose, syncConfiguredRate };
};
