---
title: 计算复杂度理论 (Complexity Theory)
description: 从时间/空间复杂度类、Cook–Levin 定理与归约网络，到近似算法、Savitch 定理、层次定理、随机化与 #P
---

# 计算复杂度理论：从多项式时间到不可近似性边界

> **教材化导言**：可判定性只回答「能不能算」，复杂度理论进一步追问「**要花多少资源**」。其基本单位是**多项式时间**：它恰好刻画了「在合理时间内可解」，又对模型细节（单带/多带/指令集）不敏感。围绕它，我们得到 $P \subseteq NP \subseteq PSPACE \subseteq EXP$ 的层级，并用**归约**与**完备性**把成千上万的问题分成等价类。本篇的学习目标：熟练证明一个问题是 NP-完全（或 PSPACE-完全）的，会用伪多项式分析区分弱 / 强 NP-完全，能分析近似比，理解随机化与计数复杂性的位置。前置知识：[图灵机与可计算性](/docs/cs/theory/turing-machines-and-computability)、[渐近复杂度](/docs/basic/complexity)、图论与数理逻辑基础。

<KnowledgeCard type="info" title="核心定义">

**时间与空间类**：对函数 $t(n)$（时间可构造），
$$
\mathrm{DTIME}\bigl(t(n)\bigr) = \{\, L \mid \exists \text{ 确定 TM 在 } O(t(n)) \text{ 时间内判定 } L \,\},
$$
$\mathrm{NTIME}$、$\mathrm{DSPACE}$、$\mathrm{NSPACE}$ 同理（非确定 / 空间）。于是
$$
P = \bigcup_{k \ge 0} \mathrm{DTIME}(n^{k}),\qquad
NP = \bigcup_{k \ge 0} \mathrm{NTIME}(n^{k}),\qquad
PSPACE = \bigcup_{k \ge 0} \mathrm{DSPACE}(n^{k}),\qquad
EXP = \bigcup_{k \ge 0} \mathrm{DTIME}(2^{n^{k}}).
$$

**NP 的验证者刻画**：$L \in NP$ 当且仅当存在多项式时间验证器 $V$ 与多项式 $p$，使
$$
w \in L \iff \exists\, c,\ \lvert c \rvert \le p(\lvert w \rvert),\ V(w, c) \text{ 接受},
$$
其中 $c$ 称为**证书 (certificate)**。

</KnowledgeCard>

---

## 1. 复杂度类与多项式时间归约

### 1.1 资源计量与类的雷达图

| 类 | 定义 | 直观 | 代表问题 |
|----|------|------|----------|
| $L$ | $O(\log n)$ 时间 | 有限状态 + 只读输入 | 可达性、树同构 |
| $NL$ | $O(\log n)$ 空间（非确定） | 指针追逐可逆性 | $s$-$t$ 可达（有向） |
| $P$ | $\bigcup \mathrm{DTIME}(n^k)$ | **高效可解** | 最短路、最大流、2-SAT |
| $NP$ | $\bigcup \mathrm{NTIME}(n^k)$ | 解易验、搜索难 | 3-SAT、TSP 判定、CLIQUE |
| $coNP$ | $\{\, L \mid \overline{L} \in NP\,\}$ | 反例易验 | UNSAT、TAU（重言式） |
| $BPP$ | 多项式时间随机化，错误率 $\le 1/3$ | 概率可解 | Miller–Rabin、多项式恒等检验 |
| $PSPACE$ | $\bigcup \mathrm{DSPACE}(n^k)$ | 可重用多项式空间 | TQBF、广义地理游戏 |
| $EXP$ | $\bigcup \mathrm{DTIME}(2^{n^k})$ | 指数时间可解 | 博弈搜索、扩展式游戏 |

**已知包含关系（箭头可不取等号）**：
$$
L \subseteq NL \subseteq P \subseteq NP,\quad
P \subseteq coNP \subseteq PSPACE,\quad
NP \subseteq PSPACE,\quad
BPP \subseteq PSPACE,\quad
PSPACE \subseteq EXP.
$$
其中「$P \subseteq NP$」「$NP \subseteq PSPACE$」是平凡的（非确定可逐个枚举分支；多项式空间可容纳多项式长度的格局序列，配合 §2.5 的 Savitch 风格枚举）；**$P \subsetneq EXP$、$NL \subsetneq PSPACE$ 由层次定理无条件成立**；而 $P \stackrel{?}{=} NP$ 与 $L \stackrel{?}{=} NL$ 至今未知。

### 1.2 NP：非确定机器与验证者

**非确定图灵机** $N$ 在时间 $t(n)$ 内**判定** $L$：对每个长度 $n$ 的输入，$N$ 的所有分支都在 $t(n)$ 步内停机，且 $N$ 接受当且仅当 $x \in L$。注意「所有分支都停机」是**判定**与一般「可识别」的分水岭：后者只要求存在接受分支。

**定理（$NP$ = 多项式时间可验证）**：$L \in NP$ 当且仅当 $L$ 有多项式时间验证器。

