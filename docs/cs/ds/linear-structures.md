---
title: 线性结构 (Linear Structures)
description: 数组、链表、栈与队列的 ADT 契约、内存布局与均摊复杂度
---

# 线性结构：ADT 契约、内存布局与均摊复杂度

> **教材化导言**：线性结构是全部数据结构的地基。它把「元素之间只有一条前后相继的次序」这一直觉，形式化为「值域 + 操作集 + 公理/不变量」的**抽象数据类型 (ADT)**，再用**数组**与**链表**两类内存布局去实现。本页回答三个问题：① 线性 ADT 的契约与不变量怎么写；② 同一 ADT 的不同布局在时间、空间与缓存行为上差多少；③ 动态数组扩容、单调队列、跳表等经典结论为何成立（给出势能法与摊还证明）。前置知识：渐进复杂度记号、C/C++ 指针与数组基础。

<KnowledgeCard type="info" title="核心定义">

**线性 ADT** 是一个三元组 $\mathcal{A} = (S, O, I)$：值域 $S$ 是有限元素序列 $\langle a_1, \dots, a_n \rangle$；操作集 $O$ 是带签名的操作；公理集 $I$ 刻画操作间的代数关系与不变量。

**均摊复杂度 (amortized complexity)**：对长度为 $m$ 的操作序列，若总实际代价 $\sum_i c_i \le c \cdot m + O(1)$，则单次操作的均摊代价为 $O(c)$。这是**序列层面**的保证——单次最坏仍可能是 $O(n)$。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Definitions & Proofs)

### 1.1 ADT 三元组：以栈与队列为例

栈与队列共享同一值域 $S = \{ \langle a_1, \dots, a_n \rangle \mid n \ge 0,\ a_i \in E \}$，差别只在「从哪一端操作」：

| ADT | 操作集 $O$ | 关键公理（$I$ 的来源） |
| --- | --- | --- |
| 栈 Stack | `push(s,x)`、`pop(s)`、`top(s)`、`isEmpty(s)` | `top(push(s,x)) = x`；`pop(push(s,x)) = s`；`isEmpty(empty) = true` |
| 队列 Queue | `enqueue(q,x)`、`dequeue(q)`、`front(q)` | `dequeue(enqueue(q,x)) = q`（$q$ 非空）；`front(enqueue(empty,x)) = x` |
| 双端队列 Deque | `push_front/push_back/pop_front/pop_back` | 两端操作互为逆运算，是栈与队列的严格超集 |

**核心观点**：ADT 只规定可见行为，不规定如何存放；数组与链表是**实现**而非 ADT 本身。实现级不变量示例：

- **动态数组**：① $0 \le size \le cap$；② 有效元素连续存放在 `data[0..size)`；③ 容量 $cap$ 恒为 2 的幂（便于掩码取模与倍增）。
- **带哨兵的双向循环链表**：① 空表时哨兵的 `next/prev` 指向自身；② 对任意节点 $u$ 有 `u->next->prev == u` 且 `u->prev->next == u`；③ 表长等于 `size` 字段。

<KnowledgeCard type="theorem" title="命题 1.1（ADT 与实现的分离）">

若实现 $A$ 与 $B$ 都满足同一组公理 $I$，则任何仅通过 $O$ 中操作编写的程序在两者上的可观察结果相同，区别只在于操作代价与空间开销。「用数组还是链表」因此是复杂度与缓存行为的工程权衡，而不是语义问题。

</KnowledgeCard>

### 1.2 两种布局的空间开销对比

设元素值占 $v$ 字节、指针占 $p$ 字节（64 位平台 $p = 8$），元素个数 $n$。

- **双向链表**：每节点 = 值 + 前驱 + 后继，故

$$S_{\text{list}} = n \cdot (v + 2p)$$

  再计入哨兵节点与分配器头部（`malloc` 每次分配附加约 8~16 字节头部并对齐到 16 字节），实际系数更大。单链表为 $n(v+p)$；若要 $O(1)$ 尾插还需维护头尾指针。
