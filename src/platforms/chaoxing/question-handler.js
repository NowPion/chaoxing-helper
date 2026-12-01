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

export class CxQuestionHandler extends BaseQuestionHandler {
  constructor(type, iframe) {
    super();
    this.type = type;
    if (iframe) {
      this._document = iframe.contentDocument;
      this._window = iframe.contentWindow;
    }
  }

  async init(isCurrent = () => true) {
    if (!isCurrent())
      return 0;
    this.questions = [];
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
        this.addQuestion(question);
        const answerData = await getAnswer(question);
        if (!isCurrent())
          return 0;
        const values = getAnswerValues(answerData, question);
        if (values?.length) {
          question.answer = values;
          question.answerStatus = "success";
          this.fillQuestion(question);
          this.addLog(`第${index + 1}道题作答成功`, "success");
          this.addLog(
            answerData.meta?.model
              ? `作答模型:${answerData.meta.model}`
              : `状态:${String(answerData.meta?.credit_remaining ?? "AI 模型")}`,
            "primary"
          );
          this.correctNum += 1;
        } else {
          this.addLog(`第${index + 1}道题作答失败：${answerData.error?.message || "未查询到答案"}`, "danger");
          question.answerStatus = "error";
          question.answer = [answerData.error?.message || "未查询到答案"];
        }
        questionStore.notify();
      }
    } else {
      this.addLog("未解析到题目，请进入正确页面", "danger");
    }
    return this.questions.length ? (this.correctNum / this.questions.length) * 100 : 0;
  }

  parseHtml() {
    if (!this._document)
      return [];
    if (["zj"].includes(this.type)) {
      const questionElements = this._document.querySelectorAll(".TiMu");
      this.addQuestions(questionElements);
    } else if (["zy", "ks"].includes(this.type)) {
      const questionElements = this._document.querySelectorAll(".questionLi");
      this.addQuestions(questionElements);
    }
  }

  fillQuestion(question) {
    if (!this._window)
      return;
    if (question.type === "0" || question.type === "1") {
      question.answer.forEach((answer) => {
        const optionElement = this.findMatchedOption(question.options, String(answer));
        if (!optionElement)
          return;
        if (["zj", "zy"].includes(this.type)) {
          if (optionElement.getAttribute("aria-checked") === "true")
            return;
          optionElement.click();
        } else if (["ks"].includes(this.type)) {
          if (optionElement.querySelector(".check_answer") || optionElement.querySelector(".check_answer_dx"))
            return;
          optionElement.click();
        }
      });
    } else if (question.type === "2") {
      const textareaElements = question.element.querySelectorAll("textarea");
      if (textareaElements.length === 0)
        return;
      textareaElements.forEach((textareaElement, index) => {
        const value = String(question.answer[index] ?? "");
        try {
          const ueditor = this._window.UE.getEditor(textareaElement.name);
          ueditor.setContent(value);
        } catch {
          textareaElement.value = value;
          textareaElement.dispatchEvent(new Event("input", { bubbles: true }));
          textareaElement.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    } else if (question.type === "3") {
      let answer = "true";
      if (String(question.answer[0]).match(/(^|,)(正确|是|对|√|T|ri|right|true)(,|$)/)) {
        answer = "true";
      } else if (String(question.answer[0]).match(/(^|,)(错误|否|错|×|F|wr|wrong|false)(,|$)/)) {
        answer = "false";
      }
      const trueOrFalse = { true: "对", false: "错" };
      for (const key in question.options) {
        if (["zj", "zy"].includes(this.type)) {
          if (question.options[key].getAttribute("aria-label")?.includes(`${trueOrFalse[answer]}选择`)) {
            if (question.options[key].getAttribute("aria-checked") === "true")
              return;
            question.options[key]?.click();
          }
        } else if (["ks"].includes(this.type)) {
          const optionElement = question.options[key].querySelector(`span[data='${answer}']`);
          if (optionElement?.querySelector(".check_answer"))
            return;
          optionElement?.click();
        }
      }
    } else if (question.type === "4" || question.type === "6") {
      const textareaElement = question.element.querySelector("textarea");
      if (!textareaElement)
        return;
      const answerText = String(question.answer[0] ?? "");
      try {
        const ueditor = this._window.UE.getEditor(textareaElement.name);
        ueditor.setContent(answerText);
      } catch {
        textareaElement.value = answerText;
        textareaElement.dispatchEvent(new Event("input", { bubbles: true }));
        textareaElement.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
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
      let questionTitle = "";
      let optionElements = [];
      let optionsObject = {};
      let optionTexts = [];
      let searchStem = "";
      let searchOptions = [];
      if (["zy", "ks"].includes(this.type)) {
        const titleElement = questionElement?.querySelector("h3")?.innerHTML || "";
        const colorShallowElement = questionElement.querySelector(".colorShallow")?.outerHTML || "";
        const titleSource = titleElement.split(colorShallowElement || "")[1] || "";
        questionTitle = this.removeHtml(titleSource);
        const searchTitleSource = colorShallowElement ? titleSource : titleElement;
        searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(searchTitleSource, this._document));
        const matchedOptionElements = questionElement.querySelectorAll(".answerBg");
        optionElements = Array.from(matchedOptionElements);
        [optionsObject, optionTexts] = this.extractOptions(matchedOptionElements, ".answer_p");
        searchOptions = Array.from(matchedOptionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".answer_p"))));
      } else if (["zj"].includes(this.type)) {
        const titleSource = questionElement.querySelector(".fontLabel")?.innerHTML || "";
        questionTitle = this.removeHtml(titleSource);
        searchStem = stripQuestionTypeLabel(extractRawTextFromHtml(titleSource, this._document));
        const matchedOptionElements = questionElement.querySelectorAll('[class*="before-after"]');
        optionElements = Array.from(matchedOptionElements);
        [optionsObject, optionTexts] = this.extractOptions(matchedOptionElements, ".fl.after");
        searchOptions = Array.from(matchedOptionElements).map((optionElement) => stripOptionLabel(extractRawTextFromElement(optionElement.querySelector(".fl.after"))));
      }
      const questionKind = this.inferQuestionTypeByStructure(questionElement, optionElements, optionTexts);
      if (questionKind === "3") {
        searchOptions = optionElements.map((optionElement, index) => extractJudgementToken(optionElement, searchOptions[index] || optionTexts[index]) || searchOptions[index]);
      }
      this.questions.push({
        element: questionElement,
        type: questionKind,
        title: this.clean(questionTitle),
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
