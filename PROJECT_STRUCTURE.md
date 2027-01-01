# SolKnow 项目结构文档

> 本文档描述 SolKnow（知岛）站点的目录组织、模块职责、样式与写作规范、构建部署流程及维护指引，内容与当前仓库状态保持同步。

- 站点名称：SolKnow（知岛）
- 站点地址：<https://solmont32.github.io/SolKnow/>
- 仓库地址：<https://github.com/Solmont32/SolKnow>
- 技术栈：VitePress 1.6（Vite 5）+ Vue 3 SFC + TypeScript + 原生 CSS
- 文档规模：363 篇（约 82,000 行 Markdown）

---

## 1. 目录总览

```text
SolKnow/
├── .github/
│   └── workflows/deploy.yml        # GitHub Actions：构建并发布到 GitHub Pages
├── .vitepress/
│   ├── config.ts                   # 站点配置（导航、搜索、数学、死链检查、页脚）
│   ├── sidebar.ts                  # 侧边栏定义，覆盖全部 363 篇文档
│   └── theme/
│       ├── index.ts                # 主题入口：继承默认主题 + 全局注册组件与图标
│       ├── style.css               # 全局样式与 solknow-* 工具类（423 行）
│       ├── composables/
│       │   └── useReveal.ts        # IntersectionObserver 滚动入场动画
│       └── components/
│           ├── HomePage.vue            # 首页主体
│           ├── VideosPage.vue          # 视频讲解中心
│           ├── KnowledgeCard.vue       # 知识卡片（12 种语义类型）
│           ├── CodeCollapse.vue        # 可折叠代码块
│           ├── ComplexityAnalysis.vue  # 复杂度分析卡片
│           ├── EpsilonDeltaVisualizer.vue # ε-δ 极限可视化
│           ├── BilibiliEmbed.vue       # B 站视频嵌入
│           └── icons.ts                # lucide 图标注册表（59 个）
├── docs/                           # 知识库正文（363 篇）
├── blog/                           # 博客（2 篇正文 + index.md 索引页）
├── public/                         # 静态资源，构建时原样拷贝至站点根
│   ├── .nojekyll                   # 关闭 GitHub Pages 的 Jekyll 处理
│   └── img/                        # logo.svg（品牌图标）、favicon.ico（64×64）
├── index.md                        # 首页（layout: page + <HomePage />）
├── videos.md                       # 视频页（layout: page + <VideosPage />）
├── package.json / package-lock.json# 依赖与脚本
├── tsconfig.json                   # TypeScript 编辑器支持（noEmit）
├── .prettierrc                     # 格式化规则（单引号、分号、2 空格、行宽 100）
├── .gitignore                      # 忽略依赖、构建产物、缓存与本地工具数据
├── README.md                       # 项目说明（不参与站点渲染）
└── PROJECT_STRUCTURE.md            # 本文档（不参与站点渲染）
```

> VitePress 以仓库根目录为站点根：`docs/`、`blog/` 直接映射为 `/docs/xxx`、`/blog/xxx` 路由；`index.md`、`videos.md` 渲染为 `/` 与 `/videos`。`config.ts` 的 `srcExclude` 排除了 `README.md` 与 `PROJECT_STRUCTURE.md`。

---

## 2. 核心配置文件

| 文件 | 职责 |
|------|------|
| `.vitepress/config.ts` | `lang`/`title`/`description`、`base: '/SolKnow/'`、`srcExclude`、`ignoreDeadLinks: false`（构建期死链即报错）、`lastUpdated`、`head`（favicon 与主题色 meta）、`markdown.math` 与容器中文标签、`themeConfig`（导航、侧边栏、本页目录、本地搜索、编辑链接、页脚、社交链接） |
| `.vitepress/sidebar.ts` | 导出 `DefaultTheme.Sidebar`，按路径前缀分派 8 组侧边栏（`algo`、`math`、`ai`、`infosec`、`cs`、`resources`、`quant`、`finance`），共 364 个链接，覆盖全部文档 |
| `.vitepress/theme/index.ts` | `extends: DefaultTheme`；`enhanceApp` 注册 7 个业务组件 + 59 个图标组件，并引入 `style.css` |
| `package.json` | 脚本：`dev` / `build`（`NODE_OPTIONS=--max-old-space-size=6144`）/ `preview`；依赖：`vitepress`、`vue`、`lucide-vue-next`、`markdown-it-mathjax3`、`cross-env` |
| `tsconfig.json` | 仅用于编辑器类型提示（`noEmit: true`、`strict: true`） |
| `.prettierrc` | `semi`、`singleQuote`、`trailingComma: all`、`printWidth: 100`、`tabWidth: 2` |
| `.gitignore` | 忽略 `node_modules`、`.vitepress/dist`、`.vitepress/cache`、`*.log`、`.screenshots/`、本地环境文件与工具数据目录 |
| `.github/workflows/deploy.yml` | 推送 `main` 或手动触发：checkout → setup-node 24（npm 缓存）→ `npm ci` → `npm run build` → `upload-pages-artifact` → `deploy-pages`，并发组 `pages` 且 `cancel-in-progress` |

