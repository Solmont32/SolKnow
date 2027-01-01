---
title: 解释器与虚拟机 (Interpreters & VMs)
description: 从 AST 求值器、字节码编译器、栈式与寄存器式虚拟机，到 GC、JIT、字节码验证、WASM 与性能实验设计的系统化教程
---

# 解释器与虚拟机：从语法树到字节码执行

> **教材化导言**：如果说[类型系统](/docs/cs/pl/type-systems)回答「程序在静态阶段能证明什么」，那么解释器与虚拟机回答「程序在运行时如何被执行」。本页从语言实现的谱系出发，沿着「词法 → Pratt 语法 → AST / 字节码 → 栈式 VM → GC 与 JIT」这条主线，把[编译原理](/docs/cs/compilers/index)的后端知识与[代码生成](/docs/cs/compilers/code-generation)的寄存器分配、SSA 落地到真实的运行时系统中。学习目标：(1) 能画出解释器三段式与栈帧布局；(2) 能读懂并手写栈式 VM 的分发循环与指令集；(3) 能解释 GC、JIT、字节码验证、WASM 的设计取舍；(4) 能设计可证伪的解释执行 vs 字节码 vs JIT 性能实验。前置知识：数据结构（栈、树、哈希表）、编译原理前端、操作系统内存模型，以及[编程语言理论导览](/docs/cs/pl/index)中关于语义与闭包的内容。

<KnowledgeCard type="info" title="核心定义">

**解释器三段式**：$\text{源码} \xrightarrow{\text{词法}} \text{Token 流} \xrightarrow{\text{语法}} \text{AST} \xrightarrow{\text{求值}} \text{值}$。三段各自可独立替换：换前端只影响语法，换后端只影响执行。**闭包三元组**：闭包 $= \langle \text{代码指针}\ \text{code},\ \text{词法环境}\ E,\ \text{形参表}\ \text{params} \rangle$，其中词法环境是一条链 $E ::= \varnothing \mid E[x \mapsto v]$，查找自内向外（内层遮蔽外层）。

**栈式 VM**：指令不含操作数编号，**操作数隐含在操作数栈顶**；指令 $I$ 的语义是栈变换 $I : (S_1, S_2, \dots, S_n) \to S$，栈高的净变化可在编译期静态确定，这正是字节码验证器做类型检查的基础。**栈帧 (Activation Record)**：局部变量区（参数 + 局部槽）+ 操作数栈 + 返回地址（保存的 `ip`）+ 调用者帧指针；`CALL n` 新建帧，`RET` 弹帧。

</KnowledgeCard>

---

## 1. 定义与形式化

### 1.1 语言实现谱系

| 实现方式 | 翻译时机 | 执行单元 | 代表 | 性能 / 体验特征 |
|----------|----------|----------|------|-----------------|
| AOT 编译 | 运行前一次性 | 目标机器码 | C / C++ / Rust | 峰值最高、无预热、跨平台需重编 |
| 字节码虚拟机 | 先编译为字节码 | VM 分发循环 | CPython、Lua、JVM | 结构清晰、可移植、有分发开销 |
| 树遍历解释 | 无（直接遍历 AST） | 递归的 `eval(node)` | 早期 Ruby、教学解释器 | 实现最直白、最慢 |
| 转译 (Transpile) | 运行前源到源 | 宿主语言引擎 | TypeScript → JS、Babel | 复用宿主生态、语义受宿主约束 |
| JIT 编译 | 运行时热点触发 | 动态生成的机器码 | HotSpot、V8、PyPy、LuaJIT | 峰值接近 AOT，但需预热与去优化 |

> 现代运行时几乎都是**混合体**：先解释（或基线 JIT）以快速启动，统计热点后交给优化 JIT。本页的 Python 示例属于「字节码虚拟机」，它把树遍历的分发成本降为一层 `switch`。

### 1.2 解释器三段式与 AST 求值器

**三段式**：`源码 --词法(Lexer/DFA)--> Token 流 --语法(Parser)--> AST --求值 eval(node, env) 或 编译 compile(node)--> 值 / 字节码`。词法负责把字符流切成 `(kind, value)` 序列，语法负责把 Token 组织成树，求值/编译是唯一需要理解「语义」的阶段。