- **动态数组**：$S_{\text{arr}} = cap \cdot v$，由容量不变式 $size \le cap \lt 2\,size$ 得 $n v \le S_{\text{arr}} \lt 2 n v$。

取 $v = 4$（`int`）、$p = 8$：

| 布局 | 每元素字节 | 相对元素本体 |
| --- | --- | --- |
| 动态数组（满载 / 最坏） | 4 / 8 | 1.0× / 2.0× |
| 单链表 | 12 | 3.0× |
| 双向链表 | 20 | 5.0× |
| 双向链表（含分配器开销） | ≈ 32 | ≈ 8× |

注意指针的成本是**双向**的：既占空间（每元素 $p$ 字节），又消耗带宽与缓存行（见 2.7 节）；链表在「$n$ 很大、元素很小」时空间劣势最明显。

### 1.3 定理 1.1（容量倍增的动态数组均摊 $O(1)$）

**陈述**：容量在满时按 $cap \leftarrow 2\,cap$ 倍增，则连续 $n$ 次 `append` 的总代价为 $O(n)$，单次均摊 $O(1)$。

**证明（势能法）**：取势函数 $\Phi = 2 \cdot size - cap$。由 $size \le cap \lt 2\,size$（$size > 0$）知 $\Phi \ge 0$，且初态 $(0,0)$ 时 $\Phi_0 = 0$。设均摊代价 $\hat{c}_i = c_i + \Phi_i - \Phi_{i-1}$：

- **不扩容**：$size$ 加 1、$cap$ 不变，$c_i = 1$，$\Delta\Phi = 2$，故 $\hat{c}_i = 3$。
- **扩容**：此时 $size = cap = n_0$，需拷贝 $n_0$ 个元素再写入 1 个，$c_i = n_0 + 1$；操作后 $size' = n_0+1$、$cap' = 2n_0$，于是

$$\Delta\Phi = \bigl(2(n_0+1) - 2n_0\bigr) - \bigl(2n_0 - n_0\bigr) = 2 - n_0, \qquad \hat{c}_i = (n_0 + 1) + (2 - n_0) = 3$$

两种情形的均摊代价都不超过 3，累加得 $\sum_{i=1}^{n} c_i = \sum \hat{c}_i + \Phi_0 - \Phi_n \le 3n$，即总代价 $O(n)$。$\blacksquare$

**边界**：单次 `append` 的最坏代价仍是 $O(n)$（恰逢扩容那一次）。均摊界只适用于序列整体，硬实时场景需增量式搬迁。

### 1.4 倍增 vs 1.5 倍：增长因子 $k$ 的一般分析

容量每次按因子 $k > 1$ 增长时，各次扩容拷贝的容量构成等比级数，总拷贝量

$$\sum_{i \ge 0} c_0 k^{i} \le \frac{k}{k-1}\,n$$

| 增长因子 $k$ | 总拷贝上界 | 均摊拷贝 | 最坏空间浪费 | 工程特点 |
| --- | --- | --- | --- | --- |
| $k = 2$ | $2n$ | 2 | 最高 100% | 容量恒为 2 的幂，可用 `& (cap-1)` 取模；libstdc++ / CPython 采用 |
| $k = 1.5$ | $3n$ | 3 | 最高 50% | 旧块更可能被分配器复用；MSVC `std::vector` 采用 |
| $k = 1 + \varepsilon$ | $\frac{1+\varepsilon}{\varepsilon} n$ | 很大 | 很小 | 均摊退化为 $O(n/\varepsilon)$ |

$k$ 越大拷贝越少但浪费空间越多；$k \to 1$ 时拷贝量发散。因此 $k$ 必须是大于 1 的常数，$1.5 \sim 2$ 是实践甜点。

### 1.5 递归栈帧与尾递归