---

## 3. 文档内容体系（`docs/`）

### 3.1 规模统计

| 目录 | 篇数 | 说明 |
|------|-----:|------|
| `docs/academic-math/` | 154 | 系统数学（数学分析、代数、拓扑、概率统计、数值分析、K-12 与竞赛数学） |
| `docs/cs/` | 90 | 计算机科学（16 个子领域，见 3.2） |
| `docs/quant/` | 27 | 量化交易（基础、数学、策略、机器学习、回测、风险、区块链、实战） |
| `docs/ds/` | 13 | 数据结构（11 篇 + `stl/` 2 篇） |
| `docs/basic/` | 10 | 基础算法 |
| `docs/finance/` | 10 | 金融（9 个子领域 + 总览） |
| `docs/graph/` | 10 | 图论 |
| `docs/dp/` | 9 | 动态规划 |
| `docs/cp/` | 8 | 算法竞赛（训练指南、模板、策略、OJ 平台） |
| `docs/ai/` | 7 | 人工智能 |
| `docs/math/` | 6 | 数学与算法竞赛交叉专题 |
| `docs/string/` | 6 | 字符串算法 |
| `docs/geometry/` | 5 | 计算几何 |
| `docs/infosec/` | 4 | 信息安全 |
| `docs/search/` | 2 | 搜索与启发式算法 |
| `docs/resources/` | 1 | 资源导航 |
| `docs/intro.md` | 1 | 知识库导览（`/docs/intro`） |
| **合计** | **363** | 另有 `index.md`（首页）、`videos.md`（视频页）、`blog/` 3 篇参与渲染 |

### 3.2 计算机科学板块 `docs/cs/`（90 篇）

```text
docs/cs/
├── index.md                        # 板块总览（八个维度导航）
├── computer-system-essentials.md   # 计算机系统与 C++ 深度精要
├── linux/          (7)             # 总览、基础命令、权限管理、文件系统 FHS、进程与作业控制、网络工具与远程登录、Shell 脚本编程
├── c/              (8)             # 总览、基础语法、指针与内存模型、内存管理、结构体与联合体、预处理器、文件 I/O、标准库
├── cpp/            (9)             # 总览、OOP 基础、继承与多态、模板、STL、现代 C++、异常、内存模型与并发、编译链接与工具链
├── python/         (5)             # 总览、基础与容器、函数与模块化、进阶特性、标准库与工程化
├── ds/             (4)             # 总览、线性结构、树与平衡树、哈希表
├── organization/   (4)             # 总览、数据表示与运算、指令集与流水线、存储层次与 Cache
├── os/             (7)             # 总览、进程与线程、处理器调度、同步与死锁、内存管理、文件系统原理、I/O 管理与设备驱动
├── network/        (5)             # 总览、数据链路层、网络层、传输层、应用层与 Socket 编程
├── database/       (9)             # 总览、关系理论、SQL、设计与范式、事务与并发、索引与优化、存储引擎、NoSQL、数据仓库与大数据
├── compilers/      (6)             # 总览、词法、语法、语义与 IR、代码优化、代码生成
├── software-engineering/ (10)      # 总览、Git 基础、Git 协作流、设计原则与 SOLID、创建型/结构型/行为型模式、测试与质量保证、软件架构模式、DevOps 与持续交付
├── theory/         (4)             # 总览、自动机与形式语言、图灵机与可计算性、计算复杂度理论
├── pl/             (3)             # 总览、类型系统、解释器与虚拟机
├── distributed/    (4)             # 总览、一致性与共识、分布式通信与 RPC、分布式存储与扩展
└── cloud/          (3)             # 总览、虚拟化原理、容器与编排
```

