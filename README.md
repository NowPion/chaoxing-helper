<p align="center">
  <img src="./assets/logo.png" alt="chaoxing-helper logo" width="128" height="128" />
</p>

<h1 align="center">chaoxing-helper</h1>

<p align="center">
  超星学习通 / 知到智慧树网课辅助脚本（模块化源码版），全面接入本地 Docker <strong>Magpie</strong>（或任意 OpenAI 兼容接口）进行自动答题，无需购买第三方收费题库卡密。
</p>

## 核心特性

- **本地 AI 答题（OpenAI 兼容）**：默认对接本地 `http://127.0.0.1:3425/v1/chat/completions`（Magpie），支持一键拉取 `/v1/models` 模型列表、连接测试与点击切换模型。
- **多模态图片识图**：自动提取题目与选项中的 `<img>` 转 base64 发送给支持 Vision 的模型；遇到非识图模型时自动降级纯文本重试。
- **高可靠答题流程**：
  - 支持单选、多选、判断、多空填空、简答题结构化 JSON 解析与 `<think>` 清洗；
  - 选项字母自动精准映射回选项原文；
  - 内置 500 条本地持久化 LRU 答案缓存、429/5xx/格式错误退避重试，以及面板「重试失败题」自动回填。
- **平台覆盖**：
  - **超星学习通**：音视频静音续播、视频弹题自动作答、文档/电子书阅读、章节作业/新版作业/新版考试自动答题、按需字体反爬解密（`Typr.js`）。
  - **知到智慧树**：答题页面自动解析作答、自动切题开关支持。
- **隐私与隔离**：移除原第三方题库外联与 UID 上报；UI 运行在封闭 Shadow DOM 中；密钥仅保存在油猴隔离存储中，不写入网页 `localStorage`。

## 目录结构

```text
chaoxing-helper/
├── src/
│   ├── main.js                      # 启动入口与 Shadow DOM 挂载
│   ├── globals.js                   # @require 全局依赖访问封装
│   ├── userscript-header.txt        # 油猴脚本元数据头
│   ├── gm/index.js                  # GM_* API 封装
│   ├── ai/
│   │   ├── endpoints.js             # OpenAI 兼容接口路径标准化
│   │   ├── prompt.js                # 题型识别、课程上下文与多模态 Prompt 构造
│   │   ├── parser.js                # JSON/推理标签清洗与选项映射解析
│   │   ├── cache.js                 # 本地持久化 LRU 答案缓存
│   │   └── client.js                # Magpie 请求、图片拉取、重试与连接测试
│   ├── stores/                      # Pinia 状态管理（配置/日志/题目）
│   ├── platforms/
│   │   ├── base-handler.js          # 通用题型推断与 Levenshtein 相似度匹配
│   │   ├── chaoxing/                # 超星字体解密、视频弹题、章节/作业/考试逻辑
│   │   └── zhihuishu/               # 智慧树答题与 Hook 适配
│   ├── ui/                          # 悬浮窗、日志、答题配置、设置与教程组件
│   ├── styles/layout.css            # Shadow DOM 面板样式
│   ├── utils/                       # DOM 文本提取、HTML 安全转义、iframe 调度
│   └── vendor/typr.js               # TTF/OTF 字形解析库
├── scripts/build.mjs                # esbuild 打包脚本
├── tests/ai.test.mjs                # 单元测试
└── dist/chaoxing-helper.user.js     # 构建生成的油猴脚本产物
```

## 构建与测试

```bash
npm install
npm test
npm run build
```

构建完成后，将生成的 `dist/chaoxing-helper.user.js` 安装或复制到 Tampermonkey 即可使用。

## 配置本地 Magpie

1. 确保本地 Docker `magpie` 容器已启动（默认监听 `3425` 端口）。
2. 进入超星或智慧树课程页，打开悬浮窗 **「答题」** 标签页：
   - **接口**：`http://127.0.0.1:3425/v1/chat/completions`
   - **密钥**：填写你的 Magpie Gateway Key
   - **模型**：点击 **「拉取模型」** 并选择模型，点击 **「测试连接」** 验证通过后刷新页面即可。

## License

MIT
