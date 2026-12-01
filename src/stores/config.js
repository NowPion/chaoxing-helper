import { DEFAULT_AI_API_URL, DEFAULT_AI_MODEL } from "../ai/endpoints.js";
import { pinia } from "../globals.js";
import { getExtensionInfo, getStorageValue, setStorageValue } from "../runtime/bridge-client.js";

export const VIDEO_QUIZ_SETTING = "视频弹题自动处理";

const CONFIG_STORAGE_KEY = "config";
const LEGACY_CONFIG_STORAGE_KEY = "globalConfig";

const isPlainObject = (value) => Object.prototype.toString.call(value) === "[object Object]";

const cloneLatestValue = (value) => {
  if (Array.isArray(value))
    return value.map((item) => cloneLatestValue(item));
  if (isPlainObject(value))
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneLatestValue(item)]));
  return value;
};

const getItemName = (item) => (!isPlainObject(item) || typeof item.name !== "string" ? null : item.name);

const mergeArrayByLatestFields = (latestArray, storedArray) => {
  const canMergeByName = latestArray.every((item) => getItemName(item) !== null);
  if (!canMergeByName)
    return cloneLatestValue(storedArray.length ? storedArray : latestArray);
  return latestArray.map((latestItem) => {
    const latestName = getItemName(latestItem);
    const storedItem = storedArray.find((item) => getItemName(item) === latestName);
    return mergeByLatestFields(latestItem, storedItem);
  });
};

const mergeByLatestFields = (latestValue, storedValue) => {
  if (Array.isArray(latestValue)) {
    return mergeArrayByLatestFields(latestValue, Array.isArray(storedValue) ? storedValue : []);
  }
  if (isPlainObject(latestValue)) {
    const storedObject = isPlainObject(storedValue) ? storedValue : {};
    return Object.fromEntries(
      Object.entries(latestValue).map(([key, latestItem]) => [
        key,
        mergeByLatestFields(latestItem, storedObject[key])
      ])
    );
  }
  return storedValue === undefined ? cloneLatestValue(latestValue) : storedValue;
};

export const migrateConfig = (storedConfig, defaultConfig) => {
  storedConfig = cloneLatestValue(storedConfig);
  if (isPlainObject(storedConfig) && isPlainObject(storedConfig.platformParams)) {
    const cx = storedConfig.platformParams.cx;
    if (isPlainObject(cx) && Array.isArray(cx.parts)) {
      const chapter = cx.parts.find((part) => isPlainObject(part) && part.name === "章节设置");
      if (isPlainObject(chapter) && Array.isArray(chapter.params)) {
        const old = chapter.params.find((param) => isPlainObject(param) && param.name === "视频弹题自动处理（题库搜索）")
          ?? chapter.params.find((param) => isPlainObject(param) && param.name === "视频弹题自动处理（随机作答）");
        const latest = chapter.params.some((param) => isPlainObject(param) && param.name === VIDEO_QUIZ_SETTING);
        if (isPlainObject(old) && !latest)
          old.name = VIDEO_QUIZ_SETTING;
      }
    }
  }
  const mergedConfig = mergeByLatestFields(defaultConfig, storedConfig);
  mergedConfig.version = defaultConfig.version;
  const apiConfig = mergedConfig.queryApis?.[0];
  if (apiConfig) {
    if (!apiConfig.url || String(apiConfig.url).includes("search.tikuhai.com")) {
      apiConfig.url = defaultConfig.queryApis[0].url;
    }
    if (!apiConfig.model) {
      apiConfig.model = defaultConfig.queryApis[0].model;
    }
  }
  mergedConfig.otherParams.params[0].min = defaultConfig.otherParams.params[0].min;
  return mergedConfig;
};

const getLocalStorageConfig = () => {
  try {
    return localStorage.getItem(CONFIG_STORAGE_KEY) || "";
  } catch (error) {
    console.error(error);
    return "";
  }
};

const setLocalStorageConfig = (serializedConfig) => {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, serializedConfig);
  } catch (error) {
    console.error(error);
  }
};

const getStoredConfigText = () => {
  const extConfig = getStorageValue(CONFIG_STORAGE_KEY);
  if (typeof extConfig === "string" && extConfig)
    return extConfig;
  const localConfig = getLocalStorageConfig();
  if (localConfig)
    return localConfig;
  const legacyConfig = getStorageValue(LEGACY_CONFIG_STORAGE_KEY);
  if (typeof legacyConfig === "string" && legacyConfig)
    return legacyConfig;
  return "";
};

export const persistConfig = (config) => {
  const serializedConfig = JSON.stringify(config);
  setStorageValue(CONFIG_STORAGE_KEY, serializedConfig);
  setStorageValue(LEGACY_CONFIG_STORAGE_KEY, serializedConfig);
  try {
    const sanitized = cloneLatestValue(config);
    if (Array.isArray(sanitized.queryApis)) {
      sanitized.queryApis.forEach((api) => {
        if (isPlainObject(api))
          api.token = "";
      });
    }
    setLocalStorageConfig(JSON.stringify(sanitized));
  } catch (error) {
    console.error(error);
  }
};

export const useConfigStore = pinia.defineStore("configStore", {
  state: () => {
    const scriptInfo = getExtensionInfo();
    const defaultConfig = {
      version: scriptInfo.version,
      isMinus: false,
      position: {
        x: "800px",
        y: "200px"
      },
      menuIndex: "0",
      platformName: "cx",
      platformParams: {
        cx: {
          name: "超星网课助手",
          parts: [
            {
              name: "章节设置",
              params: [
                { name: "章节作业自动提交", value: true, type: "boolean" },
                { name: "是否自动下一章节", value: true, type: "boolean" },
                { name: "只答题，不做其他", value: false, type: "boolean" },
                { name: VIDEO_QUIZ_SETTING, value: true, type: "boolean" }
              ]
            },
            {
              name: "考试设置",
              params: [
                { name: "是否自动切换", value: true, type: "boolean" }
              ]
            }
          ]
        },
        zhs: {
          name: "智慧树网课助手",
          parts: [
            {
              name: "答题设置",
              params: [
                { name: "是否自动切换", value: true, type: "boolean" }
              ]
            }
          ]
        },
        unknown: {
          name: "未知平台",
          parts: [
            {
              name: "答题设置",
              params: [
                { name: "是否自动切换", value: true, type: "boolean" }
              ]
            }
          ]
        }
      },
      otherParams: {
        name: "其他参数",
        params: [
          { name: "切换、答题间隔，单位秒", value: 3, type: "number", min: 1 },
          { name: "正确率达到多少自动提交", value: 85, type: "number" },
          { name: "答案相似度超过多少选择", value: 85, type: "number", min: 0, max: 100, step: 1 }
        ]
      },
      queryApis: [
        {
          name: "AI",
          token: "",
          url: DEFAULT_AI_API_URL,
          model: DEFAULT_AI_MODEL,
          enableVision: true
        }
      ]
    };

    let globalConfig = defaultConfig;
    const storedConfig = getStoredConfigText();
    if (storedConfig) {
      try {
        globalConfig = migrateConfig(JSON.parse(storedConfig), defaultConfig);
      } catch (error) {
        console.error(error);
      }
    }
    persistConfig(globalConfig);
    return globalConfig;
  },
  actions: {}
});
