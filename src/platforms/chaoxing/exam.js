import { pageWindow } from "../../runtime/bridge-client.js";
import { useConfigStore } from "../../stores/config.js";
import { useLogStore } from "../../stores/log.js";
import { useQuestionStore } from "../../stores/question.js";
import { sleep } from "../../utils/dom.js";
import { CxQuestionHandler } from "./question-handler.js";

const NEXT_STEP_TEXT = "下一步";

const isVisibleElement = (element) => {
  const style = window.getComputedStyle(element);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0" && element.getClientRects().length > 0;
};

const clickNextStepButton = () => {
  const examDocument = pageWindow.document || document;
  const buttons = Array.from(examDocument.querySelectorAll(".nextDiv a"));
  const nextStepButton = buttons.find((button) => isVisibleElement(button) && (button.getAttribute("onclick")?.includes("topreview") || button.textContent?.trim() === NEXT_STEP_TEXT));
  if (!nextStepButton)
    return false;
  nextStepButton.click();
  return true;
};

export const useCxExamLogic = async () => {
  const logStore = useLogStore();
  const configStore = useConfigStore();
  const questionStore = useQuestionStore();
  questionStore.clearQuestion();
  logStore.addLog("进入新版考试页面，开始准备答题", "primary");
  logStore.addLog("正在解析题目，请稍等", "warning");
  const handler = new CxQuestionHandler("ks");
  await handler.init();
  await sleep(0.3);
  if (handler.getUnansweredCount() > 0) {
    logStore.addLog("当前考题存在未成功勾选的选项，已暂停自动切题，请检查或点击「重试失败」", "danger");
    return;
  }
  if (configStore.platformParams.cx.parts[1].params[0].value) {
    logStore.addLog("自动切换已开启，正在前往下一题", "success");
    await sleep(configStore.otherParams.params[0].value);
    if (clickNextStepButton()) {
      logStore.addLog("已经到最后一题，正在点击下一步", "success");
      return;
    }
    pageWindow.getTheNextQuestion(1);
  } else {
    logStore.addLog("已经关闭自动切换，在设置里可更改", "danger");
  }
};
