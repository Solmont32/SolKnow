---
title: 词法分析 (Lexical Analysis)
description: 从正则表达式到有限自动机的形式化推导、Thompson 构造与 DFA 最小化及其工程实现
---

# 词法分析：从正则语言到有限自动机的确定性识别

> **教材化导言**：词法分析（扫描，scanning）是编译器的第一道关口。它读取字符流，输出 **Token** 序列，同时丢弃空白与注释。本章在知识体系中扮演「把非结构化的字符变成结构化的单词」的角色，是**正则语言与有限自动机**理论在工程中的第一次落地。学习目标：掌握正则表达式的形式化语义、Thompson 构造法、子集构造法与 DFA 最小化，并能手写一个基于状态转移表的扫描器。前置知识：离散数学中的集合与关系、形式语言基础。

<KnowledgeCard type="info" title="核心定义">

**词法单元（Token）** 是一个二元组 $\text{token} = \langle \text{type}, \text{lexeme} \rangle$，其中 type 来自有限而固定的词法类别集合（如 `IDENTIFIER`、`NUMBER`、`PLUS`），lexeme 是源程序中匹配到的原始字符串。

**正则表达式** $r$ 定义语言 $L(r)$：
$$
\begin{aligned}
L(\varepsilon) &= \{\varepsilon\}, & L(a) &= \{a\}\ (a \in \Sigma),\\
L(r_1 \mid r_2) &= L(r_1) \cup L(r_2), & L(r_1 r_2) &= L(r_1)L(r_2),\\
L(r^{*}) &= (L(r))^{*}, & L((r)) &= L(r).
\end{aligned}
$$

**不变量**：词法规则集合 $\{r_1,\dots,r_k\}$ 所描述的语言，必须能被一台确定有限自动机（DFA）在单趟、无回溯的 $O(n)$ 扫描中识别——这是「用 3 型文法做词法」的根本依据。

</KnowledgeCard>

---

## 1. 形式化定义与自动机理论

### 1.1 有限自动机的两种形态

**确定性有限自动机（DFA）** 是一个五元组 $M = (Q, \Sigma, \delta, q_0, F)$，其中 $\delta: Q \times \Sigma \to Q$ 是**全函数**：每个状态对每个输入符号有且仅有一个后继。

**非确定性有限自动机（NFA）** 为 $N = (Q, \Sigma, \delta, q_0, F)$，其中 $\delta: Q \times (\Sigma \cup \{\varepsilon\}) \to 2^{Q}$，允许 $\varepsilon$ 转移与多重转移。

定义 $\delta$ 的自然扩张 $\hat\delta$：$\hat\delta(q, \varepsilon) = q$，$\hat\delta(q, wa) = \delta(\hat\delta(q,w), a)$。$M$ 接受串 $w$ 当且仅当 $\hat\delta(q_0, w) \in F$。

### 1.2 Thompson 构造法（正则 → NFA）

**定理（Thompson，1968）**：对任意正则表达式 $r$，存在一台 NFA $N(r)$，使得 $L(N(r)) = L(r)$，且 $N(r)$ 恰有一个起始状态与一个接受状态。

**构造**（对 $r$ 的结构做归纳）：

```text
1. 基本符号 a：       q0 ──a──▶ qf
2. 连接 r1 r2：        N(r1) ──ε──▶ N(r2)
3. 选择 r1 | r2：      new ─┬─ε─▶ N(r1) ─┬─ε─▶ newf
                            └─ε─▶ N(r2) ─┘
4. 闭包 r*：           new ─ε─▶ N(r) ─ε─▶ qf ,  并加 qf ─ε─▶ new , new ─ε─▶ qf
```

**正确性证明（结构归纳法）**：设归纳假设为「对 $r$ 的子表达式 $r'$，$L(N(r'))=L(r')$ 且 $N(r')$ 单入单出」。
- 基本情形：单边图显然接受 $\{a\}$。
- 连接：$\varepsilon$ 边把 $L(r_1)$ 与 $L(r_2)$ 首尾相接，故接受语言为 $L(r_1)L(r_2)$。
- 选择：新起点经 $\varepsilon$ 边可进入任一支，接受语言为并集。
- 闭包：$\varepsilon$ 边允许 0 次（跳过）或多次（回边）经过 $N(r)$，故接受语言为 $(L(r))^{*}$。
由归纳原理，结论对所有正则表达式成立。$\blacksquare$

<KnowledgeCard type="complexity" title="复杂度分析：状态规模">

Thompson 构造是**线性**的：若 $r$ 的语法树含 $m$ 个运算符与 $|r|$ 个符号，则 $N(r)$ 的状态数 $|Q| \le 2|r|$，边数同样为 $O(|r|)$。代价是引入大量 $\varepsilon$ 转移，为后续子集构造埋下 $O(2^{n})$ 的隐患。

