# SolKnow（知岛）项目结构文档

> **项目定位**：基于 VitePress（Vite）构建的集成式零基础学习系统，覆盖计算机科学、系统数学及其交叉领域（算法竞赛、人工智能、信息安全、量化交易、金融）。
>
> **统计口径**：基于 2027-01-01 当前工作区内容统计。
>
> **技术说明**：本站点基于 VitePress 1.6（Vite 5）与 Vue 3 构建，内容为纯 Markdown 与 Vue 单文件组件。

---

## 1. 技术栈总览

| 类别 | 选型 |
|------|------|
| 站点框架 | VitePress 1.6.x（内置 Vite 5） |
| UI | Vue 3.5 单文件组件（SFC）+ TypeScript + Vanilla CSS |
| 动效与图标 | IntersectionObserver 滚动入场、CSS 过渡、`lucide-vue-next` |
| 数学公式 | `markdown-it-mathjax3`（VitePress `markdown.math`） |
| 本地搜索 | VitePress 内置 `local` provider（MiniSearch） |
| 代码高亮 | VitePress 内置 Shiki |
| 内容格式 | 纯 Markdown + Vue 单文件组件 |
| 脚本工具 | `cross-env`（跨平台设置 `NODE_OPTIONS`） |
| 自动化部署 | GitHub Actions → GitHub Pages |
| 运行环境 | Node.js >= 20 |

---

## 2. 目录结构总览

```text
SolKnow/
├── .vitepress/                 # VitePress 站点配置与主题
│   ├── config.ts               # 站点主配置（导航、页脚、搜索、Markdown 选项）
│   ├── sidebar.ts              # 全部侧边栏定义（TypeScript 模块）
│   └── theme/
│       ├── index.ts            # 主题入口：全局注册组件与图标
│       ├── style.css           # 全局样式（VitePress 设计令牌覆盖）
│       ├── components/         # Vue 单文件组件
│       │   ├── KnowledgeCard.vue
│       │   ├── CodeCollapse.vue
│       │   ├── ComplexityAnalysis.vue
│       │   ├── BilibiliEmbed.vue
│       │   ├── EpsilonDeltaVisualizer.vue
│       │   ├── HomePage.vue    # 首页
│       │   ├── VideosPage.vue  # 视频页
│       │   └── icons.ts        # 59 个 lucide 图标统一导出
│       └── composables/
│           └── useReveal.ts    # 滚动进入视口的淡入上移动画
├── docs/                       # 知识库核心（326 篇 .md）
│   ├── intro.md                # 知识库总入口
│   ├── academic-math/          # 系统数学（154 篇）
│   ├── cs/                     # 计算机科学（53 篇）
│   ├── quant/                  # 量化交易（27 篇）
│   ├── ds/                     # 数据结构（13 篇）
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
├── blog/                       # 博客文章（2 篇正文 + index.md 索引页）
├── index.md                    # 站点首页（挂载 HomePage 组件）
├── videos.md                   # 视频页（挂载 VideosPage 组件）
├── public/                     # 静态资源（构建时原样拷贝到站点根）
│   ├── .nojekyll               # GitHub Pages 所需
│   └── img/                    # favicon.ico、logo.svg
├── .vitepress/dist/            # 生产构建产物（git 忽略）
├── .vitepress/cache/           # 构建缓存（git 忽略）
├── node_modules/               # 依赖目录（git 忽略）
├── .github/workflows/          # GitHub Actions 部署工作流
├── .claude/                    # Claude Code 本地设置（git 忽略）
├── .gemini/                    # Gemini 工具设置
├── .workbuddy-ai/              # 协作工具本地记忆（未提交）
├── har_and_cookies/            # 自动化工具会话与密钥数据（git 忽略）
├── package.json                # 依赖与脚本
├── tsconfig.json               # TypeScript 配置（编辑器体验）
├── .prettierrc                 # Prettier 配置
├── build_output.log            # 构建输出日志（git 忽略）
├── infinite_runner.ps1         # 自动化任务循环脚本
├── runner_config.json          # 自动化运行参数
├── GEMINI.md / Model_Change.md # AI 工具规范与模型变更记录
├── Auto_Run.md                 # 自动化启动命令
├── TASKS.md                    # 自动化任务清单
├── AUTOMATION_LOG.md           # 自动化运行日志
└── ERROR_LOG.md                # 自动化错误日志
```

> VitePress 的站点根目录为仓库根目录，`docs/`、`blog/` 直接映射为 `/docs/xxx`、`/blog/xxx` 路由。

---

## 3. 核心配置文件

