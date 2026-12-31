---
title: Git 基础 (Git Basics)
description: 从内容寻址的 DAG 对象模型到三区语义、reset 语义对比与数据恢复
---

# Git 基础：从内容寻址对象模型到数据恢复

> **教材化导言**：Git 不是「一组命令的集合」，而是一个**内容寻址的文件系统**。理解它的关键，是把 commit、branch、HEAD 都还原为「对象」与「引用」两个概念。本节在知识体系中的定位是：为后续《Git 协作流》提供底层语义，并为分布式系统（默克尔树、内容寻址存储、DAG）提供直观模型。前置知识：命令行基础、哈希函数直觉（SHA-1）。

<KnowledgeCard type="info" title="核心定义">

**Git 对象模型（四类对象）**

- `blob`：文件内容，不含文件名。内容是 $\text{SHA-1}(\texttt{"blob <len>\textbackslash 0" + content})$。
- `tree`：目录条目，映射「名称 → (模式, 对象哈希)」，可递归指向子 `tree`。
- `commit`：指向一个根 `tree` 与零个或多个父 `commit`，附作者、时间、提交信息。
- `tag`（附注标签对象）：指向某对象并携带签名与说明。

**关键不变量**：对象一经写入**不可变**；其名称即其内容的哈希。因此相同内容只存一份，历史篡改必然改变哈希。

</KnowledgeCard>

---

## 1. 分布式版本控制的对象模型

### 1.1 从「版本差异」到「内容快照」

传统版本控制（SVN）存的是**增量差异**；Git 存的是**完整快照**（未变化文件复用同一 blob 指针）。这带来两点工程收益：检出某个历史版本是 $O(1)$ 的指针切换，而非回放差异；分支只是「指向某个 commit 的 40 字节引用」，因此创建分支代价极低。

### 1.2 有向无环图 (DAG)

提交历史是一张 **DAG**：节点为 `commit`，边由「父指针」构成。设提交集合为 $V$、父关系为 $E$，则：

$$G = (V, E), \quad \forall c \in V,\ \text{parent}(c) \subseteq V,\quad \text{不存在环}$$

- 一个父 → 普通提交；两个及以上父 → **合并提交 (merge commit)**。
- 「某提交之后的所有提交」等于在 DAG 上求其**可达后代集**。

### 1.3 内容寻址与 Merkle 完整性

`tree` 通过哈希引用子 `blob`/子 `tree`，形成一棵**默克尔树**。设根 tree 哈希为 $H_{root}$，则只要 $H_{root}$ 不变，整棵目录树逐字节不可变。验证完整性只需比对根哈希，复杂度 $O(1)$（对根）或 $O(k)$（对 $k$ 个被修改路径）。

<KnowledgeCard type="complexity" title="复杂度分析">

| 操作 | 复杂度 | 说明 |
| :--- | :--- | :--- |
| 写入对象 | $O(n)$ | $n$ 为对象字节数（SHA-1 计算） |
| 读取对象 | $O(n)$ | 按哈希定位后解压（zlib） |
| 提交 | $O(d)$ | $d$ 为发生变更的路径数 |
| `git log` 遍历 | $O(V+E)$ | 在提交 DAG 上游走 |

</KnowledgeCard>

---

## 2. 三种区域与引用

Git 的操作被三块「区域」划分，命令的全部难点在于判断它**在哪两区之间搬运数据**。

```text
 工作区                暂存区(Index)            本地仓库(.git/objects)
Working Dir   --add--> Stage/Index  --commit-->  Repository (commit DAG)
    ^                                                 |
    +----------------- checkout / reset -------------+
```

### 2.1 HEAD 与分支引用

- **引用 (ref)** 是存放在 `.git/refs/` 下的文件，内容是一个 commit 哈希。
- **分支** 就是一个 ref，例如 `.git/refs/heads/main`。
- **HEAD** 是一个「符号引用」，指向当前分支；`HEAD -> main -> <commit>`。
- 处于 **detached HEAD**（游离头指针）时，HEAD 直接指向一个 commit，此时新增提交不属于任何分支，容易被 GC 回收。

### 2.2 常用命令速查

| 命令 | 作用 | 区域搬运 |
| :--- | :--- | :--- |
| `git init` | 初始化仓库 | 创建 `.git/` |
| `git add <f>` | 加入暂存区 | 工作区 → 暂存区 |
| `git commit -m` | 生成提交对象 | 暂存区 → 本地库 |
| `git status` | 查看三区差异 | 只读 |
| `git log --oneline --graph` | 查看 DAG | 只读 |
| `git diff` | 工作区 vs 暂存区 | 只读 |
| `git diff --staged` | 暂存区 vs HEAD | 只读 |
| `git branch <name>` | 新建分支引用 | 写引用 |
| `git checkout` / `switch` | 切换分支 / 恢复文件 | 库/暂存 → 工作区 |
| `git merge <b>` | 合并分支 | 生成合并提交 |
| `git revert <c>` | 反向提交（安全撤销） | 新增提交 |
| `git reset` | 移动 HEAD/分支指针 | 见 §3 |

