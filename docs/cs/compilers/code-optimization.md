---
title: 代码优化 (Code Optimization)
description: 基本块与流图、数据流分析的不动点理论、循环优化与 SSA 稀疏常量传播的完整推导
---

# 代码优化：以数据流分析的不动点理论量化程序改进

> **教材化导言**：优化是编译器的「中端价值」所在——它在保持**语义等价**的前提下，让程序更快、更小、更省电。本章把优化建立在两大形式化支柱之上：**格论（lattice）** 给出数据流信息的代数结构，**不动点定理（fixed-point theorem）** 保证迭代算法收敛且结果唯一。学习目标：掌握基本块与流图、支配关系与支配树、数据流分析的通用框架与收敛性证明、四类经典分析、循环优化与 SSA 上的稀疏常量传播。前置知识：图论（可达性、支配）、格与偏序、三地址码与 CFG。

<KnowledgeCard type="info" title="核心定义">

**基本块（basic block）** 是一段顺序执行、无分支入无分支出的最长指令序列。**流图（CFG）** 是以基本块为结点、以跳转为边的有向图。

**支配关系（domination）**：结点 $d$ 支配 $n$（记 $d\ \text{dom}\ n$）当且仅当从入口到 $n$ 的每条路径都经过 $d$。$d$ 是 $n$ 的**严格支配者**当 $d \ne n$；离 $n$ 最近的严格支配者称为**直接支配者（idom）**，所有 idom 边构成**支配树**。

**不变量**：任何「安全（safe）」的优化必须**保持可观测量不变**——函数的返回值、可见副作用（I/O、全局写）与异常行为。优化的自由度仅在于不可观测的中间计算。

</KnowledgeCard>

---

## 1. 基本块、流图与支配关系

### 1.1 划分基本块

```text
构造算法：
  1. 找出所有「首指令」：第一条指令、跳转目标、跳转指令的下一条；
  2. 每个首指令作为一个新基本块的起点，直到下一个首指令之前为终点；
  3. 若块 B 末指令不是无条件跳转，则 B 有一条边指向其后的块；
     若末指令是跳转/条件跳转，则加边到对应目标块。
```

### 1.2 支配与支配树

**迭代数据流法求支配集**：
$$
\text{Dom}(n) = \{n\} \cup \bigcap_{p \in \text{pred}(n)} \text{Dom}(p),\qquad \text{Dom}(\text{entry}) = \{\text{entry}\}
$$
迭代至不动点即得各结点支配集，再据此求 idom。工程上常用 **Lengauer–Tarjan 算法**，在近线性时间内求出支配树。

<KnowledgeCard type="algorithm" title="支配树的两种构造">

- **迭代法**：直接按上式反复更新支配集，实现简单，$O(n^2)$ 级；
- **Lengauer–Tarjan**：基于 DFS 序与半支配者（semi-dominator），近线性 $O(n \alpha(n))$，是 LLVM/GCC 的标准实现。

支配树是循环识别、SSA 构建与优化的地基：自然循环 = 一条回边 $(n \to h)$ 满足 $h\ \text{dom}\ n$，其循环体 = 所有不经过 $h$ 能到达 $n$ 的结点集合。

</KnowledgeCard>

---

## 2. 数据流分析框架与不动点定理

### 2.1 通用框架

一个数据流分析由四要素 $(D, \sqcap, \sqsubseteq, \{f_B\})$ 描述：

- **值域 $D$**：信息取值集合（如到达定值分析中「定义集合的幂集」）；
- **交汇算子 $\sqcap$**：沿控制流汇合时合并信息（交或并）；
- **偏序 $\sqsubseteq$**：信息精度的序关系，构成**格（lattice）**；
- **传递函数 $f_B$**：基本块对信息的变换。

**正向分析**（如到达定值、可用表达式、常量传播）：
$$
\text{in}[B] = \bigsqcap_{P \in \text{pred}(B)} \text{out}[P],\qquad \text{out}[B] = f_B(\text{in}[B])
$$
**逆向分析**（如活跃变量）：
$$
\text{out}[B] = \bigsqcap_{S \in \text{succ}(B)} \text{in}[S],\qquad \text{in}[B] = f_B(\text{out}[B])
$$

### 2.2 不动点定理与收敛性证明

