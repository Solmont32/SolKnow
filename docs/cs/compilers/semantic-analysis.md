---
title: 语义分析与中间代码 (Semantic Analysis & IR)
description: 属性文法与语法制导翻译、类型系统与类型检查、三地址码与 SSA 形式的完整推导
---

# 语义分析与中间代码：从类型系统到 SSA 形式

> **教材化导言**：语法分析只保证「结构合法」，语义分析才回答「程序是否有意义」。本章建立**属性文法**这一形式化工具，用它驱动语法制导翻译（SDT），完成类型检查、符号表构造，并把 AST 降级为机器无关的**中间表示（IR）**。IR 是前端与后端的契约：它必须足够高层以便分析与优化，又足够低层以便生成目标码。学习目标：掌握 S 属性与 L 属性的区别、语法制导定义到遍历顺序的映射、类型等价与子类型、三地址码与四元式、SSA 与 $\phi$ 函数。前置知识：语法分析、集合论、图论。

<KnowledgeCard type="info" title="核心定义">

**属性文法** 是在 CFG 上附加属性与语义规则的文法：每个文法符号 $X$ 带一组属性，每条产生式 $A \to X_1\dots X_n$ 关联一组**语义规则**，形如 $b := f(c_1,\dots,c_k)$。

- **综合属性（synthesized）**：属性值由子结点向上计算，$A.a := f(X_1.c,\dots)$；
- **继承属性（inherited）**：属性值由父/兄弟结点向下或横向传递，$X_i.b := f(A.a, X_1.c,\dots)$。

**不变量**：只含综合属性的 SDD（**S 属性定义**）可用**自底向上**的 LR 分析在一趟内求值；同时含继承属性的 **L 属性定义** 只要满足「继承属性仅依赖父结点属性与其左侧兄弟属性」，就可用**深度优先、从左到右**的遍历求值。

</KnowledgeCard>

---

## 1. 属性文法与语法制导翻译

### 1.1 S 属性与 L 属性的形式化区分

**S 属性定义（S-Attributed）**：仅含综合属性。
- 求值顺序：后序遍历（post-order）；
- 实现：与 LR 分析器天然契合，归约时即计算。

**L 属性定义（L-Attributed）**：继承属性 $X_i.a$ 的取值只依赖
$$
A \text{ 的属性},\quad X_1 \text{ 的属性},\dots,\ X_{i-1} \text{ 的属性},\quad X_i \text{ 自身的属性（不含循环依赖）}.
$$
- 求值顺序：前序+中序混合（深度优先、先左后右）；
- 实现：递归下降或 LL 分析器天然契合。

<KnowledgeCard type="theorem" title="求值顺序的存在性">

**定理**：若 SDD 是 L 属性的，则存在一个深度优先的从左到右遍历，使得每个属性在其所有依赖计算完毕后再求值。**推论**：S 属性是 L 属性的特例（不含继承属性，条件空成立）。这一结论把「属性依赖图」的拓扑序问题化简为固定的遍历顺序。

</KnowledgeCard>

### 1.2 语法制导翻译方案 (SDT)

SDT 是把语义动作嵌入产生式右部的方案。对 LL 分析，动作嵌入位置决定求值时机；对 LR 分析，动作被编码为**标记非终结符** $M$，在栈上占位。

```text
S 属性（LR 友好）：    E -> E1 + T   { E.val = E1.val + T.val }
L 属性（LL 友好）：    D -> T { L.inh = T.type } L { D.type = L.type }
```

---

## 2. 类型系统与类型检查

### 2.1 类型等价：结构等价 vs 名字等价

- **结构等价**：两个类型等价当且仅当它们的结构逐层相同（`struct {int a; int b;}` 与 `struct {int x; int y;}` 等价）。
- **名字等价**：类型由声明引入的名字标识，仅在名字相同时等价（C 的 `typedef`、`struct` 标签语义）。

$$
\equiv_{\text{struct}}:\ \dfrac{\tau_1 \equiv \sigma_1 \quad \tau_2 \equiv \sigma_2}{\tau_1 \times \tau_2 \equiv \sigma_1 \times \sigma_2}
\qquad
\equiv_{\text{name}}:\ \tau \equiv \sigma \iff \text{name}(\tau) = \text{name}(\sigma)
$$