**AST 求值器的两种典型实现**：**树遍历**是 `eval(node, env)` 对节点类型递归分派，分发开销与 AST 节点数同阶且每次调用都查环境链；**编译为字节码**则先把 AST 线性化为指令数组，局部变量在编译期**分配好固定槽位**，运行时只需 `LOAD slot`（数组下标访问），环境查找退化为「数组访问或全局表哈希查找」。

**环境链与闭包**：环境是一串绑定的链（或「数组 + 上值表」），`lookup(env, x)` 沿链向祖先查找；函数值求值为闭包三元组 $\langle \text{code}, E, \text{params} \rangle$，`E` 是定义点的词法环境而非调用点环境——这就是「词法作用域」的实现本质。

### 1.3 字节码格式与栈式 VM 的指令集

字节码是一段字节（或整数）序列，每条指令形如 $\text{opcode}(\text{operand})$，如 `CONST 3` 占两条「元」（opcode + 操作数）。指令集的最小核心：

| 指令 | 栈效果 | 语义 |
|------|--------|------|
| `CONST k` | `→ push consts[k]` | 从常量池取常量入栈（`PUSH`） |
| `LOAD n` / `STORE n` | `→ locals[n]` / `locals[n] = pop()` | 局部变量读写（按槽位） |
| `GLOAD x` / `GSTORE x` | `→ globals[x]` / `globals[x] = pop()` | 全局（含函数名）读写 |
| `ADD` / `SUB` / `MUL` / `LT` | `a b → f(a,b)` | 二元运算：弹出两个、压回一个 |
| `JMP t` / `JMPF t` | `cond →`（`JMPF`） | 无条件跳转；`JMPF` 弹出条件为 0 时 `ip = t` |
| `CALL n` | `fn a1..an → result` | 以 n 个实参调用 `fn`（新栈帧） |
| `RET` | `retval →`（返回调用者） | 弹出当前帧，把返回值压回调用者栈 |
| `PRINT` / `POP` | `v →` | 输出 / 丢弃栈顶 |

分发循环是 VM 的心脏，等价于 `while (true) { op = code[ip++]; switch (op) { ... } }`（C 实现中常用 computed goto / 直接线程化减少分支预测失败）；§3 的 Python 实现用等价的 `while frames:` + `if/elif` 链。

### 1.4 常量池、栈帧布局与调用约定、尾调用优化

- **常量池**：存放字面量与符号，编译期做**等值去重**（与字符串驻留同理），运行时用整数索引访问；函数原型（字节码 + 常量池 + 局部槽数 + 形参数）也常放在常量池或独立的函数表。
- **符号表**：编译期把「名字」解析为「槽位 / 全局下标」，运行时不再做字符串查找（否则 `load x` 会退化为哈希查找）。
- **栈帧布局**（自低地址到高地址）：实参区 → 局部变量区（参数 + `let` 槽位，编译期静态分配）→ 操作数栈 → 返回地址（保存的 `ip`）与调用者帧指针。`CALL f, n` 在调用点分配新帧并把前 k 个实参拷入局部槽。
- **调用约定**：参数由调用者在 `CALL` 前压入操作数栈（本项目实现即如此）；被调者执行 `RET` 时弹帧、把返回值压回调用者的操作数栈，调用者继续执行后续指令。

**尾调用优化 (TCO)**：若调用处于**尾位置**（`return f(...)`，返回值不再参与任何计算），则无需保留当前帧：

$$\text{栈深} = \begin{cases} O(d) & \text{无 TCO（d 为调用深度）}\\ O(1) & \text{有 TCO（复用当前帧）}\end{cases}$$

实现方式：编译器在 `return` 的表达式是直接调用时发出 `TAILCALL n`；VM 执行时**覆写当前帧**的局部变量与 `ip` 而不是新建帧。注意 `return n + sum(n - 1)` 不是尾调用（加法在调用之后）；改写成 `return sum(n - 1, n + acc)` 并以 `if (n == 0) { return acc; }` 收尾才是。

### 1.5 寄存器式 VM 与树遍历 VM 的对比

