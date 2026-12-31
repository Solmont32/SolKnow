---
title: 语法分析 (Syntax Analysis)
description: 从上下文无关文法、LL(1) 预测分析到 LR 项集族、递归下降与 Pratt 解析的完整推导
---

# 语法分析：从上下文无关文法到确定性解析

> **教材化导言**：语法分析（parsing）承接词法输出的 Token 流，依据文法判断句子结构是否合法，并构造**语法树**或**抽象语法树（AST）**。它是「下推自动机」理论在编译器中的核心落地，处于知识体系中承上（词法）启下（语义）的位置。学习目标：掌握上下文无关文法的形式化、推导与语法树、二义性消除、LL(1) 的 FIRST/FOLLOW 计算、LR 家族的项集规范族与冲突消解，并能手写递归下降与 Pratt 表达式解析器。前置知识：有限自动机、集合运算、栈与树。

<KnowledgeCard type="info" title="核心定义">

**上下文无关文法（CFG）** 是四元组 $G = (V, T, P, S)$：$V$ 为非终结符，$T$ 为终结符（Token），$P$ 为产生式集合 $A \to \alpha$（$A \in V$，$\alpha \in (V\cup T)^{*}$），$S$ 为开始符号。

**推导关系** $\Rightarrow$：若 $A \to \alpha \in P$，则对任意 $\beta, \gamma$ 有 $\beta A \gamma \Rightarrow \beta \alpha \gamma$。$\Rightarrow^{*}$ 为自反传递闭包。$L(G) = \{w \in T^{*} \mid S \Rightarrow^{*} w\}$。

**不变量**：一个 LR 分析器在读取句型 $w$ 的任意前缀（活前缀）时，栈内容加剩余输入构成一个**右句型**——这是自底向上解析正确性的基础。

</KnowledgeCard>

---

## 1. 上下文无关文法与二义性

### 1.1 推导、句型与语法树

- **最左推导 / 最右推导**：每步替换最左（或最右）非终结符。**最右推导又称规范推导（canonical derivation）**，是 LR 解析的理论基石。
- **语法树（parse tree）**：内部结点为非终结符，叶结点为终结符，忽略推导顺序后刻画等价的结构。

**定理**：$w \in L(G)$ 当且仅当存在以 $S$ 为根、句子为 $w$ 的语法树。**左递归与右递归**是两种常见的递归结构，直接左递归会令自顶向下分析陷入死循环，必须消除。

### 1.2 二义性与消除

**二义文法**：存在句子 $w$ 有两棵不同语法树（或两个不同的最左推导）。

经典表达式文法 $E \to E + E \mid E * E \mid (E) \mid \text{id}$ 是二义的。消除办法有两种：

1. **重写文法**：用分层非终结符编码优先级与结合性。
$$
\begin{aligned}
E &\to E + T \mid T \\
T &\to T * F \mid F \\
F &\to (E) \mid \text{id}
\end{aligned}
$$
2. **保留二义文法 + 优先级/结合性命中**（Yacc/Bison 的 `%left`、`%nonassoc`），由解析器在归约冲突时查表消解。

### 1.3 Chomsky 范式 (CNF)

**定义**：所有产生式形如 $A \to BC$ 或 $A \to a$（$B,C$ 为非终结符，$a$ 为终结符）。

**定理**：任一 CFG 都可转换为等价的 CNF，代价是文法规模膨胀。

<KnowledgeCard type="complexity" title="CYK 与 CNF">

CNF 的价值在于把**成员判定**化为动态规划：CYK 算法在 $O(n^3 |G|)$ 内判定 $w \in L(G)$，这是通用 CFG 解析的经典上界。确定性文法（LL/LR）能把代价降到线性 $O(n)$，这正是编译器偏爱 LL/LR 的原因。

</KnowledgeCard>

---

## 2. 自顶向下：LL(1) 分析

### 2.1 FIRST 与 FOLLOW

- $\text{FIRST}(\alpha)$：$\alpha$ 能推导出的串的首终结符集合（含 $\varepsilon$ 若 $\alpha \Rightarrow^{*} \varepsilon$）。
- $\text{FOLLOW}(A)$：可能在某些句型中紧跟在 $A$ 之后的终结符集合（对开始符号含输入右端标记 $\$$）。

