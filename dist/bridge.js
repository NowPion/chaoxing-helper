(()=>{var C="cx-helper-dock-host",w="ui_dock_minimized",S="cx-helper-dock";var T=`
  :host {
    all: initial;
    position: fixed !important;
    top: 14px !important;
    right: 14px !important;
    z-index: 2147483647 !important;
    display: block !important;
    pointer-events: none !important;
    font-family: "PingFang SC", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }

  .dock-panel {
    pointer-events: auto;
    width: 400px;
    max-width: calc(100vw - 28px);
    max-height: calc(100vh - 28px);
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
    max-height: calc(100vh - 28px);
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
`;function N({isContextValid:x}){if(window!==window.top)return{updateState:()=>{},syncStorageChange:()=>{},destroy:()=>{}};let f=null,h=null,a=null,s=null,l=null,r=null,i=!1,p=500,c=!1,m="",g=()=>{if(!a)return;let t=Math.max(260,window.innerHeight-28),n=Math.min(Math.max(p,260),t);a.style.height=`${n}px`},b=()=>{if(!(!h||!s)&&(h.hidden=i,s.hidden=!i,!i)){g();try{a?.contentWindow?.postMessage({source:S,type:"measure"},m||"*")}catch{}}},d=(t,n=!0)=>{if(i=!!t,b(),n&&x())try{chrome.storage.local.set({[w]:i})}catch{}},e=t=>{if(c||!a||t.source!==a.contentWindow||m&&t.origin!==m)return;let n=t.data;!n||n.source!==S||(n.type==="minimize"?d(!0,!0):n.type==="resize"&&Number.isFinite(Number(n.height))&&(p=Math.ceil(Number(n.height)),g()))},o=()=>{i||g()},u=()=>{if(c||f||!x())return;let t=document.documentElement;if(!t)return;let n=document.getElementById(C);n&&n.remove();let E,k;try{E=chrome.runtime.getURL("popup.html?mode=dock"),k=chrome.runtime.getURL("icons/icon48.png"),m=new URL(E).origin}catch{return}f=document.createElement("div"),f.id=C;let y=f.attachShadow({mode:"closed"}),v=document.createElement("style");v.textContent=T,h=document.createElement("div"),h.className="dock-panel",a=document.createElement("iframe"),a.className="dock-frame",a.src=E,a.title="chaoxing-helper",h.appendChild(a),s=document.createElement("button"),s.type="button",s.className="dock-fab",s.title="点击展开 chaoxing-helper",s.setAttribute("aria-label","展开 chaoxing-helper"),s.hidden=!0;let _=document.createElement("img");_.src=k,_.alt="chaoxing-helper",_.draggable=!1,l=document.createElement("span"),l.className="fab-dot",r=document.createElement("span"),r.className="fab-badge",r.hidden=!0,s.appendChild(_),s.appendChild(l),s.appendChild(r),s.addEventListener("click",()=>d(!1,!0)),y.appendChild(v),y.appendChild(h),y.appendChild(s),t.appendChild(f),b();try{chrome.storage.local.get([w],M=>{c||!x()||chrome.runtime.lastError||typeof M?.[w]=="boolean"&&(i=M[w],b())})}catch{}};return window.addEventListener("message",e),window.addEventListener("resize",o),document.readyState==="loading"?document.addEventListener("DOMContentLoaded",u,{once:!0}):u(),{updateState(t){if(c||!l||!r)return;if(!t){l.className="fab-dot",r.hidden=!0;return}let n=Array.isArray(t.questions)?t.questions:[],E=n.filter(y=>y.answerStatus==="error").length,k=n.filter(y=>y.answerStatus==="success").length;E>0?(l.className="fab-dot is-error",r.className="fab-badge is-error",r.textContent=`!${E}`,r.hidden=!1):k>0?(l.className="fab-dot is-active",r.className="fab-badge",r.textContent=String(k),r.hidden=!1):(l.className="fab-dot is-active",r.hidden=!0)},syncStorageChange(t){if(!c&&Object.prototype.hasOwnProperty.call(t,w)){let n=!!t[w].newValue;n!==i&&(i=n,b())}},destroy(){c||(c=!0,window.removeEventListener("message",e),window.removeEventListener("resize",o),f&&(f.remove(),f=null),h=null,a=null,s=null,l=null,r=null)}}}(()=>{let x="cx-helper:to-bridge",f="cx-helper:to-main",h=["config","globalConfig","local_ai_answer_cache_v1"],a=new Map,s=0,l=!1,r=null,i=()=>{if(l)return!1;try{return!!chrome?.runtime?.id}catch{return!1}},p=()=>{l||(l=!0,window.removeEventListener(x,b),a.clear(),r?.destroy())};r=N({isContextValid:i});let c=d=>{window.dispatchEvent(new CustomEvent(f,{detail:d}))},m=()=>{if(!i())return p();try{chrome.storage.local.get(h,d=>{!i()||chrome.runtime.lastError||c({type:"storage-init",items:d||{}})})}catch{p()}},g=(d,e,o)=>{if(!i()){p(),o?.("扩展已重新加载，请刷新当前课程页面");return}try{chrome.runtime.sendMessage(d,u=>{if(!i()){p(),o?.("扩展已重新加载，请刷新当前课程页面");return}if(chrome.runtime.lastError){o?.(chrome.runtime.lastError.message);return}e?.(u)})}catch{p(),o?.("扩展已重新加载，请刷新当前课程页面")}};try{chrome.storage.onChanged.addListener((d,e)=>{if(!i())return p();if(e!=="local")return;let o={},u=!1;for(let t of h)Object.prototype.hasOwnProperty.call(d,t)&&(o[t]=d[t].newValue,u=!0);u&&c({type:"storage-sync",items:o}),r?.syncStorageChange(d)}),chrome.runtime.onMessage.addListener((d,e,o)=>{if(!i())return p(),!1;if(d?.type==="retry-failed"){let u=`retry_${Date.now()}_${++s}`;return a.set(u,o),c({type:"retry-failed",requestId:u}),setTimeout(()=>{let t=a.get(u);if(t){a.delete(u);try{t({total:0,succeeded:0,timedOut:!0})}catch{}}},12e4),!0}return!1})}catch{p();return}function b(d){let e=d?.detail;if(!(!e||typeof e!="object")){if(!i()){p(),e.type==="http-request"&&c({type:"http-response",id:e.id,outcome:"error",error:"扩展已重新加载，请刷新当前课程页面"});return}if(e.type==="storage-init-request"){m();return}if(e.type==="storage-set"){if(typeof e.key=="string")try{chrome.storage.local.set({[e.key]:e.value})}catch{p()}return}if(e.type==="tab-state-update"){r?.updateState(e.state),g({type:"tab-state-update",state:e.state});return}if(e.type==="retry-failed-result"){let o=a.get(e.requestId);if(o){a.delete(e.requestId);try{o({total:e.total||0,succeeded:e.succeeded||0})}catch{}}return}if(e.type==="http-request"){g({type:"http-request",id:e.id,url:e.url,method:e.method,headers:e.headers,data:e.data,timeout:e.timeout,responseType:e.responseType},o=>{c({type:"http-response",id:e.id,...o||{outcome:"error",error:"Empty response from background worker"}})},o=>{c({type:"http-response",id:e.id,outcome:"error",error:o})});return}e.type==="http-abort"&&g({type:"http-abort",id:e.id})}}window.addEventListener(x,b),m()})();})();