| 维度 | 树遍历解释 | 栈式 VM | 寄存器式 VM（Lua 5） |
|------|-----------|---------|----------------------|
| 指令形式 | 无（直接遍历 AST） | 零地址，操作数在栈 | 三地址：`ADD R0 R1 R2` |
| 分发次数 | 每个 AST 节点一次 | 每条字节码一次 | 每条字节码一次，但指令数更少 |
| 局部性 / 编译复杂度 | 差（递归跳转）/ 最低 | 中（栈顶访问）/ 低 | 好（寄存器数组下标）/ 需寄存器分配 |
| 代表 | 教学解释器 | CPython、JVM、WASM | Lua 5.x 的 `lopcodes.h` |

Lua 的指令形如 `R0 := R1 + R2`（`OP_ADD A B C`），一条指令完成栈式 VM 需要三条（两个 `LOAD` + 一个 `ADD`）的工作量，指令数与分发次数都显著下降；代价是编译器要负责把虚拟寄存器映射到有限的 `R0..R255`，超出时退化为常量池访问。

### 1.6 Pratt 解析器 (Top-down Operator Precedence)

Pratt 解析器把中缀表达式看成「前缀（nud） + 中缀循环（led）」：每个 Token 有一对绑定力，循环条件 `binding_power > min_bp` 决定谁先归约。关键在递归调用时传入 **`bp + 1`**：这使同级运算符左结合（`1 - 2 - 3` 解析为 `(1 - 2) - 3`）；传 `bp` 则右结合（赋值、幂运算常用）。时间复杂度 $O(n)$（$n$ 为 Token 数），每 Token 恰好消费一次；对于含 `fn`/`if`/`let` 的语句层，通常把 Pratt 作为「表达式解析入口」，语句用递归下降包裹。

### 1.7 闭包捕获与上值 (Upvalue)

内部函数引用外层局部变量时，该变量成为**上值 (upvalue)**。捕获策略有二：**捕获环境（引用共享）**——闭包持有指向外层帧/环境的指针，变量提升到堆上（Python 的 `cell` 对象、JS 的闭包作用域）；**捕获值（拷贝）**——闭包只拿当前值（值语义或不可变捕获）。Lua 折中：`upvalue` 先指向栈槽（open），外层返回、栈槽失效时抄到堆上并关闭（closed）。本页 Python 实现为控制篇幅**未实现闭包**（函数只能访问局部槽与全局表），可与 Lua 上值机制对照阅读。

---

## 2. 机制与开销分析

### 2.1 垃圾回收概览

| 算法 | 触发/回收 | 复杂度 | 停顿 | 循环引用 | 代表 |
|------|-----------|--------|------|----------|------|
| 引用计数 (RC) | 计数器归零即回收 | 分摊 $O(1)$/次增减 | 逐次小停顿 | **无法回收**（需弱引用/循环检测） | CPython、Swift |
| 标记-清除 (Mark-Sweep) | 从根集合标记可达，再清扫 | $O(\text{存活} + \text{堆})$ | STW，与堆大小成正比 | 可回收 | 早期 JVM、Boehm GC |
| 分代 (Generational) | 年轻代频繁小 GC、老年代低频大 GC；老年代常配 Mark-Compact | 摊薄到分配点 | 年轻代停顿极小 | 可回收 | HotSpot、V8、Go |
| 并发三色标记 | 标记与用户程序并发 | $O(\text{存活})$ | 仅短 STW（初始/终止标记） | 可回收 | Go、G1、ZGC |

**三色标记**把对象染成白（未访问）、灰（已访问但孩子未扫）、黑（已访问且孩子已扫）。不变量：**黑对象不得指向白对象**。并发标记时用户程序可能让黑对象新指向白对象，因此必须用**写屏障**（Dijkstra 插入屏障把新对象染灰；或 Steele 删除屏障）维持不变量。GC 停顿 $T_{pause}$ 与堆大小、存活集大小成正比——这是延迟敏感服务选择并发 GC 或「分代 + 小年轻代」的根本原因。

### 2.2 JIT 的分层架构

| 层次 | 触发条件 | 做的事 | 代表 |
|------|----------|--------|------|
| 解释执行 | 冷代码 | 逐条分发字节码 | CPython、JVM 解释器 |
| Baseline JIT | 函数被调用若干次 | 模板式翻译，无优化，快速启动 | HotSpot C1、V8 Sparkplug |
| Optimizing JIT | 统计到热点循环/方法 | 类型特化、内联、逃逸分析、循环优化、SSA 形式 IR；OSR 把栈上循环状态直接切入编译代码 | HotSpot C2、V8 TurboFan、LuaJIT |
| 去优化 (Deopt) | 推测失效（类型变化、类卸载） | 回退到解释器继续执行，重建栈帧 | V8、HotSpot |

