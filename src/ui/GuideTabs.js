import { vue } from "../globals.js";

const tutorialContent = vue.createStaticVNode(
  '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用教程</h2><span class="guide-tag">Chrome 扩展</span></div><p class="guide-subtitle">接入任意 OpenAI 兼容接口（本地或云端模型）进行自动答题。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">准备 OpenAI 兼容接口</h3></div><p class="guide-copy">支持任意提供 <code>/v1/chat/completions</code> 与 <code>/v1/models</code> 的本地或云端 AI 接口（如 Ollama、vLLM、OneAPI、OpenAI、DeepSeek 等）。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">配置接口、密钥与模型</h3></div><p class="guide-copy">点击浏览器右上角扩展图标或在「答题」页填写配置，自动持久化到浏览器扩展存储：</p><ol class="guide-flow" aria-label="模型配置步骤"><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">1</span><span>填写接口与密钥</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">2</span><span>拉取并选择模型</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">3</span><span>测试连接并刷新</span></li></ol></li></ol>',
  2
);

export const TutorialTab = vue.defineComponent({
  name: "TutorialTab",
  render() {
    return (vue.openBlock(), vue.createElementBlock("section", {
      class: "guide-page",
      "aria-label": "使用教程",
      tabindex: "0"
    }, [tutorialContent]));
  }
});

const agreementContent = vue.createStaticVNode(
  '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用协议</h2><span class="guide-tag">共 4 项</span></div><p class="guide-subtitle">使用前，请仔细阅读以下声明。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">学习与研究用途</h3></div><p class="guide-copy">本项目仅供前端技术学习、DOM 自动化与大模型接口集成研究使用。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">遵守法律法规</h3></div><p class="guide-copy">使用者需严格遵守适用法律法规及所在机构规范，自行承担使用所产生的一切后果。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">03</span><h3 class="guide-card-title">本地运行与数据隐私</h3></div><p class="guide-copy">扩展不向任何第三方收费题库发送数据，模型请求仅发往你自行配置的接口地址。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">04</span><h3 class="guide-card-title">开源协议</h3></div><p class="guide-copy">项目遵循 MIT 开源协议发布。</p></li></ol>',
  2
);

export const AgreementTab = vue.defineComponent({
  name: "AgreementTab",
  render() {
    return (vue.openBlock(), vue.createElementBlock("section", {
      class: "guide-page",
      "aria-label": "使用协议",
      tabindex: "0"
    }, [agreementContent]));
  }
});
