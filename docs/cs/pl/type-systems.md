---
title: 类型系统 (Type Systems)
description: 从类型判断规则、简单类型 λ 演算、子类型与多态，到 Hindley-Milner 推断、泛型实现方式与类型检查器的系统化教程
---

# 类型系统：从类型规则到类型推断

> **教材化导言**：类型系统是编程语言理论最成功的工程化成果：它用一组**可在编译期机械验证的类型规则**去近似程序的运行时行为，在不执行程序的前提下排除一整类错误（把函数当整数调用、把字符串写入整数数组、对空值取字段……）。本页在知识体系中承接[编程语言理论导览](/docs/cs/pl/index)，向前衔接[语义分析与中间代码](/docs/cs/compilers/semantic-analysis)，向后衔接[解释器与虚拟机](/docs/cs/pl/interpreter-and-vm)。学习目标：(1) 写出 STLC 的判断规则与推导树；(2) 证明函数子类型的逆变/协变规则；(3) 实现带 `let` 多态的 Hindley-Milner 推断器；(4) 解释单态化、类型擦除与字典传递的代价差异。前置知识：离散数学（集合、逻辑、归纳法）、λ 演算基础、至少一门静态类型语言（C++ / Rust / TypeScript / Haskell）。

<KnowledgeCard type="info" title="核心定义">

**类型系统 (Type System)** = 一组类型 $\mathcal{T}$ + 一组类型规则 $\mathcal{R}$，用于判定程序是否「良类型 (well-typed)」。

**类型判断 (Type Judgment)**：$\Gamma \vdash e : \tau$，读作「在类型环境 $\Gamma$ 下，表达式 $e$ 具有类型 $\tau$」，其中 $\Gamma = x_1:\tau_1, \dots, x_n:\tau_n$ 是自由变量的类型假设集合。

**类型安全定理 (Type Safety)**：若 $\vdash e : \tau$，则求值过程永不「卡住 (stuck)」。形式化为 **Progress + Preservation**（Wright & Felleisen, 1994）——"well-typed programs don't go wrong"。

**子类型规则 (逆变/协变)**：$S_1 \to S_2 \le T_1 \to T_2$ 当且仅当 $T_1 \le S_1$（参数**逆变**）且 $S_2 \le T_2$（返回**协变**）。

</KnowledgeCard>

---

## 1. 定义与形式化推导

### 1.1 类型、类型系统与三组基本概念

| 概念 | 含义 | 例子 |
|------|------|------|
| 类型 (Type) | 对一组值及其允许操作的抽象分类 | `Int`、`Bool`、`list<int>`、`int -> bool` |
| 类型环境 (Context) | 自由变量到类型的有限映射 | $\Gamma = x:\text{Int},\ y:\text{Bool}$ |
| 类型规则 (Rule) | 前提为若干判断、结论为一个判断的推理模式 | T-Var / T-Abs / T-App |
| 类型检查 (Checking) | 给定 $\Gamma, e, \tau$，判定 $\Gamma \vdash e : \tau$ 能否导出 | 编译器前端、双向类型检查 |
| 类型推断 (Inference) | 给定 $\Gamma, e$，求出使判断成立的 $\tau$（或最主类型） | ML / Haskell、`let` 推断 |

### 1.2 静态 vs 动态、强类型 vs 弱类型

| 维度 | 静态类型 (Static) | 动态类型 (Dynamic) |
|------|------------------|-------------------|
| 检查时机 | 编译期 / 运行前 | 运行期（解释器 / JIT） |
| 失败表现 | 编译错误；可提前做单态化等优化 | 运行时错误 / 异常；灵活的动态分派 |
| 语言 | C++ / Rust / Java / Haskell | Python / Ruby / JS |

`strong / weak` 比静态/动态更含糊：常见用法指**隐式类型转换 (coercion) 是否被严格禁止**。严格化：系统是**强类型**的 $\iff$ 运行期不出现未被规则捕获的非法行为（即 §1.3 的 soundness）。C 是静态但弱（`int` 与指针可隐式互转，`union` 可读错成员）；Python 是动态但强（`1 + "a"` 抛 `TypeError`）。**「静态 vs 动态」讲检查时机，「强 vs 弱」讲安全性**，两个维度独立。

### 1.3 类型安全 = Progress + Preservation

设 $\to$ 为小步求值关系，值的集合为 $V$。**定理（Type Safety）**：若 $\vdash e : \tau$，则 **(1) Progress（进展）**：要么 $e \in V$，要么存在 $e'$ 使 $e \to e'$；**(2) Preservation（保持）**：若 $\vdash e : \tau$ 且 $e \to e'$，则 $\vdash e' : \tau$。

