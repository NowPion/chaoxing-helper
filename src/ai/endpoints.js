export const DEFAULT_AI_API_URL = "https://api.deepseek.com";
export const DEFAULT_AI_MODEL = "deepseek-chat";

export const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export const apiError = (message, status) => ({
  success: false,
  data: null,
  error: {
    code: status && status >= 400 ? `HTTP_${status}` : "CLIENT_ERROR",
    message,
    details: null
  },
  meta: null
});

export const resolveOpenAiEndpoints = (rawUrl) => {
  const input = String(rawUrl || "").trim();
  if (!input) {
    throw new Error("请先填写模型 API 接口地址");
  }
  const baseUrl = new URL(input);
  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("模型 API 地址必须使用 HTTP 或 HTTPS");
  }
  const cleanPath = baseUrl.pathname.replace(/\/+$/, "");
  let chatPath;
  let modelsPath;
  if (/\/chat\/completions$/i.test(cleanPath)) {
    chatPath = cleanPath;
    modelsPath = cleanPath.replace(/\/chat\/completions$/i, "/models");
  } else if (/(?:\/v\d+(?:alpha|beta)?|\/openai)$/i.test(cleanPath)) {
    chatPath = `${cleanPath}/chat/completions`;
    modelsPath = `${cleanPath}/models`;
  } else {
    chatPath = `${cleanPath}/v1/chat/completions`;
    modelsPath = `${cleanPath}/v1/models`;
  }
  const chatUrl = new URL(baseUrl.toString());
  chatUrl.pathname = chatPath;
  chatUrl.search = "";
  const modelsUrl = new URL(baseUrl.toString());
  modelsUrl.pathname = modelsPath;
  modelsUrl.search = "";
  return {
    chatUrl: chatUrl.toString(),
    modelsUrl: modelsUrl.toString()
  };
};