---

## 3. 三区语义与 reset 对比

`git reset <mode> <commit>` 的本质是：**把当前分支引用移动到 `<commit>`，并按 mode 决定是否同步暂存区与工作区**。

| 模式 | 分支指针 | 暂存区 | 工作区 | 常见用途 |
| :--- | :--- | :--- | :--- | :--- |
| `--soft` | 移动 | 不动 | 不动 | 合并最近若干提交，保留已暂存状态 |
| `--mixed`（默认） | 移动 | 重置 | 不动 | 撤销 commit 与 add，保留文件改动 |
| `--hard` | 移动 | 重置 | 重置 | **丢弃一切未提交改动（危险）** |

<KnowledgeCard type="danger" title="危险操作警示">

`git reset --hard` 会**不可逆地销毁**工作区与暂存区中未提交的改动。执行前务必确认这些内容不再需要，或先 `git stash` 保存。团队共享的分支上，禁止对**已推送**的提交做 `reset`——应改用 `git revert` 生成反向提交。

</KnowledgeCard>

### 3.1 reflog 与数据恢复

**reflog** 记录 HEAD 与各引用的移动日志，是「本地时间机器」。即使误删分支或 `reset --hard`，只要对象未被 GC（默认 30 天内的悬空对象保留），就能恢复。

```bash
# 查看引用移动历史
git reflog

# 情形一：reset --hard 误删提交，找回旧 HEAD
git reset --hard HEAD@{2}

# 情形二：误删分支 feature，先查其最后的 commit
git reflog | Select-String "feature"
git branch recovered <commit-hash>
```

### 3.2 .gitignore 与 .gitattributes

- **`.gitignore`**：声明**未跟踪文件**的忽略规则；对已跟踪文件无效（需 `git rm --cached`）。模式支持 `!` 取反、`/` 锚定目录、`**` 递归。
- **`.gitattributes`**：控制**行尾归一化**、diff 驱动、以及大文件/二进制处理，例如 `*.sh text eol=lf`、`*.png binary`。

### 3.3 Git LFS（大文件存储）

Git 对大二进制文件效率低（每次修改都存整份快照）。**Git LFS** 用「指针文件 + 外部对象存储」替代：仓库中只保留几十字节的指针，真实内容存于 LFS 服务器，检出时按需下载。

```bash
git lfs install
git lfs track "*.psd"
git add .gitattributes
git add design.psd
git commit -m "chore: track PSD via LFS"
```

---

## 4. 代码实现：手动构造 Git 对象

下面的脚本用底层命令，直观展示「对象 = 内容哈希」这一不变量。

```bash
#!/usr/bin/env bash
# 演示：我手写一个 blob/tree/commit，观察哈希如何由内容唯一决定
set -e
rm -rf /tmp/gitlab && mkdir /tmp/gitlab && cd /tmp/gitlab
git init -q

echo "hello solknow" > a.txt

# 1) 写入 blob，得到其哈希
BLOB=$(git hash-object -w a.txt)
echo "blob   = $BLOB"

# 2) 手工构造 index 并生成 tree
git update-index --add --cacheinfo 100644 "$BLOB" a.txt
TREE=$(git write-tree)
echo "tree   = $TREE"

# 3) 生成 commit 对象
COMMIT=$(echo "first commit" | git commit-tree "$TREE")
echo "commit = $COMMIT"

# 4) 用底层命令观察对象类型与内容
git cat-file -t "$BLOB"     # 期望输出: blob
git cat-file -p "$COMMIT"    # 打印 commit 的 tree/parent/author
```

对应的 Python 版：手工计算 `blob` 的 SHA-1，验证与 Git 一致。

```python
import hashlib

def git_blob_hash(content: bytes) -> str:
    """复现 Git 的 blob 哈希：对 'blob <len>\\0' + content 求 SHA-1。"""
    header = f"blob {len(content)}\0".encode()
    return hashlib.sha1(header + content).hexdigest()

if __name__ == "__main__":
    data = b"hello solknow\n"
    print(git_blob_hash(data))  # 与 `git hash-object a.txt` 输出一致
```

<KnowledgeCard type="tip" title="技巧">

