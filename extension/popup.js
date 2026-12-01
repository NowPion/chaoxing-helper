import { DEFAULT_LOCAL_API_URL, DEFAULT_LOCAL_MODEL, isObject, resolveOpenAiEndpoints } from "../src/ai/endpoints.js";

const CONFIG_KEY = "config";
const LEGACY_CONFIG_KEY = "globalConfig";
const CACHE_KEY = "local_ai_answer_cache_v1";

const urlInput = document.getElementById("apiUrl");
const tokenInput = document.getElementById("apiToken");
const modelInput = document.getElementById("apiModel");
const visionInput = document.getElementById("enableVision");
const toggleTokenBtn = document.getElementById("toggleToken");
const fetchModelsBtn = document.getElementById("fetchModelsBtn");
const testBtn = document.getElementById("testBtn");
const clearCacheBtn = document.getElementById("clearCacheBtn");
const modelChipsEl = document.getElementById("modelChips");
const statusEl = document.getElementById("statusMsg");

let storedFullConfig = null;
let loadedModels = [];

const showStatus = (message, isError = false) => {
  statusEl.hidden = !message;
  statusEl.textContent = message;
  statusEl.className = `status ${isError ? "is-error" : "is-ok"}`;
};

const renderChips = () => {
  if (!loadedModels.length) {
    modelChipsEl.hidden = true;
    modelChipsEl.innerHTML = "";
    return;
  }
  modelChipsEl.hidden = false;
  modelChipsEl.innerHTML = "";
  const currentModel = modelInput.value.trim();
  loadedModels.forEach((modelId) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${currentModel === modelId ? " is-active" : ""}`;
    btn.textContent = modelId;
    btn.addEventListener("click", () => {
      modelInput.value = modelId;
      saveConfig();
      renderChips();
    });
    modelChipsEl.appendChild(btn);
  });
};

const buildMergedConfig = () => {
  const base = isObject(storedFullConfig) ? structuredClone(storedFullConfig) : {};
  const nextApi = {
    name: "Magpie",
    url: urlInput.value.trim() || DEFAULT_LOCAL_API_URL,
    token: tokenInput.value.trim(),
    model: modelInput.value.trim() || DEFAULT_LOCAL_MODEL,
    enableVision: visionInput.checked
  };
  base.queryApis = [nextApi];
  storedFullConfig = base;
  return base;
};

const saveConfig = () => {
  const serialized = JSON.stringify(buildMergedConfig());
  chrome.storage.local.set({
    [CONFIG_KEY]: serialized,
    [LEGACY_CONFIG_KEY]: serialized
  });
};

const refreshCacheCount = () => {
  chrome.storage.local.get([CACHE_KEY], (items) => {
    let count = 0;
    try {
      const parsed = JSON.parse(items?.[CACHE_KEY] || "[]");
      if (Array.isArray(parsed))
        count = parsed.length;
    } catch {
    }
    clearCacheBtn.textContent = `清空缓存 (${count})`;
    clearCacheBtn.disabled = count === 0;
  });
};

const loadInitialState = () => {
  chrome.storage.local.get([CONFIG_KEY, LEGACY_CONFIG_KEY], (items) => {
    const raw = items?.[CONFIG_KEY] || items?.[LEGACY_CONFIG_KEY] || "";
    if (typeof raw === "string" && raw) {
      try {
        storedFullConfig = JSON.parse(raw);
      } catch {
        storedFullConfig = null;
      }
    }
    const api = storedFullConfig?.queryApis?.[0] || {};
    urlInput.value = api.url && !String(api.url).includes("search.tikuhai.com") ? api.url : DEFAULT_LOCAL_API_URL;
    tokenInput.value = api.token || "";
    modelInput.value = api.model || DEFAULT_LOCAL_MODEL;
    visionInput.checked = api.enableVision !== false;
  });
  refreshCacheCount();
};

toggleTokenBtn.addEventListener("click", () => {
  const showing = tokenInput.type === "text";
  tokenInput.type = showing ? "password" : "text";
  toggleTokenBtn.textContent = showing ? "显示" : "隐藏";
});

[urlInput, tokenInput, modelInput].forEach((input) => {
  input.addEventListener("input", () => {
    saveConfig();
    if (input === modelInput && loadedModels.length)
      renderChips();
  });
});

visionInput.addEventListener("change", saveConfig);

fetchModelsBtn.addEventListener("click", async () => {
  saveConfig();
  let modelsUrl;
  try {
    modelsUrl = resolveOpenAiEndpoints(urlInput.value).modelsUrl;
  } catch (error) {
    return showStatus(error instanceof Error ? error.message : "接口地址格式不正确", true);
  }
  fetchModelsBtn.disabled = true;
  showStatus("正在拉取本地 Magpie 模型列表…");
  try {
    const headers = { Accept: "application/json" };
    const key = tokenInput.value.trim();
    if (key)
      headers.Authorization = `Bearer ${key}`;
    const res = await fetch(modelsUrl, { method: "GET", headers });
    const text = await res.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      return showStatus(`模型列表解析失败 (HTTP ${res.status})`, true);
    }
    if (isObject(payload) && isObject(payload.error)) {
      return showStatus(payload.error.message || `鉴权或请求失败 (HTTP ${res.status})`, true);
    }
    const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
    loadedModels = list
      .map((item) => (typeof item === "string" ? item : item?.id))
      .filter((id) => typeof id === "string" && id.trim())
      .sort();
    if (!loadedModels.length) {
      renderChips();
      return showStatus(res.status >= 400 ? `请求失败 (HTTP ${res.status})` : "未获取到可用模型", true);
    }
    const current = modelInput.value.trim();
    if (!current || (current === DEFAULT_LOCAL_MODEL && !loadedModels.includes(DEFAULT_LOCAL_MODEL))) {
      modelInput.value = loadedModels[0];
      saveConfig();
    }
    renderChips();
    showStatus(`已获取 ${loadedModels.length} 个模型，点击下方标签即可切换`);
  } catch {
    showStatus("无法连接本地 Magpie，请确认 Docker 容器已运行且端口正确", true);
  } finally {
    fetchModelsBtn.disabled = false;
  }
});

testBtn.addEventListener("click", async () => {
  saveConfig();
  let chatUrl;
  try {
    chatUrl = resolveOpenAiEndpoints(urlInput.value).chatUrl;
  } catch (error) {
    return showStatus(error instanceof Error ? error.message : "接口地址格式不正确", true);
  }
  testBtn.disabled = true;
  showStatus("正在测试连接…");
  const startedAt = Date.now();
  try {
    const headers = { "Content-Type": "application/json" };
    const key = tokenInput.value.trim();
    if (key)
      headers.Authorization = `Bearer ${key}`;
    const modelName = modelInput.value.trim() || DEFAULT_LOCAL_MODEL;
    const res = await fetch(chatUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: "system", content: '仅输出 JSON：{"ok": true}' },
          { role: "user", content: "ping" }
        ],
        stream: false
      })
    });
    const elapsed = ((Date.now() - startedAt) / 1e3).toFixed(1);
    const payload = await res.json().catch(() => null);
    if (isObject(payload) && isObject(payload.error)) {
      return showStatus(payload.error.message || `测试失败 (HTTP ${res.status})`, true);
    }
    if (!res.ok) {
      return showStatus(`测试失败 (HTTP ${res.status})`, true);
    }
    showStatus(`连接成功！模型 ${payload?.model || modelName} 响应耗时 ${elapsed}s`);
  } catch {
    showStatus("无法连接本地 Magpie，请检查 Docker 与端口配置", true);
  } finally {
    testBtn.disabled = false;
  }
});

clearCacheBtn.addEventListener("click", () => {
  chrome.storage.local.set({ [CACHE_KEY]: "[]" }, () => {
    refreshCacheCount();
    showStatus("已清空本地答案缓存");
  });
});

loadInitialState();
