---
title: 图灵机与可计算性 (Turing Machines & Computability)
description: 从图灵机的形式定义、模型等价性与通用图灵机，到停机问题的对角化证明、映射归约、Rice 定理与递归定理
---

# 图灵机与可计算性：从机械计算到不可判定边界

> **教材化导言**：把有限自动机的「有限状态、只能读」改成「无限纸带、可读写、可左右移动」，我们就得到了**图灵机 (Turing Machine)**——「机械计算」最纯粹的形式化。图灵机引出两个颠覆性的结论：第一，存在一台**通用图灵机** $U$ 可以模拟任意图灵机，这就是「存储程序计算机」的理论原型；第二，存在**不可判定**的问题——没有任何算法能对一切输入停机并给出正确回答。本篇的学习目标：掌握图灵机的形式定义与格局推演，会证明单带 / 多带 / 非确定的等价性，能独立完成停机问题的对角化证明与若干典型的映射归约，并理解 Rice 定理与递归定理的意义。前置知识：自动机与形式语言（[自动机与形式语言](/docs/cs/theory/automata-and-formal-languages)）、集合的势与对角化论证。

<KnowledgeCard type="info" title="核心定义">

**图灵机**是七元组 $M = (Q, \Sigma, \Gamma, \delta, q_{\text{start}}, q_{\text{acc}}, q_{\text{rej}})$：状态集 $Q$、输入字母表 $\Sigma$、带字母表 $\Gamma \supseteq \Sigma$（含空白符 $\sqcup$）、转移函数
$$
\delta: Q \times \Gamma \longrightarrow Q \times \Gamma \times \{\mathrm{L}, \mathrm{R}\},
$$
以及三个指定状态 $q_{\text{start}}, q_{\text{acc}}, q_{\text{rej}}$（其中 $q_{\text{acc}}, q_{\text{rej}}$ 无出边，进入即**停机**）。纸带在两侧无限、被划分为格子，每个格子存一个 $\Gamma$ 中的符号，读写头每次只读写一格。

**停机**：从起始格局 $q_{\text{start}} w$ 出发，经有限步进入 $q_{\text{acc}}$（接受）或 $q_{\text{rej}}$（拒绝）。若 $M$ 对所有输入都停机，称 $M$ 是**判定器 (decider)**，$L(M)$ 称为**可判定语言（递归语言）**；若只要求「$w \in L$ 时停于接受，$w \notin L$ 时可拒绝或永不停机」，称 $L$ **图灵可识别 / 递归可枚举**。

</KnowledgeCard>

---

## 1. 形式化定义与模型等价性

### 1.1 格局与计算历史

**格局 (configuration)** 由「带内容 + 读写头位置 + 当前状态」构成，写作 $u\,q\,v$：$u$ 是头左侧的串，$v$ 是头及其右侧的串（从 $q$ 处开始读 $v$ 的首字符，$v$ 为空时读 $\sqcup$）。**起始格局**为 $q_{\text{start}} w$；**接受 / 拒绝格局**是状态为 $q_{\text{acc}}$ / $q_{\text{rej}}$ 的格局。一步计算 $C \vdash C'$ 由 $\delta$ 唯一确定，多步计算 $C \vdash^{*} C'$ 是 $\vdash$ 的自反传递闭包。

> **重要事实（确定性）**：对确定图灵机，给定输入后的格局序列**唯一**。因此「$M$ 不接受 $w$」包含两种截然不同的情形：停机拒绝，或永不停机——这种不对称性是后文一切不可判定性论证的根源。

**计算历史 (computation history)** 是格局序列 $C_0, C_1, \dots, C_T$。把序列排成表格（行对应时间、列对应纸带位置）即得 **tableau**：每个格子只依赖上一行相邻三格，这一「局部性」正是 Cook–Levin 定理能把「计算」写成布尔公式的关键（见 [计算复杂度理论](/docs/cs/theory/complexity-theory)）。

### 1.2 单带、多带与非确定的等价性

**定理（模型等价）**：单带图灵机、多带图灵机、非确定图灵机识别同一类语言（递归可枚举语言），判定同一类语言（递归语言）。