**证明**：($\Rightarrow$) 设 NTM $N$ 在 $n^k$ 步内判定 $L$。把 $N$ 的每一步非确定选择（每条分支至多 $d$ 种）记录成长度 $\le n^k$ 的证书 $c$；验证器 $V(w, c)$ 按 $c$ 逐位重演 $N$ 的一条计算路径，看它是否在接受格局停机——重演耗时 $O(n^k)$。若 $w \in L$，存在接受路径，其选择序列即证书；反之任何被接受的路径都说明 $w \in L$。
($\Leftarrow$) 设 $V$ 是多项式时间验证器。NTM $N(w)$ 在输入 $w$ 上**非确定地猜测**长度 $\le p(\lvert w \rvert)$ 的证书 $c$（每位二选一），再运行 $V(w, c)$，依其结果接受或拒绝。猜测与运行都只需多项式时间，且 $N$ 接受 $\iff \exists c$ 使 $V$ 接受 $\iff w \in L$。$\blacksquare$

**例**：3-SAT 的证书是满足赋值；CLIQUE 的证书是 $k$ 个顶点；HAMILTONIAN-PATH 的证书是顶点排列——**「给定候选解后能在多项式时间内核对」正是 NP 的全部含义**。

### 1.3 多项式时间归约与 NP-完全性

**Karp 归约**：$A \le_p B$ 若存在多项式时间可计算函数 $f$ 使
$$
x \in A \iff f(x) \in B \quad \text{对所有 } x.
$$
（Cook 归约更宽：允许用 $B$ 的判定器作**预言机**，可调用多项式次；Karp 归约是它的特例。）

**性质**：$\le_p$ 是传递的；$A \le_p B$ 且 $B \in P \Rightarrow A \in P$；$A \le_p B$ 且 $A \in NP \not\Rightarrow$ 任何关于 $B$ 的结论（方向不要写反）。

**定义**：$L$ 是 **NP-完全 (NP-complete)** 的，若 (1) $L \in NP$；且 (2) 对所有 $L' \in NP$ 有 $L' \le_p L$。只满足 (2) 者称 **NP-硬 (NP-hard)**。

**两条支柱结论**：
1. 若存在 NP-完全问题 $B \in P$，则 $P = NP$（因每个 $L' \in NP$ 可归约到 $B$）；
2. 若 $A \le_p B$ 且 $A$ 是 NP-完全、$B \in NP$，则 $B$ 是 NP-完全（传递性 + 归约链）。

**定理（Cook–Levin, 1971；Levin 1973）**：$\mathrm{SAT}$（可满足性）是 NP-完全的。

**证明思路**：
- **$\mathrm{SAT} \in NP$**：证书就是一组赋值，代入验证是线性时间。
- **$\mathrm{SAT}$ 是 NP-硬的**：设 $L \in NP$ 由 NTM $N$ 在 $n^k$ 步内判定，$w$ 为长度 $n$ 的输入。构造布尔公式 $\varphi_{N, w}$，其变元描述一个 $(n^k+1) \times (2n^k+1)$ 的 **tableau**（第 $i$ 行 = 第 $i$ 步的格局，用「格子 $j$ 的内容为 $s$」的有限个变元编码）：变量总数为 $O(n^{2k})$。公式只需把「这是一个合法、接受 $w$ 的计算历史」编码为 CNF，共四组局部约束：
  1. **格局合法**：每格恰有一个符号（至少一个：同格符号的 OR；至多一个：同格任意两符号取 $\neg x \vee \neg y$），且**初始行正确**（第 0 行等于 $q_{\text{start}} w$ 的格局）；
  2. **转移合法**（对每个 $2 \times 3$ 窗口列出与 $N$ 的转移表一致的所有局部样式、排除其余组合，每条规模常数，共 $O(n^{2k})$ 条），且**接受条件成立**（某行处于 $q_{\text{acc}}$，用「逐轮 OR」的辅助变量控制公式规模）。
  由于 $N$ 的所有分支都在 $n^k$ 步内停机，任何接受路径的 tableau 都可被 $\varphi_{N,w}$ 的满足赋值描述，反之亦然。整个公式可在 $O(n^{2k})$ 时间内写出，故 $L \le_p \mathrm{SAT}$。$\blacksquare$
- **$\mathrm{SAT} \to$ 3-SAT**：把长子句 $(l_1 \vee \cdots \vee l_m)$ 用辅助变量链 $(l_1 \vee l_2 \vee z_1)(\neg z_1 \vee l_3 \vee z_2)\cdots$ 拆成 3-子句，大小线性；故 3-SAT 也是 NP-完全的。这一「**tableau + 局部约束**」的技巧是所有 NP-完全性证明的原型。

---

## 2. 归约网络、边界与算法

### 2.1 经典 NP-完全问题的归约网络

| 目标问题 | 从 | 构造思想 | 规模 |
|----------|----|----------|------|
| 3-SAT | SAT | 长子句拆链（加辅助变量） | 线性 |
| CLIQUE | 3-SAT | 每个子句一组 3 个文字顶点；不同组且不互补则连边；可满足 $\iff$ 有 $k$ 团（$k$ = 子句数） | $3k$ 顶点 |
| VERTEX-COVER | CLIQUE | 取补图 $\overline{G}$：$G$ 有 $k$ 团 $\iff \overline{G}$ 有 $n - k$ 顶点覆盖 | 同阶 |
| SET-COVER | VERTEX-COVER | 全集 $U = E$，每个顶点 $v$ 对应 $S_v = \{\text{与 } v \text{ 关联的边}\}$ | $n$ 集合 |
| SUBSET-SUM | 3-SAT | 用十进制「列」编码变量与子句，每位一个数字位串，目标由子句位组成 | 多项式位长 |
| 3-PARTITION | SUBSET-SUM 族 | 强 NP-完全：即使所有数都是**多项式有界**仍难 | 强 |
| HAMILTONIAN-PATH | 3-SAT | 变量轨道 + 子句「旁路」小部件，路径必须沿子句轨道做选择 | 多项式 |
| TSP（判定版） | HAMILTONIAN-PATH | 完全图上令边权 1（原有边）/ 2（非原有边），阈值取 $n$ | $O(n^2)$ |

