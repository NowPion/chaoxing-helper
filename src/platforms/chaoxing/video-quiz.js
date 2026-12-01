import { getAnswerValues } from "../../ai/parser.js";
import {
  extractJudgementToken,
  extractRawTextFromElement,
  extractRawTextFromHtml,
  stripOptionLabel,
  stripQuestionTypeLabel
} from "../../utils/dom.js";

const VIDEO_QUIZ_INPUTS = '.ans-videoquiz-opt input[type="radio"], .ans-videoquiz-opt input[type="checkbox"], input[name="ans-videoquiz-opt"][type="radio"], input[name="ans-videoquiz-opt"][type="checkbox"]';

export const parseVideoQuiz = (root, inputs) => {
  const titles = root.querySelectorAll(".tkItem_title, .ans-videoquiz-title");
  if (titles.length !== 1 || !inputs.length || new Set(inputs.map((input) => `${input.type}:${input.name}`)).size !== 1)
    return null;
  const stem = stripQuestionTypeLabel(extractRawTextFromElement(titles[0]));
  const rows = inputs.map((input) => input.closest("label, .ans-videoquiz-opt") || input);
  const texts = rows.map((row, index) => {
    const raw = extractRawTextFromElement(row);
    const withoutLabel = stripOptionLabel(raw);
    return raw === withoutLabel ? raw.replace(new RegExp(`^\\s*${String.fromCharCode(65 + index)}\\s+(?=\\S)`), "") : withoutLabel;
  });
  if (!stem.trim() || texts.some((text) => !text.trim()))
    return null;
  const judgements = texts.map((text) => extractJudgementToken(null, text));
  const isJudgement = inputs[0].type === "radio" && texts.length === 2 && judgements.includes("对") && judgements.includes("错");
  const type = inputs[0].type === "checkbox" ? "1" : isJudgement ? "3" : "0";
  return {
    inputs,
    texts,
    judgements,
    question: {
      element: root,
      type,
      title: stem,
      options: Object.fromEntries(texts.map((text, index) => [text, rows[index]])),
      optionsText: texts,
      searchText: { stem, options: isJudgement ? judgements : texts },
      answer: [],
      answerStatus: "searching",
      workType: "video",
      refer: root.ownerDocument.URL
    }
  };
};

const normalize = (text, documentRef) => stripOptionLabel(extractRawTextFromHtml(text, documentRef))
  .replace(/<img\s+src="([^"]*)">/g, "$1")
  .replace(/[\s\u00a0]+/g, "")
  .toLowerCase();

const similarity = (left, right) => {
  if (!left || !right)
    return 0;
  if (left === right)
    return 100;
  const a = Array.from(left);
  const b = Array.from(right);
  const distances = Array.from({ length: a.length + 1 }, (_, i) => i);
  b.forEach((character, row) => {
    let diagonal = distances[0];
    distances[0] = row + 1;
    a.forEach((other, column) => {
      const above = distances[column + 1];
      distances[column + 1] = character === other ? diagonal : Math.min(diagonal, above, distances[column]) + 1;
      diagonal = above;
    });
  });
  return Math.round((1 - distances[a.length] / Math.max(a.length, b.length)) * 100);
};

export const matchVideoQuizAnswers = (parsed, answers, threshold = 85) => {
  if (!answers.length || (parsed.question.type !== "1" && answers.length !== 1))
    return null;
  const documentRef = parsed.question.element.ownerDocument;
  const texts = parsed.texts.map((text) => normalize(text, documentRef));
  const minimum = Number.isFinite(threshold) ? Math.max(0, Math.min(100, threshold)) : 85;
  const selected = new Set();
  for (const answer of answers) {
    if (!["string", "number", "boolean"].includes(typeof answer))
      return null;
    const raw = String(answer).trim();
    const normalized = normalize(raw, documentRef);
    if (!normalized)
      return null;
    let matches;
    if (parsed.question.type === "3") {
      const token = extractJudgementToken(null, raw);
      matches = token ? parsed.judgements.flatMap((value, index) => (value === token ? [index] : [])) : [];
    } else {
      matches = texts.flatMap((text, index) => (text === normalized ? [index] : []));
    }
    const letter = raw.match(/^([A-Z])[.．、:：\]\)]?$/i);
    if (letter) {
      const index = letter[1].toUpperCase().charCodeAt(0) - 65;
      if (index < parsed.inputs.length)
        matches = [...new Set([...matches, index])];
    }
    if (!matches.length && !letter && parsed.question.type !== "3") {
      const scores = texts.map((text) => similarity(text, normalized));
      const best = Math.max(...scores);
      if (best >= minimum && best > 0)
        matches = scores.flatMap((score, index) => (score === best ? [index] : []));
    }
    if (matches.length !== 1)
      return null;
    selected.add(parsed.inputs[matches[0]]);
  }
  return selected.size ? selected : null;
};