想验证「Git 存的是快照而非差异」，可对同一文件连续提交两次微小改动，然后用 `git cat-file -p <tree>` 观察两次的 tree；再对**未改动**的其它文件重复查看，会发现其 blob 哈希完全不变——即内容寻址带来的自动去重。

</KnowledgeCard>

---

## 5. 教材化例题与解析

### 例题 1：三区状态判定
**题目**：某仓库执行了 `git add a.txt` 后又修改了 `a.txt`。此时 `git status` 会如何显示 `a.txt`？`git diff` 与 `git diff --staged` 各会显示什么？

<details>
<summary>Check Solution</summary>

`a.txt` 会**同时出现在两个区块**：既在「Changes to be committed」（暂存了旧的 add 内容），又在「Changes not staged for commit」（工作区又有新改动）。

- `git diff`（工作区 vs 暂存区）：显示「add 之后新做的那次修改」。
- `git diff --staged`（暂存区 vs HEAD）：显示「add 时记录的内容」。

要点：暂存区是一个**独立快照**，`add` 之后再改文件，二者内容不同，因此两个区各有差异。

</details>

### 例题 2：撤销一次已提交的更改
**题目**：你不小心提交了提交 `C3`（含敏感调试代码），但 `C3` **已推送到远程共享分支**。应该用 `reset` 还是 `revert`？给出命令并说明提交图变化。

<details>
<summary>Check Solution</summary>

应使用 **`git revert`**（而非 `reset`），因为 `reset` 会**重写已共享的历史**，强制他人 rebase，破坏协作。

```bash
git revert C3      # 生成新提交 C4，其内容为 C3 的反向补丁
git push
```

提交图变化：`... -> C3 -> C4`，历史线性向前，`C3` 仍在图中但被 `C4` 抵消。这满足「已推送历史只追加、不改写」的协作者不变量。

</details>

### 例题 3：从 reflog 抢救分支
**题目**：你误执行 `git reset --hard HEAD~3`，丢失了最近 3 个提交，且尚未推送。请给出恢复步骤并解释为何能恢复。

<details>
<summary>Check Solution</summary>

```bash
git reflog                 # 找到 reset 之前的 HEAD，如 HEAD@{1}
git reset --hard HEAD@{1}  # 或 git reset --hard <丢失的commit哈希>
```

**原理**：`reset --hard` 只移动分支引用，**并不删除对象**。被丢弃的 commit 仍以「悬空对象」存在，且 reflog 记录了引用移动前的坐标。只要未超过 GC 保留期（默认 `gc.reflogExpire` 30 天），即可原样找回。

</details>

---

## 6. 练习库 (Exercises)

### 练习 1：证明「分支是轻量引用」
**题目**：用底层命令（不借助 `git branch`）创建一个名为 `dev` 的分支指向当前 HEAD，并说明它与 `git branch dev` 的等价性。

<details>
<summary>Check Solution</summary>

```bash
echo "$(git rev-parse HEAD)" > .git/refs/heads/dev
```

`git branch dev` 做的事本质就是：把 HEAD 指向的 commit 哈希写入 `.git/refs/heads/dev`。因为分支只是一个含 40 字节哈希的文件，所以创建分支是 $O(1)$，这与 SVN 的「复制整个目录」形成鲜明对比。

</details>

### 练习 2：.gitignore 失效排查
**题目**：你在 `.gitignore` 中写了 `*.log`，但 `git status` 仍显示 `build.log`。为什么？如何修复？

<details>
<summary>Check Solution</summary>

原因：`build.log` 已被**跟踪 (tracked)**，`.gitignore` 只影响未被跟踪的文件。修复：

```bash
git rm --cached build.log   # 从索引移除但保留本地文件
git commit -m "chore: stop tracking build.log"
```

之后 `.gitignore` 的 `*.log` 才会对新的 `build.log` 生效。

</details>

### 练习 3：Merkle 完整性验证
**题目**：给定根 tree 哈希 $H_{root}$，主管道要传输一个有 $m$ 个文件的子目录。证明：接收方只要比对子树根哈希，即可在不重传全部 $m$ 个文件的前提下定位差异区域。

<details>
<summary>Check Solution</summary>

设子目录对应子树 $T$，其根哈希为 $H_T$。由于哈希由子树全部内容决定（$H_T = \text{SHA1}(\text{拼接各子项哈希})$），比较 $H_T$ 与期望值即可判断该子目录是否**整体一致**：若相等，则 $m$ 个文件全部一致并跳过；若不等，则递归下降到不匹配的子节点，只需 $O(\log m)$ 层即可定位到具体文件。这正是 Git 传输（`fetch`/`push` pack）与区块链轻客户端的共同原理。

</details>
