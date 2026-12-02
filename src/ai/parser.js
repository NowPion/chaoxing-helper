import { extractJudgementToken } from "../utils/dom.js";
import { DEFAULT_AI_MODEL, apiError, isObject } from "./endpoints.js";
import { countBlankFields, normalizeQuestionKind } from "./prompt.js";

export const extractAssistantText = (payload) => {
  const message = payload?.choices?.[0]?.message;
  const content = message?.content;
  if (typeof content === "string")
    return content;
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === "string")
        return part;
      if (isObject(part) && typeof part.text === "string")
        return part.text;
      return "";
    }).join("\n");
  }
  return typeof payload?.choices?.[0]?.text === "string" ? payload.choices[0].text : "";
};

export const extractJsonCandidate = (text) => {
  const stripped = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?\s*([\s\S]*?)```/gi, "$1")
    .trim();
  const candidates = [stripped];
  const objStart = stripped.indexOf("{");
  const objEnd = stripped.lastIndexOf("}");
  if (objStart !== -1 && objEnd > objStart) {
    candidates.push(stripped.slice(objStart, objEnd + 1));
  }
  const arrStart = stripped.indexOf("[");
  const arrEnd = stripped.lastIndexOf("]");
  if (arrStart !== -1 && arrEnd > arrStart) {
    candidates.push(stripped.slice(arrStart, arrEnd + 1));
  }
  for (const candidate of candidates) {
    try {
      return { parsed: JSON.parse(candidate), stripped };
    } catch {
    }
  }
  return { parsed: null, stripped };
};

export const parseAiAnswerValues = (rawText, question) => {
  const kind = normalizeQuestionKind(question?.type);
  const searchOptions = question?.searchText?.options ?? [];
  const textOptions = question?.optionsText ?? [];
  const options = (Array.isArray(textOptions) && textOptions.length
    ? textOptions
    : Array.isArray(searchOptions) ? searchOptions : []).map((item) => String(item ?? "").trim());
  const maxLetterCode = options.length > 0 ? 65 + options.length - 1 : 90;
  const isValidOptionLetters = (letters) => {
    const clean = letters.replace(/[\s,，、;/|]+/g, "").toUpperCase();
    return /^[A-Z]+$/.test(clean) && Array.from(clean).every((ch) => ch.charCodeAt(0) >= 65 && ch.charCodeAt(0) <= maxLetterCode);
  };

  const { parsed, stripped } = extractJsonCandidate(String(rawText || ""));
  let rawValues = [];
  if (isObject(parsed)) {
    const candidate = parsed.answers ?? parsed.answer ?? parsed.values ?? parsed.result;
    if (Array.isArray(candidate))
      rawValues = candidate;
    else if (candidate != null && candidate !== "")
      rawValues = [candidate];
  } else if (Array.isArray(parsed)) {
    rawValues = parsed;
  }
  if (!rawValues.length && stripped) {
    if (kind === "judgement") {
      rawValues = [stripped];
    } else if ((kind === "single" || kind === "multiple") && options.length > 0) {
      const labeledMatch = stripped.match(/(?:答案|正确选项|正确答案|选项|选择|选|answer(?:\s+is)?)\s*[:：为是]?\s*([A-Z](?:[\s,，、;/|]*[A-Z])*)\b/i);
      const standaloneMatch = stripped.match(/^\s*([A-Z](?:[\s,，、;/|]*[A-Z])*)\s*[.．、:：\]\)]?\s*$/im);
      const matchedLetters = (labeledMatch && isValidOptionLetters(labeledMatch[1]))
        ? labeledMatch[1]
        : (standaloneMatch && isValidOptionLetters(standaloneMatch[1])) ? standaloneMatch[1] : null;
      rawValues = matchedLetters ? [matchedLetters] : stripped.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    } else if (kind === "blank") {
      const blankCount = countBlankFields(question);
      rawValues = blankCount > 1
        ? stripped.split(/\r?\n/).map((s) => s.replace(/^\s*(?:\d+[.．、:：)]|第\d+空[:：]?)\s*/, "").trim()).filter(Boolean)
        : [stripped];
    } else {
      rawValues = [stripped];
    }
  }
  const items = rawValues.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (!items.length)
    return null;

  if (kind === "judgement") {
    for (const item of items) {
      const pureLetter = item.match(/^(?:选项|答案|选)?\s*[:：]?\s*([AB])\s*[.．、:：\]\)]?$/i);
      if (pureLetter && options.length === 2) {
        const idx = pureLetter[1].toUpperCase().charCodeAt(0) - 65;
        const mappedToken = extractJudgementToken(null, searchOptions[idx] || options[idx]);
        if (mappedToken)
          return [mappedToken];
      }
      const token = extractJudgementToken(null, item);
      if (token)
        return [token];
      if (/(正确|对|√|true|yes)/i.test(item))
        return ["对"];
      if (/(错误|错|×|false|no)/i.test(item))
        return ["错"];
    }
    return null;
  }

  if ((kind === "single" || kind === "multiple") && options.length > 0) {
    const expanded = [];
    for (const item of items) {
      const compact = item.replace(/^(?:正确选项|正确答案|选项|答案|选择|选)\s*[:：]?\s*/i, "").trim();
      const packed = compact.replace(/[\s,，、;/|]+/g, "");
      if (kind === "multiple" && /^[A-Z]{2,}$/i.test(packed) && Array.from(packed.toUpperCase()).every((ch) => ch.charCodeAt(0) <= maxLetterCode)) {
        expanded.push(...Array.from(packed.toUpperCase()));
        continue;
      }
      expanded.push(item);
    }
    const mapped = [];
    for (const item of expanded) {
      const pureLetter = item.match(/^(?:正确选项|正确答案|选项|答案|选择|选)?\s*[:：]?\s*([A-Z])\s*[.．、:：\]\)]?$/i);
      if (pureLetter) {
        const idx = pureLetter[1].toUpperCase().charCodeAt(0) - 65;
        if (idx >= 0 && idx < options.length) {
          mapped.push(options[idx] || String.fromCharCode(65 + idx));
          continue;
        }
      }
      const prefixed = item.match(/^\s*([A-Z])\s*[.．、:：\]\)]\s*(.+)$/i);
      if (prefixed) {
        const idx = prefixed[1].toUpperCase().charCodeAt(0) - 65;
        const tail = prefixed[2].trim();
        if (idx >= 0 && idx < options.length && (options[idx] === tail || options[idx].includes(tail) || tail.includes(options[idx]))) {
          mapped.push(options[idx] || String.fromCharCode(65 + idx));
          continue;
        }
        mapped.push(tail);
        continue;
      }
      mapped.push(item);
    }
    const unique = [...new Set(mapped.filter(Boolean))];
    if (!unique.length)
      return null;
    return kind === "single" ? [unique[0]] : unique;
  }
  return items;
};

export const parseOpenAiResponse = (payload, status, question, requestedModel) => {
  if (isObject(payload) && isObject(payload.error)) {
    const errMsg = payload.error.message || payload.error.type || `模型接口返回错误 (${status})`;
    return apiError(errMsg, status);
  }
  if (status >= 400) {
    return apiError(`模型接口 HTTP ${status} 错误`, status);
  }
  if (!isObject(payload) || !Array.isArray(payload.choices) || !payload.choices.length) {
    return apiError("模型接口响应格式不正确（缺少 choices）", status);
  }
  const content = extractAssistantText(payload);
  const values = parseAiAnswerValues(content, question);
  if (!values || !values.length) {
    return apiError(`模型未能输出有效答案：${content.slice(0, 80) || "空响应"}`, status);
  }
  const stem = question?.searchText?.stem ?? question?.title ?? "";
  return {
    success: true,
    data: {
      items: [{
        stem,
        answer: {
          kind: "ai",
          values
        }
      }]
    },
    error: null,
    meta: {
      model: payload.model || requestedModel || DEFAULT_AI_MODEL || "AI",
      credit_remaining: "AI 模型"
    }
  };
};

export const getAnswerValues = (response, question) => {
  if (!response?.success || !response?.data || !Array.isArray(response.data.items))
    return null;
  const items = response.data.items;
  const stem = question?.searchText?.stem ?? question?.title;
  const matches = items.length === 1 ? items : items.filter((item) => item.stem === stem);
  const answer = matches.length === 1 ? matches[0].answer : null;
  if (!answer || !Array.isArray(answer.values) || answer.values.length === 0)
    return null;
  if (answer.kind === "none" || answer.kind === "missing")
    return null;
  return answer.values;
};