### 2.2 子类型关系

子类型 $\tau <: \sigma$ 表示「$\tau$ 的值可用于任何期待 $\sigma$ 之处」（Liskov 替换原则的形式化）。核心规则：

$$
\text{S-Refl}:\ \dfrac{}{\tau <: \tau}
\qquad
\text{S-Trans}:\ \dfrac{\tau <: \sigma \quad \sigma <: \rho}{\tau <: \rho}
\qquad
\text{S-Width}:\ \dfrac{}{\{l_1:\tau_1,\dots,l_n:\tau_n, m:\mu\} <: \{l_1:\tau_1,\dots,l_n:\tau_n\}}
$$

**函数子类型是逆变的**：$(\sigma \to \tau) <: (\sigma' \to \tau')$ 当且仅当 $\sigma' <: \sigma$ 且 $\tau <: \tau'$（参数逆变、返回协变）。

### 2.3 类型推断：Hindley–Milner 概览

HM 是 ML/Haskell 的类型系统基础，核心是**合一（unification）** + **泛化/实例化**：

1. 为每个未知类型分配类型变量 $\alpha$；
2. 对表达式生成约束（如 `+` 要求两侧同类型）；
3. 用 Robinson 合一算法求最一般合一子（MGU）；
4. 对未被环境约束的变量做**全称量化**（let 泛化），得到多态类型。

**定理（HM 主类型）**：若表达式在 HM 下可类型化，则存在唯一的最一般类型方案（principal type），任何其他合法类型都是它的实例。这保证类型推断无需类型标注即完备。

<KnowledgeCard type="complexity" title="合一的复杂度">

Robinson 合一在无环项上是 $O(n)$（近乎线性，取决于并查集与项表示的实现）；带 occurs-check 时最坏 $O(n^2)$。HM 推断的总体复杂度与程序规模的平方成正比（嵌套 let 泛化），工程上通过限制泛化点（如只对 let 绑定泛化）来加速。

</KnowledgeCard>

### 2.4 符号表与作用域链

符号表用**作用域链（scope chain）** 实现嵌套作用域：

```text
作用域链（栈式）：
  enter_scope()  压入新哈希表
  bind(name, sym) 写入当前表
  lookup(name)   自顶向当前表逐层查找，命中即返回（内层遮蔽外层）
  exit_scope()   弹出当前表
```

更复杂的语言（含块级函数、闭包）需要区分「词法作用域」与「动态作用域」，并在 AST 上做名称解析（name resolution）与作用域上浮。

---

## 3. 中间表示 (IR)：三地址码与 SSA

### 3.1 三地址码与四元式

**三地址码** 每条指令至多含一个运算符、三个操作数（两个源、一个目标），如 `x = y op z`。**四元式** 把指令表示为 `(op, arg1, arg2, result)`：

```text
源： a = b * c + d

三地址码：                四元式：
  t1 = b * c             (mul, b,   c,   t1)
  t2 = t1 + d            (add, t1,  d,   t2)
  a  = t2                (asn, t2,  _,   a)
```

常见指令种类：赋值、二元/一元运算、复制、无条件跳转 `goto L`、条件跳转 `if x relop y goto L`、过程调用与返回、索引/指针存取。

### 3.2 SSA 与 $\phi$ 函数

**静态单赋值（SSA）**：每个变量在程序中**只被赋值一次**，后续改写通过创建带下标的版本（如 `x1, x2, ...`）实现。

在控制流汇合点（多前驱的基本块入口），用 **$\phi$ 函数** 选择来自不同前驱的版本：
$$
x_3 = \phi(x_1, x_2)
$$
含义：若控制流来自左侧前驱则 $x_3 = x_1$，否则 $x_3 = x_2$。

```text
有 SSA                无 SSA（原始）
  x1 = 1                x = 1
  if c goto L           if c goto L
  x2 = 2                x = 2
L: x3 = φ(x2, x1)     L: print(x)
   print(x3)
```

<KnowledgeCard type="success" title="SSA 的工程价值">

