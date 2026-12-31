---
title: 代码生成 (Code Generation)
description: 指令选择的树覆盖与动态规划、图着色寄存器分配、指令调度与调用约定的完整推导
---

# 代码生成：从中间表示到目标机器码的落地

> **教材化导言**：代码生成是编译器的最后一公里——它把机器无关的 IR 映射到**有限的寄存器**与**固定指令集**上。本章围绕三个经典子问题展开：**指令选择**（用哪条指令）、**寄存器分配**（值放哪个寄存器）、**指令调度**（指令以什么顺序发射）。它们共同决定生成代码的质量。学习目标：掌握树覆盖与动态规划指令选择、Chaitin-Briggs 图着色分配与溢出、表调度与流水线填充、栈帧布局与 System V AMD64 调用约定、窥孔优化、JIT 与 AOT 的取舍。前置知识：中间代码与 CFG、图论（图着色、活跃区间）、计算机体系结构。

<KnowledgeCard type="info" title="核心定义">

**目标机器模型** 通常抽象为：一组寄存器 $R = \{r_1,\dots,r_k\}$、指令模板（每条模板描述操作码与操作数约束）、以及延迟/吞吐代价。RISC 采用 load/store 架构，运算只在寄存器间进行；CISC（如 x86）允许内存操作数。

**指令选择问题**：给定 IR 的表达式树（或 DAG），选择一组覆盖该树的机器指令模板，使总代价最小。这是**树覆盖（tree covering）** 问题。

**不变量**：无论怎样选择、分配、调度，生成代码必须在**所有可达执行路径上**与源程序语义等价——包括寄存器/内存状态、例外顺序与内存模型约束。

</KnowledgeCard>

---

## 1. 指令选择：树覆盖与动态规划

### 1.1 树覆盖（Tree Covering）

把 IR 表达式表示为树，用若干「模式」（pattern，即指令模板）覆盖全树，每个叶子对应一个寄存器或常量。

```text
IR 树：           指令模式（RISC 风格）：
    +             ADD  rd, rs1, rs2      （二元运算）
   / \            LOAD rd, [rs + imm]    （内存取数）
  a   *           SHL  rd, rs, imm       （左移常量）
     / \
    b   1         ... 覆盖选择 = 最小总代价组合
```

### 1.2 动态规划指令选择

**算法**：自底向上对每个结点记录「以该子树的根为结果、且结果落在某类位置（寄存器/内存）时的最小代价」，再回溯选出最优模式组合。这就是 **Aho–Johnson 树重写** 思想，也是 LLVM **SelectionDAG** 的基础。

<KnowledgeCard type="complexity" title="动态规划的代价">

设树有 $n$ 个结点、可用模式共 $p$ 个、代价向量维度为 $c$。对每个结点枚举所有「根模式」，DP 代价为 $O(n \cdot p \cdot c)$，回溯 $O(n)$。相较之下，朴素的「贪心覆盖」无法保证最优，因为局部最优未必全局最优——例如 `b*1` 可选 `MUL`（昂贵）或直接消除。

</KnowledgeCard>

---

## 2. 寄存器分配：图着色与溢出

### 2.1 活跃区间与干涉图

**活跃区间（live interval）**：一个虚拟寄存器（虚拟值）从定义到最后使用的连续区域。若两个虚拟值的活跃区间**重叠**，则它们不能共用同一物理寄存器。构造**干涉图（interference graph）**：结点为虚拟值，边表示「不能同时驻留」。

$$
\text{干涉图可着色为 } k \text{ 色} \iff \text{存在使用 } k \text{ 个物理寄存器的无溢出分配}.
$$

于是寄存器分配约化为**图着色问题**。$k$ 着色是 NP 困难的，工程上用启发式。

<KnowledgeCard type="theorem" title="图着色的启发式依据">

**核心观察**：每个无向图都存在度为 $\le \Delta$ 的结点。Chaitin 据此指出——若图中存在度 $< k$ 的结点，则它**一定可被着色**（其至多 $k-1$ 个邻居至多占用 $k-1$ 种颜色，还剩一种给它）。因此可反复「**simplify（移除低度结点）**」，把问题规模缩小；当所有结点度都 $\ge k$ 时，再选择**溢出（spill）** 某结点。Simplicial 消除 + 溢出 + **合并（coalescing，合并由复制指令关联的虚拟值）** 构成 Chaitin-Briggs 算法骨架。

</KnowledgeCard>

### 2.2 Chaitin-Briggs 流程