### 3.3 其他板块明细

| 板块 | 子目录（篇数） |
|------|----------------|
| `docs/academic-math/` | `analysis` 31、`competition` 25、`algebra` 13、`discrete-math` 11、`probability` 9、`topology` 9、`senior-high` 8、`numerical-analysis` 7、`abstract-algebra` 6、`elementary` 6、`junior-high` 6、`complex-analysis` 5、`statistics` 5、`real-analysis` 4、`functional-analysis` 4、`special` 3，另 `index.md`、`modern-synthesis.md` |
| `docs/quant/` | `blockchain` 8、`strategy` 4、`backtest` 3、`basics` 3、`math` 2、`risk` 2、`ml` 1、`programming` 1、`tools` 1、`practice` 1，另 `index.md` |
| `docs/finance/` | `basics`、`investment`、`corporate`、`markets`、`math`、`behavioral`、`fixed-income`、`equity`、`derivatives` 各 1，另 `index.md` |
| `docs/ds/` | 根级 11 篇（含 `index.md`）+ `stl/`（`index.md`、`map-set.md`） |

---

## 4. 侧边栏组织（`.vitepress/sidebar.ts`）

按路径前缀分派，同一数组可复用于多个前缀：

| 前缀 | 使用数组 | 覆盖内容 |
|------|----------|----------|
| `/docs/cs/` | `cs` | 计算机科学 16 个分组（含计算理论、编程语言理论、分布式系统、云计算与虚拟化） |
| `/docs/academic-math/`、`/docs/math/` | `math` | 学术数学总览、数学专题、数学竞赛、K-12、大学数学（分析/代数/拓扑/概率统计/数值分析等） |
| `/docs/ai/` | `ai` | 人工智能 6 篇 |
| `/docs/infosec/` | `infosec` | 信息安全 4 篇 |
| `/docs/quant/` | `quant` | 量化交易 10 个分组 |
| `/docs/finance/` | `finance` | 金融 9 个分组 |
| `/docs/resources/` | `resources` | 资源导航 |
| `/docs/cp/`、`/docs/basic/`、`/docs/search/`、`/docs/ds/`、`/docs/graph/`、`/docs/dp/`、`/docs/string/`、`/docs/geometry/`、`/docs/` | `algo` | 算法竞赛全链路（导览、竞赛、基础算法、搜索、数据结构、图论、DP、字符串、几何） |

> 当前 sidebar 共 364 条 `link`，经脚本校验与 `docs/` 下实际文件 100% 对应（无死链）。

---

## 5. 主题与组件（`.vitepress/theme/`）

### 5.1 组件清单

| 组件 | 行数 | 用途 |
|------|-----:|------|
| `HomePage.vue` | 484 | 首页：Hero 标题、板块卡片、路线图、页脚（年份在 `onMounted` 后取值，避免水合不一致） |
| `VideosPage.vue` | 298 | 视频讲解中心：视频卡片网格 |
| `KnowledgeCard.vue` | 286 | 知识卡片；`type` 支持 `info`、`warning`、`success`、`tip`、`code`、`contest`、`danger`、`error`、`theorem`、`formula`、`complexity`、`algorithm` |
| `ComplexityAnalysis.vue` | 251 | 复杂度分析（时间/空间/推导） |
| `EpsilonDeltaVisualizer.vue` | 332 | ε-δ 极限定义的可视化演示 |
| `CodeCollapse.vue` | 132 | 可折叠代码块（`title`、`language`、`defaultOpen`） |
| `BilibiliEmbed.vue` | 123 | B 站播放器嵌入（`bvid`，`loading="lazy"`） |
| `icons.ts` | 129 | 59 个 lucide 图标白名单，供正文内联使用 |
| `composables/useReveal.ts` | 32 | 基于 `IntersectionObserver` 的一次性入场动画 |

所有组件与图标均在 `theme/index.ts` 全局注册，Markdown 中直接使用标签即可，无需 import。