**Inline cache (IC)** 把「动态分派」变成「缓存查找」：首次调用点记录接收者类型（单态 monomorphic），命中即直接调用目标；出现第二种类型升级为多态（polymorphic，小型 PICS）；超过阈值成为超态（megamorphic，退化为哈希查表）。**PGO（Profile-Guided Optimization）** 用运行期收集的分支/调用计数指导代码布局与内联决策。

### 2.3 寄存器分配与 SSA 在 VM 里的落地

- **寄存器分配**：Lua 这类寄存器式 VM 在**编译期**做简化版分配（局部变量直接占据 `R_k`，表达式临时值也在确定的寄存器中，超出时用溢出槽）；JIT 的 IR 层使用**线性扫描**（按活跃区间，$O(n \log n)$）或**图着色**（Chaitin/Briggs，NP 难但启发式效果好），细节见[代码生成](/docs/cs/compilers/code-generation)。**SSA 在 VM 中**：LuaJIT 的 IR、V8 TurboFan 的 Sea-of-Nodes、JVM C2 的 Ideal Graph 都是 SSA 形式——每个变量只赋值一次，支配边界插入 $\phi$ 合并控制流，使「类型特化、值编号、死代码消除」变成局部规则；虚拟机「解释字节码 → 热点提升为 SSA IR → 寄存器分配 → 机器码」的流水线与编译后端同构。

### 2.4 字节码验证与 WASM 沙箱

**字节码安全与验证**：验证器要在**不执行**代码的前提下证明三类性质——类型正确（操作数与指令类型匹配）、**栈平衡**（每条指令后栈高与类型可静态确定）、控制转移合法（跳转目标在函数内且为指令边界）。JVM 的 `StackMapTable` 把「合并点应满足的栈帧类型」显式写成表，验证器只需一次**线性遍历**（否则要反复求数据流不动点）。未验证字节码会导致栈下溢、任意地址访问、类型混淆——这正是「JIT + 解释器」架构必须设置验证闸门的原因。

**WASM 概览**：WebAssembly 是「堆栈机 + 线性内存 + 沙箱」的标准——指令是**强类型栈式字节码**，控制流结构化（`block`/`loop`/`if` 嵌套，**无任意 `goto`**），内存是一块**连续线性内存**（数据与控制流分离，无法跳到内存中执行），加载前整体验证（比 JVM 更简单，因为类型内联在指令中）。引擎以 AOT 或 JIT 执行，兼顾浏览器内可移植性与接近本地的性能，也是「用 VM 隔离不可信代码」的现代样板。

### 2.5 性能对比实验设计

| 执行方式 | 相对耗时（量级，仅作参照） | 说明 |
|----------|------------------|------|
| 树遍历解释（如教学 eval） | 1× | 每节点一次递归 + 环境查找 |
| 字节码 VM（CPython、Lua） | 约 1/3 ~ 1/10 | 分发循环 + 数组槽位，无 AST 递归 |
| Baseline JIT | 约 1/10 ~ 1/30 | 模板翻译，仍有类型检查/装箱；优化 JIT/AOT(C) 再低一个数量级（1/30 ~ 1/100） |

**可证伪的实验设计**：(1) 固定基准（`fib(30)` 递归调用、`for` 求和、属性访问各一个）；(2) 控制变量：同一机器、关闭调频、每项重复 ≥ 5 次取中位数；(3) 区分**冷启动时间**与**稳态吞吐**（JIT 需预热，必须单独报告预热轮数）；(4) 报告测量方式（`perf_counter`、`time -v`）与输入规模；(5) 结论写成「在输入 n、预热 k 轮下，中位数为 m 毫秒」而非「更快」。

---

## 3. 可运行代码实现：词法 + Pratt + 字节码 + 栈式 VM

下面的 `mini.py`（约 200 行，无第三方依赖）实现一门最小语言：支持 `fn` / `if/else` / `return` / `let` / `print`、算术与比较、函数调用与递归；编译期静态分配局部槽位、常量池去重，运行时用 `while + if` 分发循环执行，可直接跑斐波那契 `fib(10) = 55` 与 `fact(6) = 720`。

