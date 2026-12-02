import { removeCachedAnswer, setCachedAnswer } from "../../ai/cache.js";
import { getAnswer } from "../../ai/client.js";
import { getAnswerValues } from "../../ai/parser.js";
import { useQuestionStore } from "../../stores/question.js";
import {
  extractJudgementToken,
  extractRawTextFromElement,
  extractRawTextFromHtml,
  stripOptionLabel,
  stripQuestionTypeLabel
} from "../../utils/dom.js";
import { BaseQuestionHandler } from "../base-handler.js";

const SELECTED_OPTION_SELECTOR = ".check_answer, .check_answer_dx, .Hover, .active, .checked, .selected, .is-checked, .cur";
const waitTick = (ms = 35) => new Promise((resolve) => setTimeout(resolve, ms));

export class CxQuestionHandler extends BaseQuestionHandler {
  constructor(type, iframe) {
    super();
    this.type = type;
    this.liveQuestions = [];
    if (iframe) {
      this._document = iframe.contentDocument;
      this._window = iframe.contentWindow;
    }
  }

  async init(isCurrent = () => true) {
    if (!isCurrent())
      return 0;
    this.questions = [];
    this.liveQuestions = [];
    this.correctNum = 0;
    this.parseHtml();
    if (this.questions.length) {
      const questionStore = useQuestionStore();
      this.addLog(`成功解析到${this.questions.length}个题目`, "primary");
      for (const [index, parsedQuestion] of this.questions.entries()) {
        if (!isCurrent())
          return 0;
        const question = {
          ...parsedQuestion,
          answerStatus: "searching",
          _fillFn: (q) => this.fillQuestion(q)
        };
        this.liveQuestions.push(question);
        this.addQuestion(question);

        let answerData = await getAnswer(question);
        if (!isCurrent())
          return 0;
        let values = getAnswerValues(answerData, question);
        let filled = false;

        if (values?.length) {
          question.answer = values;
          filled = await this.fillQuestion(question);
        }

        // If AI returned values that could not match/select any option on page, evict cache and retry once with strict option constraint
        if (!filled && isCurrent()) {
          if (values?.length) {
            removeCachedAnswer(question);
          }
          const optCount = question.optionElements?.length || question.optionsText?.length || 0;
          if (optCount > 0 && (values?.length || answerData?.meta?.cached)) {
            const maxLetter = String.fromCharCode(64 + Math.min(optCount, 26));
            const extraHint = question.type === "3"
              ? '请严格只输出 {"answers": ["对"]} 或 {"answers": ["错"]}。'
              : `上一次回答未能匹配任何页面选项，请严格只从选项字母 A-${maxLetter} 中选择并返回，例如 {"answers": ["A"]}，禁止输出选项外的文字。`;
            this.addLog(`第${index + 1}道题首次未能勾选选项，正在重新校对作答…`, "warning");
            const retryData = await getAnswer(question, { bypassCache: true, skipDelay: true, extraHint });
            if (!isCurrent())
              return 0;
            const retryValues = getAnswerValues(retryData, question);
            if (retryValues?.length) {
              answerData = retryData;
              values = retryValues;
              question.answer = retryValues;
              filled = await this.fillQuestion(question);
              if (filled) {
                setCachedAnswer(question, retryValues, retryData.meta?.model);
              }
            }
          }
        }

        if (filled) {
          question.answerStatus = "success";
          this.addLog(`第${index + 1}道题作答并勾选成功`, "success");
          this.addLog(
            answerData.meta?.model
              ? `作答模型:${answerData.meta.model}`
              : `状态:${String(answerData.meta?.credit_remaining ?? "AI 模型")}`,
            "primary"
          );
          this.correctNum += 1;
        } else {
          removeCachedAnswer(question);
          const reason = values?.length
            ? `未能匹配或勾选页面选项（返回：${values.join(" | ")}）`
            : (answerData.error?.message || "未查询到答案");
          this.addLog(`第${index + 1}道题作答未完成：${reason}`, "danger");
          question.answerStatus = "error";
          question.answer = [reason];
        }
        questionStore.notify();
      }
    } else {
      this.addLog("未解析到题目，请进入正确页面", "danger");
    }
    return this.questions.length ? (this.correctNum / this.questions.length) * 100 : 0;
  }

  getUnansweredCount() {
    const list = this.liveQuestions.length ? this.liveQuestions : this.questions;
    if (!list.length)
      return 0;
    return list.filter((q) => q.answerStatus !== "success" || !this.isQuestionAnsweredInDom(q)).length;
  }

  parseHtml() {
    if (!this._document)
      return [];
    const primarySelector = this.type === "zj" ? ".TiMu" : ".questionLi";
    const fallbackSelector = this.type === "zj" ? ".questionLi" : ".TiMu";
    let questionElements = this._document.querySelectorAll(primarySelector);
    if (!questionElements.length) {
      questionElements = this._document.querySelectorAll(fallbackSelector);
    }
    this.addQuestions(questionElements);
  }

