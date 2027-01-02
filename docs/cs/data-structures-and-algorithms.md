---
title: 数据结构与算法教程
description: 系统讲解复杂度分析、线性结构、树与图、排序查找、四大算法设计范式与字符串匹配，含 C++/Python 可运行代码与典型例题
---

# 数据结构与算法教程

> **教材化导言**：本教程面向已掌握一门编程语言（C++ 或 Python）的读者，梳理数据结构与算法课程的主干：复杂度分析、线性结构、树、图、排序与查找、分治/贪心/回溯/动态规划四大范式以及字符串匹配基础。学习目标有三：能对给定算法做严谨的渐近与均摊分析；能根据数据规模和操作特征选择合适结构并说清时间空间权衡；能独立实现常见模板并定位边界错误。前置知识：C++ 基础（指针、结构体、STL）或 Python 基础（列表、字典、类），以及求和与对数运算。

<KnowledgeCard type="info" title="核心定义">

**数据结构**是数据元素之间存在的一种或多种特定关系的集合，回答“数据如何组织”；**算法**是解决特定问题的有限指令序列，回答“数据如何加工”。同一问题在不同结构上的最优策略可能截然不同：查找最小值在无序数组上是 $O(n)$，在堆上只需 $O(1)$。评价二者的统一尺度是**渐近复杂度**，即当输入规模 $n \to \infty$ 时时间或空间资源的增长阶。

</KnowledgeCard>

---

## 1. 复杂度分析

### 1.1 渐近记号与增长阶

设 $f(n)$ 为算法执行的元操作次数，$g(n)$ 为参照函数，三种渐近记号定义为：

$$O(g(n)) = \{\, f(n) \mid \exists\, c > 0,\ n_0 > 0,\ \forall n \ge n_0:\ 0 \le f(n) \le c\,g(n) \,\}$$

$$\Omega(g(n)) = \{\, f(n) \mid \exists\, c > 0,\ n_0 > 0,\ \forall n \ge n_0:\ 0 \le c\,g(n) \le f(n) \,\}$$

$$\Theta(g(n)) = O(g(n)) \cap \Omega(g(n))$$

直观地说，$O$ 是上界（最坏情况承诺），$\Omega$ 是下界，$\Theta$ 是紧确界；分析算法通常给出最坏时间复杂度 $T_{\text{worst}}(n)$。

| 增长阶 | 名称 | 典型算法或操作 | $n = 10^5$ 时量级 |
| --- | --- | --- | --- |
| $\Theta(1)$ | 常数阶 | 哈希查找、数组随机访问 | 1 |
| $\Theta(\log n)$ | 对数阶 | 二分查找、平衡树查找 | 约 17 |
| $\Theta(n)$ | 线性阶 | 一次遍历、前缀和 | $10^5$ |
| $\Theta(n \log n)$ | 线性对数阶 | 归并排序、堆排序、快排平均 | 约 $1.7 \times 10^6$ |
| $\Theta(n^2)$ | 平方阶 | 冒泡排序、朴素区间 DP | $10^{10}$ |
| $\Theta(n^3)$ | 立方阶 | Floyd 全源最短路 | $10^{15}$ |
| $\Theta(2^n)$ | 指数阶 | 子集枚举、朴素回溯 | 不可计算 |

### 1.2 计数规则与递归式

非递归代码遵循三条规则：顺序语句取最大阶，嵌套循环代价相乘，只保留最高阶项并忽略常系数。递归代码需列出递归式，再用**主定理 (Master Theorem)** 求解：

$$T(n) = a\,T\!\left(\frac{n}{b}\right) + f(n),\qquad a \ge 1,\ b > 1$$

$$T(n) = \begin{cases} \Theta\!\left(n^{\log_b a}\right), & f(n) = O\!\left(n^{\log_b a - \varepsilon}\right) \\ \Theta\!\left(n^{\log_b a} \log n\right), & f(n) = \Theta\!\left(n^{\log_b a}\right) \\ \Theta\!\left(f(n)\right), & f(n) = \Omega\!\left(n^{\log_b a + \varepsilon}\right) \end{cases}$$

比较 $f(n)$ 与 $n^{\log_b a}$ 的增长阶即可落入三种情形之一：叶子层主导、各层均衡或根层主导。

### 1.3 空间复杂度与均摊分析

空间复杂度只统计输入之外的辅助空间，递归调用栈深度必须计入：归并排序需 $O(n)$ 临时数组，递归版二叉树遍历需 $O(h)$ 栈空间且最坏退化为 $O(n)$。均摊分析研究“一串操作的摊还平均代价”，适合“偶尔很贵、但贵操作不会频繁出现”的结构。势能法为结构定义非负势函数 $\Phi$（初值 0），令第 $i$ 次操作的均摊代价

