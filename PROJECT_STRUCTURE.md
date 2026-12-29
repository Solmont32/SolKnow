# SolKnow（知岛）项目结构文档

> **项目定位**：基于 Docusaurus 3 构建的集成式零基础学习系统，覆盖计算机科学、系统数学及其交叉领域（算法竞赛、人工智能、信息安全、量化交易、金融）。
>
> **统计口径**：基于 2026-12-30 当前工作区内容统计（含尚未提交的新增/修改文档）。

---

## 1. 技术栈总览

| 类别 | 选型 |
|------|------|
| 站点框架 | Docusaurus 3.9.2（`@docusaurus/core`、`preset-classic`） |
| UI | React 19 + TypeScript 5.6 + Vanilla CSS |
| 动效与图标 | Framer Motion、Lucide React |
| 知识图谱 | `react-force-graph-2d`、`d3-force` |
| 数学公式 | `remark-math` + `rehype-katex`（KaTeX CDN 样式） |
| 本地搜索 | `@easyops-cn/docusaurus-search-local`（已安装依赖，当前 `docusaurus.config.ts` 尚未启用插件） |
| 代码高亮 | Prism（github / dracula 双主题，含 cpp、python、java、bash、sql、latex） |
| 代码规范 | ESLint 9 + Prettier 3 |
| 自动化部署 | GitHub Actions → GitHub Pages |
| 运行环境 | Node.js >= 20 |

---

## 2. 目录结构总览

```text
SolKnow/
├── docs/                       # 知识库核心（326 篇 .md/.mdx 文档）
│   ├── intro.md                # 知识库总入口
│   ├── academic-math/          # 系统数学（154 篇）
│   ├── cs/                     # 计算机科学（53 篇）
│   ├── quant/                  # 量化交易（27 篇）
│   ├── ds/                     # 数据结构（13 篇，含 stl/map-set.mdx）
│   ├── basic/                  # 基础算法（10 篇）
│   ├── finance/                # 金融（10 篇）
│   ├── graph/                  # 图论（10 篇）
│   ├── dp/                     # 动态规划（9 篇）
│   ├── cp/                     # 算法竞赛平台与模板（8 篇）
│   ├── ai/                     # 人工智能（7 篇）
│   ├── math/                   # 数学算法（6 篇）
│   ├── string/                 # 字符串算法（6 篇）
│   ├── geometry/               # 计算几何（5 篇）
│   ├── infosec/                # 信息安全（4 篇）
│   ├── search/                 # 搜索与启发式（2 篇）
│   └── resources/              # 资源导航（1 篇）
├── blog/                       # 博客文章与作者/标签配置
├── src/
│   ├── components/             # 自定义 React 组件
│   ├── data/                   # 知识图谱数据
│   ├── css/                    # 全局样式
│   └── pages/                  # 独立页面（首页、图谱、视频、Markdown 页）
├── static/                     # 静态资源（图片、favicon、.nojekyll）
├── textbook/                   # PDF 教材（数学分析上下册）
├── build/                      # 生产构建产物（git 忽略）
├── .docusaurus/                # Docusaurus 缓存与生成文件（git 忽略）
├── node_modules/               # 依赖目录（git 忽略）
├── .github/workflows/          # GitHub Actions 部署工作流
├── .claude/                    # Claude Code 本地设置
├── .gemini/                    # Gemini 工具设置
├── har_and_cookies/            # 自动化工具的会话与密钥数据
├── docusaurus.config.ts        # 站点主配置
├── sidebars.ts                 # 9 个文档侧边栏配置
├── package.json                # 依赖与脚本
├── tsconfig.json               # TypeScript 配置
├── eslint.config.js            # ESLint 配置
├── .prettierrc                 # Prettier 配置
├── infinite_runner.ps1         # 自动化任务循环脚本
├── runner_config.json          # 自动化运行参数
├── ADVICES.md / GEMINI.md      # 项目风格与规范指引
├── TASKS.md / AUTOMATION_LOG.md# 自动化任务清单与日志
└── PROJECT_ANALYSIS.md         # 早期项目分析报告
```

---

## 3. 核心配置文件