> **一处必须澄清的细节**：表中**没有**「SET-COVER $\to$ SUBSET-SUM」这条边，而且它不可能存在（除非 $P = NP$）。原因是 SET-COVER 是**强 NP-完全**的，而 SUBSET-SUM 存在伪多项式算法 $O(n \cdot T)$，是**弱 NP-完全**问题（见 §2.3）；若强 NP-难问题能多项式归约到弱 NP-完全问题，就能用伪多项式算法在多项式时间内解它，直接推出 $P = NP$。写归约链时必须区分这两个概念。

### 2.2 P vs NP 的意义与已知边界

**$P = NP$ 意味着什么**：任何「解易验」的问题都能高效求解——SAT 求解器、旅行商、蛋白质折叠、程序验证、聚类与很多机器学习任务都会立刻拥有多项式算法；同时 RSA 等依赖「因子分解 / 离散对数难解」的密码体制将失去安全基础（目前因数分解既不在 $P$ 中也不被认为是 NP-完全的，属于 $NP \cap coNP$ 中的候选难问题）。

**已知边界（不依赖任何猜想）**：
- $P \subsetneq EXP$（时间层次定理，§2.6）与 $NL \subsetneq PSPACE$（空间层次定理）；
- $NP \subseteq PSPACE \subseteq EXP$，且 $PSPACE = NPSPACE$（Savitch 定理，§2.5）；
- **Ladner 定理**：若 $P \ne NP$，则存在**NP 中间问题** $L \in NP \setminus (P \cup \text{NP-complete})$。

**Ladner 定理的证明思路（延迟对角化）**：枚举所有多项式时间机器 $M_1, M_2, \dots$；构造一个「增长极慢」的可计算函数 $f$（分段定义：对第 $i$ 台机器，在长度 $n$ 上界定 $M_i$ 是否在某时间预算内解决了某语言，若可以就停止增长），使 $f$ 最终小于任何多项式、但不小于任何「够用」的值；再令
$$
L = \{\, \varphi \in \mathrm{SAT} \mid \lvert \varphi \rvert \le f(\lvert \varphi \rvert) \,\}\ \quad(\text{padding}).
$$
$f$ 的缓慢增长使「$L \in P$」意味着某台 $M_i$ 能解 $L$，进而经填充推出 $\mathrm{SAT} \in P$；而 $L$ 又因为裁剪得足够稀疏而不可能是 NP-完全的（否则 SAT 归约到 $L$ 的像会落进 $P$）。于是得到中间问题。$\square$

### 2.3 伪多项式算法与强 NP-完全性

**SUBSET-SUM 的动态规划**：给定 $a_1, \dots, a_n$ 与目标 $T$，令 $\mathrm{dp}[i][s]$ 表示前 $i$ 个数能否凑出 $s$，转移 $\mathrm{dp}[i][s] = \mathrm{dp}[i-1][s] \vee \mathrm{dp}[i-1][s - a_i]$，时间 $O(n \cdot T)$。

**为什么这不算「多项式时间」**：输入规模是 $N = \Theta\bigl(\sum \log a_i\bigr) = \Theta(n \log T)$（用二进制写出数值），而 $O(n \cdot T)$ 对 $T$ 是**指数**的（$T$ 可到 $2^{N}$）；这种「对数值大小多项式」的算法称**伪多项式算法**。

**弱与强 NP-完全**：
- **弱 NP-完全**：存在伪多项式算法，如 SUBSET-SUM、0/1 背包（见 [背包问题](/docs/dp/knapsack)）、PARTITION；
- **强 NP-完全**：即使所有数值被限制在多项式范围内仍 NP-完全，如 3-SAT、CLIQUE、VERTEX-COVER、SET-COVER、HAMILTONIAN-PATH、3-PARTITION。**推断**：若 $P \ne NP$，强 NP-完全问题**不存在**伪多项式算法，而弱 NP-完全问题的伪多项式 DP 往往是实用最优解。

> 参数化视角（一句话）：子集和还有 $O(2^{n/2})$ 的折半搜索与 $O^{*}(2^{n})$ 的枚举，这属于「按参数 $n$ 指数、按输入长度仍指数」的 **FPT / 指数算法**思路，与伪多项式算法互补。

### 2.4 近似算法与近似比

**定义**：对最小化问题，算法 $\mathcal{A}$ 若对一切实例 $I$ 输出可行解满足
$$
\mathrm{cost}(\mathcal{A}(I)) \le \rho \cdot \mathrm{OPT}(I),
$$
称 $\mathcal{A}$ 是 **$\rho$-近似**的（最大化问题对称地用 $\mathrm{OPT} \le \rho \cdot \mathrm{cost}$）；$\rho$ 为**近似比**，$\rho = 1$ 即精确最优。

**定理（顶点覆盖的 2-近似）**：贪心取**极大匹配** $M$ 的全部端点，得顶点覆盖 $C$，且 $\lvert C \rvert \le 2 \cdot \mathrm{OPT}$。

