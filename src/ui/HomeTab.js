import { vue } from "../globals.js";
import { useConfigStore } from "../stores/config.js";

const ANSWER_TAB_NAME = "1";

export const HomeTab = vue.defineComponent({
  name: "HomeTab",
  props: {
    logList: { default: () => [] }
  },
  setup() {
    const configStore = useConfigStore();
    const handleLogClick = (event) => {
      const actionElement = event.target?.closest?.('[data-log-action="show-answer-tab"]');
      if (!actionElement)
        return;
      event.preventDefault();
      configStore.menuIndex = ANSWER_TAB_NAME;
    };
    return (_ctx) => {
      const ElText = vue.resolveComponent("el-text");
      const ElDivider = vue.resolveComponent("el-divider");
      const ElScrollbar = vue.resolveComponent("el-scrollbar");
      return (vue.openBlock(), vue.createElementBlock("div", { class: "script-home" }, [
        vue.createVNode(ElScrollbar, {
          always: "",
          class: "log",
          "max-height": "230px",
          onClick: handleLogClick
        }, {
          default: vue.withCtx(() => [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.logList, (item, index) => (
              vue.openBlock(), vue.createElementBlock("div", { key: index }, [
                vue.createVNode(ElText, {
                  class: "log-time",
                  size: "small",
                  type: "info"
                }, {
                  default: vue.withCtx(() => [vue.createTextVNode(vue.toDisplayString(item.time), 1)]),
                  _: 2
                }, 1024),
                vue.createVNode(ElText, null, {
                  default: vue.withCtx(() => [vue.createTextVNode(" ")]),
                  _: 1
                }),
                vue.createVNode(ElText, {
                  type: item.type ? item.type : "primary",
                  size: "small",
                  innerHTML: item.message
                }, null, 8, ["type", "innerHTML"]),
                vue.createVNode(ElDivider, {
                  class: "log-divider",
                  "border-style": "dashed"
                })
              ])
            )), 128))
          ]),
          _: 1
        })
      ]));
    };
  }
});