```text
1. Build     : 由活跃变量分析构造干涉图
2. Simplify  : 反复移除度 < k 的结点，压入栈（假定可着色）
3. Coalesce  : 消除复制指令，合并安全（Briggs 判据：合并后任一结点度 < k）的结点对
4. Freeze    : 对「低度但可合并」的移动相关结点决定不再合并
5. Spill     : 若仍有结点无法着色，选代价最低者溢出到栈
6. Select    : 逆序弹出栈，为每个结点分配具体物理寄存器
7. Startover : 若发生溢出，重写代码（插入 load/store）后从 1 重来
```

<KnowledgeCard type="warning" title="溢出的代价">

溢出（spill）意味着把虚拟值写入栈槽，每次使用前 `load`、定义后 `store`。每次溢出都会引入额外的内存访问与新的活跃区间，可能**级联触发更多溢出**。因此溢出结点的选择代价模型需综合「使用频度 × 循环深度」，优先溢出循环外的、使用少的结点。

</KnowledgeCard>

### 2.3 线性扫描（Linear Scan）

对时序敏感的 JIT，图着色开销过大。**线性扫描**按活跃区间端点排序，维护一个活跃区间集合，超容量即溢出。它牺牲少量代码质量换取近乎线性的速度，是 HotSpot / V8 baseline JIT 的选择。

---

## 3. 指令调度与流水线填充

现代 CPU 有流水线、多发射与内存延迟，指令顺序影响实际性能。**指令调度**在不违反数据依赖的前提下重排指令，以隐藏延迟、填充**分支延迟槽**与**加载延迟槽**。

**三种依赖**：

- **真依赖（RAW, 数据流）**：`add r1, r2; mul r3, r1`——必须保序；
- **反依赖（WAR）**：`mul r2, r3; add r3, r1`——靠重命名寄存器可消除；
- **输出依赖（WAW）**：两条指令写同一寄存器——同样可由重命名消除。

**表调度（list scheduling）** 是最常用启发式：按依赖 DAG 的优先级（关键路径长度）反复选取就绪指令发射。

```text
表调度：
  1. 构造依赖 DAG；
  2. 计算每结点到汇点的最长路径（优先级）；
  3. 每周期从「就绪集」中选优先级最高者发射；
  4. 更新后继的就绪状态，重复至全部发射。
```

---

## 4. 栈帧布局与调用约定（System V AMD64 ABI）

### 4.1 栈帧布局

```text
        高地址
  ┌──────────────┐
  │ 调用者栈帧   │
  ├──────────────┤ ← rbp（上一帧基址，压栈保存）
  │ 返回地址     │
  ├──────────────┤ ← rsp 进入被调函数
  │ 保存的寄存器 │
  │ 局部变量     │
  │ 临时溢出槽   │
  ├──────────────┤ ← rsp 当前（16 字节对齐）
  └──────────────┘
        低地址   （栈向低地址增长）
```

### 4.2 System V AMD64 调用约定要点

| 项目 | 约定 |
|------|------|
| 整数/指针参数 | `rdi, rsi, rdx, rcx, r8, r9`（第 1–6 个），更多者压栈 |
| 浮点参数 | `xmm0`–`xmm7` |
| 返回值 | `rax`（整数），`xmm0`（浮点） |
| 易失（caller-saved） | `rax, rcx, rdx, rsi, rdi, r8–r11` |
| 非易失（callee-saved） | `rbx, rbp, r12–r15` |
| 栈对齐 | 调用前 `rsp` 须 16 字节对齐 |
| 红色区域 | 叶函数可安全使用 `rsp-128` 以下是 128 字节红区 |

> **约定即契约**：调用者负责把参数放到约定寄存器/栈位并清空 `rax`（变参函数）；被调者负责保存非易失寄存器并在返回前恢复。

---

## 5. 目标机器模型与窥孔优化

**窥孔优化（peephole optimization）** 在生成的指令序列上开一个小滑窗（如 2–3 条），用等价的更短/更快序列替换：

```text
mov rax, 0        →  xor eax, eax        （更短且打破依赖）
mov rax, rbx      →  （若 rbx 已在 rax，删除）
add rax, 0        →  （删除）
jmp L2 ; L2:      →  jmp L2 后接 L2: 可删除冗余 jmp
lea rax, [rbx+1]  →  inc rbx / 更快路径
```

窥孔优化的强大在于**局部模式匹配**即可捕获大量常见浪费，且代价极低。

---

## 6. JIT 与 AOT，尾调用消除实现

| 维度 | AOT（提前编译） | JIT（即时编译） |
|------|----------------|-----------------|
| 编译时机 | 运行前 | 运行时热点触发 |
| 可用的运行时信息 | 无（静态） | 有（类型反馈、分支概率） |
| 优化强度 | 保守但全局 | 激进（可投机 + 去优化） |
| 启动/预热 | 慢启动 | 预热开销 |
| 代表 | GCC / Clang | V8 TurboFan / HotSpot C2 |