**证明**：$M$ 极大意味着每条边至少有一个端点在 $C$ 中（否则该边两端都未被匹配，可加入 $M$），故 $C$ 是顶点覆盖。任意顶点覆盖 $C^{*}$ 必须覆盖 $M$ 中的每条边，而这些边两两不相邻（匹配），所以每条边需要 $C^{*}$ 中不同的顶点，即 $\lvert C^{*} \rvert \ge \lvert M \rvert$；另一方面 $\lvert C \rvert = 2\lvert M \rvert$，于是 $\lvert C \rvert = 2 \lvert M \rvert \le 2\lvert C^{*} \rvert = 2\,\mathrm{OPT}$。$\blacksquare$

**紧性与极限**：完全二分图 $K_{n,n}$ 上极大匹配 $\lvert M \rvert = n$、$\mathrm{OPT} = n$，上述算法恰取 $2n$ 个顶点，比值恰为 2。理论上：在**唯一博弈猜想 (UGC)** 下不存在 $(2 - \varepsilon)$-近似算法；无条件已知的结论是不能近似到 $1.36$ 以内（Dinur–Safra）。这也是为什么 NP-完全问题要实现近似，必须付「常数倍」的代价。

**定理（集合覆盖的 $H(n)$ 近似）**：贪心每次取「能覆盖最多未覆盖元素」的集合，得到近似比 $H(n) = 1 + \frac{1}{2} + \cdots + \frac{1}{n} \le \ln n + 1$（$n$ 为全集大小）。

**证明思路（计费法）**：设第 $t$ 步选取集合 $S_t$ 新覆盖了 $c_t$ 个元素，则把每个新元素收费 $1/c_t$，该步总费用为 1，总费用 = 选出的集合数。若最优解用 $k = \mathrm{OPT}$ 个集合覆盖了某个剩余未覆盖元素 $e$，则在这些集合中必有一个覆盖至少 $c_t$ 个当前未覆盖元素（平均论证：还剩的元素分布在最优的 $k$ 个集合中），故 $c_t \ge \lvert U_t \rvert / k$；当覆盖第 $i$ 个元素时 $c_t \le 1$，且 $\lvert U_t \rvert \le n - i + 1$，累加得总费用 $\le \sum_{i=1}^{n} \frac{k}{n - i + 1} = k \cdot H(n)$。$\square$

> 更强的不可近似性来自 **PCP 定理**：$NP = PCP(O(\log n), O(1))$，即每个 NP 语言都有常数长度的局部可检验证明，从而 MAX-3SAT 不可近似到 $7/8 + \varepsilon$ 以内（Håstad）。

### 2.5 空间复杂度、Savitch 定理与 PSPACE 完备

