import { ElementPlus, pinia, vue } from "./globals.js";
import { _GM_getResourceText, _unsafeWindow, onExternalConfigChange, whenStorageReady } from "./gm/index.js";
import { hookError, hookWebpack } from "./platforms/zhihuishu/hooks.js";
import { useConfigStore } from "./stores/config.js";
import layoutCss from "./styles/layout.css";
import { App } from "./ui/MainPanel.js";

const BOOTSTRAP_INTERVAL = 100;
const COMPLETE_READY_STATE = "complete";
const ELEMENT_PLUS_STYLE_RESOURCE = "ElementPlusStyle";

const currentUrl = _unsafeWindow.location.href;
if (currentUrl.includes("zhihuishu.com")) {
  hookWebpack();
  hookError();
}

const createStyleSheet = (cssText) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cssText);
  return sheet;
};

const createShadowMountNode = () => {
  const shadowHost = document.createElement("div");
  const mountNode = document.createElement("div");
  const shadowRoot = shadowHost.attachShadow({ mode: "closed" });
  document.body.append(shadowHost);
  shadowRoot.appendChild(mountNode);
  shadowRoot.adoptedStyleSheets = [
    createStyleSheet(_GM_getResourceText?.(ELEMENT_PLUS_STYLE_RESOURCE) ?? ""),
    createStyleSheet(layoutCss)
  ];
  return mountNode;
};

const mountApp = () => {
  const app = vue.createApp(App);
  const piniaInstance = pinia.createPinia();
  app.use(piniaInstance);
  app.use(ElementPlus);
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

const waitForDocumentComplete = () => new Promise((resolve) => {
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
