---
title: 自动机与形式语言 (Automata & Formal Languages)
description: 从字母表、DFA/NFA 与子集构造，到 Myhill–Nerode、泵引理、Chomsky 层级、CFG/CYK 与下推自动机
---

# 自动机与形式语言：从有限状态到上下文无关文法

> **教材化导言**：自动机理论研究一个精确的问题：**一台只有有限状态、没有（或只有栈式）辅助存储的机器，究竟能识别什么样的语言？** 答案是经典的三级台阶——**正则语言**（DFA = NFA = 正则表达式 = 3 型文法）→ **上下文无关语言**（PDA = CFG = 2 型文法）→ 更弱的边界（泵引理给出的「不许计数」约束）。本篇是整个计算理论的地基：图灵机是在自动机上「加一条可读写纸带」，复杂度理论则是在图灵机上「给资源记账」。学习目标：熟练执行子集构造、DFA 最小化、Thompson 构造与 CYK 算法，并能用泵引理写出严格的反证。前置知识：集合与关系、等价关系与划分、数学归纳法。

<KnowledgeCard type="info" title="核心定义">

**字母表** $\Sigma$ 是有限非空符号集；**串**是 $\Sigma$ 中符号的有限序列，空串记作 $\varepsilon$；$\Sigma^{*}$ 是全体串，$\Sigma^{+} = \Sigma^{*} \setminus \{\varepsilon\}$。

**语言** $L \subseteq \Sigma^{*}$ 是串的集合。基本运算包括并、交、差、连接与 Kleene 星：
$$
L_1 L_2 = \{xy \mid x \in L_1,\ y \in L_2\},\qquad
L^{*} = \bigcup_{k \ge 0} L^{k},\qquad L^{0} = \{\varepsilon\},\qquad L^{+} = L L^{*}.
$$

**确定性有限自动机 (DFA)** 是五元组 $M = (Q, \Sigma, \delta, q_0, F)$：$Q$ 为有限状态集，$\delta: Q \times \Sigma \to Q$ 为**全函数**（转移函数），$q_0 \in Q$ 为起始状态，$F \subseteq Q$ 为接受状态集。$M$ 识别的语言为
$$
L(M) = \{\, w \in \Sigma^{*} \mid \hat\delta(q_0, w) \in F \,\},
$$
其中**扩展转移函数** $\hat\delta: Q \times \Sigma^{*} \to Q$ 递归定义：$\hat\delta(q, \varepsilon) = q$，$\hat\delta(q, wa) = \delta\bigl(\hat\delta(q, w), a\bigr)$。称形如 $L(M)$ 的语言为**正则语言**。

</KnowledgeCard>

---

## 1. 形式化定义与推导

### 1.1 串与语言的运算

设 $w = a_1 a_2 \cdots a_n$，常见串运算：连接 $xy$、幂 $w^{k}$（$w^0 = \varepsilon$）、反转 $w^{R} = a_n\cdots a_1$、长度 $\lvert w \rvert$。它们按「逐点提升」的方式作用到语言上，得到语言的连接、幂、反转与**右商** $L/a = \{ x \mid xa \in L \}$。正则表达式的三条运算（并、连接、星）恰好对应其中三种最基本的构造，后面所有的「正则 → NFA」都是这三条运算的结构归纳。

### 1.2 NFA 到 DFA：子集构造与正确性证明

**非确定有限自动机 (NFA)** $N = (Q, \Sigma, \delta, q_0, F)$，其中 $\delta: Q \times (\Sigma \cup \{\varepsilon\}) \to 2^{Q}$。$N$ 接受 $w$ 当且仅当**存在**一条从 $q_0$ 读完 $w$ 到达 $F$ 中状态的路径——「存在性」是 NFA 与 DFA 的本质差别，也是其描述能力（而非计算能力）的来源。

**定理（子集构造）**：对任意 NFA $N$，存在 DFA $D$ 使 $L(D) = L(N)$。

**构造**：令 $\varepsilon\text{-closure}(T)$ 为从 $T$ 经任意条 $\varepsilon$ 边可达的状态集合。以 $Q$ 的子集为 $D$ 的状态：
$$
S_0 = \varepsilon\text{-closure}(\{q_0\}),\qquad
\delta_D(S, a) = \varepsilon\text{-closure}\!\Bigl(\bigcup_{q \in S} \delta_N(q, a)\Bigr),\qquad
F_D = \{\, S \subseteq Q \mid S \cap F \ne \varnothing \,\}.
$$
只保留从 $S_0$ 可达的子集（实现中常丢弃空集陷阱）。

