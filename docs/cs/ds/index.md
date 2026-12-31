---
title: 数据结构（理论篇）
description: 以 ADT 形式化定义、不变量与操作契约为核心的数据结构理论导览，并对接算法竞赛实战篇
---

# 数据结构（理论篇）：ADT、不变量与复杂度契约

> **教材化导言**：数据结构是一门关于“**如何用受限的表示高效支撑抽象操作**”的学科。理论篇不追求刷题模板，而是先用**抽象数据类型 (ADT)** 给出“集合 + 操作 + 公理”的形式化定义，再分析其**不变量 (invariant)** 与**操作契约 (contract)**，最后推导复杂度下界。前置知识：基础算法复杂度分析与基本离散数学。实战训练请移步下方的竞赛实战篇。

<KnowledgeCard type="info" title="体系化标准">

本页采用 **ADT 三要素**（数据集合 $S$、操作集合 $O$、公理/不变量 $I$）作为统一分析框架，并遵循 **契约式设计 (Design by Contract)**：每个操作明确给出前置条件、后置条件与复杂度承诺。所有复杂度结论均给出推导或引用经典下界定理。

</KnowledgeCard>

---

## 理论篇与实战篇的分工

同一主题在站内存在两条线：本页（`/docs/cs/ds/`）讲**为什么这样设计、不变量是什么、复杂度为何如此**；算法竞赛板块（`/docs/ds/`）讲**怎么在赛场上写出来、如何卡常与调试**。建议先读理论建立心智模型，再用实战代码固化模板。

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><BookOpen class="solknow-icon" /> 理论主线（本页）</h3>
    <p>ADT 公理化定义、平衡不变量证明、下界与均摊分析。</p>
    <ul>
      <li><a href="../../ds/index">数据结构实战总览</a></li>
      <li><a href="../../ds/stl/index">STL 概览与容器选型</a></li>
      <li><a href="../../ds/persistent-structure">可持久化结构：路径复制</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Terminal class="solknow-icon" /> 实战主线（竞赛板块）</h3>
    <p>可直接落地的模板、常数优化与对拍技巧。</p>
    <ul>
      <li><a href="../../ds/segtree">线段树 (Segment Tree)</a></li>
      <li><a href="../../ds/fenwick">树状数组 (Fenwick Tree)</a></li>
      <li><a href="../../ds/balanced-tree">平衡树 (Balanced Tree)</a></li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Layers class="solknow-icon" /> 关联实战页面（一）</h3>
    <ul>
      <li><a href="../../ds/heap">堆与优先队列</a></li>
      <li><a href="../../ds/monotonic">单调栈与单调队列</a></li>
      <li><a href="../../ds/trie">字典树 (Trie)</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Layers class="solknow-icon" /> 关联实战页面（二）</h3>
    <ul>
      <li><a href="../../ds/dsu">并查集 (DSU)</a></li>
      <li><a href="../../ds/st">Sparse Table (ST 表)</a></li>
      <li><a href="../../ds/scanning-line">扫描线技巧</a></li>
    </ul>
  </div>
</div>

---

## 核心维度 (Core Dimensions)

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><LayoutList class="solknow-icon" /> 维度 I：线性结构</h3>
    <p>数组、链表、栈与队列的 ADT 契约、内存布局与均摊复杂度（势能法证明）。</p>
    <ul>
      <li><a href="./linear-structures">线性结构</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><TreeDeciduous class="solknow-icon" /> 维度 II：树与平衡树</h3>
    <p>二叉树遍历、BST 与 AVL / 红黑树 / B 树的平衡不变量与复杂度界，以及堆与并查集。</p>
    <ul>
      <li><a href="./trees">树与平衡树</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Hash class="solknow-icon" /> 维度 III：哈希表</h3>
    <p>散列函数的性质、开放寻址与链地址法、装载因子与均摊分析。</p>
    <ul>
      <li><a href="./hash-tables">哈希表</a></li>
    </ul>
  </div>
</div>

---

## 1. ADT 的形式化定义

<KnowledgeCard type="theorem" title="定义 1.1（抽象数据类型）">

一个 ADT 是一个三元组 $\mathcal{A} = (S, O, I)$：

- $S$：值域（可能为无限的数学集合），元素的**具体表示被隐藏**；
- $O$：操作集合，每个 $op \in O$ 有签名 $op: S \times \text{Args} \to S \times \text{Ret}$；
- $I$：公理与不变量集合，刻画操作之间的代数关系（如 `push` 后 `top` 返回刚入栈元素）。

</KnowledgeCard>

**核心观点**：ADT 与实现分离。栈、队列、优先队列是 ADT；数组、链表、堆是它们的**实现**。同一 ADT 可有多种实现，复杂度权衡不同。

---

## 2. 线性结构