$$\hat{c}_i = c_i + \Phi_i - \Phi_{i-1} \;\Longrightarrow\; \sum_{i=1}^{m}\hat{c}_i = \sum_{i=1}^{m} c_i + \Phi_m - \Phi_0 \ge \sum_{i=1}^{m} c_i$$

于是只要均摊代价有上界，就得到任意 $m$ 次操作真实总代价的上界。

<KnowledgeCard type="complexity" title="均摊复杂度">

均摊 $O(1)$ 描述的是**操作序列**的摊还平均代价，而非每次操作都严格 $O(1)$：动态数组 `push_back` 扩容瞬间是 $O(n)$，但它至多每翻倍一次才发生，故任意 $m$ 次连续追加的总代价为 $O(m)$。它与“平均复杂度”不同：均摊分析不需要概率假设，结论对每一个操作序列都成立。

</KnowledgeCard>

### 例题 1.1：用主定理分析递归式

**题目**：求解下列递归式的渐近紧界：（1）归并排序 $T(n) = 2T(n/2) + n$；（2）二分查找 $T(n) = T(n/2) + 1$；（3）$T(n) = 4T(n/2) + n$。

<details>
<summary>Check Solution</summary>

**解答**：（1）$a = 2,\ b = 2$，$n^{\log_b a} = n$，且 $f(n) = \Theta(n^{\log_b a})$，命中第二种情形，得 $\Theta(n \log n)$。（2）$a = 1,\ b = 2$，$n^{\log_b a} = 1 = \Theta(f(n))$，得 $\Theta(\log n)$。（3）$a = 4,\ b = 2$，$n^{\log_b a} = n^2$，$f(n) = n = O(n^{2-1})$，命中第一种情形，得 $\Theta(n^2)$，说明“分支多而每层代价小”时总代价由叶子层主导。

</details>

---

## 2. 线性结构

### 2.1 数组与链表

数组在内存中连续存放，支持 $O(1)$ 随机访问；链表用指针把分散节点串联，已知位置时插入删除为 $O(1)$，但失去随机访问能力。

| 操作 / 特性 | 动态数组 | 单链表 | 双向链表 |
| --- | --- | --- | --- |
| 按下标随机访问 | $O(1)$ | $O(n)$ | $O(n)$ |
| 已知位置插入/删除 | $O(n)$ | $O(1)$（需前驱） | $O(1)$ |
| 头部插入/删除 | $O(n)$ | $O(1)$ | $O(1)$ |
| 尾部插入 | 均摊 $O(1)$ | 需尾指针 $O(1)$ | $O(1)$ |
| 额外空间开销 | 可能预留容量 | 每节点一个指针 | 每节点两个指针 |
| 缓存局部性 | 好 | 差 | 差 |

工程取舍：遍历与随机访问为主选数组；频繁在中间插入删除且不按下标访问选链表；C++ 的 `std::vector` 与 `std::list` 正对应两类场景。

### 2.2 栈、队列与双端队列

栈是后进先出 (LIFO) 线性表，队列是先进先出 (FIFO) 线性表。它们的价值在于“用受限接口换取清晰语义”：栈适合括号匹配、表达式求值与中缀转后缀、单调栈求下一个更大元素、DFS 显式模拟；队列适合 BFS 分层遍历、滑动窗口、缓冲区排队；双端队列两端均可操作，是单调队列的基础。用数组模拟队列时，为避免“假溢出”应对下标取模构成**循环队列**，并约定牺牲一个单元区分空与满：空条件 `head == tail`，满条件 `(tail + 1) % cap == head`。

### 2.3 哈希表

哈希表通过 $h: K \to \{0, 1, \dots, m-1\}$ 把关键字映射到槽位，理想查找为 $O(1)$，核心矛盾是**冲突**。两类主流方案：

| 冲突处理 | 做法 | 优点 | 缺点 |
| --- | --- | --- | --- |
| 链地址法 | 每槽挂一条链表（或红黑树） | 装填因子可大于 1，删除简单 | 指针开销，缓存不友好 |
| 开放定址法 | 按探测序列找空槽（线性探测、二次探测、双哈希） | 连续内存，缓存友好 | 装填因子须小于 1，删除需打标记 |

设装填因子 $\alpha = n / m$。链地址法成功查找期望代价为 $\Theta(1 + \alpha/2)$、失败为 $\Theta(1 + \alpha)$；线性探测成功查找期望约为 $\frac{1}{2}\bigl(1 + \frac{1}{1-\alpha}\bigr)$，$\alpha$ 趋近 1 时急剧恶化，因此工程实现通常在 $\alpha$ 超过 0.75 时自动扩容。C++ 的 `std::unordered_map` 采用链地址法并在链表过长时转为红黑树，Python 的 `dict` 采用开放定址法。