| 文件 | 作用 |
|------|------|
| `docusaurus.config.ts` | 站点标题、URL（`/SolKnow/`）、导航栏（知识库/资源导航/知识图谱/博客/视频）、页脚、KaTeX、搜索、代码高亮、文档编辑链接等配置 |
| `sidebars.ts` | 定义 8 个侧边栏：`algoSidebar`、`mathSidebar`、`csSidebar`、`aiSidebar`、`infosecSidebar`、`quantSidebar`、`financeSidebar`、`resourceSidebar`，控制各领域的层级与排序 |
| `package.json` | 依赖清单与 npm 脚本 |
| `tsconfig.json` | TypeScript 编译配置（继承 `@docusaurus/tsconfig`） |
| `eslint.config.js` / `.eslintrc.js` | 代码检查规则 |
| `.prettierrc` | 代码格式化规则（单引号、分号、2 空格） |
| `.gitignore` | 忽略 `node_modules`、`build`、`.docusaurus` 等产物 |
| `runner_config.json` | 自动化脚本参数：检查间隔、同步冷却、日志/任务文件、重试策略 |

---

## 4. `docs/` 知识库详解

### 4.1 计算机科学 `docs/cs/`

```text
docs/cs/
├── index.md                        # CS 总览
├── computer-system-essentials.md   # 计算机系统基础
├── c/                              # C 语言（语法、指针、内存、预处理、标准库、文件 I/O、结构体）
├── cpp/                            # C++（OOP、继承多态、模板、STL、现代 C++、异常、内存模型）
├── compilers/                      # 编译原理（词法、语法、语义、代码生成与优化）
├── database/                       # 数据库（SQL、关系理论、范式、事务、索引、存储引擎、NoSQL）
├── ds/                             # 数据结构概览
├── linux/                          # Linux（基础命令、文件系统、权限）
├── network/                        # 计算机网络（传输层）
├── organization/                   # 计算机组成
├── os/                             # 操作系统（文件系统）
├── python/                         # Python（基础、函数模块、进阶）
└── software-engineering/           # 软件工程（设计原则、创建型/结构型/行为型模式、Git）
```

### 4.2 系统数学 `docs/academic-math/`（154 篇）

按子领域划分的目录：

| 子领域 | 说明 |
|--------|------|
| `analysis/` | 数学分析（实数、极限、连续、导数、中值定理、Taylor、积分、级数等，按章节组织） |
| `algebra/` / `abstract-algebra/` | 高等代数 / 抽象代数 |
| `real-analysis/` / `complex-analysis/` / `functional-analysis/` | 实分析 / 复分析 / 泛函分析 |
| `probability/` / `statistics/` | 概率论 / 数理统计 |
| `discrete-math/` | 离散数学 |
| `topology/` | 拓扑学 |
| `numerical-analysis/` | 数值分析 |
| `elementary/` / `junior-high/` / `senior-high/` | 初等数学 / 初中 / 高中 |
| `competition/` | 数学竞赛（`elementary`、`junior`、`senior`） |
| `special/` | 专题内容 |
| `modern-synthesis.md` | 现代数学综合 |
| `index.md` | 学术数学总览 |

### 4.3 算法竞赛与基础算法

- `cp/`：竞赛训练指南、代码模板、竞赛策略，以及在线评测平台（Codeforces、AtCoder、洛谷、LeetCode）。
- `basic/`：复杂度、IO、二分、排序、前缀和、贪心、双指针。
- `search/`：搜索与启发式算法。
- `ds/`：数据结构（含 `stl/` 子目录）。
- `graph/`：图论算法。
- `dp/`：动态规划。
- `string/`：字符串算法。
- `geometry/`：计算几何。
- `math/`：数学算法。

### 4.4 交叉与专业领域

- `ai/`：AI 基础、机器学习、深度学习、NLP、LLM 架构、高数在 AI 中的应用。
- `infosec/`：信息安全。
- `quant/`：量化交易，含 `basics/`、`math/`、`strategy/`、`backtest/`、`risk/`、`programming/`、`ml/`、`tools/`、`blockchain/`、`practice/`。
- `finance/`：金融，含 `basics/`、`markets/`、`investment/`、`equity/`、`fixed-income/`、`derivatives/`、`corporate/`、`behavioral/`、`math/`。
- `resources/`：资源导航。