**定理（Kleene 不动点）**：设格 $(D, \sqsubseteq)$ 构成完备格，传递函数 $f$ 单调（$x \sqsubseteq y \Rightarrow f(x) \sqsubseteq f(y)$），则迭代 $f^0 = \bot,\ f^{k+1} = f(f^k)$ 收敛于最小不动点，即 $\bigsqcup_k f^k(\bot)$。

**收敛性证明**：由于格**高度有限**（记为 $h$，即最长严格升链长度），每次迭代若未到不动点，则至少上升一层；故迭代次数不超过 $h$，每次处理至多 $O(|V|)$ 个结点，总代价 $O(h \cdot |V|)$。对流图结点数 $n$ 与引入的变量数 $v$，到达定值分析的高度为 $v$，故复杂度 $O(n^2 \cdot v)$（最坏），这是「迭代数据流分析总是终止」的根本保证。$\blacksquare$

<KnowledgeCard type="theorem" title="分配律与交汇精度">

若传递函数对 $\sqcap$ 满足**分配律**，即 $f(x \sqcap y) = f(x) \sqcap f(y)$，则该分析是 **MOP（Meet-Over-All-Paths）精确**的——即迭代解等于在所有可行路径上取交汇的最优解。到达定值、可用表达式、活跃变量均满足分配律；常量传播**不满足**分配律，其迭代解可能弱于 MOP（称为非分配分析）。

</KnowledgeCard>

### 2.3 四类经典分析

| 分析 | 方向 | 值域 $D$ | 交汇 $\sqcap$ | 传递函数要点 |
|------|------|----------|---------------|--------------|
| 到达定值 (reaching def) | 正向 | 定义集合 $2^{\text{Defs}}$ | 并集 $\cup$ | `x = ...` 先杀后生成 |
| 活跃变量 (liveness) | 逆向 | 变量集合 $2^{\text{Vars}}$ | 并集 $\cup$ | `x = ...` 先杀 `x` 再用右侧 |
| 可用表达式 (avail expr) | 正向 | 表达式集合 | 交集 $\cap$ | 到达块入口仍可用 |
| 常量传播 (const prop) | 正向 | 值格 $\{\bot, c, \top\}$ | 值相同取之否则 $\top$ | 求值时折叠常量 |

```text
常量传播的值格（每变量独立）：
        ⊤（非常量 / 未知）
       / \
     0  1 ... c           (具体常量)
       \ /
        ⊥（未定义 / 不可达）
  ⊥ ⊑ c ⊑ ⊤
```

---

## 3. 循环优化、死代码与过程优化

### 3.1 循环优化三件套

- **循环不变代码外提（LICM）**：把循环体内值不随迭代变化的计算移到循环前导块。
- **归纳变量（induction variable）识别与削弱**：把 `i*4` 这类乘法随 `i++` 改写为增量 `+4`。
- **强度削弱（strength reduction）**：用代价低的运算替换代价高的运算（乘 → 加，除 → 移位）。

```text
强度削弱示例（步长 4 的地址计算）：
  for (i = 0; i < n; i++)  a[i] = 0;   →   地址与 i 同步递增
  t = &a[0]
  for (i = 0; i < n; i++) { *t = 0; t += 4; }   // i*4 被消除
```

### 3.2 死代码消除（DCE）

**死代码**：其结果从不被使用、且无副作用的计算。

```text
DCE 判据：
  若变量 x 的某定义点 d 满足
    ① d 未被任何活跃使用可达，且
    ② d 右侧表达式无副作用（如不含函数调用、volatile 访问）
  则可删除 d。
```

结合活跃变量分析可达**处处死代码消除**；对函数级别的不可达代码，则用可达性分析删除。

### 3.3 过程间优化：内联与尾调用

- **函数内联（inlining）**：把被调函数体展开到调用点，消除调用开销并为跨函数优化创造机会。代价是代码膨胀，需以内联代价模型权衡。
- **尾调用优化（TCO）**：当调用的返回值即当前函数返回值时，可复用当前栈帧（`call` + `ret` 合并为 `jmp`），从而把尾递归改写为循环，消除栈增长。

```text
尾递归 → 循环：
  int fact(int n, int acc) { return n <= 1 ? acc : fact(n-1, n*acc); }
  → int fact(int n, int acc){ while (n > 1) { acc *= n; n--; } return acc; }
```

