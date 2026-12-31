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
├── sidebars.ts                 # 文档侧边栏配置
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
| `docusaurus.config.ts` | 站点标题、URL（`/SolKnow/`）、导航栏（知识库/资源导航/知识图谱/博客/视频）、页脚、KaTeX、代码高亮、文档编辑链接等配置 |
| `sidebars.ts` | 定义 8 个侧边栏：`algoSidebar`、`mathSidebar`、`csSidebar`、`aiSidebar`、`infosecSidebar`、`quantSidebar`、`financeSidebar`、`resourceSidebar`，控制各领域的层级与排序 |
| `package.json` | 依赖清单与 npm 脚本 |
| `tsconfig.json` | TypeScript 编译配置（继承 `@docusaurus/tsconfig`） |
| `eslint.config.js` / `.eslintrc.js` | 代码检查规则（两份配置并存，`npm run lint` 走 ESLint 9 flat config） |
| `.prettierrc` | 代码格式化规则（单引号、分号、2 空格、printWidth 100） |
| `.gitignore` | 忽略 `node_modules`、`build`、`.docusaurus`、`*.log`、`.claude/` 等 |
| `runner_config.json` | 自动化脚本参数：检查间隔 60s、同步冷却 10s、日志/任务文件、重试策略（3 次 / 5s） |

---

## 4. `docs/` 知识库详解

### 4.1 计算机科学 `docs/cs/`（53 篇）

```text
docs/cs/
├── index.md                        # CS 总览
├── computer-system-essentials.md   # 计算机系统与 C++ 深度精要
├── c/                              # C 语言（8 篇：语法、指针、内存、预处理、标准库、文件 I/O、结构体）
├── cpp/                            # C++（8 篇：OOP、继承多态、模板、STL、现代 C++、异常、内存模型）
├── compilers/                      # 编译原理（6 篇：词法、语法、语义、优化、代码生成）
├── database/                       # 数据库（8 篇：SQL、关系理论、范式、事务、索引、存储引擎、NoSQL）
├── ds/                             # 数据结构概览（1 篇）
├── linux/                          # Linux（4 篇：基础命令、文件系统、权限）
├── network/                        # 计算机网络（2 篇：总览、传输层）
├── organization/                   # 计算机组成（1 篇）
├── os/                             # 操作系统（2 篇：总览、文件系统）
├── python/                         # Python（4 篇：基础、函数模块、进阶）
└── software-engineering/           # 软件工程（7 篇：设计原则、创建型/结构型/行为型模式、Git）
```

### 4.2 系统数学 `docs/academic-math/`（154 篇）

| 子领域 | 篇数 | 说明 |
|--------|-----:|------|
| `analysis/` | 31 | 数学分析（实数、极限、连续、导数、中值定理、Taylor、积分、级数等，按章节组织） |
| `competition/` | 25 | 数学竞赛（`elementary` 7 / `junior` 8 / `senior` 8） |
| `algebra/` | 13 | 高等代数（多项式、行列式、线性空间、特征值、SVD、二次型、张量积等） |
| `discrete-math/` | 11 | 离散数学（逻辑、集合、关系闭包、布尔代数、图论、组合、生成函数） |
| `probability/` | 9 | 概率论（事件公理化、连续/离散随机变量、极限定理、特征函数） |
| `topology/` | 9 | 点集拓扑（度量空间、拓扑空间、分离公理、紧致性、同伦与同调） |
| `senior-high/` | 8 | 高中数学（集合、函数、三角、向量、圆锥曲线、统计、微积分初步） |
| `numerical-analysis/` | 7 | 数值分析（插值、拟合、数值积分、线性方程组、非线性方程、常微分方程） |
| `abstract-algebra/` | 6 | 抽象代数（群、群作用与 Sylow、环、模与域扩张、格） |
| `elementary/` | 6 | 小学数学（算术、几何基础、分数、组合、应用题） |
| `junior-high/` | 6 | 初中数学（实数、线性方程、代数式、平面几何、函数初步） |
| `complex-analysis/` | 5 | 复变函数（解析性、全纯性质、级数展开、留数、共形映射） |
| `statistics/` | 5 | 数理统计（估计、假设检验、回归、抽样） |
| `real-analysis/` | 4 | 实变函数学习路径（Lebesgue 测度、积分、L^p 空间） |
| `functional-analysis/` | 4 | 泛函分析（Banach 空间、Hilbert 空间、谱理论） |
| `special/` | 3 | 数学专题（Eisenstein 判别法、Vieta–Newton、Burnside 引理） |
| 根级文件 | 2 | `index.md`（学术数学总览）、`modern-synthesis.md`（现代数学综合） |

