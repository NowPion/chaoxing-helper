(()=>{var T="cx-helper-dock-host",k="ui_dock_minimized",N="ui_dock_fab_pos",B="cx-helper-dock";var P=`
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
    height: 500px;
    max-height: calc(100vh - 16px);
    border: 0;
    background: #f5f7f4;
  }

  .dock-fab {
    position: fixed;
    top: 8px;
    right: 8px;
    pointer-events: auto;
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
`,F=p=>{let u=Math.max(8,window.innerWidth-46-8),m=Math.max(8,window.innerHeight-46-8);return{x:Math.round(Math.min(u,Math.max(8,Number(p.x)||8))),y:Math.round(Math.min(m,Math.max(8,Number(p.y)||8)))}},G=p=>p&&typeof p=="object"&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y));function H({isContextValid:p}){if(window!==window.top)return{toggle:()=>{},expand:()=>{},updateState:()=>{},syncStorageChange:()=>{},destroy:()=>{}};let u=null,m=null,c=null,n=null,h=null,i=null,d=!1,s=null,x=500,g=!1,M="",I=()=>{if(!c)return;let t=Math.max(260,window.innerHeight-16),r=Math.min(Math.max(x,260),t);c.style.height=`${r}px`},a=()=>{if(!n)return;if(!s){n.style.left="",n.style.top="8px",n.style.right="8px";return}let t=F(s);s=t,n.style.left=`${t.x}px`,n.style.top=`${t.y}px`,n.style.right="auto"},e=()=>{if(!(!s||!p()))try{chrome.storage.local.set({[N]:s})}catch{}},o=()=>{if(!(!m||!n))if(m.hidden=d,n.hidden=!d,d)a();else{I();try{c?.contentWindow?.postMessage({source:B,type:"measure"},M||"*")}catch{}}},f=(t,r=!0)=>{if(d=!!t,o(),r&&p())try{chrome.storage.local.set({[k]:d})}catch{}},y=t=>{if(g||!c||t.source!==c.contentWindow||M&&t.origin!==M)return;let r=t.data;!r||r.source!==B||(r.type==="minimize"?f(!0,!0):r.type==="resize"&&Number.isFinite(Number(r.height))&&(x=Math.ceil(Number(r.height)),I()))},S=()=>{d?s&&a():I()},O=t=>{let r=null,w=0,A=0,b=0,R=0,E=!1,_=!1,D=l=>{if(!(r===null||l&&l.pointerId!==r)){try{t.releasePointerCapture(r)}catch{}r=null,t.classList.remove("is-dragging"),E&&(_=!0,e(),setTimeout(()=>{_=!1},0))}};t.addEventListener("pointerdown",l=>{if(l.button!==0&&l.pointerType==="mouse")return;let v=t.getBoundingClientRect();r=l.pointerId,w=l.clientX,A=l.clientY,b=v.left,R=v.top,E=!1;try{t.setPointerCapture(l.pointerId)}catch{}}),t.addEventListener("pointermove",l=>{if(r===null||l.pointerId!==r)return;let v=l.clientX-w,L=l.clientY-A;if(!E){if(Math.hypot(v,L)<4)return;E=!0,t.classList.add("is-dragging")}s=F({x:b+v,y:R+L}),a()}),t.addEventListener("pointerup",D),t.addEventListener("pointercancel",D),t.addEventListener("click",l=>{if(_){l.preventDefault(),l.stopPropagation(),_=!1;return}f(!1,!0)})},C=()=>{if(g||u||!p())return;let t=document.documentElement;if(!t)return;let r=document.getElementById(T);r&&r.remove();let w,A;try{w=chrome.runtime.getURL("popup.html?mode=dock"),A=chrome.runtime.getURL("icons/icon48.png"),M=new URL(w).origin}catch{return}u=document.createElement("div"),u.id=T,u.style.cssText="position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;margin:0!important;padding:0!important;pointer-events:none!important;";let b=u.attachShadow({mode:"closed"}),R=document.createElement("style");R.textContent=P,m=document.createElement("div"),m.className="dock-panel",c=document.createElement("iframe"),c.className="dock-frame",c.src=w,c.title="chaoxing-helper",m.appendChild(c),n=document.createElement("button"),n.type="button",n.className="dock-fab",n.title="点击展开，按住可拖动位置",n.setAttribute("aria-label","展开或拖动 chaoxing-helper"),n.hidden=!0;let E=document.createElement("img");E.src=A,E.alt="chaoxing-helper",E.draggable=!1,h=document.createElement("span"),h.className="fab-dot",i=document.createElement("span"),i.className="fab-badge",i.hidden=!0,n.appendChild(E),n.appendChild(h),n.appendChild(i),O(n),b.appendChild(R),b.appendChild(m),b.appendChild(n),t.appendChild(u),o();try{chrome.storage.local.get([k,N],_=>{g||!p()||chrome.runtime.lastError||(G(_?.[N])&&(s=F(_[N]),a()),typeof _?.[k]=="boolean"&&(d=_[k],o()))})}catch{}};return window.addEventListener("message",y),window.addEventListener("resize",S),document.readyState==="loading"?document.addEventListener("DOMContentLoaded",C,{once:!0}):C(),{toggle(){g||(u||C(),f(!d,!0))},expand(){g||(u||C(),f(!1,!0))},updateState(t){if(g||!h||!i)return;if(!t){h.className="fab-dot",i.hidden=!0;return}let r=Array.isArray(t.questions)?t.questions:[],w=r.filter(b=>b.answerStatus==="error").length,A=r.filter(b=>b.answerStatus==="success").length;w>0?(h.className="fab-dot is-error",i.className="fab-badge is-error",i.textContent=`!${w}`,i.hidden=!1):A>0?(h.className="fab-dot is-active",i.className="fab-badge",i.textContent=String(A),i.hidden=!1):(h.className="fab-dot is-active",i.hidden=!0)},syncStorageChange(t){if(!g){if(Object.prototype.hasOwnProperty.call(t,N)){let r=t[N].newValue;G(r)&&(s=F(r),a())}if(Object.prototype.hasOwnProperty.call(t,k)){let r=!!t[k].newValue;r!==d&&(d=r,o())}}},destroy(){g||(g=!0,window.removeEventListener("message",y),window.removeEventListener("resize",S),u&&(u.remove(),u=null),m=null,c=null,n=null,h=null,i=null)}}}(()=>{if(window.__CX_HELPER_BRIDGE_READY__)return;window.__CX_HELPER_BRIDGE_READY__=!0;let p="cx-helper:to-bridge",u="cx-helper:to-main",m=["config","globalConfig","local_ai_answer_cache_v1"],c=new Map,n=0,h=!1,i=null,d=()=>{if(h)return!1;try{return!!chrome?.runtime?.id}catch{return!1}},s=()=>{h||(h=!0,window.removeEventListener(p,I),c.clear(),i?.destroy())};i=H({isContextValid:d});let x=a=>{window.dispatchEvent(new CustomEvent(u,{detail:a}))},g=()=>{if(!d())return s();try{chrome.storage.local.get(m,a=>{!d()||chrome.runtime.lastError||x({type:"storage-init",items:a||{}})})}catch{s()}},M=(a,e,o)=>{if(!d()){s(),o?.("扩展已重新加载，请刷新当前课程页面");return}try{chrome.runtime.sendMessage(a,f=>{if(!d()){s(),o?.("扩展已重新加载，请刷新当前课程页面");return}if(chrome.runtime.lastError){o?.(chrome.runtime.lastError.message);return}e?.(f)})}catch{s(),o?.("扩展已重新加载，请刷新当前课程页面")}};try{chrome.storage.onChanged.addListener((a,e)=>{if(!d())return s();if(e!=="local")return;let o={},f=!1;for(let y of m)Object.prototype.hasOwnProperty.call(a,y)&&(o[y]=a[y].newValue,f=!0);f&&x({type:"storage-sync",items:o}),i?.syncStorageChange(a)}),chrome.runtime.onMessage.addListener((a,e,o)=>{if(!d())return s(),!1;if(a?.type==="toggle-dock"&&window===window.top)return i?.toggle(),o({ok:!0}),!1;if(a?.type==="expand-dock"&&window===window.top)return i?.expand(),o({ok:!0}),!1;if(a?.type==="retry-failed"){let f=`retry_${Date.now()}_${++n}`;return c.set(f,o),x({type:"retry-failed",requestId:f}),setTimeout(()=>{let y=c.get(f);if(y){c.delete(f);try{y({total:0,succeeded:0,timedOut:!0})}catch{}}},12e4),!0}return!1})}catch{s();return}function I(a){let e=a?.detail;if(!(!e||typeof e!="object")){if(!d()){s(),e.type==="http-request"&&x({type:"http-response",id:e.id,outcome:"error",error:"扩展已重新加载，请刷新当前课程页面"});return}if(e.type==="storage-init-request"){g();return}if(e.type==="storage-set"){if(typeof e.key=="string")try{chrome.storage.local.set({[e.key]:e.value})}catch{s()}return}if(e.type==="tab-state-update"){i?.updateState(e.state),M({type:"tab-state-update",state:e.state});return}if(e.type==="retry-failed-result"){let o=c.get(e.requestId);if(o){c.delete(e.requestId);try{o({total:e.total||0,succeeded:e.succeeded||0})}catch{}}return}if(e.type==="http-request"){M({type:"http-request",id:e.id,url:e.url,method:e.method,headers:e.headers,data:e.data,timeout:e.timeout,responseType:e.responseType},o=>{x({type:"http-response",id:e.id,...o||{outcome:"error",error:"Empty response from background worker"}})},o=>{x({type:"http-response",id:e.id,outcome:"error",error:o})});return}e.type==="http-abort"&&M({type:"http-abort",id:e.id})}}window.addEventListener(p,I),g()})();})();