---

## 3. 树

### 3.1 二叉树与遍历

高度为 $h$（空树 $h = 0$、单节点 $h = 1$）的二叉树至多 $2^h - 1$ 个节点；$n$ 个节点的二叉树高度至少为 $\lceil \log_2(n+1) \rceil$。深度优先遍历的差异仅在“根”的访问位置：先序为根 → 左 → 右，中序为左 → 根 → 右（BST 的中序序列单调递增，只比较相邻元素即可校验 BST），后序为左 → 右 → 根（适合树形 DP 与释放节点），层序则借助队列逐层访问（可求树的宽度）。先序与中序序列可唯一确定一棵二叉树，而仅有先序与后序不能唯一确定。递归遍历空间为 $O(h)$，可能退化为 $O(n)$，对退化树应使用显式栈。

### 3.2 二叉搜索树与平衡树

**二叉搜索树 (BST)** 满足左子树所有关键字小于根、右子树所有关键字大于根，重要性质是**中序遍历序列单调递增**。查找、插入、删除代价为 $O(h)$，随机数据期望 $O(\log n)$，但按有序序列插入会退化为链，$h = \Theta(n)$。

**AVL 树**要求每个节点的平衡因子（左子树高减右子树高）属于 $\{-1, 0, 1\}$，高度上界为 $1.44 \log_2(n+2)$，插入失衡分 LL、RR（单旋）与 LR、RL（先转成 LL/RR 再单旋），旋转后子树高度恢复，插入至多两次旋转、删除可能需 $O(\log n)$ 次。红黑树五条性质：节点非红即黑；根为黑；叶子（NIL 哨兵）为黑；红节点孩子必为黑；任一节点到其所有后代叶子的路径含相同数目黑节点。由此得高度至多 $2\log_2(n+1)$，且旋转次数摊还为常数，适合频繁修改的场景。

### 3.3 堆与优先队列

堆是完全二叉树，用数组存储：1-based 下标为 $i$ 的节点父节点为 $\lfloor i/2 \rfloor$、孩子为 $2i$ 与 $2i+1$。大根堆满足每个节点不小于其孩子，故堆顶为全局最大元素。**上滤**用于插入，不断与父节点交换，$O(\log n)$；**下滤**用于删除堆顶，末尾元素补位后与较大孩子交换，$O(\log n)$；**建堆**从最后一个非叶节点 $\lfloor n/2 \rfloor$ 逆序下滤，总代价为

$$T(n) = \sum_{d=0}^{h} \frac{n}{2^{d+1}} \cdot O(d) = O\!\left(n \sum_{d \ge 0} \frac{d}{2^{d+1}}\right) = O(n)$$

```cpp
#include <algorithm>
#include <vector>

void sift_down(std::vector<int>& a, int i, int n) {  // 大根堆下滤
    while (true) {
        int l = 2 * i + 1, r = l + 1, best = i;
        if (l < n && a[l] > a[best]) best = l;
        if (r < n && a[r] > a[best]) best = r;
        if (best == i) break;
        std::swap(a[i], a[best]);
        i = best;
    }
}
void heap_sort(std::vector<int>& a) {                  // 堆排序
    int n = static_cast<int>(a.size());
    for (int i = n / 2 - 1; i >= 0; --i) sift_down(a, i, n);  // O(n) 建堆
    for (int i = n - 1; i > 0; --i) {                         // 依次弹出堆顶
        std::swap(a[0], a[i]);
        sift_down(a, 0, i);
    }
}
```

堆的工程价值在于支持“动态集合最值”：查看 $O(1)$、更新 $O(\log n)$，这是静态排序数组做不到的。C++ 的 `std::priority_queue` 默认大根堆，传入 `std::greater<int>` 变为小根堆。

### 3.4 前缀树 Trie

前缀树 Trie 用字符作边、路径表示字符串，节点存放“是否有单词以此结尾”的标记；插入与查询复杂度均为 $O(L)$（$L$ 为串长），与集合中串的个数无关，空间与所有串的公共前缀长度之和成正比，适合前缀查询、词典匹配与 01-Trie 求最大异或对。它与哈希表的区别在于：哈希表擅长精确匹配，Trie 擅长**前缀相关**的查询，并且支持按字典序遍历。

---

## 4. 图

### 4.1 图的存储与遍历

