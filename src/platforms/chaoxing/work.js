import { useLogStore } from "../../stores/log.js";
import { useQuestionStore } from "../../stores/question.js";
import { CxQuestionHandler } from "./question-handler.js";

export const useCxWorkLogic = async () => {
  const logStore = useLogStore();
  const questionStore = useQuestionStore();
  questionStore.clearQuestion();
  logStore.addLog("进入新版作业页面，开始准备答题", "primary");
  logStore.addLog("正在解析题目, 请等待5s", "warning");
  await new CxQuestionHandler("zy").init();
};
