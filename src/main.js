import { getAnswer } from "./ai/client.js";
import { getAnswerValues } from "./ai/parser.js";
import { useCxChapterLogic } from "./platforms/chaoxing/chapter.js";
import { useCxExamLogic } from "./platforms/chaoxing/exam.js";
import { useCxWorkLogic } from "./platforms/chaoxing/work.js";
import { useZhsAnswerLogic } from "./platforms/zhihuishu/answer.js";
import { hookError, hookWebpack } from "./platforms/zhihuishu/hooks.js";
import {
  onExternalConfigChange,
  onRetryFailedRequest,
  pageWindow,
  pushTabState,
  whenStorageReady
} from "./runtime/bridge-client.js";
import { applyExternalConfig, useConfigStore } from "./stores/config.js";
import { onLogChange, useLogStore } from "./stores/log.js";
import { onQuestionChange, useQuestionStore } from "./stores/question.js";

const BOOTSTRAP_INTERVAL = 100;
const COMPLETE_READY_STATE = "complete";

const currentUrl = pageWindow.location.href;
if (currentUrl.includes("zhihuishu.com")) {
  hookWebpack();
  hookError();
}

const syncTabStateToPopup = () => {
  const configStore = useConfigStore();
  const logStore = useLogStore();
  const questionStore = useQuestionStore();
  pushTabState({
    platform: configStore.platformName,
    platformLabel: configStore.platformParams[configStore.platformName]?.name || "网课助手",
    url: window.location.href,
    updatedAt: Date.now(),
    logs: logStore.logList.slice(-60),
    questions: questionStore.questionList.map((q) => ({
      title: String(q.searchText?.stem || q.title || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      type: String(q.type || ""),
      answerStatus: q.answerStatus ?? (q.answer?.length ? "success" : "pending"),
      answer: Array.isArray(q.answer) ? q.answer.map(String) : []
    }))
  });
};

let syncTimer = null;
const scheduleStateSync = () => {
  if (syncTimer !== null)
    return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncTabStateToPopup();
  }, 120);
};

const retryFailedQuestionsInPage = async () => {
  const questionStore = useQuestionStore();
  const logStore = useLogStore();
  const failed = questionStore.questionList.filter(
    (q) => (q.answerStatus ?? (q.answer?.length ? "success" : "pending")) === "error"
  );
  if (!failed.length) {
    return { total: 0, succeeded: 0 };
  }
  let succeeded = 0;
  logStore.addLog(`开始重试 ${failed.length} 道失败题目…`, "primary");
  for (const question of failed) {
    question.answerStatus = "searching";
    question.answer = [];
    questionStore.notify();
    const answerData = await getAnswer(question, { skipDelay: true, bypassCache: true });
    const values = getAnswerValues(answerData, question);
    if (values?.length) {
      question.answer = values;
      let filled = true;
      if (typeof question._fillFn === "function") {
        try {
          const res = await question._fillFn(question);
          filled = res !== false;
        } catch {
          filled = false;
        }
      }
      if (filled) {
        question.answerStatus = "success";
        succeeded += 1;
        logStore.addLog(`重试作答并勾选成功（${answerData.meta?.model || "AI 模型"}）`, "success");
      } else {
        question.answerStatus = "error";
        question.answer = [`未能匹配或勾选页面选项（返回：${values.join(" | ")}）`];
        logStore.addLog("重试未能勾选页面选项，请手动检查该题", "danger");
      }
    } else {
      question.answerStatus = "error";
      question.answer = [answerData.error?.message || "未查询到答案"];
    }
    questionStore.notify();
  }
  logStore.addLog(`失败题重试完成：成功 ${succeeded}/${failed.length} 道`, succeeded === failed.length ? "success" : "warning");
  return { total: failed.length, succeeded };
};

const bootstrap = () => {
  const configStore = useConfigStore();
  const logStore = useLogStore();
  const url = window.location.href;

  if (url.includes("chaoxing"))
    configStore.platformName = "cx";
  else if (url.includes("zhihuishu"))
    configStore.platformName = "zhs";

  onLogChange(scheduleStateSync);
  onQuestionChange(scheduleStateSync);
  onExternalConfigChange(applyExternalConfig);
  onRetryFailedRequest(retryFailedQuestionsInPage);

  document.querySelector("li>a.experience:not([onclick])")?.click();

  const urlLogicPairs = [
    { keyword: "/mycourse/studentstudy", logic: useCxChapterLogic },
    { keyword: "/mooc2/work/dowork", logic: useCxWorkLogic },
    { keyword: "/exam-ans/exam", logic: useCxExamLogic },
    {
      keyword: "mycourse/stu?courseid",
      logic: () => {
        logStore.addLog("当前为课程首页，请进入章节或答题页面使用", "warning");
      }
    },
    { keyword: "/stuExamWeb.html", logic: useZhsAnswerLogic }
  ];

  const matchedPair = urlLogicPairs.find(({ keyword }) => url.includes(keyword));
  if (matchedPair) {
    logStore.addLog("扩展已启动", "primary");
    matchedPair.logic();
    syncTabStateToPopup();
  }
};

const waitForDocumentComplete = () => new Promise((resolve) => {
  if (document.readyState === COMPLETE_READY_STATE)
    return resolve();
  const timer = setInterval(() => {
    if (document.readyState !== COMPLETE_READY_STATE)
      return;
    clearInterval(timer);
    resolve();
  }, BOOTSTRAP_INTERVAL);
});

Promise.all([waitForDocumentComplete(), whenStorageReady()]).then(bootstrap);