邻接矩阵用 $O(V^2)$ 空间换取 $O(1)$ 查边与 $O(V)$ 的邻居遍历，适合稠密图与 Floyd；邻接表空间 $O(V + E)$、遍历邻居 $O(\deg u)$，是稀疏图与最短路算法的默认选择，无向图的每条边需存两次；链式前向星用连续数组存边，兼具邻接表的空间优势与更好的缓存局部性。**BFS** 用队列逐层扩散，每点每边各访问一次，复杂度 $O(V + E)$，在无权图中首次到达节点的层数即最短路径长度。**DFS** 用递归或显式栈，同样 $O(V + E)$，核心产物是搜索树与进出时间戳，用于连通分量、拓扑排序、割点桥与强连通分量。

### 4.2 最短路算法

| 算法 | 用途 | 边权要求 | 时间复杂度 | 备注 |
| --- | --- | --- | --- | --- |
| BFS | 单源最短路 | 无权或边权为 1 | $O(V + E)$ | 层数即距离 |
| Dijkstra（堆优化） | 单源最短路 | 非负 | $O((V+E)\log V)$ | 稀疏图首选，朴素实现 $O(V^2)$ |
| Bellman-Ford | 单源最短路、判负环 | 可为负，无负环 | $O(VE)$ | 松弛 $V - 1$ 轮 |
| Floyd-Warshall | 全源最短路 | 可为负，无负环 | $O(V^3)$ | 三重循环、常数小 |

**Dijkstra 正确性（贪心加归纳）**：每次从未确定节点中选出 `dist` 最小者 $u$，其 `dist` 已为最终值；否则存在更短路径，该路径上第一个未确定节点 $x$ 的 `dist` 会小于 $u$ 的 `dist`，与极小性矛盾。论证要求边权非负，以保证延长路径不会使距离变小。

```cpp
#include <bits/stdc++.h>
using namespace std;
const long long INF = (1LL << 62);

int main() {
    int n = 5;
    vector<vector<pair<int, int>>> g(n + 1);
    g[1] = {{2, 2}, {3, 5}};  g[2] = {{3, 1}, {4, 4}};
    g[3] = {{4, 2}};          g[4] = {{5, 3}};
    vector<long long> dist(n + 1, INF);
    vector<char> used(n + 1, 0);
    priority_queue<pair<long long, int>,
                   vector<pair<long long, int>>, greater<>> pq;
    dist[1] = 0;                              // 源点 1
    pq.push({0, 1});
    while (!pq.empty()) {
        auto [d, u] = pq.top(); pq.pop();
        if (used[u]) continue;                // 过期条目直接丢弃
        used[u] = 1;
        for (auto [v, w] : g[u])
            if (dist[v] > d + w) {
                dist[v] = d + w;
                pq.push({dist[v], v});
            }
    }
    for (int i = 1; i <= n; ++i) cout << dist[i] << " \n"[i == n];
    return 0;  // 输出: 0 2 3 5 8
}
```

### 4.3 最小生成树与拓扑排序

生成树是连通无向图含全部顶点的极小连通子图，恰有 $V - 1$ 条边；最小生成树 (MST) 是边权和最小的生成树。两种算法都依赖**切分性质**：任意将顶点分成两部的切分，跨越切分的最小边必属于某棵 MST。**Kruskal** 把边按权升序排序，用并查集判断两端点是否已连通，复杂度 $O(E \log E)$；**Prim** 从任一顶点出发，每次用优先队列取连接“已选”与“未选”集合的最小边，堆优化 $O(E \log V)$、朴素实现 $O(V^2)$。稀疏图选 Kruskal，稠密图选 Prim。

**拓扑排序**把有向无环图 (DAG) 的顶点排成序列，使每条边 $u \to v$ 中 $u$ 都排在 $v$ 前。Kahn 算法反复取入度为 0 的点入队并删除其出边，若输出顶点数小于 $V$ 则图中有环；DFS 法按完成时间逆序输出。二者均为 $O(V + E)$，用于课程先修、构建依赖与 DAG 上的动态规划。

### 4.4 并查集

并查集维护若干不相交集合，用有根树表示集合、根为代表元，支持合并与查询代表。**路径压缩**在查询时把路径上节点直接挂到根上；**按大小合并**总是把小树挂到大树上。两者同时使用后，单次操作均摊复杂度为 $O(\alpha(n))$，其中 $\alpha$ 为反阿克曼函数，任何实际输入下不超过 4，可视为常数。

```cpp
struct DSU {
    std::vector<int> fa, sz;
    explicit DSU(int n) : fa(n + 1), sz(n + 1, 1) {
        for (int i = 0; i <= n; ++i) fa[i] = i;
    }
    int find(int x) { return fa[x] == x ? x : fa[x] = find(fa[x]); }
    bool unite(int a, int b) {
        a = find(a), b = find(b);
        if (a == b) return false;
        if (sz[a] < sz[b]) std::swap(a, b);
        fa[b] = a, sz[a] += sz[b];
        return true;
    }
};
```