**规则（FIRST）**：对 $X \to X_1 X_2 \dots X_k$，
$$
\text{FIRST}(X) \supseteq \text{FIRST}(X_1)\ \text{并},\ \text{若 } X_1 \Rightarrow^{*} \varepsilon \text{ 则继续并入} \text{FIRST}(X_2),\dots
$$
**规则（FOLLOW）**：若 $A \to \alpha B \beta$，则 $\text{FIRST}(\beta)\setminus\{\varepsilon\} \subseteq \text{FOLLOW}(B)$；若 $\beta \Rightarrow^{*}\varepsilon$，则 $\text{FOLLOW}(A) \subseteq \text{FOLLOW}(B)$。

### 2.2 构造预测分析表与 LL(1) 判定

对每个产生式 $A \to \alpha$ 与每个终结符 $a$：
- 若 $a \in \text{FIRST}(\alpha)$，置 $M[A,a] = A \to \alpha$；
- 若 $\varepsilon \in \text{FIRST}(\alpha)$，对每个 $b \in \text{FOLLOW}(A)$ 置 $M[A,b] = A \to \alpha$。

**定理（LL(1) 判定）**：文法 $G$ 是 LL(1) 的，当且仅当对每个非终结符 $A$ 的任意两条不同产生式 $A \to \alpha \mid \beta$，都有
$$
\text{FIRST}(\alpha) \cap \text{FIRST}(\beta) = \varnothing
$$
且当 $\alpha \Rightarrow^{*} \varepsilon$ 时 $\text{FIRST}(\beta) \cap \text{FOLLOW}(A) = \varnothing$。

<KnowledgeCard type="algorithm" title="LL(1) 分析器循环">

维护分析栈（初始含 $S\ \$$）与输入指针：

```text
loop:
  X = 栈顶; a = 当前输入符号
  if X is 非终结符: 查 M[X,a]，把产生式右部逆序压栈
  elif X == a:       弹栈，输入指针前移
  else:              报错（触发错误恢复）
until X == '#' 且输入耗尽
```

</KnowledgeCard>

<KnowledgeCard type="warning" title="LL(1) 的局限">

LL(1) 无法处理左递归，且对「相同前缀」的文法（如 `S → aB | aC`）会产生 FIRST 冲突。工程上用**提取左公因子**与**消除左递归**来修复，但代价是可读性下降，且无法表达运算符优先级——这正是 LR 与 Pratt 出场的动机。

</KnowledgeCard>

---

## 3. 自底向上：LR 家族

### 3.1 项与项集规范族

**LR(0) 项**：在产生式右部某位置插入点 `·`，如 $A \to \alpha \cdot \beta$，表示「已识别 $\alpha$，期待 $\beta$」。

- **闭包 CLOSURE($I$)**：若 $A \to \alpha \cdot B\beta \in I$，把 $B$ 的全部产生式项 $B \to \cdot \gamma$ 加入。
- **转移 GOTO($I, X$)**：把 $I$ 中所有形如 $A \to \alpha \cdot X \beta$ 的项改为 $A \to \alpha X \cdot \beta$，再取闭包。

从增广文法 $S' \to S$ 的项 $\{S' \to \cdot S\}$ 出发反复求闭包与转移，得到**项集规范族（canonical collection）** 与 **LR(0) 自动机**。

### 3.2 家族成员与冲突

| 分析器 | 用到的项 | 归约动作 | 冲突类型 | 能力 |
|--------|----------|----------|----------|------|
| LR(0) | LR(0) 项 | 整行归约 | 移进-归约 / 归约-归约 | 最弱 |
| SLR(1) | LR(0) 项 | 仅当 $a \in \text{FOLLOW}(A)$ | 冲突减少 | 中 |
| LALR(1) | 核项 + 向前看 | 合并同心项集 | 可能归约-归约 | 实用主流 |
| CLR(1) | LR(1) 项 $[A\to\alpha\cdot\beta, a]$ | 精确向前看 | 最少 | 最强 |

**移进-归约冲突**：状态中同时存在「可移进 $a$」与「可归约」。**归约-归约冲突**：同状态下两条归约。

<KnowledgeCard type="theorem" title="LALR(1) 的定位">

LALR(1) = 把 CLR(1) 中「核相同、向前看不同」的项集合并（同心合并），从而把状态数压到与 SLR(1) 同阶，同时保持几乎 CLR(1) 的能力。**定理**：LALR(1) 不引入新的移进-归约冲突，但**可能引入归约-归约冲突**（同心项集合并所致）。这正是 yacc/bison 默认使用 LALR(1) 的原因——兼顾表大小与表达力。

</KnowledgeCard>

### 3.3 用优先级消解移进-归约冲突

当状态既有 $E \to E \cdot +E$（可移进），又有 $E \to E + E \cdot$（可归约）时，可用**优先级与结合性**决定：