Progress 说明「良类型表达式不会卡住——不会对整数取字段、不会调用非函数」；Preservation 说明「求值一步后类型不变量仍成立」；二者由归纳合并即得「求值序列中永不出错」。证明依赖两条引理：**典范型 (Canonical Forms)**——若 $\vdash v : \tau_1 \to \tau_2$ 且 $v \in V$ 则 $v = \lambda x.\ e$；**替换引理 (Substitution)**——若 $\Gamma, x:\sigma \vdash e : \tau$ 且 $\Gamma \vdash e_x : \sigma$，则 $\Gamma \vdash e[x := e_x] : \tau$。Preservation 由「对求值规则归纳 + 替换引理」得，Progress 由「对判断归纳 + 典范型」得。

### 1.4 类型判断规则与推导树

**简单类型 λ 演算 (STLC) 的核心规则**（$\text{Int}$、$\text{Bool}$ 为基类型）：

$$\frac{x:\tau \in \Gamma}{\Gamma \vdash x : \tau}\ \text{(T-Var)} \qquad \frac{\Gamma, x:\tau_1 \vdash e : \tau_2}{\Gamma \vdash \lambda x:\tau_1.\, e : \tau_1 \to \tau_2}\ \text{(T-Abs)}$$

$$\frac{\Gamma \vdash e_1 : \tau_1 \to \tau_2 \quad \Gamma \vdash e_2 : \tau_1}{\Gamma \vdash e_1\ e_2 : \tau_2}\ \text{(T-App)} \qquad \frac{\Gamma \vdash e_1 : \text{Bool} \quad \Gamma \vdash e_2 : \tau \quad \Gamma \vdash e_3 : \tau}{\Gamma \vdash \text{if } e_1 \text{ then } e_2 \text{ else } e_3 : \tau}\ \text{(T-If)}$$

$$\Gamma \vdash c : \text{Int}\ \text{(T-Int)} \qquad \frac{\Gamma \vdash a : \text{Int} \quad \Gamma \vdash b : \text{Int}}{\Gamma \vdash a + b : \text{Int}}\ \text{(T-Add)}$$

**推导树示例**：判定 $\vdash (\lambda x:\text{Int}.\ x + 1)\ 2 : \text{Int}$。

```text
  ─── x:Int ∈ x:Int          ─── x:Int ⊢ 1 : Int (T-Int)
  x:Int ⊢ x : Int (T-Var)   ──────────────────────────
  ──────────────────────────────────────────────────── (T-Add)  x:Int ⊢ x + 1 : Int
  ──────────────────────────────────────────────────── (T-Abs)  ⊢ λx:Int. x + 1 : Int → Int     ⊢ 2 : Int (T-Int)
  ─────────────────────────────────────────────────────────────────────────────────────────── (T-App)  ⊢ (λx:Int. x + 1) 2 : Int
```

### 1.5 简单类型 λ 演算 (STLC) 与 Church 数

STLC 的求值为 $\beta$-归约：$(\lambda x:\tau.\ e_1)\ e_2 \to e_1[x := e_2]$（call-by-value 时先归约成值）。**Church 数**把自然数编码为「对函数迭代 $n$ 次」：

$$\ulcorner n \urcorner = \lambda f : \alpha \to \alpha.\ \lambda x : \alpha.\ f^n\ x \quad : \quad (\alpha \to \alpha) \to \alpha \to \alpha$$

加法 $\text{plus} = \lambda m.\lambda n.\lambda f.\lambda x.\ m\ f\ (n\ f\ x)$ 的类型为 $\text{Nat} \to \text{Nat} \to \text{Nat}$，其中 $\text{Nat} = (\alpha \to \alpha) \to \alpha \to \alpha$。**重要性质**：STLC 是**强规范化**的——每个良类型项必在有限步内归约到值。代价是无法表达一般递归：自应用 $\Omega = (\lambda x.\ x\ x)(\lambda x.\ x\ x)$ 不可类型化（$x : \alpha$ 同时要求 $\alpha = \alpha \to \beta$，触发 occurs check）。真实语言通过递归函数声明（`fn`/`def` 自带不动点语义）、`fix` 组合子或递归类型 $\mu$ 重新获得图灵完备性，同时重新引入「程序可能不终止」。

### 1.6 多态三形态 (Cardelli & Wegner, 1985)

| 形态 | 机制 | 类型表现 | 语言例子 | 主要代价 |
|------|------|----------|----------|----------|
| **参数多态** (Parametric) | 对类型变量统一抽象，一份代码服务所有类型 | `id : ∀α. α → α` | Haskell/ML 泛型、Rust、C++ 模板、Java 泛型 | 单态化膨胀或擦除转化 |
| **特例多态** (Ad-hoc) | 同名操作按实参类型选不同实现（重载） | `+` 有 `Int→Int→Int`、`Float→Float→Float` 等实例 | C++ 重载、运算符重载、Haskell typeclass | 分派开销、重载解析复杂度 |
| **包含多态** (Subtyping) | 子类型可替换父类型（记录/对象/接口） | `Dog ≤ Animal ≤ Object` | OO 继承、接口实现、结构子类型 | 虚拟分派、切片、协变洞 |