</KnowledgeCard>

### 1.3 子集构造法（NFA → DFA）

引入两个工具：$\varepsilon\text{-closure}(T)$（从集合 $T$ 经 $\varepsilon$ 边可达的全部状态）与 $\text{move}(T, a)$（从 $T$ 经符号 $a$ 一步可达的状态集合）。

**算法**：以 $\varepsilon\text{-closure}(\{q_0\})$ 为起始 DFA 状态，逐字符扩展，把状态集合作为 DFA 状态。

**定理（子集构造正确性）**：对任意串 $w$，若 DFA 状态 $q_D = \varepsilon\text{-closure}(\text{move}(\dots))$ 由子集构造得到，则 $q_D$ 恰为 NFA 从 $q_0$ 读入 $w$ 后可停留的状态集合。

**证明（对 $|w|$ 归纳）**：归纳假设「DFA 在读完 $w$ 后所处状态等于 NFA 读 $w$ 后的 $\varepsilon$-闭包」。基础情形 $w=\varepsilon$ 由定义成立。归纳步：读入 $wa$ 时，DFA 先在代表 $w$ 的集合上取 $\text{move}(\cdot, a)$ 再取 $\varepsilon$-闭包，正是 NFA 读 $wa$ 后的可达闭包。故两者始终一致，接受性（是否含 $F$ 元素）因此相同。$\blacksquare$

<KnowledgeCard type="warning" title="状态爆炸">

子集构造产生的 DFA 状态数最坏可达 $O(2^{n})$（$n$ 为 NFA 状态数）。经典下界例子是识别「倒数第 $k$ 个字符是 $a$」的语言 $L = (a\mid b)^{*}a(a\mid b)^{k-1}$，其最小 DFA 恰需 $2^{k}$ 个状态。

</KnowledgeCard>

### 1.4 DFA 最小化（Hopcroft 算法）

**Myhill–Nerode 定理**：语言 $L$ 的等价类数（不可区分右语言的数目）恰等于其最小 DFA 的状态数。因此最小 DFA 在同构意义下唯一。

**划分细化算法**：维护状态的划分 $\Pi$，初始为 $\{F,\ Q\setminus F\}$；反复检查任一可被某符号 $a$ 区分的划分块，将其拆开，直到不再变化。

<KnowledgeCard type="complexity" title="Hopcroft 最小化">

朴素划分法 $O(n^2)$；**Hopcroft 算法**用「分裂者集合（splitter）」与栈维护，可做到 $O(n \log n)$ 时间复杂度、$O(n)$ 空间（$n$ 为状态数）。这是 DFA 最小化的工程标准实现。

</KnowledgeCard>

---

## 2. 最长匹配与前瞻（Maximal Munch）

真实扫描器面对 `if8` 这类输入，必须遵守两条规则：

1. **最长匹配（Maximal Munch）**：优先取最长可接受前缀；
2. **规则优先（Priority）**：长度相同时，按词法规则书写顺序取先者（故关键字写在标识符之前）。

若某模式匹配后仍可能更长，扫描器需**前瞻（lookahead）** 多读若干字符再决定：

```text
输入：forx  →  先读到 for，再看下一个字符是 x（标识符延续符），
              于是回退，整体识别为 IDENTIFIER("forx")，而非关键字 for。
```

工程做法是 **DFA + 回退点（last accepting position）**：沿 DFA 前进，记住最近一次的接受位置，若后续失败则回退到该位置。

---

## 3. 代码实现

### 3.1 完整可运行：正则 → NFA → DFA 转换器（Python）