**正确性证明**：对输入长度 $\lvert w \rvert$ 归纳，证明不变式
$$
\hat\delta_D(S_0, w) = \{\, q \in Q \mid \text{存在从 } q_0 \text{ 读完 } w \text{ 到达 } q \text{ 的路径} \,\}.
$$
- **基础**：$w = \varepsilon$，右侧按定义即 $\varepsilon\text{-closure}(\{q_0\}) = S_0$。
- **归纳**：设不变式对 $w$ 成立。读入 $wa$ 时，$\hat\delta_D(S_0, wa) = \delta_D\bigl(\hat\delta_D(S_0, w), a\bigr)$：先按归纳假设得到读完 $w$ 后可达的状态集合，再对符号 $a$ 取一步后继并做 $\varepsilon$-闭包，恰好等于「读完 $w$、经一条 $a$ 边、再走任意条 $\varepsilon$ 边」可达的全部状态。不变式得证。$\blacksquare$

于是 $w \in L(N) \iff$ 读完 $w$ 的可达集合含 $F$ 中状态 $\iff \hat\delta_D(S_0, w) \in F_D \iff w \in L(D)$，两语言相等。

<KnowledgeCard type="complexity" title="状态数上界 2^n 与紧性">

若 NFA 有 $n$ 个状态，子集构造至多产生 $2^{n}$ 个 DFA 状态（含空集陷阱时）。该上界是**紧的**：语言「倒数第 $k$ 个字符是 $a$」存在 $k+1$ 状态的 NFA，而任意 DFA 至少需 $2^{k}$ 个状态——每个长度小于 $k$ 的后缀都对应不同的右语言（Myhill–Nerode）。这正是「正则 → NFA 线性、NFA → DFA 指数」的根源，也解释了工业正则引擎为何常在 DFA 与 NFA 之间折中。

</KnowledgeCard>

### 1.3 $\varepsilon$-NFA 的平凡性

$\varepsilon$-NFA 不增加表达力：任何 $\varepsilon$-NFA 都能经子集构造（把 $\varepsilon$-闭包并入转移）变成 DFA，而 DFA 是其特例。$\varepsilon$ 边的价值在于**模块化构造**：Thompson 构造让每条正则运算都是「单入单出」的小部件，连接处用 $\varepsilon$ 边缝合，正确性归纳因此变得机械（工程落地见 [词法分析](/docs/cs/compilers/lexical-analysis)）。

### 1.4 DFA 最小化与 Myhill–Nerode 定理

**定义（可区分）**：设 $\delta$ 已补全为全函数。状态 $p, q$ 被串 $w$ **可区分**，若 $\hat\delta(p, w) \in F$ 与 $\hat\delta(q, w) \in F$ 恰有一个成立；若不存在这样的 $w$，称 $p, q$ **等价**（$p \equiv q$）。$\equiv$ 是等价关系且**右不变**：$p \equiv q \Rightarrow \delta(p, a) \equiv \delta(q, a)$。

**算法（划分细化 / Hopcroft 思想）**：
1. 初始划分 $\Pi_0 = \{ F,\ Q \setminus F \}$；
2. 取块 $A$ 与符号 $a$，若 $A$ 中状态经 $a$ 落入不同块，则把 $A$ 按 $\delta(\cdot, a)$ 所在块分裂——这是「可区分性」沿转移传播；
3. 直到所有块对每个符号都落在单一目标块，得 $\Pi_f$；每块收缩为一个状态即得商自动机。

**定理（Myhill–Nerode）**：语言 $L$ 的**右语言等价类**数目 $\bigl\lvert\{\, x^{-1}L \mid x \in \Sigma^{*} \,\}\bigr\rvert$ 恰等于识别 $L$ 的最小 DFA 的状态数（其中 $x^{-1}L = \{ y \mid xy \in L \}$）。因此最小 DFA 在状态重命名意义下**唯一**；若右语言类有无穷多个，则 $L$ 非正则。

**证明要点**：
- **下界**：若 DFA $M$ 识别 $L$，从 $q_0$ 读 $x$ 到达的状态 $q_x$ 满足 $y \in x^{-1}L \iff \hat\delta(q_x, y) \in F$，即右语言由状态唯一决定；右语言不同的 $x$ 必到达不同状态，故 $\lvert Q \rvert \ge$ 右语言类数。
- **上界**：「对应相同右语言」是使商自动机良定义的最粗右不变等价关系；划分细化得到的 $\Pi_f$ 即该等价关系的有限指数逼近，商自动机（块为状态、$\delta$ 诱导转移、含 $q_0$ 的块为起点、含 $F$ 的块为接受）识别 $L$。
- 两边夹逼即得最小性与唯一性。$\blacksquare$

<KnowledgeCard type="complexity" title="Hopcroft 最小化">

朴素划分细化最坏 $O(n^2)$；**Hopcroft 算法**用「分裂者 (splitter)」集合与「被处理符号」标记，只对被实际分裂的块重新计算，做到 $O(n \log n)$ 时间、$O(n)$ 空间。Flex、RE2、V8 的正则编译器都会在生成 DFA 后执行这一步压缩转移表。

</KnowledgeCard>

