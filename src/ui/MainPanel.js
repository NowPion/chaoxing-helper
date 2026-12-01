import logoIconUrl from "../../assets/icons/icon48.png";
import { vue } from "../globals.js";
import { useCxChapterLogic } from "../platforms/chaoxing/chapter.js";
import { useCxExamLogic } from "../platforms/chaoxing/exam.js";
import { useCxWorkLogic } from "../platforms/chaoxing/work.js";
import { useZhsAnswerLogic } from "../platforms/zhihuishu/answer.js";
import { persistConfig, useConfigStore } from "../stores/config.js";
import { useLogStore } from "../stores/log.js";
import { useQuestionStore } from "../stores/question.js";
import { AnswerTab } from "./AnswerTab.js";
import { AgreementTab, TutorialTab } from "./GuideTabs.js";
import { HomeTab } from "./HomeTab.js";
import { SettingTab } from "./SettingTab.js";
import { FullScreenIcon, MinusIcon, WarningIcon } from "./icons.js";

const DEFAULT_CARD_WIDTH = "310px";
const ANSWER_CARD_WIDTH = "630px";
const ANSWER_TAB_NAME = "1";
const WINDOW_EDGE_OFFSET = 11;
const PANEL_WIDTH = 334;
const MINIMIZED_PANEL_HEIGHT = 35;

const ContentTabs = vue.defineComponent({
  name: "ContentTabs",
  emits: ["customEvent"],
  setup(_, { emit }) {
    const isShow = vue.ref(false);
    const configStore = useConfigStore();
    const logStore = useLogStore();
    const questionStore = useQuestionStore();
    const currentUrl = window.location.href;
    const cardWidth = vue.computed(() => (configStore.menuIndex === ANSWER_TAB_NAME ? ANSWER_CARD_WIDTH : DEFAULT_CARD_WIDTH));

    document.querySelector("li>a.experience:not([onclick])")?.click();
    logStore.addLog("脚本加载成功（本地 Magpie AI 模式），正在解析网页", "primary");
    logStore.addLog("请不要多个同类脚本同时启用，避免冲突", "warning");

    const urlLogicPairs = [
      { keyword: "/mycourse/studentstudy", logic: useCxChapterLogic },
      { keyword: "/mooc2/work/dowork", logic: useCxWorkLogic },
      { keyword: "/exam-ans/exam", logic: useCxExamLogic },
      {
        keyword: "mycourse/stu?courseid",
        logic: () => {
          logStore.addLog("该页面无任务，请进入章节或答题页面使用", "error");
        }
      },
      { keyword: "/stuExamWeb.html", logic: useZhsAnswerLogic }
    ];

    const updateVisible = (visible) => {
      isShow.value = visible;
      emit("customEvent", visible);
    };

    const matchedPair = urlLogicPairs.find(({ keyword }) => currentUrl.includes(keyword));
    if (matchedPair) {
      matchedPair.logic();
      updateVisible(true);
    } else {
      updateVisible(false);
    }

    const tabs = vue.computed(() => [
      { name: "0", label: "首页", component: HomeTab, props: { logList: logStore.logList } },
      { name: ANSWER_TAB_NAME, label: "答题", component: AnswerTab, props: { questionList: questionStore.questionList } },
      { name: "2", label: "设置", component: SettingTab, props: { globalConfig: configStore } },
      { name: "3", label: "教程", component: TutorialTab },
      { name: "4", label: "协议", component: AgreementTab }
    ]);

    return (_ctx, _cache) => {
      const ElTabPane = vue.resolveComponent("el-tab-pane");
      const ElTabs = vue.resolveComponent("el-tabs");
      return (vue.openBlock(), vue.createElementBlock("div", {
        style: vue.normalizeStyle({ width: cardWidth.value }),
        class: "card_content"
      }, [
        vue.createVNode(ElTabs, {
          modelValue: vue.unref(configStore).menuIndex,
          "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => { vue.unref(configStore).menuIndex = $event; }),
          class: "demo-tabs"
        }, {
          default: vue.withCtx(() => [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(tabs.value, (tab) => (
              vue.openBlock(), vue.createBlock(ElTabPane, {
                key: tab.name,
                name: tab.name,
                label: tab.label
              }, {
                default: vue.withCtx(() => [
                  (vue.openBlock(), vue.createBlock(vue.resolveDynamicComponent(tab.component), vue.mergeProps({ ref_for: true }, tab.props), null, 16))
                ]),
                _: 2
              }, 1032, ["name", "label"])
            )), 128))
          ]),
          _: 1
        }, 8, ["modelValue"])
      ], 4));
    };
  }
});

const ZoomButtons = vue.defineComponent({
  name: "ZoomButtons",
  emits: ["toggleZoom"],
  setup(_, { emit }) {
    const toggleZoom = (value) => emit("toggleZoom", value);
    return (_ctx, _cache) => {
      const ElIcon = vue.resolveComponent("el-icon");
      return (vue.openBlock(), vue.createElementBlock("div", {
        onMousedown: _cache[2] || (_cache[2] = vue.withModifiers(() => {}, ["stop"]))
      }, [
        vue.createVNode(ElIcon, {
          onClick: _cache[0] || (_cache[0] = () => toggleZoom(true)),
          class: "zoom-icon",
          size: "small"
        }, {
          default: vue.withCtx(() => [vue.createVNode(MinusIcon)]),
          _: 1
        }),
        vue.createVNode(ElIcon, {
          onClick: _cache[1] || (_cache[1] = () => toggleZoom(false)),
          class: "zoom-icon is-spaced",
          size: "small"
        }, {
          default: vue.withCtx(() => [vue.createVNode(FullScreenIcon)]),
          _: 1
        })
      ], 32));
    };
  }
});