```python
# regex_nfa_dfa.py —— Thompson 构造 + 子集构造 + DFA 模拟
from collections import deque

EPS = "ε"

class NFA:
    def __init__(self):
        self.trans = {}          # (state, symbol) -> set(state)
        self.start = 0
        self.accept = 0
        self._id = 1

    def new_state(self):
        s = self._id
        self._id += 1
        return s

    def add(self, src, sym, dst):
        self.trans.setdefault((src, sym), set()).add(dst)

def build(ast):
    """ast 是嵌套元组: ('cat',a,b) ('alt',a,b) ('star',a) ('char','a') ('eps',)。"""
    nfa = NFA()
    def go(node):
        tag = node[0]
        if tag == "char":
            a, b = nfa.new_state(), nfa.new_state()
            nfa.add(a, node[1], b)
            return a, b
        if tag == "eps":
            a, b = nfa.new_state(), nfa.new_state()
            nfa.add(a, EPS, b)
            return a, b
        if tag == "cat":
            a1, b1 = go(node[1]); a2, b2 = go(node[2])
            nfa.add(b1, EPS, a2)
            return a1, b2
        if tag == "alt":
            a, b = nfa.new_state(), nfa.new_state()
            a1, b1 = go(node[1]); a2, b2 = go(node[2])
            nfa.add(a, EPS, a1); nfa.add(a, EPS, a2)
            nfa.add(b1, EPS, b); nfa.add(b2, EPS, b)
            return a, b
        if tag == "star":
            a, b = nfa.new_state(), nfa.new_state()
            a1, b1 = go(node[1])
            nfa.add(a, EPS, a1); nfa.add(a, EPS, b)
            nfa.add(b1, EPS, a1); nfa.add(b1, EPS, b)
            return a, b
        raise ValueError(node)
    nfa.start, nfa.accept = go(ast)
    return nfa

def eps_closure(nfa, states):
    stack, seen = list(states), set(states)
    while stack:
        s = stack.pop()
        for t in nfa.trans.get((s, EPS), ()):
            if t not in seen:
                seen.add(t); stack.append(t)
    return seen

def move(nfa, states, ch):
    out = set()
    for s in states:
        out |= nfa.trans.get((s, ch), set())
    return out

def subset(nfa):
    """子集构造：返回 (dfa_trans, dfa_start, dfa_accepts)。"""
    alphabet = {c for (_, c) in nfa.trans if c != EPS}
    start = frozenset(eps_closure(nfa, {nfa.start}))
    dfa = {start: {}}
    accepts = set()
    q = deque([start])
    while q:
        cur = q.popleft()
        if nfa.accept in cur:
            accepts.add(cur)
        for ch in alphabet:
            nxt = frozenset(eps_closure(nfa, move(nfa, cur, ch)))
            if not nxt:
                continue
            dfa[cur][ch] = nxt
            if nxt not in dfa:
                dfa[nxt] = {}
                q.append(nxt)
    return dfa, start, accepts

def match(dfa, start, accepts, text):
    cur = start
    for ch in text:
        if ch not in dfa[cur]:
            return False
        cur = dfa[cur][ch]
    return cur in accepts

# (a|b)*abb
ast = ("cat", ("cat", ("star", ("alt", ("char", "a"), ("char", "b"))),
                     ("char", "a")),
              ("cat", ("char", "b"), ("char", "b")))
nfa = build(ast)
dfa, start, accepts = subset(nfa)
print("DFA states:", len(dfa))
for t in ["abb", "aabb", "ab", "babb", "aabbb"]:
    print(t, "->", match(dfa, start, accepts, t))
```

### 3.2 手写扫描器：状态转移表（C）

```c
#include <ctype.h>
#include <stdbool.h>
#include <stdio.h>

/* 一个极简 C 子集扫描器：识别标识符/关键字、十进制整数、单字符运算符 */
typedef enum { TK_ID, TK_NUM, TK_OP, TK_EOF, TK_ERR } TokKind;

typedef struct { TokKind kind; const char *lexeme; int len; } Token;

static const char *kw[] = {"if", "else", "while", "return", "int", NULL};

static bool is_kw(const char *s, int n) {
    for (int i = 0; kw[i]; i++) {
        int j = 0;
        while (kw[i][j] && j < n && kw[i][j] == s[j]) j++;
        if (kw[i][j] == '\0' && j == n) return true;  /* 长度与内容都相等 */
    }
    return false;
}

/* 主循环：最长匹配。pos 为输入游标 */
Token next_token(const char *src, int *pos) {
    while (src[*pos] == ' ' || src[*pos] == '\t' || src[*pos] == '\n') (*pos)++;
    int start = *pos;
    char c = src[*pos];
    if (c == '\0') return (Token){TK_EOF, src + start, 0};

    if (isalpha((unsigned char)c) || c == '_') {           /* 标识符/关键字 */
        while (isalnum((unsigned char)src[*pos]) || src[*pos] == '_') (*pos)++;
        Token t = {is_kw(src + start, *pos - start) ? TK_OP : TK_ID,
                   src + start, *pos - start};
        return t;
    }
    if (isdigit((unsigned char)c)) {                       /* 整数 */
        while (isdigit((unsigned char)src[*pos])) (*pos)++;
        return (Token){TK_NUM, src + start, *pos - start};
    }
    (*pos)++;                                              /* 其他单字符运算符 */
    return (Token){TK_OP, src + start, 1};
}
```

### 3.3 Lex / Flex 的工作原理

Flex 把一组「正则 + 动作」编译成 C 代码，其核心正是本章三件套：

```text
Flex 内部流程：
  .l 规则文件
    └─ 每条正则 → Thompson 构造 → NFA
         └─ 合并为单个 NFA（新起点经 ε 连到各规则起点）
              └─ 子集构造 → 一个合并 DFA
                   └─ 按 Flex 规则排序（最长匹配 + 最先声明优先）
                        └─ 生成 yylex() 的 DFA 驱动表
```

---

## 4. 教材化例题与解析

### 例题 1：为 `(a|b)*abb` 手工构造 NFA 与 DFA