SSA 使**到达定值**变为平凡（每个变量只有一个定义点），从而极大简化常量传播、死代码消除与值编号。LLVM IR 全程使用 SSA（内存变量用 `alloca` 显式建模并经 `mem2reg` 提升为 SSA）。$\phi$ 函数在离开 SSA 时通过**临界边分裂（critical edge splitting）** 与并行拷贝消解。

</KnowledgeCard>

### 3.3 AST → IR 的降级

降级（lowering）把高层 AST 逐步映射到低层 IR，常见步骤：

```text
AST → 消除语法糖 → 表达式线性化(临时变量) → 控制流显式化(基本块+跳转) → IR(三地址码/SSA)
```

---

## 4. 代码实现

### 4.1 完整可运行：带符号表的类型检查 + 三地址码生成（Python）

```python
# sdt_tac.py —— 语法制导翻译：类型检查并生成三地址码
# 支持: 变量声明、赋值、二元算术、if 语句
class Sym:
    def __init__(self, name, ty, scope_level):
        self.name, self.ty, self.scope = name, ty, scope_level

class SymTable:
    def __init__(self):
        self.scopes = [{}]          # 作用域链，栈顶为当前

    def enter(self):
        self.scopes.append({})

    def exit(self):
        self.scopes.pop()

    def bind(self, name, ty):
        self.scopes[-1][name] = Sym(name, ty, len(self.scopes) - 1)

    def lookup(self, name):
        for tbl in reversed(self.scopes):   # 内层优先
            if name in tbl:
                return tbl[name]
        return None

class TACGen:
    def __init__(self):
        self.instrs = []            # 三地址码列表
        self.tmp = 0
        self.label = 0

    def new_tmp(self):
        self.tmp += 1
        return f"t{self.tmp}"

    def new_label(self):
        self.label += 1
        return f"L{self.label}"

    def emit(self, s):
        self.instrs.append(s)

    # 表达式：返回 (存放结果的临时名, 类型)
    def gen_expr(self, node, table):
        tag = node[0]
        if tag == "num":
            t = self.new_tmp()
            self.emit(f"{t} = {node[1]}")
            return t, "int"
        if tag == "var":
            sym = table.lookup(node[1])
            if sym is None:
                raise SyntaxError(f"未声明的标识符: {node[1]}")
            return sym.name, sym.ty
        if tag == "binop":
            lname, lty = self.gen_expr(node[2], table)
            rname, rty = self.gen_expr(node[3], table)
            if lty != rty or lty != "int":
                raise TypeError(f"类型不匹配: {lty} {node[1]} {rty}")
            t = self.new_tmp()
            self.emit(f"{t} = {lname} {node[1]} {rname}")
            return t, "int"
        raise ValueError(node)

    # 语句
    def gen_stmt(self, node, table):
        tag = node[0]
        if tag == "assign":
            name = node[1]
            rname, rty = self.gen_expr(node[2], table)
            sym = table.lookup(name)
            if sym is None:
                table.bind(name, rty)       # 简化：首次赋值即隐式声明
                sym = table.lookup(name)
            elif sym.ty != rty:
                raise TypeError(f"赋值类型不匹配: {name}({sym.ty}) = {rty}")
            self.emit(f"{name} = {rname}")
        elif tag == "if":
            cname, _ = self.gen_expr(node[1], table)
            lelse, lend = self.new_label(), self.new_label()
            self.emit(f"ifFalse {cname} goto {lelse}")
            self.gen_block(node[2], table)
            self.emit(f"goto {lend}")
            self.emit(f"{lelse}:")
            self.gen_block(node[3], table)
            self.emit(f"{lend}:")
        else:
            raise ValueError(node)

    def gen_block(self, stmts, table):
        table.enter()
        for s in stmts:
            self.gen_stmt(s, table)
        table.exit()

# AST: if (a > b) { c = a - b; } else { c = b - a; }
ast = [("if", ("binop", ">", ("var", "a"), ("var", "b")),
        [("assign", "c", ("binop", "-", ("var", "a"), ("var", "b")))],
        [("assign", "c", ("binop", "-", ("var", "b"), ("var", "a")))])]

table = SymTable()
table.bind("a", "int")
table.bind("b", "int")
gen = TACGen()
gen.gen_block(ast, table)
print("\n".join(gen.instrs))
```