const FloatingLayout = vue.defineComponent({
  name: "FloatingLayout",
  setup() {
    const isShow = vue.ref(false);
    const configStore = useConfigStore();
    const currentPlatformName = vue.computed(() => configStore.platformParams[configStore.platformName].name);

    vue.watch(configStore, (newVal) => {
      persistConfig(newVal);
    }, { deep: true });

    const isDragging = vue.ref(false);
    const offsetX = vue.ref(0);
    const offsetY = vue.ref(0);
    const moveStyle = vue.ref({
      left: configStore.position.x,
      top: configStore.position.y
    });

    const handleVisibleChange = (visible) => {
      isShow.value = visible;
    };

    const drag = (event) => {
      if (!isDragging.value)
        return;
      const x = event.clientX - offsetX.value;
      const y = event.clientY - offsetY.value;
      let nextLeft = `${x - WINDOW_EDGE_OFFSET}px`;
      let nextTop = `${y - WINDOW_EDGE_OFFSET}px`;
      if (x < 0)
        nextLeft = "0px";
      if (y < 0)
        nextTop = "0px";
      if (x > window.innerWidth - PANEL_WIDTH)
        nextLeft = `${window.innerWidth - PANEL_WIDTH}px`;
      if (y > window.innerHeight - MINIMIZED_PANEL_HEIGHT)
        nextTop = `${window.innerHeight - MINIMIZED_PANEL_HEIGHT}px`;
      moveStyle.value = { left: nextLeft, top: nextTop };
      configStore.position.x = nextLeft;
      configStore.position.y = nextTop;
    };

    const endDrag = () => {
      isDragging.value = false;
      document.removeEventListener("mousemove", drag);
      document.removeEventListener("mouseup", endDrag);
    };

    const startDrag = (event) => {
      isDragging.value = true;
      const header = event.currentTarget;
      offsetX.value = event.clientX - header.getBoundingClientRect().left;
      offsetY.value = event.clientY - header.getBoundingClientRect().top;
      document.addEventListener("mousemove", drag);
      document.addEventListener("mouseup", endDrag);
    };

    return (_ctx, _cache) => {
      const ElIcon = vue.resolveComponent("el-icon");
      const ElTooltip = vue.resolveComponent("el-tooltip");
      const ElText = vue.resolveComponent("el-text");
      const ElDivider = vue.resolveComponent("el-divider");
      const ElCard = vue.resolveComponent("el-card");
      return vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", {
        style: vue.normalizeStyle(moveStyle.value),
        class: "main-page"
      }, [
        vue.withDirectives(vue.createElementVNode("div", { class: "overlay" }, null, 512), [[vue.vShow, isDragging.value]]),
        vue.createVNode(ElCard, {
          "close-on-click-modal": false,
          "lock-scroll": false,
          modal: false,
          "show-close": false,
          "modal-class": "modal"
        }, {
          header: vue.withCtx(() => [
            vue.createElementVNode("div", {
              class: "card-header",
              onMousedown: startDrag
            }, [
              vue.createElementVNode("div", { class: "title" }, [
                vue.createElementVNode("img", {
                  src: logoIconUrl,
                  alt: "logo",
                  class: "header-logo"
                }),
                vue.createElementVNode("span", null, vue.toDisplayString(currentPlatformName.value), 1),
                vue.createVNode(ElTooltip, {
                  teleported: false,
                  effect: "dark",
                  placement: "top-start",
                  content: "<span>注意事项：<br/>请尽量使用新版课程页面，并在「答题」页配置本地 Magpie 密钥。<br/></span>",
                  "raw-content": ""
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(ElIcon, { class: "warning-icon", size: "small" }, {
                      default: vue.withCtx(() => [vue.createVNode(WarningIcon)]),
                      _: 1
                    })
                  ]),
                  _: 1
                })
              ]),
              vue.createVNode(ZoomButtons, {
                onToggleZoom: _cache[0] || (_cache[0] = ($event) => { vue.unref(configStore).isMinus = $event; })
              })
            ], 32)
          ]),
          default: vue.withCtx(() => [
            vue.withDirectives(vue.createVNode(ContentTabs, { onCustomEvent: handleVisibleChange }, null, 512), [
              [vue.vShow, !vue.unref(configStore).isMinus]
            ]),
            vue.withDirectives(vue.createElementVNode("div", { class: "minus" }, [
              vue.createVNode(ElText, { type: "info", size: "small" }, {
                default: vue.withCtx(() => [vue.createTextVNode("已最小化，点击上方按钮恢复")]),
                _: 1
              }),
              vue.createVNode(ElDivider, { class: "compact-divider", "border-style": "dashed" })
            ], 512), [[vue.vShow, vue.unref(configStore).isMinus]])
          ]),
          _: 1
        })
      ], 4)), [[vue.vShow, isShow.value]]);
    };
  }
});

export const App = vue.defineComponent({
  name: "App",
  setup() {
    const platformMatchers = [
      { keyword: "chaoxing", platformName: "cx" },
      { keyword: "zhihuishu", platformName: "zhs" }
    ];
    const configStore = useConfigStore();
    const matchedPlatform = platformMatchers.find(({ keyword }) => window.location.href.includes(keyword));
    if (matchedPlatform) {
      configStore.platformName = matchedPlatform.platformName;
    }
    return () => (vue.openBlock(), vue.createBlock(FloatingLayout));
  }
});