### 5.2 样式体系（`style.css`）

- **命名空间**：项目自定义工具类统一以 `solknow-` 开头；**未安装 Tailwind，也不存在 Infima**，`flex`、`grid-cols-2`、`mb-4`、`button button--primary` 等类名无效。
- **布局**：`solknow-grid`、`solknow-col`、`solknow-flex`、`solknow-inline-flex`、`solknow-wrap`、`solknow-items-center`、`solknow-justify-center`、`solknow-center`
- **间距**：`solknow-mb`、`solknow-mb-0/1/4/6`、`solknow-mt`、`solknow-mt-6/8`、`solknow-my-4`、`solknow-mr-2/4`、`solknow-p-4/6/8`、`solknow-gap-2/4`
- **排版**：`solknow-text-xs/sm/lg`、`solknow-strong`、`solknow-semibold`、`solknow-muted`、`solknow-italic`、`solknow-leading`
- **语义色**：`solknow-blue/purple/amber/red/emerald/sky`、`solknow-border-*`、`solknow-bg-*-soft`、`solknow-bg-emerald-solid`
- **装饰**：`solknow-card`、`solknow-badge`、`solknow-border-left`、`solknow-shadow`、`solknow-shadow-hover`、`solknow-round`、`solknow-dashed`
- **组件类**：`solknow-icon`、`analysis-toc-grid`、`bilibili-embed-inner`
- **按钮**：使用 VitePress 内建 `VPButton big brand`（变体 `alt` / `small`）。
- **标题行高**：`layout: page` 页面不在 `.vp-doc` 作用域内，VitePress 默认 reset 会把标题 `line-height` 压到 24px，因此自定义组件的标题必须显式声明 `line-height`（HomePage 4 处、VideosPage 2 处已设置）。

---

## 6. 内容写作规范

1. **frontmatter**：每篇必须有 `title`，建议补 `description`。
2. **页面结构**（子页面通用）：教材化导言 → `<KnowledgeCard>` 核心定义 → 理论与证明 → 机制与复杂度 → 代码实现 → 教材化例题（折叠）→ 练习库（折叠）。
3. **导览页结构**：H1 + 导言 → `## 核心维度 (Core Dimensions)` 两列网格（`solknow-grid` + `solknow-col`）→ `## 学习范式 (Pedagogy)` → `VPButton` 入口。
4. **答案折叠**：`<details><summary>Check Solution</summary>…</details>`。
5. **公式**：行内 `$...$`，块级 `$$...$$`（MathJax）。
6. **代码块**：必须带语言标签（`cpp` / `c` / `python` / `bash` / `sql` / `text` 等）。
7. **链接**：
   - Markdown 链接：`[文字](./relative)` 或 `[文字](/docs/xxx)`，构建时自动加 `base` 前缀。
   - **原生 HTML 内的链接**必须写相对路径 `<a href="./xxx">`；写成 `/docs/...` 不会被自动重写 `base`，会在 GitHub Pages 下 404。
   - 原生 HTML 内不要写 Markdown 语法（`[a](b)`、`` `code` ``、`**粗体**`），需改用 `<a>`、`<code>`、`<strong>`。
   - 指向目录索引页时，绝对路径必须写全 `/docs/xxx/index`（写 `/docs/xxx` 会被判定为死链）；相对路径可写 `../xxx/` 或 `../xxx/index`。
8. **图标**：只能使用 `icons.ts` 白名单内的 59 个图标名（如 `lucide` 中不存在 `Point`，误用将导致构建失败）。
9. **术语**：统一使用「知识体系 / 知识架构」，不使用「知识图谱」。
10. **B 站嵌入**：`BilibiliEmbed` 外层需包裹 `bilibili-embed-inner` 以启用悬停反馈。

---

## 7. 构建与部署

### 7.1 本地命令

```bash
npm install      # 安装依赖（首次）
npm run dev      # 开发服务器 http://localhost:5173/SolKnow/
npm run build    # 生产构建，输出 .vitepress/dist（内存上限 6GB）
npm run preview  # 预览构建产物
```

### 7.2 构建期校验