**Savitch 定理**：对空间可构造函数 $s(n) \ge \log n$，
$$
\mathrm{NSPACE}\bigl(s(n)\bigr) \subseteq \mathrm{DSPACE}\bigl(s(n)^{2}\bigr).
$$
**证明**：设 NTM $N$ 在 $O(s(n))$ 空间内判定 $L$。$N$ 的格局长度 $O(s(n))$，状态与头位置只贡献多项式因子，故**格局总数**为 $2^{O(s(n))}$。$N$ 接受 $w$ 当且仅当在其**格局图**中从起始格局 $c_{\text{start}}$ 到某接受格局存在长度 $\le 2^{O(s(n))}$ 的路径。构造确定机过程 $\mathrm{REACH}(c, c', d)$，判定「是否存在从格局 $c$ 到 $c'$、长度 $\le 2^{d}$ 的路径」：
- $d = 0$：直接检查 $c = c'$ 或一步可达（空间 $O(s)$）；
- $d \ge 1$：对所有中间格局 $c''$（共 $2^{O(s)}$ 个）依次检查
$$
\exists c'':\ \mathrm{REACH}(c, c'', d-1) \wedge \mathrm{REACH}(c'', c', d-1).
$$
递归深度为 $d_0 = O(s(n))$（$N$ 接受 $w$ 当且仅当存在接受格局 $c_f$ 使 $\mathrm{REACH}(c_{\text{start}}, c_f, d_0)$ 为真），每层只需保存 $O(1)$ 个格局（每个 $O(s(n))$），可复用空间，故总空间 $O(s(n)) \cdot O(s(n)) = O(s^{2}(n))$。$\blacksquare$

**推论**：$PSPACE = NPSPACE$；取 $s = \log n$ 得 $NL \subseteq DSPACE(\log^2 n) \subseteq P$（$\log^2 n = o(n)$，故多项式空间可由多项式时间模拟）。

**PSPACE-完全**：**TQBF**（真量化布尔公式）是 PSPACE-完全的——量化 $\forall / \exists$ 交替的公式求值对应「两位玩家轮流走、谁赢」的博弈，其判定过程是深度 $O(n)$ 的递归，空间 $O(n)$；反向归约把多项式空间机器的**指数长**计算历史压缩成递归的「可达性」谓词，再用交替量词表达（这正是 Savitch 递归的布尔化）。典型 PSPACE-完全问题：TQBF、广义地理游戏 (GG)、NFA 的普遍性（$\text{NFA-UNIV}$）、带上下界的博弈规划。

### 2.6 时间层次定理与对角化

**定理（时间层次，Hennie–Stearns / Sipser 形式）**：对时间可构造函数 $f(n)$，有
$$
\mathrm{DTIME}\bigl(o(f(n))\bigr) \subsetneq \mathrm{DTIME}\bigl(f(n) \log f(n)\bigr)
$$
（不同教材的 $\log$ 因子形式略有差异，本质结论是：**给足时间就能对角化出不在更小时间类中的语言**）。

**证明思想**：设计「对角化机器」$D$：在输入 $\langle M\rangle$（某台 $f$-时间内的图灵机编码）上，用通用图灵机模拟 $M(\langle M\rangle)$，并在其停机后**取反**。模拟带来的开销至多 $O(t \log t)$（单带通用模拟），故 $D$ 在 $O(f \log f)$ 时间内运行；而 $D$ 与每个 $O(f)$ 时间的机器 $M$ 在输入 $\langle M\rangle$ 上给出的答案相反（$M$ 的时长限制保证它必然停机），因此 $L(D) \notin \mathrm{DTIME}(o(f))$。$\square$

**推论**：$P \subsetneq EXP$——因为 $n^k \log n^k = o(2^{n})$，取 $f(n) = 2^n$ 即得 $\mathrm{DTIME}(n^{O(1)}) \subsetneq \mathrm{DTIME}(2^{O(n)})$。**对比停机问题**：对角化在可判定性里给出「不存在判定器」，在复杂度里则给出「存在可判定但需要更多资源的语言」——同一技术的两种用法。

### 2.7 随机化：RP / coRP / BPP 与 Miller–Rabin

| 类 | 定义（多项式时间，误差概率有界） | 误差方向 |
|----|----------------------------------|----------|
| $RP$ | $x \in L \Rightarrow$ 接受概率 $\ge 1/2$；$x \notin L \Rightarrow$ 从不接受 | 单边（不误报） |
| $coRP$ | $x \in L \Rightarrow$ 从不拒绝；$x \notin L \Rightarrow$ 拒绝概率 $\ge 1/2$ | 单边（不误拒） |
| $BPP$ | 对任意 $x$，错误概率 $\le 1/3$ | 双边 |
| $ZPP$ | 期望多项式时间、输出总是正确（Las Vegas） | 无误差 |

**包含关系**：$P \subseteq RP \subseteq NP \cap BPP$，$P \subseteq RP \cap coRP \subseteq BPP \subseteq PSPACE$。误差概率可通过重复独立运行指数次降到 $2^{-n}$ 量级，故「$\le 1/3$」与「可忽略误差」等价。

**Miller–Rabin 与「PRIMES $\in$ coRP」**：对奇整数 $n$ 写 $n - 1 = 2^{s} d$（$d$ 奇）。取随机的 $a \in \{2, \dots, n-2\}$，称为**强证伪者 (strong witness)**，若
$$
a^{d} \not\equiv 1 \pmod{n} \quad\text{且}\quad a^{2^{r} d} \not\equiv -1 \pmod{n}\ \ (r = 0, 1, \dots, s-1),
$$
则 $n$ 必为合数（**不误报素数**）。由 Monier–Rabin 定理：对任意奇合数 $n$，强证伪者在 $\{1, \dots, n-1\}$ 中的占比 $\ge 3/4$。因此：
- $n$ 是素数 $\Rightarrow$ 算法**从不说合数**（无假阳性）；$n$ 是合数 $\Rightarrow$ 单次运行正确判定为合数的概率 $\ge 3/4$，重复 $k$ 次后误判概率 $\le 4^{-k}$。

这正是 $coRP$ 的要求（对正实例永不误拒、对负实例误报概率有界），故 $\mathrm{PRIMES} \in coRP$，等价地 $\mathrm{COMPOSITES} \in RP$。历史意义：2002 年 Agrawal–Kayal–Saxena 给出确定性多项式算法，证明 $\mathrm{PRIMES} \in P$；但 Miller–Rabin 仍是工程首选（[随机化算法](/docs/math/probability-and-randomized-algorithms) 与 [密码学](/docs/infosec/cryptography) 的基础组件）。去随机化方面有 Adleman 定理 $BPP \subseteq P/poly$，“$P = BPP$” 是主流猜想。

### 2.8 #P 与计数复杂性初步

**定义**：#P 是函数类，$f \in \#P$ 若存在多项式时间 NTM $N$，使 $f(x)$ 等于 $N$ 在输入 $x$ 上的**接受分支数**。典型：#SAT 统计满足赋值个数；#CLIQUE 统计团数；#完美匹配。

**核心对照**：
- 判定容易但**计数难**：2-SAT $\in P$ 而 #2-SAT 是 **#P-完全**（Valiant，归约多为保解析归约、解一一对应）；二部图完美匹配判定 $\in P$ 而矩阵**积和式 (permanent)** 是 #P-完全的，**行列式**却可在多项式时间内算出（Gaussian 消元）——「符号差」把一个 #P-完全问题变成了 $P$ 问题。
- **Toda 定理**：$\mathrm{PH} \subseteq P^{\#P}$——多项式谱系（$NP$ 之上的整个交替层次）都能被「一次 #P 询问」所模拟，说明**计数比判定强大得多**。
- 近似计数：计数问题的精确解一般不可得，但某些问题有 **FPRAS**（随机近似方案，相对误差 $\varepsilon$、成功概率 $1 - \delta$，时间多项式，如 DNF 计数、图的生成树计数有行列式 / 谱方法）。

---

## 3. 代码实现：DPLL 求解与 3-SAT → CLIQUE 归约验证（Python）

```python
# sat_dpll.py —— DPLL（单位子句传播 + 分支）+ 3-SAT → CLIQUE 归约 + 暴力校验
from itertools import combinations
def simplify(clauses, lit):
    """把文字 lit 置真并化简子句集；若产生空子句则返回 None（冲突）。"""
    out = []
    for c in clauses:
        if lit in c:                       # 子句被满足 → 整条删除
            continue
        nc = [x for x in c if x != -lit]   # 互补文字 -lit 被证伪 → 移除
        if not nc:
            return None                    # 空子句 = 不可满足的直接证据
        out.append(nc)
    return out
def dpll(clauses):
    """返回满足所有子句的赋值 {变量: bool}；不可满足时返回 None。"""
    clauses = [list(c) for c in clauses]
    model = {}
    while True:                            # 1) 单位子句传播：长度 1 的子句迫使该文字为真
        unit = next((c[0] for c in clauses if len(c) == 1), None)
        if unit is None:
            break
        model[abs(unit)] = unit > 0
        clauses = simplify(clauses, unit)
        if clauses is None:
            return None
    if not clauses:                        # 2) 所有子句都被满足
        return model
    lit = clauses[0][0]                    # 3) 分支：对首文字穷举真 / 假
    for pick in (lit, -lit):
        sub = simplify(clauses, pick)
        if sub is None:
            continue
        rest = dpll(sub)
        if rest is not None:
            model[abs(pick)] = pick > 0
            model.update(rest)
            return model
    return None                            # 两个分支都失败 → 不可满足

# ---------- 3-SAT → CLIQUE：多项式构造 + 小规模暴力验证 ----------
def sat_to_clique(clauses):
    """每个子句含若干文字（标准版取 3）；返回 (邻接表 adj, 团大小 k = 子句数)。"""
    nodes = [(i, lit) for i, c in enumerate(clauses) for lit in c]
    adj = {u: set() for u in range(len(nodes))}
    for u, v in combinations(range(len(nodes)), 2):
        (ci, lu), (cj, lv) = nodes[u], nodes[v]
        if ci != cj and lu != -lv:         # 不同子句 且 两文字不互补 → 连边
            adj[u].add(v); adj[v].add(u)
    return adj, len(clauses)
def has_clique(adj, k):
    """暴力枚举 k-团，仅用于小实例检查归约前后答案是否一致。"""
    for comb in combinations(sorted(adj), k):
        if all(v in adj[u] for u, v in combinations(comb, 2)):
            return comb
    return None
if __name__ == "__main__":
    sat = [[1, 2, -3], [-1, 2, 3], [1, -2, -3], [-1, -2, 3]]      # 可满足
    unsat = [[1, 2], [1, -2], [-1, 2], [-1, -2]]                  # 不可满足
    for name, f in [("可满足公式  ", sat), ("不可满足公式", unsat)]:
        model = dpll(f)
        adj, k = sat_to_clique(f)
        clique = has_clique(adj, k)
        print(f"{name}: DPLL={'SAT' if model else 'UNSAT'} 模型={model}")
        print(f"  图 {len(adj)} 个顶点, 存在 {k}-团: {'是' if clique else '否'}")
```

```text
可满足公式  : DPLL=SAT 模型={1: True, 2: True, 3: True}
  图 12 个顶点, 存在 4-团: 是
不可满足公式: DPLL=UNSAT 模型=None
  图 8 个顶点, 存在 4-团: 否
```

> 实验读法：`sat_to_clique` 的输出规模是 $3k$ 个顶点（$k$ 子句），是输入规模的线性函数——归约的多项式性直接可见；`dpll` 上 `model` 为空表示不可满足。工业级 SAT 求解器在此基础上加入子句学习 (CDCL)、非时序回跳与重启策略，详见 [图论板块：SAT 求解](/docs/graph/sat)。

---

## 4. 教材化例题与解析

### 例题 1：CLIQUE 是 NP-完全

**题目**：证明 $\mathrm{CLIQUE} = \{\langle G, k\rangle \mid G \text{ 含 } k \text{ 团}\}$ 是 NP-完全的（用 3-SAT $\le_p$ CLIQUE 归约），并对公式
$$
\varphi = (x_1 \vee x_2 \vee x_3) \wedge (\neg x_1 \vee \neg x_2 \vee x_3) \wedge (x_1 \vee \neg x_2 \vee \neg x_3)
$$
找出对应的 3-团。

<details>
<summary>Check Solution</summary>

**$\mathrm{CLIQUE} \in NP$**：证书是 $k$ 个顶点的列表，验证「两两之间有边」耗时 $O(k^2)$。

**归约 $f(\varphi) = \langle G, k\rangle$**：设 $\varphi$ 有 $k$ 个子句 $C_1, \dots, C_k$，每个恰含 3 个文字。$G$ 的顶点是 $(i, l)$（第 $i$ 个子句中的文字 $l$）；对顶点 $u = (i, l)$、$v = (j, l')$ 连边当且仅当
$$
i \ne j \quad\text{且}\quad l \ne \neg l'.
$$
规模：$3k$ 个顶点、$O(k^2)$ 条边，多项式时间可构造。

**两方向**：
- ($\Rightarrow$) 若 $\varphi$ 有满足赋值 $A$，则每个子句 $C_i$ 中至少有一个文字 $l_i$ 被 $A$ 判真；在 $G$ 中 $\{(i, l_i)\}_{i=1}^{k}$ 两两位于不同子句且任意两个都被 $A$ 同时判真（因而不可能互补），故两两有边，构成 $k$ 团。
- ($\Leftarrow$) 若 $G$ 有 $k$ 团，由于同一子句内的顶点互不相邻，团中恰有每个子句的一个顶点 $(i, l_i)$；又团内任意两点不互补，故可把每个 $l_i$ 置真（一致，因为未出现 $x$ 与 $\neg x$ 同时被选）得到一组赋值，它满足每个子句，即满足 $\varphi$。

**验证本公式**：$k = 3$，共 9 个顶点。取赋值 $x_1 = 1, x_2 = 0, x_3 = 1$，则三个子句中被判真的文字分别是 $x_1\ (C_1)$、$\neg x_2\ (C_2)$、$x_1\ (C_3)$，对应 3 团 $\{(1, x_1),\ (2, \neg x_2),\ (3, x_1)\}$：两两不同子句、且 $x_1$ 与 $\neg x_2$、$x_1$ 之间都不互补，确实两两连边。

</details>

### 例题 2：顶点覆盖的 2-近似分析

**题目**：叙述「极大匹配取两端点」算法，证明其近似比为 2，并给出一个使比值恰为 2 的实例族。

<details>
<summary>Check Solution</summary>

**算法**：初始化 $C = \varnothing$；在 $G$ 中贪心地取一条与当前已选边不相邻的边加入匹配 $M$（直到 $M$ 极大）；最后令 $C$ 为 $M$ 中所有边的端点。

**可行性**：若某条边 $e$ 两端都不在 $C$，则 $e$ 与 $M$ 中所有边都不相邻，可以把 $e$ 加入 $M$，与 $M$ 极大矛盾。故 $C$ 是顶点覆盖。

**比值**：设 $M$ 有 $m$ 条边，则 $\lvert C \rvert = 2m$。任何顶点覆盖 $C^{*}$ 必须覆盖 $M$ 中的每条边；而 $M$ 的边两两无公共端点，所以每条边至少消耗 $C^{*}$ 中一个**不同**的顶点，即 $\lvert C^{*} \rvert \ge m$。于是
$$
\lvert C \rvert = 2m \le 2 \lvert C^{*} \rvert = 2\,\mathrm{OPT}.
$$
**紧性与复杂度**：取完全二分图 $K_{n,n}$，最大匹配含 $n$ 条边，算法取 $C$ 为全部 $2n$ 个顶点，而最优解取一侧的 $n$ 个顶点，故 $\mathrm{OPT} = n$、$\lvert C \rvert = 2n$，比值恰为 2。整个算法只需 $O(n + m)$（逐个扫描边并删除相邻边），线性时间——比任何「求最优」的指数算法实用得多。

</details>

### 例题 3：CLIQUE $\le_p$ VERTEX-COVER 的补图归约

**题目**：证明 $G = (V, E)$ 有 $k$ 团当且仅当补图 $\overline{G}$ 有 $n - k$ 顶点覆盖（$n = \lvert V \rvert$），并用 $C_4$ 验证。

<details>
<summary>Check Solution</summary>

**证明**：关键在于下述等价关系（对任意子集 $S \subseteq V$）：
$$
S \text{ 是 } G \text{ 的团} \iff S \text{ 在 } \overline{G} \text{ 中是独立集} \iff V \setminus S \text{ 是 } \overline{G} \text{ 的顶点覆盖}.
$$
- 前一个 $\iff$：$S$ 在 $G$ 中两两相邻 $\iff$ $S$ 在 $\overline{G}$ 中两两不邻（$\overline{G}$ 的边恰是 $G$ 的非边）。
- 后一个 $\iff$：$T = V \setminus S$ 是顶点覆盖 $\iff$ $\overline{G}$ 的每条边至少有一端在 $T$ $\iff$ 不存在两端都在 $S$ 的边 $\iff$ $S$ 是独立集。

取 $S$ 为 $k$ 团即得：$G$ 有 $k$ 团 $\iff$ $\overline{G}$ 有 $n - k$ 顶点覆盖；且补图可在 $O(n^2)$ 时间构造，故归约呈多项式。

**$C_4$ 验证**：$V = \{1,2,3,4\}$、$E = \{12, 23, 34, 41\}$，$n = 4$、$k = 2$（任意一条边就是一个 2 团）。补图 $\overline{G}$ 的边为 $\{13, 24\}$（两条不相邻的边），其最小顶点覆盖大小为 $2$（每条边各取一个端点）$= n - k$；例如 $\{1, 2\}$ 就覆盖了 $\overline{G}$ 的边 $13$ 与 $24$，与「$G$ 中存在 2 团」一致。

**归约意义**：这一构造说明「团难」与「顶点覆盖难」是同一件事的两种写法——在写 NP-完全性证明时，选择一个**结构简单的原问题**（如 3-SAT）出发，再沿归约网络传播难度，是最常见的组织方式。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：HAMILTONIAN-PATH 属于 NP

**题目**：给出 HAMILTONIAN-PATH 的多项式时间验证器，并说明为什么「判定版 TSP」也是 NP-完全的。

<details>
<summary>Check Solution</summary>

**验证器**：输入 $\langle G, s, t\rangle$ 与证书 $c = (v_1, v_2, \dots, v_n)$（$n = \lvert V \rvert$）。验证：$v_1 = s$、$v_n = t$；$c$ 是 $V$ 的一个排列（检查无重复、无遗漏）；对每个 $i$ 有边 $v_i v_{i+1} \in E$。全部检查可在 $O(n^2)$ 时间内完成，故 HAMILTONIAN-PATH $\in NP$；判定版 TSP 只需把「边权和 $\le B$」加进同一验证过程，同理属于 $NP$。

**TSP 的 NP-完全性**：由 HAMILTONIAN-CYCLE $\le_p$ TSP：在完全图上令原有边权为 1、新加边权为 2，阈值 $B = n$。此时存在权和 $\le n$ 的旅行回路 $\iff$ 回路全由原边组成 $\iff$ 存在哈密顿回路。反过来，把 HAMILTONIAN-CYCLE 归约到 HAMILTONIAN-PATH：新增顶点 $x$，把所有边 $sv \in E$ 改接为 $xv$（并保留原图其余边），则 $G$ 有哈密顿回路 $\iff$ $G'$ 有从 $x$ 出发的哈密顿路径。两条归约都是多项式规模。

</details>

### 练习 2：由 Savitch 定理推出 $NL \subseteq DSPACE(\log^{2} n)$

**题目**：用 Savitch 思路证明：任何 $O(\log n)$ 空间的非确定图灵机可被 $O(\log^{2} n)$ 空间的确定图灵机模拟。

<details>
<summary>Check Solution</summary>

设 NTM $N$ 在长度 $n$ 的输入上至多用 $s = c \log n$ 空间。$N$ 的格局由「状态 + 读写头位置 + 至多 $s$ 格的带内容」构成，故格局数
$$
N_{\text{cfg}} \le \lvert Q \rvert \cdot n \cdot 2^{O(\log n)} = 2^{O(\log n)} = n^{O(1)},
$$
每个格局的编码长度 $O(\log n)$。

确定机用递归 $\mathrm{REACH}(c, c', d)$ 判定「从格局 $c$ 能否在至多 $2^{d}$ 步内到达 $c'$」：
- $d = 0$：检查 $c = c'$ 或一步可达，用 $O(\log n)$ 空间；
- $d \ge 1$：枚举所有可能的中间格局 $c''$（共 $n^{O(1)}$ 个，用计数器逐一生成，空间 $O(\log n)$），对每个 $c''$ 依次计算
$$
\mathrm{REACH}(c, c'', d-1) \wedge \mathrm{REACH}(c'', c', d-1),
$$
两次递归复用同一块空间。

递归深度为 $\log N_{\text{cfg}} = O(\log n)$，每层只需保存 $O(1)$ 个格局（每个 $O(\log n)$ 空间），故总空间 $O(\log n) \cdot O(\log n) = O(\log^{2} n)$。又 $\log^{2} n = o(n)$，故 $DSPACE(\log^2 n) \subseteq P$，从而 $NL \subseteq DSPACE(\log^{2} n) \subseteq P$——这就是 $L \subseteq NL \subseteq P$ 中最后一个包含关系的来源。

</details>

### 练习 3：集合覆盖的贪心近似

**题目**：全集 $U = \{1,2,3,4,5,6\}$，集合族 $S_1 = \{1,2,3\}$、$S_2 = \{4,5,6\}$、$S_3 = \{1,4\}$、$S_4 = \{2,5\}$、$S_5 = \{3,6\}$。(1) 求最优解大小；(2) 运行贪心算法并比较；(3) 说明 $H(6)$ 上界。

<details>
<summary>Check Solution</summary>

**(1) 最优**：$S_1 \cup S_2 = U$，故 $\mathrm{OPT} = 2$（一个集合不可能覆盖 6 个元素，因每个集合至多 3 个）。

**(2) 贪心**：第 1 步 $S_1$、$S_2$ 各新覆盖 3 个元素（并列最多），取 $S_1$，未覆盖 $\{4,5,6\}$；第 2 步 $S_2$ 新覆盖 3 个（最多），取 $S_2$，全部覆盖。得到 $\{S_1, S_2\}$，大小 $2 = \mathrm{OPT}$，本实例上贪心恰好最优。

**(3) 贪心不总是最优**：换实例 $U' = \{1,\dots,6\}$、$A_1 = \{1,2,3,4\}$、$A_2 = \{1,2,5\}$、$A_3 = \{3,4,6\}$、$A_4 = \{5\}$、$A_5 = \{6\}$：贪心先取 $A_1$（4 个），剩余 $\{5,6\}$ 需再取 2 个集合，共 3 个；而 $\{A_2, A_3\}$ 已覆盖 $U'$，$\mathrm{OPT} = 2$，比值 $1.5$。**上界**：$H(6) = 1 + \frac12 + \frac13 + \frac14 + \frac15 + \frac16 = \frac{49}{20} = 2.45 \le \ln 6 + 1$，故贪心解 $\le H(n)\,\mathrm{OPT} \le (\ln n + 1)\mathrm{OPT}$（上例 $3 \le 2 \times 2.45$ 一致）；而 Feige 证明除非 NP 有准多项式算法，集合覆盖不存在 $(1 - \varepsilon)\ln n$ 的近似算法，故 $H(n)$ 量级已本质最优。

</details>