**题目**：给出 `(a|b)*abb` 的 Thompson NFA（可文字描述）与子集构造得到的 DFA 状态转移。

<details>
<summary>Check Solution</summary>

**NFA**：先分别构造 `a|b` 与 `(a|b)*`，再连接 `a`、`b`、`b`。整体单入单出，状态数 $2\times 4 + 2 = 10$。

**子集构造（DFA 状态以 NFA 状态集合命名）**：

| DFA 状态 | 代表集合 | 读 `a` | 读 `b` | 接受？ |
|----------|----------|--------|--------|--------|
| $A$ | $\{0,1,2,4,7\}$ | $B$ | $C$ | 否 |
| $B$ | $\{1,2,3,4,6,7,8\}$ | $B$ | $D$ | 否 |
| $C$ | $\{1,2,4,5,6,7\}$ | $B$ | $C$ | 否 |
| $D$ | $\{1,2,4,5,6,7,9\}$ | $B$ | $E$ | 否 |
| $E$ | $\{1,2,4,5,6,7,10\}$ | $B$ | $C$ | **是** |

只有进入状态 $E$（读到子串 `abb` 结尾）才接受。

</details>

### 例题 2：识别浮点数字面量

**题目**：为形如 `1`、`3.14`、`.5`、`2.`、`1e-10`、`2.5E+3` 的浮点字面量写出正则表达式，并说明为何「最长匹配」至关重要。

<details>
<summary>Check Solution</summary>

正则（经典 C 化简版）：
$$
\text{num} = (\text{digits}\ \text{`.`}\ \text{digits?} \mid \text{`.`}\ \text{digits} \mid \text{digits}) (\,[eE][+\!-\!]?\,\text{digits})?
$$
其中 $\text{digits} = [0\text{-}9]^{+}$。

**为什么最长匹配重要**：源串 `1..3` 若允许「读到第一个 `.` 就停」，会把 `1.` 当浮点、把 `.3` 当另一 token，语义与本意不符。最长匹配强制扫描器「能读多长读多长」，再用回退点纠正——例如 `1.e`（`e` 后未跟数字）应回退为 `1.` 后接标识符 `e`。

</details>

### 例题 3：关键字与标识符的冲突消解

**题目**：说明为何 `int` 既能匹配关键字规则又能匹配标识符规则，扫描器如何消解？

<details>
<summary>Check Solution</summary>

两条规则匹配长度相同（都是 3），进入**规则优先**判定。工程上有两种实现：
1. **规则排序法**：把关键字正则写在标识符之前，Flex 取先声明者；
2. **查表法**：统一按标识符识别，再在保留字哈希表中查询，命中则改判为关键字。

后者更易维护（增删关键字不必重排 DFA），是多数手写扫描器的选择。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：DFA 最小化

**题目**：给定识别 `(a|b)*abb` 的 5 状态 DFA，验证它是否已是最小 DFA，若不是请给出最小化结果。

<details>
<summary>Check Solution</summary>

用 Myhill–Nerode 考察两两状态能否被同一后缀区分。初始划分 $\Pi_0 = \{F\},\ \{A,B,C,D\}$。对符号 `b`：$A \to C$、$B \to D$，而 $C,D$ 同块，暂不分裂；对 `a`：$A \to B$。继续细化后 5 个状态两两可区分（各对应「还需读入的 `abb` 前缀长度」不同），故**已是最小 DFA**。

</details>

### 练习 2：从正则到状态转移表

**题目**：为 `[0-9]+(\.[0-9]+)?` 手工列出 DFA 状态与转移表（用 `d` 表示数字，`.` 表示小数点）。

<details>
<summary>Check Solution</summary>

```text
状态      | d   | .    | 其他 | 接受
----------+-----+------+------+-----
S0 起始   | S1  | err  | err  | 否
S1 整数   | S1  | S2   | acc  | 是
S2 小数   | S3  | err  | err  | 否
S3 小数尾 | S3  | err  | acc  | 是
```

- `S1` 接受使得 `12` 合法；`S3` 接受使得 `12.5` 合法；
- `12.`（进入 `S2` 后结束）不可接受，符合大多数语言「小数点后必须有数字」的约定。

</details>

### 练习 3：扫描器复杂度分析

**题目**：一个使用回退的扫描器，其最坏时间复杂度是否仍为 $O(n)$？说明理由。

<details>
<summary>Check Solution</summary>

是。关键在于**回退距离有上界**：设最长 token 长度为 $L$（词法规则固定，$L$ 为常数），则每次回退至多 $L-1$ 个字符。虽然单个 token 的扫描可能前进 $L$ 后回退，但每个字符被「前进」的总次数以 $L$ 为常数上界，故总时间为 $O(Ln) = O(n)$。若 $L$ 非常大（如超长字符串字面量），则需在设计中单独处理。

</details>
