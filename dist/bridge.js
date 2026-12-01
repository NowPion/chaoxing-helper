(()=>{var M="cx-helper-dock-host",w="ui_dock_minimized",S="cx-helper-dock";var I=`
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
    height: 500px;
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
`;function R({isContextValid:y}){if(window!==window.top)return{toggle:()=>{},expand:()=>{},updateState:()=>{},syncStorageChange:()=>{},destroy:()=>{}};let p=null,h=null,s=null,d=null,u=null,r=null,a=!1,f=500,c=!1,m="",g=()=>{if(!s)return;let t=Math.max(260,window.innerHeight-16),i=Math.min(Math.max(f,260),t);s.style.height=`${i}px`},b=()=>{if(!(!h||!d)&&(h.hidden=a,d.hidden=!a,!a)){g();try{s?.contentWindow?.postMessage({source:S,type:"measure"},m||"*")}catch{}}},n=(t,i=!0)=>{if(a=!!t,b(),i&&y())try{chrome.storage.local.set({[w]:a})}catch{}},e=t=>{if(c||!s||t.source!==s.contentWindow||m&&t.origin!==m)return;let i=t.data;!i||i.source!==S||(i.type==="minimize"?n(!0,!0):i.type==="resize"&&Number.isFinite(Number(i.height))&&(f=Math.ceil(Number(i.height)),g()))},o=()=>{a||g()},l=()=>{if(c||p||!y())return;let t=document.documentElement;if(!t)return;let i=document.getElementById(M);i&&i.remove();let E,_;try{E=chrome.runtime.getURL("popup.html?mode=dock"),_=chrome.runtime.getURL("icons/icon48.png"),m=new URL(E).origin}catch{return}p=document.createElement("div"),p.id=M,p.style.cssText="position:fixed!important;top:8px!important;right:8px!important;z-index:2147483647!important;display:block!important;width:auto!important;height:auto!important;margin:0!important;padding:0!important;pointer-events:none!important;";let x=p.attachShadow({mode:"closed"}),v=document.createElement("style");v.textContent=I,h=document.createElement("div"),h.className="dock-panel",s=document.createElement("iframe"),s.className="dock-frame",s.src=E,s.title="chaoxing-helper",h.appendChild(s),d=document.createElement("button"),d.type="button",d.className="dock-fab",d.title="点击展开 chaoxing-helper",d.setAttribute("aria-label","展开 chaoxing-helper"),d.hidden=!0;let k=document.createElement("img");k.src=_,k.alt="chaoxing-helper",k.draggable=!1,u=document.createElement("span"),u.className="fab-dot",r=document.createElement("span"),r.className="fab-badge",r.hidden=!0,d.appendChild(k),d.appendChild(u),d.appendChild(r),d.addEventListener("click",()=>n(!1,!0)),x.appendChild(v),x.appendChild(h),x.appendChild(d),t.appendChild(p),b();try{chrome.storage.local.get([w],C=>{c||!y()||chrome.runtime.lastError||typeof C?.[w]=="boolean"&&(a=C[w],b())})}catch{}};return window.addEventListener("message",e),window.addEventListener("resize",o),document.readyState==="loading"?document.addEventListener("DOMContentLoaded",l,{once:!0}):l(),{toggle(){c||(p||l(),n(!a,!0))},expand(){c||(p||l(),n(!1,!0))},updateState(t){if(c||!u||!r)return;if(!t){u.className="fab-dot",r.hidden=!0;return}let i=Array.isArray(t.questions)?t.questions:[],E=i.filter(x=>x.answerStatus==="error").length,_=i.filter(x=>x.answerStatus==="success").length;E>0?(u.className="fab-dot is-error",r.className="fab-badge is-error",r.textContent=`!${E}`,r.hidden=!1):_>0?(u.className="fab-dot is-active",r.className="fab-badge",r.textContent=String(_),r.hidden=!1):(u.className="fab-dot is-active",r.hidden=!0)},syncStorageChange(t){if(!c&&Object.prototype.hasOwnProperty.call(t,w)){let i=!!t[w].newValue;i!==a&&(a=i,b())}},destroy(){c||(c=!0,window.removeEventListener("message",e),window.removeEventListener("resize",o),p&&(p.remove(),p=null),h=null,s=null,d=null,u=null,r=null)}}}(()=>{if(window.__CX_HELPER_BRIDGE_READY__)return;window.__CX_HELPER_BRIDGE_READY__=!0;let y="cx-helper:to-bridge",p="cx-helper:to-main",h=["config","globalConfig","local_ai_answer_cache_v1"],s=new Map,d=0,u=!1,r=null,a=()=>{if(u)return!1;try{return!!chrome?.runtime?.id}catch{return!1}},f=()=>{u||(u=!0,window.removeEventListener(y,b),s.clear(),r?.destroy())};r=R({isContextValid:a});let c=n=>{window.dispatchEvent(new CustomEvent(p,{detail:n}))},m=()=>{if(!a())return f();try{chrome.storage.local.get(h,n=>{!a()||chrome.runtime.lastError||c({type:"storage-init",items:n||{}})})}catch{f()}},g=(n,e,o)=>{if(!a()){f(),o?.("扩展已重新加载，请刷新当前课程页面");return}try{chrome.runtime.sendMessage(n,l=>{if(!a()){f(),o?.("扩展已重新加载，请刷新当前课程页面");return}if(chrome.runtime.lastError){o?.(chrome.runtime.lastError.message);return}e?.(l)})}catch{f(),o?.("扩展已重新加载，请刷新当前课程页面")}};try{chrome.storage.onChanged.addListener((n,e)=>{if(!a())return f();if(e!=="local")return;let o={},l=!1;for(let t of h)Object.prototype.hasOwnProperty.call(n,t)&&(o[t]=n[t].newValue,l=!0);l&&c({type:"storage-sync",items:o}),r?.syncStorageChange(n)}),chrome.runtime.onMessage.addListener((n,e,o)=>{if(!a())return f(),!1;if(n?.type==="toggle-dock"&&window===window.top)return r?.toggle(),o({ok:!0}),!1;if(n?.type==="expand-dock"&&window===window.top)return r?.expand(),o({ok:!0}),!1;if(n?.type==="retry-failed"){let l=`retry_${Date.now()}_${++d}`;return s.set(l,o),c({type:"retry-failed",requestId:l}),setTimeout(()=>{let t=s.get(l);if(t){s.delete(l);try{t({total:0,succeeded:0,timedOut:!0})}catch{}}},12e4),!0}return!1})}catch{f();return}function b(n){let e=n?.detail;if(!(!e||typeof e!="object")){if(!a()){f(),e.type==="http-request"&&c({type:"http-response",id:e.id,outcome:"error",error:"扩展已重新加载，请刷新当前课程页面"});return}if(e.type==="storage-init-request"){m();return}if(e.type==="storage-set"){if(typeof e.key=="string")try{chrome.storage.local.set({[e.key]:e.value})}catch{f()}return}if(e.type==="tab-state-update"){r?.updateState(e.state),g({type:"tab-state-update",state:e.state});return}if(e.type==="retry-failed-result"){let o=s.get(e.requestId);if(o){s.delete(e.requestId);try{o({total:e.total||0,succeeded:e.succeeded||0})}catch{}}return}if(e.type==="http-request"){g({type:"http-request",id:e.id,url:e.url,method:e.method,headers:e.headers,data:e.data,timeout:e.timeout,responseType:e.responseType},o=>{c({type:"http-response",id:e.id,...o||{outcome:"error",error:"Empty response from background worker"}})},o=>{c({type:"http-response",id:e.id,outcome:"error",error:o})});return}e.type==="http-abort"&&g({type:"http-abort",id:e.id})}}window.addEventListener(y,b),m()})();})();