```text
移进-归约冲突判定（Yacc 风格）：
  比较 待移进符号 a 的优先级 与 待归约产生式的优先级
    a 更高        → 移进
    产生式更高    → 归约
    相同且左结合  → 归约
    相同且右结合  → 移进
    无优先级声明  → 默认移进（并告警）
```

---

## 4. 递归下降与 Pratt 解析

**递归下降（recursive descent）**：为每个非终结符写一个函数，手工实现 LL(1)（或 LL(k)）决策。

**Pratt 解析（top-down operator precedence）**：用「绑定力（binding power）」统一处理表达式优先级与结合性，天然支持用户自定义运算符（如 LLVM、Rust、Python 的 PEG 解析器）。核心思想：`parse_expr(min_bp)` 只在下一个运算符的绑定力大于 `min_bp` 时继续「吃」运算符。

---

## 5. 代码实现

### 5.1 完整可运行：Pratt 表达式解析器（C++）

```cpp
// pratt.cpp —— 运算符优先级表达式解析器，支持 + - * / 与括号、一元负号
#include <cctype>
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string op;                    // 运算符或 "num"
    long value = 0;                    // 叶子数值
    std::unique_ptr<Node> lhs, rhs;    // 左右子树
};

std::string src;
size_t pos = 0;

void skip() { while (pos < src.size() && std::isspace((unsigned char)src[pos])) ++pos; }

// 返回 (左绑定力, 右绑定力)；0 表示非运算符
void binding_power(const std::string& op, int& lbp, int& rbp) {
    if (op == "+" || op == "-") { lbp = 1; rbp = 2; }        // 左结合
    else if (op == "*" || op == "/") { lbp = 3; rbp = 4; }
    else { lbp = 0; rbp = 0; }
}

std::unique_ptr<Node> parse_expr(int min_bp);

std::unique_ptr<Node> parse_atom() {
    skip();
    if (src[pos] == '(') {
        ++pos;
        auto n = parse_expr(0);
        skip();
        if (src[pos] == ')') ++pos;
        return n;
    }
    if (src[pos] == '-') {              // 一元负号，绑定力最高
        ++pos;
        auto zero = std::make_unique<Node>();
        zero->op = "num"; zero->value = 0;
        auto n = std::make_unique<Node>();
        n->op = "-"; n->lhs = std::move(zero); n->rhs = parse_expr(5);
        return n;
    }
    long v = 0;
    while (pos < src.size() && std::isdigit((unsigned char)src[pos]))
        v = v * 10 + (src[pos++] - '0');
    auto n = std::make_unique<Node>();
    n->op = "num"; n->value = v;
    return n;
}

std::unique_ptr<Node> parse_expr(int min_bp) {
    auto lhs = parse_atom();
    while (true) {
        skip();
        std::string op(1, src[pos]);
        int lbp, rbp;
        binding_power(op, lbp, rbp);
        if (lbp == 0 || lbp < min_bp) break;   // 绑定力不足，交还给上层
        pos++;                                  // 吃掉运算符
        auto rhs = parse_expr(rbp);             // 右结合性由 rbp 控制
        auto n = std::make_unique<Node>();
        n->op = op; n->lhs = std::move(lhs); n->rhs = std::move(rhs);
        lhs = std::move(n);
    }
    return lhs;
}

long eval(const Node* n) {
    if (n->op == "num") return n->value;
    long a = eval(n->lhs.get()), b = eval(n->rhs.get());
    if (n->op == "+") return a + b;
    if (n->op == "-") return a - b;
    if (n->op == "*") return a * b;
    return a / b;                              // "/"
}

int main() {
    src = "2 + 3 * (4 - 1) - -5";
    pos = 0;
    auto tree = parse_expr(0);
    std::cout << src << " = " << eval(tree.get()) << "\n";  // 期望 16
}
```

### 5.2 递归下降识别 LL(1) 文法骨架

```cpp
// 文法: E -> T E' ; E' -> + T E' | ε ; T -> F T' ; T' -> * F T' | ε ; F -> ( E ) | id
// 每个非终结符对应一个函数，用 FIRST/FOLLOW 决定分支
void parse_E();  void parse_E_prime();
void parse_T();  void parse_T_prime();
void parse_F();

void parse_F() {
    if (match(LPAREN)) { parse_E(); expect(RPAREN); }
    else if (peek() == ID) advance();
    else error("期望 ( 或 id");
}
void parse_E_prime() {
    while (peek() == PLUS) { advance(); parse_T(); }  // 循环替递归，左递归消除后
}
```

---

## 6. 教材化例题与解析

### 例题 1：计算 FIRST 与 FOLLOW