| 文件 | 作用 |
|------|------|
| `.vitepress/config.ts` | 站点标题、`base: '/SolKnow/'`、导航栏（知识库/资源导航/博客/视频）、页脚、本地搜索、`markdown.math` 与容器标签、`srcExclude` 排除仓库根目录的说明类 Markdown |
| `.vitepress/sidebar.ts` | 全部侧边栏分组与排序（TypeScript 模块，导出 `sidebar`） |
| `.vitepress/theme/index.ts` | 主题入口：继承默认主题，`enhanceApp` 中注册 7 个业务组件与 59 个图标组件 |
| `package.json` | 依赖清单与 npm 脚本（`dev`/`start`/`build`/`preview`） |
| `tsconfig.json` | TypeScript 编译配置（仅用于编辑器体验，`noEmit`） |
| `.prettierrc` | 代码格式化规则（单引号、分号、2 空格、printWidth 100） |
| `.gitignore` | 忽略 `node_modules`、`.vitepress/dist`、`.vitepress/cache`、`*.log`、`.claude/`、`har_and_cookies/` 等 |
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

---

## 5. `.vitepress/` 站点源码

### 5.1 页面

| 文件 | 路由 | 说明 |
|------|------|------|
| `index.md` | `/` | 站点首页，`layout: page`，挂载 `<HomePage />` |
| `videos.md` | `/videos` | 视频专栏汇总页，挂载 `<VideosPage />` |
| `blog/index.md` | `/blog/` | 博客索引页 |
| `docs/**/*.md` | `/docs/...` | 知识库文档（由 `sidebar.ts` 组织导航） |

### 5.2 组件 `.vitepress/theme/components/`

| 组件 | 说明 |
|------|------|
| `KnowledgeCard.vue` | 知识卡片（`type`/`title`/`collapsible`/`defaultOpen`），全站最高频组件 |
| `CodeCollapse.vue` | 可折叠代码块 |
| `ComplexityAnalysis.vue` | 复杂度分析展示 |
| `BilibiliEmbed.vue` | 嵌入 B 站视频（`bvid`） |
| `EpsilonDeltaVisualizer.vue` | ε-δ 语言交互可视化 |
| `HomePage.vue` | 首页（特性网格 + 学习路线，滚动入场动画） |
| `VideosPage.vue` | 视频页（复用 `BilibiliEmbed`） |
| `icons.ts` | 统一导出 59 个 `lucide-vue-next` 图标，供正文内联使用 |

> 组件在 `theme/index.ts` 的 `enhanceApp` 中全局注册，文档内直接书写 `<KnowledgeCard>…</KnowledgeCard>` 即可，无需逐文件 `import`。

### 5.3 组合式函数与样式

- `.vitepress/theme/composables/useReveal.ts`：基于 `IntersectionObserver` 的一次性淡入上移动画。
- `.vitepress/theme/style.css`：全局样式，使用 VitePress 设计令牌（`--vp-c-brand-1`、`--vp-c-bg-soft`、`--vp-c-text-1/2/3` 等）。

### 5.4 样式类命名空间（文档内 `class` 规范）

全站 Markdown 中的 `class` 只允许使用以下两类，**禁止**引入 Docusaurus / Infima 或 Tailwind 类名：

1. **项目原生工具类 `solknow-*`**（定义于 `.vitepress/theme/style.css`）：
   - 布局：`solknow-grid`、`solknow-col`、`solknow-flex`、`solknow-inline-flex`、`solknow-inline`、`solknow-wrap`、`solknow-items-center`、`solknow-justify-center`、`solknow-center`、`solknow-block`
   - 间距：`solknow-m-0`、`solknow-mb-0/1/4/6`、`solknow-mt`、`solknow-mt-6/8`、`solknow-my-4`、`solknow-mr-2/4`、`solknow-ml-1`、`solknow-p-4/6/8`、`solknow-px-4`、`solknow-py-2`、`solknow-gap-2/4`
   - 排版：`solknow-text-xs/sm/lg`、`solknow-text-white`、`solknow-strong`、`solknow-semibold`、`solknow-medium`、`solknow-italic`、`solknow-leading`、`solknow-muted`、`solknow-hover-underline`
   - 语义色：`solknow-blue`、`solknow-purple`、`solknow-amber`、`solknow-emerald`、`solknow-red`、`solknow-sky`
   - 边框与背景：`solknow-border`、`solknow-border-left`、`solknow-border-*`（blue/purple/amber/red/emerald/gray）、`solknow-bg-*-soft`、`solknow-bg-emerald-solid`、`solknow-dashed`、`solknow-round`、`solknow-shadow`、`solknow-shadow-hover`、`solknow-transition`
   - 语义组件类：`solknow-card`、`solknow-badge`、`solknow-icon`、`analysis-toc-grid`、`bilibili-embed-inner`
2. **VitePress 内建类**：按钮统一使用 `VPButton big brand`（变体 `alt` / `small`），其余沿用默认主题。

> ⚠️ 项目**未安装 Tailwind**，也不存在 `tailwind.config.*` / `postcss.config.*`，因此 `flex`、`grid-cols-2`、`mb-4`、`text-gray-600` 等类名不会生效；`row`、`col--6`、`button button--primary`、`badge--success` 等 Infima 类名在 VitePress 下同样无样式。

> 📌 `BilibiliEmbed` 组件外层需包裹 `bilibili-embed-inner` 类，以启用统一的悬停反馈（见 `GEMINI.md` 约定）。


---

## 6. 静态资源与内容

