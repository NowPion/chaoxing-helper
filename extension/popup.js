import { DEFAULT_AI_API_URL, DEFAULT_AI_MODEL, isObject, resolveOpenAiEndpoints } from "../src/ai/endpoints.js";
import { clampPlaybackRate } from "../src/platforms/chaoxing/video-speed.js";
import {
  VIDEO_SPEED_SETTING,
  createDefaultConfig,
  migrateConfig
} from "../src/stores/config-schema.js";

const CONFIG_KEY = "config";
const LEGACY_CONFIG_KEY = "globalConfig";
const CACHE_KEY = "local_ai_answer_cache_v1";
const DOCK_MESSAGE_SOURCE = "cx-helper-dock";
const isDockMode = new URLSearchParams(window.location.search).get("mode") === "dock";

const FREE_PROVIDER_PRESETS = [
  {
    id: "deepseek",
    label: "DeepSeek（默认）",
    url: "https://api.deepseek.com",
    model: "deepseek-chat",
    docsUrl: "https://platform.deepseek.com/api_keys"
  },
  {
    id: "zhipu",
    label: "智谱 GLM（免费）",
    url: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-5.3-flash",
    docsUrl: "https://open.bigmodel.cn/apikey/platform"
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    url: "https://api.siliconflow.cn/v1",
    model: "Qwen/Qwen2.5-7B-Instruct",
    docsUrl: "https://cloud.siliconflow.cn/account/ak"
  },
  {
    id: "modelscope",
    label: "魔搭 ModelScope",
    url: "https://api-inference.modelscope.cn/v1",
    model: "Qwen/Qwen2.5-72B-Instruct",
    docsUrl: "https://www.modelscope.cn/my/access/token"
  },
  {
    id: "gemini",
    label: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    docsUrl: "https://aistudio.google.com/apikey"
  },
  {
    id: "groq",
    label: "Groq（极速）",
    url: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    docsUrl: "https://console.groq.com/keys"
  },
  {
    id: "openrouter",
    label: "OpenRouter :free",
    url: "https://openrouter.ai/api/v1",
    model: "google/gemma-3-27b-it:free",
    docsUrl: "https://openrouter.ai/keys"
  }
];

// Header & Tabs
const popupRoot = document.querySelector(".popup");
const brandToggleBtn = document.getElementById("brandToggleBtn");
const liveDot = document.getElementById("liveDot");
const liveStateText = document.getElementById("liveStateText");
const savePill = document.getElementById("savePill");
const tabButtons = Array.from(document.querySelectorAll(".tab"));
const panels = Array.from(document.querySelectorAll(".panel"));
const statusTabCountEl = document.getElementById("statusTabCount");

// AI Tab
const presetListEl = document.getElementById("presetList");
const presetDocsLink = document.getElementById("presetDocsLink");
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
const keyGuideToggle = document.getElementById("keyGuideToggle");
const keyGuidePanel = document.getElementById("keyGuidePanel");
const guideImgButtons = Array.from(document.querySelectorAll(".guide-img-btn"));
const imageLightbox = document.getElementById("imageLightbox");
const lightboxTitle = document.getElementById("lightboxTitle");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxOpenLink = document.getElementById("lightboxOpenLink");
const lightboxCloseBtn = document.getElementById("lightboxCloseBtn");

// Status Tab
const statSuccessEl = document.getElementById("statSuccess");
const statFailedEl = document.getElementById("statFailed");
const statTotalEl = document.getElementById("statTotal");
const pagePlatformLabel = document.getElementById("pagePlatformLabel");
const retryFailedBtn = document.getElementById("retryFailedBtn");
const retryStatusMsg = document.getElementById("retryStatusMsg");
const questionListEl = document.getElementById("questionListEl");
const logListEl = document.getElementById("logListEl");

// Settings Tab
const cxVideoSpeed = document.getElementById("cxVideoSpeed");
const speedPresetButtons = Array.from(document.querySelectorAll(".speed-chip"));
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
let lastSavedSerialized = "";
let loadedModels = [];
let activeTabId = null;
let savePillTimer = null;

