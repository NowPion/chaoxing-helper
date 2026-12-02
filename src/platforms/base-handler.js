import { pageWindow } from "../runtime/bridge-client.js";
import { useConfigStore } from "../stores/config.js";
import { useLogStore } from "../stores/log.js";
import { useQuestionStore } from "../stores/question.js";

export class BaseQuestionHandler {
  constructor() {
    this._document = document;
    this._window = pageWindow;
    this.questions = [];
    this.correctNum = 0;
    const logStore = useLogStore();
    const questionStore = useQuestionStore();
    this.addLog = logStore.addLog;
    this.addQuestion = questionStore.addQuestion;
  }

  parseHtml() {
    throw new Error("请使用继承类的重写方法");
  }

  fillQuestion() {
    throw new Error("请使用继承类的重写方法");
  }

  removeHtml(html) {
    if (html == null)
      return "";
    return html
      .replace(/<((?!img|sub|sup|br)[^>]+)>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .replace(/<br\s*\/?>/g, "\n")
      .replace(/<img.*?src="(.*?)".*?>/g, '<img src="$1"/>')
      .trim();
  }

  clean(str) {
    return str.replace(/^【*?】\s*/, "").replace(/\s*（\d+\.\d+分）$/, "");
  }

  findMatchedOption(options, answer) {
    const normalizedAnswer = this.normalizeOptionMatchText(String(answer));
    if (!normalizedAnswer)
      return null;
    let bestElement = null;
    let bestScore = -1;
    for (const [optionText, optionElement] of Object.entries(options)) {
      const score = this.calculateTextSimilarity(
        this.normalizeOptionMatchText(optionText),
        normalizedAnswer
      );
      if (score > bestScore) {
        bestElement = optionElement;
        bestScore = score;
      }
    }
    if (!bestElement)
      return null;
    return bestScore >= this.getAnswerSimilarityThreshold() ? bestElement : null;
  }

  matchOptionByQuestion(question, answer) {
    const optionElements = Array.isArray(question?.optionElements) && question.optionElements.length
      ? question.optionElements
      : Object.values(question?.options || {});
    if (!optionElements.length)
      return null;
    const optionsText = Array.isArray(question?.optionsText) ? question.optionsText : Object.keys(question?.options || {});
    const searchOptions = Array.isArray(question?.searchText?.options) ? question.searchText.options : [];
    const raw = String(answer ?? "").trim();
    if (!raw)
      return null;

    const pureLetter = raw.match(/^(?:正确选项|正确答案|选项|答案|选择|选)?\s*[:：]?\s*([A-Z])\s*[.．、:：\]\)]?$/i);
    if (pureLetter) {
      const idx = pureLetter[1].toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < optionElements.length)
        return optionElements[idx];
    }

    const prefixed = raw.match(/^\s*([A-Z])\s*[.．、:：\]\)]\s*(.+)$/i);
    const strippedRaw = prefixed ? prefixed[2].trim() : raw;
    const normalizedAnswer = this.normalizeOptionMatchText(strippedRaw);
    if (!normalizedAnswer)
      return null;

    if (prefixed) {
      const idx = prefixed[1].toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < optionElements.length) {
        const normOpt = this.normalizeOptionMatchText(optionsText[idx] || "");
        const normSearch = this.normalizeOptionMatchText(searchOptions[idx] || "");
        if (normOpt === normalizedAnswer || normSearch === normalizedAnswer)
          return optionElements[idx];
      }
    }

    let bestIndex = -1;
    let bestScore = -1;
    const normalizedCandidates = optionElements.map((_, idx) => ({
      opt: this.normalizeOptionMatchText(optionsText[idx] || ""),
      search: this.normalizeOptionMatchText(searchOptions[idx] || "")
    }));

    normalizedCandidates.forEach((cand, idx) => {
      const score = Math.max(
        this.calculateTextSimilarity(cand.opt, normalizedAnswer),
        this.calculateTextSimilarity(cand.search, normalizedAnswer)
      );
      if (score > bestScore) {
        bestScore = score;
        bestIndex = idx;
      }
    });

    if (bestIndex >= 0 && bestScore >= this.getAnswerSimilarityThreshold()) {
      return optionElements[bestIndex];
    }

    // Unambiguous containment fallback when model slightly trims or expands option text
    if (normalizedAnswer.length >= 2) {
      const containMatches = [];
      normalizedCandidates.forEach((cand, idx) => {
        const hitOpt = cand.opt.length >= 2 && (cand.opt.includes(normalizedAnswer) || normalizedAnswer.includes(cand.opt));
        const hitSearch = cand.search.length >= 2 && (cand.search.includes(normalizedAnswer) || normalizedAnswer.includes(cand.search));
        if (hitOpt || hitSearch)
          containMatches.push(idx);
      });
      if (containMatches.length === 1) {
        return optionElements[containMatches[0]];
      }
    }

    return null;
  }

  inferQuestionTypeByStructure(questionElement, optionElements, optionTexts) {
    if (this.hasCheckboxControl(questionElement, optionElements))
      return "1";
    if (this.isJudgementQuestion(questionElement, optionElements, optionTexts))
      return "3";
    if (this.hasRadioControl(questionElement, optionElements))
      return "0";
    if (optionElements.length > 0)
      return "0";
    if (this.hasFillBlankControl(questionElement))
      return "2";
    if (this.hasLongTextControl(questionElement))
      return "4";
    return "8";
  }

  hasFillBlankControl(questionElement) {
    const textInputs = Array.from(questionElement.querySelectorAll("input")).filter((input) => {
      const type = (input.getAttribute("type") || "text").toLowerCase();
      return ["", "text", "search", "number", "tel", "url", "email"].includes(type) && !input.disabled && !input.hidden;
    });
    const textareas = questionElement.querySelectorAll("textarea");
    const editableElements = questionElement.querySelectorAll('[contenteditable="true"]');
    const inputLikeElements = questionElement.querySelectorAll('input, textarea, [contenteditable="true"]');
    const hasBlankCue = Array.from(inputLikeElements).some((element) => {
      const attrs = [
        element.getAttribute("class") || "",
        element.getAttribute("name") || "",
        element.getAttribute("placeholder") || ""
      ].join(" ").toLowerCase();
      return attrs.includes("blank") || attrs.includes("填空");
    });
    const hasTextCue = /(?:___+|[{（\\[][^）}\\]]*[）}\\]])/.test(questionElement.textContent || "")
      && /填|空|blank/i.test(questionElement.textContent || "");
    return textInputs.length > 0 || editableElements.length > 0 || textareas.length > 1 || hasBlankCue || (textareas.length === 1 && hasTextCue);
  }

  hasLongTextControl(questionElement) {
    return questionElement.querySelectorAll("textarea").length > 0;
  }

  hasCheckboxControl(questionElement, optionElements) {
    if (questionElement.querySelector('input[type="checkbox"]'))
      return true;
    return optionElements.some((optionElement) => this.hasControlCue(optionElement, ["checkbox", "multi", "multiple"]));
  }

  isJudgementQuestion(questionElement, optionElements, optionTexts) {
    if (optionTexts.length !== 2)
      return false;
    const judgementValues = optionTexts.map((optionText) => this.normalizeJudgementText(optionText));
    return judgementValues.includes("true") && judgementValues.includes("false") && this.hasJudgementStructureCue(questionElement, optionElements);
  }

  hasJudgementStructureCue(questionElement, optionElements) {
    const cueText = [
      this.collectElementCueText(questionElement),
      ...optionElements.map((optionElement) => this.collectElementCueText(optionElement))
    ].join(" ").toLowerCase();
    const judgementCues = ["judge", "judgement", "judgment", "truefalse", "true-false", "true_false", "判断", "对错"];
    if (judgementCues.some((cue) => cueText.includes(cue)))
      return true;
    const optionAriaLabels = optionElements.map((optionElement) => [
      optionElement.getAttribute("aria-label"),
      optionElement.querySelector("[aria-label]")?.getAttribute("aria-label")
    ].filter(Boolean).join(" ")).join(" ");
    return optionAriaLabels.includes("对选择") && optionAriaLabels.includes("错选择");
  }

  hasRadioControl(questionElement, optionElements) {
    if (questionElement.querySelector('input[type="radio"]'))
      return true;
    return optionElements.some((optionElement) => this.hasControlCue(optionElement, ["radio"]));
  }

  hasControlCue(optionElement, cues) {
    const cueText = this.collectElementCueText(optionElement).toLowerCase();
    return cues.some((cue) => cueText.includes(cue));
  }

  collectElementCueText(element) {
    const cueAttributes = [
      "aria-label",
      "class",
      "data",
      "data-qtype",
      "data-question-type",
      "data-type",
      "name",
      "role",
      "type",
      "value"
    ];
    const cueElements = [
      element,
      ...Array.from(element.querySelectorAll(cueAttributes.map((attribute) => `[${attribute}]`).join(",")))
    ];
    return cueElements
      .flatMap((cueElement) => cueAttributes.map((attribute) => cueElement.getAttribute(attribute) || ""))
      .filter(Boolean)
      .join(" ");
  }

  getAnswerSimilarityThreshold() {
    const configStore = useConfigStore();
    const thresholdParam = configStore.otherParams.params.find((param) => param.name.includes("相似"));
    const threshold = Number(thresholdParam?.value ?? 85);
    if (!Number.isFinite(threshold))
      return 85;
    return Math.min(100, Math.max(0, threshold));
  }

  normalizeOptionMatchText(text) {
    return this.clean(this.removeHtml(text))
      .replace(/<img\s+src=["']?([^"'>\s]+).*?>/gi, "$1")
      .replace(/&[a-z]+;/gi, "")
      .replace(/^[a-z]\s*[.．、：\]]\s*/i, "")
      .replace(/[\s\u00a0]+/g, "")
      .replace(/[,.，。、：；？！'""''「」【】《》（）()[\]{}【】<>]/g, "")
      .toLowerCase();
  }

  calculateTextSimilarity(left, right) {
    if (!left || !right)
      return 0;
    if (left === right)
      return 100;
    const leftChars = Array.from(left);
    const rightChars = Array.from(right);
    const distance = this.getLevenshteinDistance(leftChars, rightChars);
    const maxLength = Math.max(leftChars.length, rightChars.length);
    return Math.round((1 - distance / maxLength) * 100);
  }

  getLevenshteinDistance(left, right) {
    const distances = Array.from({ length: left.length + 1 }, (_, index) => index);
    right.forEach((rightChar, rightIndex) => {
      let previous = distances[0];
      distances[0] = rightIndex + 1;
      left.forEach((leftChar, leftIndex) => {
        const current = distances[leftIndex + 1];
        distances[leftIndex + 1] = leftChar === rightChar ? previous : Math.min(previous, distances[leftIndex], current) + 1;
        previous = current;
      });
    });
    return distances[left.length];
  }

  normalizeJudgementText(optionText) {
    const text = this.clean(optionText).replace(/[.．、：\s]/g, "").toLowerCase();
    if (/^(a)?(正确|是|对|√|t|true|right)$/.test(text))
      return "true";
    if (/^(b)?(错误|否|错|×|x|f|false|wrong)$/.test(text))
      return "false";
    return "";
  }
}