每次函数调用在运行时栈上压入一帧：实参区、返回地址、调用者保存寄存器备份、局部变量、对齐填充，故递归深度 $d$ 对应栈空间 $\Theta(d)$。`return n * fact(n-1)` 在调用返回后仍要做乘法，无法复用当前帧，深度 $n$ 时可能栈溢出；**尾递归**（递归调用直接作为返回值且不再参与运算）允许编译器把「调用 + 返回」优化为「复用当前帧 + 跳转」（TCO）。C++ 标准**不强制** TCO，工程上建议直接改写为循环：`for (int i = 2; i <= n; ++i) acc *= i;`。

### 1.6 定理 1.2（单调队列求滑动窗口最大值的 $O(n)$ 界）

**问题**：长度 $n$ 的数组 $a$、窗口长度 $k$，输出每个窗口的最大值。

**算法**：双端队列存**下标**，保持两条不变量：① 下标递增且落在窗口 $[i-k+1, i]$ 内；② 对应元素值严格递减，故队首即窗口最大值。新元素 $a[i]$ 到来时，若队尾 $a[j] \le a[i]$，则 $j$ 先于 $i$ 出窗且值不大于 $a[i]$，此后永不可能成为最大值，可安全剔除。

**复杂度证明**：每个下标至多入队一次；出队分「被队尾支配剔除」与「队首过期」两种，而一个下标只能被弹出一次，故出队总次数 $\le$ 入队总次数 $\le n$。因此 `while` 循环的总迭代次数为 $O(n)$，整体时间 $O(n)$，空间 $O(k)$。$\blacksquare$

### 1.7 跳表 (Skip List) 的期望层数

有序链表上建多层索引：每层以概率 $p$ 终止、以 $1-p$ 晋升，层数服从截断几何分布 $\Pr[L = i] = p(1-p)^{i-1}$，故 $\mathbb{E}[L] = \sum_{i \ge 1} i\, p(1-p)^{i-1} = 1/p$（$p = 1/2$ 时每节点平均只多占一层指针）。第 $i$ 层期望节点数 $n(1-p)^{i-1}$，令其为 1 得最高层 $L_{\max} \approx \log_{1/(1-p)} n = O(\log n)$；查找沿「自上而下、自左向右」阶梯前进，每层期望 $1/p$ 步，总期望代价

$$O\!\left(\frac{1}{p}\log_{1/(1-p)} n\right) \xrightarrow{p = 1/2} O(\log n)$$

---

## 2. 数据结构布局、操作与复杂度分析

### 2.1 操作复杂度总表

| 结构（实现） | 随机访问 | 头插/头删 | 尾插/尾删 | 中间删除（已知位置） | 查找 | 空间开销 |
| --- | --- | --- | --- | --- | --- | --- |
| 动态数组 | $O(1)$ | $O(n)$ | 均摊 $O(1)$ | $O(n)$ | $O(n)$（有序 $O(\log n)$） | $[nv, 2nv)$ |
| 单链表 | $O(n)$ | $O(1)$ | 需尾指针 $O(1)$ | $O(1)$（需前驱） | $O(n)$ | $n(v+p)$ |
| 双向链表 + 哨兵 | $O(n)$ | $O(1)$ | $O(1)$ | $O(1)$ | $O(n)$ | $n(v+2p)$ |
| 循环数组队列 | 仅头尾 | 禁止 | $O(1)$ | 禁止 | $O(n)$ | $c \cdot v$ |
| 链式队列 | 仅头尾 | 禁止 | $O(1)$ | 禁止 | $O(n)$ | $n(v+p)$ |
| `std::deque` | $O(1)$ | $O(1)$ | $O(1)$ | $O(n)$ | $O(n)$ | 分段连续，略高于数组 |
| 跳表（期望） | — | $O(\log n)$ | $O(\log n)$ | $O(\log n)$ | $O(\log n)$ | 每节点期望 $1/p$ 层指针 |