**(a) 多带 → 单带，用 `#` 分隔各带**。设 $M$ 有 $k$ 条带，构造单带 $S$：
- 编码：把 $k$ 条带的内容依次写成 $\# \text{带}_1 \# \text{带}_2 \# \cdots \# \text{带}_k \#$；在每个带区段中，把「虚拟读写头所在的那个符号」改写为它的**带点变体**（如 $\dot{a}$），以此记录每台虚拟头的位置；
- 一步模拟：$S$ 从左到右扫过整个编码区，记下被带点的 $k$ 个符号（即各虚拟头读到的符号），再依据 $M$ 的转移表确定新状态、新写入与新移动方向，然后**再次自左向右**扫描，更新各处带点符号、必要时扩展某个带区段；
- 正确性：编码是状态与 $k$ 条带的完全快照，一次「两趟扫描」恰好对应 $M$ 的一步，故模拟保持 $M$ 的接受结果；
- 代价：$M$ 跑 $t$ 步时编码总长 $O(t)$（初始长度加每步至多新增常数格），单带一次两趟扫描 $O(t)$，故总时间 $O(t^2)$，由 $t \mapsto t^2$ 可知可判定性不变。

**(b) 非确定 → 确定，用「搜索计算树」**。非确定图灵机 $N$ 的计算是一棵以初始格局为根的树（每个格局有有限个分支）。构造确定机 $D$：
- 对 $t = 1, 2, 3, \dots$ 重复：**深度优先搜索** $N$ 中从初始格局出发、长度至多 $t$ 的所有分支（每步用带分隔记录的分支编号回溯），若在限长内到达接受格局则接受；
- **正确性**：若存在接受路径，其长度有限为 $T$，则 $t \ge T$ 的某轮必然找到并接受；若不存在接受路径，则 $D$ 永不接受（可能永不停机）；
- **代价**：每轮搜索至多 $2^{O(t)}$ 个格局，故 $D$ 只保证「可识别」而不自动得到「可判定」——这解释了为什么非确定图灵机**不**直接给出判定器，判定性还要靠后面章节的复杂度类 $NP$ 来刻画（$NP$ 问题的长度-$t$ 搜索可以被验证者短证书替代）。

**(c) 其它等价变形**：双向无限带 ↔ 单向无限带（用折叠编码或端点标记）；字母表多于 $\{0,1\}$ ↔ 二进制编码；「转移函数可写 $\{\mathrm{L},\mathrm{R}\}$」↔ 允许不动。所有变形的模拟开销都是多项式，故**判定性、可识别性与多项式时间可判定性均不受影响**。

### 1.3 Church–Turing 论题与其它计算模型

历史上有许多「计算」的形式化：

| 模型 | 计算的基本动作 | 与图灵机的模拟关系 |
|------|----------------|---------------------|
| λ 演算 (Church) | β-归约 $(\lambda x. M)N \to M[x := N]$ | Church 数编码自然数，项编码配置，β-归约可被 TM 逐步模拟（反之亦然） |
| 递归函数 | 初始函数 + 复合 / 原始递归 / μ 算子 | 部分递归函数恰为 TM 可计算函数 |
| 寄存器机 | INC / DEC / JZ 三类指令 | 用「带格子计数」直接模拟寄存器；反向用寄存器数组模拟纸带 |
| 二计数器机 | 两个计数器 + 增减 | 用 $2^{c_1}3^{c_2}$ 的素因子指数编码两个计数器（Minsky） |
| 现代编程语言 | 赋值、条件、循环、递归 | 语法可编译为 TM 程序，因此「实际可编程」的语言都是图灵完备的 |

**Church–Turing 论题**：一个函数「直观上可计算」，当且仅当它可被图灵机计算。

> 它不是一条可证明的定理（因为「直观可计算」没有数学定义），而是一个**经验总结**：迄今为止每一个被提出的合理计算模型都被证明与图灵机等价，且没有任何人给出过「更强大但仍物理可实现」的模型（量子计算、DNA 计算等也都在图灵机的能力范围内）。

### 1.4 通用图灵机与编码

