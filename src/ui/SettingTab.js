import { vue } from "../globals.js";

export const SettingTab = vue.defineComponent({
  name: "SettingTab",
  props: {
    globalConfig: {}
  },
  setup() {
    return (_ctx) => {
      const ElDivider = vue.resolveComponent("el-divider");
      const ElCheckbox = vue.resolveComponent("el-checkbox");
      const ElInputNumber = vue.resolveComponent("el-input-number");
      const ElFormItem = vue.resolveComponent("el-form-item");
      return (vue.openBlock(), vue.createElementBlock("div", { class: "setting" }, [
        (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.globalConfig.platformParams[_ctx.globalConfig.platformName].parts, (part) => (
          vue.openBlock(), vue.createElementBlock("div", { key: part.name }, [
            vue.createVNode(ElDivider, { "border-style": "dashed" }, {
              default: vue.withCtx(() => [
                vue.createElementVNode("span", { class: "setting-section-title" }, vue.toDisplayString(part.name), 1)
              ]),
              _: 2
            }, 1024),
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(part.params, (param) => (
              vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: param.name }, [
                param.type === "boolean"
                  ? (vue.openBlock(), vue.createBlock(ElCheckbox, {
                    key: 0,
                    class: "setting-checkbox",
                    modelValue: param.value,
                    "onUpdate:modelValue": ($event) => { param.value = $event; },
                    label: param.name,
                    size: "small"
                  }, null, 8, ["modelValue", "onUpdate:modelValue", "label"]))
                  : (vue.openBlock(), vue.createBlock(ElFormItem, {
                    key: 1,
                    label: param.name,
                    required: ""
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(ElInputNumber, {
                        modelValue: param.value,
                        "onUpdate:modelValue": ($event) => { param.value = $event; },
                        min: param.min ?? 3e3,
                        max: param.max,
                        step: param.step ?? 1e3,
                        "controls-position": "right",
                        size: "small"
                      }, null, 8, ["modelValue", "onUpdate:modelValue", "min", "max", "step"])
                    ]),
                    _: 2
                  }, 1032, ["label"]))
              ], 64)
            )), 128))
          ])
        )), 128)),
        vue.createElementVNode("div", null, [
          vue.createVNode(ElDivider, { "border-style": "dashed" }, {
            default: vue.withCtx(() => [
              vue.createElementVNode("span", { class: "setting-section-title" }, vue.toDisplayString(_ctx.globalConfig.otherParams.name), 1)
            ]),
            _: 1
          }),
          (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.globalConfig.otherParams.params, (item) => (
            vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: item.name }, [
              item.type === "boolean"
                ? (vue.openBlock(), vue.createBlock(ElCheckbox, {
                  key: 0,
                  modelValue: item.value,
                  "onUpdate:modelValue": ($event) => { item.value = $event; },
                  size: "small"
                }, null, 8, ["modelValue", "onUpdate:modelValue"]))
                : (vue.openBlock(), vue.createBlock(ElFormItem, {
                  key: 1,
                  class: "setting-number",
                  label: item.name,
                  required: "",
                  size: "small"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(ElInputNumber, {
                      modelValue: item.value,
                      "onUpdate:modelValue": ($event) => { item.value = $event; },
                      min: item.min ?? 3,
                      max: item.max ?? 100,
                      step: item.step ?? 1,
                      size: "small"
                    }, null, 8, ["modelValue", "onUpdate:modelValue", "min", "max", "step"])
                  ]),
                  _: 2
                }, 1032, ["label"]))
            ], 64)
          )), 128))
        ])
      ]));
    };
  }
});
