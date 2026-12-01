// ==UserScript==
// @name         🥇超星学习通｜知到智慧树--网课小助手|本地 Magpie AI 答题|图片识图|自动跳转任务点
// @namespace    chaoxing-helper
// @version      0.3.0
// @author       NowPion
// @description  🫧 支持超星学习通与知到智慧树。🚀 视频自动播放与弹题作答、文档/电子书阅读、章节测试/作业/考试自动作答；全面接入本地 Docker Magpie（OpenAI 兼容接口），支持多模态识图、LRU 缓存、失败自动重试与零第三方上报。
// @license      MIT
// @icon         https://raw.githubusercontent.com/NowPion/chaoxing-helper/main/assets/icons/icon128.png
// @match        *://*.chaoxing.com/*
// @match        *://*.edu.cn/*
// @match        *://*.nbdlib.cn/*
// @match        *://*.hnsyu.net/*
// @match        *://*.gdhkmooc.com/*
// @match        *://*.zhihuishu.com/*
// @require      https://lib.baomitu.com/vue/3.4.31/vue.global.prod.js
// @require      https://lib.baomitu.com/vue-demi/0.14.7/index.iife.js
// @require      data:application/javascript,window.Vue%3DVue%3B
// @require      https://lib.baomitu.com/element-plus/2.7.2/index.full.min.js
// @require      https://lib.baomitu.com/pinia/2.3.1/pinia.iife.min.js
// @require      https://lib.baomitu.com/rxjs/7.8.2/rxjs.umd.min.js
// @require      https://lib.baomitu.com/blueimp-md5/2.19.0/js/md5.min.js
// @resource     ElementPlusStyle  https://lib.baomitu.com/element-plus/2.8.2/index.min.css
// @resource     ttf               https://www.forestpolice.org/ttf/2.0/table.json
// @connect      127.0.0.1
// @connect      localhost
// @connect      chaoxing.com
// @connect      ananas.chaoxing.com
// @connect      cldisk.com
// @connect      zhihuishu.com
// @connect      edu.cn
// @grant        GM_getResourceText
// @grant        GM_getValue
// @grant        GM_info
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

