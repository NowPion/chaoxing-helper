import { ElementPlus, pinia, vue } from "./globals.js";
import { _GM_getResourceText, _unsafeWindow } from "./gm/index.js";
import { hookError, hookWebpack } from "./platforms/zhihuishu/hooks.js";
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
  app.use(pinia.createPinia());
  app.use(ElementPlus);
  app.mount(createShadowMountNode());
};

const timer = setInterval(() => {
  if (document.readyState !== COMPLETE_READY_STATE)
    return;
  clearInterval(timer);
  mountApp();
}, BOOTSTRAP_INTERVAL);
