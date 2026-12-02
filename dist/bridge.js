(()=>{var G="cx-helper-dock-host",k="ui_dock_minimized",v="ui_dock_fab_pos",H="cx-helper-dock";var q=`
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
`,S=p=>{let u=Math.max(8,window.innerWidth-46-8),h=Math.max(8,window.innerHeight-46-8);return{x:Math.round(Math.min(u,Math.max(8,Number(p.x)||8))),y:Math.round(Math.min(h,Math.max(8,Number(p.y)||8)))}},O=p=>p&&typeof p=="object"&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y));function P({isContextValid:p}){if(window!==window.top)return{toggle:()=>{},expand:()=>{},updateState:()=>{},syncStorageChange:()=>{},destroy:()=>{}};let u=null,h=null,a=null,o=null,f=null,i=null,s=!1,d=null,y=500,I=!1,m=!1,M="",c=()=>{if(!a)return;let t=Math.max(260,window.innerHeight-16),r=Math.min(Math.max(y,260),t);a.style.height=`${r}px`},e=()=>{if(!(!I||!a?.contentWindow||!M))try{a.contentWindow.postMessage({source:H,type:"measure"},M)}catch{}},n=()=>{if(!o)return;if(!d){o.style.left="",o.style.top="8px",o.style.right="8px";return}let t=S(d);d=t,o.style.left=`${t.x}px`,o.style.top=`${t.y}px`,o.style.right="auto"},g=()=>{if(!(!d||!p()))try{chrome.storage.local.set({[v]:d})}catch{}},b=()=>{!h||!o||(h.hidden=s,o.hidden=!s,s?n():(c(),e()))},F=(t,r=!0)=>{if(s=!!t,b(),r&&p())try{chrome.storage.local.set({[k]:s})}catch{}},L=t=>{if(m||!a||t.source!==a.contentWindow||M&&t.origin!==M)return;let r=t.data;!r||r.source!==H||(r.type==="minimize"?F(!0,!0):r.type==="resize"&&Number.isFinite(Number(r.height))&&(y=Math.ceil(Number(r.height)),c()))},D=()=>{s?d&&n():c()},z=t=>{let r=null,w=0,A=0,x=0,N=0,E=!1,_=!1,T=l=>{if(!(r===null||l&&l.pointerId!==r)){try{t.releasePointerCapture(r)}catch{}r=null,t.classList.remove("is-dragging"),E&&(_=!0,g(),setTimeout(()=>{_=!1},0))}};t.addEventListener("pointerdown",l=>{if(l.button!==0&&l.pointerType==="mouse")return;let R=t.getBoundingClientRect();r=l.pointerId,w=l.clientX,A=l.clientY,x=R.left,N=R.top,E=!1;try{t.setPointerCapture(l.pointerId)}catch{}}),t.addEventListener("pointermove",l=>{if(r===null||l.pointerId!==r)return;let R=l.clientX-w,B=l.clientY-A;if(!E){if(Math.hypot(R,B)<4)return;E=!0,t.classList.add("is-dragging")}d=S({x:x+R,y:N+B}),n()}),t.addEventListener("pointerup",T),t.addEventListener("pointercancel",T),t.addEventListener("click",l=>{if(_){l.preventDefault(),l.stopPropagation(),_=!1;return}F(!1,!0)})},C=()=>{if(m||u||!p())return;let t=document.documentElement;if(!t)return;let r=document.getElementById(G);r&&r.remove();let w,A;try{w=chrome.runtime.getURL("popup.html?mode=dock"),A=chrome.runtime.getURL("icons/icon48.png"),M=new URL(w).origin}catch{return}u=document.createElement("div"),u.id=G,u.style.cssText="position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;margin:0!important;padding:0!important;pointer-events:none!important;";let x=u.attachShadow({mode:"closed"}),N=document.createElement("style");N.textContent=q,h=document.createElement("div"),h.className="dock-panel",I=!1,a=document.createElement("iframe"),a.className="dock-frame",a.title="chaoxing-helper",a.addEventListener("load",()=>{I=!0,s||e()}),a.src=w,h.appendChild(a),o=document.createElement("button"),o.type="button",o.className="dock-fab",o.title="点击展开，按住可拖动位置",o.setAttribute("aria-label","展开或拖动 chaoxing-helper"),o.hidden=!0;let E=document.createElement("img");E.src=A,E.alt="chaoxing-helper",E.draggable=!1,f=document.createElement("span"),f.className="fab-dot",i=document.createElement("span"),i.className="fab-badge",i.hidden=!0,o.appendChild(E),o.appendChild(f),o.appendChild(i),z(o),x.appendChild(N),x.appendChild(h),x.appendChild(o),t.appendChild(u),b();try{chrome.storage.local.get([k,v],_=>{m||!p()||chrome.runtime.lastError||(O(_?.[v])&&(d=S(_[v]),n()),typeof _?.[k]=="boolean"&&(s=_[k],b()))})}catch{}};return window.addEventListener("message",L),window.addEventListener("resize",D),document.readyState==="loading"?document.addEventListener("DOMContentLoaded",C,{once:!0}):C(),{toggle(){m||(u||C(),F(!s,!0))},expand(){m||(u||C(),F(!1,!0))},updateState(t){if(m||!f||!i)return;if(!t){f.className="fab-dot",i.hidden=!0;return}let r=Array.isArray(t.questions)?t.questions:[],w=r.filter(x=>x.answerStatus==="error").length,A=r.filter(x=>x.answerStatus==="success").length;w>0?(f.className="fab-dot is-error",i.className="fab-badge is-error",i.textContent=`!${w}`,i.hidden=!1):A>0?(f.className="fab-dot is-active",i.className="fab-badge",i.textContent=String(A),i.hidden=!1):(f.className="fab-dot is-active",i.hidden=!0)},syncStorageChange(t){if(!m){if(Object.prototype.hasOwnProperty.call(t,v)){let r=t[v].newValue;O(r)&&(d=S(r),n())}if(Object.prototype.hasOwnProperty.call(t,k)){let r=!!t[k].newValue;r!==s&&(s=r,b())}}},destroy(){m||(m=!0,window.removeEventListener("message",L),window.removeEventListener("resize",D),u&&(u.remove(),u=null),h=null,a=null,o=null,f=null,i=null)}}}(()=>{if(window.__CX_HELPER_BRIDGE_READY__)return;window.__CX_HELPER_BRIDGE_READY__=!0;let p="cx-helper:to-bridge",u="cx-helper:to-main",h=["config","globalConfig","local_ai_answer_cache_v1"],a=new Map,o=0,f=!1,i=null,s=()=>{if(f)return!1;try{return!!chrome?.runtime?.id}catch{return!1}},d=()=>{f||(f=!0,window.removeEventListener(p,M),a.clear(),i?.destroy())};i=P({isContextValid:s});let y=c=>{window.dispatchEvent(new CustomEvent(u,{detail:c}))},I=()=>{if(!s())return d();try{chrome.storage.local.get(h,c=>{!s()||chrome.runtime.lastError||y({type:"storage-init",items:c||{}})})}catch{d()}},m=(c,e,n)=>{if(!s()){d(),n?.("扩展已重新加载，请刷新当前课程页面");return}try{chrome.runtime.sendMessage(c,g=>{if(!s()){d(),n?.("扩展已重新加载，请刷新当前课程页面");return}if(chrome.runtime.lastError){n?.(chrome.runtime.lastError.message);return}e?.(g)})}catch{d(),n?.("扩展已重新加载，请刷新当前课程页面")}};try{chrome.storage.onChanged.addListener((c,e)=>{if(!s())return d();if(e!=="local")return;let n={},g=!1;for(let b of h)Object.prototype.hasOwnProperty.call(c,b)&&(n[b]=c[b].newValue,g=!0);g&&y({type:"storage-sync",items:n}),i?.syncStorageChange(c)}),chrome.runtime.onMessage.addListener((c,e,n)=>{if(!s())return d(),!1;if(c?.type==="toggle-dock"&&window===window.top)return i?.toggle(),n({ok:!0}),!1;if(c?.type==="expand-dock"&&window===window.top)return i?.expand(),n({ok:!0}),!1;if(c?.type==="retry-failed"){let g=`retry_${Date.now()}_${++o}`;return a.set(g,n),y({type:"retry-failed",requestId:g}),setTimeout(()=>{let b=a.get(g);if(b){a.delete(g);try{b({total:0,succeeded:0,timedOut:!0})}catch{}}},12e4),!0}return!1})}catch{d();return}function M(c){let e=c?.detail;if(!(!e||typeof e!="object")){if(!s()){d(),e.type==="http-request"&&y({type:"http-response",id:e.id,outcome:"error",error:"扩展已重新加载，请刷新当前课程页面"});return}if(e.type==="storage-init-request"){I();return}if(e.type==="storage-set"){if(typeof e.key=="string")try{chrome.storage.local.set({[e.key]:e.value})}catch{d()}return}if(e.type==="tab-state-update"){i?.updateState(e.state),m({type:"tab-state-update",state:e.state});return}if(e.type==="retry-failed-result"){let n=a.get(e.requestId);if(n){a.delete(e.requestId);try{n({total:e.total||0,succeeded:e.succeeded||0})}catch{}}return}if(e.type==="http-request"){m({type:"http-request",id:e.id,url:e.url,method:e.method,headers:e.headers,data:e.data,timeout:e.timeout,responseType:e.responseType},n=>{y({type:"http-response",id:e.id,...n||{outcome:"error",error:"Empty response from background worker"}})},n=>{y({type:"http-response",id:e.id,outcome:"error",error:n})});return}e.type==="http-abort"&&m({type:"http-abort",id:e.id})}}window.addEventListener(p,M),I()})();})();