**题目**：给定文法
$$
E \to T E',\quad E' \to +T E' \mid \varepsilon,\quad T \to F T',\quad T' \to *F T' \mid \varepsilon,\quad F \to (E) \mid \text{id}
$$
求各非终结符的 FIRST 与 FOLLOW。

<details>
<summary>Check Solution</summary>

| 非终结符 | FIRST | FOLLOW |
|----------|-------|--------|
| $E$ | $\{(\ ,\ \text{id}\}$ | $\{\ ),\ \$ \}$ |
| $E'$ | $\{+,\ \varepsilon\}$ | $\{\ ),\ \$ \}$ |
| $T$ | $\{(\ ,\ \text{id}\}$ | $\{+,\ ),\ \$\}$ |
| $T'$ | $\{*,\ \varepsilon\}$ | $\{+,\ ),\ \$\}$ |
| $F$ | $\{(\ ,\ \text{id}\}$ | $\{*,\ +,\ ),\ \$\}$ |

**要点**：$E'$ 的 FOLLOW 来自 $E$ 的 FOLLOW（因 $E'$ 位于 $E$ 末尾且可推 $\varepsilon$）；$T'$ 的 FOLLOW 需并入 $\text{FOLLOW}(E')$ 与 $\text{FIRST}(E')$。该文法无 FIRST/FOLLOW 冲突，是 **LL(1)** 的。

</details>

### 例题 2：判断是否 LL(1)

**题目**：文法 $S \to aB \mid aC$ 是否 LL(1)？如何修复？

<details>
<summary>Check Solution</summary>

不是。两条产生式首字符都可能是 `a`，$\text{FIRST}(aB) \cap \text{FIRST}(aC) = \{a\} \ne \varnothing$，预测表出现多重入口。

**修复（提取左公因子）**：
$$
S \to a S',\quad S' \to B \mid C
$$
若 $B,C$ 的 FIRST 集不交，则修复后可用 LL(1)。可见左公因子提取是自顶向下分析的必要预处理。

</details>

### 例题 3：移进-归约冲突

**题目**：状态 $I$ 含项 $E \to E \cdot +E$ 与 $E \to E + E\cdot$，输入为 `+` 时如何决策？

<details>
<summary>Check Solution</summary>

这是经典移进-归约冲突。设 `+` 为左结合、优先级 1：
- 比较 `+` 的优先级与产生式 $E \to E + E$ 的优先级（取产生式最右终结符 `+`，同为 1）；
- 优先级相同且**左结合** → 选择**归约**，从而保证 `a+b+c` 解析为 `(a+b)+c`。

若改用 `%right`，则相同优先级下选择**移进**，得到右结合。若无任何优先级声明，Yacc 默认移进并告警。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：消除直接左递归

**题目**：将 $E \to E + T \mid T$ 改写为不含左递归的等价文法。

<details>
<summary>Check Solution</summary>

标准变换：$A \to A\alpha \mid \beta$（$\beta$ 不以 $A$ 开头）等价于
$$
A \to \beta A',\quad A' \to \alpha A' \mid \varepsilon
$$
代入得 $E \to T E'$，$E' \to +T E' \mid \varepsilon$。该文法即为标准 LL(1) 表达式文法。

</details>

### 练习 2：SLR(1) 与 LALR(1) 之别

**题目**：说明为什么存在「SLR(1) 有冲突但 LALR(1) 无冲突」的文法，举例说明。

<details>
<summary>Check Solution</summary>

SLR(1) 用「整条 FOLLOW 集」作归约判定，可能过宽。经典例子：
$$
S \to L = R \mid R,\quad L \to *R \mid \text{id},\quad R \to L
$$
在识别到 `id` 且下一个是 `=` 时，SLR 因 `=` $\in$ FOLLOW($R$) 而误判可归约 $R\to L$，与移进 `=` 冲突。而 LALR(1)/CLR(1) 用**精确向前看** `=`，只在 $L$ 处于 `=` 左侧时才归约，故无冲突。

</details>

### 练习 3：LR 分析栈模拟

**题目**：用上述表达式文法，模拟 LR 分析器对输入 `id + id $` 的移进-归约过程（给出栈内容与动作序列）。

<details>
<summary>Check Solution</summary>

```text
栈            输入         动作
0             id + id $    shift id
0 id          + id $       reduce F -> id
0 F           + id $       reduce T -> F
0 T           + id $       reduce E -> T
0 E           + id $       shift +
0 E +         id $         shift id
0 E + id      $            reduce F -> id
0 E + F       $            reduce T -> F
0 E + T       $            reduce E -> E + T
0 E           $            accept
```

</details>