### 2.2 数组：地址计算、行 / 列主序与缓存行

一维数组第 $i$ 个元素地址为 $base + i \cdot s$（$s = \text{sizeof}(T)$），一次乘加即得，这是随机访问 $O(1)$ 的来源。**静态 vs 动态**：`T a[N]`（栈 / 静态区）长度编译期固定、无分配器开销、生命周期随作用域，但大数组会撑爆栈；`std::vector<T>`（堆上）长度运行期可变、扩容按 1.3 节倍增摊还，代价是可能预留冗余容量；`std::array<T, N>` 则是静态数组加 STL 接口的零开销封装。

**行主序 vs 列主序**：$R$ 行 $C$ 列的二维数组，行主序（C/C++、NumPy 默认）把 $(i, j)$ 放在 $\text{base} + (i \cdot C + j)\, s$；列主序（Fortran/MATLAB）为 $\text{base} + (j \cdot R + i)\, s$。遍历时必须让**内层循环走连续维度**（行主序下 `j` 在内层），否则每步跨 $C \cdot s$ 字节，可能做到「平均每个元素一次缓存缺失」——矩阵乘法的 i-k-j 循环重排正是为此。

CPU 以 **64 字节缓存行**为搬运单位：一行可容纳 16 个 `int`，顺序遍历时硬件预取器能预测下一步，几乎无停顿。若元素是对象，把字段拆成并行数组（SoA）比数组结构（AoS）更利于向量化与预取。

### 2.3 链表变体：单链表、双向、循环、哨兵、侵入式

- **单链表**：删除节点 $u$ 需其前驱，只能双指针遍历或用「拷贝后继再删后继」的绕道写法（会破坏节点身份）。适合只做头插头删的栈、只做追加的队列。
- **双向链表**：`prev/next` 互逆，使「已知节点指针即可 $O(1)$ 摘链」成立——这是 LRU 等算法能 $O(1)$ 的前提。
- **循环链表**：尾结点 `next` 指向头（或哨兵），只维护 `tail` 即可 $O(1)$ 访问头尾；典型场景为约瑟夫环、轮转调度。
- **哨兵节点 (sentinel / dummy)**：放一个不对应真实元素的节点。空表时其 `next/prev` 指向自己，使「插入空表」「删除唯一元素」与一般情形走同一段代码，消除 `nullptr` 分支；代价是一个节点的固定开销。
- **侵入式链表 (intrusive list)**：把 `prev/next` **直接嵌入元素类型**，不为每个元素额外分配节点。收益：无额外分配、无「节点 → 元素」跳转、同一元素可同时挂在多条链表、生命周期由元素自身管理。代价：元素类型与容器耦合、无法对任意 `T` 开箱即用。Linux 内核 `struct list_head` + `container_of` 是经典实现。
- **`std::list` / `std::forward_list`**：前者每元素一次独立分配（值 + 2 指针 + 分配器开销），插入删除不使其他迭代器失效但遍历是典型指针跳跃；后者为单链表，省一个指针。

### 2.4 LRU 缓存：双向链表 + 哈希表 $O(1)$

**结构**：哈希表 `key → 节点指针` + 双向链表按最近使用排序（头部最新、尾部最旧）；不变量：链表长度 $\le capacity$ 且哈希表键集合与链表节点一一对应。`get` 查表 $O(1)$，命中则摘链插头；`put` 更新键值或新建节点插头，超容量时摘尾并同步删表项。**为何必须双向链表**：摘链要改写前驱的 `next`，单链表需 $O(n)$ 找前驱；哈希表存「指向节点的指针」正好补足定位，全程常数次指针改写即 $O(1)$，空间 $O(capacity)$。

### 2.5 栈：数组实现与链式实现