**编码**：固定一个二进制（或字母表 $\{0,1,\#\}$）编码方案，把图灵机的有向图结构写成串 $\langle M \rangle$，把输入写成串 $w$，配对为 $\langle M, w \rangle$。编码必须能**被机械地解析**（语法可检验），且不同对象的编码互不相同。

**定理（通用图灵机，Turing 1936）**：存在一台固定图灵机 $U$，使得对任意 $M$ 与输入 $w$
$$
U\bigl(\langle M, w \rangle\bigr) = M(w).
$$

**构造思想**：$U$ 的纸带划分成若干区域：**描述区**（存放 $\langle M \rangle$ 的转移表，作为只读「指令库」）、**模拟带区**（模拟 $M$ 的纸带，随 $M$ 的头移动而动态扩展）、**状态区**（记录 $M$ 当前状态与头位置）、**暂存区**（用于查表与回写）。每一步模拟：
1. 从状态区与模拟带读出 $(q, a)$；
2. 扫描描述区查找转移条目 $(q, a) \mapsto (q', b, \mathrm{d})$（编码非法则停机拒绝）；
3. 改写模拟带符号、移动虚拟头、更新状态缓存的编码，进入下一轮。

**代价**：$U$ 模拟 $M$ 的 $t$ 步，朴素实现为 $O(t^2)$（每步扫描描述区），用 Hennie–Stearns 的分块维护技巧可达 $O(t \log t)$；多带通用机则只需 $O(t)$。这一多项式 / 近线性开销不影响可计算性，却是复杂度类需要区分**模型**的根源。

> **意义**：$U$ 是「存储程序」思想的理论原型——**程序与数据同处一条纸带**。有了 $U$，「运行程序」「解释器」「虚拟机」「编译」才成为数学对象，后文的 $A_{TM}$、Rice 定理与递归定理也都建立在 $\langle M, w \rangle$ 编码之上。

---

## 2. 可判定性、不可判定性与归约

### 2.1 可判定 vs 可识别

**定理**：
1. $L$ 可判定 $\Rightarrow L$ 可识别（判定器本身就是识别器）；
2. **$L$ 可判定 $\iff$ $L$ 与 $\overline{L}$ 均可识别**；
3. 存在不可识别（因而不可判定）的语言，例如 $\overline{A_{TM}}$。

**证明 (2)**：($\Rightarrow$) 判定 $L$ 的机器取反输出就判定 $\overline L$。($\Leftarrow$) 设 $M_1$ 识别 $L$、$M_2$ 识别 $\overline L$。构造 $D$：在输入 $w$ 上**并行交替**模拟 $M_1$ 与 $M_2$ 各一步（dovetail）；$L$ 与 $\overline L$ 构成的不相容二分保证 $w$ 恰属其一，因此对应机器必在有限步内接受，此时 $D$ 输出相应答案并停机。故 $D$ 判定 $L$。$\blacksquare$

**例子（可识别但不可判定）**：$A_{TM} = \{\langle M, w\rangle \mid M \text{ 接受 } w\}$ 可识别：就是「在 $w$ 上模拟 $M$」的 $U$，若 $M$ 接受则接受；若 $M$ 拒绝或不停，$U$ 可能永不停机。而 $A_{TM}$ 不可判定（下节），故它与 $\overline{A_{TM}}$ 恰构成「一边可识别、一边不可识别」。

### 2.2 停机问题的不可判定性（对角化）

**定理**：$A_{TM}$ 不可判定。

**证明（对角化 / 自指反证）**：反设存在判定器 $H$，$H(\langle M, w\rangle)$ 接受当且仅当 $M$ 接受 $w$。构造新图灵机 $D$：
$$
D\bigl(\langle M \rangle\bigr) = \begin{cases}
\text{拒绝}, & \text{若 } H(\langle M, M \rangle) \text{ 接受}; \\
\text{接受}, & \text{若 } H(\langle M, M \rangle) \text{ 拒绝}.
\end{cases}
$$
$D$ 是合法的图灵机（它只调用 $H$ 这个「子程序」），于是可把 $D$ 自己的编码喂给它：考察 $D(\langle D \rangle)$。按 $H$ 的正确性，$H(\langle D, D \rangle)$ 接受 $\iff D$ 接受 $\langle D \rangle$；但按 $D$ 的定义，$D(\langle D\rangle)$ 接受 $\iff H(\langle D, D\rangle)$ 拒绝。两者矛盾。故 $H$ 不存在。$\blacksquare$

**几何直觉**：把所有图灵机排成行、所有串排成列，格子 $(i, j)$ 记录「第 $i$ 台机器是否接受串 $j$」；$D$ 的头号任务是让自己对应的那一行**沿对角线取反**，于是「$D$ 这一格只能与自己相反」——这正是康托尔对角线与罗素悖论的同构。

**两种停机定义的等价**：$HALT = \{\langle M, w\rangle \mid M \text{ 在 } w \text{ 上停机}\}$ 同样不可判定——若 $HALT$ 可判定，则用它先判断 $M$ 在 $w$ 上是否停机，停机后再模拟一步判断接受与否，就得到 $A_{TM}$ 的判定器，与定理矛盾。（严谨地说：$A_{TM} \le_m HALT$ 且 $HALT \le_m A_{TM}$，两者在归约意义下等价。）

**存在性（计数论证）**：所有图灵机可数（每个都是有限字符串），而所有语言是 $2^{\Sigma^*}$，不可数——所以「大多数」语言连图灵可识别都不是。这一非构造性论证只说明「存在」，对角化则把见证**造**了出来。

### 2.3 映射归约 (mapping reduction)

**定义**：设 $A, B \subseteq \Sigma^{*}$ 为语言。若存在**可计算**函数 $f: \Sigma^{*} \to \Sigma^{*}$，使得对一切 $x$
$$
x \in A \iff f(x) \in B,
$$
则记 $A \le_m B$（$A$ 映射归约到 $B$），$f$ 称为归约。

**定理（归约的使用）**：
1. $A \le_m B$ 且 $B$ 可判定 $\Rightarrow A$ 可判定：用 $B$ 的判定器 $R$ 和归约计算 $f$，得 $A$ 的判定器 $S(x) = R(f(x))$；
2. $A \le_m B$ 且 $A$ 不可判定 $\Rightarrow B$ 不可判定（定理 1 的逆否）；
3. **传递性**：$A \le_m B$ 且 $B \le_m C \Rightarrow A \le_m C$（复合 $g \circ f$ 仍可计算）。

**使用模板**（证明 $B$ 不可判定）：假设 $B$ 有判定器 $R$；对任意输入 $x$ 设计一个可计算的变换 $f$，把「$x$ 是否属于某个已知不可判定的 $A$」编码进「$f(x)$ 是否属于 $B$」；于是 $R \circ f$ 判定 $A$，与 $A$ 不可判定矛盾。关键点只有两个：**$f$ 必须可计算**，且 $f$ 的输出必须是**合法的 $B$ 实例编码**。

### 2.4 更多不可判定问题

**定理**：$E_{TM} = \{\langle M\rangle \mid L(M) = \varnothing\}$ 不可判定。

**证明**：$A_{TM} \le_m E_{TM}$。给定 $\langle M, w\rangle$，构造 $f(\langle M, w\rangle) = \langle M_w\rangle$，其中 $M_w$ 是如下机器：
$$
M_w(x) = \begin{cases}
\text{模拟 } M \text{ 于 } w,\ \text{接受当且仅当 } M \text{ 接受 } w, & x = w; \\
\text{立即拒绝}, & x \ne w.
\end{cases}
$$
于是 $L(M_w) = \{w\}$（当 $M$ 接受 $w$）或 $\varnothing$（其它情形）。因此
$$
\langle M, w\rangle \in A_{TM} \iff M \text{ 接受 } w \iff L(M_w) \ne \varnothing \iff \langle M_w\rangle \notin E_{TM},
$$
即 $f$ 是 $A_{TM} \le_m \overline{E_{TM}}$ 的归约；把判定 $E_{TM}$ 的机器取反输出便判定 $A_{TM}$，矛盾。$\blacksquare$

- **$NE_{TM} = \{\langle M\rangle \mid L(M) \ne \varnothing\}$ 可识别但不可判定**：可识别是因为可以**分期推进**（dovetail）枚举所有串与所有步数——对 $t = 1, 2, \dots$，模拟 $M$ 在所有长度 $\le t$ 的串上各跑 $t$ 步，一旦某次接受即接受；不可判定由上一条定理与「$L$ 可判定 $\iff L$ 与 $\overline L$ 可识别」推出（$E_{TM}$ 不可识别）。
- **$EQ_{TM} = \{\langle M_1, M_2\rangle \mid L(M_1) = L(M_2)\}$ 不可判定**：$E_{TM} \le_m EQ_{TM}$，取 $f(\langle M\rangle) = \langle M, M_\varnothing\rangle$，其中 $M_\varnothing$ 对一切输入拒绝，于是 $L(M) = L(M_\varnothing) \iff L(M) = \varnothing$。
- **其它经典不可判定问题**：$\{\langle M\rangle \mid L(M) \text{ 正则}\}$、$\{\langle M\rangle \mid L(M) \text{ 是二义 CFG}\}$、Post 对应问题 (PCP)、$\{\langle G_1, G_2\rangle \mid L(G_1) = L(G_2)\}$（CFG 等价性）——它们分散在语言、文法、字符串等不同领域，但都由 $\le_m$ 链回 $A_{TM}$。

### 2.5 Rice 定理

**定理（Rice）**：设 $\mathcal{P}$ 是由语言构成的**非平凡**性质（即存在语言 $L_1$ 具有 $\mathcal{P}$，也存在语言 $L_2$ 不具有 $\mathcal{P}$），则
$$
L_{\mathcal{P}} = \{\, \langle M\rangle \mid L(M) \text{ 具有性质 } \mathcal{P} \,\}
$$
是不可判定的。

**证明**：不加一般性设 $\varnothing \notin \mathcal{P}$（若 $\varnothing \in \mathcal{P}$，改证补性质 $\overline{\mathcal{P}}$，其判定器可由 $\mathcal{P}$ 的判定器取反得到）。取 $M_1$ 使 $L(M_1) \in \mathcal{P}$。构造归约 $f$：把 $\langle M, w\rangle$ 变成 $\langle N\rangle$，其中 $N$ 在输入 $x$ 上
$$
N(x):\quad \text{模拟 } M \text{ 于 } w;\ \text{若 } M \text{ 接受则转去模拟 } M_1 \text{ 于 } x\ (\text{输出其结论})，\ \text{若 } M \text{ 拒绝则拒绝}.
$$
若 $M$ 不接受 $w$（拒绝或永不停机），$N$ 对一切 $x$ 都不接受，即 $L(N) = \varnothing \notin \mathcal{P}$；若 $M$ 接受 $w$，则 $L(N) = L(M_1) \in \mathcal{P}$。因此 $M$ 接受 $w \iff L(N) \in \mathcal{P}$，$L_{\mathcal{P}}$ 的判定器可判定 $A_{TM}$，矛盾。$\blacksquare$

> **Rice 定理的边界**：它只对**语义性质**（只依赖 $L(M)$）生效。例如「$M$ 有 5 个状态」「$M$ 的转移表含某条边」是**语法性质**，直接检查编码即可判定，Rice 定理不适用；而「$L(M)$ 是正则的」「$L(M)$ 有限」「$L(M)$ 非空」等语义性质一律不可判定。

### 2.6 递归定理、自指与 quine

**递归定理（Kleene）**：对任意可计算函数 $t: \Sigma^{*} \to \Sigma^{*}$，存在图灵机 $F$ 使得
$$
F(w) = t\bigl(\langle F\rangle, w\bigr) \quad \text{对所有 } w.
$$
即图灵机可以「得到自己的描述」——自指在计算层面是合法的。

**证明思想（自复制模块）**：先构造一个能打印自身编码的机器 $B$（把 $\langle B\rangle$ 分成两半存进有限控制，用「打印 A、打印 A 的描述」的技巧），再把 $B$ 与「读取自己描述后调用 $t$」的部分拼接成 $F$。核心只用到「字符串可以被程序当作数据读取」这一事实（即 $U$ 的存在）。

**quine 程序**：递归定理在编程语言中的直接对应物是「打印自身源码、不含输入的程序」：

```python
s = 's = %r\nprint(s %% s)'
print(s % s)         # 输出恰好是这两行源码
```

运行后打印出的两行与源码完全一致：程序把「自己的描述」当作数据 `s`，再按模板拼接输出——这正是递归定理证明中「$B$ 打印自身编码」的代码化。

---

## 3. 代码实现：图灵机模拟器与停机判定演示（Python）

### 3.1 单带图灵机模拟器

```python
# tm.py —— 单带图灵机模拟器 + 步数预算与对角化演示
from dataclasses import dataclass

L, R, S = "L", "R", "S"
BLANK = "_"

@dataclass
class TM:
    start: str
    accept: str
    reject: str
    delta: dict                      # (状态, 读到符号) -> (新状态, 写入符号, 移动)
    trace: bool = False

    def run(self, input_str="", max_steps=20_000):
        """返回 (是否接受, 步数)；步数预算耗尽返回 (None, max_steps) 表示「未知」。"""
        tape = {i: ch for i, ch in enumerate(input_str)}
        head, state = 0, self.start
        for step in range(max_steps):
            if state == self.accept:
                return True, step
            if state == self.reject:
                return False, step
            sym = tape.get(head, BLANK)
            if self.trace:
                lo = min(min(tape, default=0), head) - 1
                hi = max(max(tape, default=0), head) + 2
                row = "".join(tape.get(i, BLANK) for i in range(lo, hi))
                print(f"  第{step:>3}步 状态={state:<3} 头={head:<3} |{row}|")
            move = self.delta.get((state, sym))
            if move is None:                     # 无定义转移 = 停机拒绝
                return False, step
            state, write, d = move
            if write == BLANK:
                tape.pop(head, None)
            else:
                tape[head] = write
            head += -1 if d == L else (1 if d == R else 0)
        return None, max_steps                  # 预算耗尽：不知道它是否会停机

def anbn():
    """识别 L = {a^n b^n | n >= 1}：用 X 标记已配对的 a，用 Y 标记已配对的 b。"""
    rules = [
        ("q0", "a", "q1", "X", R),   # 标记最左未配对的 a，向右找对应的 b
        ("q1", "a", "q1", "a", R),   # 跳过尚未处理的 a
        ("q1", "Y", "q1", "Y", R),   # 跳过已配对的 b
        ("q1", "b", "q2", "Y", L),   # 找到第一个未标记 b，标记后折返
        ("q2", "a", "q2", "a", L),   # 向左扫描回去
        ("q2", "Y", "q2", "Y", L),
        ("q2", "X", "q0", "X", R),   # 回到最左端，开始下一轮配对
        ("q0", "Y", "q3", "Y", R),   # 所有 a 都配上对 → 只应剩 Y 与空白
        ("q3", "Y", "q3", "Y", R),
        ("q3", BLANK, "qa", BLANK, R),
    ]
    return TM("q0", "qa", "qr", {(st, sy): (ns, wr, mv) for st, sy, ns, wr, mv in rules})

if __name__ == "__main__":
    m = anbn()
    for w in ["ab", "aabb", "aaabbb", "aab", "ba", ""]:
        ok, steps = m.run(w)
        print(f"{w!r:>10} -> 接受={ok}  步数={steps}")

    m.trace = True; m.run("ab"); m.trace = False   # 逐步推演：状态 + 读写头 + 纸带

    # 停机判定演示：同一台机器、同一输入，预算不同则结论可能是「未知」或「接受」
    w = "a" * 40 + "b" * 40
    print("预算 100 步    :", m.run(w, max_steps=100))
    print("预算 100000 步 :", m.run(w, max_steps=100_000))

    # 永不停止的机器：任何有限预算都只能得到「未知」，无法证明它不停机
    loop = TM("q", "qa", "qr", {("q", BLANK): ("q", BLANK, R)})
    print("死循环机器，预算 500 步:", loop.run("", max_steps=500))
```

```text
      'ab' -> 接受=True  步数=5
    'aabb' -> 接受=True  步数=13
  'aaabbb' -> 接受=True  步数=25
     'aab' -> 接受=False  步数=7
      'ba' -> 接受=False  步数=0
        '' -> 接受=False  步数=0
  第  0步 状态=q0  头=0   |_ab_|
  第  1步 状态=q1  头=1   |_Xb_|
  第  2步 状态=q2  头=0   |_XY_|
  第  3步 状态=q0  头=1   |_XY_|
  第  4步 状态=q3  头=2   |_XY__|
预算 100 步    : (None, 100)
预算 100000 步 : (True, 3281)
死循环机器，预算 500 步: (None, 500)
```

### 3.2 为什么「多跑几步」不能判定停机：对角化

上面的实验揭示了**有界模拟**的本质局限：给定步数预算 $B$，能判定的是「$M$ 在 $B$ 步内是否停机」，而不是「$M$ 是否停机」。对任意固定预算，总存在跑得比 $B$ 更久才停机的机器（例如把上面 `anbn()` 的输入加长），也总存在永不停机的机器——两者在有界模拟看来完全一样（都返回「未知」）。这不是工程问题，而是逻辑必然，其证明结构正是对角化：

```python
# ---------- 对角化：任何「总返回 bool」的停机判定器都会在某程序上答错 ----------
def diagonalize(H):
    """给定声称能判定任意程序是否停机的 H(prog)->bool，构造与其唱反调的程序 D。"""
    def D():
        if H(D):          # H 断言 D() 会停机
            while True:   # → D 偏要永远运行
                pass
        # H 断言 D() 不停机 → D 立即返回（即停机）
    return D

H_always_no = lambda prog: False     # 一个「朴素判定器」：一律回答「不停机」
D = diagonalize(H_always_no)
D()                                  # 立即返回：说明 D 实际停机
print("H_always_no 在 D 上答错：D 实际停机")
```

- 若 $H$ 是「一律回答停机」的判定器，则 `diagonalize(H)` 生成的 $D$ 进入死循环，$H$ 同样答错（此处不实际调用，否则程序不会终止）。
- 对任意「对一切输入都停机且返回 bool」的 $H$，这个构造都给出一个使 $H$ 出错的程序 $D$——**除非 $H$ 自己在某处不终止**（则它根本不是一个判定器）。这正是不存在全能停机判定器的代码化表述。

---

## 4. 教材化例题与解析

### 例题 1：设计判定 $\{w\#w \mid w \in \{0,1\}^{*}\}$ 的图灵机

**题目**：给出识别 $L = \{w\#w \mid w \in \{0,1\}^{*}\}$ 的图灵机的高层描述，说明它为什么停机，并估计运行步数的上界。

<details>
<summary>Check Solution</summary>

**高层描述**（记输入为 $w\#w'$，纸上字母表为 $\{0,1,\#, \sqcup, \dot{0}, \dot{1}, \dot{\times}\}$，用带点符号表示「已核对」）：
1. 从左端开始，反复扫描到 `#` 左侧最左边的未标记符号；
2. 把它标记（记下它是 `0` 还是 `1`），再向右越过 `#` 与所有已标记符号，找到右侧最左边未标记的符号；
3. 比较两者是否相同：不同则**立即拒绝**；相同则把它也标记，回头到第 1 步；
4. 当 `#` 左侧所有符号都标记完时，检查右侧是否也恰好全部标记完：若是则接受，否则拒绝（右侧多出字符，说明两侧长度不等）。

**为何停机**：每一轮至少新标记左侧的一个符号（严格单调），而左侧符号总数 $\le \lvert w \rvert$，因此最多 $\lvert w \rvert + 1$ 轮必停机。

**步数上界**：第 $k$ 轮扫描长度至多 $2n+1 \le 3n$（$n = \lvert w\#w' \rvert$），至多 $n$ 轮，故总步数 $O(n^2)$——这是一台**判定器**（$x \in L$ 时接受，$x \notin L$ 时拒绝），因此 $L$ 是可判定语言。

</details>

### 例题 2：$A_{TM}$ 到 $E_{TM}$ 的归约细节

**题目**：写出 $A_{TM} \le_m E_{TM}$ 的完整归约，逐条验证「当且仅当」的两个方向。

<details>
<summary>Check Solution</summary>

**归约函数**：$f(\langle M, w\rangle) = \langle M_w\rangle$，其中 $M_w$ 描述如下：
$$
M_w:\ \text{输入 } x;\quad
\text{若 } x \ne w \text{ 则拒绝};\quad
\text{若 } x = w \text{ 则模拟 } M \text{ 于 } w，\ M \text{ 接受则接受、拒绝则拒绝}.
$$

**可计算性**：由 $\langle M, w\rangle$ 写出 $M_w$ 的状态转换表只是机械的文本改写（新增「比较 $x$ 与 $w$」的有限状态，其后接 $M$ 的状态图并把 $M$ 的接受/拒绝出口保留），故 $f$ 可计算。

**两个方向**：
- 若 $\langle M, w\rangle \in A_{TM}$（$M$ 接受 $w$）：$M_w$ 在输入 $w$ 上停机并接受，故 $w \in L(M_w) \ne \varnothing$，即 $\langle M_w\rangle \notin E_{TM}$；
- 若 $\langle M, w\rangle \notin A_{TM}$（$M$ 拒绝 $w$ 或不停机）：对所有 $x \ne w$，$M_w$ 直接拒绝；对 $x = w$，$M_w$ 模拟 $M$ 于 $w$：若 $M$ 拒绝则拒绝，若 $M$ 不停机则 $M_w$ 也不停机（于是不接受 $w$）。两种情形都有 $L(M_w) = \varnothing$，即 $\langle M_w\rangle \in E_{TM}$。

因此 $\langle M, w\rangle \in A_{TM} \iff \langle M_w\rangle \notin E_{TM}$。若 $E_{TM}$ 可判定，则「先算 $f$、再判定 $E_{TM}$、最后取反」就判定了 $A_{TM}$，矛盾。$\blacksquare$

**易错点**：$M$ 在 $w$ 上**永不停机**的情形容易漏掉——此时 $M_w$ 在输入 $w$ 时也不停机，语言仍是 $\varnothing$，结论不变。

</details>

### 例题 3：用 Rice 定理批量判定「可否用 Rice」

**题目**：判断下列语言是否可判定，并说明理由：(a) $\{\langle M\rangle \mid L(M) \text{ 是正则语言}\}$；(b) $\{\langle M\rangle \mid M \text{ 恰有 5 个状态}\}$；(c) $\{\langle M\rangle \mid L(M) \text{ 是有限的}\}$；(d) $\{\langle M\rangle \mid M \text{ 在输入 } \varepsilon \text{ 上停机}\}$。

<details>
<summary>Check Solution</summary>

- **(a) 不可判定**：$\mathcal{P} = \{\text{正则语言}\}$ 非平凡（$\{0^n1^n\}$ 不正则、$\varnothing$ 正则），且只依赖 $L(M)$，Rice 定理直接给出不可判定。
- **(b) 可判定**：这是**语法性质**（看描述里的状态数量），只需扫描编码并计数，与计算 $L(M)$ 无关。它不依赖 $L(M)$ 本身（两台识别同一语言的机器可以状态数不同），故 Rice 定理不适用。
- **(c) 不可判定**：$\mathcal{P} = \{\text{有限语言}\}$ 非平凡（$\varnothing$ 有限、$\Sigma^{*}$ 无限），语义性质，Rice 定理给出不可判定。
- **(d) 不可判定，但需要小心**：「$M$ 在 $\varepsilon$ 上停机」**不是**关于 $L(M)$ 的纯语义性质（两台机器可以 $L(M)$ 相同而在 $\varepsilon$ 上一个停机一个不停），严格说 Rice 定理不能直接套用。改用归约：给定 $\langle M, w\rangle$，构造 $N$：输入 $x$ 时忽略 $x$，直接模拟 $M$ 于 $w$（接受则接受、拒绝则拒绝）。则 $N$ 在 $\varepsilon$ 上停机 $\iff M$ 在 $w$ 上停机，即 $HALT \le_m$ (d)，故 (d) 不可判定。

**结论**：用 Rice 定理前先问「这个性质只依赖 $L(M)$ 吗？它非平凡吗？」——两者皆是则一步得到不可判定；否则要回到具体构造做归约。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：有界步数为何不够

**题目**：证明：若一台单带图灵机在长度为 $n$ 的输入上于 $t$ 步内停机，则它访问过的纸带格数不超过 $t + n$。据此说明：为什么「跑 $t$ 步看看」不能充当停机判定器？

<details>
<summary>Check Solution</summary>

**证明**：初始时读写头位于第 1 格，初始占用的格数是 $n$（输入区）。每走一步，读写头至多移动到相邻的格，因此被访问过的格子集合按步数至多扩张 1 格：$t$ 步后访问过的格数 $\le 1 + t$（初始位置那一格起算，加上输入已占的区域可写作 $n + t$）。等价地：**停机计算的历史完全落在有限的 $t + n$ 个格子里**。

**结论**：对给定的预算 $B$，模拟 $B$ 步只能判定「是否在 $B$ 步内停机」。若返回「未停机」，机器可能在第 $B+1$ 步停，也可能永不停——两种情形在 $B$ 步的可观测行为上完全一致（都可构造出实例：把 $a^nb^n$ 的输入取成 $n$ 足够大，就会超过任意给定预算；而 `loop` 机器永远超过）。因此**不存在对一切机器都有限的统一预算**，停机判定器必须能对无限长的计算给出结论，而对角化证明这不可能。

</details>

### 练习 2：分期推进与可识别性的边界

**题目**：证明 $NE_{TM} = \{\langle M\rangle \mid L(M) \ne \varnothing\}$ 是图灵可识别的，并说明为什么 $E_{TM}$ 不可识别。

<details>
<summary>Check Solution</summary>

**$NE_{TM}$ 可识别**：构造识别器 $R$：对 $s = 1, 2, 3, \dots$，把 $s$ 视为 $\langle k, t\rangle$ 的配对（$k$ 枚举输入串、$t$ 是步数预算），模拟 $M$ 在串 $w_k$ 上运行 $t$ 步（若 $M$ 已提前停机则同理处理）；一旦某次模拟中 $M$ 接受，立即接受。因为「$L(M) \ne \varnothing$」等价于「存在串 $w_k$ 与步数 $t$ 使 $M$ 在 $w_k$ 上 $t$ 步内接受」，这样的 $(k, t)$ 终会在某一轮被枚举到，故 $R$ 对每个 $L(M) \ne \varnothing$ 的机器都最终接受。反之若 $L(M) = \varnothing$，$R$ 永不接受（可能永不停机）——这正是「可识别」允许的。

**为何 $E_{TM}$ 不可识别**：若 $E_{TM}$ 可识别，则 $E_{TM}$ 与 $\overline{E_{TM}} = NE_{TM}$ 都可识别，由 §2.1 的定理得 $E_{TM}$ 可判定，与 §2.4 的不可判定性矛盾。（这里的核心直觉是：验证「存在一个被接受的串」可以靠枚举搜索，而验证「没有任何串被接受」需要对无穷多个串同时确认，无法靠有限观察完成。）

</details>

### 练习 3：递归定理与 quine 的对应

**题目**：解释 `s = 's = %r\nprint(s %% s)'` 这段 quine 程序为何能打印自身，并指出它分别对应递归定理证明中的哪两个部件。

<details>
<summary>Check Solution</summary>

**运行过程**：`s` 的值是一个格式串，其中的 `%r` 是待填入「`s` 自身的 repr」的占位符。`print(s % s)` 做的是：用 `repr(s)` 替换 `%r`、把 `%%` 还原为 `%`。于是第一行打印出 `s = '...'`（字符串自身的字面量写法），第二行打印出 `print(s % s)`——两行合起来与源码逐字符相同。

**对应递归定理的两个部件**：
1. **$B$（自复制模块）**：字符串 `s` 同时充当「程序」与「数据」——它既是被打印的模板，又是模板的参数，对应递归定理中「一台机器同时持有自己描述的两份拷贝并打印出来」的技巧；
2. **$t$ 的作用（读取自身描述后处理）**：`print(s % s)` 把描述当作数据代入模板，对应定理中「机器读取自身编码 $\langle F\rangle$，再按任意可计算函数 $t$ 输出 $t(\langle F\rangle, w)$」。

因此 quine 不是把戏，而是「程序可以取得自身描述」这一递归定理事实的最小可执行证据；与之对称的是 §3.2 的对角化构造——那里 $D$ 也用 `H(D)` 引用自身，但目的相反：不是复制自己，而是制造矛盾。

</details>