### 2.1 数组与链表

| 维度 | 动态数组 | 单链表 |
| --- | --- | --- |
| 随机访问 | $O(1)$ | $O(n)$ |
| 头部插入 | $O(n)$ | $O(1)$ |
| 尾部插入 | 均摊 $O(1)$ | 需尾指针 $O(1)$ |
| 空间开销 | 可能预留冗余 | 每节点一个指针 |

**数组扩容的均摊分析**：容量按系数 $k$ 增长，$n$ 次 `append` 的总拷贝代价为等比级数 $\sum k^i \approx \frac{k}{k-1}n = O(n)$，均摊到单次为 $O(1)$。

### 2.2 栈与队列的 ADT

- **栈 (Stack)**：LIFO。操作 `push(s, x)`、`pop(s)`、`top(s)`、`isEmpty(s)`。不变量：`pop` 返回最近一次未被弹出的 `push` 值。
- **队列 (Queue)**：FIFO。`enqueue`、`dequeue`。不变量：出队顺序 = 入队顺序。
- **双端队列 (Deque)**：两端均可增删，是栈与队列的超集。

<KnowledgeCard type="tip" title="ADT 到实现的映射">

栈可用数组（尾部为栈顶）或链表（头部为栈顶）实现；队列用**循环数组**或**带头尾指针的链表**。选型依据是访问模式与内存局部性。

</KnowledgeCard>

---

## 3. 树结构的不变量

### 3.1 二叉搜索树 (BST) 的有序不变量

**不变量 $I_{\text{BST}}$**：对任意节点 $u$，其左子树所有键 $< key(u) <$ 右子树所有键。中序遍历必得**严格递增序列**。

- 期望高度 $O(\log n)$（随机插入），最坏 $O(n)$（有序插入退化为链）。

### 3.2 平衡树的不变量族

<KnowledgeCard type="theorem" title="定理 3.1（平衡不变量 ⇒ 对数高度）">

若某 BST 变体满足“任一节点的左右子树高度差有界”或“黑高相等”，则树高为 $O(\log n)$，从而查找/插入/删除为 $O(\log n)$。

</KnowledgeCard>

- **AVL 树**：每个节点两子树高度差 $|\text{bf}| \le 1$。严格平衡，查找快但旋转频繁。
- **红黑树 (RB-Tree)**：颜色不变量——根黑、红节点子必黑、任一节点到其叶子的黑节点数相等。高度 $\le 2\log_2(n+1)$，插入/删除旋转次数为常数级。
- **B 树 / B+ 树**：多路平衡，节点含 $[t-1, 2t-1]$ 个键，所有叶子同层。**B+ 树**把数据全放叶子并用链表串联，是数据库与文件系统索引的工业标准（磁盘页对齐、范围扫描友好）。

<KnowledgeCard type="complexity" title="B 树的空间-高度权衡">

设阶为 $m$，则树高 $h = \Theta(\log_m n)$，每次查找访问 $O(\log_m n)$ 个节点。增大 $m$ 可降低树高（减少磁盘 I/O），代价是节点内线性查找——这也是数据库选“大扇出”的根据。

</KnowledgeCard>

---

## 4. 哈希表

<KnowledgeCard type="info" title="定义 4.1（哈希表）">

给定哈希函数 $h: U \to \{0, \dots, m-1\}$ 与冲突消解策略，哈希表在**均匀哈希假设**下把查找、插入、删除的期望代价降到 $O(1)$。

</KnowledgeCard>

- **负载因子** $\alpha = n/m$。$\alpha$ 越大冲突越多，通常设阈值（如 $2/3$ 或 $1$）触发 `rehash`。
- **冲突消解**：
  - **链地址法**：每个桶挂链表/红黑树；$\alpha$ 可大于 1；删除简单。
  - **开放寻址**：探测序列（线性/二次/双重哈希）在表内找空槽；缓存友好但删除需墓碑标记，且 $\alpha < 1$。

**期望探测次数**（均匀哈希）：成功查找为 $\Theta(\frac{1}{\alpha}\ln\frac{1}{1-\alpha})$（链地址近似），开放寻址成功查找约为 $\frac{1}{\alpha}\ln\frac{1}{1-\alpha}$。当 $\alpha$ 受限为常数时均为 $O(1)$。

<KnowledgeCard type="warning" title="哈希冲突攻击">

若哈希函数可被对手预测（如早期 Java `String.hashCode`），攻击者可构造大量同桶元素使操作退化为 $O(n)$（哈希碰撞 DoS）。防御手段是**随机化种子 (SipHash)**。

</KnowledgeCard>

---

## 5. 堆：完全二叉树与 sift 正确性

<KnowledgeCard type="info" title="定义 5.1（二叉堆不变量）">

