# SolKnow（知岛）

> 计算机与数学交叉领域的集成式学习系统 —— 从零基础到系统级理解。

SolKnow 是一个基于 [VitePress](https://vitepress.dev/) 构建的中文知识库站点，用**教材化**的方式组织计算机科学、系统数学、算法竞赛、人工智能、信息安全、量化交易与金融等七大知识板块，强调「定义 → 证明 → 代码 → 例题 → 练习」的完整闭环。

在线站点：<https://solmont32.github.io/SolKnow/>

---

## 内容概览

| 板块 | 入口 | 篇数 | 主要内容 |
|------|------|-----:|----------|
| 计算机科学 | [`docs/cs/`](docs/cs/index.md) | 98 | Linux、C、C++、Python、数据结构理论、组成原理、操作系统、计算机网络、数据库、编译原理、软件工程、计算理论、编程语言理论、分布式系统、云计算与虚拟化、系统安全、形式化方法、并行计算 |
| 系统数学 | [`docs/academic-math/`](docs/academic-math/index.md) | 154 | 数学分析、高等代数、抽象代数、拓扑、实变/复变/泛函、概率统计、数值分析、K-12 与奥数 |
| 算法竞赛 | [`docs/cp/`](docs/cp/index.md) | 8 | 训练指南、代码模板、竞赛策略、在线评测平台 |
| 算法专题 | [`docs/basic/`](docs/basic/index.md) 等 | 61 | 基础算法、搜索、数据结构、图论、动态规划、字符串、计算几何、数学算法 |
| 人工智能 | [`docs/ai/`](docs/ai/index.md) | 7 | 机器学习、深度学习、NLP、LLM 架构、高数在 AI 中的应用 |
| 信息安全 | [`docs/infosec/`](docs/infosec/index.md) | 4 | 密码学、Web 安全、二进制安全（PWN） |
| 量化交易 | [`docs/quant/`](docs/quant/index.md) | 27 | 量化基础、数学、策略、回测、风险、区块链与加密市场 |
| 金融 | [`docs/finance/`](docs/finance/index.md) | 10 | 金融基础、投资学、公司金融、固收、权益、衍生品 |
| 导览与资源 | [`docs/intro.md`](docs/intro.md) | 2 | 知识库导览、资源导航 |

合计 **371 篇** 文档（约 8.6 万行 Markdown）。

---

## 技术栈

| 层面 | 选型 |
|------|------|
| 静态站点 | VitePress 1.6（内置 Vite 5） |
| 组件 | Vue 3 单文件组件 + TypeScript |
| 样式 | 原生 CSS，`solknow-*` 命名空间工具类（未使用 Tailwind / Infima） |
| 图标 | `lucide-vue-next`（59 个图标经 `icons.ts` 全局注册） |
| 数学公式 | `markdown-it-mathjax3`（`markdown.math: true`） |
| 动效 | `IntersectionObserver` + CSS 过渡（`useReveal`） |
| 部署 | GitHub Actions → GitHub Pages |

---

## 快速开始

```bash
npm install        # 安装依赖
npm run dev        # 本地开发（http://localhost:5173/SolKnow/）
npm run build      # 生产构建（输出 .vitepress/dist）
npm run preview    # 预览构建产物
```

要求 Node.js ≥ 20。

---

## 目录结构

```text
SolKnow/
├── docs/                 # 知识库正文（371 篇），映射为 /docs/xxx 路由
├── blog/                 # 博客（2 篇正文 + 索引页）
├── index.md              # 首页（挂载 HomePage 组件）
├── videos.md             # 视频讲解中心（挂载 VideosPage 组件）
├── public/               # 静态资源（logo.svg、favicon.ico、.nojekyll）
├── .vitepress/
│   ├── config.ts         # 站点配置：导航、搜索、数学、构建期死链检查
│   ├── sidebar.ts        # 侧边栏（372 条链接，覆盖全部 371 篇文档）
│   └── theme/            # 主题：index.ts、style.css、7 个业务组件、59 个图标
├── tsconfig.json         # TypeScript 编辑器支持（noEmit）
├── env.d.ts              # *.vue 模块声明（编辑器类型提示）
├── PROJECT_STRUCTURE.md  # 完整项目结构文档
└── .github/workflows/    # GitHub Actions 部署工作流
```

更详细的模块划分、样式规范与内容统计见 [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md)。

---

## 写作与排版约定

- 每篇文档含 YAML frontmatter（`title` / `description`）。
- 数学公式使用 MathJax：行内 `$...$`，块级 `$$...$$`。
- 例题与练习的答案统一用原生 `<details><summary>Check Solution</summary>` 折叠。
- 组件与图标已全局注册，正文直接使用 `<KnowledgeCard />`、`<CodeCollapse />`、`<BilibiliEmbed />` 等标签，无需 import。
- 样式类统一使用 `solknow-*`；按钮使用 VitePress 内建 `VPButton big brand`。
- 原生 HTML 内的链接请写成 `<a href="./relative-path">`（相对路径，避免与站点 `base` 前缀冲突）。
- 术语统一使用「知识体系 / 知识架构」，不使用「知识图谱」。

---

## 部署

推送到 `main` 分支即触发 `.github/workflows/deploy.yml`：

1. `actions/checkout` → `actions/setup-node`（Node 24，启用 npm 缓存）
2. `npm ci` → `npm run build`
3. 上传 `.vitepress/dist` 并以 `actions/deploy-pages` 发布到 GitHub Pages

> 构建期 `ignoreDeadLinks: false`，存在失效内部链接时构建会直接失败，从而拦截死链上线。

---

_Built with VitePress by Solmont32._
