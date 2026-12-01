import { getExtensionInfo, getStorageValue, setStorageValue } from "../runtime/bridge-client.js";
import {
  VIDEO_QUIZ_SETTING,
  VIDEO_SHORTCUT_SETTING,
  VIDEO_SPEED_SETTING,
  createDefaultConfig,
  migrateConfig
} from "./config-schema.js";

export { VIDEO_QUIZ_SETTING, VIDEO_SHORTCUT_SETTING, VIDEO_SPEED_SETTING, createDefaultConfig, migrateConfig };

const CONFIG_STORAGE_KEY = "config";
const LEGACY_CONFIG_STORAGE_KEY = "globalConfig";
const configChangeListeners = new Set();

export const onConfigChange = (listener) => {
  configChangeListeners.add(listener);
  return () => configChangeListeners.delete(listener);
};

const getStoredConfigText = () => {
  const extConfig = getStorageValue(CONFIG_STORAGE_KEY);
  if (typeof extConfig === "string" && extConfig)
    return extConfig;
  const legacyConfig = getStorageValue(LEGACY_CONFIG_STORAGE_KEY);
  if (typeof legacyConfig === "string" && legacyConfig)
    return legacyConfig;
  return "";
};

export const persistConfig = (config) => {
  const serializedConfig = JSON.stringify(config);
  setStorageValue(CONFIG_STORAGE_KEY, serializedConfig);
  setStorageValue(LEGACY_CONFIG_STORAGE_KEY, serializedConfig);
};

let configSingleton = null;

export const useConfigStore = () => {
  if (configSingleton)
    return configSingleton;
  const defaultConfig = createDefaultConfig(getExtensionInfo().version);
  let initial = defaultConfig;
  const stored = getStoredConfigText();
  if (stored) {
    try {
      initial = migrateConfig(JSON.parse(stored), defaultConfig);
    } catch {
      initial = defaultConfig;
    }
  }
  configSingleton = initial;
  persistConfig(configSingleton);
  return configSingleton;
};

export const applyExternalConfig = (serialized) => {
  try {
    const parsed = JSON.parse(serialized);
    const merged = migrateConfig(parsed, createDefaultConfig(getExtensionInfo().version));
    const store = useConfigStore();
    store.platformParams = merged.platformParams;
    store.otherParams = merged.otherParams;
    store.queryApis = merged.queryApis;
    configChangeListeners.forEach((fn) => {
      try {
        fn(store);
      } catch {
      }
    });
  } catch {
  }
};