- **数组实现**：栈顶即 `size-1`，`push` 为尾部追加（配合 1.3 节倍增策略均摊 $O(1)$），`pop/top` 为 $O(1)$。实践中直接用 `std::vector`（`push_back / pop_back / back`）比再包一层 `std::stack` 更透明。
- **链式实现**：栈顶在表头，`push` 为头插 $O(1)$（无扩容拷贝），代价是每元素一个指针与一次分配，且缓存不友好。
- **典型应用**：括号匹配、表达式求值均为 $O(n)$；单调栈（下一个更大元素、柱状图最大矩形）每元素至多进出各一次，$O(n)$。

### 2.6 队列：循环数组取模与双端队列

朴素数组队列出队后整体前移是 $O(n)$。**循环数组 (circular buffer)** 用两个下标避免搬移：`head` 指向队首、`tail` 指向下一个入队位置；入队 `a[tail] = x; tail = (tail + 1) % cap;`，出队 `head = (head + 1) % cap;`；判空 `head == tail`，判满 `(tail + 1) % cap == head`（**牺牲一个槽位**以区分空与满，可用容量 $cap-1$）。当 $cap$ 取 2 的幂时 `% cap` 可换成 `& (cap-1)`，避免除法指令。若不想浪费槽位，可额外维护 `size` 计数（判空 `size == 0`、判满 `size == cap`）。

- **链式队列**：带头尾指针的单链表，入队尾插、出队头删，均为 $O(1)$。
- **双端队列**：两端 $O(1)$ 增删，是栈与队列的超集。`std::deque` 采用「分段连续数组 + 中控指针数组」，两端扩张只需分配新段，同时支持 $O(1)$ 随机访问，局部性明显优于 `std::list`。

### 2.7 缓存友好性：顺序访问 vs 指针跳跃

设一次 DRAM 缺失约 60~100 ns：**数组**每 16 个 `int` 才缺失一次，且顺序步长可被硬件预取；**链表**中 `p = p->next` 的下一地址依赖当前节点内容，形成**指针追逐**，无法预取，节点按分配顺序散落堆上导致几乎每次跳转都命中新缓存行。若每个缺失 80 ns，$10^6$ 个节点遍历就是 ~80 ms，同规模数组通常在毫秒量级。

<KnowledgeCard type="warning" title="「链表 O(1) 插入」不等于「链表更快」">

链表优势只在「频繁在已知位置插入删除、且不快序遍历」时兑现。现代工程倾向于扁平化：有序 `vector` + 二分、开放寻址哈希表、索引数组、对象池分配器（让节点在内存中连续）与 SoA 布局。

</KnowledgeCard>

---

## 3. 代码实现 (Implementation)

单文件程序实现本页四个核心结论：环形队列的判空判满、动态数组的均摊拷贝统计、单调队列求滑动窗口最大值、带哨兵双向链表的指针互逆不变量。