```python
from collections import namedtuple
KEYWORDS = {"fn", "if", "else", "return", "print", "let"}
# ---------- 1. 词法：字符流 -> Token 流 ----------
def lex(src):
    toks, i, n = [], 0, len(src)
    while i < n:
        c = src[i]
        if c.isspace(): i += 1
        elif c.isdigit():
            j = i
            while j < n and src[j].isdigit(): j += 1
            toks.append(("int", int(src[i:j]))); i = j
        elif c.isalpha() or c == "_":
            j = i
            while j < n and (src[j].isalnum() or src[j] == "_"): j += 1
            toks.append(("kw", src[i:j]) if src[i:j] in KEYWORDS else ("id", src[i:j])); i = j
        elif src[i:i + 2] == "==": toks.append(("op", "==")); i += 2
        elif c in "+-*/=<>(){};,": toks.append(("op", c)); i += 1
        else: raise SyntaxError(f"非法字符: {c!r}")
    toks.append(("EOF", None))
    return toks
# ---------- 2. Pratt 解析：Token 流 -> AST ----------
PREC = {"==": 1, "<": 2, "+": 3, "-": 3, "*": 4, "/": 4}      # 中缀优先级
class Parser:
    def __init__(self, toks): self.toks, self.i = toks, 0
    def peek(self): return self.toks[self.i]
    def next(self):
        t = self.toks[self.i]; self.i += 1; return t
    def take(self, v):
        t = self.next()
        if t[1] != v: raise SyntaxError(f"期望 {v!r}，得到 {t[1]!r}")
    def paren(self, item):                        # 解析 '(' item (',' item)* ')'
        self.take("("); out = []
        while self.peek()[1] != ")":
            out.append(item())
            if self.peek()[1] == ",": self.next()
        self.take(")")
        return out
    def program(self):
        body = []
        while self.peek()[0] != "EOF": body.append(self.stmt())
        return ("block", body)
    def block(self):
        self.take("{"); body = []
        while self.peek()[1] != "}": body.append(self.stmt())
        self.take("}")
        return ("block", body)
    def stmt(self):
        k, v = self.peek()
        if (k, v) == ("kw", "fn"):
            self.next(); name = self.next()[1]
            return ("fn", name, self.paren(lambda: self.next()[1]), self.block())
        if (k, v) == ("kw", "let"):
            self.next(); name = self.next()[1]; self.take("="); e = self.expr(0)
            self.take(";"); return ("let", name, e)
        if k == "kw" and v in ("print", "return"):
            self.next(); e = self.expr(0); self.take(";"); return (v, e)
        if (k, v) == ("kw", "if"):
            self.next(); self.take("("); cond = self.expr(0); self.take(")")
            then, els = self.block(), None
            if self.peek() == ("kw", "else"): self.next(); els = self.block()
            return ("if", cond, then, els)
        if (k, v) == ("op", "{"): return self.block()
        e = self.expr(0); self.take(";"); return ("expr", e)
    def expr(self, min_prec):                     # Pratt 核心：前缀 + 中缀循环
        left = self.prefix()
        while True:
            k, v = self.peek()
            if k != "op" or v not in PREC or PREC[v] < min_prec: break
            self.next()
            left = ("bin", v, left, self.expr(PREC[v] + 1))   # +1 保证左结合
        return left
    def prefix(self):
        k, v = self.next()
        if k == "int": return ("int", v)
        if k == "id":
            if self.peek() != ("op", "("): return ("var", v)
            return ("call", v, self.paren(lambda: self.expr(0)))
        if (k, v) == ("op", "("):
            e = self.expr(0); self.take(")"); return e
        if (k, v) == ("op", "-"): return ("bin", "-", ("int", 0), self.expr(5))
        raise SyntaxError(f"无法解析的表达式起始: {v!r}")
# ---------- 3. 字节码编译器：AST -> 指令序列 + 常量池 ----------
Fn = namedtuple("Fn", "name arity nlocals code consts")
BINOP = {"+": "ADD", "-": "SUB", "*": "MUL", "/": "DIV", "<": "LT", "==": "EQ"}
def collect_lets(node, acc):                      # 预扫描 let，静态分配局部槽位
    if node[0] == "let": acc.add(node[1])
    if node[0] == "block":
        for s in node[1]: collect_lets(s, acc)
    if node[0] == "if":
        collect_lets(node[2], acc)
        if node[3]: collect_lets(node[3], acc)
    return acc
class Compiler:
    def __init__(self, name, params=(), is_main=False, funcs=None):
        self.is_main = is_main
        self.funcs = funcs if funcs is not None else {}
        self.code, self.consts = [], []
        self.locals = {p: i for i, p in enumerate(params)}
    def emit(self, op, arg=None):
        self.code.append((op, arg)); return len(self.code) - 1
    def const(self, v):                           # 常量池：等值去重（驻留思想）
        if v not in self.consts: self.consts.append(v)
        return self.consts.index(v)
    def local(self, name):
        return None if self.is_main else self.locals.get(name)
    def compile(self, node):
        tag = node[0]
        if tag == "block":
            for s in node[1]: self.compile(s)
        elif tag == "int": self.emit("CONST", self.const(node[1]))
        elif tag == "var":
            slot = self.local(node[1])
            if slot is None: self.emit("GLOAD", node[1])       # 全局（含函数名）
            else: self.emit("LOAD", slot)
        elif tag == "bin":
            self.compile(node[2]); self.compile(node[3]); self.emit(BINOP[node[1]])
        elif tag == "call":                                    # 被调者按全局查找
            self.emit("GLOAD", node[1])
            for a in node[2]: self.compile(a)
            self.emit("CALL", len(node[2]))
        elif tag == "let":
            self.compile(node[2]); slot = self.local(node[1])
            if slot is None: self.emit("GSTORE", node[1])
            else: self.emit("STORE", slot)
        elif tag == "print": self.compile(node[1]); self.emit("PRINT")
        elif tag == "return": self.compile(node[1]); self.emit("RET")
        elif tag == "expr": self.compile(node[1]); self.emit("POP")
        elif tag == "if":
            self.compile(node[1]); jf = self.emit("JMPF", 0)
            self.compile(node[2]); j = self.emit("JMP", 0)   # then 结束跳到汇合点
            self.code[jf] = ("JMPF", len(self.code))          # 条件假 -> 跳到 else/汇合
            if node[3]: self.compile(node[3])
            self.code[j] = ("JMP", len(self.code))
        elif tag == "fn":
            _, name, params, body = node
            fn = Compiler(name, params, funcs=self.funcs)
            for v in collect_lets(body, set()): fn.locals.setdefault(v, len(fn.locals))
            fn.compile(body); fn.emit("CONST", fn.const(0)); fn.emit("RET")
            self.funcs[name] = Fn(name, len(params), len(fn.locals), fn.code, fn.consts)
# ---------- 4. 栈式虚拟机：取指 -> 分发 -> 执行 ----------
class Frame:
    __slots__ = ("fn", "locals", "stack", "ip")
    def __init__(self, fn, args):
        self.fn, self.ip, self.stack = fn, 0, []
        self.locals = list(args) + [None] * (fn.nlocals - len(args))
class VM:
    def __init__(self, main_fn, funcs): self.globals, self.main = dict(funcs), main_fn
    def run(self):
        g, frames = self.globals, [Frame(self.main, [])]
        while frames:
            f = frames[-1]
            op, arg = f.fn.code[f.ip]; f.ip += 1       # 取指 + 分发（switch 的本质）
            s = f.stack
            if op == "CONST": s.append(f.fn.consts[arg])
            elif op == "LOAD": s.append(f.locals[arg])
            elif op == "STORE": f.locals[arg] = s.pop()
            elif op == "GLOAD": s.append(g[arg])
            elif op == "GSTORE": g[arg] = s.pop()
            elif op == "ADD": b = s.pop(); s.append(s.pop() + b)
            elif op == "SUB": b = s.pop(); s.append(s.pop() - b)
            elif op == "MUL": b = s.pop(); s.append(s.pop() * b)
            elif op == "DIV": b = s.pop(); s.append(s.pop() // b)
            elif op == "LT":  b = s.pop(); s.append(1 if s.pop() < b else 0)
            elif op == "EQ":  b = s.pop(); s.append(1 if s.pop() == b else 0)
            elif op == "JMP": f.ip = arg
            elif op == "JMPF":
                if s.pop() == 0: f.ip = arg
            elif op == "PRINT": print(s.pop())
            elif op == "POP": s.pop()
            elif op == "CALL":                         # 新栈帧：局部变量 = 实参
                args = [s.pop() for _ in range(arg)][::-1]
                frames.append(Frame(s.pop(), args))
            elif op == "RET":                          # 返回：弹帧并把结果压回调用者
                v = s.pop(); frames.pop()
                if not frames: return v
                frames[-1].stack.append(v)
# ---------- 5. 驱动：编译 + 运行 ----------
SRC = """
let base = 100;
fn fib(n) { if (n < 2) { return n; } return fib(n - 1) + fib(n - 2); }
print fib(10) + (base - 100);
"""
funcs = {}
main = Compiler("<main>", is_main=True, funcs=funcs)   # 函数对象由编译期写入全局表
main.compile(Parser(lex(SRC)).program())
main.emit("CONST", main.const(0)); main.emit("RET")
VM(Fn("<main>", 0, 0, main.code, main.consts), funcs).run()      # 输出 55
```