> 注：`academic-math/index.md` 与 `modern-synthesis.md` 计入 154 篇总数。

### 4.3 算法竞赛与基础算法

- `cp/`：竞赛训练指南、代码模板、竞赛策略，以及在线评测平台（Codeforces、AtCoder、洛谷、LeetCode）。
- `basic/`：复杂度、IO、二分、排序、前缀和、贪心、双指针、离散化、分治。
- `search/`：搜索与启发式算法。
- `ds/`：数据结构（含 `stl/` 子目录）。
- `graph/`：图论算法（最短路、最小生成树、拓扑排序、Tarjan、2-SAT、网络流、二分图匹配等）。
- `dp/`：动态规划（线性、背包、区间、树形、数位、插头、状压、优化）。
- `string/`：字符串算法（KMP、哈希、Manacher、AC 自动机、后缀结构）。
- `geometry/`：计算几何（凸包、旋转卡壳、半平面交、扫描线）。
- `math/`：数学算法（数论、组合与博弈、概率与随机化、矩阵快速幂、取模整数、总览）。

### 4.4 交叉与专业领域

- `ai/`（7 篇）：AI 基础、机器学习、深度学习、NLP、LLM 架构、高数在 AI 中的应用。
- `infosec/`（4 篇）：总览、Web 安全、密码学、二进制安全（PWN）。
- `quant/`（27 篇）：量化交易，含 `basics/`、`math/`、`strategy/`、`backtest/`、`risk/`、`programming/`、`ml/`、`tools/`、`blockchain/`、`practice/`。
- `finance/`（10 篇）：金融，含 `basics/`、`markets/`、`investment/`、`equity/`、`fixed-income/`、`derivatives/`、`corporate/`、`behavioral/`、`math/`。
- `resources/`（1 篇）：资源导航。

### 4.5 侧边栏与文档一致性

- `sidebars.ts` 共引用 **303** 个文档 ID，全部能在 `docs/` 下找到对应文件（无失效引用）。
- **23 篇文档未出现在任何侧边栏**中（不配置 `sidebarPath` 时会生成 `/docs/<path>` 路由但无法从导航进入）：
  - `academic-math/probability/` 下 9 篇：`index`、`events`、`discrete-rv`、`continuous-rv`、`characteristic-functions`、`limit-theorems`、`parameter-estimation`、`hypothesis-testing`、`sampling-distributions`
  - `academic-math/statistics/` 下 5 篇：`index`、`estimation`、`hypothesis-testing`、`regression`、`sampling`
  - `academic-math/numerical-analysis/` 下 2 篇：`linear-systems`、`ode`
  - `basic/` 下 2 篇：`discretization`、`divide-and-conquer`
  - 其余 5 篇：`ds/scanning-line`、`math/index`、`math/matrix-fast-pow`、`math/modint`、`string/suffix-structure`
- 侧边栏中仅 **20 篇**文档带 `sidebar_position` front matter，其余依赖 `sidebars.ts` 中的显式顺序。
- `docs/` 中 `mdx` 文件仅 1 篇：`ds/stl/map-set.mdx`。

---

## 5. `src/` 源码结构

### 5.1 页面 `src/pages/`

| 文件 | 路由 | 说明 |
|------|------|------|
| `index.tsx` + `index.module.css` | `/` | 站点首页（Framer Motion 动效 + Lucide 图标） |
| `graph.tsx` | `/graph` | 知识图谱页面，挂载 `KnowledgeGraph` 组件 |
| `videos.tsx` | `/videos` | 视频专栏汇总页，内置 2 条视频数据（`docPath` + `bvid`） |
| `markdown-page.md` | `/markdown-page` | Markdown 独立页面 |

### 5.2 组件 `src/components/`

