import { httpRequest } from "../runtime/bridge-client.js";
import { useConfigStore } from "../stores/config.js";
import { sleep } from "../utils/dom.js";
import { getCachedAnswer, setCachedAnswer } from "./cache.js";
import { DEFAULT_AI_API_URL, DEFAULT_AI_MODEL, apiError, isObject, resolveOpenAiEndpoints } from "./endpoints.js";
import { getAnswerValues, parseOpenAiResponse } from "./parser.js";
import { buildQuestionMessages, extractQuestionImageUrls } from "./prompt.js";

const fetchImageAsDataUrl = (imageUrl, signal) => {
  if (!imageUrl)
    return Promise.resolve(null);
  if (imageUrl.startsWith("data:image/"))
    return Promise.resolve(imageUrl);
  return new Promise((resolve) => {
    if (signal?.aborted)
      return resolve(null);
    let settled = false;
    let req;
    const done = (value) => {
      if (settled)
        return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resolve(value);
    };
    const onAbort = () => {
      req?.abort?.();
      done(null);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      req = httpRequest({
        url: imageUrl,
        method: "GET",
        responseType: "blob",
        timeout: 12e3,
        onload: (response) => {
          const blob = response.response;
          if (response.status >= 400 || !(blob instanceof Blob) || blob.size === 0 || blob.size > 4 * 1024 * 1024) {
            return done(null);
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = typeof reader.result === "string" ? reader.result : null;
            done(result && result.startsWith("data:image/") ? result : null);
          };
          reader.onerror = () => done(null);
          reader.readAsDataURL(blob);
        },
        onerror: () => done(null),
        ontimeout: () => done(null),
        onabort: () => done(null)
      });
    } catch {
      done(null);
    }
  });
};

export const collectQuestionImages = async (question, signal) => {
  const urls = extractQuestionImageUrls(question);
  if (!urls.length)
    return [];
  const results = await Promise.all(urls.map((u) => fetchImageAsDataUrl(u, signal)));
  return results.filter((item) => typeof item === "string" && item.length > 0);
};

export const fetchModels = async () => {
  const configStore = useConfigStore();
  const queryApi = configStore.queryApis[0];
  const apiKey = queryApi?.token?.trim() || "";
  let modelsUrl;
  try {
    modelsUrl = resolveOpenAiEndpoints(queryApi?.url || DEFAULT_AI_API_URL).modelsUrl;
  } catch (error) {
    return { ok: false, models: [], message: error instanceof Error ? error.message : "API 地址不正确" };
  }
  const headers = { Accept: "application/json" };
  if (apiKey)
    headers.Authorization = `Bearer ${apiKey}`;
  return new Promise((resolve) => {
    try {
      httpRequest({
        url: modelsUrl,
        method: "GET",
        headers,
        timeout: 15e3,
        onload: (response) => {
          try {
            const payload = JSON.parse(response.responseText);
            if (isObject(payload) && isObject(payload.error)) {
              return resolve({
                ok: false,
                models: [],
                message: payload.error.message || `鉴权或请求失败 (HTTP ${response.status})`
              });
            }
            const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
            const models = list
              .map((item) => (typeof item === "string" ? item : item?.id))
              .filter((id) => typeof id === "string" && id.trim())
              .sort();
            if (!models.length) {
              return resolve({
                ok: false,
                models: [],
                message: response.status >= 400 ? `请求失败 (HTTP ${response.status})` : "未获取到可用模型列表"
              });
            }
            resolve({ ok: true, models, message: `已获取 ${models.length} 个模型` });
          } catch {
            resolve({
              ok: false,
              models: [],
              message: response.status === 401 ? "API 鉴权失败，请填写有效的 API Key" : `模型列表解析失败 (HTTP ${response.status})`
            });
          }
        },
        onerror: () => resolve({ ok: false, models: [], message: "无法连接模型服务，请确认接口地址与服务状态" }),
        ontimeout: () => resolve({ ok: false, models: [], message: "连接模型服务超时" })
      });
    } catch {
      resolve({ ok: false, models: [], message: "发起请求失败" });
    }
  });
};

export const testConnection = async () => {
  const configStore = useConfigStore();
  const queryApi = configStore.queryApis[0];
  const apiKey = queryApi?.token?.trim() || "";
  const modelName = queryApi?.model?.trim() || DEFAULT_AI_MODEL;
  if (!modelName) {
    return { ok: false, message: "请先填写或拉取选择模型名称" };
  }
  let chatUrl;
  try {
    chatUrl = resolveOpenAiEndpoints(queryApi?.url || DEFAULT_AI_API_URL).chatUrl;
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "API 地址不正确" };
  }
  const headers = { "Content-Type": "application/json" };
  if (apiKey)
    headers.Authorization = `Bearer ${apiKey}`;
  const startedAt = Date.now();
  return new Promise((resolve) => {
    try {
      httpRequest({
        url: chatUrl,
        method: "POST",
        headers,
        data: JSON.stringify({
          model: modelName,
          messages: [
            { role: "system", content: '仅输出 JSON：{"ok": true}' },
            { role: "user", content: "ping" }
          ],
          stream: false
        }),
        timeout: 3e4,
        onload: (response) => {
          const elapsed = ((Date.now() - startedAt) / 1e3).toFixed(1);
          try {
            const payload = JSON.parse(response.responseText);
            if (isObject(payload) && isObject(payload.error)) {
              return resolve({ ok: false, message: payload.error.message || `连接失败 (HTTP ${response.status})` });
            }
            if (response.status >= 400) {
              return resolve({ ok: false, message: `连接失败 (HTTP ${response.status})` });
            }
            const usedModel = payload?.model || modelName;
            resolve({ ok: true, message: `连接成功！模型 ${usedModel} 响应耗时 ${elapsed}s` });
          } catch {
            resolve({ ok: false, message: `响应解析失败 (HTTP ${response.status})` });
          }
        },
        onerror: () => resolve({ ok: false, message: "无法连接模型服务，请检查接口地址与网络状态" }),
        ontimeout: () => resolve({ ok: false, message: "测试请求超时（>30秒）" })
      });
    } catch {
      resolve({ ok: false, message: "测试请求发起失败" });
    }
  });
};

