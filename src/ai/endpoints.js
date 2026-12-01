export const DEFAULT_LOCAL_API_URL = "http://127.0.0.1:3425/v1/chat/completions";
export const DEFAULT_LOCAL_MODEL = "auto";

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
  const baseUrl = new URL(String(rawUrl || DEFAULT_LOCAL_API_URL).trim());
  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("模型 API 地址必须使用 HTTP 或 HTTPS");
  }
  const cleanPath = baseUrl.pathname.replace(/\/+$/, "");
  let chatPath;
  let modelsPath;
  if (/\/chat\/completions$/i.test(cleanPath)) {
    chatPath = cleanPath;
    modelsPath = cleanPath.replace(/\/chat\/completions$/i, "/models");
  } else if (/\/v1$/i.test(cleanPath)) {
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
