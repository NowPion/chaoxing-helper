<p align="center">
  <img src="./assets/logo.png" alt="chaoxing-helper logo" width="128" height="128" />
</p>

<h1 align="center">chaoxing-helper</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Manifest V3" />
  <img src="https://img.shields.io/badge/JavaScript-ESM-F7DF1E?logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Bundler-esbuild-FFCF00?logo=esbuild&logoColor=black" alt="esbuild" />
  <img src="https://img.shields.io/badge/AI-OpenAI%20Compatible-2D6A4F?logo=openai&logoColor=white" alt="OpenAI Compatible" />
  <img src="https://img.shields.io/badge/License-MIT-1F7A4C" alt="MIT License" />
</p>

<p align="center">
  <strong>超星学习通 / 知到智慧树 Chrome 扩展（Manifest V3）</strong><br />
  集 <strong>自动刷课</strong> · <strong>视频加速</strong> · <strong>自动答题</strong> · <strong>自动考试</strong> 于一体，右上角固定面板可一键缩小为图标，支持接入任意免费或自定义 OpenAI 兼容 AI 模型。
</p>

## 核心功能

- **自动刷课**：自动完成超星章节内的视频、音频、PPT/PDF 文档、电子书等任务点；支持自动静音播放、断播续播与完成后自动跳转下一章节。
- **视频加速**：在扩展弹窗内自由配置默认播放倍速（`0.5x`–`16x`，内置 `1x / 1.5x / 2x / 3x / 4x` 快捷档位），修改实时生效并防止播放器重置倍速。
- **视频弹题自动过关**：自动识别视频中途弹题并调用 AI 作答，答错自动清除错误缓存、带错误反馈重问或自动排查备选组合，避免卡住视频进度。
- **自动答题与自动考试**：
  - 支持超星学习通章节测验、新版作业、新版考试，以及知到智慧树答题页面；
  - 支持单选、多选、判断、多空填空与简答题，自动推断题型并回填（兼容 UEditor 与原生表单）；
  - 支持按正确率阈值自动提交或暂存、考试自动切题、按需超星字体反爬解密（`Typr.js`）；
  - 支持图片题多模态识图（非识图模型自动降级纯文本）、500 条本地 LRU 答案缓存、失败自动退避重试与弹窗一键「重试失败题」。
- **内置免费模型一键配置**：支持任意 OpenAI 兼容接口，弹窗内置智谱 GLM、魔搭 ModelScope、硅基流动、Google Gemini、Groq、OpenRouter 等免费平台预设，支持一键拉取模型列表与连接测试。
- **右上角固定面板，一键收起**：课程页自动在浏览器右上角以 Shadow DOM 隔离挂载控制面板，点击左上角图标即可缩小为带实时状态角标的悬浮图标（记忆展开/收起状态），同时也支持通过浏览器工具栏扩展图标随时打开。

## 目录结构

```text
chaoxing-helper/
├── src/
│   ├── main.js                   # 静默启动入口、路由分发与 Popup 状态同步
│   ├── globals.js                # RxJS / md5 依赖入口
│   ├── runtime/bridge-client.js  # MAIN 世界与扩展后台的通信适配层
│   ├── ai/                       # OpenAI 兼容客户端、识图、解析、重试、缓存
│   ├── stores/                   # 轻量原生状态管理（配置/日志/题目）
│   ├── platforms/
│   │   ├── base-handler.js       # 通用题型推断与选项相似度匹配
│   │   ├── chaoxing/             # 自动刷课、视频加速、视频弹题、字体解密、作业/考试
│   │   └── zhihuishu/            # 智慧树自动答题与 Hook 适配
│   ├── utils/                    # DOM 文本提取、HTML 安全转义、iframe 调度
│   └── vendor/typr.js            # TTF/OTF 字形解析库
├── extension/                    # Chrome MV3 扩展源码（manifest / background / bridge / Popup）
├── assets/                       # Logo、扩展全套图标、离线字体映射表 table.json
├── scripts/build.mjs             # esbuild 打包脚本 → dist/
├── tests/ai.test.mjs             # 单元测试
└── dist/                         # 可直接加载进 Chrome 的扩展产物目录
```

## 安装与使用

### 方式一：下载 Release 压缩包（推荐）

1. 前往 [Releases](https://github.com/NowPion/chaoxing-helper/releases) 下载最新版 `chaoxing-helper-v*.zip`（压缩包根目录直接包含 `manifest.json`）。
2. 打开 Chrome / Edge，地址栏输入 `chrome://extensions/`（Edge 为 `edge://extensions/`）回车，打开右上角 **开发者模式**。
3. **直接将 `.zip` 压缩包拖入扩展管理页面** 即可完成安装（如浏览器提示无法直接拖入，解压后点击「加载已解压的扩展程序」选择解压目录即可）。

### 方式二：从源码加载

1. 克隆仓库并进入目录，点击扩展管理页左上角 **加载已解压的扩展程序**，选择本项目的 `dist` 文件夹。

### 配置与使用

- 打开超星学习通 / 知到智慧树课程页后，控制面板会自动固定在**浏览器右上角**（点击面板左上角图标可缩小为可自由拖动的悬浮图标；也可随时点击工具栏扩展图标展开/缩小）：
  - **模型配置**：点击上方免费平台预设（如智谱 GLM / 魔搭 / 硅基流动 / Gemini）或填写自定义 OpenAI 兼容地址与 API Key，点击 **测试连接** 验证通过。
  - **运行设置**：配置 **视频播放倍速**、自动提交、自动下一章节、视频弹题、自动切题与答题间隔等参数（修改即时生效）。
  - **答题状态**：随时查看当前课程页实时作答统计、每题答案与运行日志，失败题目可一键 **重试失败**。

## 本地开发、构建与测试

```bash
npm install
npm test
npm run build
```

## License

MIT