- **死链检查**：`ignoreDeadLinks: false`，任何失效的内部链接都会让构建失败。
- **图标与组件**：未注册的组件/图标在渲染阶段报错。
- **典型耗时**：本地约 9 分钟，GitHub Actions 约 2.5~3.5 分钟（启用 npm 缓存）。

### 7.3 CI/CD 流程

`.github/workflows/deploy.yml`：`push main` 或 `workflow_dispatch` → build job（checkout@v7 → setup-node@v7 Node 24 + npm cache → `npm ci` → `npm run build` → `upload-pages-artifact@v5`）→ deploy job（`deploy-pages@v5`，environment `github-pages`）。并发组 `pages` 开启 `cancel-in-progress`，新推送会取消旧构建。

---

## 8. 质量治理与已知限制

### 8.1 已完成治理

- 完成 Docusaurus 3 → VitePress 1.6 迁移，清除全部 React/MDX 与 Infima/Tailwind 残留类名。
- 侧边栏覆盖率 100%（364 条链接无死链）。
- 计算机科学板块由 53 篇扩充至 71 篇：补充 Linux（进程与作业控制/网络工具/Shell 脚本）、组成原理（数据表示/指令集与流水线/存储层次，导览页重构）、操作系统（进程与线程/调度/同步与死锁/内存管理）、计算机网络（数据链路层/网络层/应用层与 Socket）、数据结构理论（线性结构/树与平衡树/哈希表）、Python（标准库与工程化）、C++（编译链接与工具链）。
- 计算机科学板块再度扩充至 90 篇：新增计算理论、编程语言理论、分布式系统、云计算与虚拟化 4 个分组（共 14 篇），并补充操作系统 I/O 子系统、数据库数据仓库与大数据、软件工程测试与质量保证/软件架构模式/DevOps 与持续交付 5 篇。
- 品牌资产替换：`public/img/logo.svg` 与 `favicon.ico` 均为 SolKnow 自绘图标，无第三方框架痕迹。
- 首页与视频页标题裁切问题修复（显式 `line-height`）。
- 首页页脚年份改为客户端挂载后取值，消除水合不一致告警。
- 仓库精简：删除 `infinite_runner.ps1`、`runner_config.json`、`TASKS.md`、`AUTOMATION_LOG.md`、`ERROR_LOG.md`、`Auto_Run.md`、`GEMINI.md`、`Model_Change.md`、`.codex_runner.lock`、`.claude/`、`.gemini/` 等自动化遗留与本地工具数据。
- 死链清理：修复 48 处失效内部链接（指向未创建页面的链接降级为纯文本；`docs/finance/*/index.md` 的 `../quant/` 修正为 `../../quant/index`；`docs/string/index.md`、`docs/cp/strategy-and-templates.md` 的绝对 href 改为相对路径；`docs/academic-math/analysis/index.md` 等 3 处目录链接补全 `/index`），并开启构建期死链强校验。

### 8.2 已知限制

- 部分量化交易页面（如 `quant/strategy/*` 的策略细分、`quant/ml/*` 的进阶主题）尚未撰写，正文中相关引用已降级为纯文本，待补写后再恢复链接。
- 构建体积告警：存在 >500 kB 的 chunk（VitePress 默认阈值），不影响功能。
- 历史提交中曾包含 `har_and_cookies/` 下的密钥文件，已从索引移除并加入 `.gitignore`，建议轮换作废该密钥。

---

## 9. 维护指南

### 9.1 新增一篇文档

1. 在对应板块目录创建 `xxx.md`，写好 frontmatter 与正文。
2. 在 `.vitepress/sidebar.ts` 对应数组中加入 `{ text, link }` 条目。
3. 如需在导览页暴露入口，更新该板块的 `index.md`（注意 6.7 的链接规则）。
4. 提交前执行 `npm run build` 校验死链与图标。

### 9.2 改动检查清单

- [ ] `npm run build` 通过（无死链、无未注册组件/图标）
- [ ] 新页面的 `link` 与文件名一一对应
- [ ] 未使用 `solknow-*` 之外的残留框架类名（Infima / Tailwind）
- [ ] 原生 HTML 内无 Markdown 语法，链接为相对路径
- [ ] 术语未出现「知识图谱」
- [ ] 依赖变动后同步更新 `package-lock.json`

---

_Document generated for SolKnow（知岛）· 与仓库当前状态同步维护。_
