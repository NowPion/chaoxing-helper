import { DEFAULT_AI_API_URL, DEFAULT_AI_MODEL, isObject, resolveOpenAiEndpoints } from "../src/ai/endpoints.js";
import { createDefaultConfig, migrateConfig } from "../src/stores/config-schema.js";

const CONFIG_KEY = "config";
const LEGACY_CONFIG_KEY = "globalConfig";
const CACHE_KEY = "local_ai_answer_cache_v1";

// Tabs
const tabButtons = Array.from(document.querySelectorAll(".tab"));
const panels = Array.from(document.querySelectorAll(".panel"));
const statusTabCountEl = document.getElementById("statusTabCount");

// AI Tab elements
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

// Status Tab elements
const pagePlatformLabel = document.getElementById("pagePlatformLabel");
const retryFailedBtn = document.getElementById("retryFailedBtn");
const retryStatusMsg = document.getElementById("retryStatusMsg");
const questionListEl = document.getElementById("questionListEl");
const logListEl = document.getElementById("logListEl");

// Settings Tab elements
const cxAutoSubmit = document.getElementById("cxAutoSubmit");
const cxAutoNext = document.getElementById("cxAutoNext");
const cxOnlyAnswer = document.getElementById("cxOnlyAnswer");
const cxVideoQuiz = document.getElementById("cxVideoQuiz");
const cxExamAutoSwitch = document.getElementById("cxExamAutoSwitch");
const zhsAutoSwitch = document.getElementById("zhsAutoSwitch");
const paramInterval = document.getElementById("paramInterval");
const paramSubmitRate = document.getElementById("paramSubmitRate");
const paramSimilarity = document.getElementById("paramSimilarity");

let fullConfig = createDefaultConfig();
let loadedModels = [];
let activeTabId = null;

const setActiveTab = (name) => {
  tabButtons.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.tab === name));
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
};

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
});