const postDockHeight = () => {
  if (!isDockMode || !popupRoot)
    return;
  const height = Math.ceil(popupRoot.getBoundingClientRect().height);
  if (height > 0) {
    window.parent.postMessage({ source: DOCK_MESSAGE_SOURCE, type: "resize", height }, "*");
  }
};

if (isDockMode) {
  document.body.classList.add("is-dock");
  brandToggleBtn.classList.add("is-collapsible");
  brandToggleBtn.title = "点击图标缩小";
  brandToggleBtn.setAttribute("aria-label", "点击图标缩小");
  brandToggleBtn.addEventListener("click", () => {
    window.parent.postMessage({ source: DOCK_MESSAGE_SOURCE, type: "minimize" }, "*");
  });
  if (typeof ResizeObserver === "function" && popupRoot) {
    const ro = new ResizeObserver(() => postDockHeight());
    ro.observe(popupRoot);
  }
  window.addEventListener("message", (event) => {
    if (event.data?.source === DOCK_MESSAGE_SOURCE && event.data?.type === "measure") {
      postDockHeight();
    }
  });
}

const flashSaved = () => {
  savePill.hidden = false;
  if (savePillTimer)
    clearTimeout(savePillTimer);
  savePillTimer = setTimeout(() => {
    savePill.hidden = true;
  }, 1400);
};

const setActiveTab = (name) => {
  tabButtons.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.tab === name));
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
  postDockHeight();
};

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
});

const showStatus = (el, message, isError = false) => {
  el.hidden = !message;
  el.textContent = message;
  el.className = `status ${isError ? "is-error" : "is-ok"}`;
};

