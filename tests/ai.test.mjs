import assert from "node:assert/strict";
import test from "node:test";
import { resolveOpenAiEndpoints } from "../src/ai/endpoints.js";
import { getAnswerValues, parseOpenAiResponse } from "../src/ai/parser.js";
import { buildQuestionMessages, extractQuestionImageUrls } from "../src/ai/prompt.js";
import { useLogStore } from "../src/stores/log.js";
import { useQuestionStore } from "../src/stores/question.js";
import { sanitizeDisplayHtml } from "../src/utils/dom.js";
import { buildCandidateCombinations } from "../src/platforms/chaoxing/video-quiz.js";
import { clampPlaybackRate, stepPlaybackRate } from "../src/platforms/chaoxing/video-speed.js";
import { VIDEO_SHORTCUT_SETTING, VIDEO_SPEED_SETTING, createDefaultConfig, migrateConfig } from "../src/stores/config-schema.js";

test("resolveOpenAiEndpoints normalizes base, /v1, and full chat URLs", () => {
  assert.throws(() => resolveOpenAiEndpoints(""), /接口地址/);
  assert.deepEqual(resolveOpenAiEndpoints("http://127.0.0.1:11434"), {
    chatUrl: "http://127.0.0.1:11434/v1/chat/completions",
    modelsUrl: "http://127.0.0.1:11434/v1/models"
  });
  assert.deepEqual(resolveOpenAiEndpoints("http://127.0.0.1:11434/v1/"), {
    chatUrl: "http://127.0.0.1:11434/v1/chat/completions",
    modelsUrl: "http://127.0.0.1:11434/v1/models"
  });
  assert.deepEqual(resolveOpenAiEndpoints("https://api.openai.com/v1/chat/completions"), {
    chatUrl: "https://api.openai.com/v1/chat/completions",
    modelsUrl: "https://api.openai.com/v1/models"
  });
  assert.deepEqual(resolveOpenAiEndpoints("https://open.bigmodel.cn/api/paas/v4"), {
    chatUrl: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    modelsUrl: "https://open.bigmodel.cn/api/paas/v4/models"
  });
  assert.deepEqual(resolveOpenAiEndpoints("https://generativelanguage.googleapis.com/v1beta/openai"), {
    chatUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    modelsUrl: "https://generativelanguage.googleapis.com/v1beta/openai/models"
  });
});

test("parseOpenAiResponse strips <think> tags, code fences, and maps choice letters to option text", () => {
  const question = {
    type: "0",
    title: "1+1等于几？",
    optionsText: ["1", "2", "3", "4"],
    searchText: { stem: "1+1等于几？", options: ["1", "2", "3", "4"] }
  };
  const response = parseOpenAiResponse({
    model: "test-model",
    choices: [{ message: { content: "<think>1+1=2</think>\n```json\n{\"answers\": [\"B\"]}\n```" } }]
  }, 200, question, "auto");
  assert.deepEqual(getAnswerValues(response, question), ["2"]);
});

test("parseOpenAiResponse handles packed multiple choice letters", () => {
  const question = {
    type: "1",
    title: "以下哪些是偶数？",
    optionsText: ["1", "2", "3", "4"],
    searchText: { stem: "以下哪些是偶数？", options: ["1", "2", "3", "4"] }
  };
  const response = parseOpenAiResponse({
    model: "test-model",
    choices: [{ message: { content: '{"answers": ["BD"]}' } }]
  }, 200, question, "auto");
  assert.deepEqual(getAnswerValues(response, question), ["2", "4"]);
});