**LLVM 的 AOT 后端链路**：
```text
LLVM IR → SelectionDAG（指令选择）→ MachineInstr（含寄存器类）
        → 寄存器分配（RegAllocGreedy）→ 指令调度 → MC 层 → 目标文件
```

**尾调用消除（Tail Call Elimination）的实现**：
```text
普通调用：  call f
           ret                 ; call 与 ret 配对，栈增长
---------------------------------------------
尾调用：    mov  rdi, ...         ; 覆盖当前参数（含被调函数参数）
           jmp  f              ; 直接跳转，复用当前帧（栈不增长）
```
编译器在「调用结果即本函数返回值且无后续使用」时，把 `call` + `ret` 改写为 `jmp`（`musttail` 在 LLVM 中是强制约束）。这使尾递归与函数式风格可在**常量栈空间**内运行。

---

## 7. 代码实现

### 7.1 完整可运行：表达式树 → 栈机代码（Python）

```python
# stackgen.py —— 把 AST 生成为「栈机」三地址式目标代码
# 指令集：PUSH c, LOAD v, ADD, SUB, MUL, STORE v, LOADV v(读), 栈式求值
class Emitter:
    def __init__(self):
        self.code = []

    def emit(self, s):
        self.code.append(s)

def gen(node, e):
    """node: ('num',n) | ('var',name) | ('bin',op,l,r) | ('assign',name,expr)"""
    tag = node[0]
    if tag == "num":
        e.emit(f"PUSH {node[1]}")
    elif tag == "var":
        e.emit(f"LOAD {node[1]}")
    elif tag == "assign":
        gen(node[2], e)            # 先算出右侧，结果在栈顶
        e.emit(f"STORE {node[1]}") # 弹栈写入变量
    elif tag == "bin":
        gen(node[2], e)            # 左子树
        gen(node[3], e)            # 右子树
        e.emit({"+" : "ADD", "-": "SUB", "*": "MUL"}[node[1]])
    else:
        raise ValueError(node)

# AST: result = a * (b + c) - 7
ast = ("assign", "result",
        ("bin", "-",
            ("bin", "*", ("var", "a"), ("bin", "+", ("var", "b"), ("var", "c"))),
            ("num", 7)))
e = Emitter()
gen(ast, e)
print("\n".join(e.code))
# 期望：
#   LOAD a
#   LOAD b
#   LOAD c
#   ADD
#   MUL
#   PUSH 7
#   SUB
#   STORE result
```

### 7.2 简化版图着色寄存器分配（Python）

```python
# regalloc.py —— Chaitin 风格：simplify → select → spill
class Interference:
    def __init__(self, nodes):
        self.adj = {n: set() for n in nodes}

    def interfere(self, a, b):
        if a != b:
            self.adj[a].add(b)
            self.adj[b].add(a)

def build_interference(intervals):
    """intervals: {vreg: (start, end)} —— 区间重叠则互相干涉。"""
    g = Interference(intervals.keys())
    vs = list(intervals.keys())
    for i in range(len(vs)):
        for j in range(i + 1, len(vs)):
            a, b = vs[i], vs[j]
            (s1, e1), (s2, e2) = intervals[a], intervals[b]
            if not (e1 < s2 or e2 < s1):     # 区间相交
                g.interfere(a, b)
    return g

def color(g, k):
    order, removed = [], set()
    adj = {n: set(s) for n, s in g.adj.items()}

    # Simplify：反复移除度 < k 的结点
    changed = True
    while changed:
        changed = False
        for n in list(adj.keys()):
            if n not in removed and len(adj[n]) < k:
                order.append(n)
                removed.add(n)
                for m in adj[n]:
                    adj[m].discard(n)
                changed = True
    # 剩余结点度都 >= k —— 标记为溢出
    spills = [n for n in adj if n not in removed]
    for n in spills:
        order.append(n)
        removed.add(n)
        for m in adj[n]:
            adj[m].discard(n)

    # Select：逆序弹出，分配不冲突的颜色
    colors, color_of = {}, {}
    for n in reversed(order):
        used = {color_of[m] for m in g.adj[n] if m in color_of}
        c = next((c for c in range(k) if c not in used), None)
        color_of[n] = c              # None 表示需溢出
    return color_of, spills

intervals = {"t1": (0, 5), "t2": (2, 3), "t3": (4, 8), "t4": (6, 9)}
g = build_interference(intervals)
color_of, spills = color(g, 2)
print("分配:", color_of, " 溢出:", spills)
```