const renderPresets = () => {
  const currentUrl = urlInput.value.trim().toLowerCase();
  let matchedPreset = null;
  presetListEl.innerHTML = "";

  FREE_PROVIDER_PRESETS.forEach((preset) => {
    const isActive = currentUrl && currentUrl.startsWith(preset.url.toLowerCase());
    if (isActive)
      matchedPreset = preset;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-chip${isActive ? " is-active" : ""}`;
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      urlInput.value = preset.url;
      modelInput.value = preset.model;
      loadedModels = [];
      renderChips();
      saveConfig();
      renderPresets();
      showStatus(statusEl, `已填入 ${preset.label} 地址与推荐模型，粘贴 API Key 后点击「测试连接」即可`);
    });
    presetListEl.appendChild(btn);
  });

  if (matchedPreset) {
    presetDocsLink.href = matchedPreset.docsUrl;
    presetDocsLink.textContent = `前往获取 ${matchedPreset.label.split("（")[0]} Key`;
    presetDocsLink.hidden = false;
  } else {
    presetDocsLink.hidden = true;
  }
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

const findCxChapterParam = (name) => fullConfig.platformParams.cx.parts[0].params.find((p) => p.name === name);

const renderSpeedChips = () => {
  const current = clampPlaybackRate(cxVideoSpeed.value);
  speedPresetButtons.forEach((btn) => {
    btn.classList.toggle("is-active", Number(btn.dataset.speed) === current);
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
  const speedParam = findCxChapterParam(VIDEO_SPEED_SETTING);
  if (speedParam)
    speedParam.value = clampPlaybackRate(cxVideoSpeed.value);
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
  cxVideoSpeed.value = String(clampPlaybackRate(findCxChapterParam(VIDEO_SPEED_SETTING)?.value ?? 1));
  cxExamAutoSwitch.checked = Boolean(fullConfig.platformParams.cx.parts[1].params[0].value);
  zhsAutoSwitch.checked = fullConfig.platformParams.zhs.parts[0].params[0].value !== false;

  paramInterval.value = String(fullConfig.otherParams.params[0].value ?? 3);
  paramSubmitRate.value = String(fullConfig.otherParams.params[1].value ?? 85);
  paramSimilarity.value = String(fullConfig.otherParams.params[2].value ?? 85);

  renderPresets();
  renderSpeedChips();
};

const saveConfig = () => {
  syncConfigFromInputs();
  const serialized = JSON.stringify(fullConfig);
  lastSavedSerialized = serialized;
  chrome.storage.local.set({
    [CONFIG_KEY]: serialized,
    [LEGACY_CONFIG_KEY]: serialized
  });
  flashSaved();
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
    liveDot.className = "live-dot";
    liveStateText.textContent = "后台静默待机";
    statSuccessEl.textContent = "0";
    statFailedEl.textContent = "0";
    statTotalEl.textContent = "0";
    pagePlatformLabel.textContent = "未检测到课程任务";
    statusTabCountEl.hidden = true;
    retryFailedBtn.disabled = true;
    questionListEl.innerHTML = '<div class="empty-tip">进入超星或智慧树课程页后将自动同步题目</div>';
    logListEl.innerHTML = '<div class="empty-tip">暂无运行日志</div>';
    return;
  }

  const questions = Array.isArray(state.questions) ? state.questions : [];
  const logs = Array.isArray(state.logs) ? state.logs : [];
  const failedCount = questions.filter((q) => q.answerStatus === "error").length;
  const successCount = questions.filter((q) => q.answerStatus === "success").length;

  statSuccessEl.textContent = String(successCount);
  statFailedEl.textContent = String(failedCount);
  statTotalEl.textContent = String(questions.length);
  pagePlatformLabel.textContent = state.platformLabel || "运行中";

  if (failedCount > 0) {
    liveDot.className = "live-dot is-error";
    liveStateText.textContent = `${state.platformLabel || "课程页"} · ${failedCount} 题失败`;
  } else {
    liveDot.className = "live-dot is-active";
    liveStateText.textContent = `${state.platformLabel || "课程页"} · 运行中`;
  }

  if (questions.length > 0) {
    statusTabCountEl.hidden = false;
    statusTabCountEl.textContent = failedCount > 0 ? `!${failedCount}` : String(questions.length);
    statusTabCountEl.classList.toggle("has-error", failedCount > 0);
  } else {
    statusTabCountEl.hidden = true;
  }

  retryFailedBtn.disabled = failedCount === 0;
  retryFailedBtn.textContent = failedCount > 0 ? `重试 (${failedCount})` : "重试失败";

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

      const st = q.answerStatus || "pending";
      const ans = document.createElement("div");
      ans.className = `q-ans is-${st}`;

      const dot = document.createElement("span");
      dot.className = "q-dot";

      const ansText = document.createElement("span");
      if (st === "pending")
        ansText.textContent = "等待查询…";
      else if (st === "searching")
        ansText.textContent = "正在调用模型作答…";
      else
        ansText.textContent = Array.isArray(q.answer) && q.answer.length ? q.answer.join(" | ") : "未返回答案";

      ans.appendChild(dot);
      ans.appendChild(ansText);
      item.appendChild(stem);
      item.appendChild(ans);
      questionListEl.appendChild(item);
    });
  }

  if (!logs.length) {
    logListEl.innerHTML = '<div class="empty-tip">暂无运行日志</div>';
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
  if (!isDockMode && activeTabId === null)
    return;
  const payload = isDockMode ? { type: "get-tab-state" } : { type: "get-tab-state", tabId: activeTabId };
  chrome.runtime.sendMessage(payload, (res) => {
    if (chrome.runtime.lastError)
      return;
    renderTabState(res?.state || null);
    postDockHeight();
  });
};

const loadInitialState = () => {
  chrome.storage.local.get([CONFIG_KEY, LEGACY_CONFIG_KEY], (items) => {
    const raw = items?.[CONFIG_KEY] || items?.[LEGACY_CONFIG_KEY] || "";
    if (typeof raw === "string" && raw) {
      try {
        fullConfig = migrateConfig(JSON.parse(raw), createDefaultConfig());
        lastSavedSerialized = JSON.stringify(fullConfig);
      } catch {
        fullConfig = createDefaultConfig();
      }
    }
    applyConfigToInputs();
    postDockHeight();
  });
  refreshCacheCount();

  if (isDockMode) {
    pollActiveTabState();
  } else {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      activeTabId = tabs?.[0]?.id ?? null;
      pollActiveTabState();
    });
  }
};

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local")
    return;
  if (Object.prototype.hasOwnProperty.call(changes, CONFIG_KEY)) {
    const raw = changes[CONFIG_KEY].newValue;
    if (typeof raw === "string" && raw && raw !== lastSavedSerialized) {
      try {
        fullConfig = migrateConfig(JSON.parse(raw), createDefaultConfig());
        lastSavedSerialized = JSON.stringify(fullConfig);
        applyConfigToInputs();
      } catch {
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(changes, CACHE_KEY)) {
    refreshCacheCount();
  }
});

toggleTokenBtn.addEventListener("click", () => {
  const showing = tokenInput.type === "text";
  tokenInput.type = showing ? "password" : "text";
  toggleTokenBtn.style.color = showing ? "" : "var(--brand)";
});

const closeLightbox = () => {
  if (!imageLightbox || imageLightbox.hidden)
    return;
  imageLightbox.hidden = true;
  lightboxImg.src = "";
};

if (keyGuideToggle && keyGuidePanel) {
  keyGuideToggle.addEventListener("click", () => {
    const willOpen = keyGuidePanel.hidden;
    keyGuidePanel.hidden = !willOpen;
    keyGuideToggle.classList.toggle("is-open", willOpen);
    keyGuideToggle.setAttribute("aria-expanded", String(willOpen));
    postDockHeight();
  });
}

guideImgButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const src = btn.dataset.previewSrc || "";
    if (!src || !imageLightbox)
      return;
    lightboxTitle.textContent = btn.dataset.previewTitle || "教程截图";
    lightboxImg.src = src;
    lightboxOpenLink.href = chrome?.runtime?.getURL ? chrome.runtime.getURL(src) : src;
    imageLightbox.hidden = false;
  });
});

if (lightboxCloseBtn) {
  lightboxCloseBtn.addEventListener("click", closeLightbox);
}

if (imageLightbox) {
  imageLightbox.addEventListener("click", (event) => {
    if (event.target === imageLightbox) {
      closeLightbox();
    }
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeLightbox();
  }
});

urlInput.addEventListener("input", () => {
  saveConfig();
  renderPresets();
});

tokenInput.addEventListener("input", saveConfig);

modelInput.addEventListener("input", () => {
  saveConfig();
  if (loadedModels.length)
    renderChips();
});

speedPresetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    cxVideoSpeed.value = btn.dataset.speed;
    saveConfig();
    renderSpeedChips();
  });
});

cxVideoSpeed.addEventListener("change", () => {
  cxVideoSpeed.value = String(clampPlaybackRate(cxVideoSpeed.value));
  saveConfig();
  renderSpeedChips();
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
      return showStatus(statusEl, res.status >= 400 ? `请求失败 (HTTP ${res.status})` : "该接口未返回模型列表，可直接手动输入模型 ID", true);
    }
    if (!modelInput.value.trim()) {
      modelInput.value = loadedModels[0];
      saveConfig();
    }
    renderChips();
    showStatus(statusEl, `已获取 ${loadedModels.length} 个模型，点击下方标签即可切换`);
  } catch {
    showStatus(statusEl, "无法连接模型服务，请确认接口地址与网络状态", true);
  } finally {
    fetchModelsBtn.disabled = false;
  }
});

testBtn.addEventListener("click", async () => {
  saveConfig();
  const modelName = modelInput.value.trim();
  if (!modelName) {
    return showStatus(statusEl, "请先选择预设或填写模型名称", true);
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
    showStatus(statusEl, "无法连接模型服务，请检查接口地址、Key 与网络状态", true);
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
  if (!isDockMode && activeTabId === null)
    return;
  retryFailedBtn.disabled = true;
  showStatus(retryStatusMsg, "正在向当前页面发起失败题重试…");
  const payload = isDockMode ? { type: "retry-failed-tab" } : { type: "retry-failed-tab", tabId: activeTabId };
  chrome.runtime.sendMessage(payload, (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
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
