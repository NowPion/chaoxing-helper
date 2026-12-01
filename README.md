<p align="center">
  <img src="./assets/logo.png" alt="chaoxing-helper logo" width="128" height="128" />
</p>

<h1 align="center">chaoxing-helper</h1>

<p align="center">
  超星学习通 / 知到智慧树网课辅助 Chrome 扩展（Manifest V3），支持接入任意 OpenAI 兼容模型（本地或云端）自动答题与图片识图。
</p>

## 核心特性

- **纯 Chrome MV3 扩展，完全离线打包**：内置全部前端依赖与离线字体映射表，无外部 CDN 依赖，独立 IIFE 隔离不污染网页全局环境。
- **自定义 AI 答题（OpenAI 兼容）**：支持 Ollama、vLLM、OneAPI、OpenAI、DeepSeek 等任意提供 `/v1/chat/completions` 与 `/v1/models` 的接口，支持一键拉取模型列表、连接测试与点击切换。
- **多模态图片识图**：自动提取题目与选项中的 `<img>` 转 base64 发送给支持 Vision 的模型；非识图模型报错时自动降级纯文本重试。
- **高可靠答题流程**：
  - 支持单选、多选、判断、多空填空、简答题结构化 JSON 解析与 `<think>` 清洗；
  - 选项字母自动精准映射回选项原文；
  - 内置 500 条本地持久化 LRU 答案缓存、429/5xx/格式错误退避重试，以及面板「重试失败题」自动回填。
- **平台覆盖**：
  - **超星学习通**：音视频静音续播、视频弹题自动作答、文档/电子书阅读、章节作业/新版作业/新版考试自动答题、按需字体反爬解密（`Typr.js`）。
  - **知到智慧树**：答题页面自动解析作答、自动切题开关支持。
- **隐私与隔离**：零第三方题库外联与数据上报；UI 运行在封闭 Shadow DOM 中；API Key 保存在 `chrome.storage.local`，不写入网页 `localStorage`。

## 目录结构

```text
chaoxing-helper/
├── src/
│   ├── main.js                   # 启动入口与 Shadow DOM 挂载
│   ├── globals.js                # Vue / Pinia / Element Plus / RxJS / md5 依赖入口
│   ├── runtime/bridge-client.js  # MAIN 世界与扩展后台的通信适配层
│   ├── ai/                       # OpenAI 兼容客户端、识图、解析、重试、缓存
│   ├── stores/                   # Pinia 状态管理（配置/日志/题目）
│   ├── platforms/                # 超星学习通与知到智慧树核心逻辑
│   ├── ui/                       # 悬浮窗、日志、答题配置、设置与教程组件
│   ├── styles/layout.css         # Shadow DOM 面板样式
│   ├── utils/                    # DOM 文本提取、HTML 安全转义、iframe 调度
│   └── vendor/typr.js            # TTF/OTF 字形解析库
├── extension/                    # Chrome MV3 扩展源码（manifest / background / bridge / popup）
├── assets/                       # Logo、扩展全套图标、离线字体映射表 table.json
├── scripts/build.mjs             # esbuild 打包脚本 → dist/
├── tests/ai.test.mjs             # 单元测试
└── dist/                         # 可直接加载进 Chrome 的扩展产物目录
```

## 安装与使用

1. 打开 Chrome，地址栏输入 `chrome://extensions/` 回车。
2. 打开右上角 **开发者模式**。
3. 点击左上角 **加载已解压的扩展程序**，选择本项目的 `dist` 文件夹。
4. 点击浏览器右上角扩展图标打开 **Popup 配置面板**：
   - **接口地址**：填写你的 OpenAI 兼容接口地址（如 `http://127.0.0.1:11434/v1` 或 `https://api.openai.com/v1`）
   - **API Key**：填写对应密钥（本地无鉴权服务可留空）
   - **作答模型**：点击 **拉取模型** 后点选一个模型（或手动输入）
   - 点击 **测试连接** 验证通过后，进入超星或智慧树课程页即可使用（配置会自动实时同步至已打开的课程页）。

## 本地开发、构建与测试

```bash
npm install
npm test
npm run build
```

## License

MIT