```cpp
#include <cassert>
#include <cstddef>
#include <deque>
#include <iostream>
#include <vector>

// ---------- (1) 定长环形队列：牺牲一个槽位区分判空 / 判满 ----------
template <class T>
class RingQueue {
public:
    explicit RingQueue(std::size_t cap) : buf_(cap + 1), head_(0), tail_(0) {}
    bool empty() const { return head_ == tail_; }
    bool full() const { return (tail_ + 1) % buf_.size() == head_; }

    bool enqueue(const T& x) {
        if (full()) return false;                 // 队满：拒绝写入
        buf_[tail_] = x;
        tail_ = (tail_ + 1) % buf_.size();        // 取模实现"绕回队首"
        return true;
    }
    bool dequeue() {
        if (empty()) return false;
        head_ = (head_ + 1) % buf_.size();
        return true;
    }
    const T& front() const { assert(!empty()); return buf_[head_]; }

private:
    std::vector<T> buf_;   // 实际容量 = 可存元素数 + 1
    std::size_t head_, tail_;
};

// ---------- (2) 动态数组：容量倍增，统计拷贝总量验证均摊 O(1) ----------
template <class T>
class DynArray {
public:
    void push_back(const T& x) {
        if (size_ == cap_) grow();                // 扩容是唯一 O(n) 的操作
        data_[size_++] = x;                       // 写入：O(1)
    }
    const T& operator[](std::size_t i) const { return data_[i]; }
    std::size_t size() const { return size_; }
    std::size_t copies() const { return copies_; }

private:
    void grow() {
        std::size_t new_cap = cap_ ? cap_ * 2 : 1;
        std::vector<T> next(new_cap);
        for (std::size_t i = 0; i < size_; ++i) { next[i] = data_[i]; ++copies_; }
        data_.swap(next);                         // O(1) 交换，旧存储随之释放
        cap_ = new_cap;
    }
    std::vector<T> data_;
    std::size_t size_ = 0, cap_ = 0, copies_ = 0;
};

// ---------- (3) 单调队列：滑动窗口最大值，O(n) ----------
std::vector<int> sliding_max(const std::vector<int>& a, int k) {
    std::deque<int> dq;                           // 存下标，对应值严格递减
    std::vector<int> out;
    for (int i = 0; i < static_cast<int>(a.size()); ++i) {
        while (!dq.empty() && a[dq.back()] <= a[i]) dq.pop_back();  // 被支配，剔除
        dq.push_back(i);
        if (dq.front() <= i - k) dq.pop_front();  // 已滑出窗口，剔除
        if (i >= k - 1) out.push_back(a[dq.front()]);   // 队首即窗口最大值
    }
    return out;
}

// ---------- (4) 带哨兵的双向循环链表：已知节点即可 O(1) 摘链 / 插头 ----------
template <class T>
class DList {
    struct Node { T val; Node* prev; Node* next; };
public:
    DList() { guard_.next = guard_.prev = &guard_; }   // 空表：哨兵自环，空 / 非空走同一段代码
    void push_front(const T& x) { link(&guard_, guard_.next, x); }
    void push_back(const T& x)  { link(guard_.prev, &guard_, x); }
    void pop_front() {
        Node* p = guard_.next;
        guard_.next = p->next; p->next->prev = &guard_; // next / prev 必须成对改写
        delete p; --size_;
    }
    std::size_t size() const { return size_; }
    bool check() const {                                // 校验不变量：两指针互逆且绕回哨兵
        const Node* p = guard_.next; std::size_t n = 0;
        while (p != &guard_ && p->prev->next == p) { p = p->next; ++n; }
        return p == &guard_ && n == size_;
    }
private:
    void link(Node* a, Node* b, const T& x) { Node* u = new Node{x, a, b}; a->next = u; b->prev = u; ++size_; }
    Node guard_{T{}, nullptr, nullptr};
    std::size_t size_ = 0;
};

int main() {
    RingQueue<int> q(3);                          // 底层 4 槽，最多存 3 个
    assert(q.empty());
    q.enqueue(1); q.enqueue(2); q.enqueue(3);
    assert(q.full() && !q.enqueue(4));            // 第 4 个元素入队失败
    q.dequeue();
    assert(q.front() == 2 && q.enqueue(4));

    DynArray<int> d;                              // 追加 2^20 个元素
    const int N = 1 << 20;
    for (int i = 0; i < N; ++i) d.push_back(i);
    std::cout << "N = " << d.size()
              << ", total copies = " << d.copies() << '\n';   // 期望 2^20 - 1
    assert(d.copies() < 2u * d.size());

    DList<int> dl;                                // 哨兵链表：头插尾插均 O(1)
    dl.push_back(1); dl.push_front(0); dl.push_back(2);
    dl.pop_front();
    assert(dl.size() == 2 && dl.check());         // 不变量：next / prev 互逆

    for (int v : sliding_max({1, 3, -1, -3, 5, 3, 6, 7}, 3))
        std::cout << v << ' ';                    // 期望：3 3 5 5 6 7
    std::cout << '\n';
    return 0;
}
```