const showStatus = (el, message, isError = false) => {
  el.hidden = !message;
  el.textContent = message;
  el.className = `status ${isError ? "is-error" : "is-ok"}`;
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

const syncConfigFromInputs = () => {
  fullConfig.queryApis[0] = {
    name: "AI",
    url: urlInput.value.trim() || DEFAULT_AI_API_URL,
    token: tokenInput.value.trim(),
    model: modelInput.value.trim() || DEFAULT_AI_MODEL,
    enableVision: visionInput.checked
  };
  fullConfig.platformParams.cx.parts[0].params[0].value = cxAutoSubmit.checked;
  fullConfig.platformParams.cx.parts[0].params[1].value = cxAutoNext.checked;
  fullConfig.platformParams.cx.parts[0].params[2].value = cxOnlyAnswer.checked;
  fullConfig.platformParams.cx.parts[0].params[3].value = cxVideoQuiz.checked;
  fullConfig.platformParams.cx.parts[1].params[0].value = cxExamAutoSwitch.checked;
  fullConfig.platformParams.zhs.parts[0].params[0].value = zhsAutoSwitch.checked;

  const interval = Math.max(1, Number(paramInterval.value) || 3);
  const submitRate = Math.min(100, Math.max(0, Number(paramSubmitRate.value) || 85));
  const similarity = Math.min(100, Math.max(0, Number(paramSimilarity.value) || 85));
  fullConfig.otherParams.params[0].value = interval;
  fullConfig.otherParams.params[1].value = submitRate;
  fullConfig.otherParams.params[2].value = similarity;
};

const applyConfigToInputs = () => {
  const api = fullConfig.queryApis[0] || {};
  urlInput.value = api.url || DEFAULT_AI_API_URL;
  tokenInput.value = api.token || "";
  modelInput.value = api.model || DEFAULT_AI_MODEL;
  visionInput.checked = api.enableVision !== false;

  cxAutoSubmit.checked = Boolean(fullConfig.platformParams.cx.parts[0].params[0].value);
  cxAutoNext.checked = Boolean(fullConfig.platformParams.cx.parts[0].params[1].value);
  cxOnlyAnswer.checked = Boolean(fullConfig.platformParams.cx.parts[0].params[2].value);
  cxVideoQuiz.checked = fullConfig.platformParams.cx.parts[0].params[3].value !== false;
  cxExamAutoSwitch.checked = Boolean(fullConfig.platformParams.cx.parts[1].params[0].value);
  zhsAutoSwitch.checked = fullConfig.platformParams.zhs.parts[0].params[0].value !== false;

  paramInterval.value = String(fullConfig.otherParams.params[0].value ?? 3);
  paramSubmitRate.value = String(fullConfig.otherParams.params[1].value ?? 85);
  paramSimilarity.value = String(fullConfig.otherParams.params[2].value ?? 85);
};

const saveConfig = () => {
  syncConfigFromInputs();
  const serialized = JSON.stringify(fullConfig);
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

const renderTabState = (state) => {
  if (!state) {
    pagePlatformLabel.textContent = "当前标签页未检测到课程任务";
    statusTabCountEl.hidden = true;
    retryFailedBtn.disabled = true;
    retryFailedBtn.textContent = "重试失败题";
    questionListEl.innerHTML = '<div class="empty-tip">进入超星 / 智慧树课程页后将自动显示作答状态</div>';
    logListEl.innerHTML = '<div class="empty-tip">暂无日志</div>';
    return;
  }

  const questions = Array.isArray(state.questions) ? state.questions : [];
  const logs = Array.isArray(state.logs) ? state.logs : [];
  const failedCount = questions.filter((q) => q.answerStatus === "error").length;
  const successCount = questions.filter((q) => q.answerStatus === "success").length;

  pagePlatformLabel.textContent = `${state.platformLabel || "网课助手"} · 已答 ${successCount}/${questions.length}`;
  if (questions.length > 0) {
    statusTabCountEl.hidden = false;
    statusTabCountEl.textContent = failedCount > 0 ? `!${failedCount}` : String(questions.length);
    statusTabCountEl.classList.toggle("has-error", failedCount > 0);
  } else {
    statusTabCountEl.hidden = true;
  }

  retryFailedBtn.disabled = failedCount === 0;
  retryFailedBtn.textContent = failedCount > 0 ? `重试失败题 (${failedCount})` : "重试失败题";

  if (!questions.length) {
    questionListEl.innerHTML = '<div class="empty-tip">当前页面暂无题目</div>';
  } else {
    questionListEl.innerHTML = "";
    questions.forEach((q, idx) => {
      const item = document.createElement("div");
      item.className = "q-item";

      const stem = document.createElement("div");
      stem.className = "q-stem";
      stem.textContent = `${idx + 1}. ${q.title || "(无题干)"}`;

      const ans = document.createElement("div");
      const st = q.answerStatus || "pending";
      ans.className = `q-ans is-${st}`;
      if (st === "pending")
        ans.textContent = "等待查询…";
      else if (st === "searching")
        ans.textContent = "正在调用模型作答…";
      else
        ans.textContent = Array.isArray(q.answer) && q.answer.length ? q.answer.join(" | ") : "未返回答案";

      item.appendChild(stem);
      item.appendChild(ans);
      questionListEl.appendChild(item);
    });
  }

  if (!logs.length) {
    logListEl.innerHTML = '<div class="empty-tip">暂无日志</div>';
  } else {
    logListEl.innerHTML = "";
    [...logs].reverse().forEach((log) => {
      const row = document.createElement("div");
      row.className = "log-row";

      const t = document.createElement("span");
      t.className = "log-time";
      t.textContent = log.time || "";

      const m = document.createElement("span");
      m.className = `log-msg is-${log.type || "primary"}`;
      m.textContent = log.message || "";

      row.appendChild(t);
      row.appendChild(m);
      logListEl.appendChild(row);
    });
  }
};

const pollActiveTabState = () => {
  if (activeTabId === null)
    return;
  chrome.runtime.sendMessage({ type: "get-tab-state", tabId: activeTabId }, (res) => {
    if (chrome.runtime.lastError)
      return;
    renderTabState(res?.state || null);
  });
};

const loadInitialState = () => {
  chrome.storage.local.get([CONFIG_KEY, LEGACY_CONFIG_KEY], (items) => {
    const raw = items?.[CONFIG_KEY] || items?.[LEGACY_CONFIG_KEY] || "";
    if (typeof raw === "string" && raw) {
      try {
        fullConfig = migrateConfig(JSON.parse(raw), createDefaultConfig());
      } catch {
        fullConfig = createDefaultConfig();
      }
    }
    applyConfigToInputs();
  });
  refreshCacheCount();

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    activeTabId = tabs?.[0]?.id ?? null;
    pollActiveTabState();
  });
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

[
  visionInput,
  cxAutoSubmit,
  cxAutoNext,
  cxOnlyAnswer,
  cxVideoQuiz,
  cxExamAutoSwitch,
  zhsAutoSwitch,
  paramInterval,
  paramSubmitRate,
  paramSimilarity
].forEach((el) => {
  el.addEventListener("change", saveConfig);
});

fetchModelsBtn.addEventListener("click", async () => {
  saveConfig();
  let modelsUrl;
  try {
    modelsUrl = resolveOpenAiEndpoints(urlInput.value).modelsUrl;
  } catch (error) {
    return showStatus(statusEl, error instanceof Error ? error.message : "接口地址格式不正确", true);
  }
  fetchModelsBtn.disabled = true;
  showStatus(statusEl, "正在拉取模型列表…");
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
      return showStatus(statusEl, `模型列表解析失败 (HTTP ${res.status})`, true);
    }
    if (isObject(payload) && isObject(payload.error)) {
      return showStatus(statusEl, payload.error.message || `鉴权或请求失败 (HTTP ${res.status})`, true);
    }
    const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
    loadedModels = list
      .map((item) => (typeof item === "string" ? item : item?.id))
      .filter((id) => typeof id === "string" && id.trim())
      .sort();
    if (!loadedModels.length) {
      renderChips();
      return showStatus(statusEl, res.status >= 400 ? `请求失败 (HTTP ${res.status})` : "未获取到可用模型", true);
    }
    if (!modelInput.value.trim()) {
      modelInput.value = loadedModels[0];
      saveConfig();
    }
    renderChips();
    showStatus(statusEl, `已获取 ${loadedModels.length} 个模型，点击下方标签即可切换`);
  } catch {
    showStatus(statusEl, "无法连接模型服务，请确认接口地址与服务状态", true);
  } finally {
    fetchModelsBtn.disabled = false;
  }
});

