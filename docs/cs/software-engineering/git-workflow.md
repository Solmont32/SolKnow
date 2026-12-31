---
title: Git 协作流 (Git Workflow)
description: 从引用同步语义、分支策略对比到 rebase/merge、Conventional Commits 与 CI 的工程实践
---

# Git 协作流：从引用同步到分支策略与 CI

> **教材化导言**：单机 Git 解决的是「本地版本管理」，多人协作则要解决「分布式引用同步」与「历史拓扑约定」两个新问题。本节在知识体系中的定位是《Git 基础》的对象模型的协作层延伸，学习目标是：理解 `fetch`/`pull`/`push` 的引用同步语义，掌握 rebase 与 merge 的取舍，并能按团队规模选择分支策略。前置知识：《Git 基础》的分支即引用、DAG 提交图。

<KnowledgeCard type="info" title="核心定义">

**引用同步的三大原语**

- `git fetch`：把远程对象下载到本地，并更新**远程跟踪分支**（如 `origin/main`）；**不改变**你的工作区与本地分支。
- `git pull` = `git fetch` + `git merge origin/<branch>`（或 `--rebase` 时用 rebase）。
- `git push`：把本地对象上传，并在服务端**移动分支引用**（若非快进则被拒绝）。

**关键不变量（快进原则）**：远程分支只允许**快进 (fast-forward)** 更新——即新值必须是旧值的**后代**。任何「非快进」推送默认被拒，从而保护共享历史不被静默改写。

</KnowledgeCard>

---

## 1. 远程仓库与引用同步语义

### 1.1 引用与 refspec

`git remote` 保存的是 URL 与 **refspec** 映射，形如：

```text
+refs/heads/*:refs/remotes/origin/*
```

含义：把远程 `refs/heads/*` 映射到本地 `refs/remotes/origin/*`。因此 `origin/main` 是**服务端 main 的本地只读快照**，它只在你 `fetch` 时更新。

### 1.2 pull 的两种形态

| 命令 | 等价于 | 历史形态 |
| :--- | :--- | :--- |
| `git pull` | `fetch` + `merge` | 可能产生合并提交 |
| `git pull --rebase` | `fetch` + `rebase` | 保持线性 |

<KnowledgeCard type="warning" title="注意">

默认 `pull` 的合并策略随版本变化（`pull.rebase`、`pull.ff`），团队应**显式配置**，避免因个人默认值不同而导致历史形态不可预测：

```bash
git config --global pull.rebase true      # 统一走 rebase
git config --global pull.ff only          # 禁止非快进合并
```

</KnowledgeCard>

### 1.3 push 的三种策略

```bash
git push --force-with-lease origin feature  # 重写自己分支后安全强推
git push -u origin feature                  # 首次推送并绑定上游
git push origin --delete old-branch         # 删除远程分支
```

<KnowledgeCard type="danger" title="危险操作警示">

**永远不要**对团队共享分支（`main`/`develop`）使用 `git push --force`。它会使他人本地历史与服务端分叉，造成提交丢失。需要强推个人 feature 分支时，一律使用 `--force-with-lease`：它会在远程被他人更新时**拒绝**推送，避免覆盖别人的提交。

</KnowledgeCard>

---

## 2. rebase 与 merge 的提交图语义

设你在 `feature` 分支基于 `C1` 开发，期间 `main` 前进到 `C4`：

```text
main:     C1 --- C2 --- C3 --- C4
                  \
feature:           F1 --- F2
```

**merge**（`git merge main`，在 feature 上）：生成合并提交 `M`，`M` 有两个父 `C4` 与 `F2`，保留真实拓扑与分叉历史。

```text
main:     C1 --- C2 --- C3 --- C4
                  \              \
feature:           F1 --- F2 ---- M
```

**rebase**（`git rebase main`）：把 `F1`、`F2` 的补丁**依次重放到 `C4` 之上**，得到新提交 `F1'`、`F2'`（哈希改变）。

```text
main:     C1 --- C2 --- C3 --- C4
                                  \
feature:                           F1' --- F2'
```

<KnowledgeCard type="theorem" title="rebase 黄金法则 (Golden Rule)">

**不要 rebase 已被推送到公共仓库的提交。**

原因：rebase 会**重写哈希**。若他人已基于旧提交 `F1` 工作，重写会使其历史与服务端分叉，协作成本急剧上升。rebase 只适用于**尚未共享**的本地/个人分支。

</KnowledgeCard>

### 2.1 cherry-pick

把指定提交的补丁**复制**到当前分支（生成新哈希的提交）：