编译运行：`g++ -std=c++17 -O2 -Wall -Wextra linear.cpp -o linear && ./linear`

---

## 4. 教材化例题与解析

### 例题 1：循环队列如何判空与判满

**题目**：用一段定长数组实现队列，比较三种区分「队空」与「队满」的方案。

<details>
<summary>Check Solution</summary>

设 `head` 指向队首、`tail` 指向下一个入队位置，二者都对 `cap` 取模：

1. **牺牲一个槽位（本文实现）**：判空 `head == tail`，判满 `(tail + 1) % cap == head`。可用容量 `cap - 1`，无额外状态，最常用。
2. **维护 `size` 计数**：判空 `size == 0`，判满 `size == cap`。容量无浪费，但每次操作多一次计数增减，且 `size` 必须与 `head/tail` 永远同步（不变量更多）。
3. **标记位 `full`（或 last-op 标记）**：状态翻转时更新标记。空间最省但状态组合增多，容易出现标记与实际不一致的 bug。

三种方案的正确性都依赖同一不变量：队列元素数 $= (tail - head + cap) \bmod cap$（方案 1）。若容量取 2 的幂，把取模换成 `& (cap - 1)` 可消除除法指令。

</details>

### 例题 2：用两个栈实现队列（均摊 $O(1)$）

**题目**：只使用栈的基本操作实现 `enqueue` / `dequeue`，要求 `dequeue` 均摊 $O(1)$，并说明动态数组的均摊结论与此处的区别。

<details>
<summary>Check Solution</summary>

维护 `in`（入队栈）与 `out`（出队栈），不变量：元素按 FIFO 顺序分布两栈且 `out` 栈顶即队首。`enqueue(x)` 为 `in.push(x)`；`dequeue()` 在 `out` 为空时把 `in` 逐个弹出并压入 `out`（顺序反转），再 `out.pop()`。

**均摊分析**：每个元素在整个生命周期内至多经历「入 `in` → 出 `in` → 入 `out` → 出 `out`」四次栈操作，与触发搬运的次数无关。$n$ 次操作总代价 $\le 4n$，故单次均摊 $O(1)$；最坏单次 $O(n)$（恰在 `out` 为空时出队）。这与 1.3 节动态数组的势能法同源：都是把偶发的 $O(n)$ 代价摊到一组廉价操作上。

```cpp
#include <stack>
class QueueByStacks {
public:
    void enqueue(int x) { in_.push(x); }
    int dequeue() {
        if (out_.empty()) while (!in_.empty()) { out_.push(in_.top()); in_.pop(); }  // 仅在 out_ 为空时搬运
        int v = out_.top(); out_.pop();
        return v;
    }
private:
    std::stack<int> in_, out_;
};
```

</details>

### 例题 3：快慢指针判环与入环点（Floyd 判圈）

**题目**：单链表可能含环。用 $O(n)$ 时间、$O(1)$ 额外空间判定有环并返回环入口。

<details>
<summary>Check Solution</summary>

慢指针每步走 1、快指针每步走 2：有环时快指针每轮相对追近 1 步，至多一圈必相遇；无环时快指针先到 `nullptr`。求入口：相遇后一指针回表头，两指针均每步走 1，再遇处即入口——设头到入口 $a$、入口到相遇点 $b$、环长 $c$，则慢走 $a+b$、快走 $a+b+kc$，由「快 = 2 × 慢」得 $a = (k-1)c + (c-b)$，故两指针同步走 $a$ 步后同落入口。哈希表判环需 $O(n)$ 空间，而同一范式还给出「找中点」「倒数第 $k$ 个」「回文链表」的 $O(1)$ 空间解；原地反转只需 `prev/cur/next` 三指针滚动推进。