二叉堆是一棵**完全二叉树**，且满足堆序：对大根堆，$\forall$ 非根节点 $v$，$key(parent(v)) \ge key(v)$。其数组表示中节点 $i$ 的子为 $2i, 2i+1$，父为 $\lfloor i/2 \rfloor$。

</KnowledgeCard>

**sift-down 的正确性证明**：设除节点 $i$ 外堆序成立。将 $i$ 与较大的子交换后递归。每次交换都保证被提升的子树根满足堆序，且下降路径上不变量保持；当 $i$ 大于两子或到达叶子时终止，此时全树满足堆序。时间复杂度 $O(\log n)$（高度）。

- `build-heap` 自底向上 sift-down 的复杂度为 $O(n)$（而非 $O(n\log n)$）：$\sum_{h} \frac{n}{2^{h+1}} O(h) = O(n)$。

---

## 6. 图结构

<KnowledgeCard type="complexity" title="空间复杂度对比">

设 $n$ 个顶点、$e$ 条边：

| 表示 | 空间 | 判邻接 | 遍历邻居 |
| --- | --- | --- | --- |
| 邻接矩阵 | $O(n^2)$ | $O(1)$ | $O(n)$ |
| 邻接表 | $O(n + e)$ | $O(\deg)$ | $O(\deg)$ |
| 边集 | $O(e)$ | $O(e)$ | — |

</KnowledgeCard>

- **稠密图**（$e = \Theta(n^2)$）用邻接矩阵，判边 $O(1)$ 且实现简单。
- **稀疏图**（$e = O(n)$）用邻接表，空间线性，遍历高效。

---

## 7. 可持久化结构：路径复制

<KnowledgeCard type="theorem" title="定理 7.1（路径复制的复杂度）">

对一棵高度为 $h$ 的树结构，单次修改仅需复制**从根到被修改节点**的路径，生成新版本根，故单次操作的时间与空间为 $O(h)$，且历史版本全部保留。

</KnowledgeCard>

路径复制 (path copying) 是**可持久化线段树/平衡树**的通用范式：不修改旧节点，而是沿路径克隆并重新链接。多版本查询 $O(h)$，常与**主席树**（对值域线段树的可持久化）配合解决区间第 $k$ 小等经典问题。

---

## 8. 教材化例题与解析

### 例题 1：用堆 ADT 实现中位数维护

**题目**：给定数据流，如何用两个堆在 $O(\log n)$ 时间内随时取得中位数？

<details>
<summary>Check Solution</summary>

维护**大根堆 `lo`**（较小一半）与**小根堆 `hi`**（较大一半），不变量：`len(lo)` 与 `len(hi)` 相差不超过 1，且 `max(lo) <= min(hi)`。插入后按需平衡，中位数为堆顶或两堆顶均值。

```cpp
// 核心：插入后，若 lo.top() > hi.top() 则交换；再按大小差平衡
// 查找：奇数个取 lo.top()，偶数个取 (lo.top()+hi.top())/2.0
```

每次插入 $O(\log n)$，空间 $O(n)$。

</details>

### 例题 2：哈希表负载因子的选择

**题目**：为什么开放寻址法要求 $\alpha < 1$ 且通常设得更小？

<details>
<summary>Check Solution</summary>

开放寻址把元素存进表内，若无空槽则探测永不停止，故必须 $\alpha < 1$。随 $\alpha \to 1$，期望探测次数按 $\frac{1}{1-\alpha}$ 发散，性能急剧恶化。工程上常把阈值设在 $0.5 \sim 0.75$，在空间与探测代价间取平衡。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：推导 build-heap 的线性复杂度

**题目**：证明自底向上建堆是 $O(n)$。

<details>
<summary>Check Solution</summary>

高度为 $h$ 的节点数约为 $\lceil n/2^{h+1} \rceil$，对其做 sift-down 代价 $O(h)$。总代价

$$\sum_{h=0}^{\lfloor \log n \rfloor} \frac{n}{2^{h+1}} O(h) = \frac{n}{2} \sum_{h \ge 0} \frac{h}{2^h} = \frac{n}{2} \cdot 2 = O(n)$$

（利用 $\sum_{h\ge0} h/2^h = 2$）。故建堆是线性时间，而非朴素插入的 $O(n\log n)$。

</details>

### 练习 2：BST 退化与平衡的动机

**题目**：给出使 BST 高度达到 $n$ 的插入序列，并说明红黑树如何避免它。

<details>
<summary>Check Solution</summary>

按升序插入 $1, 2, \dots, n$ 会使 BST 退化为右链，高度 $n$。红黑树通过旋转与重染色维持“最长路径不超过最短路径的两倍”，保证高度 $\le 2\log_2(n+1)$，即使有序插入也保持 $O(\log n)$ 操作。

</details>