### 例题 4.1：Dijkstra 手算过程

**题目**：对 4.2 节代码中的图（边 $(1,2,2)$、$(1,3,5)$、$(2,3,1)$、$(2,4,4)$、$(3,4,2)$、$(4,5,3)$），以 1 为源点写出堆优化 Dijkstra 的逐步松弛过程。

<details>
<summary>Check Solution</summary>

**解答**：初始 `dist = [0, ∞, ∞, ∞, ∞]`，堆含 `(0, 1)`。第 1 步弹出 `(0, 1)`，松弛得 `dist[2] = 2`、`dist[3] = 5`；第 2 步弹出 `(2, 2)`，边 $(2,3)$ 使 `dist[3] = 3`、边 $(2,4)$ 使 `dist[4] = 6`；第 3 步弹出 `(3, 3)`，边 $(3,4)$ 使 `dist[4] = 5`；第 4 步弹出 `(5, 3)` 时节点 3 已确定，属过期条目直接跳过，再弹出 `(5, 4)` 松弛边 $(4,5)$ 得 `dist[5] = 8`；剩余 `(6, 4)`、`(8, 5)` 依次弹出后结束，最终 `dist = [0, 2, 3, 5, 8]`。可见同一节点可能多次入堆，堆规模可达 $O(E)$，这是复杂度中 $\log$ 项乘以 $E$ 的来源。

</details>

---

## 5. 排序与查找

### 5.1 比较排序算法对比

| 算法 | 最好 | 平均 | 最坏 | 额外空间 | 稳定性 | 特点 |
| --- | --- | --- | --- | --- | --- | --- |
| 插入排序 | $O(n)$ | $O(n^2)$ | $O(n^2)$ | $O(1)$ | 稳定 | 小规模、基本有序时极快 |
| 选择排序 | $O(n^2)$ | $O(n^2)$ | $O(n^2)$ | $O(1)$ | 不稳定 | 交换次数最少 |
| 归并排序 | $O(n \log n)$ | $O(n \log n)$ | $O(n \log n)$ | $O(n)$ | 稳定 | 外排序、链表排序 |
| 快速排序 | $O(n \log n)$ | $O(n \log n)$ | $O(n^2)$ | $O(\log n)$ | 不稳定 | 常数最小，随机化防退化 |
| 堆排序 | $O(n \log n)$ | $O(n \log n)$ | $O(n \log n)$ | $O(1)$ | 不稳定 | 最坏保证、原地排序 |

**比较排序下界**：任何比较排序的决策树至少有 $n!$ 个叶子，而高度为 $h$ 的二叉树叶子至多 $2^h$，故 $2^h \ge n! \implies h \ge \log_2(n!) = \Omega(n \log n)$。因此 $O(n \log n)$ 是比较排序的渐近最优界，想突破必须利用关键字的整数结构：计数排序统计值域后回填，$O(n + k)$ 且稳定；基数排序按位做稳定计数排序，$O(d(n+k))$；桶排序把数据分桶后各自排序再拼接，依赖数据近似均匀分布。

### 5.2 二分查找与二分答案

二分查找的前提是**单调性**：存在谓词 $P(x)$ 在区间上“先假后真”，要找到第一个满足 $P$ 的位置。推荐统一使用半开区间 $[lo, hi)$ 并以循环不变量保证正确性：

```python
def lower_bound(a, x):
    """返回首个 >= x 的下标；不存在则返回 len(a)"""
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] >= x:
            hi = mid          # 答案在 [lo, mid] 中
        else:
            lo = mid + 1      # 答案在 [mid+1, hi) 中
    return lo
```

当答案本身是数值、而判断“某个数值是否可行”比直接求解更容易时，可对答案二分：确定答案的单调范围，再对判定函数二分，总复杂度 $O(\log(\text{值域}) \cdot T_{\text{check}})$。

---

## 6. 算法设计范式

### 6.1 分治

分治把问题拆成规模更小的同类子问题，分别求解后合并，三步为分 (Divide)、治 (Conquer)、合 (Combine)，适用条件是子问题独立且合并高效。典型例子：归并排序（合并 $O(n)$）、快速幂、逆序对计数、最大子段和的分治求法、大整数乘法。分治的递归式通常可用主定理直接给出复杂度，例如归并排序 $T(n) = 2T(n/2) + O(n)$ 得 $\Theta(n \log n)$，快速幂对应 $T(n) = T(n/2) + O(1)$ 得 $\Theta(\log n)$。

### 6.2 贪心