```cpp
Node* cycle_entry(Node* head) {                  // Node 含 val / next
    for (Node *slow = head, *fast = head; fast && fast->next;) {
        slow = slow->next; fast = fast->next->next;
        if (slow != fast) continue;              // 未相遇：继续推进
        for (slow = head; slow != fast; slow = slow->next, fast = fast->next) {}
        return slow;                             // 第二次相遇即环入口
    }
    return nullptr;                              // fast 走完：无环
}
```
</details>

---

## 5. 练习库 (Exercises)

### 练习 1：单调栈求「下一个更大元素」

**题目**：对每个位置 $i$ 输出右侧第一个严格大于 `nums[i]` 的元素（不存在输出 `-1`），要求 $O(n)$ 并给出证明。

<details>
<summary>Check Solution</summary>

维护一个**值单调递减**的栈存下标：扫描到 `nums[i]` 时，所有「栈顶值小于 `nums[i]`」的下标都已找到答案，弹出并结算；随后把 $i$ 入栈。每个下标恰入栈一次、出栈至多一次，故 `while` 总迭代次数 $\le n$，时间 $O(n)$，空间 $O(n)$。

```cpp
#include <vector>

std::vector<int> next_greater(const std::vector<int>& nums) {
    std::vector<int> ans(nums.size(), -1), stk;
    for (int i = 0; i < (int)nums.size(); ++i) {
        while (!stk.empty() && nums[stk.back()] < nums[i]) {
            ans[stk.back()] = nums[i];       // 栈顶下标在此刻被"结算"
            stk.pop_back();
        }
        stk.push_back(i);
    }
    return ans;
}
```

</details>

### 练习 2：跳表的期望层数与查找代价

**题目**：设 $\Pr[L = i] = p(1-p)^{i-1}$，求 $\mathbb{E}[L]$ 与最高层量级，并解释为何常用 $p = 1/2$。

<details>
<summary>Check Solution</summary>

$\mathbb{E}[L] = \sum_{i \ge 1} i\, p(1-p)^{i-1} = 1/p$（几何分布期望）。第 $i$ 层期望节点数 $n(1-p)^{i-1}$，令其 $\le 1$ 得 $L_{\max} \approx \log_{1/(1-p)} n$；查找期望代价 $O\!\left(\frac{1}{p}\log_{1/(1-p)} n\right)$。$p = 1/2$ 时 $\mathbb{E}[L] = 2$（每节点平均只多一层指针）、$L_{\max} = \log_2 n$、总代价 $2\log_2 n$，常数因子最优：$p$ 过小则每层期望步数 $1/p$ 变大，$p$ 过大则层数增多、空间浪费且高度上升。

</details>

### 练习 3：LRU 缓存的 $O(1)$ 论证

**题目**：设计使 `get` / `put` 均为 $O(1)$ 的 LRU 缓存结构，说明单链表或数组为何不够。

<details>
<summary>Check Solution</summary>

**结构**：`std::list<std::pair<int, int>>` 存 `(key, value)`（头部最新），`std::unordered_map<int, std::list<...>::iterator>` 存 key → 迭代器。**操作**：`get` 查表后把命中节点 `splice` 到头部；`put` 更新或新建插头并登记，超容量时删尾并同步删表项。**复杂度**：哈希期望 $O(1)$ + 常数次指针改写 = $O(1)$，空间 $O(capacity)$。**为何其他结构不够**：单链表无法 $O(1)$ 找前驱（摘链 $O(n)$），数组中间删除需搬移也是 $O(n)$——「哈希定位节点 + 双向链摘链」两者缺一不可。

</details>

<KnowledgeCard type="success" title="本页收束">

线性结构的三条主线：**ADT 契约**（栈/队列是公理，数组/链表是实现）、**均摊分析**（势能法把偶发的 $O(n)$ 摊平为 $O(1)$）、**内存布局**（连续数组的缓存优势 vs 链表的指针开销）。这三条线索会在 [树与平衡树](./trees) 与 [哈希表](./hash-tables) 中反复出现。

</KnowledgeCard>
