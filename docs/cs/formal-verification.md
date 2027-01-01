---
title: 形式化方法与程序验证：从 Hoare 逻辑到模型检测
description: 系统讲解 Hoare 逻辑、最弱前置条件、验证条件生成、模型检测、抽象解释与证明辅助，明确各方法的证据边界与工程取舍。
---

# 形式化方法与程序验证：从 Hoare 逻辑到模型检测

> **教材化导言**：测试通过在有限输入上执行程序来寻找错误，类型系统在编译期排除一类结构错误，而形式化验证试图在**明确模型与假设**下证明：程序对所有允许的行为都满足给定性质。这条路线并不神秘，它的核心只有三件事——把程序或系统表示为数学对象（状态、迁移、逻辑公式），把需求写成精确的性质（安全性、活性、前后条件），再用证明规则或状态搜索建立「模型蕴含性质」的论证。本页从 Hoare 逻辑出发，依次介绍最弱前置条件与验证条件、有限状态模型检测、抽象解释与交互式证明辅助，并始终强调：**验证结论的有效性取决于模型假设是否覆盖真实系统**。前置知识：[类型系统](/docs/cs/pl/type-systems)、[自动机与形式语言](/docs/cs/theory/automata-and-formal-languages)、[图灵机与可计算性](/docs/cs/theory/turing-machines-and-computability)、[测试与质量保证](/docs/cs/software-engineering/testing-and-quality)。

<KnowledgeCard type="info" title="核心定义">

**程序性质 (Property)**：对程序执行行为的要求。常见分类包括**安全性 (Safety)**（坏事永不发生，如互斥区内至多一个进程）与**活性 (Liveness)**（好事最终发生，如请求最终得到响应）。

**Hoare 三元组 (Hoare Triple)**：$\{P\}\ C\ \{Q\}$，表示在满足前置条件 $P$ 的状态执行命令 $C$，若 $C$ 正常终止，则终止状态满足后置条件 $Q$。若还保证 $C$ 终止，则称为**全正确性 (Total Correctness)**；只保证「若终止则满足后置条件」称为**部分正确性 (Partial Correctness)**。

**循环不变式 (Loop Invariant)**：在循环每轮开始与结束时都成立的断言 $I$，用于把「任意多次循环」归纳为初始化、保持性与退出性三个证明义务。

**模型检测 (Model Checking)**：把系统建模为有限状态迁移系统，显式或符号化地探索可达状态，检查给定时序逻辑性质是否成立；若不成立，通常返回一条反例路径。

**抽象解释 (Abstract Interpretation)**：在抽象域上对程序语义做可靠近似，用可计算的抽象值覆盖具体状态的集合；分析结果若证明性质在所有抽象状态中成立，则对具体执行也成立。

**证明辅助 (Proof Assistant)**：提供形式化语言、证明规则与可信小内核的交互式工具（如 Coq、Lean、Isabelle/HOL），用于构造并机器检查形式化证明。

</KnowledgeCard>

---

## 1. 形式化验证在工程中的位置

### 1.1 测试、类型、运行时检查与证明

不同技术对「正确性」提供的证据强度不同：

| 技术 | 检查范围 | 证据性质 | 主要局限 |
|------|----------|----------|----------|
| 单元测试 / 集成测试 | 有限输入与有限执行路径 | 见证存在性：通过某些用例 | 未测到不代表对所有输入正确 |
| 类型系统 | 程序语法结构满足类型规则 | 编译期全称保证（在语言语义内） | 无法表达全部业务性质 |
| 断言与运行时监控 | 实际运行到的状态 | 运行期检测并中止 | 只能发现实际触发的违规 |
| 模型检测 | 有限状态模型中的全部可达路径 | 模型内全称验证，可给反例 | 状态爆炸、模型抽象需忠实 |
| 抽象解释 | 全程序的可计算抽象 | 对具体执行可靠的近似 | 可能误报，精度受抽象域限制 |
| 演绎验证 | 带注释程序与逻辑公式 | 若验证条件成立则满足规范 | 需要人工不变式与规范，依赖于逻辑模型 |
| 交互式定理证明 | 数学化系统模型与性质 | 机器检查的完整证明 | 建模与证明成本高，仍须验证模型是否忠实 |

测试与形式化验证并非替代关系。测试适合发现实现细节与规范之间的偏差，形式化验证适合在状态空间巨大、错误代价高或并发难以复现的场景中提供全称保证。二者共同的盲区是：**如果规范本身写错了，或者模型遗漏了真实环境假设，验证也无法保证系统符合真实需求**。

### 1.2 可靠性与完备性