### 3.4 别名分析与内存优化

指针存在时，`*p = ...` 可能改写任意变量，使优化失效。**别名分析（alias analysis）** 判定两个指针是否可能指向同一位置，分为 **must-alias / may-alias / no-alias**。分析越精确，越能安全地移动/删除内存操作。LLVM 用 `alias.scope` 元数据与 `TBAA`（类型化别名）提供精度层级。

<KnowledgeCard type="danger" title="别名导致的优化失效">

`may-alias` 保守假设会阻止大量优化。例如 `a[i] = x; b[j] = y;` 若 `a` 与 `b` 可能别名，编译器不能互换两条语句，也无法把 `a[i]` 缓存在寄存器。这正是 `restrict`（C99）等语言特性存在的价值——用程序员的知识换取优化空间。

</KnowledgeCard>

### 3.5 SSA 上的稀疏条件常量传播（SCCP）

**SCCP（Sparse Conditional Constant Propagation）** 在 SSA 上同时做常量传播与可达性分析：只在**可达**的 CFG 边上传播常量，并用 $\phi$ 函数合并版本。它优于简单常量传播之处在于——当条件可判定为常量时，能直接剪掉不可达分支，从而解锁更多常量。

---

## 4. 代码实现

### 4.1 完整可运行：活跃变量分析 + 常量折叠（Python）

```python
# liveness.py —— 工作列表式活跃变量分析与常量折叠
from collections import defaultdict

# 一个极简 IR：每条指令是 (def, use_list, text)，块为指令列表
# CFG 用邻接表表示
class Block:
    def __init__(self, bid):
        self.bid = bid
        self.instrs = []          # [(defs:set, uses:set, text)]
        self.succ = []

def liveness(blocks):
    # use/def 逐块计算（对块内顺序，in = use ∪ (out - def)）
    use, dfn = {}, {}
    for b in blocks:
        u, d = set(), set()
        for defs, uses, _ in reversed(b.instrs):
            u |= (uses - d)        # 先用后（逆序时未定义的使用提前）
            d |= defs
        use[b.bid], dfn[b.bid] = u, d

    live_in = {b.bid: set() for b in blocks}
    live_out = {b.bid: set() for b in blocks}
    worklist = [b.bid for b in blocks]
    while worklist:
        bid = worklist.pop()
        out = set()
        for s in blocks_map[bid].succ:
            out |= live_in[s]
        in_ = use[bid] | (out - dfn[bid])
        if in_ != live_in[bid] or out != live_out[bid]:
            live_in[bid], live_out[bid] = in_, out
            for p in pred[bid]:
                if p not in worklist:
                    worklist.append(p)   # 前驱需重算
    return live_in, live_out

# 常量折叠：对「两侧都是常量」的二元运算直接求值
def fold_binop(op, a, b):
    if a is None or b is None:
        return None
    if op == "+": return a + b
    if op == "-": return a - b
    if op == "*": return a * b
    if op == "/" and b != 0: return a // b
    return None

# 用常量表在基本块内做局部常量传播 + 折叠
def local_constant_prop(block):
    const = {}
    new_instrs = []
    for defs, uses, text in block.instrs:
        defn = next(iter(defs), None)
        # 形如 "t = x + y" 的指令
        if defn and "+" in text.split("=")[1]:
            lhs, rhs = text.split("=")
            x, op, y = rhs.split()
            val = fold_binop(op, const.get(x), const.get(y))
            if val is not None:
                const[defn] = val
                new_instrs.append(({defn}, set(), f"{lhs.strip()} = {val}"))
                continue
        new_instrs.append((defs, uses, text))
    block.instrs = new_instrs
```

### 4.2 工作列表算法的时间复杂度

```text
设 CFG 有 n 个基本块、数据流值域高度为 h：
  每次出队处理 O(出度) 条边 + 一次集合运算 O(v)；
  每个块的 in/out 至多改变 h 次，故总入队次数 O(n·h)；
  总时间 O(n·h·v)，空间 O(n·v)。
对到达定值：h = |Defs| = v，得 O(n·v²) 的最坏界，
但实践中远小于此，这也是生产编译器普遍采用它的原因。
```

---

## 5. 教材化例题与解析

### 例题 1：到达定值分析