贪心在每步选择当前局部最优且**不回退**，难点不在代码而在证明，常用**交换论证**（把任意最优解逐步改造为贪心解且不劣）与**数学归纳**。贪心失效的经典反例是硬币找零：面值 $\{1, 3, 4\}$ 凑 6，贪心取 $4 + 1 + 1$ 共 3 枚，而最优为 $3 + 3$ 共 2 枚。正确贪心需满足贪心选择性质与最优子结构，典型代表有区间调度（按右端点排序）、哈夫曼编码（合并最小两堆）、最小生成树与部分背包（按性价比排序）。

### 6.3 回溯

回溯在决策树上做深度优先搜索，到达叶节点得到一个候选解，一旦发现当前部分解不可能扩展为合法解就**剪枝**并撤销选择，“做选择 → 递归 → 撤销选择”是统一模板，回溯与剪枝共同决定实际运行时间。

```python
def solve_n_queens(n: int) -> int:
    count, col = 0, [False] * n
    diag1 = [False] * (2 * n - 1)   # r + c
    diag2 = [False] * (2 * n - 1)   # r - c + n - 1

    def dfs(r: int) -> None:
        nonlocal count
        if r == n:
            count += 1
            return
        for c in range(n):
            if col[c] or diag1[r + c] or diag2[r - c + n - 1]:
                continue
            col[c] = diag1[r + c] = diag2[r - c + n - 1] = True
            dfs(r + 1)
            col[c] = diag1[r + c] = diag2[r - c + n - 1] = False

    dfs(0)
    return count

print(solve_n_queens(8))  # 92
```
三个布尔数组把冲突判定降为 $O(1)$，剪枝后的实际搜索节点数远小于 $n^n$，因此 $n = 8$ 可立即出解。

### 6.4 动态规划

动态规划把问题拆成**相互重叠**的子问题并用表格保存最优值，使用前提是**最优子结构**（全局最优由子问题最优组合）与**无后效性**（当前决策只依赖状态，与到达路径无关）。四步建模：定义状态、写转移方程、确定初始条件与边界、确定计算顺序与最终答案。以 0/1 背包为例，状态 $f[i][j]$ 表示前 $i$ 件物品、容量 $j$ 时的最大价值，转移方程为

$$f[i][j] = \max\bigl(f[i-1][j],\ f[i-1][j - w_i] + v_i\bigr),\qquad f[0][j] = 0$$

滚动掉第一维后，容量维必须**逆序枚举**，否则同一件物品会被重复选取：

```cpp
#include <bits/stdc++.h>
using namespace std;
int main() {
    int n = 4, W = 8;
    vector<int> w = {0, 3, 4, 5, 2}, v = {0, 4, 5, 8, 3};
    vector<int> f(W + 1, 0);
    for (int i = 1; i <= n; ++i)
        for (int j = W; j >= w[i]; --j)          // 逆序保证 0/1 语义
            f[j] = max(f[j], f[j - w[i]] + v[i]);
    cout << f[W] << '\n';                        // 输出 12，选物品 1 与 3
}
```

复杂度为 $O(nW)$，是**伪多项式**复杂度：它依赖容量 $W$ 的数值大小，当 $W$ 以二进制给出时并非多项式时间。此外还有区间 DP、树形 DP、状压 DP、数位 DP 等状态设计，要点都是“让状态完整描述子问题”。

### 6.5 数据规模与复杂度权衡

| 输入规模 $n$ | 可接受的复杂度 | 典型做法 |
| --- | --- | --- |
| $n \le 20$ | $O(2^n)$、$O(n!)$ | 状压枚举、暴力回溯 |
| $n \le 10^2$ | $O(n^3)$ | Floyd、区间 DP、朴素回溯 |
| $n \le 10^3$ | $O(n^2)$ | 线性 DP、朴素最短路 |
| $n \le 10^5$ | $O(n \log n)$ | 排序、二分、堆、树状数组、哈希 |
| $n \le 10^7$ | $O(n)$ | 一次扫描、前缀和、双指针 |
| $n \le 10^9$ | $O(\log n)$、$O(\sqrt n)$ | 二分答案、快速幂 |

经验法则：以每秒约 $10^8$ 次基本运算估算时间上限，先由数据规模反推复杂度上限，再在表中挑选算法；若多种解法复杂度都够用，优先选实现最简单、最不易出错的那个。

### 例题 6.1：0/1 背包状态转移手算

**题目**：物品 $(w_i, v_i)$ 依次为 $(3,4)$、$(4,5)$、$(5,8)$、$(2,3)$，背包容量 8，写出逆序一维 DP 的最终数组并验证答案。

<details>
<summary>Check Solution</summary>