---

## 8. 教材化例题与解析

### 例题 1：树覆盖的动态规划

**题目**：对 IR 树 `(a + b) * 2`，模式有 `ADD rd, r1, r2`（代价 1）、`MUL rd, r1, r2`（代价 3）、`SHL rd, r1, 1`（代价 1）、`LOAD`（代价 1），求最优覆盖。

<details>
<summary>Check Solution</summary>

- 叶子 `a, b` 各需 `LOAD`，代价 1+1；
- `a + b` 用 `ADD`，代价 1；
- `* 2` 是特殊常量，用 `SHL rd, rs, 1` 代价 1，优于 `MUL`（代价 3）。

**最优总代价** = 1+1+1+1 = 4。若贪心地「看见乘就用乘法」，代价为 1+1+1+3 = 6。这正说明**必须用 DP 而非贪心**才能取得最小代价。

</details>

### 例题 2：干涉图着色

**题目**：4 个虚拟值活跃区间 `t1=[0,5], t2=[2,3], t3=[4,8], t4=[6,9]`，用 2 个物理寄存器能否无溢出分配？

<details>
<summary>Check Solution</summary>

检查区间重叠：
- `t1` 与 `t2`（[2,3]⊂[0,5]）重叠，与 `t3`（[4,8] 与 [0,5] 在 [4,5] 重叠）重叠；
- `t2` 与 `t3`（[4,8] 与 [2,3]）不重叠；
- `t3` 与 `t4`（[4,8] 与 [6,9] 在 [6,8] 重叠）重叠。

干涉图中 `t1` 与 `t2, t3` 相邻，`t3` 与 `t4` 相邻。用 2 色：`t1=R0`，`t2=R1`，`t3=R1`（不与 `t1` 同色即可，`t2` 已死），`t4=R0`（不与 `t3=R1` 同色）。**可无溢出分配**。

</details>

### 例题 3：尾调用消除

**题目**：下述函数能否应用 TCO？说明变换前后的栈行为。
```c
int sum(int n, int acc) { return n == 0 ? acc : sum(n - 1, acc + n); }
```

<details>
<summary>Check Solution</summary>

能。`sum(n-1, acc+n)` 是**尾调用**（其返回值直接作为当前函数返回值，返回后无其他计算）。

**变换前后**：
```text
无 TCO：   call sum ; ret          → 每次递归压入新栈帧，栈深度 O(n)
有 TCO：   mov edi,n-1 ; add esi,n ; jmp sum   → 复用当前帧，栈深度 O(1)
```

这使原本可能栈溢出的深递归变成常量空间循环。注意：若函数返回前还有其他计算（如 `return 1 + sum(...)`），则不是尾调用，无法消除。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：指令调度

**题目**：给定依赖链 `t1 = load [p]; t2 = load [q]; t3 = t1 * t2`，说明如何调度以隐藏内存延迟。

<details>
<summary>Check Solution</summary>

两个 `load` 相互独立，可先连续发射 `load t1; load t2`，让第二次加载在第一次的内存访问延迟期间并行进行；随后才发射依赖二者的 `mul t3, t1, t2`。若把 `mul` 紧跟在第一个 `load` 之后，则会被迫等待，浪费发射槽。**调度目标**：把独立的长延迟指令尽早发射，把依赖指令尽量后置。

</details>

### 练习 2：调用约定

**题目**：函数 `long f(long a, long b, long c, long d, long e, long g, long h)` 的第 7 个参数 `h` 按 System V AMD64 ABI 如何传递？

<details>
<summary>Check Solution</summary>

前 6 个整型参数依次放入 `rdi, rsi, rdx, rcx, r8, r9`。第 7 个参数超出寄存器参数区，**压入调用者栈帧**（在调用指令前 `push`，或预留栈槽写入）。因此 `h` 位于调用时 `rsp` 相对偏移的栈位置。被调者通过 `[rbp+16]`（若使用帧指针）读取。

</details>

### 练习 3：窥孔优化

**题目**：对指令序列 `mov rax, rbx; mov rbx, rax` 能否优化？为什么？

<details>
<summary>Check Solution</summary>

若两条指令**互不影响**且目标中 `rax` 与 `rbx` 的最终值互为对方初值，则这是一个**交换**语义：只需保留一条 `mov rax, rbx` 配合寄存器重命名即可（第二条 `mov rbx, rax` 若仅用于交换可被消除或改写为 `xchg`）。但若后续指令依赖 `rbx` 的新值且 `rax` 旧值不再使用，则第二条也可能冗余。窥孔优化需在**整个基本块的定值-使用**上下文内判定，而非仅看两条指令。

</details>