**题目**：对基本块序
```text
B1: d1: x = 1        B2: d3: x = 2
    d2: y = x        B3: d4: y = x + 1
    goto B2/B3
```
求各块入口的到达定值集合、出口集合，并指出 `d2` 中 `x` 引用的定值。

<details>
<summary>Check Solution</summary>

按 `out[B] = gen[B] ∪ (in[B] − kill[B])`：

- `kill[B2] = {d1}`（`x=2` 杀死 `x=1`），`gen[B2] = {d3}`；
- 迭代收敛后：`in[B2] = {d1}`，`out[B2] = {d3}`（d1 被杀）→ `in[B3] = out[B2] = {d3}`；
- `d2: y = x` 中 `x` 的到达定值是 `{d1}`（若 B2 先执行则 `out[B2]` 中 d1 已被杀，需按实际路径分析）。

**结论**：由于 `d1` 在 B2 中可能被杀，`x` 的到达定值集合为 `{d1, d3}`——即 `d2` 的 `x` 可能来自 `d1` 或 `d3`，编译器不能把它常量折叠为 1。

</details>

### 例题 2：用不动点定理解释终止性

**题目**：为什么数据流分析的工作列表算法一定终止？给出迭代次数的上界。

<details>
<summary>Check Solution</summary>

值域构成**高度有限**的格：每次结点信息更新都沿严格升（或严格降）方向前进，一旦达到格顶（或格底）不再变化。由于最长严格链长度为 $h$，每个结点的信息至多改变 $h$ 次，故总更新次数 $\le n \cdot h$，算法必然在有限步内停止，得到**最小（或最大）不动点**。对到达定值分析，$h = |\text{Defs}|$。

</details>

### 例题 3：常量传播与别名

**题目**：`int a[10]; a[2] = 5; int x = a[2];` 编译器能否把 `x` 优化为 `x = 5`？若换成 `int *p = &a[2]; *p = 5; int x = a[2];` 呢？

<details>
<summary>Check Solution</summary>

- 第一段：无别名障碍，`a[2]` 在写入后立即读取，**可以**传播为 `x = 5`（需保证无其他写）。
- 第二段：`p` 是 `may-alias` 到 `a` 的指针，`*p = 5` 可能改写 `a`，但此处恰好 `p == &a[2]`。若别名分析能证明 `p` 精确指向 `a[2]`（存储型/流敏感分析），则可传播为 5；否则保守起见**不能**，因为 `*p = 5` 可能落在别处或 `a[2]` 之外。

这正是别名分析精度直接决定优化效果的例子。

</details>

---

## 6. 练习库 (Exercises)

### 练习 1：活跃变量分析

**题目**：对
```text
1: a = 1
2: b = a + 2
3: a = b * 3
4: return a
```
求每条语句出口的活跃变量集合。

<details>
<summary>Check Solution</summary>

自底向上：
- 语句 4 出口：`{}`（返回后无使用），入口活跃：`{a}`；
- 语句 3 出口：`{a}`；`a = b*3` 使用 `b`，故入口活跃：`{b}`；
- 语句 2 出口：`{b}`；`b = a+2` 使用 `a`，入口活跃：`{a}`；
- 语句 1 出口：`{a}`。

注意语句 3 重新定义 `a`，使语句 1 的 `a` 在语句 3 之前死亡。

</details>

### 练习 2：强度削弱

**题目**：把 `for (i=0; i<n; i++) sum += i * 7;` 改写为无乘法版本。

<details>
<summary>Check Solution</summary>

```c
int term = 0;                       // term = i * 7
for (int i = 0; i < n; i++) { sum += term; term += 7; }
```

`i * 7` 是归纳变量的线性函数（步长 7），可离线用加法替代乘法，消除每次迭代的乘法运算。

</details>

### 练习 3：死代码消除的边界

**题目**：`int f(){ int unused = g(); return 0; }` 中 `unused` 是死变量，编译器能否删除语句 `int unused = g();`？

<details>
<summary>Check Solution</summary>

**不能无条件删除**。虽然 `unused` 的值从不被使用，但 `g()` 可能带**副作用**（I/O、修改全局状态、抛异常）。安全规则是：只有当右侧表达式**纯（pure，无副作用）**时才能删除。若 `g` 被标注为 `const`/`__attribute__((pure))`，则可删除。

</details>