```text
$ python mini.py
55
```

> 把 `SRC` 换成 `fn fact(n) { if (n < 2) { return 1; } else { let m = n - 1; return n * fact(m); } } print fact(6);` 则输出 `720`：可见 `else` 分支、函数内 `let` 局部槽与递归调用均正确。注意 `fib` 的字节码中 `GLOAD fib`（全局查找）与 `LOAD 0`（参数 `n` 的槽位）并存——这正是 §1.4 「名字在编译期解析为槽位或全局下标」的落地。

## 4. 教材化例题与解析

### 例题 1：手算字节码与操作数栈

**题目**：为本页的 `mini.py` 写出 `print 1 + 2 * 3;` 的字节码，并模拟执行，说明操作数栈的逐指令变化。

<details>
<summary>Check Solution</summary>

按 `PREC`：`*` 优先级 4 高于 `+` 的 3，故 AST 为 `("print", ("bin", "+", 1, ("bin", "*", 2, 3)))`。常量池去重后为 `[1, 2, 3]`（顺序按首次出现）。字节码（主函数）：

```text
000 CONST 0   ; push 1        栈: [1]
001 CONST 1   ; push 2        栈: [1, 2]
002 CONST 2   ; push 3        栈: [1, 2, 3]
003 MUL       ; 3,2 -> 6      栈: [1, 6]
004 ADD       ; 6,1 -> 7      栈: [7]
005 PRINT     ; 弹出并打印 7   栈: []（随后追加 CONST 0; RET 作为隐式返回）
```

