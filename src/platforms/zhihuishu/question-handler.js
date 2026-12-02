import { getAnswer } from "../../ai/client.js";
import { getAnswerValues } from "../../ai/parser.js";
import { useConfigStore } from "../../stores/config.js";
import { useQuestionStore } from "../../stores/question.js";
import {
  extractJudgementToken,
  extractRawTextFromElement,
  extractRawTextFromHtml,
  stripOptionLabel
} from "../../utils/dom.js";
import { BaseQuestionHandler } from "../base-handler.js";

export class ZhsQuestionHandler extends BaseQuestionHandler {
  async init() {
    this.questions = [];
    this.parseHtml();
    if (this.questions.length) {
      const questionStore = useQuestionStore();
      this.addLog(`成功解析到${this.questions.length}个题目`, "primary");
      const configStore = useConfigStore();
      for (const [index, parsedQuestion] of this.questions.entries()) {
        const question = {
          ...parsedQuestion,
          answerStatus: "searching",
          _fillFn: (q) => this.fillQuestion(q)
        };
        this.addQuestion(question);
        const answerData = await getAnswer(question);
        const values = getAnswerValues(answerData, question);
        if (values?.length) {
          question.answer = values;
          const filled = this.fillQuestion(question);
          if (filled) {
            question.answerStatus = "success";
            this.addLog(`第${index + 1}道题作答并勾选成功`, "success");
            this.addLog(
              answerData.meta?.model
                ? `作答模型:${answerData.meta.model}`
                : `状态:${String(answerData.meta?.credit_remaining ?? "AI 模型")}`,
              "primary"
            );
          } else {
            question.answerStatus = "error";
            question.answer = [`未能匹配或勾选页面选项（返回：${values.join(" | ")}）`];
            this.addLog(`第${index + 1}道题未能勾选页面选项，已暂停切题`, "danger");
            questionStore.notify();
            continue;
          }
        } else {
          this.addLog(`第${index + 1}道题作答失败：${answerData.error?.message || "未查询到答案"}`, "danger");
          question.answerStatus = "error";
          question.answer = [answerData.error?.message || "未查询到答案"];
        }
        questionStore.notify();
        const shouldAutoSwitch = configStore.platformParams.zhs.parts[0].params[0]?.value !== false;
        if (shouldAutoSwitch) {
          await this._document?.querySelectorAll(".switch-btn-box > button")[1]?.click();
        }
      }
    } else {
      this.addLog("未解析到题目，请刷新重试或进入答题页面", "danger");
    }
  }

  parseHtml() {
    if (!this._document)
      return [];
    const questionElements = this._document.querySelectorAll(".examPaper_subject");
    this.addQuestions(questionElements);
  }

  fillQuestion(question) {
    if (!this._window)
      return false;
    if (question.type === "单选题" || question.type === "多选题") {
      let matchedCount = 0;
      question.answer.forEach((answer) => {
        const optionElement = this.matchOptionByQuestion(question, String(answer)) || this.findMatchedOption(question.options, String(answer));
        if (optionElement) {
          this.clickOptionIfNeeded(optionElement);
          matchedCount += 1;
        }
      });
      return matchedCount > 0;
    } else if (question.type === "判断题") {
      const desiredToken = extractJudgementToken(null, String(question.answer[0] ?? ""));
      if (!desiredToken)
        return false;
      const desiredBool = desiredToken === "对" ? "true" : "false";
      let clicked = false;
      for (const key in question.options) {
        if (this.normalizeJudgementText(key) === desiredBool || extractJudgementToken(question.options[key], key) === desiredToken) {
          this.clickOptionIfNeeded(question.options[key]);
          clicked = true;
        }
      }
      return clicked;
    } else if (question.type === "填空题" || question.type === "简答题") {
      return this.fillTextQuestion(question);
    }
    return false;
  }

  extractOptions(optionElements, optionSelector) {
    const optionsObject = {};
    const optionTexts = [];
    optionElements.forEach((optionElement) => {
      const optionTextContent = this.removeHtml(optionElement.querySelector(optionSelector)?.innerHTML || "");
      optionsObject[optionTextContent] = optionElement;
      optionTexts.push(optionTextContent);
    });
    return [optionsObject, optionTexts];
  }

  addQuestions(questionElements) {
    questionElements.forEach((questionElement) => {
      const titleElement = questionElement?.querySelector(".subject_describe div,.smallStem_describe p");
      const shadowDom = titleElement?.__Ivue__?._data?.shadowDom;
      const questionTitle = shadowDom?.textContent || titleElement?.textContent || "";
      let searchStem = "";
      if (shadowDom && typeof shadowDom === "object" && "nodeType" in shadowDom) {
        searchStem = extractRawTextFromElement(shadowDom);
      } else if (typeof shadowDom === "string") {
        searchStem = extractRawTextFromHtml(shadowDom, this._document);
      } else if (typeof shadowDom?.innerHTML === "string") {
        searchStem = extractRawTextFromHtml(shadowDom.innerHTML, this._document);
      }
      const optionElements = questionElement?.querySelectorAll(".label");
      const [optionsObject, optionTexts] = this.extractOptions(optionElements, ".node_detail");
      const questionKind = this.inferQuestionTypeByStructure(questionElement, Array.from(optionElements), optionTexts);
      let searchOptions = Array.from(optionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".node_detail"))));
      if (questionKind === "3") {
        searchOptions = Array.from(optionElements).map((optionElement, index) => extractJudgementToken(optionElement, searchOptions[index] || optionTexts[index]) || searchOptions[index]);
      }
      this.questions.push({
        element: questionElement,
        type: this.mapQuestionType(questionKind),
        title: questionTitle,
        optionElements: Array.from(optionElements),
        optionsText: optionTexts,
        options: optionsObject,
        searchText: { stem: searchStem, options: searchOptions },
        answer: [],
        workType: "zhs",
        refer: this._window.location.href
      });
    });
  }

  mapQuestionType(type) {
    const typeMap = {
      0: "单选题",
      1: "多选题",
      2: "填空题",
      3: "判断题",
      4: "简答题",
      8: "其他"
    };
    return typeMap[type] || "其他";
  }

  clickOptionIfNeeded(optionElement) {
    const input = optionElement.querySelector("input");
    const className = optionElement.getAttribute("class") || "";
    if (input?.checked)
      return;
    if (optionElement.getAttribute("aria-checked") === "true")
      return;
    if (/\b(active|checked|selected|is-checked)\b/.test(className))
      return;
    if (optionElement.querySelector(".active, .checked, .selected, .is-checked"))
      return;
    optionElement.click();
  }

  fillTextQuestion(question) {
    const fields = [
      ...Array.from(question.element.querySelectorAll("input")),
      ...Array.from(question.element.querySelectorAll("textarea")),
      ...Array.from(question.element.querySelectorAll('[contenteditable="true"]'))
    ].filter((field) => {
      if (field instanceof HTMLInputElement) {
        const type = (field.getAttribute("type") || "text").toLowerCase();
        return ["", "text", "search", "number", "tel", "url", "email"].includes(type) && !field.disabled && !field.hidden;
      }
      return true;
    });
    if (!fields.length)
      return false;
    let filledAny = false;
    fields.forEach((field, index) => {
      const answer = String(question.answer[index] ?? question.answer[0] ?? "");
      if (answer.trim())
        filledAny = true;
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.value = answer;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      field.textContent = answer;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return filledAny;
  }
}