```bash
git cherry-pick F1            # 挑选单个提交
git cherry-pick F1^..F2       # 挑选一段区间
```

典型场景：把 `hotfix` 分支上的关键修复，单独挑到 `release` 分支，而不合并整个分支。

### 2.2 交互式 rebase（历史整形）

```bash
git rebase -i HEAD~3
```

在编辑器中对每个提交指定动作：

| 动作 | 含义 |
| :--- | :--- |
| `pick` | 保留 |
| `reword` | 保留内容，改写提交信息 |
| `squash` | 合并进上一个提交，合并信息 |
| `fixup` | 合并进上一个提交，丢弃本提交信息 |
| `drop` | 删除该提交 |

---

## 3. 分支策略对比

| 策略 | 长期分支 | 特点 | 适用 |
| :--- | :--- | :--- | :--- |
| **Git Flow** | `main` + `develop` + `feature/release/hotfix` | 分支繁多、发布节奏固定 | 有明确版本发布的传统软件 |
| **GitHub Flow** | 仅 `main` | 一切走 PR，合并即部署 | 持续部署的 Web 服务 |
| **Trunk-Based** | 仅 `trunk` | 短生命周期分支（<1 天），靠特性开关 | 高成熟度 CI/CD 团队 |
| **Aone Flow** | `master` + 临时分支 | 阿里提出：从 master 拉特性分支，发布合并后删除 | 多发布并行、中文互联网场景 |

<KnowledgeCard type="success" title="结论">

策略没有优劣，只有**匹配度**：发布频率越高、CI 越完善，越应倾向于 **Trunk-Based**；需要维护多个历史版本、发布周期长，则 **Git Flow** 更合适。核心权衡是「隔离性 vs 集成频率」。

</KnowledgeCard>

---

## 4. 提交规范与语义化版本

### 4.1 Conventional Commits

```text
<type>(<scope>): <subject>

<body>

<footer>
```

常见 `type`：`feat`（新功能）、`fix`（修复）、`docs`、`style`、`refactor`、`perf`、`test`、`build`、`ci`、`chore`。

### 4.2 语义化版本 (SemVer)

版本号形如 $\text{MAJOR}.\text{MINOR}.\text{PATCH}$，递增规则：

- $\text{MAJOR}$：**不兼容**的 API 变更（对应 `BREAKING CHANGE`）；
- $\text{MINOR}$：向后兼容的功能新增（对应 `feat`）；
- $\text{PATCH}$：向后兼容的问题修复（对应 `fix`）。

工具链据此**自动计算**版本并生成 CHANGELOG（如 `standard-version`、`release-please`）。

```bash
git tag -a v1.2.0 -m "release 1.2.0"
git push origin v1.2.0
```

---

## 5. 代码评审与冲突解决

### 5.1 PR / MR 流程

1. 从 `main` 拉出特性分支并推送；
2. 发起 Pull Request，描述变更意图与测试方式；
3. CI 校验（构建 + 测试 + lint）；
4. 至少一名评审者通过 + 解决全部讨论；
5. squash-merge 或 rebase-merge 到 `main`。

### 5.2 冲突解决流程

```bash
git fetch origin
git rebase origin/main          # 或 git merge origin/main
# 冲突标记：<<<<<<< HEAD  /  =======  /  >>>>>>> other
# 手工编辑解决后：
git add <resolved-files>
git rebase --continue           # merge 场景则直接 git commit
```

<KnowledgeCard type="tip" title="技巧">

**冲突预防优于冲突解决**：频繁从主干 rebase（保持分支短命）、小步提交、按功能而非按层拆分改动、避免多人同时重写同一文件，都可显著降低冲突概率。解决冲突时，先理解双方意图，再决定取舍，切勿盲目「保留我方」。

</KnowledgeCard>

---

## 6. CI：GitHub Actions 工作流

```yaml
# .github/workflows/ci.yml
name: CI
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  build-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # 拉取完整历史，便于 changelog/版本计算
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run lint
      - run: npm run build
      - run: npm test -- --coverage
```

触发时机：`pull_request`（门禁）与 `push`（主干集成）。配合分支保护规则，可把 CI 结果设为合并的**必要条件**。

---

## 7. Monorepo 与 submodule / subtree

- **Monorepo**：所有项目置于单一仓库，共享依赖与工具链，跨项目原子提交；代价是仓库体积与 CI 需要**增量构建**（如基于路径的过滤器）。
- **submodule**：在主仓库中嵌入另一个仓库的**某次提交指针**，二者版本独立；克隆需 `git submodule update --init`。
- **subtree**：把子仓库内容**并入**主仓库目录，克隆无需额外步骤，但双向同步较繁琐（`git subtree push/pull`）。

