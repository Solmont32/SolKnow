# SolKnow 项目结构文档

> 本文档描述 SolKnow（知岛）站点的目录组织、模块职责、样式与写作规范、构建部署流程及维护指引，内容与当前仓库状态保持同步。

- 站点名称：SolKnow（知岛）
- 站点地址：<https://solmont32.github.io/SolKnow/>
- 仓库地址：<https://github.com/Solmont32/SolKnow>
- 技术栈：VitePress 1.6（Vite 5）+ Vue 3 SFC + TypeScript + 原生 CSS
- 文档规模：docs/ 371 篇 + blog/ 3 篇（合计约 85,600 行 Markdown）

---

## 1. 目录总览

```text
SolKnow/
├── .github/
│   └── workflows/deploy.yml        # GitHub Actions：构建并发布到 GitHub Pages
├── .vitepress/
│   ├── config.ts                   # 站点配置（导航、搜索、数学、死链检查、页脚）
│   ├── sidebar.ts                  # 侧边栏定义，覆盖全部 371 篇文档（372 条链接）
│   └── theme/
│       ├── index.ts                # 主题入口：继承默认主题 + 全局注册组件与图标
│       ├── style.css               # 全局样式与 solknow-* 工具类（422 行）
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
├── docs/                           # 知识库正文（371 篇）
├── blog/                           # 博客（2 篇正文 + index.md 索引页）
├── public/                         # 静态资源，构建时原样拷贝至站点根
│   ├── .nojekyll                   # 关闭 GitHub Pages 的 Jekyll 处理
│   └── img/                        # logo.svg（品牌图标）、favicon.ico
├── index.md                        # 首页（layout: page + <HomePage />）
├── videos.md                       # 视频页（layout: page + <VideosPage />）
├── package.json / package-lock.json# 依赖与脚本
├── tsconfig.json                   # TypeScript 编辑器支持（noEmit）
├── env.d.ts                        # *.vue 模块声明（编辑器类型提示）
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
| `.vitepress/config.ts` | `lang`/`title`/`description`、`base: '/SolKnow/'`、`srcExclude`、`ignoreDeadLinks: false`（构建期死链即报错）、`lastUpdated`、`head`（favicon 与主题色 meta）、`markdown.math` 与容器中文标签、`themeConfig`（导航、侧边栏、本页目录 outline [2,3]、本地搜索、编辑链接、页脚、社交链接） |
| `.vitepress/sidebar.ts` | 导出 `DefaultTheme.Sidebar`，按路径前缀分派 8 组侧边栏（`algo`、`math`、`ai`、`infosec`、`cs`、`resources`、`quant`、`finance`），共 372 条链接，覆盖全部文档 |
| `.vitepress/theme/index.ts` | `extends: DefaultTheme`；`enhanceApp` 注册 7 个业务组件 + 59 个图标组件，并引入 `style.css` |
| `package.json` | 脚本：`dev` / `build`（`NODE_OPTIONS=--max-old-space-size=6144`）/ `preview`；依赖：`vitepress`、`vue`、`lucide-vue-next`、`markdown-it-mathjax3`、`cross-env`；要求 Node.js ≥ 20 |
| `tsconfig.json` | 仅用于编辑器类型提示（`noEmit: true`、`strict: true`）；显式 `include: [".vitepress/**/*.ts", "env.d.ts"]`（点目录默认不被通配匹配） |
| `env.d.ts` | 声明 `*.vue` 模块，让 TS 认识单文件组件（不参与构建） |
| `.prettierrc` | `semi`、`singleQuote`、`trailingComma: all`、`printWidth: 100`、`tabWidth: 2` |
| `.gitignore` | 忽略 `node_modules`、`.vitepress/dist`、`.vitepress/cache`、`*.log`、`.screenshots/`、`.env.*.local` 及本地工具数据目录（`.workbuddy-ai/`、`har_and_cookies/`） |
| `.github/workflows/deploy.yml` | 推送 `main` 或手动触发：checkout@v7 → setup-node@v7（Node 24，npm 缓存）→ `npm ci` → `npm run build` → upload-pages-artifact@v5 → deploy-pages@v5，并发组 `pages` 且 `cancel-in-progress` |

---

## 3. 文档内容体系（`docs/`）

### 3.1 规模统计

| 目录 | 篇数 | 说明 |
|------|-----:|------|
| `docs/academic-math/` | 154 | 系统数学（数学分析、代数、拓扑、概率统计、数值分析、K-12 与竞赛数学） |
| `docs/cs/` | 98 | 计算机科学（16 个子领域，见 3.2） |
| `docs/quant/` | 27 | 量化交易（基础、数学、策略、机器学习、回测、风险、区块链、实战） |
| `docs/ds/` | 13 | 数据结构（根级 11 篇 + `stl/` 2 篇） |
| `docs/basic/` | 10 | 基础算法 |
| `docs/finance/` | 10 | 金融（9 个子领域各 1 篇 + 总览） |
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
| **合计** | **371** | 另有 `index.md`（首页）、`videos.md`（视频页）、`blog/` 3 篇参与渲染 |

### 3.2 计算机科学板块 `docs/cs/`（98 篇）

```text
docs/cs/
├── index.md                        # 板块总览
├── computer-system-essentials.md   # 计算机系统与 C++ 深度精要
├── system-security.md              # 计算机系统安全
├── formal-verification.md          # 形式化方法与程序验证
├── parallel-computing.md           # 并行与高性能计算
├── linux/          (7)             # 基础命令、权限、文件系统 FHS、进程与作业控制、网络工具、Shell 脚本
├── c/              (8)             # 基础语法、指针与内存模型、内存管理、结构体、预处理器、文件 I/O、标准库
├── cpp/            (9)             # OOP、继承与多态、模板、STL、现代 C++、异常、内存模型与并发、编译链接与工具链
├── python/         (6)             # 基础与容器、函数与模块化、进阶特性、标准库与工程化、并发与性能工程
├── ds/             (4)             # 线性结构、树与平衡树、哈希表
├── organization/   (5)             # 数据表示与运算、指令集与流水线、存储层次与 Cache、性能量化与基准测评
├── os/             (8)             # 进程与线程、调度、同步与死锁、内存管理、文件系统、I/O 与设备驱动、进程间通信
├── network/        (6)             # 物理层、数据链路层、网络层、传输层、应用层与 Socket 编程
├── database/       (9)             # 关系理论、SQL、范式、事务、索引、存储引擎、NoSQL、数据仓库
├── compilers/      (6)             # 词法、语法、语义与 IR、代码优化、代码生成
├── software-engineering/ (10)      # Git、SOLID、设计模式、测试、架构模式、DevOps
├── theory/         (4)             # 自动机与形式语言、图灵机与可计算性、计算复杂度
├── pl/             (3)             # 类型系统、解释器与虚拟机
├── distributed/    (4)             # 一致性与共识、分布式通信与 RPC、分布式存储
└── cloud/          (4)             # 虚拟化原理、容器与编排、云服务模型与部署实践
```

> 括号内篇数含各子目录的 `index.md`；根级另有 `index.md`、`computer-system-essentials.md`、`system-security.md`、`formal-verification.md`、`parallel-computing.md` 五篇。

### 3.3 其他板块明细

| 板块 | 子目录（篇数） |
|------|----------------|
| `docs/academic-math/` | `analysis` 31、`competition` 25、`algebra` 13、`discrete-math` 11、`probability` 9、`topology` 9、`senior-high` 8、`numerical-analysis` 7、`abstract-algebra` 6、`elementary` 6、`junior-high` 6、`complex-analysis` 5、`statistics` 5、`real-analysis` 4、`functional-analysis` 4、`special` 3，另根级 `index.md`、`modern-synthesis.md` |
| `docs/quant/` | `blockchain` 8、`strategy` 4、`backtest` 3、`basics` 3、`math` 2、`risk` 2、`ml` 1、`programming` 1、`tools` 1、`practice` 1，另 `index.md` |
| `docs/finance/` | `basics`、`investment`、`corporate`、`markets`、`math`、`behavioral`、`fixed-income`、`equity`、`derivatives` 各 1，另 `index.md` |
| `docs/ds/` | 根级 11 篇（含 `index.md`）+ `stl/`（`index.md`、`map-set.md`） |
| `docs/ai/` | 机器学习、深度学习、NLP、LLM 架构、高数在 AI 中的应用等 |

### 3.4 博客（`blog/`）

- `index.md`：博客索引页
- `2026-02-08-hello.md`、`2026-03-07-major-upgrade.md`：两篇正文

---

## 4. 侧边栏组织（`.vitepress/sidebar.ts`）

按路径前缀分派，同一数组可复用于多个前缀：

| 前缀 | 使用数组 | 覆盖内容 |
|------|----------|----------|
| `/docs/cs/` | `cs` | 计算机科学 16 个分组（含计算理论、编程语言理论、分布式系统、云计算与虚拟化） |
| `/docs/academic-math/`、`/docs/math/` | `math` | 学术数学总览、数学专题、数学竞赛、K-12、大学数学 |
| `/docs/ai/` | `ai` | 人工智能 |
| `/docs/infosec/` | `infosec` | 信息安全 |
| `/docs/quant/` | `quant` | 量化交易 10 个分组 |
| `/docs/finance/` | `finance` | 金融 9 个分组 |
| `/docs/resources/` | `resources` | 资源导航 |
| `/docs/cp/`、`/docs/basic/`、`/docs/search/`、`/docs/ds/`、`/docs/graph/`、`/docs/dp/`、`/docs/string/`、`/docs/geometry/`、`/docs/` | `algo` | 算法竞赛全链路（导览、竞赛、基础算法、搜索、数据结构、图论、DP、字符串、几何） |

> 当前 sidebar 共 372 条 `link`，覆盖 `docs/` 下全部 371 篇文档（无死链）。

---

## 5. 主题与组件（`.vitepress/theme/`）

### 5.1 组件清单

| 组件 | 行数 | 用途 |
|------|-----:|------|
| `HomePage.vue` | 483 | 首页：Hero 标题、板块卡片、路线图、页脚（年份在 `onMounted` 后取值，避免水合不一致） |
| `VideosPage.vue` | 297 | 视频讲解中心：视频卡片网格 |
| `KnowledgeCard.vue` | 285 | 知识卡片；`type` 支持 `info`、`warning`、`success`、`tip`、`code`、`contest`、`danger`、`error`、`theorem`、`formula`、`complexity`、`algorithm` |
| `ComplexityAnalysis.vue` | 250 | 复杂度分析（时间/空间/推导） |
| `EpsilonDeltaVisualizer.vue` | 331 | ε-δ 极限定义的可视化演示 |
| `CodeCollapse.vue` | 131 | 可折叠代码块（`title`、`language`、`defaultOpen`） |
| `BilibiliEmbed.vue` | 122 | B 站播放器嵌入（`bvid`，`loading="lazy"`） |
| `icons.ts` | 128 | 59 个 lucide 图标白名单，供正文内联使用 |
| `composables/useReveal.ts` | 31 | 基于 `IntersectionObserver` 的一次性入场动画 |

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
- **标题行高**：`layout: page` 页面不在 `.vp-doc` 作用域内，VitePress 默认 reset 会把标题 `line-height` 压到 24px，因此自定义组件的标题必须显式声明 `line-height`（HomePage、VideosPage 已设置）。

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
8. **图标**：只能使用 `icons.ts` 白名单内的 59 个图标名（lucide 中不存在的名字误用将导致构建失败）。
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

`.github/workflows/deploy.yml`：`push main` 或 `workflow_dispatch` → build job（checkout@v7 → setup-node@v7 Node 24 + npm cache → `npm ci` → `npm run build`（环境变量 `NODE_OPTIONS=--max-old-space-size=6144`）→ `upload-pages-artifact@v5`）→ deploy job（`deploy-pages@v5`，environment `github-pages`）。并发组 `pages` 开启 `cancel-in-progress`，新推送会取消旧构建。

---

## 8. 质量治理与已知限制

### 8.1 已完成治理

- 完成 Docusaurus 3 → VitePress 1.6 迁移，清除全部 React/MDX 与 Infima/Tailwind 残留类名。
- 侧边栏覆盖率 100%（372 条链接覆盖 371 篇文档，无死链）。
- 计算机科学板块由 53 篇逐步扩充至 98 篇：先补充 Linux、组成原理、操作系统、计算机网络、数据结构理论、Python、C++ 共 18 篇；再新增计算理论、编程语言理论、分布式系统、云计算与虚拟化 4 个分组（14 篇）及 I/O 子系统、数据仓库、测试与质量保证、软件架构模式、DevOps 等 5 篇；随后补充 Python 并发、计组性能量化、OS 进程间通信、计网物理层等专页，并新增系统安全、形式化方法与程序验证、并行与高性能计算 3 篇。
- 品牌资产替换：`public/img/logo.svg` 与 `favicon.ico` 均为 SolKnow 自绘图标，无第三方框架痕迹。
- 首页与视频页标题裁切问题修复（显式 `line-height`）。
- 首页页脚年份改为客户端挂载后取值，消除水合不一致告警。
- 仓库精简：删除自动化脚本、任务日志与本地工具数据等遗留文件。
- 死链清理：修复 48 处失效内部链接，并开启构建期死链强校验。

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
4. 提交并推送后由 GitHub Actions 构建校验死链与图标。

### 9.2 改动检查清单

- [ ] CI 构建通过（无死链、无未注册组件/图标）
- [ ] 新页面的 `link` 与文件名一一对应
- [ ] 未使用 `solknow-*` 之外的残留框架类名（Infima / Tailwind）
- [ ] 原生 HTML 内无 Markdown 语法，链接为相对路径
- [ ] 术语未出现「知识图谱」
- [ ] 依赖变动后同步更新 `package-lock.json`

---

_Document generated for SolKnow（知岛）· 与仓库当前状态同步维护 · 2027-01_