**解答**：逐件物品更新 `f[0..8]`。物品 1 $(3,4)$ 后为 `[0,0,0,4,4,4,4,4,4]`；物品 2 $(4,5)$ 后为 `[0,0,0,4,5,5,5,9,9]`（如 $j=8$ 时 $\max(4, 4+5) = 9$）；物品 3 $(5,8)$ 后为 `[0,0,0,4,5,8,8,9,12]`（$j=8$ 时 $\max(9, 4+8) = 12$）；物品 4 $(2,3)$ 后 `f[8]` 仍为 12（$f[6]+3 = 11$）。最终答案 12，对应选物品 1 与 3，总重 $3 + 5 = 8$。若容量维写成升序，物品 3 会被重复选取（`f[8]` 可达 16），即误求成了完全背包。

</details>

---

## 7. 字符串基础

### 7.1 字符串哈希

把字符串看作多项式，取基数 $b$ 与模数 $M$，定义 $H(s) = \sum_{i=1}^{n} s_i\, b^{\,i-1} \bmod M$。预处理前缀哈希 $h[i] = (h[i-1] \cdot b + s_i) \bmod M$ 与幂次 $p[i] = b^i \bmod M$，即可在 $O(1)$ 内取出任意子串哈希：

$$H(l, r) = \bigl(h[r] - h[l-1] \cdot p[r-l+1]\bigr) \bmod M$$

工程上 $b$ 取大于字符集的大质数（如 131、13331），$M$ 取大质数（如 $10^9 + 7$、$10^9 + 9$），并用双哈希或 64 位自然溢出降低碰撞概率：单哈希的碰撞概率约为 $n^2 / M$，双哈希降至约 $(n^2/M_1)(n^2/M_2)$，代价仅是时间与空间常数翻倍。哈希适合判相等、求最长回文、二分求最长公共前缀；若需要严格最坏保证，应改用 KMP 或后缀结构。

### 7.2 KMP 算法与前缀函数

朴素匹配失配后把模式串右移一位重试，最坏 $O(nm)$。KMP 预处理模式串的**前缀函数** $\pi[i]$，即最长真前缀等于真后缀的长度：

$$\pi[i] = \max\{\, k < i+1 \mid s[0..k-1] = s[i-k+1..i] \,\}$$

匹配时失配就令模式串指针回退到 $\pi[j-1]$，主串指针不回退，总复杂度 $O(n + m)$。

```cpp
#include <bits/stdc++.h>
using namespace std;
vector<int> prefix_function(const string& s) {
    int n = static_cast<int>(s.size());
    vector<int> pi(n, 0);
    for (int i = 1; i < n; ++i) {
        int j = pi[i - 1];
        while (j > 0 && s[i] != s[j]) j = pi[j - 1];  // 沿失配链回退
        if (s[i] == s[j]) ++j;
        pi[i] = j;
    }
    return pi;
}

int main() {
    for (int x : prefix_function("abababc")) cout << x << ' ';
    cout << '\n';  // 输出: 0 0 1 2 3 4 0
    return 0;
}
```

复杂度证明：外层 $i$ 每次加 1，内层 `j` 每次回退至少减 1，而 `j` 的总增量不超过 $i$ 的总增量，故内层总回退次数为 $O(n)$。

---

## 8. 综合练习

### 练习

**练习 8.1（两数之和与三数之和）**：给定数组与目标值，求两数之和等于目标的方案。若允许排序，是否有 $O(n \log n)$ 的确定性算法？三数之和能否做到 $O(n^2)$？

<details>
<summary>Check Solution</summary>

**解答**：两数之和可排序后用相向双指针（和大于目标则右指针左移，小于则左指针右移），扫描 $O(n)$、排序 $O(n \log n)$；也可用哈希表一遍扫描，期望 $O(n)$。三数之和先排序，固定最小元素 $a[i]$，对后缀做双指针求两数之和为 $-a[i]$，总代价 $O(n^2)$，注意跳过相邻重复元素以去重。可见“哈希换时间”与“排序换有序性”是数组求和的两种主要权衡。

</details>

**练习 8.2（合并 $k$ 个有序链表）**：有 $k$ 条升序链表共 $N$ 个节点，合并为一条升序链表，比较“逐一合并”与“优先队列合并”的复杂度。

<details>
<summary>Check Solution</summary>

**解答**：逐一合并时第 $i$ 次合并代价为 $O(i \cdot N/k)$，总计 $O(Nk)$，$k$ 大时退化为平方级。优先队列合并把小根堆用于 $k$ 个当前头节点，每次弹最小值接到结果尾部并把该链表下一节点入堆，共 $N$ 次出入堆，总代价 $O(N \log k)$、空间 $O(k)$。两两配对的分治合并每轮总代价 $O(N)$、共 $\log k$ 轮，同样是 $O(N \log k)$ 且无需优先队列，实现更简单。