const applyVideoQuizAnswers = (parsed, selected, isCurrent) => {
  if (parsed.inputs.some((input) => input.disabled && input.checked !== selected.has(input)))
    return false;
  for (const input of parsed.inputs) {
    if (!isCurrent() || !input.isConnected)
      return false;
    const wanted = selected.has(input);
    if (input.checked === wanted)
      continue;
    if (input.type === "checkbox" || wanted)
      input.click();
  }
  return isCurrent() && parsed.inputs.every((input) => input.checked === selected.has(input));
};

const visible = (element) => {
  if (!element.isConnected || !element.getClientRects().length)
    return false;
  const view = element.ownerDocument.defaultView;
  for (let current = element; current; current = current.parentElement) {
    const style = view?.getComputedStyle(current);
    if (
      current.hidden
      || current.getAttribute("aria-hidden") === "true"
      || style?.display === "none"
      || style?.visibility === "hidden"
      || style?.visibility === "collapse"
    ) {
      return false;
    }
  }
  return true;
};

const usable = (element) => !!element && visible(element) && !element.matches(':disabled, [disabled], [aria-disabled="true"], .disabled');
const findQuiz = (documentRef) => Array.from(documentRef.querySelectorAll(".ans-videoquiz")).find(visible);

const questionKey = (root) => JSON.stringify([
  root.getAttribute("data-question-id"),
  Array.from(root.querySelectorAll(".tkItem_title, .ans-videoquiz-title, .ans-videoquiz-opt")).map((element) => [
    element.textContent,
    Array.from(element.querySelectorAll("img")).map((image) => image.getAttribute("src"))
  ]),
  Array.from(root.querySelectorAll(VIDEO_QUIZ_INPUTS)).map((input) => [input.name, input.type, input.value])
]);

