import { md5 } from "../globals.js";
import { _GM_getValue, _GM_setValue } from "../gm/index.js";
import { DEFAULT_LOCAL_MODEL, isObject } from "./endpoints.js";
import { normalizeQuestionKind } from "./prompt.js";

const ANSWER_CACHE_STORAGE_KEY = "local_ai_answer_cache_v1";
const ANSWER_CACHE_MAX_SIZE = 500;
let answerCacheMap = null;

const loadAnswerCache = () => {
  if (answerCacheMap)
    return answerCacheMap;
  answerCacheMap = new Map();
  try {
    const raw = _GM_getValue?.(ANSWER_CACHE_STORAGE_KEY);
    if (typeof raw === "string" && raw) {
      const entries = JSON.parse(raw);
      if (Array.isArray(entries)) {
        entries.forEach((entry) => {
          if (Array.isArray(entry) && typeof entry[0] === "string" && isObject(entry[1]) && Array.isArray(entry[1].values)) {
            answerCacheMap.set(entry[0], entry[1]);
          }
        });
      }
    }
  } catch {
  }
  return answerCacheMap;
};

const saveAnswerCache = () => {
  if (!answerCacheMap)
    return;
  try {
    while (answerCacheMap.size > ANSWER_CACHE_MAX_SIZE) {
      const oldestKey = answerCacheMap.keys().next().value;
      if (oldestKey === undefined)
        break;
      answerCacheMap.delete(oldestKey);
    }
    _GM_setValue?.(ANSWER_CACHE_STORAGE_KEY, JSON.stringify(Array.from(answerCacheMap.entries())));
  } catch {
  }
};

export const buildAnswerCacheKey = (question) => {
  const kind = normalizeQuestionKind(question?.type);
  const stem = String(question?.searchText?.stem ?? question?.title ?? "").replace(/\s+/g, " ").trim();
  const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
  const options = Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "").replace(/\s+/g, " ").trim()) : [];
  const payload = JSON.stringify([kind, stem, options]);
  return typeof md5 === "function" ? md5(payload) : payload;
};

export const getCachedAnswer = (question) => {
  const cache = loadAnswerCache();
  const key = buildAnswerCacheKey(question);
  const hit = cache.get(key);
  if (!hit)
    return null;
  cache.delete(key);
  cache.set(key, hit);
  return hit;
};

export const setCachedAnswer = (question, values, model) => {
  if (!Array.isArray(values) || !values.length)
    return;
  const cache = loadAnswerCache();
  const key = buildAnswerCacheKey(question);
  cache.delete(key);
  cache.set(key, { values, model: model || DEFAULT_LOCAL_MODEL, ts: Date.now() });
  saveAnswerCache();
};

export const clearAnswerCache = () => {
  answerCacheMap = new Map();
  try {
    _GM_setValue?.(ANSWER_CACHE_STORAGE_KEY, "[]");
  } catch {
  }
};

export const getAnswerCacheCount = () => loadAnswerCache().size;
