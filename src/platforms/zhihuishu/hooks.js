import { _unsafeWindow } from "../../gm/index.js";

export const hookWebpack = () => {
  const originCall = _unsafeWindow.Function.prototype.call;
  let hooked = false;
  _unsafeWindow.Function.prototype.call = function (...args) {
    const result = originCall.apply(this, args);
    if (!hooked && args[0]?.a?.version === "2.5.0") {
      hooked = true;
      _unsafeWindow.Function.prototype.call = originCall;
      const install = args[1].exports.a.install;
      args[1].exports.a.install = function (...installArgs) {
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

export const hookError = () => {
  const oldset = _unsafeWindow.setInterval;
  const oldout = _unsafeWindow.setTimeout;
  _unsafeWindow.setInterval = function (...args) {
    const err = new Error();
    if (err.stack && err.stack.includes("checkoutNotTrustScript")) {
      return -1;
    }
    return oldset.call(this, ...args);
  };
  _unsafeWindow.setTimeout = function (...args) {
    const err = new Error();
    if (err.stack && err.stack.includes("checkoutNotTrustScript")) {
      return -1;
    }
    return oldout.call(this, ...args);
  };
};

export class XMLHttpRequestInterceptor {
  constructor(urlList, callback) {
    this.originalOpen = XMLHttpRequest.prototype.open;
    this.callback = callback;
    this.intercept(urlList);
  }

  intercept(urlList) {
    const self = this;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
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
}