  isOptionSelected(optionElement) {
    if (!optionElement)
      return false;
    const input = optionElement.querySelector('input[type="radio"], input[type="checkbox"]');
    if (input?.checked)
      return true;
    if (optionElement.getAttribute("aria-checked") === "true" || optionElement.querySelector('[aria-checked="true"]'))
      return true;
    if (typeof optionElement.matches === "function" && optionElement.matches(SELECTED_OPTION_SELECTOR))
      return true;
    return Boolean(optionElement.querySelector(SELECTED_OPTION_SELECTOR));
  }

  async setOptionSelected(optionElement, shouldSelect) {
    if (!optionElement)
      return false;
    if (this.isOptionSelected(optionElement) === shouldSelect)
      return true;

    const clickTargets = [
      optionElement,
      optionElement.querySelector("span.num_option, span.num_option_dx"),
      optionElement.querySelector('input[type="radio"], input[type="checkbox"]'),
      optionElement.querySelector("a.fl.after, .fl.after, .answer_p, label")
    ].filter(Boolean);

    const seen = new Set();
    for (const target of clickTargets) {
      if (seen.has(target))
        continue;
      seen.add(target);
      try {
        target.click();
      } catch {
      }
      if (this.isOptionSelected(optionElement) === shouldSelect)
        return true;
      await waitTick();
      if (this.isOptionSelected(optionElement) === shouldSelect)
        return true;
    }
    return this.isOptionSelected(optionElement) === shouldSelect;
  }

  matchJudgementOption(question, rawAnswer) {
    const desiredToken = extractJudgementToken(null, String(rawAnswer ?? ""));
    if (!desiredToken)
      return null;
    const desiredBool = desiredToken === "对" ? "true" : "false";
    const optionElements = question.optionElements || Object.values(question.options || {});

    for (let idx = 0; idx < optionElements.length; idx++) {
      const optEl = optionElements[idx];
      if (
        optEl.getAttribute("data") === desiredBool
        || optEl.querySelector(`span[data="${desiredBool}"], input[value="${desiredBool}"]`)
        || optEl.querySelector(desiredToken === "对" ? "i.ri" : "i.wr")
      ) {
        return optEl;
      }
      const optToken = extractJudgementToken(
        optEl,
        question.optionsText?.[idx] || question.searchText?.options?.[idx] || ""
      );
      if (optToken === desiredToken)
        return optEl;
    }
    return null;
  }

  collectEditableFields(questionElement) {
    if (!questionElement)
      return [];
    const textareas = Array.from(questionElement.querySelectorAll("textarea"));
    if (textareas.length > 0)
      return textareas;
    const inputs = Array.from(questionElement.querySelectorAll("input")).filter((input) => {
      const type = (input.getAttribute("type") || "text").toLowerCase();
      return ["", "text", "search", "number", "tel", "url", "email"].includes(type) && !input.disabled && !input.hidden;
    });
    if (inputs.length > 0)
      return inputs;
    return Array.from(questionElement.querySelectorAll('[contenteditable="true"]'));
  }

