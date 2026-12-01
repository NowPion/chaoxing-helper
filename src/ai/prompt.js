export const normalizeQuestionKind = (type) => {
  const raw = String(type ?? "").trim();
  if (raw === "0" || raw.includes("单选"))
    return "single";
  if (raw === "1" || raw.includes("多选"))
    return "multiple";
  if (raw === "2" || raw.includes("填空"))
    return "blank";
  if (raw === "3" || raw.includes("判断"))
    return "judgement";
  if (raw === "4" || raw === "6" || raw.includes("简答") || raw.includes("论述") || raw.includes("问答"))
    return "short";
  return "other";
};

export const countBlankFields = (question) => {
  const el = question?.element;
  if (!el || typeof el.querySelectorAll !== "function")
    return 0;
  const textareas = el.querySelectorAll("textarea").length;
  if (textareas > 0)
    return textareas;
  const inputs = Array.from(el.querySelectorAll("input")).filter((input) => {
    const t = (input.getAttribute("type") || "text").toLowerCase();
    return ["", "text", "search", "number", "tel", "url", "email"].includes(t) && !input.disabled && !input.hidden;
  }).length;
  if (inputs > 0)
    return inputs;
  return el.querySelectorAll('[contenteditable="true"]').length;
};

export const getCourseContext = () => {
  try {
    if (typeof document === "undefined")
      return "";
    const selectors = [
      ".coursetitle",
      ".course-name",
      ".courseName",
      ".prev_title",
      ".chapter_title",
      ".exam-title",
      ".title-txt",
      "h1"
    ];
    const parts = [];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      const text = el?.textContent;
      if (text && text.trim()) {
        const cleanText = text.replace(/\s+/g, " ").trim();
        if (cleanText.length >= 2 && cleanText.length <= 80 && !parts.includes(cleanText)) {
          parts.push(cleanText);
          if (parts.length >= 2)
            break;
        }
      }
    }
    const docTitle = (document.title || "").replace(/\s+/g, " ").trim();
    if (docTitle && docTitle.length <= 80 && !parts.some((p) => docTitle.includes(p))) {
      parts.push(docTitle);
    }
    return parts.slice(0, 2).join(" / ");
  } catch {
    return "";
  }
};

export const extractQuestionImageUrls = (question) => {
  const stem = String(question?.searchText?.stem ?? question?.title ?? "");
  const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
  const sources = [stem, ...(Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "")) : [])];
  const baseHref = question?.refer || (typeof window !== "undefined" ? window.location.href : "https://mooc1.chaoxing.com/");
  const urls = [];
  const seen = new Set();
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
  for (const srcText of sources) {
    let match;
    while ((match = imgRegex.exec(srcText)) !== null) {
      const rawSrc = match[1].trim();
      if (!rawSrc)
        continue;
      try {
        const resolved = rawSrc.startsWith("data:image/") ? rawSrc : new URL(rawSrc, baseHref).toString();
        if ((resolved.startsWith("http://") || resolved.startsWith("https://") || resolved.startsWith("data:image/")) && !seen.has(resolved)) {
          seen.add(resolved);
          urls.push(resolved);
          if (urls.length >= 4)
            return urls;
        }
      } catch {
      }
    }
  }
  return urls;
};

export const buildQuestionMessages = (question, imageDataUrls = [], extraHint = "") => {
  const kind = normalizeQuestionKind(question?.type);
  const stem = String(question?.searchText?.stem ?? question?.title ?? "").trim();
  const rawOptions = question?.searchText?.options ?? question?.optionsText ?? [];
  const options = Array.isArray(rawOptions) ? rawOptions.map((item) => String(item ?? "").trim()) : [];
  const kindLabelMap = {
    single: "单选题",
    multiple: "多选题",
    blank: "填空题",
    judgement: "判断题",
    short: "简答题",
    other: "其他题"
  };
  const courseContext = getCourseContext();
  const lines = [];
  if (courseContext)
    lines.push(`课程上下文：${courseContext}`);
  lines.push(`题型：${kindLabelMap[kind]}`);
  lines.push(`题干：${stem}`);
  if (options.length > 0 && (kind === "single" || kind === "multiple" || kind === "judgement")) {
    lines.push("选项：");
    options.forEach((opt, index) => {
      lines.push(`${String.fromCharCode(65 + index)}. ${opt}`);
    });
  }
  if (kind === "blank") {
    const blankCount = countBlankFields(question);
    if (blankCount > 0)
      lines.push(`填空数量：共 ${blankCount} 个空，请按顺序返回 ${blankCount} 个答案。`);
  }
  if (imageDataUrls.length > 0) {
    lines.push(`已附上题目相关的 ${imageDataUrls.length} 张图片，请结合图片中的公式、图表或文字作答。`);
  }
  if (extraHint) {
    lines.push(`补充要求：${extraHint}`);
  }
  const systemPrompt = [
    "你是严谨的高准确率课程答题助手。请仅输出严格合法的 JSON 对象，不要输出任何解释、思考过程或 Markdown 代码块。",
    '固定返回格式：{"answers": ["..."]}',
    "作答规则：",
    '1. 单选题：answers 必须只包含 1 个正确选项字母，例如 {"answers": ["A"]}。',
    '2. 多选题：answers 包含所有正确选项字母数组，例如 {"answers": ["A", "C"]}。',
    '3. 判断题：answers 必须只包含 ["对"] 或 ["错"]。',
    "4. 填空题：按空的顺序在 answers 中依次填入每个空的准确文本，不要带多余前缀或标点。",
    "5. 简答题/其他题：answers 包含 1 个简洁、切中要点的作答文本。"
  ].join("\n");
  const userContent = imageDataUrls.length > 0 ? [
    { type: "text", text: lines.join("\n") },
    ...imageDataUrls.map((url) => ({ type: "image_url", image_url: { url } }))
  ] : lines.join("\n");
  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent }
  ];
};