一个验证方法通常需要区分两组性质：

- **可靠性 (Soundness)**：方法断言「性质成立」时，性质确实成立；抽象解释与类型系统通常强调可靠性。
- **完备性 (Completeness)**：性质确实成立时，方法总能证明它；许多自动化方法不完备，可能产生误报 (False Positive)。

例如，抽象解释若报告「可能越界」，不代表程序一定越界——它只是无法在抽象域中证明不越界。这类保守性是换取可计算性与全程序自动分析的代价。

### 1.3 模型假设清单

任何形式化结论都应附带清晰的假设清单：

1. 程序执行的语义模型（整数是否无界？内存模型是否顺序一致？浮点误差如何建模？）；
2. 环境假设（输入范围、并发调度、硬件故障、外部服务契约）；
3. 库与系统调用假设（只验证当前模块，还是连同依赖与编译器一起验证？）；
4. 规范假设（安全性质是否完整刻画了需求？活性是否在公平性假设下成立？）。

工程使用中，最成熟的方式往往不是从零证明整个系统，而是对**核心算法、协议状态机与安全关键不变量**建立局部形式化模型，并明确它与真实实现之间的 refinement 关系。

---

## 2. Hoare 逻辑与循环不变式

### 2.1 基本三元组与推理规则

假设程序命令 $C$ 是无副作用的简单命令语言（赋值、顺序、条件、循环）。Hoare 逻辑提供一组推理规则，把「程序正确」归约为「逻辑蕴含」：

| 规则 | 形式 | 直观含义 |
|------|------|----------|
| 空语句 | $\{P\}\ \text{skip}\ \{P\}$ | 不改变状态 |
| 赋值公理 | $\{Q[x \leftarrow E]\}\ x := E\ \{Q\}$ | 把后置条件中的 $x$ 替换为 $E$ |
| 顺序规则 | $\dfrac{\{P\}\ S_1\ \{R\}\quad \{R\}\ S_2\ \{Q\}}{\{P\}\ S_1; S_2\ \{Q\}}$ | 用中间断言连接两段程序 |
| 条件规则 | $\dfrac{\{P\land B\}\ S_1\ \{Q\}\quad \{P\land\neg B\}\ S_2\ \{Q\}}{\{P\}\ \text{if } B \text{ then } S_1 \text{ else } S_2\ \{Q\}}$ | 按分支条件拆分 |
| 循环规则（部分正确） | $\dfrac{\{I\land B\}\ S\ \{I\}}{\{I\}\ \text{while } B \text{ do } S\ \{I\land\neg B\}}$ | 每轮保持不变式 |
| 后果规则 | $\dfrac{P' \Rightarrow P\quad \{P\}\ C\ \{Q\}\quad Q \Rightarrow Q'}{\{P'\}\ C\ \{Q'\}}$ | 加强前置条件、弱化后置条件 |

对**全正确性**，还需为循环提供**变式 (Variant)** $V$：$V$ 取自然数，循环每执行一轮严格减小，且当循环条件 $B$ 成立时 $V \gt 0$。这样循环不可能无限执行。三条附加证明义务是：

$$I \land B \Rightarrow V \gt 0,\qquad \{I \land B \land V = v\}\ S\ \{I \land V \lt v\}$$

其中 $v$ 是逻辑变量，用来表示本轮开始时的变式值。

### 2.2 最弱前置条件 (Weakest Precondition)

给定命令 $C$ 与后置条件 $Q$，**最弱前置条件** $\operatorname{wp}(C,Q)$ 是使执行 $C$ 后必满足 $Q$ 的最宽松初始条件。它的递归规则与 Hoare 规则同构：

| 命令 $C$ | $\operatorname{wp}(C,Q)$ |
|----------|--------------------------|
| `skip` | $Q$ |
| `x := E` | $Q[x \leftarrow E]$ |
| `S1; S2` | $\operatorname{wp}(S_1, \operatorname{wp}(S_2, Q))$ |
| `if B then S1 else S2` | $(B \Rightarrow \operatorname{wp}(S_1,Q)) \land (\neg B \Rightarrow \operatorname{wp}(S_2,Q))$ |
| `while B do S` | 需要额外给出不变式 $I$：检查 $P \Rightarrow I$、$\{I\land B\}S\{I\}$、$I\land\neg B\Rightarrow Q$，并另证终止 |

赋值规则之所以把 $x$ 替换为 $E$，是因为我们希望无论 $E$ 取何值，执行后 $Q$ 成立。例如：

