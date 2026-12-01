export const _GM_getResourceText = typeof GM_getResourceText !== "undefined" ? GM_getResourceText : undefined;
export const _GM_getValue = typeof GM_getValue !== "undefined" ? GM_getValue : undefined;
export const _GM_info = typeof GM_info !== "undefined" ? GM_info : undefined;
export const _GM_setValue = typeof GM_setValue !== "undefined" ? GM_setValue : undefined;
export const _GM_xmlhttpRequest = typeof GM_xmlhttpRequest !== "undefined" ? GM_xmlhttpRequest : undefined;
export const _unsafeWindow = typeof unsafeWindow !== "undefined" ? unsafeWindow : (typeof window !== "undefined" ? window : globalThis);

export const whenStorageReady = () => Promise.resolve();

export const onExternalConfigChange = () => () => {};

export const getScriptInfo = () => ({
  name: _GM_info?.script?.name || "chaoxing-helper",
  author: _GM_info?.script?.author || "NowPion",
  namespace: _GM_info?.script?.namespace || "chaoxing-helper",
  version: _GM_info?.script?.version || "0.3.0",
  description: _GM_info?.script?.description || ""
});