参数多态是「对类型本身的 $\forall$」，包含多态是「类型之间的偏序」；二者正交可组合：Rust 的 `T: Trait` 是参数多态 + 静态分派，Java 的 `List<? extends Animal>` 是参数多态 + 包含多态。

### 1.7 子类型关系的形式化

记 $\Gamma \vdash S \le T$ 为「$S$ 是 $T$ 的子类型」，其语义由**包含规则 (Subsumption)** 给出：$\dfrac{\Gamma \vdash e : S \qquad \Gamma \vdash S \le T}{\Gamma \vdash e : T}$ (T-Sub)。

**宽度子类型 (Width)**：字段更多的记录是字段更少者的子类型——「足够多」即可满足更少的接口：

$$\frac{n \ge k}{\{l_1:\tau_1, \dots, l_n:\tau_n\} \le \{l_1:\tau_1, \dots, l_k:\tau_k\}}\ \text{(S-Width)}$$

**深度子类型 (Depth)**：共享字段各自协变。注意：字段**可变**时深度子类型会破坏类型安全（写入可能突破子类型的表示），因此只有只读记录才可直接使用。

$$\frac{\text{对每个 } l_i \in \{l_1,\dots,l_k\}:\ \Gamma \vdash \tau_i \le \tau_i'}{\Gamma \vdash \{l_1:\tau_1,\dots,l_k:\tau_k\} \le \{l_1:\tau_1',\dots,l_k:\tau_k'\}}\ \text{(S-Depth)}$$

**函数类型：参数逆变、返回协变**：

$$\frac{\Gamma \vdash T_1 \le S_1 \qquad \Gamma \vdash S_2 \le T_2}{\Gamma \vdash S_1 \to S_2 \le T_1 \to T_2}\ \text{(S-Arrow)}$$

**语义直觉**：设 $f : S_1 \to S_2$ 被当作 $T_1 \to T_2$ 使用。调用方只传入 $T_1$ 的值，而 $f$ 内部按 $S_1$ 的接口消费该参数——故 $T_1$ 必须至少提供 $S_1$ 所需，即 $T_1 \le S_1$（参数位置方向翻转 = **逆变**）；返回时 $f$ 给出 $S_2$，调用方按 $T_2$ 消费，故 $S_2 \le T_2$（同向 = **协变**）。

**形式化证明**：设 $\vdash e : S_1 \to S_2$ 且 $S_1 \to S_2 \le T_1 \to T_2$，要证 $\vdash e : T_1 \to T_2$。取任意 $e' : T_1$，由 $T_1 \le S_1$ 与 T-Sub 得 $e' : S_1$；由 T-App 得 $e\ e' : S_2$；由 $S_2 \le T_2$ 与 T-Sub 得 $e\ e' : T_2$。故该表达式对任何 $T_1$ 实参都给出 $T_2$，由 T-Abs 即得 $e : T_1 \to T_2$。∎ 口诀：**产出的位置协变，消费的位置逆变，既能读又能写的位置不变**。

### 1.8 代数数据类型 (ADT)、模式匹配与 GADT

ADT 由**积类型**（product，元组/记录：$A \times B$ 同时含有两类值）与**和类型**（sum，变体：$A + B$ 每次只含一类值）构成，如 `data Option a = None | Some a` 给出 `Some : ∀a. a → Option a`。**模式匹配**是对和类型的析取消去；编译器须保证**穷尽性**（所有构造器被覆盖），否则运行时可能匹配失败。**GADT（广义代数数据类型）**允许构造器的返回类型显式指定类型形参，使模式匹配「细化」类型变量：

```haskell
data Expr a where
  IntLit :: Int -> Expr Int;  BoolLit :: Bool -> Expr Bool
  If :: Expr Bool -> Expr a -> Expr a -> Expr a
eval :: Expr a -> a          -- 分支的 a 由构造器返回类型决定，无需运行时检查
eval (IntLit n) = n; eval (BoolLit b) = b
eval (If c t e) = if eval c then eval t else eval e
```

更极端的类型索引例子是长度索引向量 `Vect n a`：`append : Vect n a -> Vect m a -> Vect (n + m) a`，长度计算在类型层完成——这是依赖类型的雏形。

### 1.9 类型论 vs 集合论：两种世界观

| 视角 | 集合论 (Set-theoretic) | 类型论 (Type-theoretic / 构造性) |
|------|----------------------|--------------------------------|
| 类型是什么 | 一个**值集合**，是外加的谓词 | 原始概念，只收录**可构造**的值 |
| $e : \tau$ 的含义 | $e \in [[\tau]]$，属于关系 | 存在构造规则表明「$e$ 是 $\tau$ 的构造」 |
| 逻辑对应 | 量词在类型系统之外，函数是集合间全部映射 | $\to$ 是**蕴含**、程序是**证明**（Curry-Howard）；$\to$ 蕴涵、$\times$ 合取、$+$ 析取、$\bot$ 矛盾 |
| 常见陷阱 | 全集与 Russell 悖论需分层 | 一般递归（`loop : a`）破坏一致性，故须保证终止 |

一句话：**集合论把类型看作「值的标签」，类型论把类型看作「命题」，让「写程序」与「写证明」成为同一件事**——这是 Coq / Agda / Lean 的根基。**依赖类型**把值写进类型：`Vect n a` 的长度、`forall n : nat, n + 0 = n` 都可陈述且可证；Coq 证明了 CompCert（C 编译器）的正确性，四色定理亦有形式化。工程侧的影响还有 Rust 生命周期（仿射类型）、Typestate 与精化类型（Liquid Haskell）。

---

## 2. 机制、复杂度与开销分析

### 2.1 Hindley-Milner 类型推断

HM 是 ML / Haskell 的推断内核，核心是**多态**。称 $\sigma$ 为**类型模式 (Type Scheme)**：$\sigma ::= \tau \mid \forall \alpha.\ \sigma$。泛化把不在环境中的自由变量量化，实例化把量化变量换成新鲜变量：

$$\text{gen}(\Gamma, \tau) = \forall \bar{\alpha}.\ \tau,\ \ \bar{\alpha} = \text{ftv}(\tau) \setminus \text{ftv}(\Gamma) \qquad \text{inst}(\forall \bar{\alpha}.\ \tau) = \tau[\bar{\alpha} := \bar{\beta}]\ (\bar{\beta} \text{ 新鲜})$$

**合一 (unification)** 求替换 $S$ 使 $S\tau_1 = S\tau_2$：$\text{unify}(\tau,\tau) = \{\}$；$\alpha \notin \text{ftv}(\tau)$ 时 $\text{unify}(\alpha,\tau) = \{\alpha \mapsto \tau\}$；$\text{unify}(\tau_1 \to \tau_2,\ \tau_1' \to \tau_2') = S_2 \circ S_1$，其中 $S_1 = \text{unify}(\tau_1,\tau_1')$、$S_2 = \text{unify}(S_1\tau_2, S_1\tau_2')$。**Algorithm W**（精简版，$\text{infer}(\Gamma, e)$ 返回 $(\tau, S)$）：

```text
infer(Γ, x)       = (inst(Γ(x)), id)
infer(Γ, λx. e)   = 令 β 新鲜; let (τ, S) = infer(Γ, x:β, e); return (Sβ → τ, S)
infer(Γ, e1 e2)   = let (τ1, S1) = infer(Γ, e1); (τ2, S2) = infer(S1Γ, e2); β 新鲜
                    S3 = unify(S2 τ1, τ2 → β); return (S3 β, S3 ∘ S2 ∘ S1)
infer(Γ, let x = e1 in e2) = 令 (τ1, S1) = infer(Γ, e1)
                    return infer(S1Γ, x : gen(S1Γ, S1 τ1), e2)   -- 此处泛化 → 多态
```

**最主类型性质 (Principal Typing)**：若 $\Gamma \vdash e : \tau$ 可由 HM 推出，则存在最一般类型 $\tau^\ast$ 及替换 $S$ 使 $\tau = S\tau^\ast$，且 W 恰好给出它——推断结果唯一、不依赖实现细节。**复杂度**：W 最坏 $O(n^2)$（$n$ 为表达式规模），配合并查集/level 优化可近线性；二阶多态（System F）的推断**不可判定**（Wells, 1994），故 Haskell/OCaml 只允许 $\forall$ 出现在 `let` 顶层（rank-1 多态），更高阶需显式标注。

**occurs check 与 let 多态**：$\text{unify}(\alpha, \alpha \to \text{Int})$ 无有限解；若省略 occurs check，替换变成 $\alpha \mapsto \alpha \to \text{Int}$ 并展开为 $(((\alpha \to \text{Int}) \to \text{Int}) \to \text{Int}) \to \dots$ 的无限类型，推断器要么发散、要么打印时崩溃；典型触发输入是 `\x -> x x`。检查遍历 $\text{ftv}$，代价 $O(|\tau|)$，是每次 unify 的常数级附加开销。而 `let id = λx. x in add (id 1) ((id id) 2)` 能类型化：`id` 在 `let` 处泛化为 $\forall\alpha.\ \alpha \to \alpha$，两次使用分别实例化为 `Int → Int` 与 `(Int → Int) → (Int → Int)`；而 `λf. add (f 1) (f true)` 不行，`f` 只有一个类型变量，无法同时满足 `Int → Int` 与 `Bool → Int`。规则：**let 绑定的变量可泛化，λ 绑定的参数不可泛化**。**单态限制 (Monomorphism Restriction)**（Haskell 98）：形如 `x = e`（无显式参数）且带类型类约束的绑定不自动泛化，避免多态值被多次实例化导致重复求值与字典共享歧义（如 `x = expensive 1 2` 每次使用都重算）；可用扩展关闭。

### 2.4 泛型实现方式：单态化 vs 类型擦除 vs 字典传递

| 策略 | 代表 | 代码生成 | 运行时开销 | 主要代价 |
|------|------|----------|-----------|----------|
| **单态化** (Monomorphization) | Rust、C++ 模板、Haskell 特化 | 为每组具体类型参数生成专有副本 | 零（可内联、可向量化） | 代码膨胀、编译时间上升、动态库 ABI 难兼容 |
| **类型擦除** (Type Erasure) | Java、Kotlin (JVM) | 一份 `Object`/raw 代码 + `checkcast` | 装箱/拆箱、不能 `new T[]`、反射丢失实参 | 不能重载 `List<String>` 与 `List<Integer>` |
| **字典传递** (Dictionary Passing) | Haskell typeclass、Swift witness table、Rust `dyn Trait` | 把约束的实现作为隐式参数（字典）传入 | 间接调用，需特化才可内联 | 需要 vtable 与运行时表示（间接调用阻止内联） |

> 字典传递是 System F 的「强制翻译」：把类型类约束翻译成运行时的记录参数；单态化则是「把字典实例化到静态已知的具体类型并常折叠掉」。二者可叠加（Rust 泛型默认单态化，`dyn Trait` 才走 vtable）。

### 2.5 方差在容器与数组上的工程体现

**Java 数组协变的历史缺陷**：Java 允许数组类型协变（`String[] ≤ Object[]`），但数组元素**既可读又可写**，协变留下类型洞，JVM 只能在每次 `aastore` 插入运行时检查：

```java
Object[] arr = new String[1];   // 数组协变：String[] ≤ Object[]
arr[0] = 42;                    // 编译通过！把 Integer 赋给 String 槽位，运行期抛 ArrayStoreException
```

**Java 泛型的不变性（修复思路）**：`List<String>` 不是 `List<Object>` 的子类型；只读协变写通配符 `List<? extends Object>`，只写（消费）逆变写 `List<? super String>`。**C++ 模板的不变性**：`vector<Derived>` 与 `vector<Base>` 无继承关系——哪怕 `Derived : Base`，因为 `vector` 是可写容器，协变会导致把 `Base` 写进 `Derived` 的数组：

```cpp
struct Base { virtual ~Base() = default; };
struct Derived : Base {};
std::vector<Derived> vd;        // std::vector<Base>& vb = vd;  编译错误：二者无继承关系
```

而 `Derived*` 到 `Base*` 的**指针协变**是安全的（指针只「指向」对象，不承担存储布局的写语义），代价是析构多态需虚析构函数；`const vector<T>&` 给不了协变，它只是不可写视图，模板参数仍不变。

### 2.6 其他类型机制的成本与用途

- **所有权类型（Rust）**：把资源唯一性编码进类型——`&T` 共享只读、`&mut T` 独占可写，不变量「同一时刻要么多个只读，要么至多一个可写」；borrow checker 用生命周期把「使用不得超出所有者」静态化，换来零运行时开销的内存安全（无 GC、无 use-after-free、无数据竞争）。
- **Effect 类型**：`IO a`、`Result<T, E>`、`async fn` 的 `Future` 把副作用/失败/异步写进类型，使组合与推理可静态进行。
- **穷尽性检查**：编译器把模式匹配组织成**模式矩阵**，按构造器逐列特化并递归做 usefulness 判定（Maranget 算法）；典型代码近线性，嵌套多列时可能组合爆炸，缺失分支报 `non-exhaustive patterns`。

---

## 3. 可运行代码实现：Python 版 HM 推断器与 STLC 检查器

下面约 120 行的实现包含：(1) 类型项与替换表；(2) `unify` + occurs check；(3) 泛化/实例化（`let` 多态）；(4) `infer`（Algorithm W 精简版）；(5) 显式标注的 STLC 类型检查器，可直接运行。

```python
from __future__ import annotations
from dataclasses import dataclass
@dataclass(frozen=True)
class TVar: name: str                   # 类型变量 α / t1 / t2 ...
@dataclass(frozen=True)
class TInt: pass                        # 基类型 Int
@dataclass(frozen=True)
class TFun: arg: "Type"; ret: "Type"    # 函数类型 τ1 → τ2
Type = TVar | TInt | TFun
class TypeError_(Exception):
    """类型错误：统一失败 / 未绑定变量 / occurs check"""
def prune(t, s):                        # 按替换表 s 把类型解析到最简
    while isinstance(t, TVar) and t.name in s:
        t = s[t.name]
    return TFun(prune(t.arg, s), prune(t.ret, s)) if isinstance(t, TFun) else t
def ftv(t):                             # 自由类型变量集合
    if isinstance(t, TVar): return {t.name}
    return ftv(t.arg) | ftv(t.ret) if isinstance(t, TFun) else set()
def show(t, s):
    t = prune(t, s)
    if isinstance(t, TInt): return "Int"
    if isinstance(t, TVar): return t.name
    a = show(t.arg, s)
    return f"({a}) -> {show(t.ret, s)}" if isinstance(prune(t.arg, s), TFun) else f"{a} -> {show(t.ret, s)}"
def occurs(name, t, s):                 # occurs check：name 是否出现在 t 中
    t = prune(t, s)
    if isinstance(t, TVar): return t.name == name
    return isinstance(t, TFun) and (occurs(name, t.arg, s) or occurs(name, t.ret, s))
def unify(a, b, s):                     # 返回扩展后的替换表；失败抛错
    a, b = prune(a, s), prune(b, s)
    if a == b: return s
    if isinstance(a, TVar):
        if occurs(a.name, b, s):
            raise TypeError_(f"occurs check 失败: {a.name} 出现在 {show(b, s)} 中（无限类型）")
        return {**s, a.name: b}
    if isinstance(b, TVar): return unify(b, a, s)
    if isinstance(a, TFun) and isinstance(b, TFun):
        return unify(a.ret, b.ret, unify(a.arg, b.arg, s))
    raise TypeError_(f"无法统一 {show(a, s)} 与 {show(b, s)}")
@dataclass(frozen=True)
class Scheme: vars: frozenset; type: Type   # 类型模式 ∀vars. type
_counter = 0
def fresh() -> TVar:
    global _counter
    _counter += 1
    return TVar(f"t{_counter}")
def ftv_env(env):                       # 环境中各模式的自由类型变量
    return set().union(*(ftv(sc.type) - set(sc.vars) for sc in env.values())) if env else set()
def generalize(env, t) -> Scheme:       # let 处泛化：∀(ftv(τ) \ ftv(Γ)). τ
    return Scheme(frozenset(ftv(t) - ftv_env(env)), t)
def instantiate(sc, s):                 # 使用处实例化：∀ 变量换成新鲜变量
    m = {v: fresh() for v in sc.vars}
    def go(t):
        t = prune(t, s)
        if isinstance(t, TVar): return m.get(t.name, t)
        return TFun(go(t.arg), go(t.ret)) if isinstance(t, TFun) else t
    return go(sc.type)
def infer(env, e, s):                   # Algorithm W：返回 (类型, 替换表)
    tag = e[0]
    if tag == "int": return TInt(), s
    if tag == "var":
        if e[1] not in env: raise TypeError_(f"未绑定变量: {e[1]}")
        return instantiate(env[e[1]], s), s
    if tag == "lam":                    # ("lam", x, body)：x 分配新鲜类型变量
        tv = fresh()
        t_body, s = infer({**env, e[1]: Scheme(frozenset(), tv)}, e[2], s)
        return TFun(tv, t_body), s
    if tag == "app":                    # ("app", f, a)：把 f 统一为 ta -> 新鲜结果
        tf, s = infer(env, e[1], s)
        ta, s = infer(env, e[2], s)
        tr = fresh()
        s = unify(tf, TFun(ta, tr), s)
        return prune(tr, s), s
    if tag == "add":                    # ("add", a, b)：内置 Int -> Int -> Int
        ta, s = infer(env, e[1], s)
        tb, s = infer(env, e[2], s)
        s = unify(tb, TInt(), unify(ta, TInt(), s))
        return TInt(), s
    if tag == "let":                    # ("let", x, e1, e2)：先泛化 e1，再推断 e2
        t1, s = infer(env, e[2], s)
        return infer({**env, e[1]: generalize(env, prune(t1, s))}, e[3], s)
    raise TypeError_(f"未知 AST 节点: {tag}")
def check(env, e):                      # 对照：显式标注的 STLC 类型检查器
    tag = e[0]
    if tag == "int": return TInt()
    if tag == "var":
        if e[1] not in env: raise TypeError_(f"未绑定变量: {e[1]}")
        return env[e[1]]
    if tag == "lam": return TFun(e[2], check({**env, e[1]: e[2]}, e[3]))
    if tag == "app":
        tf, ta = check(env, e[1]), check(env, e[2])
        if not isinstance(tf, TFun) or tf.arg != ta:
            raise TypeError_(f"应用不合法: {show(tf, {})} 不能作用于 {show(ta, {})}")
        return tf.ret
    if tag == "add":
        if any(check(env, sub) != TInt() for sub in e[1:]): raise TypeError_("add 的操作数必须为 Int")
        return TInt()
    raise TypeError_(f"未知 AST 节点: {tag}")
if __name__ == "__main__":
    ID = ("lam", "x", ("var", "x"))
    # let id = λx.x in add (id 1) ((id id) 2)：id 被用到两种类型
    prog = ("let", "id", ID, ("add", ("app", ("var", "id"), ("int", 1)),
                             ("app", ("app", ("var", "id"), ("var", "id")), ("int", 2))))
    print("let 多态 :", show(infer({}, prog, {})[0], {}))              # => Int
    for bad in [("lam", "x", ("app", ("var", "x"), ("var", "x"))),     # occurs check
                ("add", ("int", 1), ("lam", "y", ("var", "y")))]:      # 类型不匹配
        try: infer({}, bad, {})
        except TypeError_ as ex: print("推断失败 ->", ex)
    stlc = ("app", ("lam", "x", TInt(), ("add", ("var", "x"), ("int", 1))), ("int", 2))
    print("STLC check:", show(check({}, stlc), {}))                    # => Int
```

```text
$ python hm.py
let 多态 : Int
推断失败 -> occurs check 失败: t8 出现在 t8 -> t9 中（无限类型）
推断失败 -> 无法统一 t10 -> t10 与 Int
STLC check: Int
```

代码与正文的对应：`unify` 即 §2.1 的合一规则，`occurs` 即 occurs check，`generalize/instantiate` 即 let 多态，`infer` 的 `app` 分支就是 W 算法中的 `unify(S2 τ1, τ2 → β)`；实现里直接传递已扩展的替换表 `s`，与教材显式复合 $(S,\tau)$ 的写法等价但更短。

---

## 4. 教材化例题与解析

### 例题 1：写出推导树并判定类型

**题目**：在 STLC 中给出 $\Gamma \vdash (\lambda f:\text{Int}\to\text{Int}.\ \lambda x:\text{Int}.\ f\ (f\ x)) : \tau$ 的推导树，求 $\tau$，并说明去掉标注后能否推断。

<details>
<summary>Check Solution</summary>

**求类型**：$f : \text{Int} \to \text{Int}$、$x : \text{Int}$，则 $f\ x : \text{Int}$、$f\ (f\ x) : \text{Int}$，故 $\tau = (\text{Int} \to \text{Int}) \to \text{Int} \to \text{Int}$。主干推导树：

```text
  ─────── f:Int→Int ∈ Γ      ─────── x:Int ∈ Γ
  Γ ⊢ f : Int→Int            Γ ⊢ x : Int
  ────────────────────────── (T-App)  Γ ⊢ f x : Int
  ────────────────────────── (T-App, 重复使用 f:Int→Int)  Γ ⊢ f (f x) : Int
  ────────────────────────── (T-Abs x)  f:Int→Int ⊢ λx:Int. f (f x) : Int → Int
  ────────────────────────── (T-Abs f)  ⊢ λf:Int→Int. λx:Int. f (f x) : (Int→Int) → Int → Int
```

**去掉标注**：HM 仍可推断，得 $\forall\alpha.\ (\alpha \to \alpha) \to \alpha \to \alpha$（`f` 被统一成 $\alpha \to \alpha$），比标注版本更**泛型**。可见显式标注的 STLC 是 HM 的受限子集，HM 用类型变量换取更强的抽象。

</details>

### 例题 2：函数子类型的逆变判定

**题目**：设 `Dog ≤ Animal`，判定：(a) `(Animal → Dog) ≤ (Dog → Animal)`；(b) `(Dog → Animal) ≤ (Animal → Dog)`。

<details>
<summary>Check Solution</summary>

规则：$S_1 \to S_2 \le T_1 \to T_2 \iff T_1 \le S_1$ 且 $S_2 \le T_2$。

**(a)** 参数需 `Dog ≤ Animal` ✓、返回需 `Dog ≤ Animal` ✓，**成立**。直觉：「能吃任何动物、只吐狗」的函数可以当「只吃狗、能吐任何动物」来用——调用者最多喂狗（原函数吃动物所以能接受），调用者期望拿到动物（原函数吐狗，狗是动物）。

**(b)** 参数需 `Animal ≤ Dog` ✗，**不成立**。原函数只处理 `Dog`，若被当作能处理 `Animal` 的函数，调用者可能传入 `Animal`（如 `Cat`），原函数按 `Dog` 的接口去用就出错——这正是「参数逆变」的证明核心。

</details>

### 例题 3：HM 合一与 occurs check

**题目**：推断 `\f. \g. \x. f (g x)` 的最主类型；说明 `\x. x x` 为何无法推断。

<details>
<summary>Check Solution</summary>

1. `f: t1`、`g: t2`、`x: t3`（新鲜类型变量）。
2. `g x`：`t2 = t3 -> t4`，结果 `t4`。
3. `f (g x)`：`t1 = t4 -> t5`，结果 `t5`。
4. 抽象得 $(t_4 \to t_5) \to (t_3 \to t_4) \to t_3 \to t_5$，泛化为 $\forall a\,b\,c.\ (b \to c) \to (a \to b) \to a \to c$，正是**函数复合** `(.)` 的类型 ✓。

`\x. x x`：为 `x` 分配 `t1`，自应用要求 $t_1 = t_1 \to t_2$；`unify` 左侧是类型变量而右侧含 `t1`，**occurs check 失败**（若允许将得无限类型 $t_1 = (t_1 \to t_2) \to t_2 = \dots$），与 STLC 无法表达 $\Omega$ 同源。

</details>

## 5. 练习库 (Exercises)

### 练习 1：弱类型与类型安全

**题目**：判断对错并说明：(1) 动态类型语言一定不安全；(2) C 是静态类型但可出现类型安全漏洞；(3) 有 `null` 的语言仍可以是 type-safe 的。

<details>
<summary>Check Solution</summary>

(1) **错**。动态类型（检查在运行期）与是否 type-safe 是两个维度：Python 遇 `1 + "a"` 抛异常而非静默转成 `"1a"` 或破坏内存，可视为「运行期检查的强类型」；动态检查抛异常也是「安全失败」。

(2) **对**。指针算术、`union` 读异物成员、隐式 `void*` 转换都能绕过静态规则；静态检查只拦截能静态发现的部分，故「静态类型」不等于「类型安全」。

(3) **对**，但需为可空性建模：`Option<T>` 把 `T` 与「可能为空」拆成不同类型，使用前必须模式匹配；Kotlin 的 `T?` + 安全调用 `?.`、TypeScript 的 `strictNullChecks` 都把空指针变成类型错误。反之 Java 的隐式 `null`（任何引用都可为 `null`）是类型系统不 sound 的典型漏洞。

</details>

### 练习 2：方差与容器设计

**题目**：说明只读集合视图为何可协变、可写容器为何必须不变，并指出 C++ / Java / TypeScript 中如何表达。

<details>
<summary>Check Solution</summary>

| 需求 | C++ | Java | TypeScript |
|------|-----|------|-----------|
| 只读、协变 | 只读视图（模板参数不变，如 `span<const T>`） | `List<? extends T>` | `readonly T[]`、`ReadonlyArray<T>` |
| 可写、不变 | `std::vector<T>&` | `List<T>` | `Array<T>` |
| 只写、逆变 | 模板 + 回调参数 | `List<? super T>` | 回调参数位置自然逆变 |

**可写容器不可协变的理由**：`List<T>` 同时提供 `get(): T`（产出，协变）与 `set(x: T)`（消费，逆变），两种方差在同一类型参数上冲突，只能取**不变**。若强行协变（`List<Dog> ≤ List<Animal>`），把它当作 `List<Animal>` 后执行 `set(new Cat())`，就会把 `Cat` 写进只装 `Dog` 的列表——正是 Java 数组协变导致 `ArrayStoreException` 的同一漏洞。要协变，必须用只读视图/通配符从接口上抹掉写操作。

</details>

### 练习 3：选择泛型实现策略

**题目**：为「高性能数值计算库」与「插件运行时（插件以宿主编译时未知的类型参数编译）」分别选择单态化、类型擦除或字典传递，并说明对代码体积、运行时开销与 ABI 的影响。

<details>
<summary>Check Solution</summary>

**数值计算库 → 单态化**（Rust/C++ 风格）。热点是 `Vec<f64>`、矩阵乘法等，需要内联、SIMD 向量化与寄存器驻留；单态化后无间接调用、无装箱，可逼近手写代码。代价：编译时间与二进制体积上升（按实例数控制），且无法在运行时接受未知类型的泛型参数。

**插件运行时 → 类型擦除或字典传递**。插件可能晚于宿主编译、以共享库加载，宿主无法为未知 `T` 生成专有机器码；因此编译期擦除（一份 `Object`/raw 代码 + 运行期强制转换）或引入字典/vtable（插件携带其实现表，宿主按接口调用）。代价是装箱与间接调用的常数开销、无法内联；收益是稳定 ABI 与动态可扩展性。

**ABI 影响**：单态化生成依赖具体类型的符号（`f::<i32>` 与 `f::<f64>` 是两个函数），跨动态库时调用方须知道对方的实例化清单，ABI 脆弱；擦除/字典把接口收敛为统一签名，ABI 稳定且便于反射与序列化。工程折中：库内热点泛型单态化，跨边界 API 用 `dyn Trait`/`Object` 擦除。

</details>
