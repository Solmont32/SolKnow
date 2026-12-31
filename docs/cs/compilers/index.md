---
title: 编译原理 (Compilers)
description: 从词法/语法/语义分析到中间代码、优化与目标代码生成的全流水线教材
---

# 编译原理：从字符流到机器码的确定性降级

> **教材化导言**：编译原理研究「如何把一门语言的结构化描述，逐步、可证明地翻译成另一门语言的等价程序」。它恰好处在**形式语言与自动机理论**（离散数学）与**计算机体系结构 / 操作系统**的交汇点：前端用正则语言与上下文无关文法刻画输入，后端用指令选择、寄存器分配与调用约定贴近机器语义。学习本课程后，你将能够独立实现一个可运行的小型编译器，读懂 LLVM / Clang / GCC 的中间表示（IR）与优化流水线，并用数据流分析的不动点理论解释「编译器为什么这样优化」。

<KnowledgeCard type="info" title="体系化标准">

本教程以 Dragon Book《编译原理》的经典流水线为主线，以 **LLVM 分层 IR** 作为工程落地参照：每一阶段都给出「形式化定义 → 不变量 → 算法复杂度 → 可运行代码」的完整闭环，强调可证明的正确性，而非经验式的直觉。

</KnowledgeCard>

---

## 核心维度 (Core Dimensions)

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Binary class="solknow-icon" /> 维度 I：词法分析</h3>
    <p>以正则语言刻画单词结构，通过 Thompson 构造与子集构造自动生成确定有限自动机。</p>
    <ul>
      <li><a href="./lexical-analysis">词法分析 (Lexical Analysis)</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Code2 class="solknow-icon" /> 维度 II：语法分析</h3>
    <p>用上下文无关文法描述句型结构，在 LL(1) 与 LR 家族间权衡移进-归约决策。</p>
    <ul>
      <li><a href="./syntax-analysis">语法分析 (Syntax Analysis)</a></li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Layers class="solknow-icon" /> 维度 III：语义分析与中间代码</h3>
    <p>以属性文法驱动语法制导翻译，构建类型系统并降至三地址码与 SSA 形式。</p>
    <ul>
      <li><a href="./semantic-analysis">语义分析与中间代码 (Semantic Analysis &amp; IR)</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><GitBranch class="solknow-icon" /> 维度 IV：代码优化</h3>
    <p>以数据流分析的不动点理论为骨架，做常量传播、循环优化与死代码消除。</p>
    <ul>
      <li><a href="./code-optimization">代码优化 (Code Optimization)</a></li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Cpu class="solknow-icon" /> 维度 V：代码生成</h3>
    <p>完成指令选择、图着色寄存器分配与指令调度，落地系统调用约定。</p>
    <ul>
      <li><a href="./code-generation">代码生成 (Code Generation)</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Network class="solknow-icon" /> 维度 VI：工具链与工程映射</h3>
    <p>把理论阶段投射到 LLVM / Clang / GCC 的真实架构，理解 IR 与 pass 流水线。</p>
    <ul>
      <li>符号表与错误恢复的工程实现</li>
      <li>JIT 与 AOT 的取舍</li>
      <li>从源码到可执行文件的完整链路</li>
    </ul>
  </div>
</div>

---

## 编译流水线全景 (Pipeline)

编译器通常被划分为**前端（front end）、中端（middle end）、后端（back end）**三段。前端负责「理解源程序」，中端负责「做机器无关的优化」，后端负责「贴合目标机器」。

```text
源代码 (source)
   │
   ▼
┌──────────────────────────────────────────────────────────┐
│ 前端 Front End                                             │
│   词法分析 Lexer  →  Token 流                              │
│   语法分析 Parser →  抽象语法树 AST                        │
│   语义分析        →  带类型标注的 AST / 符号表             │
└───────────────────────────────┬──────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────┐
│ 中端 Middle End（机器无关）                                │
│   中间代码生成 IR  →  三地址码 / SSA                       │
│   优化器 Optimizer →  常量传播、值编号、循环优化、内联      │
└───────────────────────────────┬──────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────┐
│ 后端 Back End（机器相关）                                  │
│   指令选择 Instruction Selection                          │
│   寄存器分配 Register Allocation                          │
│   指令调度 Instruction Scheduling                         │
│   窥孔优化 Peephole Optimization                          │
└───────────────────────────────┬──────────────────────────┘
                                │
                                ▼
                         目标机器码 (object code)
```

> 一条重要的工程不变量：**前端负责把「非法的程序」尽量拦下来并给出可读的错误**；中端负责把「合法程序」改写成更高效的等价形式；后端负责把「中间表示」映射到有限的寄存器与固定指令集上。三者的接口是 IR，它必须既足够高层以便分析，又足够低层以便生成。

---

## 各阶段输入 / 输出与核心数据结构

