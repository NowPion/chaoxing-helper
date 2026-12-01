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
│   ├── globals.js / globals.ext.js  # 油猴全局依赖 / 扩展本地打包依赖
│   ├── userscript-header.txt        # 油猴脚本元数据头
│   ├── gm/
│   │   ├── index.js                 # Tampermonkey GM_* 封装
│   │   └── extension.js             # Chrome MV3 扩展桥接适配层
│   ├── ai/                          # Magpie OpenAI 兼容客户端、识图、解析、重试、缓存
│   ├── stores/                      # Pinia 状态管理（配置/日志/题目）
│   ├── platforms/                   # 超星学习通与知到智慧树核心逻辑
│   ├── ui/                          # 悬浮窗、日志、答题配置、设置与教程组件
│   ├── styles/layout.css            # Shadow DOM 面板样式
│   ├── utils/                       # DOM 文本提取、HTML 安全转义、iframe 调度
│   └── vendor/typr.js               # TTF/OTF 字形解析库
├── extension/                       # Chrome MV3 扩展源码（manifest / background / bridge / popup）
├── assets/                          # Logo、扩展全套图标、离线字体映射表 table.json
├── scripts/
│   ├── build.mjs                    # 构建油猴脚本 → dist/chaoxing-helper.user.js
│   └── build-ext.mjs                # 构建 Chrome 扩展 → dist-ext/
├── tests/ai.test.mjs                # 单元测试
├── dist/chaoxing-helper.user.js     # 油猴脚本产物
└── dist-ext/                        # 可直接加载的 Chrome MV3 扩展目录
```

## 安装与使用

### 方式一：Chrome 原生扩展（推荐，免油猴、完全离线）

1. 在 Chrome 地址栏打开 `chrome://extensions/`
2. 打开右上角 **开发者模式**
3. 点击左上角 **加载已解压的扩展程序**，选择本项目的 `dist-ext` 文件夹
4. 点击浏览器右上角的僵尸 Logo 图标打开 **Popup 配置面板**：
   - **接口地址**：默认 `http://127.0.0.1:3425/v1/chat/completions`（本地 Docker Magpie）
   - **Magpie Gateway Key**：填写你的 Gateway Key
   - **作答模型**：点击 **拉取模型** 后点击模型标签选择
   - 点击 **测试连接** 验证通过即可（配置自动同步至所有已打开的课程页）

### 方式二：油猴脚本（Tampermonkey）

1. 在 Chrome 安装 Tampermonkey 后，打开 `dist/chaoxing-helper.user.js`（或直接访问 GitHub Raw 链接）安装。
2. 进入超星或智慧树课程页面，在悬浮窗 **「答题」** 标签页填写接口、密钥与模型即可。

## 本地开发、构建与测试

```bash
npm install
npm test
npm run build        # 仅构建油猴脚本 → dist/chaoxing-helper.user.js
npm run build:ext    # 仅构建 Chrome 扩展 → dist-ext/
npm run build:all    # 同时构建油猴脚本与 Chrome 扩展
```

## License

MIT