| 组件 | 行数 | 文档中调用次数 | 说明 |
|------|-----:|---------------:|------|
| `KnowledgeCard.tsx` | 241 | 247 | 知识卡片（`type`/`title` 属性），全站最高频组件 |
| `KnowledgeGraph.tsx` | 434 | — | 知识图谱可视化（2D 力导向图） |
| `CodeCollapse.tsx` | 103 | 32 | 可折叠代码块 |
| `ComplexityAnalysis.tsx` | 177 | 3 | 复杂度分析展示 |
| `BilibiliEmbed.tsx` | 99 | 3 | 嵌入 B 站视频（`bvid`），用于 `docs/intro.md`、`docs/ds/index.md`、`docs/ds/stl/map-set.mdx` |
| `EpsilonDeltaVisualizer.tsx` | 285 | 1 | ε-δ 语言交互可视化（用于 `academic-math/analysis/function-limits.md`） |

> 文档通过 `import X from '@site/src/components/X'` 引入组件，共 208 篇文档引用了自定义组件。

### 5.3 数据与样式

- `src/data/graphData.ts`（331 行）：知识图谱的节点与连线数据，包含 **68 个节点**（`domain` 8、`category` 25、`doc` 35）与 **90 条连线**。
- `src/css/custom.css`（199 行）：全局样式（玻璃拟态导航、卡片阴影、首页光晕等）。

---

## 6. 静态资源与内容

- `static/img/`：logo（`logo.svg`）、favicon（`favicon.ico`）、社交卡片图（`docusaurus-social-card.jpg`）、占位插画（`docusaurus.png`、`undraw_docusaurus_*.svg`）。
- `static/.nojekyll`：GitHub Pages 部署所需。
- `blog/`：博客文章 2 篇（`2026-02-08-hello.md`、`2026-03-07-major-upgrade.md`），配置 `authors.yml`、`tags.yml`。
- `textbook/`：2 本 PDF 教材（《数学分析》第五版 上/下册，华东师范大学版，含书签）。

---

## 7. 自动化与部署

### 7.1 GitHub Actions

`.github/workflows/deploy.yml`：推送到 `main` 分支或手动触发时，使用 Node 24 执行 `npm ci` → `npm run build`（`NODE_OPTIONS=--max-old-space-size=6144`、`DOCUSAURUS_SSR_CONCURRENCY=1`），再通过 `actions/deploy-pages@v4` 发布到 GitHub Pages（并发组 `pages`，自动取消进行中的任务）。

### 7.2 本地自动化脚本

- `infinite_runner.ps1`：PowerShell 自动化循环脚本，读取 `runner_config.json`。
- `TASKS.md`：任务清单；`AUTOMATION_LOG.md`：运行日志；`ERROR_LOG.md`：错误记录；`Auto_Run.md`：启动命令。
- `har_and_cookies/`：自动化工具会话数据（含 `private_key.pem` / `public_key.pem`，不应提交到公开仓库）。
- `.claude/settings.local.json`、`.gemini/settings.json`：各 AI 工具的项目级设置（`.claude/` 已被 `.gitignore` 忽略）。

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

---

## 10. 已知结构性问题（供后续治理参考）

1. **23 篇文档未挂载到侧边栏**：`academic-math/probability/`、`academic-math/statistics/`、`academic-math/numerical-analysis/` 及部分 `basic/`、`math/`、`ds/`、`string/` 文档，用户无法从导航到达。
2. **`ds/scanning-line.md` 与 `geometry/scanning-line.md` 主题重复**，且前者未在侧边栏出现。
3. **搜索插件未启用**：`@easyops-cn/docusaurus-search-local` 已安装但 `docusaurus.config.ts` 未配置 `themes`，站点当前无本地搜索。
4. **两份 ESLint 配置并存**：`.eslintrc.js`（旧版）与 `eslint.config.js`（flat config）规则重复，建议保留其一。
5. **敏感文件目录 `har_and_cookies/` 未在 `.gitignore` 中**，包含密钥文件，存在误提交风险。
6. **`videos.tsx` 中 `bvid` 为占位值**（`BV1xxxxxxxx`），视频页尚无真实视频。
7. **`PROJECT_ANALYSIS.md` 已过时**（仍描述 React 18、`HomepageFeatures/` 等早期结构）。
