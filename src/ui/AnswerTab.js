import { clearAnswerCache, getAnswerCacheCount } from "../ai/cache.js";
import { fetchLocalModels, getAnswer, testLocalConnection } from "../ai/client.js";
import { DEFAULT_LOCAL_MODEL } from "../ai/endpoints.js";
import { getAnswerValues } from "../ai/parser.js";
import { vue } from "../globals.js";
import { useConfigStore } from "../stores/config.js";
import { useLogStore } from "../stores/log.js";
import { sanitizeDisplayHtml } from "../utils/dom.js";

const answerLegendVNode = vue.createStaticVNode(
  '<div class="answer-legend" aria-label="答案状态说明"><span class="answer-result--success">有答案</span><span class="answer-result--searching">查询中</span><span class="answer-result--pending">等待中</span><span class="answer-result--error">未找到 / 失败</span></div>',
  1
);

export const AnswerTab = vue.defineComponent({
  name: "AnswerTab",
  props: {
    questionList: { default: () => [] }
  },
  setup(props) {
    const isTokenEditing = vue.ref(false);
    const isLoadingModels = vue.ref(false);
    const isTesting = vue.ref(false);
    const isRetrying = vue.ref(false);
    const modelOptions = vue.ref([]);
    const modelStatus = vue.ref("");
    const modelStatusError = vue.ref(false);
    const cacheCount = vue.ref(getAnswerCacheCount());
    const configStore = useConfigStore();
    const logStore = useLogStore();

    const getAnswerStatus = (question) => question.answerStatus ?? (question.answer.length ? "success" : "pending");

    const failedCount = vue.computed(() => props.questionList.filter((q) => getAnswerStatus(q) === "error").length);

    vue.watch(() => props.questionList.map((q) => q.answerStatus), () => {
      cacheCount.value = getAnswerCacheCount();
    });

    const loadModels = async () => {
      if (isLoadingModels.value)
        return;
      isLoadingModels.value = true;
      modelStatusError.value = false;
      modelStatus.value = "正在拉取 Magpie 模型列表…";
      try {
        const res = await fetchLocalModels();
        modelOptions.value = res.models;
        modelStatus.value = res.message;
        modelStatusError.value = !res.ok;
        if (res.ok && res.models.length) {
          const current = String(configStore.queryApis[0].model || "").trim();
          if (!current || (current === DEFAULT_LOCAL_MODEL && !res.models.includes(DEFAULT_LOCAL_MODEL))) {
            configStore.queryApis[0].model = res.models[0];
          }
        }
      } finally {
        isLoadingModels.value = false;
      }
    };

    const runConnectionTest = async () => {
      if (isTesting.value)
        return;
      isTesting.value = true;
      modelStatusError.value = false;
      modelStatus.value = "正在测试 Magpie 模型连接…";
      try {
        const res = await testLocalConnection();
        modelStatus.value = res.message;
        modelStatusError.value = !res.ok;
      } finally {
        isTesting.value = false;
      }
    };

    const retryFailedQuestions = async () => {
      if (isRetrying.value)
        return;
      const failed = props.questionList.filter((q) => getAnswerStatus(q) === "error");
      if (!failed.length) {
        modelStatusError.value = false;
        modelStatus.value = "当前没有失败的题目需要重试";
        return;
      }
      isRetrying.value = true;
      modelStatusError.value = false;
      let successCount = 0;
      modelStatus.value = `正在重试 ${failed.length} 道失败题…`;
      try {
        for (const question of failed) {
          question.answerStatus = "searching";
          question.answer = [];
          const answerData = await getAnswer(question, { skipDelay: true, bypassCache: true });
          const values = getAnswerValues(answerData, question);
          if (values?.length) {
            question.answer = values;
            question.answerStatus = "success";
            try {
              question._fillFn?.(question);
            } catch {
            }
            successCount += 1;
            logStore.addLog(`重试作答成功（${answerData.meta?.model || "本地模型"}）`, "success");
          } else {
            question.answerStatus = "error";
            question.answer = [answerData.error?.message || "未查询到答案"];
          }
        }
        cacheCount.value = getAnswerCacheCount();
        modelStatusError.value = successCount < failed.length;
        modelStatus.value = `重试完成：成功 ${successCount}/${failed.length} 道`;
      } finally {
        isRetrying.value = false;
      }
    };

    const handleClearCache = () => {
      clearAnswerCache();
      cacheCount.value = 0;
      modelStatusError.value = false;
      modelStatus.value = "已清空本地答案缓存";
    };

    const selectModel = (modelId) => {
      configStore.queryApis[0].model = modelId;
    };

    const getDisplayTitle = (question) => sanitizeDisplayHtml(question.searchText?.stem || question.title);

    return (_ctx, _cache) => {
      const ElButton = vue.resolveComponent("el-button");
      const ElCheckbox = vue.resolveComponent("el-checkbox");
      const ElInput = vue.resolveComponent("el-input");
      const ElTableColumn = vue.resolveComponent("el-table-column");
      const ElTable = vue.resolveComponent("el-table");
      const ElEmpty = vue.resolveComponent("el-empty");
      return (vue.openBlock(), vue.createElementBlock(vue.Fragment, null, [
        vue.createElementVNode("div", { class: "local-ai-config" }, [
          vue.createVNode(ElInput, {
            class: "token-input",
            size: "small",
            modelValue: vue.unref(configStore).queryApis[0].url,
            "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => { vue.unref(configStore).queryApis[0].url = $event; }),
            placeholder: "http://127.0.0.1:3425/v1/chat/completions"
          }, {
            prepend: vue.withCtx(() => [
              vue.createVNode(ElButton, { class: "token-label" }, {
                default: vue.withCtx(() => [vue.createTextVNode("接口")]),
                _: 1
              })
            ]),
            _: 1
          }, 8, ["modelValue"]),
          vue.createVNode(ElInput, {
            class: "token-input",
            size: "small",
            modelValue: vue.unref(configStore).queryApis[0].token,
            "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => { vue.unref(configStore).queryApis[0].token = $event; }),
            type: isTokenEditing.value ? "text" : "password",
            onFocus: _cache[1] || (_cache[1] = () => { isTokenEditing.value = true; }),
            onBlur: _cache[2] || (_cache[2] = () => { isTokenEditing.value = false; }),
            placeholder: "填写本地 Magpie Gateway Key（Authorization Bearer）"
          }, {
            prepend: vue.withCtx(() => [
              vue.createVNode(ElButton, { class: "token-label" }, {
                default: vue.withCtx(() => [vue.createTextVNode("密钥")]),
                _: 1
              })
            ]),
            _: 1
          }, 8, ["modelValue", "type"]),
          vue.createVNode(ElInput, {
            class: "token-input",
            size: "small",
            modelValue: vue.unref(configStore).queryApis[0].model,
            "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => { vue.unref(configStore).queryApis[0].model = $event; }),
            placeholder: "填写模型名称，或点击右侧拉取 Magpie 模型列表"
          }, {
            prepend: vue.withCtx(() => [
              vue.createVNode(ElButton, { class: "token-label" }, {
                default: vue.withCtx(() => [vue.createTextVNode("模型")]),
                _: 1
              })
            ]),
            append: vue.withCtx(() => [
              vue.createVNode(ElButton, {
                loading: isLoadingModels.value,
                onClick: loadModels
              }, {
                default: vue.withCtx(() => [vue.createTextVNode("拉取模型")]),
                _: 1
              }, 8, ["loading"])
            ]),
            _: 1
          }, 8, ["modelValue"]),
          vue.createElementVNode("div", { class: "local-ai-actions" }, [
            vue.createVNode(ElCheckbox, {
              size: "small",
              modelValue: vue.unref(configStore).queryApis[0].enableVision,
              "onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => { vue.unref(configStore).queryApis[0].enableVision = $event; }),
              label: "启用图片识图"
            }, null, 8, ["modelValue"]),
            vue.createElementVNode("div", { class: "local-ai-btn-group" }, [
              vue.createVNode(ElButton, {
                size: "small",
                loading: isTesting.value,
                onClick: runConnectionTest
              }, {
                default: vue.withCtx(() => [vue.createTextVNode("测试连接")]),
                _: 1
              }, 8, ["loading"]),
              vue.createVNode(ElButton, {
                size: "small",
                type: "primary",
                plain: "",
                disabled: !failedCount.value,
                loading: isRetrying.value,
                onClick: retryFailedQuestions
              }, {
                default: vue.withCtx(() => [
                  vue.createTextVNode(vue.toDisplayString(failedCount.value ? `重试失败题 (${failedCount.value})` : "重试失败题"), 1)
                ]),
                _: 1
              }, 8, ["disabled", "loading"]),
              vue.createVNode(ElButton, {
                size: "small",
                disabled: !cacheCount.value,
                onClick: handleClearCache
              }, {
                default: vue.withCtx(() => [
                  vue.createTextVNode(vue.toDisplayString(`清空缓存 (${cacheCount.value})`), 1)
                ]),
                _: 1
              }, 8, ["disabled"])
            ])
          ]),
          modelStatus.value
            ? (vue.openBlock(), vue.createElementBlock("div", {
              key: 0,
              class: vue.normalizeClass(["local-ai-status", modelStatusError.value ? "is-error" : "is-ok"])
            }, vue.toDisplayString(modelStatus.value), 3))
            : vue.createCommentVNode("", true),
          modelOptions.value.length
            ? (vue.openBlock(), vue.createElementBlock("div", { class: "local-ai-models" }, [
              (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(modelOptions.value, (modelId) => (
                vue.openBlock(), vue.createElementBlock("button", {
                  key: modelId,
                  type: "button",
                  class: vue.normalizeClass(["local-ai-model-chip", { "is-active": vue.unref(configStore).queryApis[0].model === modelId }]),
                  onClick: () => selectModel(modelId)
                }, vue.toDisplayString(modelId), 11, ["onClick"])
              )), 128))
            ]))
            : vue.createCommentVNode("", true)
        ]),
        vue.withDirectives(vue.createElementVNode("div", { class: "question_table" }, [
          answerLegendVNode,
          vue.createVNode(ElTable, {
            stripe: "",
            data: _ctx.questionList,
            "max-height": "400",
            class: "question-list"
          }, {
            default: vue.withCtx(() => [
              vue.createVNode(ElTableColumn, { type: "index", width: "40" }),
              vue.createVNode(ElTableColumn, { prop: "title", label: "题目", width: "370" }, {
                default: vue.withCtx((scope) => [
                  vue.createElementVNode("span", { innerHTML: getDisplayTitle(scope.row) }, null, 8, ["innerHTML"])
                ]),
                _: 1
              }),
              vue.createVNode(ElTableColumn, { prop: "answer", label: "答案", width: "215" }, {
                default: vue.withCtx((scope) => [
                  vue.createElementVNode("div", {
                    class: vue.normalizeClass(["answer-result", `answer-result--${getAnswerStatus(scope.row)}`])
                  }, [
                    getAnswerStatus(scope.row) === "pending"
                      ? (vue.openBlock(), vue.createElementBlock("span", { key: 0 }, "等待查询…"))
                      : getAnswerStatus(scope.row) === "searching"
                        ? (vue.openBlock(), vue.createElementBlock("span", { key: 1 }, "正在查询答案…"))
                        : (vue.openBlock(), vue.createElementBlock("div", { key: 2 }, vue.toDisplayString(scope.row.answer.join(" | ")), 1))
                  ], 2)
                ]),
                _: 1
              })
            ]),
            _: 1
          }, 8, ["data"])
        ], 512), [[vue.vShow, _ctx.questionList.length]]),
        vue.withDirectives(vue.createElementVNode("div", null, [
          vue.createVNode(ElEmpty, { description: "该页面无需答题" })
        ], 512), [[vue.vShow, !_ctx.questionList.length]])
      ], 64));
    };
  }
});