要点：`MUL`/`ADD` 都是「弹出右操作数 `b`、再弹左操作数 `a`、压回 `a op b`」；栈最大深度为 3，与表达式嵌套深度一致（**栈高可由编译期静态确定**，故可预分配操作数栈容量）。

</details>

### 例题 2：尾调用优化与栈深

**题目**：对 `fn sum(n) { if (n == 0) { return 0; } return n + sum(n - 1); }`，判断是否为尾调用，并改写成 TCO 友好的版本，说明栈深从 $O(n)$ 降到 $O(1)$ 的做法。

<details>
<summary>Check Solution</summary>

**不是尾调用**：`sum(n - 1)` 的结果还要与 `n` 相加（`ADD` 在 `CALL` 之后），当前帧必须保留 `n` 与返回地址，无 TCO 时栈深 $O(n)$，`sum(10^6)` 会先耗尽栈。**改写为尾递归**：`fn sum(n, acc) { if (n == 0) { return acc; } return sum(n - 1, acc + n); }`，返回值就是调用结果。**TCO 实现**：编译器对「`return` 的表达式是直接调用」生成 `TAILCALL 2`；VM 不再 `push(Frame(...))`，而是把实参写回**当前帧的 `locals`**、`ip` 置 0 复用帧，因此任意深度的循环都在同一帧内完成，栈深 $O(1)$；字节码层还可直接降级为跳回函数入口的 `JMP`（即编译原理中的「尾递归转循环」）。

</details>

### 例题 3：三色标记中的「对象丢失」

**题目**：并发标记过程中，黑对象 $A$ 新增指向白对象 $C$ 的引用，且所有灰对象都不再指向 $C$，此时未加写屏障，$C$ 会怎样？

<details>
<summary>Check Solution</summary>

