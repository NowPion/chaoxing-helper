import { pageWindow } from "../../runtime/bridge-client.js";
import { useLogStore } from "../../stores/log.js";
import { useQuestionStore } from "../../stores/question.js";
import { sleep } from "../../utils/dom.js";
import { XMLHttpRequestInterceptor, hookError } from "./hooks.js";
import { ZhsQuestionHandler } from "./question-handler.js";

export const useZhsAnswerLogic = async () => {
  hookError();
  const logStore = useLogStore();
  const questionStore = useQuestionStore();
  questionStore.clearQuestion();
  logStore.addLog("进入答题页面，开始准备答题", "primary");
  logStore.addLog("正在解析题目, 请等待5s", "warning");
  new XMLHttpRequestInterceptor(["gateway/t/v1/answer/hasAnswer"], async () => {
    await sleep(1);
    pageWindow.document.getSelection = function () {
      return {
        removeAllRanges() {}
      };
    };
    pageWindow.document.onselectstart = true;
    pageWindow.document.oncontextmenu = true;
    pageWindow.document.oncut = true;
    pageWindow.document.oncopy = true;
    pageWindow.document.onpaste = true;
    await new ZhsQuestionHandler().init();
    return true;
  });
};