- $\operatorname{wp}(x := x + 1,\ x \gt 5) = (x + 1 \gt 5)$，即 $x \gt 4$；
- 对交换语句 `t := x; x := y; y := t`，从后置条件 $x = y_0 \land y = x_0$（用逻辑变量表示初始值）反向代入，可得到 $x = x_0 \land y = y_0$。

在实际程序语言中，赋值规则需要额外处理**别名、数组越界、整数溢出与副作用**。例如在 C 语言中，`int` 加法可能溢出，逻辑整数模型下证明的性质未必直接适用于机器整数；必须显式加入边界假设或采用带溢出检查的语义模型。

### 例题 1：数组求和的部分正确性

```text
s := 0; i := 0
while i < n:
    s := s + A[i]
    i := i + 1
```

取不变式：

$$I \equiv 0 \le i \le n \land s = \sum_{k=0}^{i-1} A[k]$$

请验证三条证明义务，并说明终止性所需的假设。

<details><summary>Check Solution</summary>

1. **初始化**：$i=0, s=0$ 时，$0 \le 0 \le n$（假设 $n \ge 0$），空和等于 $0$，故 $I$ 成立。
2. **保持性**：假设 $I$ 且 $i \lt n$。执行 `s := s + A[i]; i := i + 1` 后，新的 $i' = i + 1 \le n$，且
   $$s' = s + A[i] = \sum_{k=0}^{i-1} A[k] + A[i] = \sum_{k=0}^{i'-1} A[k]。$$
   因此 $I$ 保持。
3. **退出性**：循环结束时 $\neg(i \lt n)$，结合 $i \le n$ 得 $i = n$；于是 $s = \sum_{k=0}^{n-1} A[k]$，满足后置条件。
4. **终止性**：取变式 $V = n - i$。在循环条件 $i \lt n$ 下 $V \gt 0$；每轮 $i$ 增加 1，$V$ 严格减小。还需假设 $n$ 有限且 `i + 1` 不溢出（例如 $n$ 不超过机器整数上界）。

</details>

### 2.3 循环不变式的构造方法

找不变式是演绎验证中最需要经验的部分。常用策略：

- **从后置条件反推**：后置条件通常形如「结果等于某个数学函数」，在循环中把它参数化为「当前变量满足部分结果」。
- **连接变量关系**：`s = sum(A[0..i))`、`i + j = n`、`p * q + r = a` 等守恒关系。
- **加入边界约束**：`0 <= i <= n`、数组下标合法、指针非空。
- **固定模板**：对计数循环，围绕 `i`、剩余量、已处理集合构造不变量；对链表/树遍历，围绕已访问区域与待处理区域构造。

不变量必须满足三个条件：**足够强**以推出后置条件，**足够弱**以在循环体执行后仍保持，同时**包含必要的边界**使循环体内的访问合法。过弱的不变量无法推出结论，过强的不变量无法通过保持性检查。

### 例题 2：阶乘循环

```text
f := 1; i := 1
while i <= n:
    f := f * i
    i := i + 1
```

写出前置条件、循环不变式、变式与后置条件。

<details><summary>Check Solution</summary>

- 前置条件：$n \ge 0$（且乘法不溢出，或使用无界整数模型）。
- 不变式：
  $$I \equiv 1 \le i \le n + 1 \land f = (i - 1)!$$
  其中约定 $0! = 1$。