$C$ 会被**误回收**：标记在「灰集合为空」时结束，$C$ 仍为白色被清扫；而 $A$ 已是黑色不再被扫描，新的可达关系永远不被发现——正是「黑对象不得指向白对象」不变量被破坏的后果。**修复**：加 Dijkstra 插入屏障——执行 `A.child = C` 且 $A$ 黑、$C$ 白时把 $C$ 染灰入队，迫使标记重新扫描；或用 Steele 删除屏障，把被覆盖的旧引用对象染灰。ZGC / Go 进一步用「分代 + 读写屏障」把染色与标记切分到极短的并发步骤中。

</details>

## 5. 练习库 (Exercises)

### 练习 1：给 VM 增加 TAILCALL 指令

**题目**：描述在 `mini.py` 中加入 `TAILCALL n` 的两处改动（编译器与 VM），并说明编译器如何判断「调用处于尾位置」。

<details>
<summary>Check Solution</summary>

**编译器**：遇到 `("return", e)` 且 `e[0] == "call"` 时不生成 `CALL n` + `RET`，而生成 `TAILCALL n`；可在编译递归中传一个 `in_tail` 布尔参数（「本表达式的值是否直接作为 `RET` 的返回值」）来识别尾位置。**VM**：`elif op == "TAILCALL"` 时弹出实参与被调者，若被调者是 `Fn` 则 `f.fn, f.ip = callee, 0`、`f.locals = list(args) + [None] * (callee.nlocals - n)`、`f.stack = []`，**不** `frames.append`；若被调者是原生函数则按普通调用返回结果。**要点**：尾调用不能保留任何后续计算；`n + sum(...)`、`f(g(x))` 里的 `g` 都不是尾调用。

</details>

### 练习 2：Pratt 解析过程

**题目**：用 `PREC` 表手算 `1 + 2 * 3 - 4` 的 Pratt 解析过程，说明 `expr(PREC[v] + 1)` 中 `+1` 的作用。

<details>
<summary>Check Solution</summary>

1. `expr(0)` → `prefix` 得 `1`；遇到 `+`（bp=3 ≥ 0），消费并递归 `expr(4)`。
2. `expr(4)` → `prefix` 得 `2`；遇到 `*`（bp=4 ≥ 4），消费并递归 `expr(5)`。
3. `expr(5)` → `prefix` 得 `3`；遇到 `-`（bp=3 < 5）停止，返回 `3`，于是 `2 * 3` 归约为 `("bin","*",2,3)`。
4. 回到 `expr(4)`：`-`（bp=3 < 4）停止，返回 `2 * 3`，故 `expr(0)` 处得到 `1 + (2 * 3)`；继续循环遇 `-`（bp=3 ≥ 0），消费并递归 `expr(4)` 得 `4`，归约 `(1 + 2 * 3) - 4`。✓

`+1` 的作用是**让同级运算符左结合**：若传 `PREC[v]` 而非 `PREC[v]+1`，`1 - 2 - 3` 会被解析成 `1 - (2 - 3)`（右结合）。代价是多一层递归，收益是正确处理 `-`、`/`、`<` 等非结合运算。

</details>

### 练习 3：Inline cache 与去优化

**题目**：某热点调用点 `obj.area()` 的接收者类型从 1 种变为 5 种（超过多态阈值），再变为 50 种。说明 inline cache 的形态变化、性能影响与可能触发的去优化。

<details>
<summary>Check Solution</summary>

1. **单态 (monomorphic)**：首次执行记录 `Shape` 与目标方法地址，后续命中即直接调用（一次类型比较 + 直接跳转）。
2. **多态 (polymorphic)**：2~4 种类型，调用点内联一个小型查表（线性比较或小 PIC），仍可避免通用分派。
3. **超态 (megamorphic)**：50 种类型超出阈值，退化为**通用哈希表查找**（按 `(map, selector)` 查方法缓存），JIT 放弃对该调用点做**内联**（无法确定唯一目标）。
4. **去优化**：若优化 JIT 曾按「单态接收者」内联与类型特化，遇到新类型时推测失效，触发 **deoptimization**——把优化代码的栈帧重建为解释器帧继续执行（重建成本与丢掉的优化收益即 deopt 代价），之后再依新画像重编译。
5. **工程含义**：收敛类层次（避免高频调用点多态化）、用 `final`/sealed 帮助 JIT 证明目标唯一、热路径避免高阶多态调用点。

</details>