testBtn.addEventListener("click", async () => {
  saveConfig();
  const modelName = modelInput.value.trim();
  if (!modelName) {
    return showStatus(statusEl, "请先填写或拉取选择模型名称", true);
  }
  let chatUrl;
  try {
    chatUrl = resolveOpenAiEndpoints(urlInput.value).chatUrl;
  } catch (error) {
    return showStatus(statusEl, error instanceof Error ? error.message : "接口地址格式不正确", true);
  }
  testBtn.disabled = true;
  showStatus(statusEl, "正在测试连接…");
  const startedAt = Date.now();
  try {
    const headers = { "Content-Type": "application/json" };
    const key = tokenInput.value.trim();
    if (key)
      headers.Authorization = `Bearer ${key}`;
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
      return showStatus(statusEl, payload.error.message || `测试失败 (HTTP ${res.status})`, true);
    }
    if (!res.ok) {
      return showStatus(statusEl, `测试失败 (HTTP ${res.status})`, true);
    }
    showStatus(statusEl, `连接成功！模型 ${payload?.model || modelName} 响应耗时 ${elapsed}s`);
  } catch {
    showStatus(statusEl, "无法连接模型服务，请检查接口地址与网络状态", true);
  } finally {
    testBtn.disabled = false;
  }
});

clearCacheBtn.addEventListener("click", () => {
  chrome.storage.local.set({ [CACHE_KEY]: "[]" }, () => {
    refreshCacheCount();
    showStatus(statusEl, "已清空本地答案缓存");
  });
});

retryFailedBtn.addEventListener("click", () => {
  if (activeTabId === null)
    return;
  retryFailedBtn.disabled = true;
  showStatus(retryStatusMsg, "正在向当前页面发起失败题重试…");
  chrome.tabs.sendMessage(activeTabId, { type: "retry-failed" }, (res) => {
    if (chrome.runtime.lastError) {
      showStatus(retryStatusMsg, "当前页面未响应，请刷新课程页后重试", true);
      pollActiveTabState();
      return;
    }
    const total = res?.total || 0;
    const succeeded = res?.succeeded || 0;
    showStatus(retryStatusMsg, `重试完成：成功 ${succeeded}/${total} 道`, succeeded < total);
    refreshCacheCount();
    pollActiveTabState();
  });
});

loadInitialState();
setInterval(() => {
  pollActiveTabState();
  refreshCacheCount();
}, 1500);