### 1.5 正则表达式与 Kleene 定理

**正则表达式**按归纳定义：$\varnothing$、$\varepsilon$、$a \in \Sigma$ 是正则表达式；若 $r_1, r_2$ 是，则 $r_1 \mid r_2$、$r_1 r_2$、$r_1^{*}$、$(r_1)$ 也是。语义 $L(r)$ 与语言运算同步归纳：$L(r_1 \mid r_2) = L(r_1) \cup L(r_2)$，$L(r_1 r_2) = L(r_1)L(r_2)$，$L(r^{*}) = (L(r))^{*}$。

**定理（Kleene）**：$L$ 是正则语言 $\iff$ 存在正则表达式 $r$ 使 $L = L(r)$。

**证明**：
- ($\Leftarrow$) **Thompson 构造**：对 $r$ 的语法树归纳构造单入单出的 $\varepsilon$-NFA $N(r)$。基本情形是一条 $a$ 边；连接用 $\varepsilon$ 边把两块首尾相接；并用新起点、新终点加 4 条 $\varepsilon$ 边并联两支；星用新起点/终点加回边实现「0 次或多次」。归纳假设 $L(N(r')) = L(r')$ 直接传递到三种运算，故 $L(N(r)) = L(r)$，且状态数为 $O(\lvert r \rvert)$。
- ($\Rightarrow$) **状态消去法（GNFA）**：把任意 DFA 改造成「单起点、单终点、边标正则表达式」的广义 NFA，逐步消去任一内部状态 $k$，用
$$
R_{ij}^{\text{new}} = R_{ij} \;\cup\; R_{ik}\,(R_{kk})^{*}\,R_{kj}
$$
把一切「经 $k$ 中转的路径」压缩为一条新边。每一步消去都不改变接受语言；消到只剩起终点时，$R_{\text{start},\text{accept}}$ 即所求正则表达式。$\blacksquare$

### 1.6 泵引理：精度与用法

**定理（泵引理）**：若 $L$ 是正则语言，则存在只依赖 $L$ 的**泵长度** $p \ge 1$，使得任意 $w \in L$ 若满足 $\lvert w \rvert \ge p$，都可写成 $w = xyz$ 且
$$
\text{(1) } \lvert xy \rvert \le p;\qquad
\text{(2) } \lvert y \rvert \ge 1;\qquad
\text{(3) } \forall i \ge 0,\ xy^{i}z \in L.
$$

**证明（抽屉原理）**：取 DFA 的状态数 $p$。读入 $w$ 的前 $p+1$ 个字符时，路径上必有两个时刻处于同一状态（鸽巢原理）。取第一次重复之前的整个前缀为 $xy$、两次重复之间的非空段为 $y$，则 $\lvert xy \rvert \le p$、$\lvert y \rvert \ge 1$；由于 $y$ 段从某状态出发又回到同一状态，删除或重复 $y$ 不改变终态，故 $xy^{i}z \in L$ 对所有 $i$ 成立。$\blacksquare$

**例题化用法**：证 $L = \{0^{n}1^{n} \mid n \ge 0\}$ 非正则。反设正则，泵长度 $p$，取 $w = 0^{p}1^{p} \in L$。由 (1) $\lvert xy \rvert \le p$ 知 $y$ 只含 $0$，由 (2) 设 $\lvert y \rvert = k \ge 1$。取 $i = 2$，得 $xy^{2}z = 0^{p+k}1^{p}$：$0$ 比 $1$ 多 $k$ 个，不属于 $L$，与 (3) 矛盾。$\blacksquare$

<KnowledgeCard type="warning" title="泵引理的使用精度">

泵引理是正则语言**必要**而非充分的条件：**量词顺序**为 $\exists p\ \forall w \in L\ (\lvert w \rvert \ge p)\ \exists$ 划分 $xyz\ \forall i\ (\cdots)$——对手给出 $p$，你挑 $w$，对手挑划分，你必须对**所有**划分推出矛盾。**常见失误**：选了短于 $p$ 的串、只对某一种划分推导、或取 $i = 1$ 导致平凡成立。**变式提示**：$\{ww \mid w \in \{0,1\}^{*}\}$ 需对 $y$ 跨越两半边界的情形分类；$\{0^{n^{2}}\}$ 需数论论证；$\{0^{n}1^{n}\}$ 是计数差的直线论证。反过来，若找不到矛盾的 $w$，**不能**推出语言正则。

</KnowledgeCard>

### 1.7 正则语言对基本运算的封闭性

**定理**：正则语言对并、交、补、连接、星、反转、同态封闭。

- **并、连接、星**：由正则表达式的语法封闭性直接得到（或用 NFA 加 $\varepsilon$ 边拼装）。
- **补**：先 DFA 化并**补全**转移函数（缺失转移指向非接受陷阱），再互换接受与非接受状态。
- **交**：乘积构造 $Q_1 \times Q_2$，$\delta\bigl((p,q), a\bigr) = \bigl(\delta_1(p,a), \delta_2(q,a)\bigr)$，$F = F_1 \times F_2$；状态数 $O(n_1 n_2)$。
- **反转与同态**：反转把 NFA 的边反向并交换起点/接受点，再子集构造回 DFA；同态把每条边上的符号替换为其像的正则表达式。

> 「补」为何不能对 NFA 直接做？NFA 的「不接受」指**所有**路径都失败，而简单取反得到的是「存在一条路径失败」，语义完全不同——这正是确定性对否定运算的关键价值。

### 1.8 Chomsky 语言层级

| 类型 | 名称 | 产生式形式 | 识别装置 | 成员问题 |
|------|------|-----------|----------|----------|
| 3 型 | 正则语言 | $A \to aB \mid a$（右线性） | 有限自动机 | $O(n)$ 扫描 |
| 2 型 | 上下文无关语言 | $A \to \gamma$，$\gamma \in (V \cup \Sigma)^{*}$ | 下推自动机（非确定） | $O(n^3)$（CYK） |
| 1 型 | 上下文有关语言 | $\alpha A \beta \to \alpha \gamma \beta$，$\gamma \ne \varepsilon$ | 线性有界自动机 (LBA) | PSPACE 完备 |
| 0 型 | 递归可枚举语言 | $\alpha \to \beta$，$\alpha \ne \varepsilon$ | 图灵机 | 部分可判定 |

**严格包含关系**：
$$
\text{REG} \;\subsetneq\; \text{CFL} \;\subsetneq\; \text{CSL} \;\subsetneq\; \text{RE}.
$$
见证：$\{0^{n}1^{n}\} \in \text{CFL} \setminus \text{REG}$（泵引理）；$\{a^{n}b^{n}c^{n}\} \in \text{CSL} \setminus \text{CFL}$（CFL 的泵引理 + 计数论证）；LBA 只接受可判定语言，而 $A_{TM}$ 不可判定，故 $\text{CSL} \subsetneq \text{RE}$。

### 1.9 上下文无关文法：推导、二义性、CNF 与 CYK

**CFG** 是四元组 $G = (V, \Sigma, R, S)$：非终结符集 $V$、终结符集 $\Sigma$、产生式集 $R$（形如 $A \to \gamma$）、起始符号 $S$。**一步推导** $\alpha A \beta \Rightarrow \alpha \gamma \beta$；$\Rightarrow^{*}$ 为其自反传递闭包；$L(G) = \{\, w \in \Sigma^{*} \mid S \Rightarrow^{*} w \,\}$。**解析树**记录推导的层次结构，最左推导与解析树一一对应。

**二义性**：若某串 $w \in L(G)$ 存在两棵不同的解析树（等价地，两个不同的最左推导），称 $G$ 二义。存在**固有二义**的语言，例如 $\{a^{i}b^{j}c^{k} \mid i = j \text{ 或 } j = k\}$，它没有无二义文法。工程上，二义文法必须靠优先级 / 结合性声明人为消解（见 [语法分析](/docs/cs/compilers/syntax-analysis)）。

**Chomsky 范式 (CNF)**：所有产生式形如 $A \to BC$ 或 $A \to a$（可保留 $S \to \varepsilon$ 且 $S$ 不出现在任何右部）。**转换四步**：(1) **消 $\varepsilon$ 产生式**——求可空非终结符集合 $E$（能推出 $\varepsilon$），对每条产生式删去右部中属于 $E$ 的任意子集，仅 $A = S$ 时保留 $A \to \varepsilon$；(2) **消单一产生式 $A \to B$**——若 $A \Rightarrow^{*} B$（仅经单一产生式），把 $B$ 的产生式复制给 $A$；(3) **拆长右部**——把 $A \to \alpha_1\cdots\alpha_m$（$m \ge 3$）改写为链式二元产生式 $A \to \alpha_1 X_1,\ X_1 \to \alpha_2 X_2,\ \dots$；(4) **替换混合右部的终结符**——为每个 $a \in \Sigma$ 引入 $X_a \to a$。

**CYK 算法**（自底向上动态规划）：对 CNF 文法 $G$ 与串 $w = a_1\cdots a_n$，令 $\text{table}[i,j]$ 为能推出 $a_i\cdots a_j$ 的非终结符集合，则
$$
\text{table}[i,i] = \{\, A \mid A \to a_i \in R \,\},\qquad
A \in \text{table}[i,j] \iff \exists\, k \in [i, j-1]:\ A \to BC,\ B \in \text{table}[i,k],\ C \in \text{table}[k+1,j].
$$
按区间长度递增填表，$w \in L(G) \iff S \in \text{table}[1,n]$。共 $O(n^2)$ 个区间、每格枚举 $O(n)$ 个切分点、每个组合检查 $O(\lvert R \rvert)$ 条产生式，故时间 $O(n^3)$、空间 $O(n^2 \cdot \lvert V \rvert)$。

### 1.10 下推自动机、DCFL 与 LR 文法

**PDA** 是七元组 $(Q, \Sigma, \Gamma, \delta, q_0, Z_0, F)$，$\delta: Q \times (\Sigma \cup \{\varepsilon\}) \times (\Gamma \cup \{\varepsilon\}) \to 2^{Q \times \Gamma^{*}}$。栈提供「后进先出」的无限但受限的存储，恰好刻画嵌套 / 匹配结构。

**定理（PDA = CFG）**：$L$ 是上下文无关语言 $\iff$ 存在以空栈接受 $L$ 的 PDA。
- **CFG $\Rightarrow$ PDA**（模拟最左推导）：栈中存放当前句型尚未处理的部分。栈顶是非终结符 $A$ 时，非确定地选一条 $A \to \gamma$ 并把 $\gamma$ **逆序压栈**（使最左符号位于栈顶）；栈顶是终结符 $a$ 且下一个输入字符为 $a$ 时弹栈前进；输入读完且栈空则接受。
- **PDA $\Rightarrow$ CFG**（三元组编码）：对每对状态 $p, q$ 与栈符号 $A$ 设非终结符 $[pAq]$，语义是「从 $p$ 弹掉 $A$ 抵达 $q$ 的全部输入串」。把「压入 $B_1B_2\cdots B_k$」分解为「先转移，再依次弹掉 $B_k,\dots,B_1$」的三步转移，即可把每条转移翻译为产生式。$\blacksquare$

**DCFL 与 LR 文法**：**确定性上下文无关语言 (DCFL)** 是能被确定性 PDA（每个格局至多一个可选动作）接受的语言，且 $\text{DCFL} \subsetneq \text{CFL}$（如 $\{w w^{R}\}$ 是 DCFL，而无中心标记的回文语言只能非确定识别）。**LR(k) 文法**生成的语言属于 DCFL；其分析器是确定性 PDA 的直接实例——**分析栈**对应 PDA 栈，**ACTION / GOTO 表**对应转移函数，确定性保证线性时间并能精确定位错误。完整推导见 [语法分析：LR 家族](/docs/cs/compilers/syntax-analysis)。

---

## 2. 关键构造速查 (Construction Cheat Sheet)

| 任务 | 输入 | 输出 | 复杂度 |
|------|------|------|--------|
| Thompson 构造 | 正则表达式 $r$ | 单入单出 $\varepsilon$-NFA | 状态数 $O(\lvert r \rvert)$ |
| 子集构造 | $n$ 状态 NFA | DFA | 最坏 $2^{n}$ 状态 |
| DFA 最小化 | $n$ 状态 DFA | 唯一最小 DFA | Hopcroft $O(n \log n)$ |
| CFG → CNF | 文法 $G$ | 等价 CNF | 多项式（可能膨胀） |
| CYK 成员判定 | CNF + 串 $w$ | $w \in L(G)$? | $O(\lvert w \rvert^{3})$ |
| 两 DFA 等价性 | $M_1, M_2$ | 语言是否相等 | 乘积图 + 可达性 $O(n_1 n_2)$ |
| 两 CFG 等价性 / 文法二义性 | $G_1, G_2$ / $G$ | 是否有判定算法 | **不可判定**（图灵机篇） |

---

## 3. 代码实现：正则 → NFA → DFA → 最小 DFA（Python）

```python
# automata.py —— 正则 → Thompson ε-NFA → 子集构造 → 划分细化最小化
from collections import defaultdict, deque
EPS = "ε"

class RegexParser:
    """递归下降解析 字面量 | 连接 | * | 括号，边解析边构造单入单出 ε-NFA。"""
    def __init__(self, pattern):
        self.s, self.i, self.n, self.nfa = pattern, 0, 0, {}
    def new(self):
        self.nfa[self.n] = defaultdict(set); self.n += 1; return self.n - 1
    def add(self, u, c, v):
        self.nfa[u][c].add(v)
    def parse(self):
        return self.expr()                             # 返回 (起点, 终点)
    def expr(self):                                    # expr   := term ('|' term)*
        u, v = self.term()
        while self.i < len(self.s) and self.s[self.i] == "|":
            self.i += 1
            u2, v2 = self.term()
            a, b = self.new(), self.new()
            for x in (u, u2):
                self.add(a, EPS, x)
            for x in (v, v2):
                self.add(x, EPS, b)
            u, v = a, b
        return u, v
    def term(self):                                    # term   := factor+（相邻即连接）
        u, v = self.factor()
        while self.i < len(self.s) and self.s[self.i] not in "|)":
            u2, v2 = self.factor()
            self.add(v, EPS, u2); v = v2
        return u, v
    def factor(self):                                  # factor := atom '*'*
        if self.s[self.i] == "(":
            self.i += 1; u, v = self.expr(); self.i += 1        # 跳过 ')'
        else:
            ch, self.i = self.s[self.i], self.i + 1
            u, v = self.new(), self.new(); self.add(u, ch, v)
        while self.i < len(self.s) and self.s[self.i] == "*":
            self.i += 1
            a, b = self.new(), self.new()
            self.add(a, EPS, u); self.add(a, EPS, b)
            self.add(v, EPS, u); self.add(v, EPS, b)
            u, v = a, b
        return u, v

def eps_closure(nfa, states):                          # 经任意条 ε 边可达的状态
    stack, seen = list(states), set(states)
    while stack:
        u = stack.pop()
        for w in nfa[u].get(EPS, ()):
            if w not in seen:
                seen.add(w); stack.append(w)
    return frozenset(seen)

def nfa_to_dfa(nfa, start, accept, alphabet):
    """子集构造：DFA 状态 = NFA 状态的 ε-闭包；空集（陷阱）直接丢弃。"""
    s0 = eps_closure(nfa, {start})
    dfa, acc = {s0: {}}, ({s0} if accept in s0 else set())
    q = deque([s0])
    while q:
        cur = q.popleft()
        for ch in alphabet:
            nxt = eps_closure(nfa, {w for u in cur for w in nfa[u].get(ch, ())})
            if not nxt:
                continue
            dfa[cur][ch] = nxt
            if nxt not in dfa:
                dfa[nxt] = {}
                if accept in nxt:
                    acc.add(nxt)
                q.append(nxt)
    return dfa, s0, acc

def minimize_dfa(dfa, start, acc, alphabet, dead="_dead_"):
    """Moore 划分细化：初划分 {接受, 非接受}，按「各符号后继所在块」反复分裂。"""
    d = {q: dict(tr) for q, tr in dfa.items()}
    if any(ch not in tr for tr in d.values() for ch in alphabet):    # 补全为全函数
        d[dead] = {ch: dead for ch in alphabet}
        for tr in d.values():
            for ch in alphabet:
                tr.setdefault(ch, dead)
    part = {q: int(q in acc) for q in d}
    while True:
        sig = {q: (part[q], tuple(part[d[q][ch]] for ch in alphabet)) for q in d}
        ids = {k: i for i, k in enumerate(sorted(set(sig.values())))}
        new_part = {q: ids[sig[q]] for q in d}
        if new_part == part:                            # 划分稳定 → 已是最小
            break
        part = new_part
    rep = {}
    for q, c in part.items():
        rep.setdefault(c, q)                            # 每个等价块任取一个代表
    return ({c: {ch: part[d[r][ch]] for ch in alphabet} for c, r in rep.items()},
            part[start], {c for c, r in rep.items() if r in acc})

def accepts(dfa, start, acc, text):
    cur = start
    for ch in text:
        cur = dfa[cur][ch]                              # 已补全，不会 KeyError
    return cur in acc

if __name__ == "__main__":
    pat = "(a|b)*abb"
    p = RegexParser(pat); start, accept = p.parse()
    alphabet = sorted({c for u in p.nfa for c in p.nfa[u] if c != EPS})
    dfa, d0, dacc = nfa_to_dfa(p.nfa, start, accept, alphabet)
    mdfa, m0, macc = minimize_dfa(dfa, d0, dacc, alphabet)
    print(f"正则 {pat}: NFA {len(p.nfa)} 状态 → DFA {len(dfa)} 状态 → 最小 DFA {len(mdfa)} 状态")
    for w in ["abb", "aabb", "ab", "babb", "aabbb", "b"]:
        print(f"  {w:<6} -> {accepts(mdfa, m0, macc, w)}")
```

```text
正则 (a|b)*abb: NFA 14 状态 → DFA 5 状态 → 最小 DFA 4 状态
  abb    -> True
  aabb   -> True
  ab     -> False
  babb   -> True
  aabbb  -> False
  b      -> False
```

> 流水线对照：解析器实现 Thompson 构造（1.5 节）→ `nfa_to_dfa` 实现子集构造（1.2 节）→ `minimize_dfa` 实现划分细化（1.4 节）。DFA 有 5 个可达状态，其中起始状态与读 `a` 后到达的状态转移结构完全相同（互为等价），最小化后合并为 4 个状态——`(a|b)*abb` 即「以 `abb` 结尾」，最小 DFA 恰需 4 个状态（记住「已匹配的 `abb` 前缀长度」）。

---

## 4. 教材化例题与解析

### 例题 1：二进制数被 3 整除的 DFA 与最小性

**题目**：设计 DFA 识别 $\Sigma = \{0,1\}$ 上所有「二进制解释下能被 3 整除」的串（允许前导零，空串视为 0，接受）。给出状态转移表，并用可区分性论证它是最小的。

<details>
<summary>Check Solution</summary>

按「读入前缀的数值模 3」设 3 个状态 $q_0, q_1, q_2$，起始 $q_0$，接受集 $F = \{q_0\}$。读入位 $b$ 后新余数为 $(2r + b) \bmod 3$：

| 状态（余数） | 读 `0` | 读 `1` | 接受？ |
|--------------|--------|--------|--------|
| $q_0$ (0) | $q_0$ | $q_1$ | 是 |
| $q_1$ (1) | $q_2$ | $q_0$ | 否 |
| $q_2$ (2) | $q_1$ | $q_2$ | 否 |

**最小性**：三状态两两可区分（可区分即属不同右语言类）——$q_0$ 与 $q_1$ 被 $\varepsilon$ 区分（前者接受）；$q_1$ 与 $q_2$ 被 `1` 区分（$q_1 \xrightarrow{1} q_0$ 接受、$q_2 \xrightarrow{1} q_2$ 拒绝）；$q_0$ 与 $q_2$ 被 `0` 区分（$q_0 \xrightarrow{0} q_0$ 接受、$q_2 \xrightarrow{0} q_1$ 拒绝）。故 $L$ 至少有 3 个右语言类，最小 DFA 恰有 3 个状态，设计已达最优。

</details>

### 例题 2：用泵引理证明回文语言非正则

**题目**：证明 $P = \{\, w \in \{0,1\}^{*} \mid w = w^{R} \,\}$ 不是正则语言，并说明为何 $P$ 却是上下文无关语言。

<details>
<summary>Check Solution</summary>

反设 $P$ 正则，泵长度 $p$。取 $w = 0^{p}\,1\,0^{p}$，显然 $w = w^{R}$，故 $w \in P$ 且 $\lvert w \rvert = 2p+1 \ge p$。

由泵引理，$w = xyz$ 且 $\lvert xy \rvert \le p$、$\lvert y \rvert \ge 1$。前 $p$ 个字符全是 $0$ 而 $\lvert xy \rvert \le p$，故 $y$ 由 $k \ge 1$ 个 $0$ 组成。取 $i = 2$：
$$
xy^{2}z = 0^{p+k}\,1\,0^{p}.
$$
回文要求中间的 $1$ 两侧 $0$ 的个数相等，但 $p + k \ne p$，故 $xy^{2}z \notin P$，与泵引理 (3) 矛盾。$\blacksquare$

**为何是 CFL**：$P$ 由 CFG $S \to 0S0 \mid 1S1 \mid 0 \mid 1 \mid \varepsilon$ 生成；下推自动机可非确定地「猜中点」，再把前半段压栈、后半段与栈顶逐一比对。它非正则而属 CFL，正是 $\text{REG} \subsetneq \text{CFL}$ 的见证。

</details>

### 例题 3：CFG 化为 CNF 并用 CYK 判定 `baaba`

**题目**：已知 CNF 文法 $S \to AB \mid BC$，$A \to BA \mid a$，$B \to CC \mid b$，$C \to AB \mid a$，用 CYK 算法判定 $baaba \in L(S)$ 是否成立。

<details>
<summary>Check Solution</summary>

$w = b\,a\,a\,b\,a$，$n = 5$。按区间长度递增填表：

**长度 1**（由 $A \to a$、$C \to a$、$B \to b$ 直接读出）：$\text{table}[1,1] = \text{table}[4,4] = \{B\}$，$\text{table}[2,2] = \text{table}[3,3] = \text{table}[5,5] = \{A, C\}$。

**长度 2**：$(1,2)$ 由 $\{B\}\cdot\{A,C\}$ 得 $BA \Rightarrow A$、$BC \Rightarrow S$，即 $\{A,S\}$；$(2,3)$ 由 $CC \Rightarrow B$ 得 $\{B\}$；$(3,4)$ 由 $AB \Rightarrow C, S$ 得 $\{C,S\}$；$(4,5)$ 同 $(1,2)$ 得 $\{A,S\}$。

**长度 3**：$(1,3)$ 的两种切分 $\{B\}\cdot\{B\}$、$\{A,S\}\cdot\{A,C\}$ 均无匹配产生式，得 $\varnothing$；$(2,4)$ 仅切分 $(2)\lvert(3,4)$ 的 $CC \Rightarrow B$ 有效，得 $\{B\}$；$(3,5)$ 仅切分 $(3,4)\lvert(5)$ 的 $CC \Rightarrow B$ 有效，得 $\{B\}$。

**长度 4**：$(1,4)$ 三种切分均空，得 $\varnothing$；$(2,5)$ 的三种切分依次得 $AB \Rightarrow \{S,C\}$、$BA \Rightarrow A$、$\{BA \Rightarrow A,\ BC \Rightarrow S\}$，合并得 $\{A,S,C\}$。

**长度 5**：$(1)\lvert(2,5)$ 由 $\{B\}\cdot\{A,S,C\}$ 得 $BA \Rightarrow A$、$BC \Rightarrow S$；$(1,2)\lvert(3,5)$ 由 $\{A,S\}\cdot\{B\}$ 得 $AB \Rightarrow \{C,S\}$；$(1,3),(1,4)$ 为空。故 $\text{table}[1,5] = \{A,C,S\}$ 含 $S$，即 $baaba \in L(S)$。全表 $O(n^2)$ 格、每格 $O(n)$ 个切分，时间 $O(n^3)$。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：倒数第二个字符是 `a`

**题目**：设 $L = \{\, w \in \{a,b\}^{*} \mid \lvert w \rvert \ge 2 \text{ 且 } w \text{ 的倒数第二个字符是 } a \,\}$。给出识别 $L$ 的 NFA（状态数尽量少），做子集构造与最小化，并论证最小 DFA 需要几个状态。

<details>
<summary>Check Solution</summary>

**NFA（3 个状态）**：$q_0$ 在 `a`,`b` 上自环；$q_0 \xrightarrow{a} q_1$；$q_1 \xrightarrow{a,b} q_2$；$q_2$ 接受。直觉是「猜」当前读到的 `a` 就是倒数第二个字符。子集构造时 $\{q_0\}$ 读 `a` 到 $\{q_0,q_1\}$、读 `b` 回到 $\{q_0\}$，含 $q_2$ 的可达子集即接受状态。

**最小化与论证**：按右语言把前缀分成 4 类——$[\varepsilon, b]$（只对 $\lvert y \rvert \ge 2$ 看 $y$ 倒数第二位是否为 `a`）；$[a]$（此外长度 1 的 $y$ 也可接受：前缀末尾的 `a` 恰是倒数第二位）；$[ab, bb]$（此外 $y = \varepsilon$ 也可接受：前缀本身已在 $L$ 中）；$[aa, ba]$（长度 0 与 1 的 $y$ 均可接受）。四个右语言两两不同，故最小 DFA 恰有 $4$ 个状态。一般地，「倒数第 $k$ 个字符是 $a$」的最小 DFA 恰需 $2^{k}$ 个状态，是子集构造下界 $2^{n}$ 的标准见证。

</details>

### 练习 2：二义文法的消解

**题目**：文法 $S \to SS \mid aSb \mid \varepsilon$ 生成怎样的语言？证明它对串 `aabb` 是二义的，并给出一个等价的无二义文法。

<details>
<summary>Check Solution</summary>

**生成的语言**：所有「$a$ 与 $b$ 个数相等，且任意前缀中 `a` 的个数不少于 `b` 的个数」的串（单一括号类型的 Dyck 语言，含 $\varepsilon$）。

**二义性**：`aabb` 有两棵解析树——(1) 根用 $S \to aSb$、子 $S$ 再用 $S \to aSb$、最内层用 $S \to \varepsilon$，得 $a\,(a\,\varepsilon\,b)\,b$；(2) 根用 $S \to SS$、左子嵌套两次 $S \to aSb$ 推出 `aabb`、右子用 $S \to \varepsilon$。两棵树在根处所用产生式不同，故文法对 `aabb` 二义。

**无二义改写**：$S \to aSbS \mid \varepsilon$——每个非空串唯一分解为「首个 `a` + $S$ + 其匹配的 `b` + 后继 $S$」，解析树唯一，是标准的无二义平衡括号文法。

</details>

### 练习 3：设计带计数的 PDA

**题目**：设计以空栈接受的 PDA，识别 $L = \{\, w \in \{a,b\}^{*} \mid \#_a(w) = \#_b(w) \,\}$（允许 $b$ 先于 $a$ 出现），并说明该 PDA 是否确定。

<details>
<summary>Check Solution</summary>

栈符号取 $\{Z_0, X, Y\}$（$Z_0$ 栈底，$X$ 记「$a$ 的盈余」，$Y$ 记「$b$ 的盈余」），单一状态 $q$：读到 `a` 时，栈顶为 $X$ 或 $Z_0$ 则压入 $X$，栈顶为 $Y$ 则弹出 $Y$（用当前的 `a` 抵消此前的 $b$ 盈余）；读到 `b` 时对称处理（$Y$ 或 $Z_0$ 压入 $Y$，$X$ 则弹出）。输入读完且栈中只剩 $Z_0$ 时以空栈接受。

不变式：处理完任一前缀后 $\#X - \#Y = \#_a - \#_b$，且 $X$ 与 $Y$ 并不同时出现；故输入读完时栈空 $\iff \#_a = \#_b$。**确定性**：每个格局至多一个可行动作，无需猜测，故 $L$ 是 DCFL。注意该语言看似简单却非正则（取 $w = a^{p}b^{p}$ 用泵引理即得矛盾）——「非正则」并不意味着「必须靠猜测」。

</details>
