import { _unsafeWindow } from "../../gm/index.js";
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
    _unsafeWindow.document.getSelection = function () {
      return {
        removeAllRanges() {}
      };
    };
    _unsafeWindow.document.onselectstart = true;
    _unsafeWindow.document.oncontextmenu = true;
    _unsafeWindow.document.oncut = true;
    _unsafeWindow.document.oncopy = true;
    _unsafeWindow.document.onpaste = true;
    await new ZhsQuestionHandler().init();
    return true;
  });
};