const sendChatCompletion = ({ url, headers, data, signal, isCurrent, question, modelName }) => new Promise((resolve) => {
  let settled = false;
  let request;
  const finish = (result, meta = {}) => {
    if (settled)
      return;
    settled = true;
    signal?.removeEventListener("abort", abort);
    resolve({ result, ...meta });
  };
  const abort = () => {
    finish(apiError("请求已取消"), { retryable: false });
    request?.abort?.();
  };
  signal?.addEventListener("abort", abort, { once: true });
  if (!isCurrent())
    return abort();
  try {
    request = httpRequest({
      url,
      method: "POST",
      headers,
      data,
      timeout: 6e4,
      onload: (response) => {
        if (!isCurrent())
          return finish(apiError("请求已取消"), { retryable: false });
        let result;
        let rawErrorText = "";
        try {
          const payload = JSON.parse(response.responseText);
          if (isObject(payload) && isObject(payload.error)) {
            rawErrorText = String(payload.error.message || payload.error.type || "");
          }
          result = parseOpenAiResponse(payload, response.status, question, modelName);
        } catch {
          result = apiError(`模型响应解析出错 (HTTP ${response.status})`, response.status);
        }
        if (response.status === 401 && !result.error?.message) {
          result = apiError("API 鉴权失败，请检查 API Key 后重试", response.status);
        }
        const isVisionRejected = response.status === 400 && /(image|vision|multimodal|content.*array|unsupported.*type)/i.test(rawErrorText);
        const isTransientHttp = response.status === 429 || response.status >= 500;
        const isFormatError = !result.success && response.status >= 200 && response.status < 300;
        finish(result, {
          retryable: isTransientHttp || isFormatError,
          formatError: isFormatError,
          visionRejected: isVisionRejected
        });
      },
      onerror: () => finish(apiError("无法连接模型服务，请检查接口地址与服务状态"), { retryable: true }),
      ontimeout: () => finish(apiError("模型响应超时（>60秒）"), { retryable: true }),
      onabort: () => finish(apiError("请求已取消"), { retryable: false })
    });
    if (signal?.aborted)
      request?.abort?.();
  } catch {
    finish(apiError("请求出错"), { retryable: false });
  }
});

export const getAnswer = async (question, context = {}) => {
  const isCurrent = () => !context.signal?.aborted && (context.isCurrent?.() ?? true);
  if (!isCurrent())
    return apiError("请求已取消");

  if (!context.bypassCache) {
    const cached = getCachedAnswer(question);
    if (cached) {
      const stem = question?.searchText?.stem ?? question?.title ?? "";
      return {
        success: true,
        data: {
          items: [{
            stem,
            answer: {
              kind: "cache",
              values: cached.values
            }
          }]
        },
        error: null,
        meta: {
          model: `${cached.model} (缓存)`,
          cached: true,
          credit_remaining: "本地缓存"
        }
      };
    }
  }

  const configStore = useConfigStore();
  const queryApi = configStore.queryApis[0];
  const apiKey = queryApi?.token?.trim() || "";
  const apiBaseUrl = queryApi?.url?.trim() || DEFAULT_AI_API_URL;
  const modelName = queryApi?.model?.trim() || DEFAULT_AI_MODEL;
  const enableVision = queryApi?.enableVision !== false;

  if (!modelName) {
    return apiError("请先在扩展弹窗或「答题」页配置模型名称");
  }

  let chatUrl;
  try {
    chatUrl = resolveOpenAiEndpoints(apiBaseUrl).chatUrl;
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "模型 API 地址不正确，请检查配置");
  }

  const headers = { "Content-Type": "application/json" };
  if (apiKey)
    headers.Authorization = `Bearer ${apiKey}`;

  if (!context.skipDelay)
    await sleep(configStore.otherParams.params[0].value);
  if (!isCurrent())
    return apiError("请求已取消");

  let imageDataUrls = enableVision ? await collectQuestionImages(question, context.signal) : [];
  if (!isCurrent())
    return apiError("请求已取消");

  const MAX_RETRIES = 2;
  let extraHint = typeof context.extraHint === "string" ? context.extraHint : "";
  let lastResult = apiError("请求出错");
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (!isCurrent())
      return apiError("请求已取消");
    const data = JSON.stringify({
      model: modelName,
      messages: buildQuestionMessages(question, imageDataUrls, extraHint),
      stream: false
    });
    const outcome = await sendChatCompletion({
      url: chatUrl,
      headers,
      data,
      signal: context.signal,
      isCurrent,
      question,
      modelName
    });
    lastResult = outcome.result;
    if (lastResult.success) {
      const values = getAnswerValues(lastResult, question);
      if (values?.length) {
        setCachedAnswer(question, values, lastResult.meta?.model);
      }
      return lastResult;
    }
    if (outcome.visionRejected && imageDataUrls.length > 0) {
      imageDataUrls = [];
      extraHint = "";
      continue;
    }
    if (!outcome.retryable || attempt >= MAX_RETRIES) {
      break;
    }
    if (outcome.formatError) {
      extraHint = '上一次输出格式无效，请严格只返回合法 JSON 对象，例如 {"answers": ["A"]}，不要附加任何其他文字。';
    }
    await sleep(1.5 * (attempt + 1));
  }
  return lastResult;
};