- `public/img/`：logo（`logo.svg`）、favicon（`favicon.ico`）。
- `public/.nojekyll`：GitHub Pages 部署所需。
- `blog/`：博客文章 2 篇（`2026-02-08-hello.md`、`2026-03-07-major-upgrade.md`）+ `index.md` 索引页。
- `textbook/`：原为 2 本 PDF 教材（《数学分析》第五版 上/下册，华东师范大学版，含书签），已从仓库移除以缩减体积。

---

## 7. 自动化与部署

### 7.1 GitHub Actions

`.github/workflows/deploy.yml`：推送到 `main` 分支或手动触发时，使用 Node 执行 `npm ci` → `npm run build`（`NODE_OPTIONS=--max-old-space-size=6144`），上传 `.vitepress/dist` 并通过 `actions/deploy-pages@v5` 发布到 GitHub Pages（并发组 `pages`，自动取消进行中的任务）。

### 7.2 本地自动化脚本

- `infinite_runner.ps1`：PowerShell 自动化循环脚本，读取 `runner_config.json`。
- `TASKS.md`：任务清单；`AUTOMATION_LOG.md`：运行日志；`ERROR_LOG.md`：错误记录；`Auto_Run.md`：启动命令。
- `har_and_cookies/`：自动化工具会话与密钥数据，已加入 `.gitignore` 并取消 git 跟踪（历史提交中仍含密钥，建议轮换作废）。
- `.claude/settings.local.json`、`.gemini/settings.json`：各 AI 工具的项目级设置（`.claude/`、`har_and_cookies/` 已被 `.gitignore` 忽略）。

---

## 8. 常用命令

```bash
npm run dev      # 启动本地开发服务器（vitepress dev）
npm start        # 同 dev
npm run build    # 生产构建（6GB 内存上限，输出到 .vitepress/dist）
npm run preview  # 本地预览构建产物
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
| **`docs/` 合计** | **326** |
| `blog/` | 3 |

---

## 10. 结构性治理记录

### 10.1 已解决

1. **侧边栏导航全覆盖**：`docs/` 下全部 **326 篇** Markdown 均可从侧边栏到达。脚本校验结果：去重挂载链接 **326** 条、未覆盖 **0**、失效链接 **0**。此前未挂载的 `academic-math/probability/`、`academic-math/statistics/`、`academic-math/numerical-analysis/` 及部分 `basic/`、`math/`、`ds/`、`string/` 文档已全部补齐条目。
2. **Docusaurus 残留清理**：全站 `docs/**/*.md` 的 `class` 属性已由 Infima（`row`、`col--6`、`button button--primary`、`badge--success`、`inline-icon` …）与无效 Tailwind（`flex`、`grid-cols-2`、`mb-4`、`text-gray-600` …）迁移至 `solknow-*` 命名空间，涉及 **78 个文件 / 340 处**；复核结果：非法 UTF-8 文件 **0**、外部类名残留 **0**。同步修复 `docs/academic-math/index.md` 中 `repeat(auto-fit;` 的无效 CSS。
3. **组件占位视频**：`VideosPage.vue` 原使用占位 `bvid`（`BV1xxxxxxxx`），已替换为仓库内 3 个真实 `bvid`（`BV1iRf2BMEV3`、`BV1pE41197be`、`BV1u34y1i7Zp`）并补充描述字段。
4. **博客技术栈口径**：`blog/2026-03-07-major-upgrade.md` 中原述的 `framer-motion`、`ESLint` 已按实际实现更正为 `IntersectionObserver` + CSS 过渡、`Prettier`。
5. **图片与图标**：站点 `logo`（`/img/logo.svg`）与 `favicon`（`/SolKnow/img/favicon.ico`）引用正确，`public/img/` 资源齐备；正文内联图标统一走 `lucide-vue-next`（经 `icons.ts` 全局注册），无 Docusaurus 图标体系残留。
6. **PDF 教材移除**：`textbook/` 下 2 本数学分析 PDF 已从仓库移除以缩减体积。

### 10.2 待办与注意事项

1. **`docs/ds/scanning-line.md` 与 `docs/geometry/scanning-line.md` 主题重复**：两篇均已挂载侧边栏，属独立但内容重叠的两篇，后续可考虑合并或明确分工。
2. **组件内 Markdown 的缩进陷阱**：VitePress 中，自定义组件的 Slot 内容若在空行后缩进 ≥ 4 个空格，会被 Markdown 解析为缩进代码块，导致组件闭合标签被吞入代码块。修改 `KnowledgeCard` 等组件的书写格式时需保持缩进 < 4 空格。
3. **`har_and_cookies/` 曾包含 `private_key.pem` / `public_key.pem` 且已进入 git 历史**：现已取消跟踪并加入 `.gitignore`，但历史提交中的密钥仍需轮换作废。
4. **构建告警（不影响成功）**：Shiki 未加载语言 `bison` / `flex` / `pseudo` 会回退为 `txt` 高亮；存在单个 chunk > 500 kB 的提示，可按需通过 `build.rollupOptions.output.manualChunks` 优化。
