import { vue } from "../globals.js";

const tutorialContent = vue.createStaticVNode(
  '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用教程</h2><span class="guide-tag">本地 AI 模型</span></div><p class="guide-subtitle">接入本地 Docker Magpie 或任意 OpenAI 兼容接口进行答题。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">启动本地 Magpie 网关</h3></div><p class="guide-copy">确保本地 Docker 容器 <strong>magpie</strong> 处于运行状态（默认端口 <code>3425</code>），并准备好 Magpie Gateway Key。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">配置接口、密钥与模型</h3></div><p class="guide-copy">填写后会自动持久化到油猴隔离存储，请依次操作：</p><ol class="guide-flow" aria-label="本地模型配置步骤"><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">1</span><span>打开「答题」</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">2</span><span>填入密钥并拉取模型</span></li><li class="guide-flow-step"><span class="guide-flow-number" aria-hidden="true">3</span><span>测试连接并刷新</span></li></ol></li></ol>',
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
  '<header class="guide-header"><div class="guide-heading-row"><h2 class="guide-title">使用协议</h2><span class="guide-tag">共 4 项</span></div><p class="guide-subtitle">使用前，请仔细阅读以下声明。</p></header><ol class="guide-list"><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">01</span><h3 class="guide-card-title">学习与研究用途</h3></div><p class="guide-copy">本项目仅供前端技术学习、DOM 自动化与本地大模型接口集成研究使用。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">02</span><h3 class="guide-card-title">遵守法律法规</h3></div><p class="guide-copy">使用者需严格遵守适用法律法规及所在机构规范，自行承担使用所产生的一切后果。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">03</span><h3 class="guide-card-title">本地运行与数据隐私</h3></div><p class="guide-copy">脚本不向任何第三方收费题库发送数据，模型请求仅发往你自行配置的本地或自定义接口地址。</p></li><li class="guide-card"><div class="guide-card-heading"><span class="guide-number" aria-hidden="true">04</span><h3 class="guide-card-title">开源协议</h3></div><p class="guide-copy">项目遵循 MIT 开源协议发布。</p></li></ol>',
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