- 初始化：$i=1, f=1$，有 $1 \le 1 \le n+1$ 且 $f = 0! = 1$。
- 保持性：若 $i \le n$，执行后 $i' = i+1$，$f' = f \cdot i = (i-1)! \cdot i = i! = (i'-1)!$，且 $1 \le i' \le n+1$。
- 终止性：变式 $V = n + 1 - i$，在循环条件 $i \le n$ 下 $V \ge 1$，每轮减 1。
- 退出时 $i = n+1$（由 $i \le n+1$ 且 $\neg(i \le n)$），故 $f = n!$。

</details>

---

## 3. 验证条件生成与自动化

### 3.1 从带注释程序到逻辑公式

演绎验证器通常先做**验证条件生成 (VCG)**：从每个赋值的 $\operatorname{wp}$ 开始，把控制流合并成逻辑蕴含，最后交给 SAT/SMT 求解器证明。典型工作流是：

```text
程序设计 + 断言/不变式
        │
        ▼
  解析为程序中间表示 (IR/AST)
        │
        ▼
  wp / 验证条件生成 (VCG)
        │
        ▼
  SMT 求解器检查 ¬VC 是否可满足
     ├── unsat → 验证条件成立
     └── sat   → 找到反例模型，回溯到路径或不变式
```

现代工具如 Dafny、Why3、CBMC、Frama-C、Verus 等，都围绕这条管线提供不同程度的能力：有的验证命令式代码中的断言与循环，有的验证 C/Java 程序的内存安全，有的把 Rust 的所有权与借用规则形式化。

### 3.2 一个微型 WP 计算器

下面的 Python 示例实现一个极简表达式与语句的 `wp` 计算器。为了聚焦核心思想，它把循环的不变式作为外部注释传入，且只处理无副作用的整数表达式。

```python
# wp_demo.py —— 极简最弱前置条件计算器（表达式用元组表示）
# 支持：('var', 'x') | ('int', 1) | ('add', e1, e2) | ('lt', e1, e2)
Expr = tuple

def subst(expr: Expr, var: str, replacement: Expr) -> Expr:
    """在表达式 expr 中把变量 var 替换为 replacement。"""
    kind = expr[0]
    if kind == 'var':
        return replacement if expr[1] == var else expr
    if kind == 'int':
        return expr
    if kind == 'not':
        return ('not', subst(expr[1], var, replacement))
    return (kind, subst(expr[1], var, replacement), subst(expr[2], var, replacement))

def wp_assign(var: str, expr: Expr, post: Expr) -> Expr:
    return subst(post, var, expr)

def wp_seq(stmts: list, post: Expr) -> Expr:
    for var, expr in reversed(stmts):
        post = wp_assign(var, expr, post)
    return post

def wp_if(cond: Expr, s1: list, s2: list, post: Expr) -> Expr:
    return ('and',
            ('implies', cond, wp_seq(s1, post)),
            ('implies', ('not', cond), wp_seq(s2, post)))

def wp_while(pre: Expr, invariant: Expr, cond: Expr, body: list, post: Expr) -> tuple:
    """返回三条验证义务：(前置蕴含不变式, 保持不变式, 退出蕴含后置条件)。"""
    preserve = wp_seq(body, invariant)
    return (
        ('implies', pre, invariant),
        ('implies', ('and', invariant, cond), preserve),
        ('implies', ('and', invariant, ('not', cond)), post),
    )
```

在一个更完整的实现中，还需把逻辑公式中的蕴含、合取交给 SMT 求解器，或者构造具体的前置条件表达式。下面的 Z3 示例验证一个 `max` 函数：对所有整数输入，返回值都不小于两个参数。

```python
from z3 import Ints, If, Solver, Not, unsat

def max_impl(a, b):
    return If(a >= b, a, b)

x, y = Ints('x y')
s = Solver()
# 尝试找到反例：结果不满足 >= x 或 >= y
s.add(Not((max_impl(x, y) >= x) & (max_impl(x, y) >= y)))
print(s.check())  # 输出: unsat，说明性质对所有整数成立

# 对比：若把 If 条件写反（if a < b then a else b），则反例可满足
```

这类自动验证依赖 SMT 求解器的能力边界：线性算术、位向量与部分数组/字符串理论较成熟；非线性算术、浮点误差、复杂循环不变式推断与大规模并发验证仍可能需要人工参与或专门工具。

---

## 4. 模型检测：穷举有限状态

### 4.1 状态迁移系统与性质

模型检测通常把并发系统建模为**状态迁移系统** $M = (S, S_0, T, L)$：

- $S$：有限状态集合；
- $S_0 \subseteq S$：初始状态；
- $T \subseteq S \times S$：迁移关系；
- $L: S \to 2^{AP}$：状态上的原子命题标号。

性质可以用线性时序逻辑 (LTL) 或计算树逻辑 (CTL) 表示：

| 性质 | 直觉 | LTL 示意 | 例子 |
|------|------|----------|------|
| 安全性 | 坏事永不发生 | $\Box \neg bad$ | 两个进程不会同时处于临界区 |
| 活性 | 好事最终发生 | $\Box(request \Rightarrow \Diamond response)$ | 每个请求最终得到响应 |
| 公平性 | 前提条件被持续满足时 | $\Box\Diamond enabled \Rightarrow \Box\Diamond taken$ | 强公平下每个持续可执行进程最终执行 |

安全性与活性的验证技术不同：安全性违规有有限前缀反例，容易通过状态空间搜索发现；活性违规可能只在无限执行中出现，需要检测强连通分量中的「坏循环」。

### 4.2 显式状态模型检测算法

对有限状态系统，最基本的模型检测算法是：

1. 从初始状态集合开始做 BFS/DFS，记录已访问状态；
2. 每次迁移后检查安全性性质；
3. 若发现违规，沿父指针回溯反例路径；
4. 若所有可达状态都满足安全性，则证明该模型在全部可达执行中安全。

显式状态法非常适合协议状态机、互斥算法与小型控制逻辑的教学与验证，但对真实并发程序会遭遇**状态爆炸**：$n$ 个进程、每个进程 $m$ 个控制位置，状态数可达 $m^n$；再加上共享变量、消息队列与局部变量，规模更不可控。

### 4.3 代码实现：Peterson 互斥的模型检测

考虑两个进程的 Peterson 互斥算法。每个进程维护 `flag[i]` 表示想进入临界区，并用 `turn` 决定竞争时的优先级。下面的代码用 BFS 穷举状态，检查「两个进程不会同时在临界区」。

```python
from collections import deque

# 状态: (pc0, pc1, flag0, flag1, turn)
# pc: 0=初始, 1=置 flag, 2=等待, 3=临界区
START = (0, 0, False, False, 0)

def transitions(state, use_peterson=True):
    pc0, pc1, f0, f1, turn = state
    out = []

    # 进程 0 的下一步
    if pc0 == 0:
        out.append((1, pc1, True, f1, turn))
    elif pc0 == 1:
        out.append((2, pc1, f0, f1, 1))
    elif pc0 == 2:
        allowed = (not use_peterson) or not (f1 and turn == 1)
        if allowed:
            out.append((3, pc1, f0, f1, turn))
    elif pc0 == 3:
        out.append((0, pc1, False, f1, turn))

    # 进程 1 的下一步
    if pc1 == 0:
        out.append((pc0, 1, f0, True, turn))
    elif pc1 == 1:
        out.append((pc0, 2, f0, f1, 0))
    elif pc1 == 2:
        allowed = (not use_peterson) or not (f0 and turn == 0)
        if allowed:
            out.append((pc0, 3, f0, f1, turn))
    elif pc1 == 3:
        out.append((pc0, 0, f0, False, turn))

    return out

def check_mutex(use_peterson=True):
    parent = {START: None}
    q = deque([START])
    while q:
        state = q.popleft()
        pc0, pc1, *_ = state
        if pc0 == 3 and pc1 == 3:
            path = []
            cur = state
            while cur is not None:
                path.append(cur)
                cur = parent[cur]
            return False, path[::-1], len(parent)
        for nxt in transitions(state, use_peterson):
            if nxt not in parent:
                parent[nxt] = state
                q.append(nxt)
    return True, None, len(parent)

safe, witness, visited = check_mutex(use_peterson=True)
print("Peterson 模型互斥安全:", safe, "可达状态数:", visited)
unsafe, bad_path, _ = check_mutex(use_peterson=False)
print("去掉 turn 机制后的安全:", unsafe)
print("反例长度:", len(bad_path) if bad_path else None)
```

运行后，Peterson 版本返回 `safe = True`；去掉 `turn` 判断的版本返回 `safe = False` 并给出反例路径，说明「只设置 `flag` 而不做优先级协调」不能保证互斥。该模型为了教学把读写操作原子化；真实程序还要考虑内存模型、编译器重排与弱一致性，因此不能直接把模型检测结论当成机器码级的互斥证明。

### 4.4 状态爆炸与缓解技术

模型检测工具通过多种技术扩大可处理规模：

| 技术 | 思路 | 适用场景 |
|------|------|----------|
| 符号化方法 (BDD/SAT) | 用布尔函数表示状态集合，批量做前像/后像 | 变量多但结构规则 |
| 有界模型检测 (BMC) | 只检查长度不超过 $k$ 的执行路径，编码成 SAT/SMT | 快速找 bug、硬件与嵌入式 |
| CEGAR | 先抽象、发现反例再细化，迭代逼近真实反例 | 软件模型检测、大状态空间 |
| 偏序归约 | 对独立并发事件只探索一种顺序 | 并发线程交错 |
| 对称约简 | 等价进程交换对称 | 多进程协议 |
| 组合验证 | 分模块验证并证明环境假设 | 层次化系统 |

即便如此，模型检测的结果始终受**模型定义**限制：如果模型遗漏了某个环境输入或硬件行为，验证通过也不能保证真实系统在所有场景下正确。

---

## 5. 抽象解释：用抽象域近似状态空间

### 5.1 具体域、抽象域与可靠性

抽象解释把程序状态集合映射到可计算的抽象值。形式化地，若具体状态集合为 $C$，抽象域为 $D$，则有：

- **抽象化函数** $\alpha: 2^C \to D$；
- **具体化函数** $\gamma: D \to 2^C$；
- **可靠性**：对具体状态集合 $X$，要求 $X \subseteq \gamma(\alpha(X))$。

分析在每个程序点上用抽象状态近似具体状态，并按程序操作设计**抽象迁移函数**。若最终抽象结果证明某性质（例如数组下标始终在界内），则由可靠性可知所有具体执行也满足该性质。

### 5.2 区间抽象域

最直观的抽象域是区间域：用 $[l, u]$ 表示整数变量可能取值的范围，其中 $l$ 可为 $-\infty$、$u$ 可为 $+\infty$。例如：

- 具体集合 $\{2, 5, 7\}$ 抽象为 $[2, 7]$；
- 加法迁移：$[l_1, u_1] + [l_2, u_2] = [l_1 + l_2, u_1 + u_2]$；
- 乘法迁移：取四个端点乘积的最小值与最大值；
- 比较 $x \le y$：若 $u_x \le l_y$，则可断定恒真；若 $l_x \gt u_y$，则恒假；否则未知。

区间域计算高效，但**不保留变量之间的关联**。例如 `x = y` 后区间域可能分别记录 $x \in [0, 10]$、$y \in [0, 10]$，无法推出 $x - y = 0$；对相关条件 `if x > 5` 也只能做有限精化。更精细的域（八边形域、多面体域、线性规划域）能表达部分关系，代价是计算复杂度更高。

### 5.3 不动点与加宽

循环分析需要求抽象状态的不动点。以区间域为例，假设循环前 $i \in [0, 0]$，循环体执行 `i := i + 1`，直接迭代会得到：

$$[0,0] \to [0,1] \to [0,2] \to \cdots$$

无限次迭代仍不终止。工程上使用**加宽 (Widening)** 强制收敛：若区间上界不断增大，则直接提升到 $+\infty$，之后再用**收窄 (Narrowing)** 结合循环条件恢复部分精度。例如：

```text
迭代 1: i ∈ [0, 0]
迭代 2: i ∈ [0, 1]
迭代 3: 发现上界增长 → 加宽为 [0, +∞)
结合循环条件 i < n → 在循环体内精化为 i ∈ [0, +∞) ∩ (-∞, n-1] = [0, n-1]
```

由此可证明：若 `n` 有界且数组长度为 `n`，循环体内访问 `A[i]` 时 $0 \le i \le n-1$，不会越界。但若循环体还修改了数组长度变量，或存在复杂指针别名，区间分析可能无法恢复精度，产生误报。

### 5.4 代码：区间迁移函数

```python
INF = float('inf')

def add_interval(a, b):
    lo, hi = a[0] + b[0], a[1] + b[1]
    return (lo, hi)

def mul_interval(a, b):
    candidates = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]]
    return (min(candidates), max(candidates))

def intersect(a, b):
    lo, hi = max(a[0], b[0]), min(a[1], b[1])
    return None if lo > hi else (lo, hi)

def widen(old, new):
    lo = old[0] if new[0] >= old[0] else -INF
    hi = old[1] if new[1] <= old[1] else INF
    return (lo, hi)

# 示例：x ∈ [1,4], y ∈ [2,3]
print(add_interval((1, 4), (2, 3)))     # (3, 7)
print(mul_interval((-2, 3), (1, 4)))    # (-8, 12)
print(widen((0, 1), (0, 5)))            # (0, inf)
```

抽象解释的工业应用包括编译器优化中的范围分析、缓冲区越界检查、未初始化变量检测与并发锁分析等；但绝大多数生产工具是**尽力而为**的：分析结果为「安全」时可信（在假设内），为「警告」时仍需人工判断。

---

## 6. 证明辅助与交互式定理证明

### 6.1 从逻辑到可检查证明

交互式定理证明器（Coq、Lean、Isabelle/HOL、Agda、F* 等）把定义、定理与证明写成形式化文本，由小型**证明内核 (Proof Kernel)** 逐步检查每一步推导。其可信基通常包括：

- 证明内核本身（检查能力正确性）；
- 逻辑基础与公理（如经典逻辑、选择公理、函数外延性）；
- 解析器与前端工具（生成证明项时可能出错，但内核会拒绝不合格证明）；
- 对底层计算模型（整数、浮点、硬件）的建模假设。

Curry–Howard 同构揭示：在依赖类型系统中，**命题对应类型，证明对应程序**。构造一个类型为 $P$ 的项，就相当于构造 $P$ 的证明；类型检查器同时充当证明检查器。这也是 Lean、Coq 等系统能够兼具编程语言与证明助手能力的基础。

### 6.2 Lean 4 示例：命题逻辑与自然数

下面的 Lean 4 片段展示最基础的证明写法：用 `example` 表示待证命题，用 `exact` 或策略 (tactic) 组合证明项。

```lean
-- 命题逻辑：由 p 与 q 的证明构造 p ∧ q 的证明
example (p q : Prop) (hp : p) (hq : q) : p ∧ q :=
  And.intro hp hq

-- 命题逻辑：析取交换律
example (p q : Prop) : p ∨ q → q ∨ p := by
  intro h
  cases h with
  | inl hp => exact Or.inr hp
  | inr hq => exact Or.inl hq

-- 自然数加法与归纳证明示意（使用 Lean 内置 Nat）
def add : Nat → Nat → Nat
  | n, Nat.zero => n
  | n, Nat.succ m => Nat.succ (add n m)

theorem zero_add (n : Nat) : add Nat.zero n = n := by
  induction n with
  | zero => rfl
  | succ m ih => simp [add, ih]
```

真实项目中的证明远不止命题逻辑：需要先定义状态机、数据结构不变量、程序语义与性质，再证明实现满足规范。证明成本主要来自**规范定义与不变量设计**，而不仅是最后的 tactic 脚本。

### 6.3 Dafny：面向程序的演绎验证

Dafny 将程序、前置/后置条件、循环不变式与终止度量写在一起，由验证器生成验证条件交给 Z3。例如：

```dafny
method Max(a: int, b: int) returns (m: int)
  ensures m >= a && m >= b
  ensures m == a || m == b
{
  if a >= b {
    m := a;
  } else {
    m := b;
  }
}

method SumUpTo(n: int) returns (s: int)
  requires n >= 0
  ensures s == n * (n + 1) / 2
{
  var i: int := 0;
  s := 0;
  while i < n
    invariant 0 <= i <= n
    invariant s == i * (i + 1) / 2
    decreases n - i
  {
    i := i + 1;
    s := s + i;
  }
}
```

Dafny 会自动检查 `ensures`、`invariant` 与 `decreases`；如果验证失败，它会给出无法证明的验证条件或反例模型，帮助开发者定位遗漏的不变式或边界条件。类似工具还有 Verus（Rust）、Frama-C/ACSL（C）、Why3 与 KeY（Java）。

### 6.4 工具选择与证据边界

| 工具/方法 | 适用对象 | 自动化程度 | 主要成本与边界 |
|-----------|----------|------------|----------------|
| 类型检查器 | 语言级结构性质 | 高 | 表达力受类型系统限制 |
| 静态分析 / 抽象解释 | 全程序范围性质 | 高 | 误报、精度受限 |
| 模型检测 | 并发协议、有限状态控制 | 中高 | 状态爆炸、模型忠实性 |
| Dafny / Verus / Frama-C | 带注释程序与核心算法 | 中 | 需写规范与循环不变式 |
| 交互式定理证明 | 数学化系统模型、复杂规范 | 低（人工证明） | 学习曲线与建模成本高 |
| 运行时监控 | 线上安全性质 | 高 | 只能检测实际触发 |

形式化验证最有价值的用法通常不是「证明整个产品没有 bug」，而是：

1. 验证**安全关键不变量**（例如互斥、内存安全、事务隔离、协议一致性）；
2. 验证**核心算法**对所有输入的正确性；
3. 通过模型检测在**设计早期**发现并发协议中的反例；
4. 将形式化规范作为测试预言与实现之间的**可信桥梁**。

---

## 7. 例题与练习

### 例题 3：数组最大值的前置条件与循环不变式

```text
m := A[0]
i := 1
while i < n:
    if A[i] > m:
        m := A[i]
    i := i + 1
```

假设 $n \ge 1$，写出循环不变式，并证明退出时 $m = \max_{0 \le k \lt n} A[k]$。

<details><summary>Check Solution</summary>

取不变式：
$$I \equiv 1 \le i \le n \land m = \max_{0 \le k \lt i} A[k]$$

- **初始化**：$i = 1$，$m = A[0] = \max_{0 \le k \lt 1} A[k]$，且 $1 \le 1 \le n$。
- **保持性**：设 $I$ 且 $i \lt n$。若 $A[i] \le m$，则 $m$ 不变；否则 $m$ 更新为 $A[i]$。两种情况下都有新的 $m = \max_{0 \le k \lt i+1} A[k]$，且 $i' = i+1 \le n$。
- **退出性**：循环退出时 $i = n$，于是 $m = \max_{0 \le k \lt n} A[k]$。
- **终止性**：变式 $n - i$ 在每轮严格减 1。

</details>

### 练习 1：二分查找的规范与终止性

对有序数组 `A[0..n-1]`，二分查找返回目标值 `x` 的下标，找不到返回 `-1`。请写出：

1. 前置条件与后置条件；
2. 维护搜索区间的循环不变式；
3. 循环变式，并说明哪些边界细节容易导致死循环或整数溢出。

<details><summary>Check Solution</summary>

- 前置条件：$n \ge 0$，且对所有 $0 \le i \lt j \lt n$ 有 $A[i] \le A[j]$（非降序）。
- 后置条件：若存在下标 $k$ 使 $A[k] = x$，则返回其中一个合法下标；否则返回 $-1$。
- 常用写法维护半开区间 `[lo, hi)`：不变式包括：
  - $0 \le lo \le hi \le n$；
  - 若 $x$ 存在于数组中，则存在 $k \in [lo, hi)$ 使 $A[k] = x$。
- 每轮取 `mid = lo + (hi - lo) // 2`，缩小为 `[lo, mid)` 或 `[mid+1, hi)`，区间长度严格减小，因此可取变式 `hi - lo`。
- 易错点：使用 `mid = (lo + hi) // 2` 在极大下标时可能溢出（应写 `lo + (hi - lo) // 2`）；当 `lo < hi` 时若更新为 `lo = mid` 且 `mid = lo` 会死循环；空数组时不能访问 `A[0]`。

</details>

### 练习 2：抽象解释的精度与误报

考虑程序：

```text
i := 0
while i < 100:
    a[i] := i
    i := i + 1
```

已知数组 `a` 长度为 100。区间域分析能否证明 `a[i]` 不越界？如果循环条件改为 `i <= 100`，分析结果会发生什么？

<details><summary>Check Solution</summary>

- 在进入循环时 $i=0$，循环条件 $i \lt 100$ 将区间限制为 $[0, 99]$，而循环体执行发生在条件检查之后、`i` 增加之前，因此访问 `a[i]` 时 $0 \le i \le 99$，区间分析可以证明不越界。
- 若条件为 `i <= 100`，区间分析只能推出循环体内 $i \in [0, 100]$；数组长度是 100，合法下标为 $[0, 99]$，因此会出现「可能越界」的警告。这个警告是真实的：当 $i=100$ 时确实越界。
- 若循环体中的写入发生在 `i := i + 1` 之后，则进入循环时 $i$ 的条件与访问时范围不同，需要重新按程序点计算；若工具无法表达变量间关系或路径条件，则可能产生误报，需要人工检查或使用更精细的抽象域。

</details>

### 练习 3：模型检测中的性质选择

在一个「请求—响应」协议中，应如何用安全性 (Safety) 与活性 (Liveness) 分别表达需求？如果模型检测发现一个反例路径，你会如何判断它是真实 bug 还是模型抽象导致的？

<details><summary>Check Solution</summary>

- **安全性**：例如「响应不会在请求之前发生」「同一资源不会被两个持有者同时占用」；违规可由有限路径见证。
- **活性**：例如「每个被接受的请求最终都会得到响应且状态可恢复」；通常在公平调度假设下表示为 $request \Rightarrow \Diamond response$。
- 判断反例：先沿反例路径逐状态对照真实实现与协议文档，检查模型中是否存在不现实的原子性假设、遗漏的变量或过度抽象；若反例路径在真实系统执行中可复现，则为真实缺陷；若路径依赖模型未约束的调度或环境行为，则需要补充假设或细化模型后重新运行，不能直接忽略。

</details>

---

## 8. 小结

形式化方法提供了一条从「测试发现错误」走向「在模型内证明性质」的路径。其核心结构可以概括为：

```text
需求 → 精确规范 (pre/post、安全/活性)
     → 系统模型 (程序、状态迁移、抽象域)
     → 证明或搜索 (Hoare/wp、模型检测、抽象解释、证明助手)
     → 反例/验证条件 → 修正程序或模型
     → 明确假设与能力边界
```

实践建议：

- 先用**轻量形式化**（断言、类型、性质测试）明确需求与不变量，再决定是否投入重型证明；
- 对并发协议优先使用模型检测寻找反例，对核心算法与安全性质使用演绎验证或证明助手；
- 把形式化规范与测试预言、实现代码保持同步，避免规范与现实脱节；
- 始终写清楚验证所依赖的假设：整数模型、内存模型、公平性与环境契约。

继续学习可参考：[类型系统](/docs/cs/pl/type-systems) 中的进度与保持定理、[操作系统：同步与死锁](/docs/cs/os/synchronization) 中的并发协议与不变式、[测试与质量保证](/docs/cs/software-engineering/testing-and-quality) 中的测试预言与性质测试，以及 [计算机系统安全](/docs/cs/system-security) 中的信任边界与隔离假设。