```bash
git submodule add https://example.com/lib.git libs/lib
git clone --recurse-submodules https://example.com/app.git
```

---

## 8. 教材化例题与解析

### 例题 1：判断能否快进推送
**题目**：你的本地 `main` 落后于 `origin/main` 两个提交，且你本地又新增了 1 个提交 `X`（父为旧的 `main`）。执行 `git push origin main` 会发生什么？如何正确发布？

<details>
<summary>Check Solution</summary>

推送被**拒绝**（non-fast-forward）。因为本地 `main` 与 `origin/main` 已分叉，服务端引用不能非快进更新。

正确做法：

```bash
git pull --rebase origin main   # 把 X 重放到 origin/main 之上，得到 X'
git push origin main
```

或者：`git fetch && git merge origin/main` 生成合并提交后再 push。

</details>

### 例题 2：rebase 后哈希为何改变
**题目**：对 `feature` 执行 `git rebase main` 后，原提交 `F1` 变成 `F1'`。请从 Git 对象模型解释哈希改变的根本原因。

<details>
<summary>Check Solution</summary>

`commit` 对象的内容包含**父提交哈希**与**根 tree 哈希**等字段，其自身哈希 = SHA-1(整个 commit 内容)。rebase 把 `F1` 的父从 `C1` 改为 `C4`，父哈希变了（若因冲突重放导致内容也变，tree 哈希也可能变），因此 commit 内容改变 ⇒ 哈希改变。这正是「rebase 重写历史」的底层原因，也是「黄金法则」的根据。

</details>

### 例题 3：语义化版本自动推断
**题目**：当前版本 `1.4.2`，自上个 tag 起提交包含一条 `feat:`、两条 `fix:`、以及一条带 `BREAKING CHANGE:` 的 `refactor:`。按 SemVer，新版本号应为多少？

<details>
<summary>Check Solution</summary>

含 `BREAKING CHANGE` ⇒ $\text{MAJOR}$ 递增：`1.4.2` → **`2.0.0`**。

规则优先级：只要有破坏性变更，无论是否也有 `feat`/`fix`，都取 MAJOR 递增，且 MINOR、PATCH 归零。（若仅有 `feat` 无破坏变更则为 `1.5.0`；仅有 `fix` 则为 `1.4.3`。）

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：安全地强推个人分支
**题目**：你在个人 `feature` 分支上做了交互式 rebase 压缩提交，需要覆盖远程同名分支。给出命令并解释为何不用 `--force`。

<details>
<summary>Check Solution</summary>

```bash
git push --force-with-lease origin feature
```

`--force-with-lease` 会先检查远程 `feature` 是否仍等于你本地记录的 `origin/feature`：若在此期间他人推过新提交，则**拒绝**推送，从而避免覆盖他人工作。`--force` 则无条件覆盖，风险更高。该策略对**个人分支**是安全的，但对共享主干分支仍应禁用。

</details>

### 练习 2：设计 Trunk-Based 的落地规则
**题目**：一个 5 人团队要从 GitHub Flow 迁移到 Trunk-Based，请给出分支命名、合并方式与特性隔离的各一条具体规则。

<details>
<summary>Check Solution</summary>

1. **分支命名**：统一 `feat/<ticket>-<slug>`，且生命周期 ≤ 1 天，每日至少从 `main` 同步一次。
2. **合并方式**：`squash` 合并（保持线性、每 PR 一个提交），并要求 CI 全绿 + 一名评审。
3. **特性隔离**：未完成功能用**特性开关 (feature flag)** 隐藏，而非长期分支。

核心：把「隔离」从分支转移到**开关与 CI**，提高集成频率，降低合并冲突与「集成地狱」。

</details>

### 练习 3：submodule 与 subtree 取舍
**题目**：团队希望「克隆主仓库即可直接构建，不额外初始化子模块」，同时又要能偶尔同步上游库更新。应在 submodule 与 subtree 中选择哪个？说明理由。

<details>
<summary>Check Solution</summary>

选择 **subtree**。理由：subtree 会把子仓库内容**物理嵌入**主仓库，普通 `git clone` 即可得到全部源码，无需 `--recurse-submodules`，满足「克隆即构建」。代价是同步上游需要显式 `git subtree pull/push`，且主仓库历史会包含子项目提交。若更看重「子项目版本指针清晰、历史分离」，则应选 submodule 并接受额外初始化步骤。

</details>