(() => {
  // src/globals.js
  var _Vue = typeof Vue !== "undefined" ? Vue : globalThis.Vue;
  var _Pinia = typeof Pinia !== "undefined" ? Pinia : globalThis.Pinia;
  var _rxjs = typeof rxjs !== "undefined" ? rxjs : globalThis.rxjs;
  var _md5 = typeof md5 !== "undefined" ? md5 : globalThis.md5;
  var _ElementPlus = typeof ElementPlus !== "undefined" ? ElementPlus : globalThis.ElementPlus;

  // src/gm/index.js
  var _GM_getResourceText = typeof GM_getResourceText !== "undefined" ? GM_getResourceText : void 0;
  var _GM_getValue = typeof GM_getValue !== "undefined" ? GM_getValue : void 0;
  var _GM_info = typeof GM_info !== "undefined" ? GM_info : void 0;
  var _GM_setValue = typeof GM_setValue !== "undefined" ? GM_setValue : void 0;
  var _GM_xmlhttpRequest = typeof GM_xmlhttpRequest !== "undefined" ? GM_xmlhttpRequest : void 0;
  var _unsafeWindow = typeof unsafeWindow !== "undefined" ? unsafeWindow : typeof window !== "undefined" ? window : globalThis;
  var whenStorageReady = () => Promise.resolve();
  var onExternalConfigChange = () => () => {
  };
  var getScriptInfo = () => ({
    name: _GM_info?.script?.name || "chaoxing-helper",
    author: _GM_info?.script?.author || "NowPion",
    namespace: _GM_info?.script?.namespace || "chaoxing-helper",
    version: _GM_info?.script?.version || "0.3.0",
    description: _GM_info?.script?.description || ""
  });

  // src/platforms/zhihuishu/hooks.js
  var hookWebpack = () => {
    const originCall = _unsafeWindow.Function.prototype.call;
    let hooked = false;
    _unsafeWindow.Function.prototype.call = function(...args) {
      const result = originCall.apply(this, args);
      if (!hooked && args[0]?.a?.version === "2.5.0") {
        hooked = true;
        _unsafeWindow.Function.prototype.call = originCall;
        const install = args[1].exports.a.install;
        args[1].exports.a.install = function(...installArgs) {
          installArgs[0].mixin({
            mounted() {
              this.$el.__Ivue__ = this;
            }
          });
          return install.apply(this, installArgs);
        };
        return result;
      }
      return result;
    };
  };
  var hookError = () => {
    const oldset = _unsafeWindow.setInterval;
    const oldout = _unsafeWindow.setTimeout;
    _unsafeWindow.setInterval = function(...args) {
      const err = new Error();
      if (err.stack && err.stack.includes("checkoutNotTrustScript")) {
        return -1;
      }
      return oldset.call(this, ...args);
    };
    _unsafeWindow.setTimeout = function(...args) {
      const err = new Error();
      if (err.stack && err.stack.includes("checkoutNotTrustScript")) {
        return -1;
      }
      return oldout.call(this, ...args);
    };
  };
  var XMLHttpRequestInterceptor = class {
    constructor(urlList, callback) {
      this.originalOpen = XMLHttpRequest.prototype.open;
      this.callback = callback;
      this.intercept(urlList);
    }
    intercept(urlList) {
      const self = this;
      XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        self.originalOpen.apply(this, [method, url, ...rest]);
        const targetUrl = String(url ?? "");
        const shouldIntercept = urlList.some((urlItem) => targetUrl.includes(urlItem));
        if (shouldIntercept) {
          this.addEventListener("load", () => {
            self.callback(this.responseText);
          }, { once: true });
        }
      };
    }
  };

  // src/ai/endpoints.js
  var DEFAULT_LOCAL_API_URL = "http://127.0.0.1:3425/v1/chat/completions";
  var DEFAULT_LOCAL_MODEL = "auto";
  var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  var apiError = (message, status) => ({
    success: false,
    data: null,
    error: {
      code: status && status >= 400 ? `HTTP_${status}` : "CLIENT_ERROR",
      message,
      details: null
    },
    meta: null
  });
  var resolveOpenAiEndpoints = (rawUrl) => {
    const baseUrl = new URL(String(rawUrl || DEFAULT_LOCAL_API_URL).trim());
    if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
      throw new Error("模型 API 地址必须使用 HTTP 或 HTTPS");
    }
    const cleanPath = baseUrl.pathname.replace(/\/+$/, "");
    let chatPath;
    let modelsPath;
    if (/\/chat\/completions$/i.test(cleanPath)) {
      chatPath = cleanPath;
      modelsPath = cleanPath.replace(/\/chat\/completions$/i, "/models");
    } else if (/\/v1$/i.test(cleanPath)) {
      chatPath = `${cleanPath}/chat/completions`;
      modelsPath = `${cleanPath}/models`;
    } else {
      chatPath = `${cleanPath}/v1/chat/completions`;
      modelsPath = `${cleanPath}/v1/models`;
    }
    const chatUrl = new URL(baseUrl.toString());
    chatUrl.pathname = chatPath;
    chatUrl.search = "";
    const modelsUrl = new URL(baseUrl.toString());
    modelsUrl.pathname = modelsPath;
    modelsUrl.search = "";
    return {
      chatUrl: chatUrl.toString(),
      modelsUrl: modelsUrl.toString()
    };
  };

  // src/stores/config.js
  var VIDEO_QUIZ_SETTING = "视频弹题自动处理";
  var CONFIG_STORAGE_KEY = "config";
  var LEGACY_CONFIG_STORAGE_KEY = "globalConfig";
  var isPlainObject = (value) => Object.prototype.toString.call(value) === "[object Object]";
  var cloneLatestValue = (value) => {
    if (Array.isArray(value))
      return value.map((item) => cloneLatestValue(item));
    if (isPlainObject(value))
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneLatestValue(item)]));
    return value;
  };
  var getItemName = (item) => !isPlainObject(item) || typeof item.name !== "string" ? null : item.name;
  var mergeArrayByLatestFields = (latestArray, storedArray) => {
    const canMergeByName = latestArray.every((item) => getItemName(item) !== null);
    if (!canMergeByName)
      return cloneLatestValue(storedArray.length ? storedArray : latestArray);
    return latestArray.map((latestItem) => {
      const latestName = getItemName(latestItem);
      const storedItem = storedArray.find((item) => getItemName(item) === latestName);
      return mergeByLatestFields(latestItem, storedItem);
    });
  };
  var mergeByLatestFields = (latestValue, storedValue) => {
    if (Array.isArray(latestValue)) {
      return mergeArrayByLatestFields(latestValue, Array.isArray(storedValue) ? storedValue : []);
    }
    if (isPlainObject(latestValue)) {
      const storedObject = isPlainObject(storedValue) ? storedValue : {};
      return Object.fromEntries(
        Object.entries(latestValue).map(([key, latestItem]) => [
          key,
          mergeByLatestFields(latestItem, storedObject[key])
        ])
      );
    }
    return storedValue === void 0 ? cloneLatestValue(latestValue) : storedValue;
  };
  var migrateConfig = (storedConfig, defaultConfig) => {
    storedConfig = cloneLatestValue(storedConfig);
    if (isPlainObject(storedConfig) && isPlainObject(storedConfig.platformParams)) {
      const cx = storedConfig.platformParams.cx;
      if (isPlainObject(cx) && Array.isArray(cx.parts)) {
        const chapter = cx.parts.find((part) => isPlainObject(part) && part.name === "章节设置");
        if (isPlainObject(chapter) && Array.isArray(chapter.params)) {
          const old = chapter.params.find((param) => isPlainObject(param) && param.name === "视频弹题自动处理（题库搜索）") ?? chapter.params.find((param) => isPlainObject(param) && param.name === "视频弹题自动处理（随机作答）");
          const latest = chapter.params.some((param) => isPlainObject(param) && param.name === VIDEO_QUIZ_SETTING);
          if (isPlainObject(old) && !latest)
            old.name = VIDEO_QUIZ_SETTING;
        }
      }
    }
    const mergedConfig = mergeByLatestFields(defaultConfig, storedConfig);
    mergedConfig.version = defaultConfig.version;
    const apiConfig = mergedConfig.queryApis?.[0];
    if (apiConfig) {
      if (!apiConfig.url || String(apiConfig.url).includes("search.tikuhai.com")) {
        apiConfig.url = defaultConfig.queryApis[0].url;
      }
      if (!apiConfig.model) {
        apiConfig.model = defaultConfig.queryApis[0].model;
      }
    }
    mergedConfig.otherParams.params[0].min = defaultConfig.otherParams.params[0].min;
    return mergedConfig;
  };
  var getLocalStorageConfig = () => {
    try {
      return localStorage.getItem(CONFIG_STORAGE_KEY) || "";
    } catch (error) {
      console.error(error);
      return "";
    }
  };
  var setLocalStorageConfig = (serializedConfig) => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, serializedConfig);
    } catch (error) {
      console.error(error);
    }
  };
  var getStoredConfigText = () => {
    const gmConfig = _GM_getValue?.(CONFIG_STORAGE_KEY);
    if (typeof gmConfig === "string" && gmConfig)
      return gmConfig;
    const localConfig = getLocalStorageConfig();
    if (localConfig)
      return localConfig;
    const legacyConfig = _GM_getValue?.(LEGACY_CONFIG_STORAGE_KEY);
    if (typeof legacyConfig === "string" && legacyConfig)
      return legacyConfig;
    return "";
  };
  var persistConfig = (config) => {
    const serializedConfig = JSON.stringify(config);
    _GM_setValue?.(CONFIG_STORAGE_KEY, serializedConfig);
    _GM_setValue?.(LEGACY_CONFIG_STORAGE_KEY, serializedConfig);
    try {
      const sanitized = cloneLatestValue(config);
      if (Array.isArray(sanitized.queryApis)) {
        sanitized.queryApis.forEach((api) => {
          if (isPlainObject(api))
            api.token = "";
        });
      }
      setLocalStorageConfig(JSON.stringify(sanitized));
    } catch (error) {
      console.error(error);
    }
  };
  var useConfigStore = _Pinia.defineStore("configStore", {
    state: () => {
      const scriptInfo = getScriptInfo();
      const defaultConfig = {
        version: scriptInfo.version,
        isMinus: false,
        position: {
          x: "800px",
          y: "200px"
        },
        menuIndex: "0",
        platformName: "cx",
        platformParams: {
          cx: {
            name: "超星网课助手",
            parts: [
              {
                name: "章节设置",
                params: [
                  { name: "章节作业自动提交", value: true, type: "boolean" },
                  { name: "是否自动下一章节", value: true, type: "boolean" },
                  { name: "只答题，不做其他", value: false, type: "boolean" },
                  { name: VIDEO_QUIZ_SETTING, value: true, type: "boolean" }
                ]
              },
              {
                name: "考试设置",
                params: [
                  { name: "是否自动切换", value: true, type: "boolean" }
                ]
              }
            ]
          },
          zhs: {
            name: "智慧树网课助手",
            parts: [
              {
                name: "答题设置",
                params: [
                  { name: "是否自动切换", value: true, type: "boolean" }
                ]
              }
            ]
          },
          unknown: {
            name: "未知平台",
            parts: [
              {
                name: "答题设置",
                params: [
                  { name: "是否自动切换", value: true, type: "boolean" }
                ]
              }
            ]
          }
        },
        otherParams: {
          name: "其他参数",
          params: [
            { name: "切换、答题间隔，单位秒", value: 3, type: "number", min: 1 },
            { name: "正确率达到多少自动提交", value: 85, type: "number" },
            { name: "答案相似度超过多少选择", value: 85, type: "number", min: 0, max: 100, step: 1 }
          ]
        },
        queryApis: [
          {
            name: "Magpie",
            token: "",
            url: DEFAULT_LOCAL_API_URL,
            model: DEFAULT_LOCAL_MODEL,
            enableVision: true
          }
        ]
      };
      let globalConfig = defaultConfig;
      const storedConfig = getStoredConfigText();
      if (storedConfig) {
        try {
          globalConfig = migrateConfig(JSON.parse(storedConfig), defaultConfig);
        } catch (error) {
          console.error(error);
        }
      }
      persistConfig(globalConfig);
      return globalConfig;
    },
    actions: {}
  });

  // src/styles/layout.css
  var layout_default = '.main-page .guide-page {\n  box-sizing: border-box;\n  max-height: min(400px, calc(100vh - 160px));\n  max-height: min(400px, calc(100dvh - 160px));\n  overflow-x: hidden;\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  padding: 2px 4px 2px 0;\n  color: #4e5969;\n  font-size: 12px;\n  line-height: 1.7;\n  scrollbar-width: thin;\n  scrollbar-color: #c7d7eb transparent;\n}\n\n.main-page .guide-page:focus-visible {\n  outline: 2px solid #176ae5;\n  outline-offset: 2px;\n  border-radius: 8px;\n}\n\n.main-page .guide-header {\n  margin: 0 0 10px;\n  padding: 11px 12px;\n  border: 1px solid #d9e8fc;\n  border-radius: 9px;\n  background: linear-gradient(120deg, #edf5ff 0%, #f8fbff 100%);\n}\n\n.main-page .guide-heading-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.main-page .guide-title {\n  margin: 0;\n  color: #174b94;\n  font-size: 13px;\n  font-weight: 600;\n  line-height: 1.6;\n}\n\n.main-page .guide-tag {\n  flex-shrink: 0;\n  padding: 1px 7px;\n  border: 1px solid #d4e5fc;\n  border-radius: 20px;\n  background-color: #fff;\n  color: #2262b5;\n  font-size: 10px;\n  line-height: 18px;\n}\n\n.main-page .guide-subtitle {\n  margin: 3px 0 0;\n  color: #61758e;\n  font-size: 11px;\n}\n\n.main-page .guide-list {\n  display: grid;\n  gap: 8px;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.main-page .guide-card {\n  min-width: 0;\n  padding: 10px;\n  border: 1px solid #e4eaf2;\n  border-radius: 8px;\n  background-color: #fff;\n}\n\n.main-page .guide-card-heading {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-bottom: 6px;\n}\n\n.main-page .guide-number {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: 0 0 24px;\n  height: 24px;\n  border-radius: 7px;\n  background-color: #eaf3ff;\n  color: #176ae5;\n  font-size: 11px;\n  font-weight: 600;\n  line-height: 1;\n  font-variant-numeric: tabular-nums;\n}\n\n.main-page .guide-card-title {\n  margin: 0;\n  color: #263a55;\n  font-size: 12px;\n  font-weight: 600;\n  line-height: 1.6;\n}\n\n.main-page .guide-copy {\n  margin: 0;\n  overflow-wrap: anywhere;\n}\n\n.main-page .guide-flow {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 5px;\n  margin: 10px 0 0;\n  padding: 9px 4px 7px;\n  border-radius: 7px;\n  background-color: #f3f7fd;\n  list-style: none;\n}\n\n.main-page .guide-flow-step {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 4px;\n  color: #3a5a83;\n  font-size: 10px;\n  line-height: 18px;\n  text-align: center;\n}\n\n.main-page .guide-flow-step + .guide-flow-step:before {\n  position: absolute;\n  top: 8px;\n  left: -5px;\n  width: 5px;\n  height: 5px;\n  border-top: 1px solid #9cb8da;\n  border-right: 1px solid #9cb8da;\n  content: "";\n  transform: rotate(45deg);\n}\n\n.main-page .guide-flow-number {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 22px;\n  height: 22px;\n  border: 1px solid #d5e4f8;\n  border-radius: 50%;\n  background-color: #fff;\n  color: #176ae5;\n  font-size: 11px;\n  font-weight: 600;\n  line-height: 1;\n}\n\n.main-page {\n  --app-font-family: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";\n  --el-font-family: var(--app-font-family);\n  z-index: 100003;\n  position: fixed;\n  color: #1f2329;\n  font-family: var(--app-font-family) !important;\n  font-size: 14px;\n  line-height: 1.5715;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n  text-rendering: optimizeLegibility;\n}\n\n.main-page *,\n.main-page input,\n.main-page button,\n.main-page textarea {\n  font-family: var(--app-font-family) !important;\n  letter-spacing: 0;\n}\n\n.main-page .el-card,\n.main-page .el-tabs,\n.main-page .el-text,\n.main-page .el-button,\n.main-page .el-input,\n.main-page .el-input__inner,\n.main-page .el-input-number,\n.main-page .el-table {\n  font-family: var(--app-font-family) !important;\n}\n\n.main-page .overlay {\n  position: fixed;\n  top: 0;\n  left: 0;\n  right: 0;\n  bottom: 0;\n  z-index: 1001;\n}\n\n.main-page .el-card {\n  border: 0;\n}\n\n.main-page .card-header {\n  display: flex;\n  justify-content: space-between;\n  flex-direction: row;\n  align-items: center;\n  margin: 0;\n  padding: 0;\n  cursor: move;\n}\n\n.main-page .card-header .title {\n  font-size: 14px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  font-weight: 500;\n}\n\n.main-page .card-header .header-logo {\n  width: 20px;\n  height: 20px;\n  border-radius: 4px;\n  object-fit: contain;\n  flex-shrink: 0;\n}\n\n.main-page .warning-icon {\n  margin-left: 5px;\n}\n\n.main-page .zoom-icon {\n  cursor: pointer;\n}\n\n.main-page .zoom-icon.is-spaced {\n  margin-left: 8px;\n}\n\n.main-page .minus {\n  margin: 5px 10px -10px 0;\n}\n\n.main-page .compact-divider {\n  margin: 0;\n}\n\n.main-page .demo-tabs {\n  display: initial;\n}\n\n.main-page .el-card__header {\n  background-color: #1f71e0;\n  color: #fff;\n  padding: 7px 10px 7px 16px;\n  margin: 0;\n}\n\n.main-page .el-card__body {\n  padding: 0 16px 20px;\n}\n\n.main-page .el-tabs__nav-wrap:after {\n  height: 1px;\n}\n\n.main-page .el-tabs__active-bar {\n  background-color: #176ae5;\n}\n\n.main-page .el-tabs__item {\n  font-size: 13px;\n  height: 34px;\n}\n\n.main-page .el-tabs__item.is-top {\n  font-weight: 400;\n  color: #4e5969;\n  padding: 0 8px 0 12px;\n}\n\n.main-page .el-tabs__item.is-active {\n  font-weight: 500;\n  color: #176ae5;\n  padding: 0 8px 0 12px;\n}\n\n.main-page .script-home {\n  padding-top: 2px;\n}\n\n.main-page .log .el-text {\n  font-weight: 400;\n  white-space: normal;\n}\n\n.main-page .log-time {\n  font-weight: 400;\n}\n\n.main-page .log-action-link {\n  color: #176ae5;\n  cursor: pointer;\n  text-decoration: none;\n}\n\n.main-page .log-action-link:hover {\n  color: #409eff;\n  text-decoration: underline;\n}\n\n.main-page .log-divider {\n  margin: 0;\n}\n\n.main-page .token-input,\n.main-page .question-list {\n  font-size: 12px;\n}\n\n.main-page .token-label {\n  border-radius: 0;\n}\n\n.main-page .local-ai-config {\n  display: grid;\n  gap: 6px;\n  margin-bottom: 8px;\n}\n\n.main-page .local-ai-actions {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  padding-top: 2px;\n}\n\n.main-page .local-ai-btn-group {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n}\n\n.main-page .local-ai-status {\n  font-size: 11px;\n  line-height: 1.4;\n  padding: 0 2px;\n}\n\n.main-page .local-ai-status.is-ok {\n  color: #15803d;\n}\n\n.main-page .local-ai-status.is-error {\n  color: #c73e38;\n}\n\n.main-page .local-ai-models {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n  max-height: 74px;\n  overflow-y: auto;\n  padding: 2px 0;\n}\n\n.main-page .local-ai-model-chip {\n  padding: 2px 8px;\n  border: 1px solid #d4e5fc;\n  border-radius: 4px;\n  background: #f4f8ff;\n  color: #2262b5;\n  font-size: 11px;\n  line-height: 18px;\n  cursor: pointer;\n}\n\n.main-page .local-ai-model-chip:hover {\n  border-color: #176ae5;\n  background: #e6f0ff;\n}\n\n.main-page .local-ai-model-chip.is-active {\n  border-color: #176ae5;\n  background: #176ae5;\n  color: #fff;\n}\n\n.main-page .question_table {\n  width: 625px;\n}\n\n.main-page .answer-legend {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px 16px;\n  padding: 10px 2px 8px;\n  font-size: 11px;\n  line-height: 18px;\n}\n\n.main-page .answer-legend > span {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n}\n\n.main-page .answer-legend > span:before {\n  content: "";\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: currentColor;\n}\n\n.main-page .answer-result {\n  line-height: 1.7;\n  overflow-wrap: anywhere;\n  white-space: pre-wrap;\n}\n\n.main-page .answer-result--success {\n  color: #15803d;\n}\n\n.main-page .answer-result--searching {\n  color: #a15c08;\n}\n\n.main-page .answer-result--pending {\n  color: #697586;\n}\n\n.main-page .answer-result--error {\n  color: #c73e38;\n}\n\n.main-page .setting {\n  margin-top: -8px;\n  font-size: 14px;\n}\n\n.main-page .setting-section-title {\n  font-size: 13px;\n}\n\n.main-page .setting-checkbox {\n  margin-bottom: 6px;\n}\n\n.main-page .setting-number {\n  margin-top: 6px;\n}\n\n.main-page .setting .el-form-item {\n  margin-bottom: 0;\n}\n';

  // assets/icons/icon48.png
  var icon48_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAATQklEQVR42t2aZ3Qd1bXHf2dmbi/S1VWxbFVLstwLbsS9AaYbDISAITgQCCQECCUJeUkWJEASssgj9B4gQDAOAQM2GBuQLWPj3i1blq0uWf32O/fOzHkfJIgfoYXystabT7NmrXNml//+773PPirf3KMAgv8nj/JNbax+xfUCUJk9W6WkRKGhQQx8k8NGjx6eHQjkd3d3dwByQAn5dSvwjbh49uzZWnN7+8xkLPWQy+VKmUb6J0eP1q75mCfk16GQ+Arr5IgRI4p1XU6UCoM0TUmblmxub27YEY/H2wGKi4tLNM21w+32esLhvqkNDYd3ft1e0L4knuWIEaNPC0djt2Axzu3xZLocbmw2G8FRWX2RaOSNzo7O3zY0NNQUlpRc5cL3ot3tWqKqyo6KitGjk8lEljMnc1/NFndoNlBFlfllFVP/TcE/gkBmpr+xof7IE9Fo6PeDSwpfTsYjByKR6PBUyswPBnPGOhy2i01kKNybyNFsyknhUDTocvguNCzjl5rDZp82onLdnv0rQ42i0TpOFvlNQOhDoa2P4dx5pL7pwiGDh5zjcrhL9u2rSRjCKPMGnEFhKKbPmanpVoJhk4rZua6GirFFaIqg/nBrIh5JPNuV0FenYtFMkrqOy75axGIdsv9f1tepwEcbDh8+PF83zULTskxL14/e+cSd+i+uuP3XCT1xZV5xdsbU2eMoGpZPZrafttYe/v7wmzLRrZvf/enpIjs3Uy2tyJd2h2olE2n1jVfeZ98zm7hy6nTCNoXlO7Z0buk69kOjt+slS0o7kP6i3hCfJ/yQkpJxNuF4wOFwTrfb7aiqQiqV6mxuajlUUJE35vTvzPZPnDbS0hSBoghhmZZAFdTsb+Lu65/i7CWzuPzGs+g61gfSIpiTyZMPrzRP3Wpw4aknS+wavbGwdsGzT1hretqGKZ2dddYASXyVGFAAWVk5pjKdTj+hCKVeWuaDST3eFg5HxsXCcd+8c79VdPnN5zrKKgfLxgP1SkPNUeHxe4TdYcMy0pSW5YMmyB+SxaDCIOmUiQACWV4+2LBf2fbObmVGVlCJ9/QqOU636RWq8lZtzXzhcqnDzjxjZ+f+/eYXgbj4LJocM2ZMQUZGRqy6urp3+Kix5yqmcntvKDR84ZIZYtFFs6WeTKmJhE4iFMHtdeN0uwALIfq3sNlVpCmxpIUQKg6HxtsrNlFf28rIE8pY99dqfpo3moUTx9MTi8kepFjTUMfv1q99UxtRcU5DVVUaML80C3V0dIQbGxuTpWUjbtNU24MdnZ25Cy6criy6eI7QE7qSiCWwaSr+LB+qpnGkph6H047L7URKC9O0PkpZbq+T997aTjSU4IKl8xk3uZzNHxxkoZpH8eA8NEURQVWzvlVemYqHw8Pf2LF5p6Xr+wao3voyCqiALC0tP0lRtcfD4WjDsMml/u9ctRAsU/Qc6+bw9v2oNg1Phg8zncbt9eBw2lEUgRxwrhACRVPo7Y4Q7o2x4KypGIaJZUkO7DyKtaud0f4M4vEkHb29wmWZQkXIp/btzpm8YPwrLYdbkp8FJfVz4KV4A4EHFIt77D7bmEtvOGdQIMMtTUuKvrYukJKhY8txe5wIVcEf8CIlWKZFP44EErAk2DSN4rI89GQKaYGiKGQNyeKNw7VUtzXzYlcdfd0R5lUMV5wOu8xBK3tn/+ETJ9x4w3MNVVV8WlB/ZgzMnDmz0OF2T3hv7YbB511z5kNnXTjT6G7p0DKCmaiailAEu94/wMZV2wj3RCiuHMKZ311AMC8DPZFCKKJ/JyFQkEgpURQFIQRIiZ4ycHscxPQUaAqPXfsUf8qfxPjRw6Cr17xs3Zvq082HpopweLPsN7b5b3lg6dKlkaeeeOJg0bDiV8++7GRvOhIV3S2dIntwDkIRJGJJ2ho6yCnMxeX3sGXtLjas3MrkeWNx+ZyYhjkAI1BU9WM2k2iahpW2sCHwOx0Eh+Xy2LsbOHKgntea6sS+UK/ss+QjejzaxqdQ62fGQNW6KkvFffKEWWOumT5/nBSWVDJzMnG6HTgcNlxeJ8PGljJiwlAmTBvOpAUTaDp6jIygn0FFOeh6ul96AZ2t3QgEmk3FMi0koCoKHr8Lh9tOLJ6ksDAXf1kOLx3Yz/hrF1h7mtrV9rqOlWkzcfDTynHtM2NAgtPnnDt0ZLG0aaqleJ2Kx+uipzfGxnXbOFLTRCIax+V1MWpCBTPnjuWKW89HT6ZIxpP9drYkpoRIOIYv04s3w41lWiiKQqQvwuYVu+nrjjDt5PE4HDakbjDxhGHMnDpC9raEqd1ed0kiwYovU41aAL4s38TcIUFhGoZwOB1s3nSQFX95mxMqSvjO9CkEMjNpaetg1TubqF69jatuWkxWlgc9mUYiB/CvUDaylLaj7axfsZmMLB+H99azZ9MhMgcFmH/eNKRQ0JMGuQVB6mpbaWvpVgYVBAnk+MeHu499iP9/gZH2GdaXCFSPz1Pi9btxu51i86Ya3nh8NQ/edT2zT507sFwBVK67Kcxdt93HQ3ct45bfLUVRBaYpkRIMLDRL0tEd5dWn38VKGxRUDGbhZQuYdcZkMjPcpOI6qWQam83G6EnDaGtqFzaHE1/AmwMEEHR9Eg9pn9YmClUYEunVHGqm1+eipyciXn96Dc/f93PGzpxJOhzuZ0rFhYkbh93Fz3/zX9Qv/TFvvbqRxRfNobc7glD7Y0DXUxSU5XH9n68ECW1t3dTVNLDjtr+i2jQqx5Yya94EPG4b/gwP0kxjqjbsDpsDcA6Y/l88oHwSfQKGtKQC6KqqCJ/fw5rXNnHOnCmMnTmNVCiEpimoqoYqDBweaKo/Sqivk5/dcBlH9xwllTJBEVhYCCGQUuLzOMnK9rPihXeofWcPp1SO4qYLF3HRzGl0bGvgzpsf40hdBza7SiAYwO6wI6V1fOv5mUEsAJmRUZypuYy7yysLZtbVNDclYkmnaZq01rWLm28+E8swUNV+vS1LojgdbN6wkffer2XDxve59doLyA0E6O4O4/E6SadNTGmhKiqWpfDQXS9y3owp/PL260DLAAxAcvWN3+Op+5/lt3c8z0/u+h6D8vzovSlSSSMOxL5IEIvZs2erB48cffman188d/r88ezdfrjyyftfpbszhA1B/qAgimlhDVC5ZZmompPnl61k574Wtu/cSUVhAL/HQzqdBuFEyn6jef0uViyrYnJJMb+88yYwBemkQJg60oyB0Fj6ox9wrLOHF59YxS23XyqT8ZRIxvQuICw/p9tShcCqqtp4+twzT5w7ce7o1O7dR6yhI4vMi68+E8uSpA2zvziT8qNUpAjATLDozPls2LCOQKabOdMncqy3F6/fi5U2sds1hBSkUwaNB5qZeeI47r5nGX/+8zOoShSFFJqmoQqJmQxz9eWLSXVGaW3rkYm4TrQv1iSEsJiF9kmVw4ceEFKCL5B50qjJw6xN1fuVVS+tVwoKc1m0ZD6qTSOaSlN7uJ6CYWVYRr/wiqpgJRLMmTOZI7tXEhiUxfJnX0Z4bQSzfMQjCYQUODw2evtiZHm9bNt9iBVrdmCZCS5fcgYenwfLHCjBTZOMnCyKBmXT2d4j+7oixMLxd6WUUIUxEKH/K5D7PXB+/weX2xFUVE2JROKMmzacxoZ23n51Iz6/i9JRRTz89OsII97PEJbEkiCFQI8lKKwoJdrWzD1PLufkRTMwUgaP/H4ZNy29m+6OPlxuO6FwlMVnzaFiaA63XH8J7gw/pmH210biI1wihMC0pHp4XwOJRPKsE06cuKOgtGytpvqmCiHk8eTT//JSv2uMlBlKxJJy9NhyCovysTttbNuwj2MtPcw6aRI7m1u49db7UVIRNM1AtYHqUHB4FPZsrObMi3/GlFMnUVaez3MPv8F7K7fQUn+MV559h+zsAAnLQE8keHv1cn70w0sglUJR/okKKSDc1UVbTx9Ol1OEukL86r9/MPWOx348/o4Hr503fNzQ1Xa7v+S4k76PaiFFCCw9QW5xZcHZIyeVyfaWLuXAniNMmzuB/IJsVE0ha1AWr63eyIoV6wl3dtPe1MqOzbt45NHl3Hbvc5yw8ATOOHc6h2saefA3LzB0RBEer5sDu+qYfeokHF4Xf//rW1x8zrcQKBhWf6a2JJiGgc2n8sSjy9nV1s6MeeMZNaGc0spC62hdqyweXpCyO+yeTWt3hi1Lf3dAdks9nl+lTLWm0uIHE6ePsbvcDlpbOkVxeQEZQT+qAl6vi9whOXTH47yzZS+rqrdTtesAukfj21eexow549ATKVRVJTsnwOKlJ1ExpoRoNMHICWVUDC9i49YaqlZuZMGs8bgDXhRNoGgSVaZ4+fnX+fUDL3L+90+jpGQQTfXHePLef4gdW2uF1+8hI8svPqja1ZaIRv7+Ie0fH9WqEJguT9avTr/0pNvOvewkPRaJa329EeprW9Xxk4ehKgqJhE6oL4qUEqfbgdvjxEwZRMNREokULpeTzKAPb4YbI2Vgc2i4nA5SyTSKIjBMiwf+8DfCR7pYdPKJlJcOIRpLUL15Hxv21XLaxfOYNW8CRw628MgfljHmxEryirLJDPiMnMwM9Q83PvqX3q627w0QkHF8HrCkRL154pg771u+bnIqmTpj4qwxbFi9lbSeZuqMUcRCMewOO/mDs7E77Wyv3sPaF6uoHFrAxLFl+ATs3LeXTVV78Hlc2LxO3H4XzqCXvKJsXH4PuYODfP/689iz6zCr3txKpHormk0jKy+TxVeexohRJei6QWdHH54MD3anndHjKvD73Wxau1NEQ5FNA/3QvyQyCVi3VVXJZcuWLbrs8qtv+ODt7bN7OvoSUxZMOF/XTY41NuP0eSksK2bbB/t56Vd/QyZi/OSKxSy56nJA8PRDj1H9/Dp8PkHSiNKb0KHAzy+uOI9QX5S9B4/wyLPPUDa2lO9ecxaKqhILx7E77Hg8ToS0iMd1cvKz8Wa58fndZAf9lp5KK9VvbulNp6MvD8DH/KRiTgLiggsuMIE/xiPdfywoKHD1dYUWRqJxX2ZOUApVEaqm0N3Wg1+qKJqX3QcaiSWjOBx2tu6ow63awa5isykYlsmQ8iFMX3gGoHBSqJkXH13Flupadr27h8tuX0L+4CCJWJy22qNk5AZpaglJr8/JlOmjxJjxw6TNaTdfeOQNW92exp8JQZeU/2wvP2lyIgc01ABbc3Oz3tHU9X59bav052RZLo+blJ4mKydAWlpkejy8+Ze3OGf6Ek6fdhFvLluL6ujvc6VpIRG0NnXw9huraG1v5rnlawh3hSnKzSFxoJ3qt7eh2GyEe8JYRhopNN57baPwB7xi9ilTzLRpiWfufcVWveKD+00j/Ojxwn9WPyAHqiwVsELHwn/cuHrrKWUjCqx0LKH2dvWRX5iN5bFhpS0yhEbd9hqy7B6mFeTj0lSaY1GaozFyAh7C3TEuWXQTgwYFMRMpgnYXiXQam10jEPSTTqdR7HaGjh8ld26t5cDWQ73P3vuPjLzCXPXw7qNdzYda79T1vj9ZUiofb+w/bz5gAmrKCq05uOXQI++s+OCq+WedmBKGYQ/kZDB4Uindq2uw5fqYu/gMUjUtnIqP8mAW7bEo9ZEIJT4/QhHs7enhlZpDoKgITQFLkrIp5JfmkYgmSCdT6IZpbVqzXVXT1nkHNxzq3J7eUejBti0pYh1SfvLJ9RcZvllSol5/3TU/qnq5+tU1L2+wm6pqCimsRVecQqvX5PzLT+XxJx/ntr/9juoAaAIKszKZWTCEitwsQoZORJMUnlBGr81CRRCNJcgaPZjyyiI0RSW3MC/9wbq96oGth14LxbrfjaV79wqRWhUj1jEAG+srDTiqqqpkIhZZdtWl1/paGo9N92ZniOGji82CkUVK8+FWSvNcVJTms/GV95igujFUgcOmUdfVzfvDg1x093VcddNSYsko7761HiPLw+KfnovLaZOKXTO2bz5oe/2p1Y2WLs6Ox0PxAdnEJ80mvsyISfafEgophLhxX3V6XVt9+32Ni2YUnn7+DCMQ9Gn3PPsi6WgKuaeezlIHbqedoMdOe3eI8ROmMK6igu6GI6jSQKnIY+kvLrLKRg21Du0/qu3Zcsi2/rVNu2M9sfMi0a72AWQY39SQTxUCszR3aG5XKvrQxHnjzr3w+6dZ2bkZ1B1sVBprW+g+fAx7TxJ3yqKtqw+zKJPSsiH0xaIESwaZY04cIbo6Qsq29XvZs2l/qKmm6eFC56Df7u/aH0X+e1Ma8RXmy6aiCOz2jFvLx5fecfqS+Yw9odxwOW0iZVoimtBFPJEEaWGXqlRsqqVoqnr0YItYv3ILh3cfORDuDD1vROPP6CLZOJBZv/YR0+deJRCKMN02/wJfXuY9I6dUjhkxoZzBRTl4fW40TcEwTCLhBA21LWxbv4cjexvW6uHEg2eUD3l9+YH9qQHBPwxS+Z8YdKtCYJ5SttDxXvOmb3sC7gv8Ad9Yt8eVrdpUW0pPxSKheGO4O/JeOpJ4IWVFN1pSfijqh2f/Fv/hSX1/dhQg+mVzgzPowG7XCUeAjuMKMHEcVL72qwdf/d7Ep+cW7Wu4m/F/c1diYF/xscOob8Ta/wP/y6zZFsp9uAAAAABJRU5ErkJggg==";

  // src/utils/dom.js
  var sleep = (second) => new Promise((resolve) => setTimeout(resolve, second * 1e3));
  var pad = (n) => n < 10 ? `0${n}` : n.toString();
  var formatDateTime = (dt) => {
    const hours = dt.getHours();
    const minutes = dt.getMinutes();
    const seconds = dt.getSeconds();
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };
  var getDateTime = () => formatDateTime(/* @__PURE__ */ new Date());
  function extractRawTextFromElement(element) {
    if (!element)
      return "";
    const visit = (node) => {
      if (node.nodeType === 3 || node.nodeType === 4)
        return node.nodeValue || "";
      if (node.nodeType === 11) {
        return Array.from(node.childNodes).map(visit).join("");
      }
      if (node.nodeType !== 1)
        return "";
      const tag = node.tagName.toLowerCase();
      if (tag === "img") {
        const src = node.getAttribute("src");
        return src == null ? "<img>" : `<img src="${src}">`;
      }
      if (tag === "br")
        return "\n";
      return Array.from(node.childNodes).map(visit).join("");
    };
    return visit(element);
  }
  function extractRawTextFromHtml(html, ownerDocument) {
    if (html == null || html === "")
      return "";
    const documentRef = ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!documentRef)
      return html;
    const container = documentRef.createElement("div");
    container.innerHTML = html;
    return extractRawTextFromElement(container);
  }
  function stripOptionLabel(text) {
    if (text == null)
      return "";
    return text.replace(/^\s*[A-Za-z]\s*[.．、:：\]\)]/, "");
  }
  function stripQuestionTypeLabel(text) {
    if (text == null)
      return "";
    return text.replace(
      /^\s*[【\[]\s*(?:(?:单选|多选|单项选择|多项选择|选择|判断|填空|简答|问答|论述|计算|分析|阅读理解|完形填空|排序|连线|其它|其他)题|名词解释)\s*[】\]]/u,
      ""
    );
  }
  function extractJudgementToken(element, text = "") {
    const values = [text];
    if (element) {
      const collect = (candidate) => values.push(
        candidate.getAttribute("aria-label") || "",
        candidate.getAttribute("data") || "",
        candidate.getAttribute("data-value") || "",
        candidate.getAttribute("value") || "",
        candidate.getAttribute("title") || "",
        candidate.textContent || ""
      );
      collect(element);
      if (typeof element.querySelectorAll === "function") {
        element.querySelectorAll("[aria-label],[data],[data-value],[value],[title]").forEach(collect);
      }
    }
    const normalizeValue = (value) => value.trim().toLowerCase().replace(/^[a-z0-9]+[.．、:：\]\)]\s*/i, "").replace(/[\s.．、:：()[\]{}]/g, "");
    for (const value of values) {
      const normalized = normalizeValue(value);
      if (/^(?:正确|是|对|√|t|true|right)$/.test(normalized) || /^(?:正确|是|对)选择$/.test(normalized))
        return "对";
      if (/^(?:错误|否|错|×|x|f|false|wrong)$/.test(normalized) || /^(?:错误|否|错)选择$/.test(normalized))
        return "错";
    }
    return "";
  }
  var escapeHtmlText = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  var sanitizeDisplayHtml = (raw) => {
    const placeholders = [];
    const withPlaceholders = String(raw ?? "").replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (_match, src) => {
      const trimmed = String(src || "").trim();
      if (/^(?:https?:\/\/|\/|data:image\/)/i.test(trimmed)) {
        const token = `__IMG_PLACEHOLDER_${placeholders.length}__`;
        placeholders.push(`<img src="${escapeHtmlText(trimmed)}" style="max-width:100%;max-height:120px;vertical-align:middle;" />`);
        return token;
      }
      return "[图片]";
    }).replace(/<br\s*\/?>/gi, "\n");
    let escaped = escapeHtmlText(withPlaceholders).replace(/\n/g, "<br/>");
    placeholders.forEach((tag, idx) => {
      escaped = escaped.replace(`__IMG_PLACEHOLDER_${idx}__`, tag);
    });
    return escaped;
  };

  // src/ai/prompt.js
  var normalizeQuestionKind = (type) => {
    const raw = String(type ?? "").trim();
    if (raw === "0" || raw.includes("单选"))
      return "single";
    if (raw === "1" || raw.includes("多选"))
      return "multiple";
    if (raw === "2" || raw.includes("填空"))
      return "blank";
    if (raw === "3" || raw.includes("判断"))
      return "judgement";
    if (raw === "4" || raw === "6" || raw.includes("简答") || raw.includes("论述") || raw.includes("问答"))
      return "short";
    return "other";
  };
  var countBlankFields = (question) => {
    const el = question?.element;
    if (!el || typeof el.querySelectorAll !== "function")
      return 0;
    const textareas = el.querySelectorAll("textarea").length;
    if (textareas > 0)
      return textareas;
    const inputs = Array.from(el.querySelectorAll("input")).filter((input) => {
      const t = (input.getAttribute("type") || "text").toLowerCase();
      return ["", "text", "search", "number", "tel", "url", "email"].includes(t) && !input.disabled && !input.hidden;
    }).length;
    if (inputs > 0)
      return inputs;
    return el.querySelectorAll('[contenteditable="true"]').length;
  };
  var getCourseContext = () => {
    try {
      if (typeof document === "undefined")
        return "";
      const selectors = [
        ".coursetitle",
        ".course-name",
        ".courseName",
        ".prev_title",
        ".chapter_title",
        ".exam-title",
        ".title-txt",
        "h1"
      ];
      const parts = [];
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        const text = el?.textContent;
        if (text && text.trim()) {
          const cleanText = text.replace(/\s+/g, " ").trim();
          if (cleanText.length >= 2 && cleanText.length <= 80 && !parts.includes(cleanText)) {
            parts.push(cleanText);
            if (parts.length >= 2)
              break;
          }
        }
      }
      const docTitle = (document.title || "").replace(/\s+/g, " ").trim();
      if (docTitle && docTitle.length <= 80 && !parts.some((p) => docTitle.includes(p))) {
        parts.push(docTitle);
      }
      return parts.slice(0, 2).join(" / ");
    } catch {
      return "";
    }
  };
  var extractQuestionImageUrls = (question) => {
    const stem = String(question?.searchText?.stem ?? question?.title ?? "");
    const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
    const sources = [stem, ...Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "")) : []];
    const baseHref = question?.refer || (typeof window !== "undefined" ? window.location.href : "https://mooc1.chaoxing.com/");
    const urls = [];
    const seen = /* @__PURE__ */ new Set();
    const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
    for (const srcText of sources) {
      let match;
      while ((match = imgRegex.exec(srcText)) !== null) {
        const rawSrc = match[1].trim();
        if (!rawSrc)
          continue;
        try {
          const resolved = rawSrc.startsWith("data:image/") ? rawSrc : new URL(rawSrc, baseHref).toString();
          if ((resolved.startsWith("http://") || resolved.startsWith("https://") || resolved.startsWith("data:image/")) && !seen.has(resolved)) {
            seen.add(resolved);
            urls.push(resolved);
            if (urls.length >= 4)
              return urls;
          }
        } catch {
        }
      }
    }
    return urls;
  };
  var buildQuestionMessages = (question, imageDataUrls = [], extraHint = "") => {
    const kind = normalizeQuestionKind(question?.type);
    const stem = String(question?.searchText?.stem ?? question?.title ?? "").trim();
    const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
    const options = Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "").trim()) : [];
    const kindLabelMap = {
      single: "单选题",
      multiple: "多选题",
      blank: "填空题",
      judgement: "判断题",
      short: "简答题",
      other: "其他题"
    };
    const courseContext = getCourseContext();
    const lines = [];
    if (courseContext)
      lines.push(`课程上下文：${courseContext}`);
    lines.push(`题型：${kindLabelMap[kind]}`);
    lines.push(`题干：${stem}`);
    if (options.length > 0 && (kind === "single" || kind === "multiple" || kind === "judgement")) {
      lines.push("选项：");
      options.forEach((opt, index) => {
        lines.push(`${String.fromCharCode(65 + index)}. ${opt}`);
      });
    }
    if (kind === "blank") {
      const blankCount = countBlankFields(question);
      if (blankCount > 0)
        lines.push(`填空数量：共 ${blankCount} 个空，请按顺序返回 ${blankCount} 个答案。`);
    }
    if (imageDataUrls.length > 0) {
      lines.push(`已附上题目相关的 ${imageDataUrls.length} 张图片，请结合图片中的公式、图表或文字作答。`);
    }
    if (extraHint) {
      lines.push(`补充要求：${extraHint}`);
    }
    const systemPrompt = [
      "你是严谨的高准确率课程答题助手。请仅输出严格合法的 JSON 对象，不要输出任何解释、思考过程或 Markdown 代码块。",
      '固定返回格式：{"answers": ["..."]}',
      "作答规则：",
      '1. 单选题：answers 必须只包含 1 个正确选项字母，例如 {"answers": ["A"]}。',
      '2. 多选题：answers 包含所有正确选项字母数组，例如 {"answers": ["A", "C"]}。',
      '3. 判断题：answers 必须只包含 ["对"] 或 ["错"]。',
      "4. 填空题：按空的顺序在 answers 中依次填入每个空的准确文本，不要带多余前缀或标点。",
      "5. 简答题/其他题：answers 包含 1 个简洁、切中要点的作答文本。"
    ].join("\n");
    const userContent = imageDataUrls.length > 0 ? [
      { type: "text", text: lines.join("\n") },
      ...imageDataUrls.map((url) => ({ type: "image_url", image_url: { url } }))
    ] : lines.join("\n");
    return [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent }
    ];
  };

  // src/ai/cache.js
  var ANSWER_CACHE_STORAGE_KEY = "local_ai_answer_cache_v1";
  var ANSWER_CACHE_MAX_SIZE = 500;
  var answerCacheMap = null;
  var loadAnswerCache = () => {
    if (answerCacheMap)
      return answerCacheMap;
    answerCacheMap = /* @__PURE__ */ new Map();
    try {
      const raw = _GM_getValue?.(ANSWER_CACHE_STORAGE_KEY);
      if (typeof raw === "string" && raw) {
        const entries = JSON.parse(raw);
        if (Array.isArray(entries)) {
          entries.forEach((entry) => {
            if (Array.isArray(entry) && typeof entry[0] === "string" && isObject(entry[1]) && Array.isArray(entry[1].values)) {
              answerCacheMap.set(entry[0], entry[1]);
            }
          });
        }
      }
    } catch {
    }
    return answerCacheMap;
  };
  var saveAnswerCache = () => {
    if (!answerCacheMap)
      return;
    try {
      while (answerCacheMap.size > ANSWER_CACHE_MAX_SIZE) {
        const oldestKey = answerCacheMap.keys().next().value;
        if (oldestKey === void 0)
          break;
        answerCacheMap.delete(oldestKey);
      }
      _GM_setValue?.(ANSWER_CACHE_STORAGE_KEY, JSON.stringify(Array.from(answerCacheMap.entries())));
    } catch {
    }
  };
  var buildAnswerCacheKey = (question) => {
    const kind = normalizeQuestionKind(question?.type);
    const stem = String(question?.searchText?.stem ?? question?.title ?? "").replace(/\s+/g, " ").trim();
    const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
    const options = Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "").replace(/\s+/g, " ").trim()) : [];
    const payload = JSON.stringify([kind, stem, options]);
    return typeof _md5 === "function" ? _md5(payload) : payload;
  };
  var getCachedAnswer = (question) => {
    const cache = loadAnswerCache();
    const key = buildAnswerCacheKey(question);
    const hit = cache.get(key);
    if (!hit)
      return null;
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  };
  var setCachedAnswer = (question, values, model) => {
    if (!Array.isArray(values) || !values.length)
      return;
    const cache = loadAnswerCache();
    const key = buildAnswerCacheKey(question);
    cache.delete(key);
    cache.set(key, { values, model: model || DEFAULT_LOCAL_MODEL, ts: Date.now() });
    saveAnswerCache();
  };
  var clearAnswerCache = () => {
    answerCacheMap = /* @__PURE__ */ new Map();
    try {
      _GM_setValue?.(ANSWER_CACHE_STORAGE_KEY, "[]");
    } catch {
    }
  };
  var getAnswerCacheCount = () => loadAnswerCache().size;

  // src/ai/parser.js
  var extractAssistantText = (payload) => {
    const message = payload?.choices?.[0]?.message;
    const content = message?.content;
    if (typeof content === "string")
      return content;
    if (Array.isArray(content)) {
      return content.map((part) => {
        if (typeof part === "string")
          return part;
        if (isObject(part) && typeof part.text === "string")
          return part.text;
        return "";
      }).join("\n");
    }
    return typeof payload?.choices?.[0]?.text === "string" ? payload.choices[0].text : "";
  };
  var extractJsonCandidate = (text) => {
    const stripped = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?\s*([\s\S]*?)```/gi, "$1").trim();
    const candidates = [stripped];
    const objStart = stripped.indexOf("{");
    const objEnd = stripped.lastIndexOf("}");
    if (objStart !== -1 && objEnd > objStart) {
      candidates.push(stripped.slice(objStart, objEnd + 1));
    }
    const arrStart = stripped.indexOf("[");
    const arrEnd = stripped.lastIndexOf("]");
    if (arrStart !== -1 && arrEnd > arrStart) {
      candidates.push(stripped.slice(arrStart, arrEnd + 1));
    }
    for (const candidate of candidates) {
      try {
        return { parsed: JSON.parse(candidate), stripped };
      } catch {
      }
    }
    return { parsed: null, stripped };
  };
  var parseAiAnswerValues = (rawText, question) => {
    const kind = normalizeQuestionKind(question?.type);
    const searchOptions = question?.searchText?.options ?? [];
    const textOptions = question?.optionsText ?? [];
    const options = (Array.isArray(textOptions) && textOptions.length ? textOptions : Array.isArray(searchOptions) ? searchOptions : []).map((item) => String(item ?? "").trim());
    const { parsed, stripped } = extractJsonCandidate(String(rawText || ""));
    let rawValues = [];
    if (isObject(parsed)) {
      const candidate = parsed.answers ?? parsed.answer ?? parsed.values ?? parsed.result;
      if (Array.isArray(candidate))
        rawValues = candidate;
      else if (candidate != null && candidate !== "")
        rawValues = [candidate];
    } else if (Array.isArray(parsed)) {
      rawValues = parsed;
    }
    if (!rawValues.length && stripped) {
      if (kind === "judgement") {
        rawValues = [stripped];
      } else if ((kind === "single" || kind === "multiple") && options.length > 0) {
        const letterMatch = stripped.match(/(?:答案|正确选项|选择)?\s*[:：]?\s*([A-Z](?:[\s,，、/]*[A-Z])*)/i);
        rawValues = letterMatch ? [letterMatch[1]] : stripped.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      } else if (kind === "blank") {
        const blankCount = countBlankFields(question);
        rawValues = blankCount > 1 ? stripped.split(/\r?\n/).map((s) => s.replace(/^\s*(?:\d+[.．、:：)]|第\d+空[:：]?)\s*/, "").trim()).filter(Boolean) : [stripped];
      } else {
        rawValues = [stripped];
      }
    }
    const items = rawValues.map((v) => String(v ?? "").trim()).filter(Boolean);
    if (!items.length)
      return null;
    if (kind === "judgement") {
      for (const item of items) {
        const token = extractJudgementToken(null, item);
        if (token)
          return [token];
        if (/(正确|对|√|true|yes)/i.test(item))
          return ["对"];
        if (/(错误|错|×|false|no)/i.test(item))
          return ["错"];
      }
      return null;
    }
    if ((kind === "single" || kind === "multiple") && options.length > 0) {
      const maxLetterCode = 65 + options.length - 1;
      const expanded = [];
      for (const item of items) {
        if (kind === "multiple") {
          const compact = item.replace(/^(?:选项|答案)\s*[:：]?\s*/i, "").trim();
          const packed = compact.replace(/[\s,，、;/|]+/g, "");
          if (/^[A-Z]{2,}$/i.test(packed) && Array.from(packed.toUpperCase()).every((ch) => ch.charCodeAt(0) <= maxLetterCode)) {
            expanded.push(...Array.from(packed.toUpperCase()));
            continue;
          }
        }
        expanded.push(item);
      }
      const mapped = [];
      for (const item of expanded) {
        const pureLetter = item.match(/^(?:选项|答案)?\s*[:：]?\s*([A-Z])\s*[.．、:：\]\)]?$/i);
        if (pureLetter) {
          const idx = pureLetter[1].toUpperCase().charCodeAt(0) - 65;
          if (idx >= 0 && idx < options.length) {
            mapped.push(options[idx]);
            continue;
          }
        }
        const prefixed = item.match(/^\s*([A-Z])\s*[.．、:：\]\)]\s*(.+)$/i);
        if (prefixed) {
          const idx = prefixed[1].toUpperCase().charCodeAt(0) - 65;
          const tail = prefixed[2].trim();
          if (idx >= 0 && idx < options.length && (options[idx] === tail || options[idx].includes(tail) || tail.includes(options[idx]))) {
            mapped.push(options[idx]);
            continue;
          }
          mapped.push(tail);
          continue;
        }
        mapped.push(item);
      }
      const unique = [...new Set(mapped.filter(Boolean))];
      if (!unique.length)
        return null;
      return kind === "single" ? [unique[0]] : unique;
    }
    return items;
  };
  var parseOpenAiResponse = (payload, status, question, requestedModel) => {
    if (isObject(payload) && isObject(payload.error)) {
      const errMsg = payload.error.message || payload.error.type || `模型接口返回错误 (${status})`;
      return apiError(errMsg, status);
    }
    if (status >= 400) {
      return apiError(`模型接口 HTTP ${status} 错误`, status);
    }
    if (!isObject(payload) || !Array.isArray(payload.choices) || !payload.choices.length) {
      return apiError("模型接口响应格式不正确（缺少 choices）", status);
    }
    const content = extractAssistantText(payload);
    const values = parseAiAnswerValues(content, question);
    if (!values || !values.length) {
      return apiError(`模型未能输出有效答案：${content.slice(0, 80) || "空响应"}`, status);
    }
    const stem = question?.searchText?.stem ?? question?.title ?? "";
    return {
      success: true,
      data: {
        items: [{
          stem,
          answer: {
            kind: "ai",
            values
          }
        }]
      },
      error: null,
      meta: {
        model: payload.model || requestedModel || DEFAULT_LOCAL_MODEL,
        credit_remaining: "本地模型"
      }
    };
  };
  var getAnswerValues = (response, question) => {
    if (!response?.success || !response?.data || !Array.isArray(response.data.items))
      return null;
    const items = response.data.items;
    const stem = question?.searchText?.stem ?? question?.title;
    const matches = items.length === 1 ? items : items.filter((item) => item.stem === stem);
    const answer = matches.length === 1 ? matches[0].answer : null;
    if (!answer || !Array.isArray(answer.values) || answer.values.length === 0)
      return null;
    if (answer.kind === "none" || answer.kind === "missing")
      return null;
    return answer.values;
  };

  // src/ai/client.js
  var fetchImageAsDataUrl = (imageUrl, signal) => {
    if (!imageUrl)
      return Promise.resolve(null);
    if (imageUrl.startsWith("data:image/"))
      return Promise.resolve(imageUrl);
    return new Promise((resolve) => {
      if (signal?.aborted)
        return resolve(null);
      let settled = false;
      let req;
      const done = (value) => {
        if (settled)
          return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        resolve(value);
      };
      const onAbort = () => {
        req?.abort?.();
        done(null);
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        req = _GM_xmlhttpRequest({
          url: imageUrl,
          method: "GET",
          responseType: "blob",
          timeout: 12e3,
          onload: (response) => {
            const blob = response.response;
            if (response.status >= 400 || !(blob instanceof Blob) || blob.size === 0 || blob.size > 4 * 1024 * 1024) {
              return done(null);
            }
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = typeof reader.result === "string" ? reader.result : null;
              done(result && result.startsWith("data:image/") ? result : null);
            };
            reader.onerror = () => done(null);
            reader.readAsDataURL(blob);
          },
          onerror: () => done(null),
          ontimeout: () => done(null),
          onabort: () => done(null)
        });
      } catch {
        done(null);
      }
    });
  };
  var collectQuestionImages = async (question, signal) => {
    const urls = extractQuestionImageUrls(question);
    if (!urls.length)
      return [];
    const results = await Promise.all(urls.map((u) => fetchImageAsDataUrl(u, signal)));
    return results.filter((item) => typeof item === "string" && item.length > 0);
  };
  var fetchLocalModels = async () => {
    const configStore = useConfigStore();
    const queryApi = configStore.queryApis[0];
    const apiKey = queryApi?.token?.trim() || "";
    let modelsUrl;
    try {
      modelsUrl = resolveOpenAiEndpoints(queryApi?.url || DEFAULT_LOCAL_API_URL).modelsUrl;
    } catch (error) {
      return { ok: false, models: [], message: error instanceof Error ? error.message : "API 地址不正确" };
    }
    const headers = { Accept: "application/json" };
    if (apiKey)
      headers.Authorization = `Bearer ${apiKey}`;
    return new Promise((resolve) => {
      try {
        _GM_xmlhttpRequest({
          url: modelsUrl,
          method: "GET",
          headers,
          timeout: 15e3,
          onload: (response) => {
            try {
              const payload = JSON.parse(response.responseText);
              if (isObject(payload) && isObject(payload.error)) {
                return resolve({
                  ok: false,
                  models: [],
                  message: payload.error.message || `鉴权或请求失败 (HTTP ${response.status})`
                });
              }
              const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
              const models = list.map((item) => typeof item === "string" ? item : item?.id).filter((id) => typeof id === "string" && id.trim()).sort();
              if (!models.length) {
                return resolve({
                  ok: false,
                  models: [],
                  message: response.status >= 400 ? `请求失败 (HTTP ${response.status})` : "未获取到可用模型列表"
                });
              }
              resolve({ ok: true, models, message: `已获取 ${models.length} 个模型` });
            } catch {
              resolve({
                ok: false,
                models: [],
                message: response.status === 401 ? "Magpie 鉴权失败，请填写有效的 Gateway Key" : `模型列表解析失败 (HTTP ${response.status})`
              });
            }
          },
          onerror: () => resolve({ ok: false, models: [], message: "无法连接本地 Magpie，请确认 Docker 容器已运行且端口正确" }),
          ontimeout: () => resolve({ ok: false, models: [], message: "连接本地 Magpie 超时" })
        });
      } catch {
        resolve({ ok: false, models: [], message: "发起请求失败" });
      }
    });
  };
  var testLocalConnection = async () => {
    const configStore = useConfigStore();
    const queryApi = configStore.queryApis[0];
    const apiKey = queryApi?.token?.trim() || "";
    const modelName = queryApi?.model?.trim() || DEFAULT_LOCAL_MODEL;
    let chatUrl;
    try {
      chatUrl = resolveOpenAiEndpoints(queryApi?.url || DEFAULT_LOCAL_API_URL).chatUrl;
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "API 地址不正确" };
    }
    const headers = { "Content-Type": "application/json" };
    if (apiKey)
      headers.Authorization = `Bearer ${apiKey}`;
    const startedAt = Date.now();
    return new Promise((resolve) => {
      try {
        _GM_xmlhttpRequest({
          url: chatUrl,
          method: "POST",
          headers,
          data: JSON.stringify({
            model: modelName,
            messages: [
              { role: "system", content: '仅输出 JSON：{"ok": true}' },
              { role: "user", content: "ping" }
            ],
            stream: false
          }),
          timeout: 3e4,
          onload: (response) => {
            const elapsed = ((Date.now() - startedAt) / 1e3).toFixed(1);
            try {
              const payload = JSON.parse(response.responseText);
              if (isObject(payload) && isObject(payload.error)) {
                return resolve({ ok: false, message: payload.error.message || `连接失败 (HTTP ${response.status})` });
              }
              if (response.status >= 400) {
                return resolve({ ok: false, message: `连接失败 (HTTP ${response.status})` });
              }
              const usedModel = payload?.model || modelName;
              resolve({ ok: true, message: `连接成功！模型 ${usedModel} 响应耗时 ${elapsed}s` });
            } catch {
              resolve({ ok: false, message: `响应解析失败 (HTTP ${response.status})` });
            }
          },
          onerror: () => resolve({ ok: false, message: "无法连接本地 Magpie，请确认 Docker 与端口正确" }),
          ontimeout: () => resolve({ ok: false, message: "测试请求超时（>30秒）" })
        });
      } catch {
        resolve({ ok: false, message: "测试请求发起失败" });
      }
    });
  };
  var sendChatCompletion = ({ url, headers, data, signal, isCurrent, question, modelName }) => new Promise((resolve) => {
    let settled = false;
    let request;
    const finish = (result, meta = {}) => {
      if (settled)
        return;
      settled = true;
      signal?.removeEventListener("abort", abort);
      resolve({ result, ...meta });
    };
    const abort = () => {
      finish(apiError("请求已取消"), { retryable: false });
      request?.abort?.();
    };
    signal?.addEventListener("abort", abort, { once: true });
    if (!isCurrent())
      return abort();
    try {
      request = _GM_xmlhttpRequest({
        url,
        method: "POST",
        headers,
        data,
        timeout: 6e4,
        onload: (response) => {
          if (!isCurrent())
            return finish(apiError("请求已取消"), { retryable: false });
          let result;
          let rawErrorText = "";
          try {
            const payload = JSON.parse(response.responseText);
            if (isObject(payload) && isObject(payload.error)) {
              rawErrorText = String(payload.error.message || payload.error.type || "");
            }
            result = parseOpenAiResponse(payload, response.status, question, modelName);
          } catch {
            result = apiError(`模型响应解析出错 (HTTP ${response.status})`, response.status);
          }
          if (response.status === 401 && !result.error?.message) {
            result = apiError("Magpie 鉴权失败，请填写有效的 Gateway Key 后重试", response.status);
          }
          const isVisionRejected = response.status === 400 && /(image|vision|multimodal|content.*array|unsupported.*type)/i.test(rawErrorText);
          const isTransientHttp = response.status === 429 || response.status >= 500;
          const isFormatError = !result.success && response.status >= 200 && response.status < 300;
          finish(result, {
            retryable: isTransientHttp || isFormatError,
            formatError: isFormatError,
            visionRejected: isVisionRejected
          });
        },
        onerror: () => finish(apiError("无法连接本地 Magpie 服务，请检查 Docker 与地址配置"), { retryable: true }),
        ontimeout: () => finish(apiError("本地模型响应超时（>60秒）"), { retryable: true }),
        onabort: () => finish(apiError("请求已取消"), { retryable: false })
      });
      if (signal?.aborted)
        request?.abort?.();
    } catch {
      finish(apiError("请求出错"), { retryable: false });
    }
  });
  var getAnswer = async (question, context = {}) => {
    const isCurrent = () => !context.signal?.aborted && (context.isCurrent?.() ?? true);
    if (!isCurrent())
      return apiError("请求已取消");
    if (!context.bypassCache) {
      const cached = getCachedAnswer(question);
      if (cached) {
        const stem = question?.searchText?.stem ?? question?.title ?? "";
        return {
          success: true,
          data: {
            items: [{
              stem,
              answer: {
                kind: "cache",
                values: cached.values
              }
            }]
          },
          error: null,
          meta: {
            model: `${cached.model} (缓存)`,
            cached: true,
            credit_remaining: "本地缓存"
          }
        };
      }
    }
    const configStore = useConfigStore();
    const queryApi = configStore.queryApis[0];
    const apiKey = queryApi?.token?.trim() || "";
    const apiBaseUrl = queryApi?.url?.trim() || DEFAULT_LOCAL_API_URL;
    const modelName = queryApi?.model?.trim() || DEFAULT_LOCAL_MODEL;
    const enableVision = queryApi?.enableVision !== false;
    let chatUrl;
    try {
      chatUrl = resolveOpenAiEndpoints(apiBaseUrl).chatUrl;
    } catch (error) {
      return apiError(error instanceof Error ? error.message : "模型 API 地址不正确，请检查配置");
    }
    const headers = { "Content-Type": "application/json" };
    if (apiKey)
      headers.Authorization = `Bearer ${apiKey}`;
    if (!context.skipDelay)
      await sleep(configStore.otherParams.params[0].value);
    if (!isCurrent())
      return apiError("请求已取消");
    let imageDataUrls = enableVision ? await collectQuestionImages(question, context.signal) : [];
    if (!isCurrent())
      return apiError("请求已取消");
    const MAX_RETRIES = 2;
    let extraHint = "";
    let lastResult = apiError("请求出错");
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (!isCurrent())
        return apiError("请求已取消");
      const data = JSON.stringify({
        model: modelName,
        messages: buildQuestionMessages(question, imageDataUrls, extraHint),
        stream: false
      });
      const outcome = await sendChatCompletion({
        url: chatUrl,
        headers,
        data,
        signal: context.signal,
        isCurrent,
        question,
        modelName
      });
      lastResult = outcome.result;
      if (lastResult.success) {
        const values = getAnswerValues(lastResult, question);
        if (values?.length) {
          setCachedAnswer(question, values, lastResult.meta?.model);
        }
        return lastResult;
      }
      if (outcome.visionRejected && imageDataUrls.length > 0) {
        imageDataUrls = [];
        extraHint = "";
        continue;
      }
      if (!outcome.retryable || attempt >= MAX_RETRIES) {
        break;
      }
      if (outcome.formatError) {
        extraHint = '上一次输出格式无效，请严格只返回合法 JSON 对象，例如 {"answers": ["A"]}，不要附加任何其他文字。';
      }
      await sleep(1.5 * (attempt + 1));
    }
    return lastResult;
  };

  // src/stores/log.js
  var useLogStore = _Pinia.defineStore("logStore", {
    state: () => ({
      logList: []
    }),
    actions: {
      addLog(message, type) {
        this.logList.push({
          message,
          time: getDateTime(),
          type
        });
      }
    }
  });

  // src/stores/question.js
  var useQuestionStore = _Pinia.defineStore("questionStore", {
    state: () => ({
      questionList: []
    }),
    actions: {
      addQuestion(question) {
        this.questionList.push(question);
      },
      clearQuestion() {
        this.questionList = [];
      }
    }
  });

  // src/utils/iframe.js
  var getOperators = () => _rxjs.operators || _rxjs;
  var getConcatMap = () => getOperators().concatMap;
  var IframeUtils = class _IframeUtils {
    static getIframes(element) {
      return Array.from(element.querySelectorAll("iframe"));
    }
    static getAllNestedIframes(element) {
      const iframes = _IframeUtils.getIframes(element);
      if (iframes.length === 0) {
        return _rxjs.of([]);
      }
      const { mergeMap, concatAll } = getOperators();
      return _rxjs.from(iframes).pipe(
        mergeMap(
          (iframe) => new _rxjs.Observable((subscriber) => {
            if (iframe.contentDocument) {
              const iframeDocument = iframe.contentDocument;
              const nestedIframes = _IframeUtils.getAllNestedIframes(iframeDocument.documentElement);
              nestedIframes.subscribe((nested) => {
                subscriber.next([iframe, ...nested]);
                subscriber.complete();
              });
            } else {
              subscriber.next([]);
              subscriber.complete();
            }
          })
        ),
        concatAll(),
        _rxjs.toArray()
      );
    }
  };

  // src/vendor/typr.js
  var Typr$1 = {};
  var Typr = {};
  Typr.parse = function(buff) {
    var bin = Typr._bin;
    var data = new Uint8Array(buff);
    var tag = bin.readASCII(data, 0, 4);
    if (tag == "ttcf") {
      var offset = 4;
      bin.readUshort(data, offset);
      offset += 2;
      bin.readUshort(data, offset);
      offset += 2;
      var numF = bin.readUint(data, offset);
      offset += 4;
      var fnts = [];
      for (var i = 0; i < numF; i++) {
        var foff = bin.readUint(data, offset);
        offset += 4;
        fnts.push(Typr._readFont(data, foff));
      }
      return fnts;
    } else
      return [Typr._readFont(data, 0)];
  };
  Typr._readFont = function(data, offset) {
    var bin = Typr._bin;
    var ooff = offset;
    bin.readFixed(data, offset);
    offset += 4;
    var numTables = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    var tags = [
      "cmap",
      "head",
      "hhea",
      "maxp",
      "hmtx",
      "name",
      "OS/2",
      "post",
      //"cvt",
      //"fpgm",
      "loca",
      "glyf",
      "kern",
      //"prep"
      //"gasp"
      "CFF ",
      "GPOS",
      "GSUB",
      "SVG "
      //"VORG",
    ];
    var obj = { _data: data, _offset: ooff };
    var tabs = {};
    for (var i = 0; i < numTables; i++) {
      var tag = bin.readASCII(data, offset, 4);
      offset += 4;
      bin.readUint(data, offset);
      offset += 4;
      var toffset = bin.readUint(data, offset);
      offset += 4;
      var length = bin.readUint(data, offset);
      offset += 4;
      tabs[tag] = { offset: toffset, length };
    }
    for (var i = 0; i < tags.length; i++) {
      var t = tags[i];
      if (tabs[t])
        obj[t.trim()] = Typr[t.trim()].parse(data, tabs[t].offset, tabs[t].length, obj);
    }
    return obj;
  };
  Typr._tabOffset = function(data, tab, foff) {
    var bin = Typr._bin;
    var numTables = bin.readUshort(data, foff + 4);
    var offset = foff + 12;
    for (var i = 0; i < numTables; i++) {
      var tag = bin.readASCII(data, offset, 4);
      offset += 4;
      bin.readUint(data, offset);
      offset += 4;
      var toffset = bin.readUint(data, offset);
      offset += 4;
      bin.readUint(data, offset);
      offset += 4;
      if (tag == tab)
        return toffset;
    }
    return 0;
  };
  Typr._bin = {
    readFixed: function(data, o) {
      return (data[o] << 8 | data[o + 1]) + (data[o + 2] << 8 | data[o + 3]) / (256 * 256 + 4);
    },
    readF2dot14: function(data, o) {
      var num = Typr._bin.readShort(data, o);
      return num / 16384;
    },
    readInt: function(buff, p) {
      return Typr._bin._view(buff).getInt32(p);
    },
    readInt8: function(buff, p) {
      return Typr._bin._view(buff).getInt8(p);
    },
    readShort: function(buff, p) {
      return Typr._bin._view(buff).getInt16(p);
    },
    readUshort: function(buff, p) {
      return Typr._bin._view(buff).getUint16(p);
    },
    readUshorts: function(buff, p, len) {
      var arr = [];
      for (var i = 0; i < len; i++)
        arr.push(Typr._bin.readUshort(buff, p + i * 2));
      return arr;
    },
    readUint: function(buff, p) {
      return Typr._bin._view(buff).getUint32(p);
    },
    readUint64: function(buff, p) {
      return Typr._bin.readUint(buff, p) * (4294967295 + 1) + Typr._bin.readUint(buff, p + 4);
    },
    readASCII: function(buff, p, l) {
      var s = "";
      for (var i = 0; i < l; i++)
        s += String.fromCharCode(buff[p + i]);
      return s;
    },
    readUnicode: function(buff, p, l) {
      var s = "";
      for (var i = 0; i < l; i++) {
        var c = buff[p++] << 8 | buff[p++];
        s += String.fromCharCode(c);
      }
      return s;
    },
    _tdec: typeof window !== "undefined" && window["TextDecoder"] ? new window["TextDecoder"]() : null,
    readUTF8: function(buff, p, l) {
      var tdec = Typr._bin._tdec;
      if (tdec && p == 0 && l == buff.length)
        return tdec["decode"](buff);
      return Typr._bin.readASCII(buff, p, l);
    },
    readBytes: function(buff, p, l) {
      var arr = [];
      for (var i = 0; i < l; i++)
        arr.push(buff[p + i]);
      return arr;
    },
    readASCIIArray: function(buff, p, l) {
      var s = [];
      for (var i = 0; i < l; i++)
        s.push(String.fromCharCode(buff[p + i]));
      return s;
    },
    _view: function(buff) {
      return buff._dataView || (buff._dataView = buff.buffer ? new DataView(buff.buffer, buff.byteOffset, buff.byteLength) : new DataView(new Uint8Array(buff).buffer));
    }
  };
  Typr._lctf = {};
  Typr._lctf.parse = function(data, offset, length, font, subt) {
    var bin = Typr._bin;
    var obj = {};
    var offset0 = offset;
    bin.readFixed(data, offset);
    offset += 4;
    var offScriptList = bin.readUshort(data, offset);
    offset += 2;
    var offFeatureList = bin.readUshort(data, offset);
    offset += 2;
    var offLookupList = bin.readUshort(data, offset);
    offset += 2;
    obj.scriptList = Typr._lctf.readScriptList(data, offset0 + offScriptList);
    obj.featureList = Typr._lctf.readFeatureList(data, offset0 + offFeatureList);
    obj.lookupList = Typr._lctf.readLookupList(data, offset0 + offLookupList, subt);
    return obj;
  };
  Typr._lctf.readLookupList = function(data, offset, subt) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = [];
    var count = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < count; i++) {
      var noff = bin.readUshort(data, offset);
      offset += 2;
      var lut = Typr._lctf.readLookupTable(data, offset0 + noff, subt);
      obj.push(lut);
    }
    return obj;
  };
  Typr._lctf.readLookupTable = function(data, offset, subt) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = { tabs: [] };
    obj.ltype = bin.readUshort(data, offset);
    offset += 2;
    obj.flag = bin.readUshort(data, offset);
    offset += 2;
    var cnt = bin.readUshort(data, offset);
    offset += 2;
    var ltype = obj.ltype;
    for (var i = 0; i < cnt; i++) {
      var noff = bin.readUshort(data, offset);
      offset += 2;
      var tab = subt(data, ltype, offset0 + noff, obj);
      obj.tabs.push(tab);
    }
    return obj;
  };
  Typr._lctf.numOfOnes = function(n) {
    var num = 0;
    for (var i = 0; i < 32; i++)
      if ((n >>> i & 1) != 0)
        num++;
    return num;
  };
  Typr._lctf.readClassDef = function(data, offset) {
    var bin = Typr._bin;
    var obj = [];
    var format = bin.readUshort(data, offset);
    offset += 2;
    if (format == 1) {
      var startGlyph = bin.readUshort(data, offset);
      offset += 2;
      var glyphCount = bin.readUshort(data, offset);
      offset += 2;
      for (var i = 0; i < glyphCount; i++) {
        obj.push(startGlyph + i);
        obj.push(startGlyph + i);
        obj.push(bin.readUshort(data, offset));
        offset += 2;
      }
    }
    if (format == 2) {
      var count = bin.readUshort(data, offset);
      offset += 2;
      for (var i = 0; i < count; i++) {
        obj.push(bin.readUshort(data, offset));
        offset += 2;
        obj.push(bin.readUshort(data, offset));
        offset += 2;
        obj.push(bin.readUshort(data, offset));
        offset += 2;
      }
    }
    return obj;
  };
  Typr._lctf.getInterval = function(tab, val) {
    for (var i = 0; i < tab.length; i += 3) {
      var start = tab[i], end = tab[i + 1];
      tab[i + 2];
      if (start <= val && val <= end)
        return i;
    }
    return -1;
  };
  Typr._lctf.readCoverage = function(data, offset) {
    var bin = Typr._bin;
    var cvg = {};
    cvg.fmt = bin.readUshort(data, offset);
    offset += 2;
    var count = bin.readUshort(data, offset);
    offset += 2;
    if (cvg.fmt == 1)
      cvg.tab = bin.readUshorts(data, offset, count);
    if (cvg.fmt == 2)
      cvg.tab = bin.readUshorts(data, offset, count * 3);
    return cvg;
  };
  Typr._lctf.coverageIndex = function(cvg, val) {
    var tab = cvg.tab;
    if (cvg.fmt == 1)
      return tab.indexOf(val);
    if (cvg.fmt == 2) {
      var ind = Typr._lctf.getInterval(tab, val);
      if (ind != -1)
        return tab[ind + 2] + (val - tab[ind]);
    }
    return -1;
  };
  Typr._lctf.readFeatureList = function(data, offset) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = [];
    var count = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < count; i++) {
      var tag = bin.readASCII(data, offset, 4);
      offset += 4;
      var noff = bin.readUshort(data, offset);
      offset += 2;
      var feat = Typr._lctf.readFeatureTable(data, offset0 + noff);
      feat.tag = tag.trim();
      obj.push(feat);
    }
    return obj;
  };
  Typr._lctf.readFeatureTable = function(data, offset) {
    var bin = Typr._bin;
    var offset0 = offset;
    var feat = {};
    var featureParams = bin.readUshort(data, offset);
    offset += 2;
    if (featureParams > 0) {
      feat.featureParams = offset0 + featureParams;
    }
    var lookupCount = bin.readUshort(data, offset);
    offset += 2;
    feat.tab = [];
    for (var i = 0; i < lookupCount; i++)
      feat.tab.push(bin.readUshort(data, offset + 2 * i));
    return feat;
  };
  Typr._lctf.readScriptList = function(data, offset) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = {};
    var count = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < count; i++) {
      var tag = bin.readASCII(data, offset, 4);
      offset += 4;
      var noff = bin.readUshort(data, offset);
      offset += 2;
      obj[tag.trim()] = Typr._lctf.readScriptTable(data, offset0 + noff);
    }
    return obj;
  };
  Typr._lctf.readScriptTable = function(data, offset) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = {};
    var defLangSysOff = bin.readUshort(data, offset);
    offset += 2;
    if (defLangSysOff > 0) {
      obj["default"] = Typr._lctf.readLangSysTable(data, offset0 + defLangSysOff);
    }
    var langSysCount = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < langSysCount; i++) {
      var tag = bin.readASCII(data, offset, 4);
      offset += 4;
      var langSysOff = bin.readUshort(data, offset);
      offset += 2;
      obj[tag.trim()] = Typr._lctf.readLangSysTable(data, offset0 + langSysOff);
    }
    return obj;
  };
  Typr._lctf.readLangSysTable = function(data, offset) {
    var bin = Typr._bin;
    var obj = {};
    bin.readUshort(data, offset);
    offset += 2;
    obj.reqFeature = bin.readUshort(data, offset);
    offset += 2;
    var featureCount = bin.readUshort(data, offset);
    offset += 2;
    obj.features = bin.readUshorts(data, offset, featureCount);
    return obj;
  };
  Typr.CFF = {};
  Typr.CFF.parse = function(data, offset, length) {
    var bin = Typr._bin;
    data = new Uint8Array(data.buffer, offset, length);
    offset = 0;
    data[offset];
    offset++;
    data[offset];
    offset++;
    data[offset];
    offset++;
    data[offset];
    offset++;
    var ninds = [];
    offset = Typr.CFF.readIndex(data, offset, ninds);
    var names = [];
    for (var i = 0; i < ninds.length - 1; i++)
      names.push(bin.readASCII(data, offset + ninds[i], ninds[i + 1] - ninds[i]));
    offset += ninds[ninds.length - 1];
    var tdinds = [];
    offset = Typr.CFF.readIndex(data, offset, tdinds);
    var topDicts = [];
    for (var i = 0; i < tdinds.length - 1; i++)
      topDicts.push(Typr.CFF.readDict(data, offset + tdinds[i], offset + tdinds[i + 1]));
    offset += tdinds[tdinds.length - 1];
    var topdict = topDicts[0];
    var sinds = [];
    offset = Typr.CFF.readIndex(data, offset, sinds);
    var strings = [];
    for (var i = 0; i < sinds.length - 1; i++)
      strings.push(bin.readASCII(data, offset + sinds[i], sinds[i + 1] - sinds[i]));
    offset += sinds[sinds.length - 1];
    Typr.CFF.readSubrs(data, offset, topdict);
    if (topdict.CharStrings) {
      offset = topdict.CharStrings;
      var sinds = [];
      offset = Typr.CFF.readIndex(data, offset, sinds);
      var cstr = [];
      for (var i = 0; i < sinds.length - 1; i++)
        cstr.push(bin.readBytes(data, offset + sinds[i], sinds[i + 1] - sinds[i]));
      topdict.CharStrings = cstr;
    }
    if (topdict.ROS) {
      offset = topdict.FDArray;
      var fdind = [];
      offset = Typr.CFF.readIndex(data, offset, fdind);
      topdict.FDArray = [];
      for (var i = 0; i < fdind.length - 1; i++) {
        var dict = Typr.CFF.readDict(data, offset + fdind[i], offset + fdind[i + 1]);
        Typr.CFF._readFDict(data, dict, strings);
        topdict.FDArray.push(dict);
      }
      offset += fdind[fdind.length - 1];
      offset = topdict.FDSelect;
      topdict.FDSelect = [];
      var fmt = data[offset];
      offset++;
      if (fmt == 3) {
        var rns = bin.readUshort(data, offset);
        offset += 2;
        for (var i = 0; i < rns + 1; i++) {
          topdict.FDSelect.push(bin.readUshort(data, offset), data[offset + 2]);
          offset += 3;
        }
      } else
        throw fmt;
    }
    if (topdict.Encoding)
      topdict.Encoding = Typr.CFF.readEncoding(data, topdict.Encoding, topdict.CharStrings.length);
    if (topdict.charset)
      topdict.charset = Typr.CFF.readCharset(data, topdict.charset, topdict.CharStrings.length);
    Typr.CFF._readFDict(data, topdict, strings);
    return topdict;
  };
  Typr.CFF._readFDict = function(data, dict, ss) {
    var offset;
    if (dict.Private) {
      offset = dict.Private[1];
      dict.Private = Typr.CFF.readDict(data, offset, offset + dict.Private[0]);
      if (dict.Private.Subrs)
        Typr.CFF.readSubrs(data, offset + dict.Private.Subrs, dict.Private);
    }
    for (var p in dict)
      if (["FamilyName", "FontName", "FullName", "Notice", "version", "Copyright"].indexOf(p) != -1)
        dict[p] = ss[dict[p] - 426 + 35];
  };
  Typr.CFF.readSubrs = function(data, offset, obj) {
    var bin = Typr._bin;
    var gsubinds = [];
    offset = Typr.CFF.readIndex(data, offset, gsubinds);
    var bias, nSubrs = gsubinds.length;
    if (nSubrs < 1240)
      bias = 107;
    else if (nSubrs < 33900)
      bias = 1131;
    else
      bias = 32768;
    obj.Bias = bias;
    obj.Subrs = [];
    for (var i = 0; i < gsubinds.length - 1; i++)
      obj.Subrs.push(bin.readBytes(data, offset + gsubinds[i], gsubinds[i + 1] - gsubinds[i]));
  };
  Typr.CFF.tableSE = [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    14,
    15,
    16,
    17,
    18,
    19,
    20,
    21,
    22,
    23,
    24,
    25,
    26,
    27,
    28,
    29,
    30,
    31,
    32,
    33,
    34,
    35,
    36,
    37,
    38,
    39,
    40,
    41,
    42,
    43,
    44,
    45,
    46,
    47,
    48,
    49,
    50,
    51,
    52,
    53,
    54,
    55,
    56,
    57,
    58,
    59,
    60,
    61,
    62,
    63,
    64,
    65,
    66,
    67,
    68,
    69,
    70,
    71,
    72,
    73,
    74,
    75,
    76,
    77,
    78,
    79,
    80,
    81,
    82,
    83,
    84,
    85,
    86,
    87,
    88,
    89,
    90,
    91,
    92,
    93,
    94,
    95,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    96,
    97,
    98,
    99,
    100,
    101,
    102,
    103,
    104,
    105,
    106,
    107,
    108,
    109,
    110,
    0,
    111,
    112,
    113,
    114,
    0,
    115,
    116,
    117,
    118,
    119,
    120,
    121,
    122,
    0,
    123,
    0,
    124,
    125,
    126,
    127,
    128,
    129,
    130,
    131,
    0,
    132,
    133,
    0,
    134,
    135,
    136,
    137,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    138,
    0,
    139,
    0,
    0,
    0,
    0,
    140,
    141,
    142,
    143,
    0,
    0,
    0,
    0,
    0,
    144,
    0,
    0,
    0,
    145,
    0,
    0,
    146,
    147,
    148,
    149,
    0,
    0,
    0,
    0
  ];
  Typr.CFF.glyphByUnicode = function(cff, code) {
    for (var i = 0; i < cff.charset.length; i++)
      if (cff.charset[i] == code)
        return i;
    return -1;
  };
  Typr.CFF.glyphBySE = function(cff, charcode) {
    if (charcode < 0 || charcode > 255)
      return -1;
    return Typr.CFF.glyphByUnicode(cff, Typr.CFF.tableSE[charcode]);
  };
  Typr.CFF.readEncoding = function(data, offset, num) {
    Typr._bin;
    var array = [".notdef"];
    var format = data[offset];
    offset++;
    if (format == 0) {
      var nCodes = data[offset];
      offset++;
      for (var i = 0; i < nCodes; i++)
        array.push(data[offset + i]);
    } else
      throw "error: unknown encoding format: " + format;
    return array;
  };
  Typr.CFF.readCharset = function(data, offset, num) {
    var bin = Typr._bin;
    var charset = [".notdef"];
    var format = data[offset];
    offset++;
    if (format == 0) {
      for (var i = 0; i < num; i++) {
        var first = bin.readUshort(data, offset);
        offset += 2;
        charset.push(first);
      }
    } else if (format == 1 || format == 2) {
      while (charset.length < num) {
        var first = bin.readUshort(data, offset);
        offset += 2;
        var nLeft = 0;
        if (format == 1) {
          nLeft = data[offset];
          offset++;
        } else {
          nLeft = bin.readUshort(data, offset);
          offset += 2;
        }
        for (var i = 0; i <= nLeft; i++) {
          charset.push(first);
          first++;
        }
      }
    } else
      throw "error: format: " + format;
    return charset;
  };
  Typr.CFF.readIndex = function(data, offset, inds) {
    var bin = Typr._bin;
    var count = bin.readUshort(data, offset) + 1;
    offset += 2;
    var offsize = data[offset];
    offset++;
    if (offsize == 1)
      for (var i = 0; i < count; i++)
        inds.push(data[offset + i]);
    else if (offsize == 2)
      for (var i = 0; i < count; i++)
        inds.push(bin.readUshort(data, offset + i * 2));
    else if (offsize == 3)
      for (var i = 0; i < count; i++)
        inds.push(bin.readUint(data, offset + i * 3 - 1) & 16777215);
    else if (count != 1)
      throw "unsupported offset size: " + offsize + ", count: " + count;
    offset += count * offsize;
    return offset - 1;
  };
  Typr.CFF.getCharString = function(data, offset, o) {
    var bin = Typr._bin;
    var b0 = data[offset], b1 = data[offset + 1];
    data[offset + 2];
    data[offset + 3];
    data[offset + 4];
    var vs = 1;
    var op = null, val = null;
    if (b0 <= 20) {
      op = b0;
      vs = 1;
    }
    if (b0 == 12) {
      op = b0 * 100 + b1;
      vs = 2;
    }
    if (21 <= b0 && b0 <= 27) {
      op = b0;
      vs = 1;
    }
    if (b0 == 28) {
      val = bin.readShort(data, offset + 1);
      vs = 3;
    }
    if (29 <= b0 && b0 <= 31) {
      op = b0;
      vs = 1;
    }
    if (32 <= b0 && b0 <= 246) {
      val = b0 - 139;
      vs = 1;
    }
    if (247 <= b0 && b0 <= 250) {
      val = (b0 - 247) * 256 + b1 + 108;
      vs = 2;
    }
    if (251 <= b0 && b0 <= 254) {
      val = -(b0 - 251) * 256 - b1 - 108;
      vs = 2;
    }
    if (b0 == 255) {
      val = bin.readInt(data, offset + 1) / 65535;
      vs = 5;
    }
    o.val = val != null ? val : "o" + op;
    o.size = vs;
  };
  Typr.CFF.readCharString = function(data, offset, length) {
    var end = offset + length;
    var bin = Typr._bin;
    var arr = [];
    while (offset < end) {
      var b0 = data[offset], b1 = data[offset + 1];
      data[offset + 2];
      data[offset + 3];
      data[offset + 4];
      var vs = 1;
      var op = null, val = null;
      if (b0 <= 20) {
        op = b0;
        vs = 1;
      }
      if (b0 == 12) {
        op = b0 * 100 + b1;
        vs = 2;
      }
      if (b0 == 19 || b0 == 20) {
        op = b0;
        vs = 2;
      }
      if (21 <= b0 && b0 <= 27) {
        op = b0;
        vs = 1;
      }
      if (b0 == 28) {
        val = bin.readShort(data, offset + 1);
        vs = 3;
      }
      if (29 <= b0 && b0 <= 31) {
        op = b0;
        vs = 1;
      }
      if (32 <= b0 && b0 <= 246) {
        val = b0 - 139;
        vs = 1;
      }
      if (247 <= b0 && b0 <= 250) {
        val = (b0 - 247) * 256 + b1 + 108;
        vs = 2;
      }
      if (251 <= b0 && b0 <= 254) {
        val = -(b0 - 251) * 256 - b1 - 108;
        vs = 2;
      }
      if (b0 == 255) {
        val = bin.readInt(data, offset + 1) / 65535;
        vs = 5;
      }
      arr.push(val != null ? val : "o" + op);
      offset += vs;
    }
    return arr;
  };
  Typr.CFF.readDict = function(data, offset, end) {
    var bin = Typr._bin;
    var dict = {};
    var carr = [];
    while (offset < end) {
      var b0 = data[offset], b1 = data[offset + 1];
      data[offset + 2];
      data[offset + 3];
      data[offset + 4];
      var vs = 1;
      var key = null, val = null;
      if (b0 == 28) {
        val = bin.readShort(data, offset + 1);
        vs = 3;
      }
      if (b0 == 29) {
        val = bin.readInt(data, offset + 1);
        vs = 5;
      }
      if (32 <= b0 && b0 <= 246) {
        val = b0 - 139;
        vs = 1;
      }
      if (247 <= b0 && b0 <= 250) {
        val = (b0 - 247) * 256 + b1 + 108;
        vs = 2;
      }
      if (251 <= b0 && b0 <= 254) {
        val = -(b0 - 251) * 256 - b1 - 108;
        vs = 2;
      }
      if (b0 == 255) {
        val = bin.readInt(data, offset + 1) / 65535;
        vs = 5;
        throw "unknown number";
      }
      if (b0 == 30) {
        var nibs = [];
        vs = 1;
        while (true) {
          var b = data[offset + vs];
          vs++;
          var nib0 = b >> 4, nib1 = b & 15;
          if (nib0 != 15)
            nibs.push(nib0);
          if (nib1 != 15)
            nibs.push(nib1);
          if (nib1 == 15)
            break;
        }
        var s = "";
        var chars = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, ".", "e", "e-", "reserved", "-", "endOfNumber"];
        for (var i = 0; i < nibs.length; i++)
          s += chars[nibs[i]];
        val = parseFloat(s);
      }
      if (b0 <= 21) {
        var keys = [
          "version",
          "Notice",
          "FullName",
          "FamilyName",
          "Weight",
          "FontBBox",
          "BlueValues",
          "OtherBlues",
          "FamilyBlues",
          "FamilyOtherBlues",
          "StdHW",
          "StdVW",
          "escape",
          "UniqueID",
          "XUID",
          "charset",
          "Encoding",
          "CharStrings",
          "Private",
          "Subrs",
          "defaultWidthX",
          "nominalWidthX"
        ];
        key = keys[b0];
        vs = 1;
        if (b0 == 12) {
          var keys = [
            "Copyright",
            "isFixedPitch",
            "ItalicAngle",
            "UnderlinePosition",
            "UnderlineThickness",
            "PaintType",
            "CharstringType",
            "FontMatrix",
            "StrokeWidth",
            "BlueScale",
            "BlueShift",
            "BlueFuzz",
            "StemSnapH",
            "StemSnapV",
            "ForceBold",
            0,
            0,
            "LanguageGroup",
            "ExpansionFactor",
            "initialRandomSeed",
            "SyntheticBase",
            "PostScript",
            "BaseFontName",
            "BaseFontBlend",
            0,
            0,
            0,
            0,
            0,
            0,
            "ROS",
            "CIDFontVersion",
            "CIDFontRevision",
            "CIDFontType",
            "CIDCount",
            "UIDBase",
            "FDArray",
            "FDSelect",
            "FontName"
          ];
          key = keys[b1];
          vs = 2;
        }
      }
      if (key != null) {
        dict[key] = carr.length == 1 ? carr[0] : carr;
        carr = [];
      } else
        carr.push(val);
      offset += vs;
    }
    return dict;
  };
  Typr.cmap = {};
  Typr.cmap.parse = function(data, offset, length) {
    data = new Uint8Array(data.buffer, offset, length);
    offset = 0;
    var bin = Typr._bin;
    var obj = {};
    bin.readUshort(data, offset);
    offset += 2;
    var numTables = bin.readUshort(data, offset);
    offset += 2;
    var offs = [];
    obj.tables = [];
    for (var i = 0; i < numTables; i++) {
      var platformID = bin.readUshort(data, offset);
      offset += 2;
      var encodingID = bin.readUshort(data, offset);
      offset += 2;
      var noffset = bin.readUint(data, offset);
      offset += 4;
      var id = "p" + platformID + "e" + encodingID;
      var tind = offs.indexOf(noffset);
      if (tind == -1) {
        tind = obj.tables.length;
        var subt;
        offs.push(noffset);
        var format = bin.readUshort(data, noffset);
        if (format == 0)
          subt = Typr.cmap.parse0(data, noffset);
        else if (format == 4)
          subt = Typr.cmap.parse4(data, noffset);
        else if (format == 6)
          subt = Typr.cmap.parse6(data, noffset);
        else if (format == 12)
          subt = Typr.cmap.parse12(data, noffset);
        else
          console.warn("unknown format: " + format, platformID, encodingID, noffset);
        obj.tables.push(subt);
      }
      if (obj[id] != null)
        throw "multiple tables for one platform+encoding";
      obj[id] = tind;
    }
    return obj;
  };
  Typr.cmap.parse0 = function(data, offset) {
    var bin = Typr._bin;
    var obj = {};
    obj.format = bin.readUshort(data, offset);
    offset += 2;
    var len = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    obj.map = [];
    for (var i = 0; i < len - 6; i++)
      obj.map.push(data[offset + i]);
    return obj;
  };
  Typr.cmap.parse4 = function(data, offset) {
    var bin = Typr._bin;
    var offset0 = offset;
    var obj = {};
    obj.format = bin.readUshort(data, offset);
    offset += 2;
    var length = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    var segCountX2 = bin.readUshort(data, offset);
    offset += 2;
    var segCount = segCountX2 / 2;
    obj.searchRange = bin.readUshort(data, offset);
    offset += 2;
    obj.entrySelector = bin.readUshort(data, offset);
    offset += 2;
    obj.rangeShift = bin.readUshort(data, offset);
    offset += 2;
    obj.endCount = bin.readUshorts(data, offset, segCount);
    offset += segCount * 2;
    offset += 2;
    obj.startCount = bin.readUshorts(data, offset, segCount);
    offset += segCount * 2;
    obj.idDelta = [];
    for (var i = 0; i < segCount; i++) {
      obj.idDelta.push(bin.readShort(data, offset));
      offset += 2;
    }
    obj.idRangeOffset = bin.readUshorts(data, offset, segCount);
    offset += segCount * 2;
    obj.glyphIdArray = [];
    while (offset < offset0 + length) {
      obj.glyphIdArray.push(bin.readUshort(data, offset));
      offset += 2;
    }
    return obj;
  };
  Typr.cmap.parse6 = function(data, offset) {
    var bin = Typr._bin;
    var obj = {};
    obj.format = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    obj.firstCode = bin.readUshort(data, offset);
    offset += 2;
    var entryCount = bin.readUshort(data, offset);
    offset += 2;
    obj.glyphIdArray = [];
    for (var i = 0; i < entryCount; i++) {
      obj.glyphIdArray.push(bin.readUshort(data, offset));
      offset += 2;
    }
    return obj;
  };
  Typr.cmap.parse12 = function(data, offset) {
    var bin = Typr._bin;
    var obj = {};
    obj.format = bin.readUshort(data, offset);
    offset += 2;
    offset += 2;
    bin.readUint(data, offset);
    offset += 4;
    bin.readUint(data, offset);
    offset += 4;
    var nGroups = bin.readUint(data, offset);
    offset += 4;
    obj.groups = [];
    for (var i = 0; i < nGroups; i++) {
      var off = offset + i * 12;
      var startCharCode = bin.readUint(data, off + 0);
      var endCharCode = bin.readUint(data, off + 4);
      var startGlyphID = bin.readUint(data, off + 8);
      obj.groups.push([startCharCode, endCharCode, startGlyphID]);
    }
    return obj;
  };
  Typr.glyf = {};
  Typr.glyf.parse = function(data, offset, length, font) {
    var obj = [];
    for (var g = 0; g < font.maxp.numGlyphs; g++)
      obj.push(null);
    return obj;
  };
  Typr.glyf._parseGlyf = function(font, g) {
    var bin = Typr._bin;
    var data = font._data;
    var offset = Typr._tabOffset(data, "glyf", font._offset) + font.loca[g];
    if (font.loca[g] == font.loca[g + 1])
      return null;
    var gl = {};
    gl.noc = bin.readShort(data, offset);
    offset += 2;
    gl.xMin = bin.readShort(data, offset);
    offset += 2;
    gl.yMin = bin.readShort(data, offset);
    offset += 2;
    gl.xMax = bin.readShort(data, offset);
    offset += 2;
    gl.yMax = bin.readShort(data, offset);
    offset += 2;
    if (gl.xMin >= gl.xMax || gl.yMin >= gl.yMax)
      return null;
    if (gl.noc > 0) {
      gl.endPts = [];
      for (var i = 0; i < gl.noc; i++) {
        gl.endPts.push(bin.readUshort(data, offset));
        offset += 2;
      }
      var instructionLength = bin.readUshort(data, offset);
      offset += 2;
      if (data.length - offset < instructionLength)
        return null;
      gl.instructions = bin.readBytes(data, offset, instructionLength);
      offset += instructionLength;
      var crdnum = gl.endPts[gl.noc - 1] + 1;
      gl.flags = [];
      for (var i = 0; i < crdnum; i++) {
        var flag = data[offset];
        offset++;
        gl.flags.push(flag);
        if ((flag & 8) != 0) {
          var rep = data[offset];
          offset++;
          for (var j = 0; j < rep; j++) {
            gl.flags.push(flag);
            i++;
          }
        }
      }
      gl.xs = [];
      for (var i = 0; i < crdnum; i++) {
        var i8 = (gl.flags[i] & 2) != 0, same = (gl.flags[i] & 16) != 0;
        if (i8) {
          gl.xs.push(same ? data[offset] : -data[offset]);
          offset++;
        } else {
          if (same)
            gl.xs.push(0);
          else {
            gl.xs.push(bin.readShort(data, offset));
            offset += 2;
          }
        }
      }
      gl.ys = [];
      for (var i = 0; i < crdnum; i++) {
        var i8 = (gl.flags[i] & 4) != 0, same = (gl.flags[i] & 32) != 0;
        if (i8) {
          gl.ys.push(same ? data[offset] : -data[offset]);
          offset++;
        } else {
          if (same)
            gl.ys.push(0);
          else {
            gl.ys.push(bin.readShort(data, offset));
            offset += 2;
          }
        }
      }
      var x = 0, y = 0;
      for (var i = 0; i < crdnum; i++) {
        x += gl.xs[i];
        y += gl.ys[i];
        gl.xs[i] = x;
        gl.ys[i] = y;
      }
    } else {
      var ARG_1_AND_2_ARE_WORDS = 1 << 0;
      var ARGS_ARE_XY_VALUES = 1 << 1;
      var WE_HAVE_A_SCALE = 1 << 3;
      var MORE_COMPONENTS = 1 << 5;
      var WE_HAVE_AN_X_AND_Y_SCALE = 1 << 6;
      var WE_HAVE_A_TWO_BY_TWO = 1 << 7;
      var WE_HAVE_INSTRUCTIONS = 1 << 8;
      gl.parts = [];
      var flags;
      do {
        flags = bin.readUshort(data, offset);
        offset += 2;
        var part = { m: { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }, p1: -1, p2: -1 };
        gl.parts.push(part);
        part.glyphIndex = bin.readUshort(data, offset);
        offset += 2;
        if (flags & ARG_1_AND_2_ARE_WORDS) {
          var arg1 = bin.readShort(data, offset);
          offset += 2;
          var arg2 = bin.readShort(data, offset);
          offset += 2;
        } else {
          var arg1 = bin.readInt8(data, offset);
          offset++;
          var arg2 = bin.readInt8(data, offset);
          offset++;
        }
        if (flags & ARGS_ARE_XY_VALUES) {
          part.m.tx = arg1;
          part.m.ty = arg2;
        } else {
          part.p1 = arg1;
          part.p2 = arg2;
        }
        if (flags & WE_HAVE_A_SCALE) {
          part.m.a = part.m.d = bin.readF2dot14(data, offset);
          offset += 2;
        } else if (flags & WE_HAVE_AN_X_AND_Y_SCALE) {
          part.m.a = bin.readF2dot14(data, offset);
          offset += 2;
          part.m.d = bin.readF2dot14(data, offset);
          offset += 2;
        } else if (flags & WE_HAVE_A_TWO_BY_TWO) {
          part.m.a = bin.readF2dot14(data, offset);
          offset += 2;
          part.m.b = bin.readF2dot14(data, offset);
          offset += 2;
          part.m.c = bin.readF2dot14(data, offset);
          offset += 2;
          part.m.d = bin.readF2dot14(data, offset);
          offset += 2;
        }
      } while (flags & MORE_COMPONENTS);
      if (flags & WE_HAVE_INSTRUCTIONS) {
        var numInstr = bin.readUshort(data, offset);
        offset += 2;
        gl.instr = [];
        for (var i = 0; i < numInstr; i++) {
          gl.instr.push(data[offset]);
          offset++;
        }
      }
    }
    return gl;
  };
  Typr.GPOS = {};
  Typr.GPOS.parse = function(data, offset, length, font) {
    return Typr._lctf.parse(data, offset, length, font, Typr.GPOS.subt);
  };
  Typr.GPOS.subt = function(data, ltype, offset, ltable) {
    var bin = Typr._bin, offset0 = offset, tab = {};
    tab.fmt = bin.readUshort(data, offset);
    offset += 2;
    if (ltype == 1 || ltype == 2 || ltype == 3 || ltype == 7 || ltype == 8 && tab.fmt <= 2) {
      var covOff = bin.readUshort(data, offset);
      offset += 2;
      tab.coverage = Typr._lctf.readCoverage(data, covOff + offset0);
    }
    if (ltype == 1 && tab.fmt == 1) {
      var valFmt1 = bin.readUshort(data, offset);
      offset += 2;
      var ones1 = Typr._lctf.numOfOnes(valFmt1);
      if (valFmt1 != 0)
        tab.pos = Typr.GPOS.readValueRecord(data, offset, valFmt1);
    } else if (ltype == 2 && tab.fmt >= 1 && tab.fmt <= 2) {
      var valFmt1 = bin.readUshort(data, offset);
      offset += 2;
      var valFmt2 = bin.readUshort(data, offset);
      offset += 2;
      var ones1 = Typr._lctf.numOfOnes(valFmt1);
      var ones2 = Typr._lctf.numOfOnes(valFmt2);
      if (tab.fmt == 1) {
        tab.pairsets = [];
        var psc = bin.readUshort(data, offset);
        offset += 2;
        for (var i = 0; i < psc; i++) {
          var psoff = offset0 + bin.readUshort(data, offset);
          offset += 2;
          var pvc = bin.readUshort(data, psoff);
          psoff += 2;
          var arr = [];
          for (var j = 0; j < pvc; j++) {
            var gid2 = bin.readUshort(data, psoff);
            psoff += 2;
            var value1, value2;
            if (valFmt1 != 0) {
              value1 = Typr.GPOS.readValueRecord(data, psoff, valFmt1);
              psoff += ones1 * 2;
            }
            if (valFmt2 != 0) {
              value2 = Typr.GPOS.readValueRecord(data, psoff, valFmt2);
              psoff += ones2 * 2;
            }
            arr.push({ gid2, val1: value1, val2: value2 });
          }
          tab.pairsets.push(arr);
        }
      }
      if (tab.fmt == 2) {
        var classDef1 = bin.readUshort(data, offset);
        offset += 2;
        var classDef2 = bin.readUshort(data, offset);
        offset += 2;
        var class1Count = bin.readUshort(data, offset);
        offset += 2;
        var class2Count = bin.readUshort(data, offset);
        offset += 2;
        tab.classDef1 = Typr._lctf.readClassDef(data, offset0 + classDef1);
        tab.classDef2 = Typr._lctf.readClassDef(data, offset0 + classDef2);
        tab.matrix = [];
        for (var i = 0; i < class1Count; i++) {
          var row = [];
          for (var j = 0; j < class2Count; j++) {
            var value1 = null, value2 = null;
            if (valFmt1 != 0) {
              value1 = Typr.GPOS.readValueRecord(data, offset, valFmt1);
              offset += ones1 * 2;
            }
            if (valFmt2 != 0) {
              value2 = Typr.GPOS.readValueRecord(data, offset, valFmt2);
              offset += ones2 * 2;
            }
            row.push({ val1: value1, val2: value2 });
          }
          tab.matrix.push(row);
        }
      }
    } else if (ltype == 9 && tab.fmt == 1) {
      var extType = bin.readUshort(data, offset);
      offset += 2;
      var extOffset = bin.readUint(data, offset);
      offset += 4;
      if (ltable.ltype == 9) {
        ltable.ltype = extType;
      } else if (ltable.ltype != extType) {
        throw "invalid extension substitution";
      }
      return Typr.GPOS.subt(data, ltable.ltype, offset0 + extOffset);
    } else
      console.warn("unsupported GPOS table LookupType", ltype, "format", tab.fmt);
    return tab;
  };
  Typr.GPOS.readValueRecord = function(data, offset, valFmt) {
    var bin = Typr._bin;
    var arr = [];
    arr.push(valFmt & 1 ? bin.readShort(data, offset) : 0);
    offset += valFmt & 1 ? 2 : 0;
    arr.push(valFmt & 2 ? bin.readShort(data, offset) : 0);
    offset += valFmt & 2 ? 2 : 0;
    arr.push(valFmt & 4 ? bin.readShort(data, offset) : 0);
    offset += valFmt & 4 ? 2 : 0;
    arr.push(valFmt & 8 ? bin.readShort(data, offset) : 0);
    offset += valFmt & 8 ? 2 : 0;
    return arr;
  };
  Typr.GSUB = {};
  Typr.GSUB.parse = function(data, offset, length, font) {
    return Typr._lctf.parse(data, offset, length, font, Typr.GSUB.subt);
  };
  Typr.GSUB.subt = function(data, ltype, offset, ltable) {
    var bin = Typr._bin, offset0 = offset, tab = {};
    tab.fmt = bin.readUshort(data, offset);
    offset += 2;
    if (ltype != 1 && ltype != 4 && ltype != 5 && ltype != 6)
      return null;
    if (ltype == 1 || ltype == 4 || ltype == 5 && tab.fmt <= 2 || ltype == 6 && tab.fmt <= 2) {
      var covOff = bin.readUshort(data, offset);
      offset += 2;
      tab.coverage = Typr._lctf.readCoverage(data, offset0 + covOff);
    }
    if (ltype == 1 && tab.fmt >= 1 && tab.fmt <= 2) {
      if (tab.fmt == 1) {
        tab.delta = bin.readShort(data, offset);
        offset += 2;
      } else if (tab.fmt == 2) {
        var cnt = bin.readUshort(data, offset);
        offset += 2;
        tab.newg = bin.readUshorts(data, offset, cnt);
        offset += tab.newg.length * 2;
      }
    } else if (ltype == 4) {
      tab.vals = [];
      var cnt = bin.readUshort(data, offset);
      offset += 2;
      for (var i = 0; i < cnt; i++) {
        var loff = bin.readUshort(data, offset);
        offset += 2;
        tab.vals.push(Typr.GSUB.readLigatureSet(data, offset0 + loff));
      }
    } else if (ltype == 5 && tab.fmt == 2) {
      if (tab.fmt == 2) {
        var cDefOffset = bin.readUshort(data, offset);
        offset += 2;
        tab.cDef = Typr._lctf.readClassDef(data, offset0 + cDefOffset);
        tab.scset = [];
        var subClassSetCount = bin.readUshort(data, offset);
        offset += 2;
        for (var i = 0; i < subClassSetCount; i++) {
          var scsOff = bin.readUshort(data, offset);
          offset += 2;
          tab.scset.push(scsOff == 0 ? null : Typr.GSUB.readSubClassSet(data, offset0 + scsOff));
        }
      }
    } else if (ltype == 6 && tab.fmt == 3) {
      if (tab.fmt == 3) {
        for (var i = 0; i < 3; i++) {
          var cnt = bin.readUshort(data, offset);
          offset += 2;
          var cvgs = [];
          for (var j = 0; j < cnt; j++)
            cvgs.push(Typr._lctf.readCoverage(data, offset0 + bin.readUshort(data, offset + j * 2)));
          offset += cnt * 2;
          if (i == 0)
            tab.backCvg = cvgs;
          if (i == 1)
            tab.inptCvg = cvgs;
          if (i == 2)
            tab.ahedCvg = cvgs;
        }
        var cnt = bin.readUshort(data, offset);
        offset += 2;
        tab.lookupRec = Typr.GSUB.readSubstLookupRecords(data, offset, cnt);
      }
    } else if (ltype == 7 && tab.fmt == 1) {
      var extType = bin.readUshort(data, offset);
      offset += 2;
      var extOffset = bin.readUint(data, offset);
      offset += 4;
      if (ltable.ltype == 9) {
        ltable.ltype = extType;
      } else if (ltable.ltype != extType) {
        throw "invalid extension substitution";
      }
      return Typr.GSUB.subt(data, ltable.ltype, offset0 + extOffset);
    } else
      console.warn("unsupported GSUB table LookupType", ltype, "format", tab.fmt);
    return tab;
  };
  Typr.GSUB.readSubClassSet = function(data, offset) {
    var rUs = Typr._bin.readUshort, offset0 = offset, lset = [];
    var cnt = rUs(data, offset);
    offset += 2;
    for (var i = 0; i < cnt; i++) {
      var loff = rUs(data, offset);
      offset += 2;
      lset.push(Typr.GSUB.readSubClassRule(data, offset0 + loff));
    }
    return lset;
  };
  Typr.GSUB.readSubClassRule = function(data, offset) {
    var rUs = Typr._bin.readUshort, rule = {};
    var gcount = rUs(data, offset);
    offset += 2;
    var scount = rUs(data, offset);
    offset += 2;
    rule.input = [];
    for (var i = 0; i < gcount - 1; i++) {
      rule.input.push(rUs(data, offset));
      offset += 2;
    }
    rule.substLookupRecords = Typr.GSUB.readSubstLookupRecords(data, offset, scount);
    return rule;
  };
  Typr.GSUB.readSubstLookupRecords = function(data, offset, cnt) {
    var rUs = Typr._bin.readUshort;
    var out = [];
    for (var i = 0; i < cnt; i++) {
      out.push(rUs(data, offset), rUs(data, offset + 2));
      offset += 4;
    }
    return out;
  };
  Typr.GSUB.readChainSubClassSet = function(data, offset) {
    var bin = Typr._bin, offset0 = offset, lset = [];
    var cnt = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < cnt; i++) {
      var loff = bin.readUshort(data, offset);
      offset += 2;
      lset.push(Typr.GSUB.readChainSubClassRule(data, offset0 + loff));
    }
    return lset;
  };
  Typr.GSUB.readChainSubClassRule = function(data, offset) {
    var bin = Typr._bin, rule = {};
    var pps = ["backtrack", "input", "lookahead"];
    for (var pi = 0; pi < pps.length; pi++) {
      var cnt = bin.readUshort(data, offset);
      offset += 2;
      if (pi == 1)
        cnt--;
      rule[pps[pi]] = bin.readUshorts(data, offset, cnt);
      offset += rule[pps[pi]].length * 2;
    }
    var cnt = bin.readUshort(data, offset);
    offset += 2;
    rule.subst = bin.readUshorts(data, offset, cnt * 2);
    offset += rule.subst.length * 2;
    return rule;
  };
  Typr.GSUB.readLigatureSet = function(data, offset) {
    var bin = Typr._bin, offset0 = offset, lset = [];
    var lcnt = bin.readUshort(data, offset);
    offset += 2;
    for (var j = 0; j < lcnt; j++) {
      var loff = bin.readUshort(data, offset);
      offset += 2;
      lset.push(Typr.GSUB.readLigature(data, offset0 + loff));
    }
    return lset;
  };
  Typr.GSUB.readLigature = function(data, offset) {
    var bin = Typr._bin, lig = { chain: [] };
    lig.nglyph = bin.readUshort(data, offset);
    offset += 2;
    var ccnt = bin.readUshort(data, offset);
    offset += 2;
    for (var k = 0; k < ccnt - 1; k++) {
      lig.chain.push(bin.readUshort(data, offset));
      offset += 2;
    }
    return lig;
  };
  Typr.head = {};
  Typr.head.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = {};
    bin.readFixed(data, offset);
    offset += 4;
    obj.fontRevision = bin.readFixed(data, offset);
    offset += 4;
    bin.readUint(data, offset);
    offset += 4;
    bin.readUint(data, offset);
    offset += 4;
    obj.flags = bin.readUshort(data, offset);
    offset += 2;
    obj.unitsPerEm = bin.readUshort(data, offset);
    offset += 2;
    obj.created = bin.readUint64(data, offset);
    offset += 8;
    obj.modified = bin.readUint64(data, offset);
    offset += 8;
    obj.xMin = bin.readShort(data, offset);
    offset += 2;
    obj.yMin = bin.readShort(data, offset);
    offset += 2;
    obj.xMax = bin.readShort(data, offset);
    offset += 2;
    obj.yMax = bin.readShort(data, offset);
    offset += 2;
    obj.macStyle = bin.readUshort(data, offset);
    offset += 2;
    obj.lowestRecPPEM = bin.readUshort(data, offset);
    offset += 2;
    obj.fontDirectionHint = bin.readShort(data, offset);
    offset += 2;
    obj.indexToLocFormat = bin.readShort(data, offset);
    offset += 2;
    obj.glyphDataFormat = bin.readShort(data, offset);
    offset += 2;
    return obj;
  };
  Typr.hhea = {};
  Typr.hhea.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = {};
    bin.readFixed(data, offset);
    offset += 4;
    obj.ascender = bin.readShort(data, offset);
    offset += 2;
    obj.descender = bin.readShort(data, offset);
    offset += 2;
    obj.lineGap = bin.readShort(data, offset);
    offset += 2;
    obj.advanceWidthMax = bin.readUshort(data, offset);
    offset += 2;
    obj.minLeftSideBearing = bin.readShort(data, offset);
    offset += 2;
    obj.minRightSideBearing = bin.readShort(data, offset);
    offset += 2;
    obj.xMaxExtent = bin.readShort(data, offset);
    offset += 2;
    obj.caretSlopeRise = bin.readShort(data, offset);
    offset += 2;
    obj.caretSlopeRun = bin.readShort(data, offset);
    offset += 2;
    obj.caretOffset = bin.readShort(data, offset);
    offset += 2;
    offset += 4 * 2;
    obj.metricDataFormat = bin.readShort(data, offset);
    offset += 2;
    obj.numberOfHMetrics = bin.readUshort(data, offset);
    offset += 2;
    return obj;
  };
  Typr.hmtx = {};
  Typr.hmtx.parse = function(data, offset, length, font) {
    var bin = Typr._bin;
    var obj = {};
    obj.aWidth = [];
    obj.lsBearing = [];
    var aw = 0, lsb = 0;
    for (var i = 0; i < font.maxp.numGlyphs; i++) {
      if (i < font.hhea.numberOfHMetrics) {
        aw = bin.readUshort(data, offset);
        offset += 2;
        lsb = bin.readShort(data, offset);
        offset += 2;
      }
      obj.aWidth.push(aw);
      obj.lsBearing.push(lsb);
    }
    return obj;
  };
  Typr.kern = {};
  Typr.kern.parse = function(data, offset, length, font) {
    var bin = Typr._bin;
    var version = bin.readUshort(data, offset);
    offset += 2;
    if (version == 1)
      return Typr.kern.parseV1(data, offset - 2, length, font);
    var nTables = bin.readUshort(data, offset);
    offset += 2;
    var map2 = { glyph1: [], rval: [] };
    for (var i = 0; i < nTables; i++) {
      offset += 2;
      var length = bin.readUshort(data, offset);
      offset += 2;
      var coverage = bin.readUshort(data, offset);
      offset += 2;
      var format = coverage >>> 8;
      format &= 15;
      if (format == 0)
        offset = Typr.kern.readFormat0(data, offset, map2);
      else
        throw "unknown kern table format: " + format;
    }
    return map2;
  };
  Typr.kern.parseV1 = function(data, offset, length, font) {
    var bin = Typr._bin;
    bin.readFixed(data, offset);
    offset += 4;
    var nTables = bin.readUint(data, offset);
    offset += 4;
    var map2 = { glyph1: [], rval: [] };
    for (var i = 0; i < nTables; i++) {
      bin.readUint(data, offset);
      offset += 4;
      var coverage = bin.readUshort(data, offset);
      offset += 2;
      bin.readUshort(data, offset);
      offset += 2;
      var format = coverage >>> 8;
      format &= 15;
      if (format == 0)
        offset = Typr.kern.readFormat0(data, offset, map2);
      else
        throw "unknown kern table format: " + format;
    }
    return map2;
  };
  Typr.kern.readFormat0 = function(data, offset, map2) {
    var bin = Typr._bin;
    var pleft = -1;
    var nPairs = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    for (var j = 0; j < nPairs; j++) {
      var left = bin.readUshort(data, offset);
      offset += 2;
      var right = bin.readUshort(data, offset);
      offset += 2;
      var value = bin.readShort(data, offset);
      offset += 2;
      if (left != pleft) {
        map2.glyph1.push(left);
        map2.rval.push({ glyph2: [], vals: [] });
      }
      var rval = map2.rval[map2.rval.length - 1];
      rval.glyph2.push(right);
      rval.vals.push(value);
      pleft = left;
    }
    return offset;
  };
  Typr.loca = {};
  Typr.loca.parse = function(data, offset, length, font) {
    var bin = Typr._bin;
    var obj = [];
    var ver = font.head.indexToLocFormat;
    var len = font.maxp.numGlyphs + 1;
    if (ver == 0)
      for (var i = 0; i < len; i++)
        obj.push(bin.readUshort(data, offset + (i << 1)) << 1);
    if (ver == 1)
      for (var i = 0; i < len; i++)
        obj.push(bin.readUint(data, offset + (i << 2)));
    return obj;
  };
  Typr.maxp = {};
  Typr.maxp.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = {};
    var ver = bin.readUint(data, offset);
    offset += 4;
    obj.numGlyphs = bin.readUshort(data, offset);
    offset += 2;
    if (ver == 65536) {
      obj.maxPoints = bin.readUshort(data, offset);
      offset += 2;
      obj.maxContours = bin.readUshort(data, offset);
      offset += 2;
      obj.maxCompositePoints = bin.readUshort(data, offset);
      offset += 2;
      obj.maxCompositeContours = bin.readUshort(data, offset);
      offset += 2;
      obj.maxZones = bin.readUshort(data, offset);
      offset += 2;
      obj.maxTwilightPoints = bin.readUshort(data, offset);
      offset += 2;
      obj.maxStorage = bin.readUshort(data, offset);
      offset += 2;
      obj.maxFunctionDefs = bin.readUshort(data, offset);
      offset += 2;
      obj.maxInstructionDefs = bin.readUshort(data, offset);
      offset += 2;
      obj.maxStackElements = bin.readUshort(data, offset);
      offset += 2;
      obj.maxSizeOfInstructions = bin.readUshort(data, offset);
      offset += 2;
      obj.maxComponentElements = bin.readUshort(data, offset);
      offset += 2;
      obj.maxComponentDepth = bin.readUshort(data, offset);
      offset += 2;
    }
    return obj;
  };
  Typr.name = {};
  Typr.name.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = {};
    bin.readUshort(data, offset);
    offset += 2;
    var count = bin.readUshort(data, offset);
    offset += 2;
    bin.readUshort(data, offset);
    offset += 2;
    var names = [
      "copyright",
      "fontFamily",
      "fontSubfamily",
      "ID",
      "fullName",
      "version",
      "postScriptName",
      "trademark",
      "manufacturer",
      "designer",
      "description",
      "urlVendor",
      "urlDesigner",
      "licence",
      "licenceURL",
      "---",
      "typoFamilyName",
      "typoSubfamilyName",
      "compatibleFull",
      "sampleText",
      "postScriptCID",
      "wwsFamilyName",
      "wwsSubfamilyName",
      "lightPalette",
      "darkPalette"
    ];
    var offset0 = offset;
    for (var i = 0; i < count; i++) {
      var platformID = bin.readUshort(data, offset);
      offset += 2;
      var encodingID = bin.readUshort(data, offset);
      offset += 2;
      var languageID = bin.readUshort(data, offset);
      offset += 2;
      var nameID = bin.readUshort(data, offset);
      offset += 2;
      var slen = bin.readUshort(data, offset);
      offset += 2;
      var noffset = bin.readUshort(data, offset);
      offset += 2;
      var cname = names[nameID];
      var soff = offset0 + count * 12 + noffset;
      var str;
      if (platformID == 0)
        str = bin.readUnicode(data, soff, slen / 2);
      else if (platformID == 3 && encodingID == 0)
        str = bin.readUnicode(data, soff, slen / 2);
      else if (encodingID == 0)
        str = bin.readASCII(data, soff, slen);
      else if (encodingID == 1)
        str = bin.readUnicode(data, soff, slen / 2);
      else if (encodingID == 3)
        str = bin.readUnicode(data, soff, slen / 2);
      else if (platformID == 1) {
        str = bin.readASCII(data, soff, slen);
        console.warn("reading unknown MAC encoding " + encodingID + " as ASCII");
      } else
        throw "unknown encoding " + encodingID + ", platformID: " + platformID;
      var tid = "p" + platformID + "," + languageID.toString(16);
      if (obj[tid] == null)
        obj[tid] = {};
      obj[tid][cname !== void 0 ? cname : nameID] = str;
      obj[tid]._lang = languageID;
    }
    for (var p in obj)
      if (obj[p].postScriptName != null && obj[p]._lang == 1033)
        return obj[p];
    for (var p in obj)
      if (obj[p].postScriptName != null && obj[p]._lang == 0)
        return obj[p];
    for (var p in obj)
      if (obj[p].postScriptName != null && obj[p]._lang == 3084)
        return obj[p];
    for (var p in obj)
      if (obj[p].postScriptName != null)
        return obj[p];
    var tname;
    for (var p in obj) {
      tname = p;
      break;
    }
    console.warn("returning name table with languageID " + obj[tname]._lang);
    return obj[tname];
  };
  Typr["OS/2"] = {};
  Typr["OS/2"].parse = function(data, offset, length) {
    var bin = Typr._bin;
    var ver = bin.readUshort(data, offset);
    offset += 2;
    var obj = {};
    if (ver == 0)
      Typr["OS/2"].version0(data, offset, obj);
    else if (ver == 1)
      Typr["OS/2"].version1(data, offset, obj);
    else if (ver == 2 || ver == 3 || ver == 4)
      Typr["OS/2"].version2(data, offset, obj);
    else if (ver == 5)
      Typr["OS/2"].version5(data, offset, obj);
    else
      throw "unknown OS/2 table version: " + ver;
    return obj;
  };
  Typr["OS/2"].version0 = function(data, offset, obj) {
    var bin = Typr._bin;
    obj.xAvgCharWidth = bin.readShort(data, offset);
    offset += 2;
    obj.usWeightClass = bin.readUshort(data, offset);
    offset += 2;
    obj.usWidthClass = bin.readUshort(data, offset);
    offset += 2;
    obj.fsType = bin.readUshort(data, offset);
    offset += 2;
    obj.ySubscriptXSize = bin.readShort(data, offset);
    offset += 2;
    obj.ySubscriptYSize = bin.readShort(data, offset);
    offset += 2;
    obj.ySubscriptXOffset = bin.readShort(data, offset);
    offset += 2;
    obj.ySubscriptYOffset = bin.readShort(data, offset);
    offset += 2;
    obj.ySuperscriptXSize = bin.readShort(data, offset);
    offset += 2;
    obj.ySuperscriptYSize = bin.readShort(data, offset);
    offset += 2;
    obj.ySuperscriptXOffset = bin.readShort(data, offset);
    offset += 2;
    obj.ySuperscriptYOffset = bin.readShort(data, offset);
    offset += 2;
    obj.yStrikeoutSize = bin.readShort(data, offset);
    offset += 2;
    obj.yStrikeoutPosition = bin.readShort(data, offset);
    offset += 2;
    obj.sFamilyClass = bin.readShort(data, offset);
    offset += 2;
    obj.panose = bin.readBytes(data, offset, 10);
    offset += 10;
    obj.ulUnicodeRange1 = bin.readUint(data, offset);
    offset += 4;
    obj.ulUnicodeRange2 = bin.readUint(data, offset);
    offset += 4;
    obj.ulUnicodeRange3 = bin.readUint(data, offset);
    offset += 4;
    obj.ulUnicodeRange4 = bin.readUint(data, offset);
    offset += 4;
    obj.achVendID = [bin.readInt8(data, offset), bin.readInt8(data, offset + 1), bin.readInt8(data, offset + 2), bin.readInt8(data, offset + 3)];
    offset += 4;
    obj.fsSelection = bin.readUshort(data, offset);
    offset += 2;
    obj.usFirstCharIndex = bin.readUshort(data, offset);
    offset += 2;
    obj.usLastCharIndex = bin.readUshort(data, offset);
    offset += 2;
    obj.sTypoAscender = bin.readShort(data, offset);
    offset += 2;
    obj.sTypoDescender = bin.readShort(data, offset);
    offset += 2;
    obj.sTypoLineGap = bin.readShort(data, offset);
    offset += 2;
    obj.usWinAscent = bin.readUshort(data, offset);
    offset += 2;
    obj.usWinDescent = bin.readUshort(data, offset);
    offset += 2;
    return offset;
  };
  Typr["OS/2"].version1 = function(data, offset, obj) {
    var bin = Typr._bin;
    offset = Typr["OS/2"].version0(data, offset, obj);
    obj.ulCodePageRange1 = bin.readUint(data, offset);
    offset += 4;
    obj.ulCodePageRange2 = bin.readUint(data, offset);
    offset += 4;
    return offset;
  };
  Typr["OS/2"].version2 = function(data, offset, obj) {
    var bin = Typr._bin;
    offset = Typr["OS/2"].version1(data, offset, obj);
    obj.sxHeight = bin.readShort(data, offset);
    offset += 2;
    obj.sCapHeight = bin.readShort(data, offset);
    offset += 2;
    obj.usDefault = bin.readUshort(data, offset);
    offset += 2;
    obj.usBreak = bin.readUshort(data, offset);
    offset += 2;
    obj.usMaxContext = bin.readUshort(data, offset);
    offset += 2;
    return offset;
  };
  Typr["OS/2"].version5 = function(data, offset, obj) {
    var bin = Typr._bin;
    offset = Typr["OS/2"].version2(data, offset, obj);
    obj.usLowerOpticalPointSize = bin.readUshort(data, offset);
    offset += 2;
    obj.usUpperOpticalPointSize = bin.readUshort(data, offset);
    offset += 2;
    return offset;
  };
  Typr.post = {};
  Typr.post.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = {};
    obj.version = bin.readFixed(data, offset);
    offset += 4;
    obj.italicAngle = bin.readFixed(data, offset);
    offset += 4;
    obj.underlinePosition = bin.readShort(data, offset);
    offset += 2;
    obj.underlineThickness = bin.readShort(data, offset);
    offset += 2;
    return obj;
  };
  Typr.SVG = {};
  Typr.SVG.parse = function(data, offset, length) {
    var bin = Typr._bin;
    var obj = { entries: [] };
    var offset0 = offset;
    bin.readUshort(data, offset);
    offset += 2;
    var svgDocIndexOffset = bin.readUint(data, offset);
    offset += 4;
    bin.readUint(data, offset);
    offset += 4;
    offset = svgDocIndexOffset + offset0;
    var numEntries = bin.readUshort(data, offset);
    offset += 2;
    for (var i = 0; i < numEntries; i++) {
      var startGlyphID = bin.readUshort(data, offset);
      offset += 2;
      var endGlyphID = bin.readUshort(data, offset);
      offset += 2;
      var svgDocOffset = bin.readUint(data, offset);
      offset += 4;
      var svgDocLength = bin.readUint(data, offset);
      offset += 4;
      var sbuf = new Uint8Array(data.buffer, offset0 + svgDocOffset + svgDocIndexOffset, svgDocLength);
      var svg = bin.readUTF8(sbuf, 0, sbuf.length);
      for (var f = startGlyphID; f <= endGlyphID; f++) {
        obj.entries[f] = svg;
      }
    }
    return obj;
  };
  Typr.SVG.toPath = function(str) {
    var pth = { cmds: [], crds: [] };
    if (str == null)
      return pth;
    var prsr = new DOMParser();
    var doc = prsr["parseFromString"](str, "image/svg+xml");
    var svg = doc.firstChild;
    while (svg.tagName != "svg")
      svg = svg.nextSibling;
    var vb = svg.getAttribute("viewBox");
    if (vb)
      vb = vb.trim().split(" ").map(parseFloat);
    else
      vb = [0, 0, 1e3, 1e3];
    Typr.SVG._toPath(svg.children, pth);
    for (var i = 0; i < pth.crds.length; i += 2) {
      var x = pth.crds[i], y = pth.crds[i + 1];
      x -= vb[0];
      y -= vb[1];
      y = -y;
      pth.crds[i] = x;
      pth.crds[i + 1] = y;
    }
    return pth;
  };
  Typr.SVG._toPath = function(nds, pth, fill) {
    for (var ni = 0; ni < nds.length; ni++) {
      var nd = nds[ni], tn = nd.tagName;
      var cfl = nd.getAttribute("fill");
      if (cfl == null)
        cfl = fill;
      if (tn == "g")
        Typr.SVG._toPath(nd.children, pth, cfl);
      else if (tn == "path") {
        pth.cmds.push(cfl ? cfl : "#000000");
        var d = nd.getAttribute("d");
        var toks = Typr.SVG._tokens(d);
        Typr.SVG._toksToPath(toks, pth);
        pth.cmds.push("X");
      } else if (tn == "defs")
        ;
      else
        console.warn(tn, nd);
    }
  };
  Typr.SVG._tokens = function(d) {
    var ts = [], off = 0, rn = false, cn = "";
    while (off < d.length) {
      var cc = d.charCodeAt(off), ch = d.charAt(off);
      off++;
      var isNum = 48 <= cc && cc <= 57 || ch == "." || ch == "-";
      if (rn) {
        if (ch == "-") {
          ts.push(parseFloat(cn));
          cn = ch;
        } else if (isNum)
          cn += ch;
        else {
          ts.push(parseFloat(cn));
          if (ch != "," && ch != " ")
            ts.push(ch);
          rn = false;
        }
      } else {
        if (isNum) {
          cn = ch;
          rn = true;
        } else if (ch != "," && ch != " ")
          ts.push(ch);
      }
    }
    if (rn)
      ts.push(parseFloat(cn));
    return ts;
  };
  Typr.SVG._toksToPath = function(ts, pth) {
    var i = 0, x = 0, y = 0, ox = 0, oy = 0;
    var pc = { "M": 2, "L": 2, "H": 1, "V": 1, "S": 4, "C": 6 };
    var cmds = pth.cmds, crds = pth.crds;
    while (i < ts.length) {
      var cmd = ts[i];
      i++;
      if (cmd == "z") {
        cmds.push("Z");
        x = ox;
        y = oy;
      } else {
        var cmu = cmd.toUpperCase();
        var ps = pc[cmu], reps = Typr.SVG._reps(ts, i, ps);
        for (var j = 0; j < reps; j++) {
          var xi = 0, yi = 0;
          if (cmd != cmu) {
            xi = x;
            yi = y;
          }
          if (cmu == "M") {
            x = xi + ts[i++];
            y = yi + ts[i++];
            cmds.push("M");
            crds.push(x, y);
            ox = x;
            oy = y;
          } else if (cmu == "L") {
            x = xi + ts[i++];
            y = yi + ts[i++];
            cmds.push("L");
            crds.push(x, y);
          } else if (cmu == "H") {
            x = xi + ts[i++];
            cmds.push("L");
            crds.push(x, y);
          } else if (cmu == "V") {
            y = yi + ts[i++];
            cmds.push("L");
            crds.push(x, y);
          } else if (cmu == "C") {
            var x1 = xi + ts[i++], y1 = yi + ts[i++], x2 = xi + ts[i++], y2 = yi + ts[i++], x3 = xi + ts[i++], y3 = yi + ts[i++];
            cmds.push("C");
            crds.push(x1, y1, x2, y2, x3, y3);
            x = x3;
            y = y3;
          } else if (cmu == "S") {
            var co = Math.max(crds.length - 4, 0);
            var x1 = x + x - crds[co], y1 = y + y - crds[co + 1];
            var x2 = xi + ts[i++], y2 = yi + ts[i++], x3 = xi + ts[i++], y3 = yi + ts[i++];
            cmds.push("C");
            crds.push(x1, y1, x2, y2, x3, y3);
            x = x3;
            y = y3;
          } else
            console.warn("Unknown SVG command " + cmd);
        }
      }
    }
  };
  Typr.SVG._reps = function(ts, off, ps) {
    var i = off;
    while (i < ts.length) {
      if (typeof ts[i] == "string")
        break;
      i += ps;
    }
    return (i - off) / ps;
  };
  if (Typr == null)
    Typr = {};
  if (Typr.U == null)
    Typr.U = {};
  Typr.U.codeToGlyph = function(font, code) {
    var cmap = font.cmap;
    for (var _i = 0, _a = [cmap.p0e4, cmap.p3e1, cmap.p3e10, cmap.p0e3, cmap.p1e0]; _i < _a.length; _i++) {
      var tind = _a[_i];
      if (tind == null)
        continue;
      var tab = cmap.tables[tind];
      if (tab.format == 0) {
        if (code >= tab.map.length)
          continue;
        return tab.map[code];
      } else if (tab.format == 4) {
        var sind = -1;
        for (var i = 0; i < tab.endCount.length; i++) {
          if (code <= tab.endCount[i]) {
            sind = i;
            break;
          }
        }
        if (sind == -1)
          continue;
        if (tab.startCount[sind] > code)
          continue;
        var gli = 0;
        if (tab.idRangeOffset[sind] != 0) {
          gli = tab.glyphIdArray[code - tab.startCount[sind] + (tab.idRangeOffset[sind] >> 1) - (tab.idRangeOffset.length - sind)];
        } else {
          gli = code + tab.idDelta[sind];
        }
        return gli & 65535;
      } else if (tab.format == 12) {
        if (code > tab.groups[tab.groups.length - 1][1])
          continue;
        for (var i = 0; i < tab.groups.length; i++) {
          var grp = tab.groups[i];
          if (grp[0] <= code && code <= grp[1])
            return grp[2] + (code - grp[0]);
        }
        continue;
      } else {
        throw "unknown cmap table format " + tab.format;
      }
    }
    return 0;
  };
  Typr.U.glyphToPath = function(font, gid) {
    var path = { cmds: [], crds: [] };
    if (font.SVG && font.SVG.entries[gid]) {
      var p = font.SVG.entries[gid];
      if (p == null)
        return path;
      if (typeof p == "string") {
        p = Typr.SVG.toPath(p);
        font.SVG.entries[gid] = p;
      }
      return p;
    } else if (font.CFF) {
      var state = { x: 0, y: 0, stack: [], nStems: 0, haveWidth: false, width: font.CFF.Private ? font.CFF.Private.defaultWidthX : 0, open: false };
      var cff = font.CFF, pdct = font.CFF.Private;
      if (cff.ROS) {
        var gi = 0;
        while (cff.FDSelect[gi + 2] <= gid)
          gi += 2;
        pdct = cff.FDArray[cff.FDSelect[gi + 1]].Private;
      }
      Typr.U._drawCFF(font.CFF.CharStrings[gid], state, cff, pdct, path);
    } else if (font.glyf) {
      Typr.U._drawGlyf(gid, font, path);
    }
    return path;
  };
  Typr.U._drawGlyf = function(gid, font, path) {
    var gl = font.glyf[gid];
    if (gl == null)
      gl = font.glyf[gid] = Typr.glyf._parseGlyf(font, gid);
    if (gl != null) {
      if (gl.noc > -1) {
        Typr.U._simpleGlyph(gl, path);
      } else {
        Typr.U._compoGlyph(gl, font, path);
      }
    }
  };
  Typr.U._simpleGlyph = function(gl, p) {
    for (var c = 0; c < gl.noc; c++) {
      var i0 = c == 0 ? 0 : gl.endPts[c - 1] + 1;
      var il = gl.endPts[c];
      for (var i = i0; i <= il; i++) {
        var pr = i == i0 ? il : i - 1;
        var nx = i == il ? i0 : i + 1;
        var onCurve = gl.flags[i] & 1;
        var prOnCurve = gl.flags[pr] & 1;
        var nxOnCurve = gl.flags[nx] & 1;
        var x = gl.xs[i], y = gl.ys[i];
        if (i == i0) {
          if (onCurve) {
            if (prOnCurve) {
              Typr.U.P.moveTo(p, gl.xs[pr], gl.ys[pr]);
            } else {
              Typr.U.P.moveTo(p, x, y);
              continue;
            }
          } else {
            if (prOnCurve) {
              Typr.U.P.moveTo(p, gl.xs[pr], gl.ys[pr]);
            } else {
              Typr.U.P.moveTo(p, (gl.xs[pr] + x) / 2, (gl.ys[pr] + y) / 2);
            }
          }
        }
        if (onCurve) {
          if (prOnCurve)
            Typr.U.P.lineTo(p, x, y);
        } else {
          if (nxOnCurve) {
            Typr.U.P.qcurveTo(p, x, y, gl.xs[nx], gl.ys[nx]);
          } else {
            Typr.U.P.qcurveTo(p, x, y, (x + gl.xs[nx]) / 2, (y + gl.ys[nx]) / 2);
          }
        }
      }
      Typr.U.P.closePath(p);
    }
  };
  Typr.U._compoGlyph = function(gl, font, p) {
    for (var j = 0; j < gl.parts.length; j++) {
      var path = { cmds: [], crds: [] };
      var prt = gl.parts[j];
      Typr.U._drawGlyf(prt.glyphIndex, font, path);
      var m = prt.m;
      for (var i = 0; i < path.crds.length; i += 2) {
        var x = path.crds[i], y = path.crds[i + 1];
        p.crds.push(x * m.a + y * m.b + m.tx);
        p.crds.push(x * m.c + y * m.d + m.ty);
      }
      for (var i = 0; i < path.cmds.length; i++) {
        p.cmds.push(path.cmds[i]);
      }
    }
  };
  Typr.U._getGlyphClass = function(g, cd) {
    var intr = Typr._lctf.getInterval(cd, g);
    return intr == -1 ? 0 : cd[intr + 2];
  };
  Typr.U.getPairAdjustment = function(font, g1, g2) {
    var hasGPOSkern = false;
    if (font.GPOS) {
      var gpos = font["GPOS"];
      var llist = gpos.lookupList, flist = gpos.featureList;
      var tused = [];
      for (var i = 0; i < flist.length; i++) {
        var fl = flist[i];
        if (fl.tag != "kern")
          continue;
        hasGPOSkern = true;
        for (var ti = 0; ti < fl.tab.length; ti++) {
          if (tused[fl.tab[ti]])
            continue;
          tused[fl.tab[ti]] = true;
          var tab = llist[fl.tab[ti]];
          for (var j = 0; j < tab.tabs.length; j++) {
            if (tab.tabs[j] == null)
              continue;
            var ltab = tab.tabs[j], ind;
            if (ltab.coverage) {
              ind = Typr._lctf.coverageIndex(ltab.coverage, g1);
              if (ind == -1)
                continue;
            }
            if (tab.ltype == 1)
              ;
            else if (tab.ltype == 2) {
              var adj = null;
              if (ltab.fmt == 1) {
                var right = ltab.pairsets[ind];
                for (var i = 0; i < right.length; i++) {
                  if (right[i].gid2 == g2)
                    adj = right[i];
                }
              } else if (ltab.fmt == 2) {
                var c1 = Typr.U._getGlyphClass(g1, ltab.classDef1);
                var c2 = Typr.U._getGlyphClass(g2, ltab.classDef2);
                adj = ltab.matrix[c1][c2];
              }
              if (adj) {
                var offset = 0;
                if (adj.val1 && adj.val1[2])
                  offset += adj.val1[2];
                if (adj.val2 && adj.val2[0])
                  offset += adj.val2[0];
                return offset;
              }
            }
          }
        }
      }
    }
    if (font.kern && !hasGPOSkern) {
      var ind1 = font.kern.glyph1.indexOf(g1);
      if (ind1 != -1) {
        var ind2 = font.kern.rval[ind1].glyph2.indexOf(g2);
        if (ind2 != -1)
          return font.kern.rval[ind1].vals[ind2];
      }
    }
    return 0;
  };
  Typr.U.stringToGlyphs = function(font, str) {
    var gls = [];
    for (var i = 0; i < str.length; i++) {
      var cc = str.codePointAt(i);
      if (cc > 65535)
        i++;
      gls.push(Typr.U.codeToGlyph(font, cc));
    }
    for (var i = 0; i < str.length; i++) {
      var cc = str.codePointAt(i);
      if (cc == 2367) {
        var t = gls[i - 1];
        gls[i - 1] = gls[i];
        gls[i] = t;
      }
      if (cc > 65535)
        i++;
    }
    var gsub = font["GSUB"];
    if (gsub == null)
      return gls;
    var llist = gsub.lookupList, flist = gsub.featureList;
    var cligs = [
      "rlig",
      "liga",
      "mset",
      "isol",
      "init",
      "fina",
      "medi",
      "half",
      "pres",
      "blws"
      /* Tibetan fonts like Himalaya.ttf */
    ];
    var tused = [];
    for (var fi = 0; fi < flist.length; fi++) {
      var fl = flist[fi];
      if (cligs.indexOf(fl.tag) == -1)
        continue;
      for (var ti = 0; ti < fl.tab.length; ti++) {
        if (tused[fl.tab[ti]])
          continue;
        tused[fl.tab[ti]] = true;
        var tab = llist[fl.tab[ti]];
        for (var ci = 0; ci < gls.length; ci++) {
          var feat = Typr.U._getWPfeature(str, ci);
          if ("isol,init,fina,medi".indexOf(fl.tag) != -1 && fl.tag != feat)
            continue;
          Typr.U._applySubs(gls, ci, tab, llist);
        }
      }
    }
    return gls;
  };
  Typr.U._getWPfeature = function(str, ci) {
    var wsep = '\n	" ,.:;!?()  ،';
    var R = "آأؤإاةدذرزوٱٲٳٵٶٷڈډڊڋڌڍڎڏڐڑڒړڔڕږڗژڙۀۃۄۅۆۇۈۉۊۋۍۏےۓەۮۯܐܕܖܗܘܙܞܨܪܬܯݍݙݚݛݫݬݱݳݴݸݹࡀࡆࡇࡉࡔࡧࡩࡪࢪࢫࢬࢮࢱࢲࢹૅેૉ૊૎૏ૐ૑૒૝ૡ૤૯஁ஃ஄அஉ஌எஏ஑னப஫஬";
    var L = "ꡲ્૗";
    var slft = ci == 0 || wsep.indexOf(str[ci - 1]) != -1;
    var srgt = ci == str.length - 1 || wsep.indexOf(str[ci + 1]) != -1;
    if (!slft && R.indexOf(str[ci - 1]) != -1)
      slft = true;
    if (!srgt && R.indexOf(str[ci]) != -1)
      srgt = true;
    if (!srgt && L.indexOf(str[ci + 1]) != -1)
      srgt = true;
    if (!slft && L.indexOf(str[ci]) != -1)
      slft = true;
    var feat = null;
    if (slft) {
      feat = srgt ? "isol" : "init";
    } else {
      feat = srgt ? "fina" : "medi";
    }
    return feat;
  };
  Typr.U._applySubs = function(gls, ci, tab, llist) {
    var rlim = gls.length - ci - 1;
    for (var j = 0; j < tab.tabs.length; j++) {
      if (tab.tabs[j] == null)
        continue;
      var ltab = tab.tabs[j], ind;
      if (ltab.coverage) {
        ind = Typr._lctf.coverageIndex(ltab.coverage, gls[ci]);
        if (ind == -1)
          continue;
      }
      if (tab.ltype == 1) {
        gls[ci];
        if (ltab.fmt == 1)
          gls[ci] = gls[ci] + ltab.delta;
        else
          gls[ci] = ltab.newg[ind];
      } else if (tab.ltype == 4) {
        var vals = ltab.vals[ind];
        for (var k = 0; k < vals.length; k++) {
          var lig = vals[k], rl = lig.chain.length;
          if (rl > rlim)
            continue;
          var good = true, em1 = 0;
          for (var l = 0; l < rl; l++) {
            while (gls[ci + em1 + (1 + l)] == -1)
              em1++;
            if (lig.chain[l] != gls[ci + em1 + (1 + l)])
              good = false;
          }
          if (!good)
            continue;
          gls[ci] = lig.nglyph;
          for (var l = 0; l < rl + em1; l++)
            gls[ci + l + 1] = -1;
          break;
        }
      } else if (tab.ltype == 5 && ltab.fmt == 2) {
        var cind = Typr._lctf.getInterval(ltab.cDef, gls[ci]);
        var cls = ltab.cDef[cind + 2], scs = ltab.scset[cls];
        for (var i = 0; i < scs.length; i++) {
          var sc = scs[i], inp = sc.input;
          if (inp.length > rlim)
            continue;
          var good = true;
          for (var l = 0; l < inp.length; l++) {
            var cind2 = Typr._lctf.getInterval(ltab.cDef, gls[ci + 1 + l]);
            if (cind == -1 && ltab.cDef[cind2 + 2] != inp[l]) {
              good = false;
              break;
            }
          }
          if (!good)
            continue;
          var lrs = sc.substLookupRecords;
          for (var k = 0; k < lrs.length; k += 2) {
            lrs[k];
            lrs[k + 1];
          }
        }
      } else if (tab.ltype == 6 && ltab.fmt == 3) {
        if (!Typr.U._glsCovered(gls, ltab.backCvg, ci - ltab.backCvg.length))
          continue;
        if (!Typr.U._glsCovered(gls, ltab.inptCvg, ci))
          continue;
        if (!Typr.U._glsCovered(gls, ltab.ahedCvg, ci + ltab.inptCvg.length))
          continue;
        var lr = ltab.lookupRec;
        for (var i = 0; i < lr.length; i += 2) {
          var cind = lr[i], tab2 = llist[lr[i + 1]];
          Typr.U._applySubs(gls, ci + cind, tab2, llist);
        }
      }
    }
  };
  Typr.U._glsCovered = function(gls, cvgs, ci) {
    for (var i = 0; i < cvgs.length; i++) {
      var ind = Typr._lctf.coverageIndex(cvgs[i], gls[ci + i]);
      if (ind == -1)
        return false;
    }
    return true;
  };
  Typr.U.glyphsToPath = function(font, gls, clr) {
    var tpath = { cmds: [], crds: [] };
    var x = 0;
    for (var i = 0; i < gls.length; i++) {
      var gid = gls[i];
      if (gid == -1)
        continue;
      var gid2 = i < gls.length - 1 && gls[i + 1] != -1 ? gls[i + 1] : 0;
      var path = Typr.U.glyphToPath(font, gid);
      for (var j = 0; j < path.crds.length; j += 2) {
        tpath.crds.push(path.crds[j] + x);
        tpath.crds.push(path.crds[j + 1]);
      }
      if (clr)
        tpath.cmds.push(clr);
      for (var j = 0; j < path.cmds.length; j++)
        tpath.cmds.push(path.cmds[j]);
      if (clr)
        tpath.cmds.push("X");
      x += font.hmtx.aWidth[gid];
      if (i < gls.length - 1)
        x += Typr.U.getPairAdjustment(font, gid, gid2);
    }
    return tpath;
  };
  Typr.U.pathToSVG = function(path, prec) {
    if (prec == null)
      prec = 5;
    var out = [], co = 0, lmap = { "M": 2, "L": 2, "Q": 4, "C": 6 };
    for (var i = 0; i < path.cmds.length; i++) {
      var cmd = path.cmds[i], cn = co + (lmap[cmd] ? lmap[cmd] : 0);
      out.push(cmd);
      while (co < cn) {
        var c = path.crds[co++];
        out.push(parseFloat(c.toFixed(prec)) + (co == cn ? "" : " "));
      }
    }
    return out.join("");
  };
  Typr.U.pathToContext = function(path, ctx) {
    var c = 0, crds = path.crds;
    for (var j = 0; j < path.cmds.length; j++) {
      var cmd = path.cmds[j];
      if (cmd == "M") {
        ctx.moveTo(crds[c], crds[c + 1]);
        c += 2;
      } else if (cmd == "L") {
        ctx.lineTo(crds[c], crds[c + 1]);
        c += 2;
      } else if (cmd == "C") {
        ctx.bezierCurveTo(crds[c], crds[c + 1], crds[c + 2], crds[c + 3], crds[c + 4], crds[c + 5]);
        c += 6;
      } else if (cmd == "Q") {
        ctx.quadraticCurveTo(crds[c], crds[c + 1], crds[c + 2], crds[c + 3]);
        c += 4;
      } else if (cmd.charAt(0) == "#") {
        ctx.beginPath();
        ctx.fillStyle = cmd;
      } else if (cmd == "Z") {
        ctx.closePath();
      } else if (cmd == "X") {
        ctx.fill();
      }
    }
  };
  Typr.U.P = {};
  Typr.U.P.moveTo = function(p, x, y) {
    p.cmds.push("M");
    p.crds.push(x, y);
  };
  Typr.U.P.lineTo = function(p, x, y) {
    p.cmds.push("L");
    p.crds.push(x, y);
  };
  Typr.U.P.curveTo = function(p, a, b, c, d, e, f) {
    p.cmds.push("C");
    p.crds.push(a, b, c, d, e, f);
  };
  Typr.U.P.qcurveTo = function(p, a, b, c, d) {
    p.cmds.push("Q");
    p.crds.push(a, b, c, d);
  };
  Typr.U.P.closePath = function(p) {
    p.cmds.push("Z");
  };
  Typr.U._drawCFF = function(cmds, state, font, pdct, p) {
    var stack = state.stack;
    var nStems = state.nStems, haveWidth = state.haveWidth, width = state.width, open = state.open;
    var i = 0;
    var x = state.x, y = state.y, c1x = 0, c1y = 0, c2x = 0, c2y = 0, c3x = 0, c3y = 0, c4x = 0, c4y = 0, jpx = 0, jpy = 0;
    var o = { val: 0, size: 0 };
    while (i < cmds.length) {
      Typr.CFF.getCharString(cmds, i, o);
      var v = o.val;
      i += o.size;
      if (v == "o1" || v == "o18") {
        var hasWidthArg;
        hasWidthArg = stack.length % 2 !== 0;
        if (hasWidthArg && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
        }
        nStems += stack.length >> 1;
        stack.length = 0;
        haveWidth = true;
      } else if (v == "o3" || v == "o23") {
        var hasWidthArg;
        hasWidthArg = stack.length % 2 !== 0;
        if (hasWidthArg && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
        }
        nStems += stack.length >> 1;
        stack.length = 0;
        haveWidth = true;
      } else if (v == "o4") {
        if (stack.length > 1 && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
          haveWidth = true;
        }
        if (open)
          Typr.U.P.closePath(p);
        y += stack.pop();
        Typr.U.P.moveTo(p, x, y);
        open = true;
      } else if (v == "o5") {
        while (stack.length > 0) {
          x += stack.shift();
          y += stack.shift();
          Typr.U.P.lineTo(p, x, y);
        }
      } else if (v == "o6" || v == "o7") {
        var count = stack.length;
        var isX = v == "o6";
        for (var j = 0; j < count; j++) {
          var sval = stack.shift();
          if (isX) {
            x += sval;
          } else {
            y += sval;
          }
          isX = !isX;
          Typr.U.P.lineTo(p, x, y);
        }
      } else if (v == "o8" || v == "o24") {
        var count = stack.length;
        var index = 0;
        while (index + 6 <= count) {
          c1x = x + stack.shift();
          c1y = y + stack.shift();
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          x = c2x + stack.shift();
          y = c2y + stack.shift();
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, x, y);
          index += 6;
        }
        if (v == "o24") {
          x += stack.shift();
          y += stack.shift();
          Typr.U.P.lineTo(p, x, y);
        }
      } else if (v == "o11") {
        break;
      } else if (v == "o1234" || v == "o1235" || v == "o1236" || v == "o1237") {
        if (v == "o1234") {
          c1x = x + stack.shift();
          c1y = y;
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          jpx = c2x + stack.shift();
          jpy = c2y;
          c3x = jpx + stack.shift();
          c3y = c2y;
          c4x = c3x + stack.shift();
          c4y = y;
          x = c4x + stack.shift();
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, jpx, jpy);
          Typr.U.P.curveTo(p, c3x, c3y, c4x, c4y, x, y);
        }
        if (v == "o1235") {
          c1x = x + stack.shift();
          c1y = y + stack.shift();
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          jpx = c2x + stack.shift();
          jpy = c2y + stack.shift();
          c3x = jpx + stack.shift();
          c3y = jpy + stack.shift();
          c4x = c3x + stack.shift();
          c4y = c3y + stack.shift();
          x = c4x + stack.shift();
          y = c4y + stack.shift();
          stack.shift();
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, jpx, jpy);
          Typr.U.P.curveTo(p, c3x, c3y, c4x, c4y, x, y);
        }
        if (v == "o1236") {
          c1x = x + stack.shift();
          c1y = y + stack.shift();
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          jpx = c2x + stack.shift();
          jpy = c2y;
          c3x = jpx + stack.shift();
          c3y = c2y;
          c4x = c3x + stack.shift();
          c4y = c3y + stack.shift();
          x = c4x + stack.shift();
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, jpx, jpy);
          Typr.U.P.curveTo(p, c3x, c3y, c4x, c4y, x, y);
        }
        if (v == "o1237") {
          c1x = x + stack.shift();
          c1y = y + stack.shift();
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          jpx = c2x + stack.shift();
          jpy = c2y + stack.shift();
          c3x = jpx + stack.shift();
          c3y = jpy + stack.shift();
          c4x = c3x + stack.shift();
          c4y = c3y + stack.shift();
          if (Math.abs(c4x - x) > Math.abs(c4y - y)) {
            x = c4x + stack.shift();
          } else {
            y = c4y + stack.shift();
          }
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, jpx, jpy);
          Typr.U.P.curveTo(p, c3x, c3y, c4x, c4y, x, y);
        }
      } else if (v == "o14") {
        if (stack.length > 0 && !haveWidth) {
          width = stack.shift() + font.nominalWidthX;
          haveWidth = true;
        }
        if (stack.length == 4) {
          var adx = stack.shift();
          var ady = stack.shift();
          var bchar = stack.shift();
          var achar = stack.shift();
          var bind2 = Typr.CFF.glyphBySE(font, bchar);
          var aind = Typr.CFF.glyphBySE(font, achar);
          Typr.U._drawCFF(font.CharStrings[bind2], state, font, pdct, p);
          state.x = adx;
          state.y = ady;
          Typr.U._drawCFF(font.CharStrings[aind], state, font, pdct, p);
        }
        if (open) {
          Typr.U.P.closePath(p);
          open = false;
        }
      } else if (v == "o19" || v == "o20") {
        var hasWidthArg;
        hasWidthArg = stack.length % 2 !== 0;
        if (hasWidthArg && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
        }
        nStems += stack.length >> 1;
        stack.length = 0;
        haveWidth = true;
        i += nStems + 7 >> 3;
      } else if (v == "o21") {
        if (stack.length > 2 && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
          haveWidth = true;
        }
        y += stack.pop();
        x += stack.pop();
        if (open)
          Typr.U.P.closePath(p);
        Typr.U.P.moveTo(p, x, y);
        open = true;
      } else if (v == "o22") {
        if (stack.length > 1 && !haveWidth) {
          width = stack.shift() + pdct.nominalWidthX;
          haveWidth = true;
        }
        x += stack.pop();
        if (open)
          Typr.U.P.closePath(p);
        Typr.U.P.moveTo(p, x, y);
        open = true;
      } else if (v == "o25") {
        while (stack.length > 6) {
          x += stack.shift();
          y += stack.shift();
          Typr.U.P.lineTo(p, x, y);
        }
        c1x = x + stack.shift();
        c1y = y + stack.shift();
        c2x = c1x + stack.shift();
        c2y = c1y + stack.shift();
        x = c2x + stack.shift();
        y = c2y + stack.shift();
        Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, x, y);
      } else if (v == "o26") {
        if (stack.length % 2) {
          x += stack.shift();
        }
        while (stack.length > 0) {
          c1x = x;
          c1y = y + stack.shift();
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          x = c2x;
          y = c2y + stack.shift();
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, x, y);
        }
      } else if (v == "o27") {
        if (stack.length % 2) {
          y += stack.shift();
        }
        while (stack.length > 0) {
          c1x = x + stack.shift();
          c1y = y;
          c2x = c1x + stack.shift();
          c2y = c1y + stack.shift();
          x = c2x + stack.shift();
          y = c2y;
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, x, y);
        }
      } else if (v == "o10" || v == "o29") {
        var obj = v == "o10" ? pdct : font;
        if (stack.length == 0) {
          console.warn("error: empty stack");
        } else {
          var ind = stack.pop();
          var subr = obj.Subrs[ind + obj.Bias];
          state.x = x;
          state.y = y;
          state.nStems = nStems;
          state.haveWidth = haveWidth;
          state.width = width;
          state.open = open;
          Typr.U._drawCFF(subr, state, font, pdct, p);
          x = state.x;
          y = state.y;
          nStems = state.nStems;
          haveWidth = state.haveWidth;
          width = state.width;
          open = state.open;
        }
      } else if (v == "o30" || v == "o31") {
        var count, count1 = stack.length;
        var index = 0;
        var alternate = v == "o31";
        count = count1 & ~2;
        index += count1 - count;
        while (index < count) {
          if (alternate) {
            c1x = x + stack.shift();
            c1y = y;
            c2x = c1x + stack.shift();
            c2y = c1y + stack.shift();
            y = c2y + stack.shift();
            if (count - index == 5) {
              x = c2x + stack.shift();
              index++;
            } else {
              x = c2x;
            }
            alternate = false;
          } else {
            c1x = x;
            c1y = y + stack.shift();
            c2x = c1x + stack.shift();
            c2y = c1y + stack.shift();
            x = c2x + stack.shift();
            if (count - index == 5) {
              y = c2y + stack.shift();
              index++;
            } else {
              y = c2y;
            }
            alternate = true;
          }
          Typr.U.P.curveTo(p, c1x, c1y, c2x, c2y, x, y);
          index += 4;
        }
      } else if ((v + "").charAt(0) == "o") {
        console.warn("Unknown operation: " + v, cmds);
        throw v;
      } else
        stack.push(v);
    }
    state.x = x;
    state.y = y;
    state.nStems = nStems;
    state.haveWidth = haveWidth;
    state.width = width;
    state.open = open;
  };
  Typr$1.Typr = Typr;
  var Typr_js_1 = Typr$1;
  var friendlyTags = { "aalt": "Access All Alternates", "abvf": "Above-base Forms", "abvm": "Above - base Mark Positioning", "abvs": "Above - base Substitutions", "afrc": "Alternative Fractions", "akhn": "Akhands", "blwf": "Below - base Forms", "blwm": "Below - base Mark Positioning", "blws": "Below - base Substitutions", "calt": "Contextual Alternates", "case": "Case - Sensitive Forms", "ccmp": "Glyph Composition / Decomposition", "cfar": "Conjunct Form After Ro", "cjct": "Conjunct Forms", "clig": "Contextual Ligatures", "cpct": "Centered CJK Punctuation", "cpsp": "Capital Spacing", "cswh": "Contextual Swash", "curs": "Cursive Positioning", "c2pc": "Petite Capitals From Capitals", "c2sc": "Small Capitals From Capitals", "dist": "Distances", "dlig": "Discretionary Ligatures", "dnom": "Denominators", "dtls": "Dotless Forms", "expt": "Expert Forms", "falt": "Final Glyph on Line Alternates", "fin2": "Terminal Forms #2", "fin3": "Terminal Forms #3", "fina": "Terminal Forms", "flac": "Flattened accent forms", "frac": "Fractions", "fwid": "Full Widths", "half": "Half Forms", "haln": "Halant Forms", "halt": "Alternate Half Widths", "hist": "Historical Forms", "hkna": "Horizontal Kana Alternates", "hlig": "Historical Ligatures", "hngl": "Hangul", "hojo": "Hojo Kanji Forms(JIS X 0212 - 1990 Kanji Forms)", "hwid": "Half Widths", "init": "Initial Forms", "isol": "Isolated Forms", "ital": "Italics", "jalt": "Justification Alternates", "jp78": "JIS78 Forms", "jp83": "JIS83 Forms", "jp90": "JIS90 Forms", "jp04": "JIS2004 Forms", "kern": "Kerning", "lfbd": "Left Bounds", "liga": "Standard Ligatures", "ljmo": "Leading Jamo Forms", "lnum": "Lining Figures", "locl": "Localized Forms", "ltra": "Left - to - right alternates", "ltrm": "Left - to - right mirrored forms", "mark": "Mark Positioning", "med2": "Medial Forms #2", "medi": "Medial Forms", "mgrk": "Mathematical Greek", "mkmk": "Mark to Mark Positioning", "mset": "Mark Positioning via Substitution", "nalt": "Alternate Annotation Forms", "nlck": "NLC Kanji Forms", "nukt": "Nukta Forms", "numr": "Numerators", "onum": "Oldstyle Figures", "opbd": "Optical Bounds", "ordn": "Ordinals", "ornm": "Ornaments", "palt": "Proportional Alternate Widths", "pcap": "Petite Capitals", "pkna": "Proportional Kana", "pnum": "Proportional Figures", "pref": "Pre - Base Forms", "pres": "Pre - base Substitutions", "pstf": "Post - base Forms", "psts": "Post - base Substitutions", "pwid": "Proportional Widths", "qwid": "Quarter Widths", "rand": "Randomize", "rclt": "Required Contextual Alternates", "rkrf": "Rakar Forms", "rlig": "Required Ligatures", "rphf": "Reph Forms", "rtbd": "Right Bounds", "rtla": "Right - to - left alternates", "rtlm": "Right - to - left mirrored forms", "ruby": "Ruby Notation Forms", "rvrn": "Required Variation Alternates", "salt": "Stylistic Alternates", "sinf": "Scientific Inferiors", "size": "Optical size", "smcp": "Small Capitals", "smpl": "Simplified Forms", "ssty": "Math script style alternates", "stch": "Stretching Glyph Decomposition", "subs": "Subscript", "sups": "Superscript", "swsh": "Swash", "titl": "Titling", "tjmo": "Trailing Jamo Forms", "tnam": "Traditional Name Forms", "tnum": "Tabular Figures", "trad": "Traditional Forms", "twid": "Third Widths", "unic": "Unicase", "valt": "Alternate Vertical Metrics", "vatu": "Vattu Variants", "vert": "Vertical Writing", "vhal": "Alternate Vertical Half Metrics", "vjmo": "Vowel Jamo Forms", "vkna": "Vertical Kana Alternates", "vkrn": "Vertical Kerning", "vpal": "Proportional Alternate Vertical Metrics", "vrt2": "Vertical Alternates and Rotation", "vrtr": "Vertical Alternates for Rotation", "zero": "Slashed Zero" };
  var Font = (
    /** @class */
    (function() {
      function Font2(data) {
        var obj = Typr_js_1.Typr.parse(data);
        if (!obj.length || typeof obj[0] !== "object" || typeof obj[0].hasOwnProperty !== "function") {
          throw "unable to parse font";
        }
        for (var n in obj[0]) {
          this[n] = obj[0][n];
        }
        this.enabledGSUB = {};
      }
      Font2.prototype.getFamilyName = function() {
        return this.name && (this.name.typoFamilyName || this.name.fontFamily) || "";
      };
      Font2.prototype.getSubFamilyName = function() {
        return this.name && (this.name.typoSubfamilyName || this.name.fontSubfamily) || "";
      };
      Font2.prototype.glyphToPath = function(gid) {
        return Typr_js_1.Typr.U.glyphToPath(this, gid);
      };
      Font2.prototype.getPairAdjustment = function(gid1, gid2) {
        return Typr_js_1.Typr.U.getPairAdjustment(this, gid1, gid2);
      };
      Font2.prototype.stringToGlyphs = function(str) {
        return Typr_js_1.Typr.U.stringToGlyphs(this, str);
      };
      Font2.prototype.glyphsToPath = function(gls) {
        return Typr_js_1.Typr.U.glyphsToPath(this, gls);
      };
      Font2.prototype.pathToSVG = function(path, prec) {
        return Typr_js_1.Typr.U.pathToSVG(path, prec);
      };
      Font2.prototype.pathToContext = function(path, ctx) {
        return Typr_js_1.Typr.U.pathToContext(path, ctx);
      };
      Font2.prototype.lookupFriendlyName = function(table, feature) {
        if (this[table] !== void 0) {
          var tbl = this[table];
          var feat = tbl.featureList[feature];
          return this.featureFriendlyName(feat);
        }
        return "";
      };
      Font2.prototype.featureFriendlyName = function(feature) {
        if (friendlyTags[feature.tag]) {
          return friendlyTags[feature.tag];
        }
        if (feature.tag.match(/ss[0-2][0-9]/)) {
          var name_1 = "Stylistic Set " + Number(feature.tag.substr(2, 2)).toString();
          if (feature.featureParams) {
            var version = Typr_js_1.Typr._bin.readUshort(this._data, feature.featureParams);
            if (version === 0) {
              var nameID = Typr_js_1.Typr._bin.readUshort(this._data, feature.featureParams + 2);
              if (this.name && this.name[nameID] !== void 0) {
                return name_1 + " - " + this.name[nameID];
              }
            }
          }
          return name_1;
        }
        if (feature.tag.match(/cv[0-9][0-9]/)) {
          return "Character Variant " + Number(feature.tag.substr(2, 2)).toString();
        }
        return "";
      };
      Font2.prototype.enableGSUB = function(featureNumber) {
        if (this.GSUB) {
          var feature = this.GSUB.featureList[featureNumber];
          if (feature) {
            for (var i = 0; i < feature.tab.length; ++i) {
              this.enabledGSUB[feature.tab[i]] = (this.enabledGSUB[feature.tab[i]] || 0) + 1;
            }
          }
        }
      };
      Font2.prototype.disableGSUB = function(featureNumber) {
        if (this.GSUB) {
          var feature = this.GSUB.featureList[featureNumber];
          if (feature) {
            for (var i = 0; i < feature.tab.length; ++i) {
              if (this.enabledGSUB[feature.tab[i]] > 1) {
                --this.enabledGSUB[feature.tab[i]];
              } else {
                delete this.enabledGSUB[feature.tab[i]];
              }
            }
          }
        }
      };
      Font2.prototype.codeToGlyph = function(code) {
        var g = Typr_js_1.Typr.U.codeToGlyph(this, code);
        if (this.GSUB) {
          var gls = [g];
          for (var n in this.enabledGSUB) {
            var l = this.GSUB.lookupList[n];
            Typr_js_1.Typr.U._applySubs(gls, 0, l, this.GSUB.lookupList);
          }
          if (gls.length === 1)
            return gls[0];
        }
        return g;
      };
      return Font2;
    })()
  );
  var Font_1 = Font;
  var typr_default = Font_1;

  // src/platforms/chaoxing/decrypt.js
  function base64ToArrayBuffer(base64) {
    const data = window.atob(base64);
    const buffer = new ArrayBuffer(data.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < data.length; ++i) {
      bytes[i] = data.charCodeAt(i);
    }
    return buffer;
  }
  function decrypt(iframeDocument) {
    const elements = iframeDocument.querySelectorAll(".font-cxsecret");
    if (!elements.length)
      return;
    const styles = iframeDocument.querySelectorAll("style");
    let tip;
    for (let i = 0; i < styles.length; i++) {
      if (styles[i].textContent?.includes("font-cxsecret")) {
        tip = styles[i];
        break;
      }
    }
    if (!tip)
      return;
    const fontData = tip.textContent?.match(/base64,([\w\W]+?)'/)?.[1];
    if (!fontData)
      return;
    const usedCodes = /* @__PURE__ */ new Set();
    for (let i = 0; i < elements.length; i++) {
      const text = elements[i].textContent || "";
      for (let j = 0; j < text.length; j++) {
        const code = text.charCodeAt(j);
        if (code >= 19968 && code < 40870)
          usedCodes.add(code);
      }
    }
    if (!usedCodes.size) {
      elements.forEach((el) => el.classList.remove("font-cxsecret"));
      return;
    }
    const fontBuffer = base64ToArrayBuffer(fontData);
    const font = new typr_default(fontBuffer);
    const table = JSON.parse(_GM_getResourceText("ttf"));
    const match = {};
    usedCodes.forEach((code) => {
      const glyph = font.codeToGlyph(code);
      if (!glyph)
        return;
      const path = font.glyphToPath(glyph);
      const hash = _md5(JSON.stringify(path)).slice(24);
      if (table[hash] !== void 0)
        match[code] = table[hash];
    });
    const matchEntries = Object.entries(match).map(([key, targetCode]) => [
      new RegExp(String.fromCharCode(Number(key)), "g"),
      String.fromCharCode(targetCode)
    ]);
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      let html = el.innerHTML;
      for (const [regExp, value] of matchEntries) {
        html = html.replace(regExp, value);
      }
      el.innerHTML = html;
      el.classList.remove("font-cxsecret");
    }
  }

  // src/platforms/base-handler.js
  var BaseQuestionHandler = class {
    constructor() {
      this._document = document;
      this._window = _unsafeWindow;
      this.questions = [];
      this.correctNum = 0;
      const logStore = useLogStore();
      const questionStore = useQuestionStore();
      this.addLog = logStore.addLog;
      this.addQuestion = questionStore.addQuestion;
    }
    parseHtml() {
      throw new Error("请使用继承类的重写方法");
    }
    fillQuestion() {
      throw new Error("请使用继承类的重写方法");
    }
    removeHtml(html) {
      if (html == null)
        return "";
      return html.replace(/<((?!img|sub|sup|br)[^>]+)>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/<br\s*\/?>/g, "\n").replace(/<img.*?src="(.*?)".*?>/g, '<img src="$1"/>').trim();
    }
    clean(str) {
      return str.replace(/^【*?】\s*/, "").replace(/\s*（\d+\.\d+分）$/, "");
    }
    findMatchedOption(options, answer) {
      const normalizedAnswer = this.normalizeOptionMatchText(String(answer));
      if (!normalizedAnswer)
        return null;
      let bestElement = null;
      let bestScore = -1;
      for (const [optionText, optionElement] of Object.entries(options)) {
        const score = this.calculateTextSimilarity(
          this.normalizeOptionMatchText(optionText),
          normalizedAnswer
        );
        if (score > bestScore) {
          bestElement = optionElement;
          bestScore = score;
        }
      }
      if (!bestElement)
        return null;
      return bestScore >= this.getAnswerSimilarityThreshold() ? bestElement : null;
    }
    inferQuestionTypeByStructure(questionElement, optionElements, optionTexts) {
      if (this.hasCheckboxControl(questionElement, optionElements))
        return "1";
      if (this.isJudgementQuestion(questionElement, optionElements, optionTexts))
        return "3";
      if (this.hasRadioControl(questionElement, optionElements))
        return "0";
      if (optionElements.length > 0)
        return "0";
      if (this.hasFillBlankControl(questionElement))
        return "2";
      if (this.hasLongTextControl(questionElement))
        return "4";
      return "8";
    }
    hasFillBlankControl(questionElement) {
      const textInputs = Array.from(questionElement.querySelectorAll("input")).filter((input) => {
        const type = (input.getAttribute("type") || "text").toLowerCase();
        return ["", "text", "search", "number", "tel", "url", "email"].includes(type) && !input.disabled && !input.hidden;
      });
      const textareas = questionElement.querySelectorAll("textarea");
      const editableElements = questionElement.querySelectorAll('[contenteditable="true"]');
      const inputLikeElements = questionElement.querySelectorAll('input, textarea, [contenteditable="true"]');
      const hasBlankCue = Array.from(inputLikeElements).some((element) => {
        const attrs = [
          element.getAttribute("class") || "",
          element.getAttribute("name") || "",
          element.getAttribute("placeholder") || ""
        ].join(" ").toLowerCase();
        return attrs.includes("blank") || attrs.includes("填空");
      });
      const hasTextCue = /(?:___+|[{（\\[][^）}\\]]*[）}\\]])/.test(questionElement.textContent || "") && /填|空|blank/i.test(questionElement.textContent || "");
      return textInputs.length > 0 || editableElements.length > 0 || textareas.length > 1 || hasBlankCue || textareas.length === 1 && hasTextCue;
    }
    hasLongTextControl(questionElement) {
      return questionElement.querySelectorAll("textarea").length > 0;
    }
    hasCheckboxControl(questionElement, optionElements) {
      if (questionElement.querySelector('input[type="checkbox"]'))
        return true;
      return optionElements.some((optionElement) => this.hasControlCue(optionElement, ["checkbox", "multi", "multiple"]));
    }
    isJudgementQuestion(questionElement, optionElements, optionTexts) {
      if (optionTexts.length !== 2)
        return false;
      const judgementValues = optionTexts.map((optionText) => this.normalizeJudgementText(optionText));
      return judgementValues.includes("true") && judgementValues.includes("false") && this.hasJudgementStructureCue(questionElement, optionElements);
    }
    hasJudgementStructureCue(questionElement, optionElements) {
      const cueText = [
        this.collectElementCueText(questionElement),
        ...optionElements.map((optionElement) => this.collectElementCueText(optionElement))
      ].join(" ").toLowerCase();
      const judgementCues = ["judge", "judgement", "judgment", "truefalse", "true-false", "true_false", "判断", "对错"];
      if (judgementCues.some((cue) => cueText.includes(cue)))
        return true;
      const optionAriaLabels = optionElements.map((optionElement) => [
        optionElement.getAttribute("aria-label"),
        optionElement.querySelector("[aria-label]")?.getAttribute("aria-label")
      ].filter(Boolean).join(" ")).join(" ");
      return optionAriaLabels.includes("对选择") && optionAriaLabels.includes("错选择");
    }
    hasRadioControl(questionElement, optionElements) {
      if (questionElement.querySelector('input[type="radio"]'))
        return true;
      return optionElements.some((optionElement) => this.hasControlCue(optionElement, ["radio"]));
    }
    hasControlCue(optionElement, cues) {
      const cueText = this.collectElementCueText(optionElement).toLowerCase();
      return cues.some((cue) => cueText.includes(cue));
    }
    collectElementCueText(element) {
      const cueAttributes = [
        "aria-label",
        "class",
        "data",
        "data-qtype",
        "data-question-type",
        "data-type",
        "name",
        "role",
        "type",
        "value"
      ];
      const cueElements = [
        element,
        ...Array.from(element.querySelectorAll(cueAttributes.map((attribute) => `[${attribute}]`).join(",")))
      ];
      return cueElements.flatMap((cueElement) => cueAttributes.map((attribute) => cueElement.getAttribute(attribute) || "")).filter(Boolean).join(" ");
    }
    getAnswerSimilarityThreshold() {
      const configStore = useConfigStore();
      const thresholdParam = configStore.otherParams.params.find((param) => param.name.includes("相似"));
      const threshold = Number(thresholdParam?.value ?? 85);
      if (!Number.isFinite(threshold))
        return 85;
      return Math.min(100, Math.max(0, threshold));
    }
    normalizeOptionMatchText(text) {
      return this.clean(this.removeHtml(text)).replace(/<img\s+src=["']?([^"'>\s]+).*?>/gi, "$1").replace(/&[a-z]+;/gi, "").replace(/^[a-z]\s*[.．、：\]]\s*/i, "").replace(/[\s\u00a0]+/g, "").replace(/[,.，。、：；？！'""''「」【】《》（）()[\]{}【】<>]/g, "").toLowerCase();
    }
    calculateTextSimilarity(left, right) {
      if (!left || !right)
        return 0;
      if (left === right)
        return 100;
      const leftChars = Array.from(left);
      const rightChars = Array.from(right);
      const distance = this.getLevenshteinDistance(leftChars, rightChars);
      const maxLength = Math.max(leftChars.length, rightChars.length);
      return Math.round((1 - distance / maxLength) * 100);
    }
    getLevenshteinDistance(left, right) {
      const distances = Array.from({ length: left.length + 1 }, (_, index) => index);
      right.forEach((rightChar, rightIndex) => {
        let previous = distances[0];
        distances[0] = rightIndex + 1;
        left.forEach((leftChar, leftIndex) => {
          const current = distances[leftIndex + 1];
          distances[leftIndex + 1] = leftChar === rightChar ? previous : Math.min(previous, distances[leftIndex], current) + 1;
          previous = current;
        });
      });
      return distances[left.length];
    }
    normalizeJudgementText(optionText) {
      const text = this.clean(optionText).replace(/[.．、：\s]/g, "").toLowerCase();
      if (/^(a)?(正确|是|对|√|t|true|right)$/.test(text))
        return "true";
      if (/^(b)?(错误|否|错|×|x|f|false|wrong)$/.test(text))
        return "false";
      return "";
    }
  };

  // src/platforms/chaoxing/question-handler.js
  var CxQuestionHandler = class extends BaseQuestionHandler {
    constructor(type, iframe) {
      super();
      this.type = type;
      if (iframe) {
        this._document = iframe.contentDocument;
        this._window = iframe.contentWindow;
      }
    }
    async init(isCurrent = () => true) {
      if (!isCurrent())
        return 0;
      this.questions = [];
      this.correctNum = 0;
      this.parseHtml();
      if (this.questions.length) {
        this.addLog(`成功解析到${this.questions.length}个题目`, "primary");
        for (const [index, parsedQuestion] of this.questions.entries()) {
          if (!isCurrent())
            return 0;
          const question = _Vue.reactive({
            ...parsedQuestion,
            answerStatus: "searching",
            _fillFn: (q) => this.fillQuestion(q)
          });
          this.addQuestion(question);
          const answerData = await getAnswer(question);
          if (!isCurrent())
            return 0;
          const values = getAnswerValues(answerData, question);
          if (values?.length) {
            question.answer = values;
            question.answerStatus = "success";
            this.fillQuestion(question);
            this.addLog(`第${index + 1}道题作答成功`, "success");
            this.addLog(
              answerData.meta?.model ? `作答模型:${answerData.meta.model}` : `状态:${String(answerData.meta?.credit_remaining ?? "本地模型")}`,
              "primary"
            );
            this.correctNum += 1;
          } else {
            this.addLog(`第${index + 1}道题作答失败，<a class="log-action-link" href="#" data-log-action="show-answer-tab">点击查看原因</a>`, "danger");
            question.answerStatus = "error";
            question.answer = [answerData.error?.message || "未查询到答案"];
          }
        }
      } else {
        this.addLog("未解析到题目，请进入正确页面", "danger");
      }
      return this.questions.length ? this.correctNum / this.questions.length * 100 : 0;
    }
    parseHtml() {
      if (!this._document)
        return [];
      if (["zj"].includes(this.type)) {
        const questionElements = this._document.querySelectorAll(".TiMu");
        this.addQuestions(questionElements);
      } else if (["zy", "ks"].includes(this.type)) {
        const questionElements = this._document.querySelectorAll(".questionLi");
        this.addQuestions(questionElements);
      }
    }
    fillQuestion(question) {
      if (!this._window)
        return;
      if (question.type === "0" || question.type === "1") {
        question.answer.forEach((answer) => {
          const optionElement = this.findMatchedOption(question.options, String(answer));
          if (!optionElement)
            return;
          if (["zj", "zy"].includes(this.type)) {
            if (optionElement.getAttribute("aria-checked") === "true")
              return;
            optionElement.click();
          } else if (["ks"].includes(this.type)) {
            if (optionElement.querySelector(".check_answer") || optionElement.querySelector(".check_answer_dx"))
              return;
            optionElement.click();
          }
        });
      } else if (question.type === "2") {
        const textareaElements = question.element.querySelectorAll("textarea");
        if (textareaElements.length === 0)
          return;
        textareaElements.forEach((textareaElement, index) => {
          const value = String(question.answer[index] ?? "");
          try {
            const ueditor = this._window.UE.getEditor(textareaElement.name);
            ueditor.setContent(value);
          } catch {
            textareaElement.value = value;
            textareaElement.dispatchEvent(new Event("input", { bubbles: true }));
            textareaElement.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
      } else if (question.type === "3") {
        let answer = "true";
        if (String(question.answer[0]).match(/(^|,)(正确|是|对|√|T|ri|right|true)(,|$)/)) {
          answer = "true";
        } else if (String(question.answer[0]).match(/(^|,)(错误|否|错|×|F|wr|wrong|false)(,|$)/)) {
          answer = "false";
        }
        const trueOrFalse = { true: "对", false: "错" };
        for (const key in question.options) {
          if (["zj", "zy"].includes(this.type)) {
            if (question.options[key].getAttribute("aria-label")?.includes(`${trueOrFalse[answer]}选择`)) {
              if (question.options[key].getAttribute("aria-checked") === "true")
                return;
              question.options[key]?.click();
            }
          } else if (["ks"].includes(this.type)) {
            const optionElement = question.options[key].querySelector(`span[data='${answer}']`);
            if (optionElement?.querySelector(".check_answer"))
              return;
            optionElement?.click();
          }
        }
      } else if (question.type === "4" || question.type === "6") {
        const textareaElement = question.element.querySelector("textarea");
        if (!textareaElement)
          return;
        const answerText = String(question.answer[0] ?? "");
        try {
          const ueditor = this._window.UE.getEditor(textareaElement.name);
          ueditor.setContent(answerText);
        } catch {
          textareaElement.value = answerText;
          textareaElement.dispatchEvent(new Event("input", { bubbles: true }));
          textareaElement.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
    extractOptions(optionElements, optionSelector) {
      const optionsObject = {};
      const optionTexts = [];
      optionElements.forEach((optionElement) => {
        const optionTextContent = this.removeHtml(optionElement.querySelector(optionSelector)?.innerHTML || "");
        optionsObject[optionTextContent] = optionElement;
        optionTexts.push(optionTextContent);
      });
      return [optionsObject, optionTexts];
    }
    addQuestions(questionElements) {
      questionElements.forEach((questionElement) => {
        let questionTitle = "";
        let optionElements = [];
        let optionsObject = {};
        let optionTexts = [];
        let searchStem = "";
        let searchOptions = [];
        if (["zy", "ks"].includes(this.type)) {
          const titleElement = questionElement?.querySelector("h3")?.innerHTML || "";
          const colorShallowElement = questionElement.querySelector(".colorShallow")?.outerHTML || "";
          const titleSource = titleElement.split(colorShallowElement || "")[1] || "";
          questionTitle = this.removeHtml(titleSource);
          const searchTitleSource = colorShallowElement ? titleSource : titleElement;
          searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(searchTitleSource, this._document));
          const matchedOptionElements = questionElement.querySelectorAll(".answerBg");
          optionElements = Array.from(matchedOptionElements);
          [optionsObject, optionTexts] = this.extractOptions(matchedOptionElements, ".answer_p");
          searchOptions = Array.from(matchedOptionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".answer_p"))));
        } else if (["zj"].includes(this.type)) {
          const titleSource = questionElement.querySelector(".fontLabel")?.innerHTML || "";
          questionTitle = this.removeHtml(titleSource);
          searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(titleSource, this._document));
          const matchedOptionElements = questionElement.querySelectorAll('[class*="before-after"]');
          optionElements = Array.from(matchedOptionElements);
          [optionsObject, optionTexts] = this.extractOptions(matchedOptionElements, ".fl.after");
          searchOptions = Array.from(matchedOptionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".fl.after"))));
        }
        const questionKind = this.inferQuestionTypeByStructure(questionElement, optionElements, optionTexts);
        if (questionKind === "3") {
          searchOptions = optionElements.map((optionElement, index) => extractJudgementToken(optionElement, searchOptions[index] || optionTexts[index]) || searchOptions[index]);
        }
        this.questions.push({
          element: questionElement,
          type: questionKind,
          title: this.clean(questionTitle),
          optionsText: optionTexts,
          options: optionsObject,
          searchText: { stem: searchStem, options: searchOptions },
          answer: [],
          workType: this.type,
          refer: this._window.location.href
        });
      });
    }
  };

  // src/platforms/chaoxing/video-quiz.js
  var VIDEO_QUIZ_INPUTS = '.ans-videoquiz-opt input[type="radio"], .ans-videoquiz-opt input[type="checkbox"], input[name="ans-videoquiz-opt"][type="radio"], input[name="ans-videoquiz-opt"][type="checkbox"]';
  var parseVideoQuiz = (root, inputs) => {
    const titles = root.querySelectorAll(".tkItem_title, .ans-videoquiz-title");
    if (titles.length !== 1 || !inputs.length || new Set(inputs.map((input) => `${input.type}:${input.name}`)).size !== 1)
      return null;
    const stem = stripQuestionTypeLabel(extractRawTextFromElement(titles[0]));
    const rows = inputs.map((input) => input.closest("label, .ans-videoquiz-opt") || input);
    const texts = rows.map((row, index) => {
      const raw = extractRawTextFromElement(row);
      const withoutLabel = stripOptionLabel(raw);
      return raw === withoutLabel ? raw.replace(new RegExp(`^\\s*${String.fromCharCode(65 + index)}\\s+(?=\\S)`), "") : withoutLabel;
    });
    if (!stem.trim() || texts.some((text) => !text.trim()))
      return null;
    const judgements = texts.map((text) => extractJudgementToken(null, text));
    const isJudgement = inputs[0].type === "radio" && texts.length === 2 && judgements.includes("对") && judgements.includes("错");
    const type = inputs[0].type === "checkbox" ? "1" : isJudgement ? "3" : "0";
    return {
      inputs,
      texts,
      judgements,
      question: {
        element: root,
        type,
        title: stem,
        options: Object.fromEntries(texts.map((text, index) => [text, rows[index]])),
        optionsText: texts,
        searchText: { stem, options: isJudgement ? judgements : texts },
        answer: [],
        answerStatus: "searching",
        workType: "video",
        refer: root.ownerDocument.URL
      }
    };
  };
  var normalize = (text, documentRef) => stripOptionLabel(extractRawTextFromHtml(text, documentRef)).replace(/<img\s+src="([^"]*)">/g, "$1").replace(/[\s\u00a0]+/g, "").toLowerCase();
  var similarity = (left, right) => {
    if (!left || !right)
      return 0;
    if (left === right)
      return 100;
    const a = Array.from(left);
    const b = Array.from(right);
    const distances = Array.from({ length: a.length + 1 }, (_, i) => i);
    b.forEach((character, row) => {
      let diagonal = distances[0];
      distances[0] = row + 1;
      a.forEach((other, column) => {
        const above = distances[column + 1];
        distances[column + 1] = character === other ? diagonal : Math.min(diagonal, above, distances[column]) + 1;
        diagonal = above;
      });
    });
    return Math.round((1 - distances[a.length] / Math.max(a.length, b.length)) * 100);
  };
  var matchVideoQuizAnswers = (parsed, answers, threshold = 85) => {
    if (!answers.length || parsed.question.type !== "1" && answers.length !== 1)
      return null;
    const documentRef = parsed.question.element.ownerDocument;
    const texts = parsed.texts.map((text) => normalize(text, documentRef));
    const minimum = Number.isFinite(threshold) ? Math.max(0, Math.min(100, threshold)) : 85;
    const selected = /* @__PURE__ */ new Set();
    for (const answer of answers) {
      if (!["string", "number", "boolean"].includes(typeof answer))
        return null;
      const raw = String(answer).trim();
      const normalized = normalize(raw, documentRef);
      if (!normalized)
        return null;
      let matches;
      if (parsed.question.type === "3") {
        const token = extractJudgementToken(null, raw);
        matches = token ? parsed.judgements.flatMap((value, index) => value === token ? [index] : []) : [];
      } else {
        matches = texts.flatMap((text, index) => text === normalized ? [index] : []);
      }
      const letter = raw.match(/^([A-Z])[.．、:：\]\)]?$/i);
      if (letter) {
        const index = letter[1].toUpperCase().charCodeAt(0) - 65;
        if (index < parsed.inputs.length)
          matches = [.../* @__PURE__ */ new Set([...matches, index])];
      }
      if (!matches.length && !letter && parsed.question.type !== "3") {
        const scores = texts.map((text) => similarity(text, normalized));
        const best = Math.max(...scores);
        if (best >= minimum && best > 0)
          matches = scores.flatMap((score, index) => score === best ? [index] : []);
      }
      if (matches.length !== 1)
        return null;
      selected.add(parsed.inputs[matches[0]]);
    }
    return selected.size ? selected : null;
  };
  var applyVideoQuizAnswers = (parsed, selected, isCurrent) => {
    if (parsed.inputs.some((input) => input.disabled && input.checked !== selected.has(input)))
      return false;
    for (const input of parsed.inputs) {
      if (!isCurrent() || !input.isConnected)
        return false;
      const wanted = selected.has(input);
      if (input.checked === wanted)
        continue;
      if (input.type === "checkbox" || wanted)
        input.click();
    }
    return isCurrent() && parsed.inputs.every((input) => input.checked === selected.has(input));
  };
  var visible = (element) => {
    if (!element.isConnected || !element.getClientRects().length)
      return false;
    const view = element.ownerDocument.defaultView;
    for (let current = element; current; current = current.parentElement) {
      const style = view?.getComputedStyle(current);
      if (current.hidden || current.getAttribute("aria-hidden") === "true" || style?.display === "none" || style?.visibility === "hidden" || style?.visibility === "collapse") {
        return false;
      }
    }
    return true;
  };
  var usable = (element) => !!element && visible(element) && !element.matches(':disabled, [disabled], [aria-disabled="true"], .disabled');
  var findQuiz = (documentRef) => Array.from(documentRef.querySelectorAll(".ans-videoquiz")).find(visible);
  var questionKey = (root) => JSON.stringify([
    root.getAttribute("data-question-id"),
    Array.from(root.querySelectorAll(".tkItem_title, .ans-videoquiz-title, .ans-videoquiz-opt")).map((element) => [
      element.textContent,
      Array.from(element.querySelectorAll("img")).map((image) => image.getAttribute("src"))
    ]),
    Array.from(root.querySelectorAll(VIDEO_QUIZ_INPUTS)).map((input) => [input.name, input.type, input.value])
  ]);
  var watchVideoQuiz = (options) => {
    const { document: documentRef, signal } = options;
    let state;
    let disposed = false;
    let timer;
    let poll;
    let observer;
    const cancelPending = () => {
      if (timer !== void 0)
        clearTimeout(timer);
      timer = void 0;
    };
    const cancelSearch = () => {
      const request = state?.request;
      if (request && state?.question?.answerStatus === "searching" && !signal.aborted && options.isCurrent()) {
        state.question.answerStatus = "error";
        state.question.answer = ["题目已关闭或查询已取消"];
      }
      if (state)
        state.request = void 0;
      request?.abort();
    };
    const dispose = () => {
      if (disposed)
        return;
      disposed = true;
      cancelPending();
      cancelSearch();
      if (poll !== void 0)
        clearInterval(poll);
      observer?.disconnect();
      documentRef.removeEventListener("click", trackManualClick, true);
      signal.removeEventListener("abort", dispose);
      state = void 0;
    };
    const current = () => !disposed && !signal.aborted && options.isCurrent();
    const hasActiveQuiz = () => current() && !!findQuiz(documentRef);
    const actionFor = (quiz) => {
      if (quiz.blocked || quiz.request)
        return;
      if (quiz.submittedAt === null && usable(quiz.root.querySelector("#videoquiz-submit")))
        return "submit";
      if (!quiz.continued && usable(quiz.root.querySelector("#videoquiz-continue")))
        return "continue";
    };
    const scan = () => {
      if (!current())
        return dispose();
      const root = findQuiz(documentRef);
      if (!root) {
        const released = !!state;
        cancelSearch();
        state = void 0;
        cancelPending();
        if (released)
          options.onRelease();
        return;
      }
      const key = questionKey(root);
      if (!state || state.root !== root || state.key !== key) {
        cancelPending();
        cancelSearch();
        state = { root, key, submittedAt: null, continued: false, blocked: false, warned: false };
        options.log("检测到视频弹题，将使用已配置模型搜索答案。", "primary");
      }
      if (!options.isEnabled()) {
        cancelPending();
        if (state.request && state.question) {
          state.question.answerStatus = "error";
          state.question.answer = ["已关闭视频弹题自动处理"];
        }
        return cancelSearch();
      }
      const quiz = state;
      const action = actionFor(quiz);
      if (!action) {
        if (quiz.submittedAt !== null && Date.now() - quiz.submittedAt >= 15e3 && !quiz.warned) {
          quiz.warned = true;
          options.log("视频弹题仍未关闭，请检查提交结果并手动处理；不会重复提交。", "warning");
        }
        return cancelPending();
      }
      if (timer !== void 0)
        return;
      const delay = options.delayMs();
      timer = setTimeout(async () => {
        timer = void 0;
        if (!current())
          return dispose();
        if (!options.isEnabled() || state !== quiz || findQuiz(documentRef) !== root || questionKey(root) !== key || actionFor(quiz) !== action)
          return scan();
        let activeRequest;
        let awaitingAnswer = false;
        try {
          if (action === "submit") {
            const inputs = Array.from(root.querySelectorAll(VIDEO_QUIZ_INPUTS)).filter((input) => visible(input.closest(".ans-videoquiz-opt, label") || input));
            const editable = root.querySelectorAll('textarea, select, input[type="text"], input:not([type]), [contenteditable="true"]');
            const parsed = Array.from(editable).some(visible) ? null : parseVideoQuiz(root, inputs);
            if (!parsed || inputs.every((input) => input.disabled)) {
              quiz.blocked = true;
              options.log("视频弹题题干或选项无法识别，请手动作答后继续播放。", "warning");
              return;
            }
            const request = new AbortController();
            activeRequest = request;
            quiz.request = request;
            const stillCurrent = () => current() && options.isEnabled() && state === quiz && quiz.request === request && !request.signal.aborted && quiz.submittedAt === null && findQuiz(documentRef) === root && questionKey(root) === key;
            const question = quiz.question = options.publishQuestion?.(parsed.question) ?? parsed.question;
            options.log("正在搜索视频弹题答案…", "primary");
            awaitingAnswer = true;
            const response = await options.search(question, { signal: request.signal, isCurrent: stillCurrent });
            awaitingAnswer = false;
            if (!stillCurrent())
              return scan();
            const answers = getAnswerValues(response, question);
            const selected = answers?.length ? matchVideoQuizAnswers(parsed, answers, options.similarityThreshold?.()) : null;
            if (!selected) {
              quiz.request = void 0;
              quiz.blocked = true;
              question.answerStatus = "error";
              question.answer = [
                answers?.length ? "模型答案无法完整且唯一地匹配视频选项，请手动作答" : response.error?.message || "模型未返回可用答案，请手动作答"
              ];
              options.log('视频弹题搜题未完成，<a class="log-action-link" href="#" data-log-action="show-answer-tab">点击查看原因</a>', "warning");
              return;
            }
            quiz.applying = true;
            const applied = applyVideoQuizAnswers(parsed, selected, stillCurrent);
            quiz.applying = false;
            if (!stillCurrent())
              return scan();
            if (!applied) {
              quiz.request = void 0;
              quiz.blocked = true;
              question.answerStatus = "error";
              question.answer = ["答案已找到，但页面选项无法完整选择，请手动作答"];
              options.log("视频弹题选项未完整填写，已停止自动提交。", "warning");
              return;
            }
            question.answer = answers;
            question.answerStatus = "success";
            quiz.request = void 0;
            const submit = root.querySelector("#videoquiz-submit");
            if (!current() || !options.isEnabled() || findQuiz(documentRef) !== root || questionKey(root) !== key || !usable(submit)) {
              quiz.blocked = true;
              options.log("已填写视频弹题答案，但提交按钮不可用，请手动确认。", "warning");
              return scan();
            }
            quiz.submittedAt = Date.now();
            submit.click();
            options.log("已按模型答案提交视频弹题，等待页面反馈。", "primary");
          } else {
            quiz.continued = true;
            root.querySelector("#videoquiz-continue")?.click();
          }
        } catch {
          if (!current() || state !== quiz || !options.isEnabled() || findQuiz(documentRef) !== root || questionKey(root) !== key || awaitingAnswer && quiz.request !== activeRequest)
            return scan();
          quiz.request = void 0;
          quiz.applying = false;
          quiz.blocked = true;
          if (quiz.question) {
            quiz.question.answerStatus = "error";
            quiz.question.answer = ["视频弹题搜题或填写失败，请手动处理"];
          }
          options.log("视频弹题自动处理失败，请在播放器内手动完成。", "danger");
        }
        scan();
      }, Number.isFinite(delay) ? Math.max(1e3, delay) : 3e3);
    };
    const trackManualClick = (event) => {
      if (!current() || !state)
        return;
      const element = event.target;
      if (state.request && !state.applying && element?.closest?.('.ans-videoquiz-opt, input[name="ans-videoquiz-opt"]') && state.root.contains(element)) {
        if (state.question) {
          state.question.answerStatus = "error";
          state.question.answer = ["已切换为手动作答"];
        }
        state.blocked = true;
        cancelSearch();
      }
      const button = element?.closest?.("#videoquiz-submit, #videoquiz-continue");
      if (!button || !state.root.contains(button))
        return;
      if (button.id === "videoquiz-submit")
        state.submittedAt = Date.now();
      else
        state.continued = true;
      if (state.request && state.question) {
        state.question.answerStatus = "error";
        state.question.answer = ["已切换为手动作答"];
      }
      state.blocked = false;
      cancelSearch();
      cancelPending();
    };
    if (current()) {
      observer = new MutationObserver(scan);
      observer.observe(documentRef.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "disabled", "aria-hidden", "aria-disabled"]
      });
      poll = setInterval(scan, 500);
      documentRef.addEventListener("click", trackManualClick, true);
      signal.addEventListener("abort", dispose, { once: true });
      scan();
    }
    return { hasActiveQuiz, dispose };
  };

  // src/platforms/chaoxing/chapter.js
  var useCxChapterLogic = () => {
    const logStore = useLogStore();
    const questionStore = useQuestionStore();
    const configStore = useConfigStore();
    const HOME_TAB_NAME = "0";
    const ANSWER_TAB_NAME3 = "1";
    const PDF_COMPLETION_WAIT_SECONDS = 5;
    let runningIframeDocumentTasks = /* @__PURE__ */ new WeakMap();
    let processedIframeDocuments = /* @__PURE__ */ new WeakSet();
    let currentPage;
    let chapterController = new AbortController();
    let currentWatchIframeTaskId = 0;
    let disposed = false;
    const init = () => {
      const currentUrl2 = window.location.href;
      if (!currentUrl2.includes("&mooc2=1")) {
        window.location.href = `${currentUrl2}&mooc2=1`;
      }
      questionStore.clearQuestion();
      logStore.addLog("检测到用户进入到章节学习页面", "primary");
      logStore.addLog("正在解析任务点，请稍等5-10秒（如果长时间没有反应，请刷新页面）", "warning");
    };
    const isFinishedTask = (iframe) => {
      let element = iframe;
      while (element) {
        const className = typeof element.className === "string" ? element.className : "";
        if (className.split(/\s+/).includes("ans-job-finished") || element.classList?.contains("ans-job-finished"))
          return true;
        element = element.parentElement;
      }
      return false;
    };
    const getChapterPage = () => {
      const iframe = document.documentElement.querySelector("iframe");
      return {
        url: window.location.href,
        iframe,
        src: iframe?.src || "",
        document: iframe?.contentDocument || null
      };
    };
    const isSamePage = (left, right) => left.url === right.url && left.iframe === right.iframe && left.src === right.src && left.document === right.document;
    const onRootIframeLoad = () => processIframeTask(true);
    const processIframeTask = (force = false) => {
      if (disposed)
        return;
      const page = getChapterPage();
      const changed = !currentPage || !isSamePage(currentPage, page);
      if (!changed && !force)
        return;
      if (changed) {
        currentPage?.iframe?.removeEventListener("load", onRootIframeLoad);
        chapterController.abort();
        chapterController = new AbortController();
        ++currentWatchIframeTaskId;
        runningIframeDocumentTasks = /* @__PURE__ */ new WeakMap();
        processedIframeDocuments = /* @__PURE__ */ new WeakSet();
        questionStore.clearQuestion();
        configStore.menuIndex = HOME_TAB_NAME;
        currentPage = page;
        page.iframe?.addEventListener("load", onRootIframeLoad);
      }
      if (!page.iframe || !page.document || page.document.readyState !== "complete" || page.document.URL === "about:blank")
        return;
      const signal = chapterController.signal;
      watchIframe(document.documentElement, {
        signal,
        isCurrent: () => !signal.aborted && isSamePage(page, getChapterPage())
      });
    };
    const watchIframe = (documentElement, context) => {
      const thisTaskId = ++currentWatchIframeTaskId;
      const concatMap = getConcatMap();
      IframeUtils.getAllNestedIframes(documentElement).subscribe((allIframes) => {
        _rxjs.from(allIframes).pipe(concatMap((iframe) => {
          if (thisTaskId !== currentWatchIframeTaskId || !context.isCurrent())
            return Promise.resolve();
          return processIframe(iframe, context);
        })).subscribe({
          complete: async () => {
            if (thisTaskId === currentWatchIframeTaskId && context.isCurrent()) {
              logStore.addLog("本页任务点已全部完成，正前往下一章节", "success");
              if (configStore.platformParams.cx.parts[0].params[1].value) {
                const nextBtn = documentElement.querySelector("#prevNextFocusNext");
                if (!nextBtn || nextBtn.style.display === "none") {
                  logStore.addLog("已经到达最后一章节，无法跳转", "danger");
                } else {
                  await sleep(configStore.otherParams.params[0].value);
                  if (thisTaskId !== currentWatchIframeTaskId || !context.isCurrent())
                    return;
                  document.querySelector(".jb_btn.jb_btn_92.fr.fs14.nextChapter")?.click();
                }
              } else {
                logStore.addLog("已经关闭自动下一章节，在设置里可更改", "danger");
              }
            }
          },
          error: (error) => {
            if (context.isCurrent()) {
              logStore.addLog(`任务处理失败：${String(error)}`, "danger");
            }
          }
        });
      });
    };
    const processMedia = async (mediaType, iframe, iframeDocument, context) => new Promise((resolve, reject) => {
      logStore.addLog(`发现一个${mediaType}，正在解析`, "warning");
      logStore.addLog(`正在尝试播放${mediaType}，请稍等5s`, "primary");
      let isExecuted = false;
      let settled = false;
      let mediaElement = null;
      let quiz;
      const MAX_PLAY_RETRIES = 3;
      let playPending = false;
      let playInterruptions = 0;
      let waitingForManualPlay = false;
      let playbackLogged = false;
      let resumeTimer;
      const clearResumeTimer = () => {
        if (resumeTimer !== void 0)
          clearTimeout(resumeTimer);
        resumeTimer = void 0;
      };
      const cleanup = () => {
        clearInterval(intervalId2);
        clearResumeTimer();
        quiz?.dispose();
        mediaElement?.removeEventListener("pause", resume);
        mediaElement?.removeEventListener("ended", ended);
        mediaElement?.removeEventListener("playing", playing);
        context.signal.removeEventListener("abort", finish);
      };
      const finish = () => {
        if (settled)
          return;
        settled = true;
        cleanup();
        mediaElement?.pause();
        resolve();
      };
      const fail = (error) => {
        if (settled)
          return;
        settled = true;
        cleanup();
        reject(error);
      };
      const ended = () => {
        if (settled || quiz?.hasActiveQuiz())
          return;
        if (context.isCurrent())
          logStore.addLog(`${mediaType}已播放完成`, "success");
        finish();
      };
      const canPlay = () => {
        if (settled || !mediaElement)
          return false;
        if (!context.isCurrent() || isFinishedTask(iframe)) {
          finish();
          return false;
        }
        if (quiz?.hasActiveQuiz())
          return false;
        if (mediaElement.ended) {
          ended();
          return false;
        }
        return true;
      };
      const playing = () => {
        if (!canPlay() || mediaElement?.paused)
          return;
        clearResumeTimer();
        playInterruptions = 0;
        waitingForManualPlay = false;
        if (!playbackLogged) {
          playbackLogged = true;
          logStore.addLog("播放成功", "success");
        }
      };
      const resume = () => {
        if (!canPlay() || playPending || waitingForManualPlay || resumeTimer !== void 0 || !mediaElement?.paused)
          return;
        const delay = Number(configStore.otherParams.params[0].value) * 1e3;
        resumeTimer = setTimeout(() => {
          resumeTimer = void 0;
          void tryPlay();
        }, Number.isFinite(delay) ? Math.max(1e3, delay) : 3e3);
      };
      const waitForManualPlay = (message) => {
        waitingForManualPlay = true;
        clearResumeTimer();
        logStore.addLog(message, "warning");
      };
      const tryPlay = async () => {
        if (!canPlay() || playPending || waitingForManualPlay || !mediaElement?.paused)
          return;
        playPending = true;
        try {
          await mediaElement.play();
          playing();
        } catch (error) {
          if (settled)
            return;
          if (!context.isCurrent() || isFinishedTask(iframe))
            return finish();
          const name = typeof error === "object" && error !== null && "name" in error ? error.name : "";
          if (name === "AbortError") {
            if (!quiz?.hasActiveQuiz() && mediaElement.paused && !mediaElement.ended) {
              if (++playInterruptions > MAX_PLAY_RETRIES) {
                waitForManualPlay("播放多次被暂停，请保持课程页可见并手动点击播放；播放后将继续处理任务。");
              } else {
                logStore.addLog(`播放被暂停打断，将稍后重试（${playInterruptions}/${MAX_PLAY_RETRIES}）`, "warning");
              }
            }
          } else if (name === "NotAllowedError") {
            waitForManualPlay("浏览器暂不允许自动播放，请手动点击播放器的播放按钮；播放后将继续处理任务。");
          } else {
            fail(error);
          }
        } finally {
          playPending = false;
          resume();
        }
      };
      const intervalId2 = setInterval(async () => {
        if (settled)
          return;
        if (!context.isCurrent())
          return finish();
        if (!isExecuted)
          mediaElement = iframeDocument.documentElement.querySelector(mediaType);
        if (isFinishedTask(iframe)) {
          logStore.addLog(`${mediaType}任务点已完成，跳过`, "success");
          return finish();
        }
        if (mediaElement && !isExecuted) {
          isExecuted = true;
          try {
            mediaElement.muted = true;
            mediaElement.addEventListener("pause", resume);
            mediaElement.addEventListener("ended", ended);
            mediaElement.addEventListener("playing", playing);
            if (mediaType === "video") {
              quiz = watchVideoQuiz({
                document: iframeDocument,
                signal: context.signal,
                isCurrent: () => !settled && context.isCurrent() && !isFinishedTask(iframe),
                isEnabled: () => configStore.platformParams.cx.parts[0].params.find((param) => param.name === VIDEO_QUIZ_SETTING)?.value !== false,
                delayMs: () => Number(configStore.otherParams.params[0].value) * 1e3,
                search: (question, searchContext) => getAnswer(question, { ...searchContext, skipDelay: true }),
                similarityThreshold: () => Number(configStore.otherParams.params.find((param) => param.name.includes("相似"))?.value ?? 85),
                publishQuestion: (question) => {
                  configStore.menuIndex = ANSWER_TAB_NAME3;
                  const row = _Vue.reactive(question);
                  questionStore.addQuestion(row);
                  return row;
                },
                onRelease: () => {
                  if (mediaElement?.ended)
                    ended();
                  else
                    resume();
                },
                log: (message, type) => logStore.addLog(message, type)
              });
            }
            await tryPlay();
          } catch (error) {
            fail(error);
          }
        }
      }, 2500);
      context.signal.addEventListener("abort", finish, { once: true });
      if (!context.isCurrent())
        finish();
    });
    const processWork = async (iframe, iframeDocument, iframeWindow, context) => {
      if (!context.isCurrent())
        return;
      configStore.menuIndex = ANSWER_TAB_NAME3;
      logStore.addLog("发现一个作业，正在解析", "warning");
      if (iframeDocument.documentElement.innerText.includes("已完成") || iframeDocument.documentElement.innerText.includes("待批阅")) {
        logStore.addLog("作业已经完成，跳过", "success");
        return;
      }
      decrypt(iframeDocument);
      logStore.addLog("题目列表获取成功", "primary");
      const correctRate = await new CxQuestionHandler("zj", iframe).init(context.isCurrent);
      if (!context.isCurrent())
        return;
      iframeWindow.alert = () => {
      };
      if (configStore.platformParams.cx.parts[0].params[0].value) {
        logStore.addLog("自动提交已开启，尝试提交", "primary");
        if (correctRate < Number(configStore.otherParams.params[1].value)) {
          logStore.addLog(`正确率小于${configStore.otherParams.params[1].value}%，暂存`, "danger");
          await iframeWindow.noSubmit();
        } else {
          logStore.addLog(`正确率大于${configStore.otherParams.params[1].value}%，提交`, "success");
          await iframeWindow.btnBlueSubmit();
          if (!context.isCurrent())
            return;
          await sleep(configStore.otherParams.params[0].value / 2);
          if (!context.isCurrent())
            return;
          await iframeWindow.submitCheckTimes();
          if (!context.isCurrent())
            return;
          logStore.addLog("提交成功", "success");
        }
      } else {
        logStore.addLog("未开启自动提交，暂存", "primary");
        await iframeWindow.noSubmit();
      }
      if (context.isCurrent())
        logStore.addLog("作业已完成", "success");
    };
    const processPpt = async (iframeWindow, context) => {
      logStore.addLog("发现一个文档，正在解析", "warning");
      const doc = iframeWindow.document;
      const viewerFrame = doc.querySelector("#panView");
      const scrollViewer = () => {
        const viewerDocument = viewerFrame?.contentDocument || doc;
        const viewerWindow = viewerFrame?.contentDocument ? viewerFrame.contentWindow : iframeWindow;
        const top = Math.max(
          viewerDocument.body?.scrollHeight || 0,
          viewerDocument.documentElement?.scrollHeight || 0,
          viewerDocument.scrollingElement?.scrollHeight || 0
        );
        viewerWindow?.scrollTo({ top, behavior: "smooth" });
      };
      scrollViewer();
      const configuredInterval = Number(configStore.otherParams.params[0].value);
      await sleep(Math.max(PDF_COMPLETION_WAIT_SECONDS, Number.isFinite(configuredInterval) ? configuredInterval : 0));
      if (!context.isCurrent())
        return;
      scrollViewer();
      logStore.addLog("阅读完成", "success");
    };
    const processBook = async (iframeWindow) => {
      logStore.addLog("发现一个电子书，正在解析", "warning");
      _unsafeWindow.top.onchangepage(iframeWindow.getFrameAttr("end"));
      logStore.addLog("阅读完成", "success");
    };
    const runIframeDocumentTask = (iframeDocument, task) => {
      const processed = processedIframeDocuments;
      const running = runningIframeDocumentTasks;
      if (processed.has(iframeDocument))
        return Promise.resolve();
      const runningTask = running.get(iframeDocument);
      if (runningTask)
        return runningTask;
      const taskPromise = Promise.resolve().then(task).then(() => {
        processed.add(iframeDocument);
      }).finally(() => {
        running.delete(iframeDocument);
      });
      running.set(iframeDocument, taskPromise);
      return taskPromise;
    };
    const waitIframeLoad = async (iframe, context) => new Promise((resolve) => {
      const finish = () => {
        clearInterval(checkTimer);
        context.signal.removeEventListener("abort", finish);
        resolve();
      };
      const check = () => {
        if (!context.isCurrent() || !iframe.isConnected || iframe.contentDocument?.readyState === "complete")
          finish();
      };
      const checkTimer = setInterval(check, 500);
      context.signal.addEventListener("abort", finish, { once: true });
      check();
    });
    const processIframeBody = async (iframe, iframeSrc, iframeDocument, iframeWindow, context) => {
      if (!context.isCurrent())
        return;
      if (iframeSrc.includes("javascript:"))
        return;
      if (isFinishedTask(iframe)) {
        configStore.menuIndex = iframeSrc.includes("api/work") ? ANSWER_TAB_NAME3 : HOME_TAB_NAME;
        if (iframeSrc.includes("video") || iframeSrc.includes("audio")) {
          iframeDocument.documentElement.querySelector("video, audio")?.pause();
        }
        logStore.addLog("发现一个已完成任务点", "success");
      } else {
        if (iframeSrc.includes("api/work")) {
          return processWork(iframe, iframeDocument, iframeWindow, context);
        }
        if (configStore.platformParams.cx.parts[0].params[2].value) {
          logStore.addLog("只答题，不做其他已开启，可在设置里调整", "primary");
        } else {
          const ansJobIcon = iframe.parentElement?.querySelector(".ans-job-icon");
          if (ansJobIcon) {
            configStore.menuIndex = HOME_TAB_NAME;
            if (iframeSrc.includes("video")) {
              return processMedia("video", iframe, iframeDocument, context);
            }
            if (iframeSrc.includes("audio")) {
              return processMedia("audio", iframe, iframeDocument, context);
            }
            if (["ppt", "doc", "pptx", "docx", "pdf"].some((type) => iframeSrc.includes(`modules/${type}`))) {
              return processPpt(iframeWindow, context);
            }
            if (iframeSrc.includes("modules/innerbook")) {
              return processBook(iframeWindow);
            }
          }
        }
      }
    };
    const processIframe = async (iframe, context) => {
      if (iframe.src.includes("javascript:"))
        return;
      if (!iframe.contentDocument || !iframe.contentWindow)
        return;
      await waitIframeLoad(iframe, context);
      if (!context.isCurrent() || !iframe.isConnected)
        return;
      const iframeSrc = iframe.src;
      const iframeDocument = iframe.contentDocument;
      const iframeWindow = iframe.contentWindow;
      if (!iframeDocument || !iframeWindow)
        return;
      const iframeContext = {
        signal: context.signal,
        isCurrent: () => context.isCurrent() && iframe.isConnected && iframe.contentDocument === iframeDocument && iframe.src === iframeSrc
      };
      return runIframeDocumentTask(iframeDocument, () => processIframeBody(iframe, iframeSrc, iframeDocument, iframeWindow, iframeContext));
    };
    init();
    processIframeTask();
    const intervalId = setInterval(processIframeTask, 500);
    const observer = new MutationObserver(() => processIframeTask());
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    _Vue.onBeforeUnmount(() => {
      disposed = true;
      clearInterval(intervalId);
      observer.disconnect();
      currentPage?.iframe?.removeEventListener("load", onRootIframeLoad);
      chapterController.abort();
    });
  };

  // src/platforms/chaoxing/exam.js
  var NEXT_STEP_TEXT = "下一步";
  var isVisibleElement = (element) => {
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0" && element.getClientRects().length > 0;
  };
  var clickNextStepButton = () => {
    const examDocument = _unsafeWindow.document || document;
    const buttons = Array.from(examDocument.querySelectorAll(".nextDiv a"));
    const nextStepButton = buttons.find((button) => isVisibleElement(button) && (button.getAttribute("onclick")?.includes("topreview") || button.textContent?.trim() === NEXT_STEP_TEXT));
    if (!nextStepButton)
      return false;
    nextStepButton.click();
    return true;
  };
  var useCxExamLogic = async () => {
    const logStore = useLogStore();
    const configStore = useConfigStore();
    const questionStore = useQuestionStore();
    questionStore.clearQuestion();
    logStore.addLog("进入新版考试页面，开始准备答题", "primary");
    logStore.addLog("正在解析题目，请稍等", "warning");
    await new CxQuestionHandler("ks").init();
    if (configStore.platformParams.cx.parts[1].params[0].value) {
      logStore.addLog("自动切换已开启，正在前往下一题", "success");
      await sleep(configStore.otherParams.params[0].value);
      if (clickNextStepButton()) {
        logStore.addLog("已经到最后一题，正在点击下一步", "success");
        return;
      }
      _unsafeWindow.getTheNextQuestion(1);
    } else {
      logStore.addLog("已经关闭自动切换，在设置里可更改", "danger");
    }
  };

  // src/platforms/chaoxing/work.js
  var useCxWorkLogic = async () => {
    const logStore = useLogStore();
    const questionStore = useQuestionStore();
    questionStore.clearQuestion();
    logStore.addLog("进入新版作业页面，开始准备答题", "primary");
    logStore.addLog("正在解析题目, 请等待5s", "warning");
    await new CxQuestionHandler("zy").init();
  };

  // src/platforms/zhihuishu/question-handler.js
  var ZhsQuestionHandler = class extends BaseQuestionHandler {
    async init() {
      this.questions = [];
      this.parseHtml();
      if (this.questions.length) {
        this.addLog(`成功解析到${this.questions.length}个题目`, "primary");
        const configStore = useConfigStore();
        for (const [index, parsedQuestion] of this.questions.entries()) {
          const question = _Vue.reactive({
            ...parsedQuestion,
            answerStatus: "searching",
            _fillFn: (q) => this.fillQuestion(q)
          });
          this.addQuestion(question);
          const answerData = await getAnswer(question);
          const values = getAnswerValues(answerData, question);
          if (values?.length) {
            question.answer = values;
            question.answerStatus = "success";
            this.fillQuestion(question);
            this.addLog(`第${index + 1}道题作答成功`, "success");
            this.addLog(
              answerData.meta?.model ? `作答模型:${answerData.meta.model}` : `状态:${String(answerData.meta?.credit_remaining ?? "本地模型")}`,
              "primary"
            );
          } else {
            this.addLog(`第${index + 1}道题作答失败，<a class="log-action-link" href="#" data-log-action="show-answer-tab">点击查看原因</a>`, "danger");
            question.answerStatus = "error";
            question.answer = [answerData.error?.message || "未查询到答案"];
          }
          const shouldAutoSwitch = configStore.platformParams.zhs.parts[0].params[0]?.value !== false;
          if (shouldAutoSwitch) {
            await this._document?.querySelectorAll(".switch-btn-box > button")[1]?.click();
          }
        }
      } else {
        this.addLog("未解析到题目，请刷新重试或进入答题页面", "danger");
      }
    }
    parseHtml() {
      if (!this._document)
        return [];
      const questionElements = this._document.querySelectorAll(".examPaper_subject");
      this.addQuestions(questionElements);
    }
    fillQuestion(question) {
      if (!this._window)
        return;
      if (question.type === "单选题" || question.type === "多选题") {
        question.answer.forEach((answer) => {
          const optionElement = this.findMatchedOption(question.options, String(answer));
          if (optionElement)
            this.clickOptionIfNeeded(optionElement);
        });
      } else if (question.type === "判断题") {
        let answer = "true";
        if (String(question.answer[0]).match(/(^|,)(正确|是|对|√|T|ri|right|true)(,|$)/)) {
          answer = "true";
        } else if (String(question.answer[0]).match(/(^|,)(错误|否|错|×|F|wr|wrong|false)(,|$)/)) {
          answer = "false";
        }
        for (const key in question.options) {
          if (this.normalizeJudgementText(key) === answer) {
            this.clickOptionIfNeeded(question.options[key]);
          }
        }
      } else if (question.type === "填空题" || question.type === "简答题") {
        this.fillTextQuestion(question);
      }
    }
    extractOptions(optionElements, optionSelector) {
      const optionsObject = {};
      const optionTexts = [];
      optionElements.forEach((optionElement) => {
        const optionTextContent = this.removeHtml(optionElement.querySelector(optionSelector)?.innerHTML || "");
        optionsObject[optionTextContent] = optionElement;
        optionTexts.push(optionTextContent);
      });
      return [optionsObject, optionTexts];
    }
    addQuestions(questionElements) {
      questionElements.forEach((questionElement) => {
        const titleElement = questionElement?.querySelector(".subject_describe div,.smallStem_describe p");
        const shadowDom = titleElement?.__Ivue__?._data?.shadowDom;
        const questionTitle = shadowDom?.textContent || titleElement?.textContent || "";
        let searchStem = "";
        if (shadowDom && typeof shadowDom === "object" && "nodeType" in shadowDom) {
          searchStem = extractRawTextFromElement(shadowDom);
        } else if (typeof shadowDom === "string") {
          searchStem = extractRawTextFromHtml(shadowDom, this._document);
        } else if (typeof shadowDom?.innerHTML === "string") {
          searchStem = extractRawTextFromHtml(shadowDom.innerHTML, this._document);
        }
        const optionElements = questionElement?.querySelectorAll(".label");
        const [optionsObject, optionTexts] = this.extractOptions(optionElements, ".node_detail");
        const questionKind = this.inferQuestionTypeByStructure(questionElement, Array.from(optionElements), optionTexts);
        let searchOptions = Array.from(optionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".node_detail"))));
        if (questionKind === "3") {
          searchOptions = Array.from(optionElements).map((optionElement, index) => extractJudgementToken(optionElement, searchOptions[index] || optionTexts[index]) || searchOptions[index]);
        }
        this.questions.push({
          element: questionElement,
          type: this.mapQuestionType(questionKind),
          title: questionTitle,
          optionsText: optionTexts,
          options: optionsObject,
          searchText: { stem: searchStem, options: searchOptions },
          answer: [],
          workType: "zhs",
          refer: this._window.location.href
        });
      });
    }
    mapQuestionType(type) {
      const typeMap = {
        0: "单选题",
        1: "多选题",
        2: "填空题",
        3: "判断题",
        4: "简答题",
        8: "其他"
      };
      return typeMap[type] || "其他";
    }
    clickOptionIfNeeded(optionElement) {
      const input = optionElement.querySelector("input");
      const className = optionElement.getAttribute("class") || "";
      if (input?.checked)
        return;
      if (optionElement.getAttribute("aria-checked") === "true")
        return;
      if (/\b(active|checked|selected|is-checked)\b/.test(className))
        return;
      if (optionElement.querySelector(".active, .checked, .selected, .is-checked"))
        return;
      optionElement.click();
    }
    fillTextQuestion(question) {
      const fields = [
        ...Array.from(question.element.querySelectorAll("input")),
        ...Array.from(question.element.querySelectorAll("textarea")),
        ...Array.from(question.element.querySelectorAll('[contenteditable="true"]'))
      ].filter((field) => {
        if (field instanceof HTMLInputElement) {
          const type = (field.getAttribute("type") || "text").toLowerCase();
          return ["", "text", "search", "number", "tel", "url", "email"].includes(type) && !field.disabled && !field.hidden;
        }
        return true;
      });
      fields.forEach((field, index) => {
        const answer = String(question.answer[index] ?? question.answer[0] ?? "");
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
          field.value = answer;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.dispatchEvent(new Event("change", { bubbles: true }));
          return;
        }
        field.textContent = answer;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
  };

  // src/platforms/zhihuishu/answer.js
  var useZhsAnswerLogic = async () => {
    hookError();
    const logStore = useLogStore();
    const questionStore = useQuestionStore();
    questionStore.clearQuestion();
    logStore.addLog("进入答题页面，开始准备答题", "primary");
    logStore.addLog("正在解析题目, 请等待5s", "warning");
    new XMLHttpRequestInterceptor(["gateway/t/v1/answer/hasAnswer"], async () => {
      await sleep(1);
      _unsafeWindow.document.getSelection = function() {
        return {
          removeAllRanges() {
          }
        };
      };
      _unsafeWindow.document.onselectstart = true;
      _unsafeWindow.document.oncontextmenu = true;
      _unsafeWindow.document.oncut = true;
      _unsafeWindow.document.oncopy = true;
      _unsafeWindow.document.onpaste = true;
      await new ZhsQuestionHandler().init();
      return true;
    });
  };

  // src/ui/AnswerTab.js
  var answerLegendVNode = _Vue.createStaticVNode(
    '<div class="answer-legend" aria-label="答案状态说明"><span class="answer-result--success">有答案</span><span class="answer-result--searching">查询中</span><span class="answer-result--pending">等待中</span><span class="answer-result--error">未找到 / 失败</span></div>',
    1
  );
  var AnswerTab = _Vue.defineComponent({
    name: "AnswerTab",
    props: {
      questionList: { default: () => [] }
    },
    setup(props) {
      const isTokenEditing = _Vue.ref(false);
      const isLoadingModels = _Vue.ref(false);
      const isTesting = _Vue.ref(false);
      const isRetrying = _Vue.ref(false);
      const modelOptions = _Vue.ref([]);
      const modelStatus = _Vue.ref("");
      const modelStatusError = _Vue.ref(false);
      const cacheCount = _Vue.ref(getAnswerCacheCount());
      const configStore = useConfigStore();
      const logStore = useLogStore();
      const getAnswerStatus = (question) => question.answerStatus ?? (question.answer.length ? "success" : "pending");
      const failedCount = _Vue.computed(() => props.questionList.filter((q) => getAnswerStatus(q) === "error").length);
      _Vue.watch(() => props.questionList.map((q) => q.answerStatus), () => {
        cacheCount.value = getAnswerCacheCount();
      });
      const loadModels = async () => {
        if (isLoadingModels.value)
          return;
        isLoadingModels.value = true;
        modelStatusError.value = false;
        modelStatus.value = "正在拉取 Magpie 模型列表…";
        try {
          const res = await fetchLocalModels();
          modelOptions.value = res.models;
          modelStatus.value = res.message;
          modelStatusError.value = !res.ok;
          if (res.ok && res.models.length) {
            const current = String(configStore.queryApis[0].model || "").trim();
            if (!current || current === DEFAULT_LOCAL_MODEL && !res.models.includes(DEFAULT_LOCAL_MODEL)) {
              configStore.queryApis[0].model = res.models[0];
            }
          }
        } finally {
          isLoadingModels.value = false;
        }
      };
      const runConnectionTest = async () => {
        if (isTesting.value)
          return;
        isTesting.value = true;
        modelStatusError.value = false;
        modelStatus.value = "正在测试 Magpie 模型连接…";
        try {
          const res = await testLocalConnection();
          modelStatus.value = res.message;
          modelStatusError.value = !res.ok;
        } finally {
          isTesting.value = false;
        }
      };
      const retryFailedQuestions = async () => {
        if (isRetrying.value)
          return;
        const failed = props.questionList.filter((q) => getAnswerStatus(q) === "error");
        if (!failed.length) {
          modelStatusError.value = false;
          modelStatus.value = "当前没有失败的题目需要重试";
          return;
        }
        isRetrying.value = true;
        modelStatusError.value = false;
        let successCount = 0;
        modelStatus.value = `正在重试 ${failed.length} 道失败题…`;
        try {
          for (const question of failed) {
            question.answerStatus = "searching";
            question.answer = [];
            const answerData = await getAnswer(question, { skipDelay: true, bypassCache: true });
            const values = getAnswerValues(answerData, question);
            if (values?.length) {
              question.answer = values;
              question.answerStatus = "success";
              try {
                question._fillFn?.(question);
              } catch {
              }
              successCount += 1;
              logStore.addLog(`重试作答成功（${answerData.meta?.model || "本地模型"}）`, "success");
            } else {
              question.answerStatus = "error";
              question.answer = [answerData.error?.message || "未查询到答案"];
            }
          }
          cacheCount.value = getAnswerCacheCount();
          modelStatusError.value = successCount < failed.length;
          modelStatus.value = `重试完成：成功 ${successCount}/${failed.length} 道`;
        } finally {
          isRetrying.value = false;
        }
      };
      const handleClearCache = () => {
        clearAnswerCache();
        cacheCount.value = 0;
        modelStatusError.value = false;
        modelStatus.value = "已清空本地答案缓存";
      };
      const selectModel = (modelId) => {
        configStore.queryApis[0].model = modelId;
      };
      const getDisplayTitle = (question) => sanitizeDisplayHtml(question.searchText?.stem || question.title);
      return (_ctx, _cache) => {
        const ElButton = _Vue.resolveComponent("el-button");
        const ElCheckbox = _Vue.resolveComponent("el-checkbox");
        const ElInput = _Vue.resolveComponent("el-input");
        const ElTableColumn = _Vue.resolveComponent("el-table-column");
        const ElTable = _Vue.resolveComponent("el-table");
        const ElEmpty = _Vue.resolveComponent("el-empty");
        return _Vue.openBlock(), _Vue.createElementBlock(_Vue.Fragment, null, [
          _Vue.createElementVNode("div", { class: "local-ai-config" }, [
            _Vue.createVNode(ElInput, {
              class: "token-input",
              size: "small",
              modelValue: _Vue.unref(configStore).queryApis[0].url,
              "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => {
                _Vue.unref(configStore).queryApis[0].url = $event;
              }),
              placeholder: "http://127.0.0.1:3425/v1/chat/completions"
            }, {
              prepend: _Vue.withCtx(() => [
                _Vue.createVNode(ElButton, { class: "token-label" }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("接口")]),
                  _: 1
                })
              ]),
              _: 1
            }, 8, ["modelValue"]),
            _Vue.createVNode(ElInput, {
              class: "token-input",
              size: "small",
              modelValue: _Vue.unref(configStore).queryApis[0].token,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => {
                _Vue.unref(configStore).queryApis[0].token = $event;
              }),
              type: isTokenEditing.value ? "text" : "password",
              onFocus: _cache[1] || (_cache[1] = () => {
                isTokenEditing.value = true;
              }),
              onBlur: _cache[2] || (_cache[2] = () => {
                isTokenEditing.value = false;
              }),
              placeholder: "填写本地 Magpie Gateway Key（Authorization Bearer）"
            }, {
              prepend: _Vue.withCtx(() => [
                _Vue.createVNode(ElButton, { class: "token-label" }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("密钥")]),
                  _: 1
                })
              ]),
              _: 1
            }, 8, ["modelValue", "type"]),
            _Vue.createVNode(ElInput, {
              class: "token-input",
              size: "small",
              modelValue: _Vue.unref(configStore).queryApis[0].model,
              "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => {
                _Vue.unref(configStore).queryApis[0].model = $event;
              }),
              placeholder: "填写模型名称，或点击右侧拉取 Magpie 模型列表"
            }, {
              prepend: _Vue.withCtx(() => [
                _Vue.createVNode(ElButton, { class: "token-label" }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("模型")]),
                  _: 1
                })
              ]),
              append: _Vue.withCtx(() => [
                _Vue.createVNode(ElButton, {
                  loading: isLoadingModels.value,
                  onClick: loadModels
                }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("拉取模型")]),
                  _: 1
                }, 8, ["loading"])
              ]),
              _: 1
            }, 8, ["modelValue"]),
            _Vue.createElementVNode("div", { class: "local-ai-actions" }, [
              _Vue.createVNode(ElCheckbox, {
                size: "small",
                modelValue: _Vue.unref(configStore).queryApis[0].enableVision,
                "onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => {
                  _Vue.unref(configStore).queryApis[0].enableVision = $event;
                }),
                label: "启用图片识图"
              }, null, 8, ["modelValue"]),
              _Vue.createElementVNode("div", { class: "local-ai-btn-group" }, [
                _Vue.createVNode(ElButton, {
                  size: "small",
                  loading: isTesting.value,
                  onClick: runConnectionTest
                }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("测试连接")]),
                  _: 1
                }, 8, ["loading"]),
                _Vue.createVNode(ElButton, {
                  size: "small",
                  type: "primary",
                  plain: "",
                  disabled: !failedCount.value,
                  loading: isRetrying.value,
                  onClick: retryFailedQuestions
                }, {
                  default: _Vue.withCtx(() => [
                    _Vue.createTextVNode(_Vue.toDisplayString(failedCount.value ? `重试失败题 (${failedCount.value})` : "重试失败题"), 1)
                  ]),
                  _: 1
                }, 8, ["disabled", "loading"]),
                _Vue.createVNode(ElButton, {
                  size: "small",
                  disabled: !cacheCount.value,
                  onClick: handleClearCache
                }, {
                  default: _Vue.withCtx(() => [
                    _Vue.createTextVNode(_Vue.toDisplayString(`清空缓存 (${cacheCount.value})`), 1)
                  ]),
                  _: 1
                }, 8, ["disabled"])
              ])
            ]),
            modelStatus.value ? (_Vue.openBlock(), _Vue.createElementBlock("div", {
              key: 0,
              class: _Vue.normalizeClass(["local-ai-status", modelStatusError.value ? "is-error" : "is-ok"])
            }, _Vue.toDisplayString(modelStatus.value), 3)) : _Vue.createCommentVNode("", true),
            modelOptions.value.length ? (_Vue.openBlock(), _Vue.createElementBlock("div", { class: "local-ai-models" }, [
              (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(modelOptions.value, (modelId) => (_Vue.openBlock(), _Vue.createElementBlock("button", {
                key: modelId,
                type: "button",
                class: _Vue.normalizeClass(["local-ai-model-chip", { "is-active": _Vue.unref(configStore).queryApis[0].model === modelId }]),
                onClick: () => selectModel(modelId)
              }, _Vue.toDisplayString(modelId), 11, ["onClick"]))), 128))
            ])) : _Vue.createCommentVNode("", true)
          ]),
          _Vue.withDirectives(_Vue.createElementVNode("div", { class: "question_table" }, [
            answerLegendVNode,
            _Vue.createVNode(ElTable, {
              stripe: "",
              data: _ctx.questionList,
              "max-height": "400",
              class: "question-list"
            }, {
              default: _Vue.withCtx(() => [
                _Vue.createVNode(ElTableColumn, { type: "index", width: "40" }),
                _Vue.createVNode(ElTableColumn, { prop: "title", label: "题目", width: "370" }, {
                  default: _Vue.withCtx((scope) => [
                    _Vue.createElementVNode("span", { innerHTML: getDisplayTitle(scope.row) }, null, 8, ["innerHTML"])
                  ]),
                  _: 1
                }),
                _Vue.createVNode(ElTableColumn, { prop: "answer", label: "答案", width: "215" }, {
                  default: _Vue.withCtx((scope) => [
                    _Vue.createElementVNode("div", {
                      class: _Vue.normalizeClass(["answer-result", `answer-result--${getAnswerStatus(scope.row)}`])
                    }, [
                      getAnswerStatus(scope.row) === "pending" ? (_Vue.openBlock(), _Vue.createElementBlock("span", { key: 0 }, "等待查询…")) : getAnswerStatus(scope.row) === "searching" ? (_Vue.openBlock(), _Vue.createElementBlock("span", { key: 1 }, "正在查询答案…")) : (_Vue.openBlock(), _Vue.createElementBlock("div", { key: 2 }, _Vue.toDisplayString(scope.row.answer.join(" | ")), 1))
                    ], 2)
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }, 8, ["data"])
          ], 512), [[_Vue.vShow, _ctx.questionList.length]]),
          _Vue.withDirectives(_Vue.createElementVNode("div", null, [
            _Vue.createVNode(ElEmpty, { description: "该页面无需答题" })
          ], 512), [[_Vue.vShow, !_ctx.questionList.length]])
        ], 64);
      };
    }
  });

  // src/ui/GuideTabs.js
  var tutorialContent = _Vue.createStaticVNode(
    '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用教程</h2><span class="guide-tag">本地 AI 模型</span></div><p class="guide-subtitle">接入本地 Docker Magpie 或任意 OpenAI 兼容接口进行答题。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">启动本地 Magpie 网关</h3></div><p class="guide-copy">确保本地 Docker 容器 <strong>magpie</strong> 处于运行状态（默认端口 <code>3425</code>），并准备好 Magpie Gateway Key。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">配置接口、密钥与模型</h3></div><p class="guide-copy">填写后会自动持久化到油猴隔离存储，请依次操作：</p><ol class="guide-flow" aria-label="本地模型配置步骤"><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">1</span><span>打开「答题」</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">2</span><span>填入密钥并拉取模型</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">3</span><span>测试连接并刷新</span></li></ol></li></ol>',
    2
  );
  var TutorialTab = _Vue.defineComponent({
    name: "TutorialTab",
    render() {
      return _Vue.openBlock(), _Vue.createElementBlock("section", {
        class: "guide-page",
        "aria-label": "使用教程",
        tabindex: "0"
      }, [tutorialContent]);
    }
  });
  var agreementContent = _Vue.createStaticVNode(
    '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用协议</h2><span class="guide-tag">共 4 项</span></div><p class="guide-subtitle">使用前，请仔细阅读以下声明。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">学习与研究用途</h3></div><p class="guide-copy">本项目仅供前端技术学习、DOM 自动化与本地大模型接口集成研究使用。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">遵守法律法规</h3></div><p class="guide-copy">使用者需严格遵守适用法律法规及所在机构规范，自行承担使用所产生的一切后果。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">03</span><h3 class="guide-card-title">本地运行与数据隐私</h3></div><p class="guide-copy">脚本不向任何第三方收费题库发送数据，模型请求仅发往你自行配置的本地或自定义接口地址。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">04</span><h3 class="guide-card-title">开源协议</h3></div><p class="guide-copy">项目遵循 MIT 开源协议发布。</p></li></ol>',
    2
  );
  var AgreementTab = _Vue.defineComponent({
    name: "AgreementTab",
    render() {
      return _Vue.openBlock(), _Vue.createElementBlock("section", {
        class: "guide-page",
        "aria-label": "使用协议",
        tabindex: "0"
      }, [agreementContent]);
    }
  });

  // src/ui/HomeTab.js
  var ANSWER_TAB_NAME = "1";
  var HomeTab = _Vue.defineComponent({
    name: "HomeTab",
    props: {
      logList: { default: () => [] }
    },
    setup() {
      const configStore = useConfigStore();
      const handleLogClick = (event) => {
        const actionElement = event.target?.closest?.('[data-log-action="show-answer-tab"]');
        if (!actionElement)
          return;
        event.preventDefault();
        configStore.menuIndex = ANSWER_TAB_NAME;
      };
      return (_ctx) => {
        const ElText = _Vue.resolveComponent("el-text");
        const ElDivider = _Vue.resolveComponent("el-divider");
        const ElScrollbar = _Vue.resolveComponent("el-scrollbar");
        return _Vue.openBlock(), _Vue.createElementBlock("div", { class: "script-home" }, [
          _Vue.createVNode(ElScrollbar, {
            always: "",
            class: "log",
            "max-height": "230px",
            onClick: handleLogClick
          }, {
            default: _Vue.withCtx(() => [
              (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(_ctx.logList, (item, index) => (_Vue.openBlock(), _Vue.createElementBlock("div", { key: index }, [
                _Vue.createVNode(ElText, {
                  class: "log-time",
                  size: "small",
                  type: "info"
                }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode(_Vue.toDisplayString(item.time), 1)]),
                  _: 2
                }, 1024),
                _Vue.createVNode(ElText, null, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode(" ")]),
                  _: 1
                }),
                _Vue.createVNode(ElText, {
                  type: item.type ? item.type : "primary",
                  size: "small",
                  innerHTML: item.message
                }, null, 8, ["type", "innerHTML"]),
                _Vue.createVNode(ElDivider, {
                  class: "log-divider",
                  "border-style": "dashed"
                })
              ]))), 128))
            ]),
            _: 1
          })
        ]);
      };
    }
  });

  // src/ui/SettingTab.js
  var SettingTab = _Vue.defineComponent({
    name: "SettingTab",
    props: {
      globalConfig: {}
    },
    setup() {
      return (_ctx) => {
        const ElDivider = _Vue.resolveComponent("el-divider");
        const ElCheckbox = _Vue.resolveComponent("el-checkbox");
        const ElInputNumber = _Vue.resolveComponent("el-input-number");
        const ElFormItem = _Vue.resolveComponent("el-form-item");
        return _Vue.openBlock(), _Vue.createElementBlock("div", { class: "setting" }, [
          (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(_ctx.globalConfig.platformParams[_ctx.globalConfig.platformName].parts, (part) => (_Vue.openBlock(), _Vue.createElementBlock("div", { key: part.name }, [
            _Vue.createVNode(ElDivider, { "border-style": "dashed" }, {
              default: _Vue.withCtx(() => [
                _Vue.createElementVNode("span", { class: "setting-section-title" }, _Vue.toDisplayString(part.name), 1)
              ]),
              _: 2
            }, 1024),
            (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(part.params, (param) => (_Vue.openBlock(), _Vue.createElementBlock(_Vue.Fragment, { key: param.name }, [
              param.type === "boolean" ? (_Vue.openBlock(), _Vue.createBlock(ElCheckbox, {
                key: 0,
                class: "setting-checkbox",
                modelValue: param.value,
                "onUpdate:modelValue": ($event) => {
                  param.value = $event;
                },
                label: param.name,
                size: "small"
              }, null, 8, ["modelValue", "onUpdate:modelValue", "label"])) : (_Vue.openBlock(), _Vue.createBlock(ElFormItem, {
                key: 1,
                label: param.name,
                required: ""
              }, {
                default: _Vue.withCtx(() => [
                  _Vue.createVNode(ElInputNumber, {
                    modelValue: param.value,
                    "onUpdate:modelValue": ($event) => {
                      param.value = $event;
                    },
                    min: param.min ?? 3e3,
                    max: param.max,
                    step: param.step ?? 1e3,
                    "controls-position": "right",
                    size: "small"
                  }, null, 8, ["modelValue", "onUpdate:modelValue", "min", "max", "step"])
                ]),
                _: 2
              }, 1032, ["label"]))
            ], 64))), 128))
          ]))), 128)),
          _Vue.createElementVNode("div", null, [
            _Vue.createVNode(ElDivider, { "border-style": "dashed" }, {
              default: _Vue.withCtx(() => [
                _Vue.createElementVNode("span", { class: "setting-section-title" }, _Vue.toDisplayString(_ctx.globalConfig.otherParams.name), 1)
              ]),
              _: 1
            }),
            (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(_ctx.globalConfig.otherParams.params, (item) => (_Vue.openBlock(), _Vue.createElementBlock(_Vue.Fragment, { key: item.name }, [
              item.type === "boolean" ? (_Vue.openBlock(), _Vue.createBlock(ElCheckbox, {
                key: 0,
                modelValue: item.value,
                "onUpdate:modelValue": ($event) => {
                  item.value = $event;
                },
                size: "small"
              }, null, 8, ["modelValue", "onUpdate:modelValue"])) : (_Vue.openBlock(), _Vue.createBlock(ElFormItem, {
                key: 1,
                class: "setting-number",
                label: item.name,
                required: "",
                size: "small"
              }, {
                default: _Vue.withCtx(() => [
                  _Vue.createVNode(ElInputNumber, {
                    modelValue: item.value,
                    "onUpdate:modelValue": ($event) => {
                      item.value = $event;
                    },
                    min: item.min ?? 3,
                    max: item.max ?? 100,
                    step: item.step ?? 1,
                    size: "small"
                  }, null, 8, ["modelValue", "onUpdate:modelValue", "min", "max", "step"])
                ]),
                _: 2
              }, 1032, ["label"]))
            ], 64))), 128))
          ])
        ]);
      };
    }
  });

  // src/ui/icons.js
  var FullScreenIcon = _Vue.defineComponent({
    name: "FullScreen",
    setup() {
      return () => (_Vue.openBlock(), _Vue.createElementBlock("svg", {
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 1024 1024"
      }, [
        _Vue.createElementVNode("path", {
          fill: "currentColor",
          d: "m160 96.064 192 .192a32 32 0 0 1 0 64l-192-.192V352a32 32 0 0 1-64 0V96h64zm0 831.872V928H96V672a32 32 0 1 1 64 0v191.936l192-.192a32 32 0 1 1 0 64zM864 96.064V96h64v256a32 32 0 1 1-64 0V160.064l-192 .192a32 32 0 1 1 0-64zm0 831.872-192-.192a32 32 0 0 1 0-64l192 .192V672a32 32 0 1 1 64 0v256h-64z"
        })
      ]));
    }
  });
  var MinusIcon = _Vue.defineComponent({
    name: "Minus",
    setup() {
      return () => (_Vue.openBlock(), _Vue.createElementBlock("svg", {
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 1024 1024"
      }, [
        _Vue.createElementVNode("path", {
          fill: "currentColor",
          d: "M128 544h768a32 32 0 1 0 0-64H128a32 32 0 0 0 0 64"
        })
      ]));
    }
  });
  var WarningIcon = _Vue.defineComponent({
    name: "Warning",
    setup() {
      return () => (_Vue.openBlock(), _Vue.createElementBlock("svg", {
        xmlns: "http://www.w3.org/2000/svg",
        viewBox: "0 0 1024 1024"
      }, [
        _Vue.createElementVNode("path", {
          fill: "currentColor",
          d: "M512 64a448 448 0 1 1 0 896 448 448 0 0 1 0-896m0 832a384 384 0 0 0 0-768 384 384 0 0 0 0 768m48-176a48 48 0 1 1-96 0 48 48 0 0 1 96 0m-48-464a32 32 0 0 1 32 32v288a32 32 0 0 1-64 0V288a32 32 0 0 1 32-32"
        })
      ]));
    }
  });

  // src/ui/MainPanel.js
  var DEFAULT_CARD_WIDTH = "310px";
  var ANSWER_CARD_WIDTH = "630px";
  var ANSWER_TAB_NAME2 = "1";
  var WINDOW_EDGE_OFFSET = 11;
  var PANEL_WIDTH = 334;
  var MINIMIZED_PANEL_HEIGHT = 35;
  var ContentTabs = _Vue.defineComponent({
    name: "ContentTabs",
    emits: ["customEvent"],
    setup(_, { emit }) {
      const isShow = _Vue.ref(false);
      const configStore = useConfigStore();
      const logStore = useLogStore();
      const questionStore = useQuestionStore();
      const currentUrl2 = window.location.href;
      const cardWidth = _Vue.computed(() => configStore.menuIndex === ANSWER_TAB_NAME2 ? ANSWER_CARD_WIDTH : DEFAULT_CARD_WIDTH);
      document.querySelector("li>a.experience:not([onclick])")?.click();
      logStore.addLog("脚本加载成功（本地 Magpie AI 模式），正在解析网页", "primary");
      logStore.addLog("请不要多个同类脚本同时启用，避免冲突", "warning");
      const urlLogicPairs = [
        { keyword: "/mycourse/studentstudy", logic: useCxChapterLogic },
        { keyword: "/mooc2/work/dowork", logic: useCxWorkLogic },
        { keyword: "/exam-ans/exam", logic: useCxExamLogic },
        {
          keyword: "mycourse/stu?courseid",
          logic: () => {
            logStore.addLog("该页面无任务，请进入章节或答题页面使用", "error");
          }
        },
        { keyword: "/stuExamWeb.html", logic: useZhsAnswerLogic }
      ];
      const updateVisible = (visible2) => {
        isShow.value = visible2;
        emit("customEvent", visible2);
      };
      const matchedPair = urlLogicPairs.find(({ keyword }) => currentUrl2.includes(keyword));
      if (matchedPair) {
        matchedPair.logic();
        updateVisible(true);
      } else {
        updateVisible(false);
      }
      const tabs = _Vue.computed(() => [
        { name: "0", label: "首页", component: HomeTab, props: { logList: logStore.logList } },
        { name: ANSWER_TAB_NAME2, label: "答题", component: AnswerTab, props: { questionList: questionStore.questionList } },
        { name: "2", label: "设置", component: SettingTab, props: { globalConfig: configStore } },
        { name: "3", label: "教程", component: TutorialTab },
        { name: "4", label: "协议", component: AgreementTab }
      ]);
      return (_ctx, _cache) => {
        const ElTabPane = _Vue.resolveComponent("el-tab-pane");
        const ElTabs = _Vue.resolveComponent("el-tabs");
        return _Vue.openBlock(), _Vue.createElementBlock("div", {
          style: _Vue.normalizeStyle({ width: cardWidth.value }),
          class: "card_content"
        }, [
          _Vue.createVNode(ElTabs, {
            modelValue: _Vue.unref(configStore).menuIndex,
            "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => {
              _Vue.unref(configStore).menuIndex = $event;
            }),
            class: "demo-tabs"
          }, {
            default: _Vue.withCtx(() => [
              (_Vue.openBlock(true), _Vue.createElementBlock(_Vue.Fragment, null, _Vue.renderList(tabs.value, (tab) => (_Vue.openBlock(), _Vue.createBlock(ElTabPane, {
                key: tab.name,
                name: tab.name,
                label: tab.label
              }, {
                default: _Vue.withCtx(() => [
                  (_Vue.openBlock(), _Vue.createBlock(_Vue.resolveDynamicComponent(tab.component), _Vue.mergeProps({ ref_for: true }, tab.props), null, 16))
                ]),
                _: 2
              }, 1032, ["name", "label"]))), 128))
            ]),
            _: 1
          }, 8, ["modelValue"])
        ], 4);
      };
    }
  });
  var ZoomButtons = _Vue.defineComponent({
    name: "ZoomButtons",
    emits: ["toggleZoom"],
    setup(_, { emit }) {
      const toggleZoom = (value) => emit("toggleZoom", value);
      return (_ctx, _cache) => {
        const ElIcon = _Vue.resolveComponent("el-icon");
        return _Vue.openBlock(), _Vue.createElementBlock("div", {
          onMousedown: _cache[2] || (_cache[2] = _Vue.withModifiers(() => {
          }, ["stop"]))
        }, [
          _Vue.createVNode(ElIcon, {
            onClick: _cache[0] || (_cache[0] = () => toggleZoom(true)),
            class: "zoom-icon",
            size: "small"
          }, {
            default: _Vue.withCtx(() => [_Vue.createVNode(MinusIcon)]),
            _: 1
          }),
          _Vue.createVNode(ElIcon, {
            onClick: _cache[1] || (_cache[1] = () => toggleZoom(false)),
            class: "zoom-icon is-spaced",
            size: "small"
          }, {
            default: _Vue.withCtx(() => [_Vue.createVNode(FullScreenIcon)]),
            _: 1
          })
        ], 32);
      };
    }
  });
  var FloatingLayout = _Vue.defineComponent({
    name: "FloatingLayout",
    setup() {
      const isShow = _Vue.ref(false);
      const configStore = useConfigStore();
      const currentPlatformName = _Vue.computed(() => configStore.platformParams[configStore.platformName].name);
      _Vue.watch(configStore, (newVal) => {
        persistConfig(newVal);
      }, { deep: true });
      const isDragging = _Vue.ref(false);
      const offsetX = _Vue.ref(0);
      const offsetY = _Vue.ref(0);
      const moveStyle = _Vue.ref({
        left: configStore.position.x,
        top: configStore.position.y
      });
      const handleVisibleChange = (visible2) => {
        isShow.value = visible2;
      };
      const drag = (event) => {
        if (!isDragging.value)
          return;
        const x = event.clientX - offsetX.value;
        const y = event.clientY - offsetY.value;
        let nextLeft = `${x - WINDOW_EDGE_OFFSET}px`;
        let nextTop = `${y - WINDOW_EDGE_OFFSET}px`;
        if (x < 0)
          nextLeft = "0px";
        if (y < 0)
          nextTop = "0px";
        if (x > window.innerWidth - PANEL_WIDTH)
          nextLeft = `${window.innerWidth - PANEL_WIDTH}px`;
        if (y > window.innerHeight - MINIMIZED_PANEL_HEIGHT)
          nextTop = `${window.innerHeight - MINIMIZED_PANEL_HEIGHT}px`;
        moveStyle.value = { left: nextLeft, top: nextTop };
        configStore.position.x = nextLeft;
        configStore.position.y = nextTop;
      };
      const endDrag = () => {
        isDragging.value = false;
        document.removeEventListener("mousemove", drag);
        document.removeEventListener("mouseup", endDrag);
      };
      const startDrag = (event) => {
        isDragging.value = true;
        const header = event.currentTarget;
        offsetX.value = event.clientX - header.getBoundingClientRect().left;
        offsetY.value = event.clientY - header.getBoundingClientRect().top;
        document.addEventListener("mousemove", drag);
        document.addEventListener("mouseup", endDrag);
      };
      return (_ctx, _cache) => {
        const ElIcon = _Vue.resolveComponent("el-icon");
        const ElTooltip = _Vue.resolveComponent("el-tooltip");
        const ElText = _Vue.resolveComponent("el-text");
        const ElDivider = _Vue.resolveComponent("el-divider");
        const ElCard = _Vue.resolveComponent("el-card");
        return _Vue.withDirectives((_Vue.openBlock(), _Vue.createElementBlock("div", {
          style: _Vue.normalizeStyle(moveStyle.value),
          class: "main-page"
        }, [
          _Vue.withDirectives(_Vue.createElementVNode("div", { class: "overlay" }, null, 512), [[_Vue.vShow, isDragging.value]]),
          _Vue.createVNode(ElCard, {
            "close-on-click-modal": false,
            "lock-scroll": false,
            modal: false,
            "show-close": false,
            "modal-class": "modal"
          }, {
            header: _Vue.withCtx(() => [
              _Vue.createElementVNode("div", {
                class: "card-header",
                onMousedown: startDrag
              }, [
                _Vue.createElementVNode("div", { class: "title" }, [
                  _Vue.createElementVNode("img", {
                    src: icon48_default,
                    alt: "logo",
                    class: "header-logo"
                  }),
                  _Vue.createElementVNode("span", null, _Vue.toDisplayString(currentPlatformName.value), 1),
                  _Vue.createVNode(ElTooltip, {
                    teleported: false,
                    effect: "dark",
                    placement: "top-start",
                    content: "<span>注意事项：<br/>请尽量使用新版课程页面，并在「答题」页配置本地 Magpie 密钥。<br/></span>",
                    "raw-content": ""
                  }, {
                    default: _Vue.withCtx(() => [
                      _Vue.createVNode(ElIcon, { class: "warning-icon", size: "small" }, {
                        default: _Vue.withCtx(() => [_Vue.createVNode(WarningIcon)]),
                        _: 1
                      })
                    ]),
                    _: 1
                  })
                ]),
                _Vue.createVNode(ZoomButtons, {
                  onToggleZoom: _cache[0] || (_cache[0] = ($event) => {
                    _Vue.unref(configStore).isMinus = $event;
                  })
                })
              ], 32)
            ]),
            default: _Vue.withCtx(() => [
              _Vue.withDirectives(_Vue.createVNode(ContentTabs, { onCustomEvent: handleVisibleChange }, null, 512), [
                [_Vue.vShow, !_Vue.unref(configStore).isMinus]
              ]),
              _Vue.withDirectives(_Vue.createElementVNode("div", { class: "minus" }, [
                _Vue.createVNode(ElText, { type: "info", size: "small" }, {
                  default: _Vue.withCtx(() => [_Vue.createTextVNode("已最小化，点击上方按钮恢复")]),
                  _: 1
                }),
                _Vue.createVNode(ElDivider, { class: "compact-divider", "border-style": "dashed" })
              ], 512), [[_Vue.vShow, _Vue.unref(configStore).isMinus]])
            ]),
            _: 1
          })
        ], 4)), [[_Vue.vShow, isShow.value]]);
      };
    }
  });
  var App = _Vue.defineComponent({
    name: "App",
    setup() {
      const platformMatchers = [
        { keyword: "chaoxing", platformName: "cx" },
        { keyword: "zhihuishu", platformName: "zhs" }
      ];
      const configStore = useConfigStore();
      const matchedPlatform = platformMatchers.find(({ keyword }) => window.location.href.includes(keyword));
      if (matchedPlatform) {
        configStore.platformName = matchedPlatform.platformName;
      }
      return () => (_Vue.openBlock(), _Vue.createBlock(FloatingLayout));
    }
  });

  // src/main.js
  var BOOTSTRAP_INTERVAL = 100;
  var COMPLETE_READY_STATE = "complete";
  var ELEMENT_PLUS_STYLE_RESOURCE = "ElementPlusStyle";
  var currentUrl = _unsafeWindow.location.href;
  if (currentUrl.includes("zhihuishu.com")) {
    hookWebpack();
    hookError();
  }
  var createStyleSheet = (cssText) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(cssText);
    return sheet;
  };
  var createShadowMountNode = () => {
    const shadowHost = document.createElement("div");
    const mountNode = document.createElement("div");
    const shadowRoot = shadowHost.attachShadow({ mode: "closed" });
    document.body.append(shadowHost);
    shadowRoot.appendChild(mountNode);
    shadowRoot.adoptedStyleSheets = [
      createStyleSheet(_GM_getResourceText?.(ELEMENT_PLUS_STYLE_RESOURCE) ?? ""),
      createStyleSheet(layout_default)
    ];
    return mountNode;
  };
  var mountApp = () => {
    const app = _Vue.createApp(App);
    const piniaInstance = _Pinia.createPinia();
    app.use(piniaInstance);
    app.use(_ElementPlus);
    app.mount(createShadowMountNode());
    onExternalConfigChange((serialized) => {
      try {
        const next = JSON.parse(serialized);
        const nextApi = next?.queryApis?.[0];
        if (!nextApi)
          return;
        const store = useConfigStore(piniaInstance);
        const currentApi = store.queryApis?.[0];
        if (!currentApi)
          return;
        if (typeof nextApi.url === "string" && currentApi.url !== nextApi.url)
          currentApi.url = nextApi.url;
        if (typeof nextApi.token === "string" && currentApi.token !== nextApi.token)
          currentApi.token = nextApi.token;
        if (typeof nextApi.model === "string" && currentApi.model !== nextApi.model)
          currentApi.model = nextApi.model;
        if (typeof nextApi.enableVision === "boolean" && currentApi.enableVision !== nextApi.enableVision)
          currentApi.enableVision = nextApi.enableVision;
      } catch {
      }
    });
  };
  var waitForDocumentComplete = () => new Promise((resolve) => {
    if (document.readyState === COMPLETE_READY_STATE)
      return resolve();
    const timer = setInterval(() => {
      if (document.readyState !== COMPLETE_READY_STATE)
        return;
      clearInterval(timer);
      resolve();
    }, BOOTSTRAP_INTERVAL);
  });
  Promise.all([waitForDocumentComplete(), whenStorageReady()]).then(mountApp);
})();