test("parseOpenAiResponse normalizes judgement and blank answers", () => {
  const judgeQ = {
    type: "判断题",
    title: "地球是圆的",
    optionsText: ["正确", "错误"],
    searchText: { stem: "地球是圆的", options: ["对", "错"] }
  };
  const judgeRes = parseOpenAiResponse({
    model: "test-model",
    choices: [{ message: { content: '{"answers": ["正确"]}' } }]
  }, 200, judgeQ, "auto");
  assert.deepEqual(getAnswerValues(judgeRes, judgeQ), ["对"]);

  const blankQ = {
    type: "2",
    title: "中国首都是___，日本首都是___",
    optionsText: [],
    searchText: { stem: "中国首都是___，日本首都是___", options: [] }
  };
  const blankRes = parseOpenAiResponse({
    model: "test-model",
    choices: [{ message: { content: '{"answers": ["北京", "东京"]}' } }]
  }, 200, blankQ, "auto");
  assert.deepEqual(getAnswerValues(blankRes, blankQ), ["北京", "东京"]);
});

test("extractQuestionImageUrls deduplicates, resolves relative URLs, and builds multimodal messages", () => {
  const q = {
    type: "0",
    refer: "https://mooc1.chaoxing.com/work/doHomeWorkNew",
    searchText: {
      stem: '求极限 <img src="/img/1.png"> <img src="/img/1.png">',
      options: ['<img src="data:image/png;base64,AAA">']
    }
  };
  assert.deepEqual(extractQuestionImageUrls(q), [
    "https://mooc1.chaoxing.com/img/1.png",
    "data:image/png;base64,AAA"
  ]);
  const msgs = buildQuestionMessages(q, ["data:image/png;base64,AAA"]);
  assert.equal(Array.isArray(msgs[1].content), true);
  assert.equal(msgs[1].content[1].type, "image_url");
});

test("sanitizeDisplayHtml escapes XSS and angle brackets while preserving safe images", () => {
  const out = sanitizeDisplayHtml('判断 vector<int> <script>alert(1)</script> <img src="https://p.ananas.chaoxing.com/a.png" onerror="x"> <img src="javascript:alert(1)">');
  assert.ok(out.includes("vector&lt;int&gt;"));
  assert.ok(!out.includes("<script>"));
  assert.ok(!out.includes("onerror="));
  assert.ok(!out.includes("javascript:alert"));
  assert.ok(out.includes('<img src="https://p.ananas.chaoxing.com/a.png"'));
});

test("logStore and questionStore methods remain safe when detached", () => {
  const { addLog, clearLog } = useLogStore();
  const { addQuestion, clearQuestion } = useQuestionStore();
  clearLog();
  clearQuestion();
  const fakeHandler = { addLog, addQuestion };
  fakeHandler.addLog("测试日志", "primary");
  fakeHandler.addQuestion({ title: "测试题" });
  assert.equal(useLogStore().logList.length, 1);
  assert.equal(useQuestionStore().questionList.length, 1);
  clearLog();
  clearQuestion();
});

test("buildCandidateCombinations generates single and prioritized multiple-choice retries", () => {
  assert.deepEqual(buildCandidateCombinations(4, false), [[0], [1], [2], [3]]);
  const multi = buildCandidateCombinations(3, true);
  assert.equal(multi.length, 7);
  // Size 2 combinations come first, then size 3, then size 1
  assert.equal(multi[0].length, 2);
  assert.equal(multi[1].length, 2);
  assert.equal(multi[2].length, 2);
  assert.equal(multi[3].length, 3);
  assert.equal(multi[4].length, 1);
});

test("video speed helpers clamp bounds, step rates, and migrate config cleanly", () => {
  assert.equal(clampPlaybackRate(0.1), 0.5);
  assert.equal(clampPlaybackRate(20), 16);
  assert.equal(clampPlaybackRate(2.5), 2.5);
  assert.equal(stepPlaybackRate(1, 0.5), 1.5);
  assert.equal(stepPlaybackRate(1.5, 0.5), 2);
  assert.equal(stepPlaybackRate(0.5, -0.5), 0.5);

  const migrated = migrateConfig({ version: "0.2.8" }, createDefaultConfig());
  const cxParams = migrated.platformParams.cx.parts[0].params;
  assert.equal(cxParams.find((p) => p.name === VIDEO_SPEED_SETTING)?.value, 1);
  assert.equal(cxParams.find((p) => p.name === VIDEO_SHORTCUT_SETTING)?.value, true);
});