---

## 5. 教材化例题与解析

### 例题 1：区分 S 属性与 L 属性

**题目**：判断下述 SDD 属于 S 属性还是 L 属性，并说明求值顺序。
$$
E \to E_1 + T \ \{E.\text{val} = E_1.\text{val} + T.\text{val}\},\qquad
E \to T \ \{E.\text{val} = T.\text{val}\}
$$

<details>
<summary>Check Solution</summary>

只含综合属性 `val`，故是 **S 属性定义**。求值顺序为后序遍历：先算 $T.\text{val}$ 与 $E_1.\text{val}$，归约到 $E$ 时计算 $E.\text{val}$。可用 LR 分析器在归约动作中一趟完成，无需额外遍历。

</details>

### 例题 2：结构等价与名字等价

**题目**：设 `struct A { int x; }; struct B { int x; };`，在结构等价与名字等价下，`A a; B b; a = b;` 是否合法？

<details>
<summary>Check Solution</summary>

- **结构等价**：$A$ 与 $B$ 结构相同（都含一个 `int`），故 `a = b` **合法**。
- **名字等价**：$A \ne B$（名字不同），故 `a = b` **类型错误**。

这解释了为何 C 中两个同名结构的 `struct` 不能互相赋值，而某些语言（如结构化标签的变体）可以。

</details>

### 例题 3：$\phi$ 函数与 SSA

**题目**：把下述程序转为 SSA 形式：
```text
x = 0;
while (x < 10) { x = x + 1; }
print(x);
```

<details>
<summary>Check Solution</summary>

```text
  x1 = 0
  goto TEST
BODY:
  x2 = φ(x1, x3)        ; 循环头
  x3 = x2 + 1
TEST:
  x4 = φ(x1, x3)        ; 汇合点（首次进入用 x1，回边用 x3）
  if (x4 < 10) goto BODY
  print(x4)
```

每个变量只赋值一次。$\phi(x_1, x_3)$ 在汇合点根据「来自初始化路径还是回边路径」选择版本。

</details>

---

## 6. 练习库 (Exercises)

### 练习 1：三地址码生成

**题目**：为 `a = b + c * d - e / f` 生成三地址码。

<details>
<summary>Check Solution</summary>

```text
t1 = c * d
t2 = b + t1
t3 = e / f
t4 = t2 - t3
a  = t4
```

要点：按运算符优先级决定求值顺序，乘除先于加减；每个中间结果分配一个临时变量。

</details>

### 练习 2：类型推断（合一）

**题目**：给定 `f x = x + 1`，用 HM 推断 `f` 的类型（假定 `+` 为 `int -> int -> int`）。

<details>
<summary>Check Solution</summary>

1. 给 `x` 分配类型变量 $\alpha$，给 `f` 分配 $\alpha \to \beta$；
2. `x + 1` 约束 $\alpha = \text{int}$（`+` 左参）且结果 $\beta = \text{int}$；
3. 合一得到 $\alpha = \text{int}, \beta = \text{int}$；
4. $f$ 无未约束变量，故类型为 $\text{int} \to \text{int}$。

若改成 `f x = x`（恒等函数），则约束为空，泛化为 $\forall \alpha.\ \alpha \to \alpha$（多态）。

</details>

### 练习 3：符号表作用域

**题目**：说明为何 `lookup` 必须自内层向外层查找，并给出一个「内层遮蔽（shadowing）」的例子。

<details>
<summary>Check Solution</summary>

内层声明遮蔽外层同名声明，故查找应先命中最近的作用域。例子：

```c
int x = 1;              /* 外层 x */
void f() {
    int x = 2;          /* 内层 x，遮蔽外层 */
    x = x + 1;          /* 引用内层，结果 3 */
}
```

若 `lookup` 从外层开始，会错误绑定到外层的 `x`。作用域链的栈式结构保证了「进入即压栈、退出即弹栈」与词法嵌套一致。

</details>