| 阶段 | 输入 | 输出 | 核心数据结构 | 依赖理论 |
|------|------|------|--------------|----------|
| [词法分析](./lexical-analysis) | 字符流 | Token 序列 | DFA、状态转移表 | 正则语言、有限自动机 |
| [语法分析](./syntax-analysis) | Token 序列 | 抽象语法树 | 分析栈、预测表、项集 | 上下文无关文法、下推自动机 |
| [语义分析](./semantic-analysis) | 语法树 | 带类型 AST / IR | 符号表、类型环境 | 属性文法、类型论 |
| [中间代码](./semantic-analysis) | 类型化 AST | 三地址码 / SSA | 基本块、CFG | 图论、控制流分析 |
| [代码优化](./code-optimization) | IR | 等价且更优的 IR | 格、支配树 | 不动点理论、格论 |
| [代码生成](./code-generation) | IR | 目标汇编 | 干涉图、栈帧 | 图着色、指令调度 |

---

## 编译器 vs 解释器 vs JIT 编译

| 特性 | 编译器 | 解释器 | JIT 编译器 |
|------|--------|--------|-----------|
| 翻译时机 | 运行前一次性 | 运行时逐条 | 运行时热点触发 |
| 运行性能 | 高（已优化） | 低（反复解释） | 接近 AOT |
| 启动延迟 | 编译期开销 | 低 | 预热开销 |
| 跨平台 | 需按目标重编 | 依赖解释器 | 依赖运行时 |
| 代表 | C / C++ / Rust | Python / Shell | V8 / HotSpot / PyPy |

现代运行时（如 Java HotSpot、V8、PyPy）普遍采用**混合策略**：先解释执行以快速启动，统计热点后交由 JIT 编译为本地代码，形成「解释器 + 分层 JIT」的混合体系。

---

## 乔姆斯基文法体系与工具映射

| 类型 | 名称 | 产生式形式 | 识别装置 | 编译器中的用途 |
|------|------|-----------|----------|----------------|
| 0 型 | 无限制文法 | $\alpha \to \beta$ | 图灵机 | 语法纠错建模 |
| 1 型 | 上下文有关 | $\alpha A \beta \to \alpha \gamma \beta$ | 线性有界自动机 | 词形、声明匹配 |
| 2 型 | 上下文无关 | $A \to \gamma$ | 下推自动机 | **语法分析** |
| 3 型 | 正则文法 | $A \to aB \mid a$ | 有限自动机 | **词法分析** |

> 编译器的典型分工：**词法用 3 型、语法用 2 型**。之所以不用统一文法，是因为正则语言的判定是 $O(n)$ 线性扫描，而比 2 型更强的文法往往无法在线性时间内完成确定性分析。

---

## 现代工具链映射 (LLVM / Clang / GCC)

| 编译阶段 | 经典教材 | LLVM / Clang 对应 | GCC 对应 |
|----------|----------|-------------------|----------|
| 词法分析 | Lex / Flex | Clang `Lexer`（手写 DFA） | `libcpp` 词法 |
| 语法分析 | Yacc / Bison | Clang 递归下降 + Pratt | 手写递归下降 |
| 中间表示 | 三地址码 | LLVM IR（SSA 形式） | GIMPLE / RTL |
| 中端优化 | 数据流分析 | `opt` pass 流水线 | `tree-ssa` pass |
| 指令选择 | 树覆盖 | SelectionDAG | RTL 模式匹配 |
| 寄存器分配 | 图着色 | `RegAllocGreedy` | IRA / LRA |
| 指令调度 | 表调度 | MachineScheduler | `sched1/2` |

**Clang 的一条记忆口诀**：`-S` 停在汇编（后端入口前），`-emit-llvm` 停在 LLVM IR（中端入口），`-fsyntax-only` 只跑前端。理解这三道「闸门」，就能把教材阶段与真实工具链一一对上。

---

## 符号表与错误处理（贯穿全流水线）

**符号表（Symbol Table）** 是贯穿全域的辅助结构，它把标识符映射到其类型、作用域、存储位置等信息：

- 词法阶段：识别出标识符，注册名字；
- 语法阶段：一般不修改符号表；
- 语义阶段：把声明写入、把使用读取，做类型检查；
- 代码生成：从符号表取变量偏移量与类型宽度。

**错误处理与恢复策略**：

1. **恐慌模式（Panic Mode）**：丢弃输入直到遇到同步符号（如 `;`、`}`）。
2. **短语级恢复**：局部插入/删除/替换一个 Token，使句子重新合法。
3. **错误产生式**：在文法中显式加入 `error` 产生式，交由 LR 分析器触发。
4. **全局恢复**：寻找最小编辑代价的修正序列（代价高，少用）。

> 好的编译器在报错后应尽量**继续分析**，以一次性报告多个错误，这就要求恢复策略必须保证分析器能同步回一个安全状态。

---

## 学习范式 (Pedagogy)

1. **形式化优先**：每一章以数学定义或逻辑证明为起点，先证明「算法为什么正确」，再讨论「如何实现」。
2. **复杂度量化**：对每个阶段标注时间/空间复杂度，理解子集构造的 $O(2^n)$ 爆炸与 Hopcroft 的 $O(n \log n)$ 之间的差距。
3. **可运行实现**：配套 C / C++ / Python 端到端代码，手写一个「正则 → NFA → DFA → 词法」的完整链路。
4. **工程对照**：把每个理论阶段映射到 LLVM / Clang / GCC，做到「读完教材能读真实编译器代码」。
5. **习题闭环**：每页均配置教材化例题与练习库，答案折叠，支持自测与复盘。

<div class="solknow-center">
  <a class="VPButton big brand" href="./lexical-analysis">开始学习</a>
</div>
