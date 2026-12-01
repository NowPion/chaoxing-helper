export const MIN_PLAYBACK_RATE = 0.5;
export const MAX_PLAYBACK_RATE = 16;
export const DEFAULT_PLAYBACK_RATE = 1;

export const clampPlaybackRate = (rate) => {
  const num = Number(rate);
  if (!Number.isFinite(num))
    return DEFAULT_PLAYBACK_RATE;
  const clamped = Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, num));
  return Math.round(clamped * 100) / 100;
};

export const attachVideoSpeedController = ({
  mediaElement,
  signal,
  getConfiguredRate,
  subscribeConfig,
  log
}) => {
  if (!mediaElement)
    return { dispose: () => {}, syncConfiguredRate: () => {} };

  let disposed = false;
  let desiredRate = clampPlaybackRate(getConfiguredRate?.() ?? DEFAULT_PLAYBACK_RATE);
  let applying = false;

  const applyRate = (rate) => {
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
  };

  const enforceDesiredRate = () => {
    if (disposed || applying)
      return;
    if (Math.abs(mediaElement.playbackRate - desiredRate) > 0.01) {
      applyRate(desiredRate);
    }
  };

  const syncConfiguredRate = () => {
    if (disposed)
      return;
    const configured = clampPlaybackRate(getConfiguredRate?.() ?? DEFAULT_PLAYBACK_RATE);
    if (configured !== desiredRate) {
      desiredRate = configured;
      applyRate(desiredRate);
      log?.(`视频倍速已更新为 ${desiredRate}x`, "primary");
    }
  };

  mediaElement.addEventListener("ratechange", enforceDesiredRate);
  mediaElement.addEventListener("loadedmetadata", enforceDesiredRate);
  mediaElement.addEventListener("playing", enforceDesiredRate);

  const unsubscribeConfig = subscribeConfig?.(syncConfiguredRate);

  const dispose = () => {
    if (disposed)
      return;
    disposed = true;
    mediaElement.removeEventListener("ratechange", enforceDesiredRate);
    mediaElement.removeEventListener("loadedmetadata", enforceDesiredRate);
    mediaElement.removeEventListener("playing", enforceDesiredRate);
    unsubscribeConfig?.();
    signal?.removeEventListener("abort", dispose);
  };

  signal?.addEventListener("abort", dispose, { once: true });

  applyRate(desiredRate);
  if (desiredRate !== 1) {
    log?.(`已应用视频倍速：${desiredRate}x`, "primary");
  }

  return { dispose, syncConfiguredRate };
};
