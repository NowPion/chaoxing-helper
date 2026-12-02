import { getAnswer } from "../../ai/client.js";
import { rxjs } from "../../globals.js";
import { pageWindow } from "../../runtime/bridge-client.js";
import {
  VIDEO_QUIZ_SETTING,
  VIDEO_SPEED_SETTING,
  onConfigChange,
  useConfigStore
} from "../../stores/config.js";
import { useLogStore } from "../../stores/log.js";
import { useQuestionStore } from "../../stores/question.js";
import { sleep } from "../../utils/dom.js";
import { IframeUtils, getConcatMap } from "../../utils/iframe.js";
import { decrypt } from "./decrypt.js";
import { CxQuestionHandler } from "./question-handler.js";
import { watchVideoQuiz } from "./video-quiz.js";
import { attachVideoSpeedController } from "./video-speed.js";

export const useCxChapterLogic = () => {
  const logStore = useLogStore();
  const questionStore = useQuestionStore();
  const configStore = useConfigStore();
  const PDF_COMPLETION_WAIT_SECONDS = 5;

  let runningIframeDocumentTasks = new WeakMap();
  let processedIframeDocuments = new WeakSet();
  let currentPage;
  let chapterController = new AbortController();
  let currentWatchIframeTaskId = 0;
  let disposed = false;

  const init = () => {
    const currentUrl = window.location.href;
    if (!currentUrl.includes("&mooc2=1")) {
      window.location.href = `${currentUrl}&mooc2=1`;
    }
    questionStore.clearQuestion();
    logStore.addLog("检测到用户进入到章节学习页面", "primary");
    logStore.addLog("正在解析任务点，请稍等5-10秒（如果长时间没有反应，请刷新页面）", "warning");
  };

  const isFinishedTask = (iframe) => {
    let element = iframe;
    while (element) {
      const className = typeof element.className === "string" ? element.className : "";
      if (className.split(/\s+/).includes("ans-job-finished") || element.classList?.contains("ans-job-finished"))
        return true;
      element = element.parentElement;
    }
    return false;
  };

  const getChapterPage = () => {
    const iframe = document.documentElement.querySelector("iframe");
    return {
      url: window.location.href,
      iframe,
      src: iframe?.src || "",
      document: iframe?.contentDocument || null
    };
  };

  const isSamePage = (left, right) => left.url === right.url && left.iframe === right.iframe && left.src === right.src && left.document === right.document;

  const onRootIframeLoad = () => processIframeTask(true);

  const processIframeTask = (force = false) => {
    if (disposed)
      return;
    const page = getChapterPage();
    const changed = !currentPage || !isSamePage(currentPage, page);
    if (!changed && !force)
      return;
    if (changed) {
      currentPage?.iframe?.removeEventListener("load", onRootIframeLoad);
      chapterController.abort();
      chapterController = new AbortController();
      ++currentWatchIframeTaskId;
      runningIframeDocumentTasks = new WeakMap();
      processedIframeDocuments = new WeakSet();
      questionStore.clearQuestion();
      currentPage = page;
      page.iframe?.addEventListener("load", onRootIframeLoad);
    }
    if (!page.iframe || !page.document || page.document.readyState !== "complete" || page.document.URL === "about:blank")
      return;
    const signal = chapterController.signal;
    watchIframe(document.documentElement, {
      signal,
      isCurrent: () => !signal.aborted && isSamePage(page, getChapterPage())
    });
  };

  const watchIframe = (documentElement, context) => {
    const thisTaskId = ++currentWatchIframeTaskId;
    const concatMap = getConcatMap();
    IframeUtils.getAllNestedIframes(documentElement).subscribe((allIframes) => {
      rxjs.from(allIframes).pipe(concatMap((iframe) => {
        if (thisTaskId !== currentWatchIframeTaskId || !context.isCurrent())
          return Promise.resolve();
        return processIframe(iframe, context);
      })).subscribe({
        complete: async () => {
          if (thisTaskId === currentWatchIframeTaskId && context.isCurrent()) {
            logStore.addLog("本页任务点已全部完成，正前往下一章节", "success");
            if (configStore.platformParams.cx.parts[0].params[1].value) {
              const nextBtn = documentElement.querySelector("#prevNextFocusNext");
              if (!nextBtn || nextBtn.style.display === "none") {
                logStore.addLog("已经到达最后一章节，无法跳转", "danger");
              } else {
                await sleep(configStore.otherParams.params[0].value);
                if (thisTaskId !== currentWatchIframeTaskId || !context.isCurrent())
                  return;
                document.querySelector(".jb_btn.jb_btn_92.fr.fs14.nextChapter")?.click();
              }
            } else {
              logStore.addLog("已经关闭自动下一章节，在设置里可更改", "danger");
            }
          }
        },
        error: (error) => {
          if (context.isCurrent()) {
            logStore.addLog(`任务处理失败：${String(error)}`, "danger");
          }
        }
      });
    });
  };

  const processMedia = async (mediaType, iframe, iframeDocument, context) => new Promise((resolve, reject) => {
    logStore.addLog(`发现一个${mediaType}，正在解析`, "warning");
    logStore.addLog(`正在尝试播放${mediaType}，请稍等5s`, "primary");
    let isExecuted = false;
    let settled = false;
    let mediaElement = null;
    let quiz;
    let speedController;
    const MAX_PLAY_RETRIES = 3;
    let playPending = false;
    let playInterruptions = 0;
    let waitingForManualPlay = false;
    let playbackLogged = false;
    let resumeTimer;

    const clearResumeTimer = () => {
      if (resumeTimer !== undefined)
        clearTimeout(resumeTimer);
      resumeTimer = undefined;
    };

    const cleanup = () => {
      clearInterval(intervalId);
      clearResumeTimer();
      quiz?.dispose();
      speedController?.dispose();
      mediaElement?.removeEventListener("pause", resume);
      mediaElement?.removeEventListener("ended", ended);
      mediaElement?.removeEventListener("playing", playing);
      context.signal.removeEventListener("abort", finish);
    };

    const finish = () => {
      if (settled)
        return;
      settled = true;
      cleanup();
      mediaElement?.pause();
      resolve();
    };

    const fail = (error) => {
      if (settled)
        return;
      settled = true;
      cleanup();
      reject(error);
    };

    const ended = () => {
      if (settled || quiz?.hasActiveQuiz())
        return;
      if (context.isCurrent())
        logStore.addLog(`${mediaType}已播放完成`, "success");
      finish();
    };

    const canPlay = () => {
      if (settled || !mediaElement)
        return false;
      if (!context.isCurrent() || isFinishedTask(iframe)) {
        finish();
        return false;
      }
      if (quiz?.hasActiveQuiz())
        return false;
      if (mediaElement.ended) {
        ended();
        return false;
      }
      return true;
    };

    const playing = () => {
      if (!canPlay() || mediaElement?.paused)
        return;
      clearResumeTimer();
      playInterruptions = 0;
      waitingForManualPlay = false;
      if (!playbackLogged) {
        playbackLogged = true;
        logStore.addLog("播放成功", "success");
      }
    };

    const resume = () => {
      if (!canPlay() || playPending || waitingForManualPlay || resumeTimer !== undefined || !mediaElement?.paused)
        return;
      const delay = Number(configStore.otherParams.params[0].value) * 1e3;
      resumeTimer = setTimeout(() => {
        resumeTimer = undefined;
        void tryPlay();
      }, Number.isFinite(delay) ? Math.max(1e3, delay) : 3e3);
    };

    const waitForManualPlay = (message) => {
      waitingForManualPlay = true;
      clearResumeTimer();
      logStore.addLog(message, "warning");
    };

    const tryPlay = async () => {
      if (!canPlay() || playPending || waitingForManualPlay || !mediaElement?.paused)
        return;
      playPending = true;
      try {
        await mediaElement.play();
        playing();
      } catch (error) {
        if (settled)
          return;
        if (!context.isCurrent() || isFinishedTask(iframe))
          return finish();
        const name = typeof error === "object" && error !== null && "name" in error ? error.name : "";
        if (name === "AbortError") {
          if (!quiz?.hasActiveQuiz() && mediaElement.paused && !mediaElement.ended) {
            if (++playInterruptions > MAX_PLAY_RETRIES) {
              waitForManualPlay("播放多次被暂停，请保持课程页可见并手动点击播放；播放后将继续处理任务。");
            } else {
              logStore.addLog(`播放被暂停打断，将稍后重试（${playInterruptions}/${MAX_PLAY_RETRIES}）`, "warning");
            }
          }
        } else if (name === "NotAllowedError") {
          waitForManualPlay("浏览器暂不允许自动播放，请手动点击播放器的播放按钮；播放后将继续处理任务。");
        } else {
          fail(error);
        }
      } finally {
        playPending = false;
        resume();
      }
    };

    const intervalId = setInterval(async () => {
      if (settled)
        return;
      if (!context.isCurrent())
        return finish();
      if (!isExecuted)
        mediaElement = iframeDocument.documentElement.querySelector(mediaType);
      if (isFinishedTask(iframe)) {
        logStore.addLog(`${mediaType}任务点已完成，跳过`, "success");
        return finish();
      }
      if (mediaElement && !isExecuted) {
        isExecuted = true;
        try {
          mediaElement.muted = true;
          mediaElement.addEventListener("pause", resume);
          mediaElement.addEventListener("ended", ended);
          mediaElement.addEventListener("playing", playing);
          speedController = attachVideoSpeedController({
            mediaElement,
            signal: context.signal,
            getConfiguredRate: () => configStore.platformParams.cx.parts[0].params.find((param) => param.name === VIDEO_SPEED_SETTING)?.value ?? 1,
            subscribeConfig: onConfigChange,
            log: (message, type) => logStore.addLog(message, type)
          });
          if (mediaType === "video") {
            quiz = watchVideoQuiz({
              document: iframeDocument,
              signal: context.signal,
              isCurrent: () => !settled && context.isCurrent() && !isFinishedTask(iframe),
              isEnabled: () => configStore.platformParams.cx.parts[0].params.find((param) => param.name === VIDEO_QUIZ_SETTING)?.value !== false,
              delayMs: () => Number(configStore.otherParams.params[0].value) * 1e3,
              search: (question, searchContext) => getAnswer(question, { ...searchContext, skipDelay: true }),
              similarityThreshold: () => Number(configStore.otherParams.params.find((param) => param.name.includes("相似"))?.value ?? 85),
              publishQuestion: (question) => {
                questionStore.addQuestion(question);
                return question;
              },
              onQuestionUpdate: () => {
                questionStore.notify();
              },
              onRelease: () => {
                if (mediaElement?.ended)
                  ended();
                else
                  resume();
              },
              log: (message, type) => logStore.addLog(message, type)
            });
          }
          await tryPlay();
        } catch (error) {
          fail(error);
        }
      }
    }, 2500);

    context.signal.addEventListener("abort", finish, { once: true });
    if (!context.isCurrent())
      finish();
  });

  const processWork = async (iframe, iframeDocument, iframeWindow, context) => {
    if (!context.isCurrent())
      return;
    logStore.addLog("发现一个作业，正在解析", "warning");
    if (iframeDocument.documentElement.innerText.includes("已完成") || iframeDocument.documentElement.innerText.includes("待批阅")) {
      logStore.addLog("作业已经完成，跳过", "success");
      return;
    }
    decrypt(iframeDocument);
    logStore.addLog("题目列表获取成功", "primary");
    const handler = new CxQuestionHandler("zj", iframe);
    const correctRate = await handler.init(context.isCurrent);
    if (!context.isCurrent())
      return;
    await sleep(0.5);
    if (!context.isCurrent())
      return;
    const unansweredCount = handler.getUnansweredCount();
    iframeWindow.alert = () => {};
    if (configStore.platformParams.cx.parts[0].params[0].value) {
      logStore.addLog("自动提交已开启，正在校验作答完整性", "primary");
      if (!handler.questions.length) {
        logStore.addLog("未识别到可提交的题目，跳过自动提交", "warning");
        return;
      }
      if (unansweredCount > 0) {
        logStore.addLog(`检测到还有 ${unansweredCount} 道题未成功勾选答案，为避免空白交卷已自动暂存`, "danger");
        await iframeWindow.noSubmit?.();
      } else if (correctRate < Number(configStore.otherParams.params[1].value)) {
        logStore.addLog(`正确率小于${configStore.otherParams.params[1].value}%，暂存`, "danger");
        await iframeWindow.noSubmit?.();
      } else {
        logStore.addLog(`全部题目已勾选且正确率达标（${Math.round(correctRate)}%），提交`, "success");
        await iframeWindow.btnBlueSubmit?.();
        if (!context.isCurrent())
          return;
        await sleep(Math.max(0.5, Number(configStore.otherParams.params[0].value) / 2));
        if (!context.isCurrent())
          return;
        await iframeWindow.submitCheckTimes?.();
        if (!context.isCurrent())
          return;
        logStore.addLog("提交成功", "success");
      }
    } else {
      logStore.addLog("未开启自动提交，暂存", "primary");
      await iframeWindow.noSubmit?.();
    }
    if (context.isCurrent())
      logStore.addLog("作业已完成", "success");
  };

  const processPpt = async (iframeWindow, context) => {
    logStore.addLog("发现一个文档，正在解析", "warning");
    const doc = iframeWindow.document;
    const viewerFrame = doc.querySelector("#panView");
    const scrollViewer = () => {
      const viewerDocument = viewerFrame?.contentDocument || doc;
      const viewerWindow = viewerFrame?.contentDocument ? viewerFrame.contentWindow : iframeWindow;
      const top = Math.max(
        viewerDocument.body?.scrollHeight || 0,
        viewerDocument.documentElement?.scrollHeight || 0,
        viewerDocument.scrollingElement?.scrollHeight || 0
      );
      viewerWindow?.scrollTo({ top, behavior: "smooth" });
    };
    scrollViewer();
    const configuredInterval = Number(configStore.otherParams.params[0].value);
    await sleep(Math.max(PDF_COMPLETION_WAIT_SECONDS, Number.isFinite(configuredInterval) ? configuredInterval : 0));
    if (!context.isCurrent())
      return;
    scrollViewer();
    logStore.addLog("阅读完成", "success");
  };

  const processBook = async (iframeWindow) => {
    logStore.addLog("发现一个电子书，正在解析", "warning");
    pageWindow.top.onchangepage(iframeWindow.getFrameAttr("end"));
    logStore.addLog("阅读完成", "success");
  };

  const runIframeDocumentTask = (iframeDocument, task) => {
    const processed = processedIframeDocuments;
    const running = runningIframeDocumentTasks;
    if (processed.has(iframeDocument))
      return Promise.resolve();
    const runningTask = running.get(iframeDocument);
    if (runningTask)
      return runningTask;
    const taskPromise = Promise.resolve().then(task).then(() => {
      processed.add(iframeDocument);
    }).finally(() => {
      running.delete(iframeDocument);
    });
    running.set(iframeDocument, taskPromise);
    return taskPromise;
  };

  const waitIframeLoad = async (iframe, context) => new Promise((resolve) => {
    const finish = () => {
      clearInterval(checkTimer);
      context.signal.removeEventListener("abort", finish);
      resolve();
    };
    const check = () => {
      if (!context.isCurrent() || !iframe.isConnected || iframe.contentDocument?.readyState === "complete")
        finish();
    };
    const checkTimer = setInterval(check, 500);
    context.signal.addEventListener("abort", finish, { once: true });
    check();
  });

  const processIframeBody = async (iframe, iframeSrc, iframeDocument, iframeWindow, context) => {
    if (!context.isCurrent())
      return;
    if (iframeSrc.includes("javascript:"))
      return;
    if (isFinishedTask(iframe)) {
      if (iframeSrc.includes("video") || iframeSrc.includes("audio")) {
        iframeDocument.documentElement.querySelector("video, audio")?.pause();
      }
      logStore.addLog("发现一个已完成任务点", "success");
    } else {
      if (iframeSrc.includes("api/work")) {
        return processWork(iframe, iframeDocument, iframeWindow, context);
      }
      if (configStore.platformParams.cx.parts[0].params[2].value) {
        logStore.addLog("只答题，不做其他已开启，可在设置里调整", "primary");
      } else {
        const ansJobIcon = iframe.parentElement?.querySelector(".ans-job-icon");
        if (ansJobIcon) {
          if (iframeSrc.includes("video")) {
            return processMedia("video", iframe, iframeDocument, context);
          }
          if (iframeSrc.includes("audio")) {
            return processMedia("audio", iframe, iframeDocument, context);
          }
          if (["ppt", "doc", "pptx", "docx", "pdf"].some((type) => iframeSrc.includes(`modules/${type}`))) {
            return processPpt(iframeWindow, context);
          }
          if (iframeSrc.includes("modules/innerbook")) {
            return processBook(iframeWindow);
          }
        }
      }
    }
  };

  const processIframe = async (iframe, context) => {
    if (iframe.src.includes("javascript:"))
      return;
    if (!iframe.contentDocument || !iframe.contentWindow)
      return;
    await waitIframeLoad(iframe, context);
    if (!context.isCurrent() || !iframe.isConnected)
      return;
    const iframeSrc = iframe.src;
    const iframeDocument = iframe.contentDocument;
    const iframeWindow = iframe.contentWindow;
    if (!iframeDocument || !iframeWindow)
      return;
    const iframeContext = {
      signal: context.signal,
      isCurrent: () => context.isCurrent() && iframe.isConnected && iframe.contentDocument === iframeDocument && iframe.src === iframeSrc
    };
    return runIframeDocumentTask(iframeDocument, () => processIframeBody(iframe, iframeSrc, iframeDocument, iframeWindow, iframeContext));
  };

  init();
  processIframeTask();
  const intervalId = setInterval(processIframeTask, 500);
  const observer = new MutationObserver(() => processIframeTask());
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
  window.addEventListener("beforeunload", () => {
    disposed = true;
    clearInterval(intervalId);
    observer.disconnect();
    currentPage?.iframe?.removeEventListener("load", onRootIframeLoad);
    chapterController.abort();
  }, { once: true });
};