---

## 5. `src/` 源码结构

### 5.1 页面 `src/pages/`

| 文件 | 路由 | 说明 |
|------|------|------|
| `index.tsx` + `index.module.css` | `/` | 站点首页 |
| `graph.tsx` | `/graph` | 知识图谱页面 |
| `videos.tsx` | `/videos` | 视频专栏汇总页 |
| `markdown-page.md` | `/markdown-page` | Markdown 独立页面 |

### 5.2 组件 `src/components/`

| 组件 | 说明 |
|------|------|
| `KnowledgeGraph.tsx` | 知识图谱可视化（2D 力导向图） |
| `KnowledgeCard.tsx` | 知识卡片 |
| `BilibiliEmbed.tsx` | 嵌入 B 站视频 |
| `CodeCollapse.tsx` | 可折叠代码块 |
| `ComplexityAnalysis.tsx` | 复杂度分析展示 |
| `EpsilonDeltaVisualizer.tsx` | ε-δ 语言可视化 |

### 5.3 数据与样式

- `src/data/graphData.ts`：知识图谱的节点与连线数据，包含 68 个节点（`domain` 8 个、`category` 25 个、`doc` 35 个）与 90 条连线。
- `src/css/custom.css`：全局样式（玻璃拟态导航、卡片阴影、首页光晕等）。

---

## 6. 静态资源与内容

- `static/img/`：logo、favicon、社交卡片图、首页插画（SVG/PNG）。
- `static/.nojekyll`：GitHub Pages 部署所需。
- `blog/`：博客文章（`2026-02-08-hello.md`、`2026-03-07-major-upgrade.md`），配置 `authors.yml`、`tags.yml`。
- `textbook/`：两本 PDF 教材（数学分析第五版上/下册）。

---

## 7. 自动化与部署

### 7.1 GitHub Actions

`.github/workflows/deploy.yml`：推送到 `main` 分支或手动触发时，使用 Node 24 执行 `npm ci` → `npm run build`（`NODE_OPTIONS=--max-old-space-size=6144`、`DOCUSAURUS_SSR_CONCURRENCY=1`），再通过 `actions/deploy-pages@v4` 发布到 GitHub Pages。

### 7.2 本地自动化脚本

- `infinite_runner.ps1`：PowerShell 自动化循环脚本，读取 `runner_config.json`。
- `TASKS.md`：任务清单；`AUTOMATION_LOG.md`：运行日志；`ERROR_LOG.md`：错误记录。
- `har_and_cookies/`：自动化工具会话数据（含私钥文件，不应提交到公开仓库）。
- `.claude/`、`.gemini/`：各 AI 工具的项目级设置。

---

## 8. 常用命令

```bash
npm start            # 启动本地开发服务器
npm run build        # 生产构建（6GB 内存上限）
npm run serve        # 本地预览构建产物
npm run clear        # 清除 Docusaurus 缓存
npm run clean-build  # 清除缓存后重新构建
npm run typecheck    # TypeScript 全量类型检查
npm run lint         # ESLint 检查 src 下代码
npm run format       # Prettier 格式化
npm run deploy       # Docusaurus 部署命令
```

---

## 9. 内容规模速览

| 目录 | Markdown 篇数 |
|------|--------------:|
| `docs/academic-math/` | 154 |
| `docs/cs/` | 53 |
| `docs/quant/` | 27 |
| `docs/ds/` | 13 |
| `docs/basic/`、`docs/finance/`、`docs/graph/` | 各 10 |
| `docs/dp/` | 9 |
| `docs/cp/` | 8 |
| `docs/ai/` | 7 |
| `docs/math/`、`docs/string/` | 各 6 |
| `docs/geometry/` | 5 |
| `docs/infosec/` | 4 |
| `docs/search/` | 2 |
| `docs/resources/` | 1 |
| `docs/intro.md` | 1 |
| **合计** | **326** |
