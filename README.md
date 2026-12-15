# ML Code Visualizer

[![Frontend CI](https://github.com/hayes-hz/ml-code-visualizer/actions/workflows/ci.yml/badge.svg)](https://github.com/hayes-hz/ml-code-visualizer/actions/workflows/ci.yml)

离线优先的桌面端算法与代码执行实时可视化工具：支持 **Python (Pyodide + NumPy)**、**JavaScript / TypeScript (隔离 Worker)** 以及 **C / C++ / Rust / Go / Java / Ruby / PHP / Shell (Tauri 原生本地运行)** 全类型语言，右侧实时流式查看每一步运行状态、变量变化、数组/矩阵视图与指标曲线。

- **全类型语言通用**：
  - **Python / JavaScript / TypeScript**：内置隔离 Web Worker，自动循环插桩 + 实时流式帧推送 + 3 秒超时掐断
  - **C / C++ / Rust / Go / Java / Ruby / PHP / Shell**：Tauri 2 原生进程实时流式采集 stdout（自动解析 `__MLV_TRACE__:{json}`、JSON 行或通用 `key=value` / `key: value` 日志），无需修改业务代码即可实时可视化
- **通用可视化舞台 (`UniversalRenderer`)**：自动渲染一维数组柱状图、二维矩阵/散点图、多变量实时轨迹曲线与变量差值高亮（`+Δ` / `-Δ`）
- **零后端 / 零 Docker / 零账号体系**：首次运行 Python 需联网获取 Pyodide 与 NumPy，资源写入本地缓存后可离线复用
- **原生桌面质感**：Tauri 2 无边框标题栏、原生菜单、快捷键与系统下载目录导出

## 界面预览

| 视图 | 说明 |
| :--- | :--- |
| `docs/screenshots/editor.png` | 三栏布局：题库 / Monaco 编辑器 / 可视化舞台 |
| `docs/screenshots/timeline.png` | 底部时间轴、变量卡片与 Loss 曲线回放 |

截图文件待补充，当前仓库不含二进制截图。

---

## 1. 系统架构

```mermaid
flowchart TD
    subgraph Shell["Tauri 2 (Rust)"]
        Menu["原生菜单 (⌘K / ⌘E)"]
        Export["export_trace_to_downloads"]
        Store["tauri-plugin-store 持久化"]
    end

    subgraph UI["Frontend (React + Vite + Tailwind + Framer Motion)"]
        Editor["Monaco Editor (离线打包)"]
        Palette["⌘K 命令面板"]
        Stage["Renderer Registry (SVG / Canvas)"]
        Timeline["底部时间轴 (0.5x~3x / 任意帧跳转)"]
    end

    subgraph Worker["Web Worker (隔离线程)"]
        AST["Python AST emit 插桩器"]
        Pyodide["Pyodide + NumPy"]
        Watchdog["3.0s Worker.terminate() 看门狗"]
    end

    Editor -->|"提交源码"| Watchdog
    Watchdog --> AST --> Pyodide
    Pyodide -->|"TraceFrame[] (≤1000 帧)"| Timeline
    Timeline -->|"关键帧 + Diff 还原 (零重跑)"| Stage
    Timeline -->|"当前行高亮"| Editor
    Menu --> Palette
    Timeline -->|"⌘E"| Export
```

---

## 2. 目录结构

```text
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── App.tsx                                # 三栏自适应布局、回放状态机、快捷键、Toast
│   ├── main.tsx                               # 离线 Inter / JetBrains Mono 字体引入
│   ├── index.css                              # Obsidian/Slate 主题变量、120ms 过渡、滑块样式
│   ├── types/trace.ts                         # Trace 协议与题库/进度类型定义
│   ├── data/problems.ts                       # 内置 3 题：梯度下降 / 线性回归 / K-Means
│   ├── lib/
│   │   ├── pyodideClient.ts                   # Worker 生命周期与 3.0s 硬超时 terminate
│   │   ├── traceCompression.ts                # 1000 帧降采样 + 每 50 帧关键帧 Diff 压缩
│   │   ├── tauriBridge.ts                     # Tauri 2 API 桥接（含纯浏览器开发降级）
│   │   └── __tests__/traceCompression.test.ts # 压缩/还原/降采样单元测试
│   ├── workers/
│   │   └── pyodide.worker.ts                  # Pyodide + NumPy 加载缓存与 AST 插桩执行
│   ├── renderers/
│   │   ├── index.ts                           # 内置渲染器注册入口
│   │   ├── registry.ts                        # 题型 -> 渲染器注册表
│   │   ├── LossCurve.tsx                      # 逐帧生长的 Loss / Inertia 曲线
│   │   ├── GradientDescentRenderer.tsx        # y=(w-2)² 抛物线 + 小球 + 反向梯度箭头
│   │   ├── LinearRegressionRenderer.tsx       # 散点 + 拟合直线 + 残差线
│   │   └── KMeansRenderer.tsx                 # 聚类散点 + 质心移动 + 归属连线
│   └── components/
│       ├── TitleBar.tsx                       # 无边框标题栏、运行状态灯、窗口控制
│       ├── ProblemSidebar.tsx                 # 题库侧栏、通过状态与目标指标
│       ├── CodeEditorPane.tsx                 # 离线 Monaco Editor + 当前行淡入高亮
│       ├── VisualizerPane.tsx                 # 渲染舞台、变量卡片、指标曲线、stdout
│       ├── TimelineBar.tsx                    # 播放/单步/倒退/调速/拖动/导出
│       └── CommandPalette.tsx                 # ⌘K / Ctrl+K 命令面板
└── src-tauri/
    ├── Cargo.toml
    ├── tauri.conf.json                        # 无边框窗口、CSP 与三端 Bundle 配置
    ├── capabilities/default.json              # Tauri 2 权限声明
    └── src/
        ├── main.rs
        └── lib.rs                             # 原生菜单、下载目录导出、Store 初始化
```

---

## 3. 核心技术设计

### 3.1 Trace 协议与 AST `emit` 插桩

每步采集一帧结构化数据：

```json
{
  "line": 5,
  "step": 7,
  "vars": { "w": 1.57, "grad": -0.86, "loss": 0.18 },
  "metrics": { "loss": 0.18 },
  "shapes": { "X": [60, 2] }
}
```

- **为何不用 `sys.settrace`**：`sys.settrace` 的 `line` 事件在该行代码**执行前**触发，导致变量状态与当前高亮行错位，且嵌套调用会让帧数爆炸。
- **AST 自动插桩**：[pyodide.worker.ts](src/workers/pyodide.worker.ts) 在执行前使用 Python 内置 `ast.NodeTransformer` 解析代码，自动在顶层 `for`/`while` 循环体末尾注入 `__capture_frame__`（如果用户代码显式调用了 `emit(...)`，则跳过自动插桩，完全尊重显式埋点）。
- **大数组防护**：`np.ndarray` 超过 300 个元素时，自动记录 `shapes` 并均匀抽样为 `{ "__sampled__": true, "shape": [...], "sample": [...], "min": ..., "max": ... }`，避免序列化阻塞。

### 3.2 1000 帧上限与帧间 Diff 压缩

- **降采样**：单次运行原始帧上限为 2500，超过 1000 帧时通过 `downsampleFrames` 均匀采样至 1000 帧，并始终保留首帧与末帧。
- **关键帧 + Diff 还原**：`compressTrace` 每 `50` 帧保存一个完整关键帧，其余帧仅存储 `varsChanged`、`varsRemoved`、`metricsChanged`；拖动时间轴时通过 `getFrameAt(compressed, index)` 直接在前端还原目标帧，**零重跑代码**。

### 3.3 Worker 隔离与 3 秒超时掐断

- [pyodideClient.ts](src/lib/pyodideClient.ts) 在点击「运行」时启动 `3000ms` 看门狗定时器。
- 遇到死循环（如 `while True: pass`）时，主线程直接调用 `worker.terminate()` 释放线程，并在后台自动重建新 Worker，同时弹出轻量错误 Toast，主界面保持响应。

### 3.4 离线资源与本地持久化

- **字体与编辑器**：`Inter`、`JetBrains Mono`（`@fontsource`）与 `monaco-editor` 全部随 Vite 本地打包，不依赖外网 CDN。
- **Pyodide + NumPy**：运行时从 jsDelivr 加载。Worker 内对 `pyodide.mjs`、wasm、标准库与 NumPy wheel 的请求统一做 Cache API 缓存优先处理；首次运行必须联网，缓存命中后可在断网环境继续执行。缓存按 Pyodide 版本号分命名空间（`pyodide-cdn-0.27.3`），升级版本需重新联网一次。
- **进度持久化**：桌面端通过 `tauri-plugin-store` 写入应用数据目录的 `progress.json`（浏览器开发模式下自动降级到 `localStorage`），重启后保留当前题目、代码与通关状态。

---

## 4. 快捷键清单

| 快捷键 | 功能 |
| :--- | :--- |
| `⌘Enter` / `Ctrl+Enter` | 运行当前 Python 代码并采集 Trace |
| `⌘K` / `Ctrl+K` | 打开命令面板（切题、切换主题、导出、清空进度） |
| `⌘E` / `Ctrl+E` | 导出 `trace.json` 到系统「下载」目录 |
| `Space` | 播放 / 暂停回放 |
| `←` / `→` | 上一帧 / 下一帧单步调试 |

---

## 5. 扩展开发指南

### 5.1 新增一道机器学习题目

编辑 [src/data/problems.ts](src/data/problems.ts)，向 `PROBLEMS` 数组追加配置：

```ts
{
  id: 'logistic-regression',
  title: 'Logistic Regression',
  subtitle: 'Binary classification with sigmoid & BCE loss',
  difficulty: 'Medium',
  type: 'logistic-regression', // 对应注册的渲染器名称
  description: 'Fit a 2D decision boundary using binary cross-entropy.',
  starterCode: `...`,
  passCondition: {
    metric: 'loss',
    op: '<',
    target: 0.25,
    description: 'Final BCE loss < 0.25',
  },
  tags: ['Classification', 'NumPy'],
}
```

### 5.2 注册一种新的可视化渲染器

1. 在 `src/renderers/` 下新建组件（如 `LogisticRenderer.tsx`），接收 `VisualizerRendererProps`（`{ frame, allFrames, currentIndex }`）。
2. 在 [src/renderers/index.ts](src/renderers/index.ts) 中注册：

```ts
import { LogisticRenderer } from './LogisticRenderer';
registerRenderer('logistic-regression', LogisticRenderer);
```

渲染器按题型解耦注册，Pyodide 采集层与时间轴协议无需任何改动。

---

## 6. 本地开发、测试与三端打包

### 本地开发与测试

```bash
npm install
npm test             # 运行 Vitest 单元测试
npm run build        # TypeScript 类型检查 + Vite 生产构建
npm run dev          # 仅启动前端（浏览器开发预览）
npm run tauri dev    # 启动完整 Tauri 2 桌面应用（需已安装 Rust）
```

### 三端打包

生成当前平台安装包（`.dmg` / `.msi` / `.AppImage`）：

```bash
npm run tauri build
```

| 平台 | 命令 |
| :--- | :--- |
| macOS universal | `npm run tauri build -- --target universal-apple-darwin` |
| Windows msi | `npm run tauri build -- --bundles msi` |
| Linux AppImage | `npm run tauri build -- --bundles appimage` |

发布阶段的代码签名按各平台要求单独配置。

自动更新当前**未启用**：仓库曾残留一组占位公钥与不存在的更新端点，已从 `tauri.conf.json`、Rust 插件注册、权限声明和依赖清单中一并移除。需要启用时，先生成真实签名密钥对，再重新接入 `tauri-plugin-updater` 并配置可访问的发布端点。