export const watchVideoQuiz = (options) => {
  const { document: documentRef, signal } = options;
  let state;
  let disposed = false;
  let timer;
  let poll;
  let observer;

  const cancelPending = () => {
    if (timer !== undefined)
      clearTimeout(timer);
    timer = undefined;
  };

  const cancelSearch = () => {
    const request = state?.request;
    if (request && state?.question?.answerStatus === "searching" && !signal.aborted && options.isCurrent()) {
      state.question.answerStatus = "error";
      state.question.answer = ["题目已关闭或查询已取消"];
    }
    if (state)
      state.request = undefined;
    request?.abort();
  };

  const dispose = () => {
    if (disposed)
      return;
    disposed = true;
    cancelPending();
    cancelSearch();
    if (poll !== undefined)
      clearInterval(poll);
    observer?.disconnect();
    documentRef.removeEventListener("click", trackManualClick, true);
    signal.removeEventListener("abort", dispose);
    state = undefined;
  };

  const current = () => !disposed && !signal.aborted && options.isCurrent();
  const hasActiveQuiz = () => current() && !!findQuiz(documentRef);

  const actionFor = (quiz) => {
    if (quiz.blocked || quiz.request)
      return;
    if (quiz.submittedAt === null && usable(quiz.root.querySelector("#videoquiz-submit")))
      return "submit";
    if (!quiz.continued && usable(quiz.root.querySelector("#videoquiz-continue")))
      return "continue";
  };

  const scan = () => {
    if (!current())
      return dispose();
    const root = findQuiz(documentRef);
    if (!root) {
      const released = !!state;
      cancelSearch();
      state = undefined;
      cancelPending();
      if (released)
        options.onRelease();
      return;
    }
    const key = questionKey(root);
    if (!state || state.root !== root || state.key !== key) {
      cancelPending();
      cancelSearch();
      state = { root, key, submittedAt: null, continued: false, blocked: false, warned: false };
      options.log("检测到视频弹题，将使用已配置模型搜索答案。", "primary");
    }
    if (!options.isEnabled()) {
      cancelPending();
      if (state.request && state.question) {
        state.question.answerStatus = "error";
        state.question.answer = ["已关闭视频弹题自动处理"];
      }
      return cancelSearch();
    }
    const quiz = state;
    const action = actionFor(quiz);
    if (!action) {
      if (quiz.submittedAt !== null && Date.now() - quiz.submittedAt >= 15e3 && !quiz.warned) {
        quiz.warned = true;
        options.log("视频弹题仍未关闭，请检查提交结果并手动处理；不会重复提交。", "warning");
      }
      return cancelPending();
    }
    if (timer !== undefined)
      return;
    const delay = options.delayMs();
    timer = setTimeout(async () => {
      timer = undefined;
      if (!current())
        return dispose();
      if (!options.isEnabled() || state !== quiz || findQuiz(documentRef) !== root || questionKey(root) !== key || actionFor(quiz) !== action)
        return scan();
      let activeRequest;
      let awaitingAnswer = false;
      try {
        if (action === "submit") {
          const inputs = Array.from(root.querySelectorAll(VIDEO_QUIZ_INPUTS)).filter((input) => visible(input.closest(".ans-videoquiz-opt, label") || input));
          const editable = root.querySelectorAll('textarea, select, input[type="text"], input:not([type]), [contenteditable="true"]');
          const parsed = Array.from(editable).some(visible) ? null : parseVideoQuiz(root, inputs);
          if (!parsed || inputs.every((input) => input.disabled)) {
            quiz.blocked = true;
            options.log("视频弹题题干或选项无法识别，请手动作答后继续播放。", "warning");
            return;
          }
          const request = new AbortController();
          activeRequest = request;
          quiz.request = request;
          const stillCurrent = () => current()
            && options.isEnabled()
            && state === quiz
            && quiz.request === request
            && !request.signal.aborted
            && quiz.submittedAt === null
            && findQuiz(documentRef) === root
            && questionKey(root) === key;
          const question = (quiz.question = options.publishQuestion?.(parsed.question) ?? parsed.question);
          options.log("正在搜索视频弹题答案…", "primary");
          awaitingAnswer = true;
          const response = await options.search(question, { signal: request.signal, isCurrent: stillCurrent });
          awaitingAnswer = false;
          if (!stillCurrent())
            return scan();
          const answers = getAnswerValues(response, question);
          const selected = answers?.length ? matchVideoQuizAnswers(parsed, answers, options.similarityThreshold?.()) : null;
          if (!selected) {
            quiz.request = undefined;
            quiz.blocked = true;
            question.answerStatus = "error";
            question.answer = [
              answers?.length
                ? "模型答案无法完整且唯一地匹配视频选项，请手动作答"
                : response.error?.message || "模型未返回可用答案，请手动作答"
            ];
            options.log('视频弹题搜题未完成，<a class="log-action-link" href="#" data-log-action="show-answer-tab">点击查看原因</a>', "warning");
            return;
          }
          quiz.applying = true;
          const applied = applyVideoQuizAnswers(parsed, selected, stillCurrent);
          quiz.applying = false;
          if (!stillCurrent())
            return scan();
          if (!applied) {
            quiz.request = undefined;
            quiz.blocked = true;
            question.answerStatus = "error";
            question.answer = ["答案已找到，但页面选项无法完整选择，请手动作答"];
            options.log("视频弹题选项未完整填写，已停止自动提交。", "warning");
            return;
          }
          question.answer = answers;
          question.answerStatus = "success";
          quiz.request = undefined;
          const submit = root.querySelector("#videoquiz-submit");
          if (!current() || !options.isEnabled() || findQuiz(documentRef) !== root || questionKey(root) !== key || !usable(submit)) {
            quiz.blocked = true;
            options.log("已填写视频弹题答案，但提交按钮不可用，请手动确认。", "warning");
            return scan();
          }
          quiz.submittedAt = Date.now();
          submit.click();
          options.log("已按模型答案提交视频弹题，等待页面反馈。", "primary");
        } else {
          quiz.continued = true;
          root.querySelector("#videoquiz-continue")?.click();
        }
      } catch {
        if (!current() || state !== quiz || !options.isEnabled() || findQuiz(documentRef) !== root || questionKey(root) !== key || (awaitingAnswer && quiz.request !== activeRequest))
          return scan();
        quiz.request = undefined;
        quiz.applying = false;
        quiz.blocked = true;
        if (quiz.question) {
          quiz.question.answerStatus = "error";
          quiz.question.answer = ["视频弹题搜题或填写失败，请手动处理"];
        }
        options.log("视频弹题自动处理失败，请在播放器内手动完成。", "danger");
      }
      scan();
    }, Number.isFinite(delay) ? Math.max(1e3, delay) : 3e3);
  };

  const trackManualClick = (event) => {
    if (!current() || !state)
      return;
    const element = event.target;
    if (state.request && !state.applying && element?.closest?.('.ans-videoquiz-opt, input[name="ans-videoquiz-opt"]') && state.root.contains(element)) {
      if (state.question) {
        state.question.answerStatus = "error";
        state.question.answer = ["已切换为手动作答"];
      }
      state.blocked = true;
      cancelSearch();
    }
    const button = element?.closest?.("#videoquiz-submit, #videoquiz-continue");
    if (!button || !state.root.contains(button))
      return;
    if (button.id === "videoquiz-submit")
      state.submittedAt = Date.now();
    else
      state.continued = true;
    if (state.request && state.question) {
      state.question.answerStatus = "error";
      state.question.answer = ["已切换为手动作答"];
    }
    state.blocked = false;
    cancelSearch();
    cancelPending();
  };

  if (current()) {
    observer = new MutationObserver(scan);
    observer.observe(documentRef.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "disabled", "aria-hidden", "aria-disabled"]
    });
    poll = setInterval(scan, 500);
    documentRef.addEventListener("click", trackManualClick, true);
    signal.addEventListener("abort", dispose, { once: true });
    scan();
  }
  return { hasActiveQuiz, dispose };
};