  fillTextControls(question, answers, singleFieldOnly = false) {
    const allFields = this.collectEditableFields(question.element);
    if (!allFields.length)
      return false;
    const fields = singleFieldOnly ? [allFields[0]] : allFields;
    let filledAny = false;

    fields.forEach((field, index) => {
      const value = String(answers?.[index] ?? answers?.[0] ?? "").trim();
      if (!value)
        return;
      filledAny = true;
      const tagName = (field.tagName || "").toUpperCase();
      if (tagName === "TEXTAREA") {
        try {
          const editorKey = field.name || field.id;
          const ueditor = editorKey ? this._window?.UE?.getEditor?.(editorKey) : null;
          if (ueditor) {
            if (typeof ueditor.ready === "function") {
              ueditor.ready(() => ueditor.setContent(value));
            } else {
              ueditor.setContent?.(value);
            }
          }
        } catch {
        }
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (tagName === "INPUT") {
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        field.textContent = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    return filledAny && this.isQuestionAnsweredInDom(question);
  }

  isQuestionAnsweredInDom(question) {
    if (!question?.element)
      return false;
    const optionElements = question.optionElements || Object.values(question.options || {});
    if (question.type === "0" || question.type === "1" || question.type === "3" || optionElements.length > 0) {
      return optionElements.some((optEl) => this.isOptionSelected(optEl));
    }
    const fields = this.collectEditableFields(question.element);
    if (!fields.length)
      return false;
    return fields.some((field) => {
      const tagName = (field.tagName || "").toUpperCase();
      if (tagName === "TEXTAREA") {
        if (String(field.value || "").trim())
          return true;
        try {
          const editorKey = field.name || field.id;
          const content = editorKey ? this._window?.UE?.getEditor?.(editorKey)?.getContentTxt?.() : "";
          if (String(content || "").trim())
            return true;
        } catch {
        }
        return false;
      }
      if (tagName === "INPUT")
        return Boolean(String(field.value || "").trim());
      return Boolean(String(field.textContent || "").trim());
    });
  }

  async fillQuestion(question) {
    if (!this._window || !question)
      return false;

    if (question.type === "0") {
      const target = this.matchOptionByQuestion(question, question.answer?.[0]);
      if (!target)
        return false;
      return this.setOptionSelected(target, true);
    }

    if (question.type === "1") {
      const answers = Array.isArray(question.answer) ? question.answer : [];
      if (!answers.length)
        return false;
      const matched = answers.map((ans) => this.matchOptionByQuestion(question, ans));
      if (matched.some((el) => !el))
        return false;
      const targetSet = new Set(matched);
      if (!targetSet.size)
        return false;

      const allOptions = question.optionElements || Object.values(question.options || {});
      for (const optEl of allOptions) {
        if (!targetSet.has(optEl) && this.isOptionSelected(optEl)) {
          await this.setOptionSelected(optEl, false);
        }
      }
      for (const optEl of targetSet) {
        await this.setOptionSelected(optEl, true);
      }
      return Array.from(targetSet).every((optEl) => this.isOptionSelected(optEl));
    }

    if (question.type === "2") {
      return this.fillTextControls(question, question.answer, false);
    }

    if (question.type === "3") {
      const target = this.matchJudgementOption(question, question.answer?.[0]);
      if (!target)
        return false;
      return this.setOptionSelected(target, true);
    }

    if (question.type === "4" || question.type === "6") {
      return this.fillTextControls(question, question.answer, true);
    }

    if (question.optionElements?.length > 0) {
      const target = this.matchOptionByQuestion(question, question.answer?.[0]);
      if (!target)
        return false;
      return this.setOptionSelected(target, true);
    }

    return this.fillTextControls(question, question.answer, false);
  }

  extractOptions(optionElements, optionSelector) {
    const optionsObject = {};
    const optionTexts = [];
    Array.from(optionElements).forEach((optionElement, index) => {
      const target = optionElement.querySelector(optionSelector) || optionElement;
      const optionTextContent = this.removeHtml(target?.innerHTML || "");
      const key = Object.prototype.hasOwnProperty.call(optionsObject, optionTextContent) && optionTextContent === ""
        ? `__opt_${index}`
        : optionTextContent;
      optionsObject[key] = optionElement;
      optionTexts.push(optionTextContent);
    });
    return [optionsObject, optionTexts];
  }

  resolveTiMuOptionElements(questionElement) {
    const candidates = [
      '[class*="before-after"]',
      ".Zy_ulTop > li",
      ".Zy_ulTop li",
      ".Zy_ulBottom > li",
      ".Zy_ulBottom li",
      ".answerBg"
    ];
    for (const selector of candidates) {
      const found = questionElement.querySelectorAll(selector);
      if (found.length > 0)
        return Array.from(found);
    }
    return Array.from(questionElement.querySelectorAll("li")).filter((li) => (
      li.querySelector('input[type="radio"], input[type="checkbox"], a.after, .fl.after')
    ));
  }

  addQuestions(questionElements) {
    questionElements.forEach((questionElement) => {
      let questionTitle = "";
      let optionElements = [];
      let optionsObject = {};
      let optionTexts = [];
      let searchStem = "";
      let searchOptions = [];

      const isQuestionLiStyle = questionElement.classList?.contains("questionLi") || Boolean(questionElement.querySelector(".answerBg") && !questionElement.classList?.contains("TiMu"));

      if (isQuestionLiStyle) {
        const titleElement = questionElement?.querySelector("h3")?.innerHTML || "";
        const colorShallowElement = questionElement.querySelector(".colorShallow")?.outerHTML || "";
        const titleSource = colorShallowElement ? (titleElement.split(colorShallowElement)[1] || titleElement) : titleElement;
        questionTitle = this.removeHtml(titleSource);
        searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(titleSource, this._document));
        optionElements = Array.from(questionElement.querySelectorAll(".answerBg"));
        [optionsObject, optionTexts] = this.extractOptions(optionElements, ".answer_p");
        searchOptions = optionElements.map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".answer_p") || optionElement)));
      } else {
        const titleEl = questionElement.querySelector(".fontLabel, .Zy_TItle .clearfix, .Zy_TItle");
        const titleSource = titleEl?.innerHTML || "";
        questionTitle = this.removeHtml(titleSource);
        searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(titleSource, this._document));
        optionElements = this.resolveTiMuOptionElements(questionElement);
        [optionsObject, optionTexts] = this.extractOptions(optionElements, ".fl.after, a.after, .answer_p, label");
        searchOptions = optionElements.map((optionElement) => {
          const textNode = optionElement.querySelector(".fl.after, a.after, .answer_p, label") || optionElement;
          return stripOptionLabel(extractRawTextFromElement(textNode));
        });
      }

      const questionKind = this.inferQuestionTypeByStructure(questionElement, optionElements, optionTexts);
      if (questionKind === "3") {
        searchOptions = optionElements.map((optionElement, index) => (
          extractJudgementToken(optionElement, searchOptions[index] || optionTexts[index]) || searchOptions[index]
        ));
      }

      this.questions.push({
        element: questionElement,
        type: questionKind,
        title: this.clean(questionTitle),
        optionElements,
        optionsText: optionTexts,
        options: optionsObject,
        searchText: { stem: searchStem, options: searchOptions },
        answer: [],
        workType: this.type,
        refer: this._window.location.href
      });
    });
  }
}