</details>

**练习 8.3（最长上升子序列）**：求序列的最长严格上升子序列长度，分别给出 $O(n^2)$ 与 $O(n \log n)$ 算法。

<details>
<summary>Check Solution</summary>

**解答**：朴素 DP 设 $f[i]$ 为以 $a[i]$ 结尾的长度，则 $f[i] = 1 + \max_{j < i,\ a[j] < a[i]} f[j]$，答案取最大值，复杂度 $O(n^2)$。贪心加二分：维护数组 `d`，`d[len]` 表示长度为 `len` 的上升子序列的最小结尾值，`d` 严格递增；处理 $a[i]$ 时用 `lower_bound` 找到第一个不小于 $a[i]$ 的位置并覆盖，不存在则追加到末尾。每个元素一次二分，复杂度 $O(n \log n)$、空间 $O(n)$。该算法只保证长度正确，若需输出方案还应记录前驱下标回溯构造。

</details>

**练习 8.4（LRU 缓存）**：设计一个 `LRUCache`，`get(key)` 返回缓存值（不存在返回 `-1`），`put(key, value)` 写入或更新缓存；当容量已满时淘汰最久未使用的项。要求 `get` 与 `put` 均为 $O(1)$ 平均复杂度。

<details>
<summary>Check Solution</summary>

**解答**：核心是「哈希表 + 双向链表」。哈希表把 `key` 映射到链表节点，做到 $O(1)$ 查找；双向链表按「最近使用 → 最久未使用」排序，头部是最近访问、尾部是最久未使用。`get` 命中时把节点移到头部；`put` 时若已存在则更新值并移到头部，否则在头部插入新节点，容量超限则删除尾部节点并从哈希表移除。

```python
class Node:
    def __init__(self, k=0, v=0):
        self.k, self.v, self.prev, self.next = k, v, None, None

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.map = {}
        self.head, self.tail = Node(), Node()      # 哨兵头尾
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _insert_front(self, node):
        node.next, node.prev = self.head.next, self.head
        self.head.next.prev = self.head.next = node

    def get(self, key: int) -> int:
        if key not in self.map:
            return -1
        node = self.map[key]
        self._remove(node); self._insert_front(node)
        return node.v

    def put(self, key: int, value: int) -> None:
        if key in self.map:
            self.map[key].v = value
            node = self.map[key]
            self._remove(node); self._insert_front(node)
            return
        node = Node(key, value)
        self.map[key] = node
        self._insert_front(node)
        if len(self.map) > self.cap:
            old = self.tail.prev
            self._remove(old); del self.map[old.k]
```

哨兵头尾节点消除「删除首尾」的特判，是链表题目的惯用手法；`_remove` 与 `_insert_front` 均只改动常数个指针，因此整体 $O(1)$。实际工程中 Python 有 `collections.OrderedDict` 可一行实现同样语义，但手写版本揭示了 LRU 的底层机制。

</details>

**练习 8.5（二分查找边界）**：给定升序数组 `nums` 与目标值 `target`，返回 `target` 第一次与最后一次出现的下标；若不存在返回 `[-1, -1]`。要求 $O(\log n)$。

<details>
<summary>Check Solution</summary>

**解答**：分别求「第一个不小于 `target` 的位置」（lower_bound）与「第一个大于 `target` 的位置」（upper_bound），后者减一即最后出现位置。两次二分各 $O(\log n)$。

```python
def search_range(nums, target):
    def lower_bound(x):
        lo, hi = 0, len(nums)
        while lo < hi:                       # 左闭右开 [lo, hi)
            mid = (lo + hi) // 2
            if nums[mid] < x: lo = mid + 1
            else: hi = mid
        return lo

    def upper_bound(x):
        lo, hi = 0, len(nums)
        while lo < hi:
            mid = (lo + hi) // 2
            if nums[mid] <= x: lo = mid + 1
            else: hi = mid
        return lo

    left = lower_bound(target)
    if left == len(nums) or nums[left] != target:
        return [-1, -1]
    return [left, upper_bound(target) - 1]

print(search_range([5, 7, 7, 8, 8, 10], 8))   # [3, 4]
print(search_range([5, 7, 7, 8, 8, 10], 6))   # [-1, -1]
```

要点：左闭右开区间 `[lo, hi)` 配合 `hi = mid`、`lo = mid + 1` 保证不陷入死循环，且 `lo` 始终是「第一个满足条件的位置」。`lower_bound` 与 `upper_bound` 的差异只在 `<=` 与 `<`：前者找第一个 $\ge x$，后者找第一个 $> x$。判断「未找到」要同时验证越界与值不等，二者缺一不可。

</details>


