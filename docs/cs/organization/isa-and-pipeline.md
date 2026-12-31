---
title: 指令集与流水线 (ISA & Pipeline)
description: 指令集架构、寻址方式、五级流水线与冒险处理的量化分析
---

# 指令集与流水线：从 ISA 契约到指令级并行

> **教材化导言**：指令集架构（ISA）是软件与硬件之间唯一的**契约**：它规定「程序能看见哪些指令、寄存器与寻址方式」，而把「如何实现、跑多快」留给微架构。流水线则是把「一条指令做完再做下一条」的串行模型改造成**重叠执行**的第一层工程手段，代价是必须处理三类冒险。本页的目标是：读懂一段 x86-64 汇编与其调用约定，画出五级流水线的时间-空间图，量化停顿对 CPI 的影响并解释转发、分支预测、乱序执行为何存在。前置知识：[数据表示与运算](/docs/cs/organization/data-representation)、C 语言与基本汇编；返回 [计算机组成原理导览](/docs/cs/organization/index)。

<KnowledgeCard type="info" title="核心定义（ISA 与微架构的分层）">

**指令集架构 (Instruction Set Architecture, ISA)** 是对程序员可见的机器模型，包含：指令集与编码格式、寄存器状态、寻址方式、数据类型与对齐约束、异常/中断与特权级模型。

**不变量（契约分离）**：只要二进制程序符合 ISA 规范，任何满足该规范的**微架构 (microarchitecture)** 都必须产生相同的**体系结构状态**（寄存器 + 内存 + PC）。因此：

- 「指令条数 $N$、指令类型」属于 ISA 层，由编译器和 ISA 决定；
- 「CPI、时钟频率、流水线深度、分支预测器」属于微架构层，是实现自由度；
- 性能恒等式 $T = N \times CPI / f$ 的三项分别被**编译器**、**微架构**、**电路与工艺**主导。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 指令格式与定长编码

RISC 采用定长指令（32 位）与规整字段划分，例如 RISC-V 的 R 型指令：

```text
 31        25 24      20 19      15 14    12 11         7 6            0
+------------+----------+----------+--------+------------+--------------+
|  funct7    |   rs2    |   rs1    | funct3 |     rd     |   opcode     |
+------------+----------+----------+--------+------------+--------------+
```

**推论（译码复杂度）**：定长 + 固定位段意味着译码只需**连线与多路选择**，不需要串行扫描字节流。因此定长 RISC 指令的译码可在一级流水内完成，这是其能轻松流水化的根本原因；变长编码（x86 的 1–15 字节）则需要更复杂的预译码与长度预测器。

### 1.2 寻址方式与有效地址

**有效地址 (Effective Address, EA)** 是操作数的地址生成公式。常见方式：

| 方式 | 语义 | EA 公式 | 典型用途 |
|------|------|---------|----------|
| 立即寻址 Immediate | 操作数直接编码在指令中 | 无 | 常量、`add $5, %rax` |
| 寄存器寻址 Register | 操作数在寄存器 | 无 | 算术指令 |
| 直接寻址 Direct | 指令给出绝对地址 | `disp` | 全局变量（位置相关代码） |
| 间接寻址 Indirect | 寄存器/内存中存放**地址的地址** | `EA = M[reg]` | 指针的指针 |
| 基址 + 位移 Base+disp | 基址寄存器 + 偏移 | `base + disp` | 结构体成员、栈帧局部变量 |
| 基址变址 Base+index·scale+disp | x86 的 SIB 形式 | `base + index × scale + disp` | 数组 `a[i]`、结构体数组 |

**推导**：对 `int a[N]`、`sizeof(int)=4`，访问 `a[i]` 且基址在 `%rax` 时，EA $= \text{\%rax} + 4i$，直接映射到 x86 的 `disp(%rax,%rbx,4)`（$scale \in \{1,2,4,8\}$，恰覆盖 1/2/4/8 字节的常见元素宽度）。把 `scale` 编码进指令，使「取数组元素」无需额外的移位指令——这就是 CISC 在代码密度上的优势。

### 1.3 RISC 与 CISC 对比

| 维度 | RISC（RISC-V / ARM / MIPS） | CISC（x86 / x86-64） |
|------|------------------------------|----------------------|
| 指令长度 | 定长（32 位 / AArch64 32 位） | 变长（1–15 字节） |
| 寻址方式 | 少而正交（Load/Store + 基址位移） | 多而强大（含内存操作数） |
| 访存模型 | Load/Store 分离，运算只在寄存器 | 运算可直接对内存操作数 |
| 寄存器数量 | 多（32 个通用寄存器） | x86-64 为 16 个（含特殊用途） |
| 代码密度 | 较低 | 较高 |
| 实现哲学 | 编译器的负担，硬件简单 | 硬件微码负担，向后兼容 |

**融合趋势**：现代 x86 处理器把复杂指令**解码为 RISC 风格的微操作 (μop)**，再送入统一的乱序流水线；而 RISC 也补上了 SIMD 与压缩指令集（RVC、AArch64 的 32/64 位混编）以缩小代码密度差距。

**RISC-V 概览**：RISC-V 是模块化的开放 ISA——基础整数集 RV32I / RV64I 仅约 40 条指令，乘除 (M)、浮点 (F/D)、原子 (A)、向量 (V)、压缩 (C) 等按需以扩展字母组合；它保留 32 个通用寄存器与定长 32 位编码，把「简单到可形式化验证」作为设计目标，因而既是教学首选，也已被用于嵌入式与服务器产品。

### 1.4 x86-64 常用指令与两种语法

AT&T 语法（GCC 默认）与 Intel 语法（Intel/MASM/NASM 默认）的差异是读汇编时的第一道门槛：

| 主题 | AT&T | Intel |
|------|------|-------|
| 操作数顺序 | 源在前、目的在后 `movq %rax, %rbx` | 目的在前 `mov rbx, rax` |
| 寄存器前缀 | `%`（`%rax`） | 无（`rax`） |
| 立即数前缀 | `$`（`$42`） | 无（`42`） |
| 内存操作数 | `disp(%base,%index,scale)` | `[base + index*scale + disp]` |
| 宽度后缀 | `movb / movw / movl / movq` | 由操作数/寄存器名推断 |

常用指令（AT&T 写法）：

```asm
movq   %rax, %rbx          # 寄存器传送：rbx = rax
leaq   8(%rdi,%rsi,4), %rax # 计算有效地址而不访存：rax = rdi + rsi*4 + 8
addq   $1, (%rsp)          # 内存操作数：M[rsp] += 1
cmpq   %rbx, %rax          # 计算 rax - rbx 并置标志位（注意 AT&T 顺序）
jl     .Lloop              # 若小于（有符号）则跳转
call   foo                 # 压入返回地址并跳转，同时隐含修改 %rsp
ret                        # 弹出返回地址
```

### 1.5 调用约定：System V AMD64 ABI

调用约定规定「谁来保存寄存器、参数/返回值放哪里、栈如何组织」。Linux/BSD/macOS 的 x86-64 采用 **System V AMD64 ABI**：

- **整型/指针参数依次放入**：`%rdi, %rsi, %rdx, %rcx, %r8, %r9`（浮点参数用 `%xmm0`–`%xmm7`）；超出 6 个的部分从右到左压栈。
- **返回值**：`%rax`（浮点用 `%xmm0`）。
- **被调用者保存 (callee-saved)**：`%rbx, %rbp, %r12–%r15, %rsp`，函数若使用必须先压栈保存、返回前恢复。
- **调用者保存 (caller-saved)**：其余寄存器（含 `%rax, %rcx, %rdx, %rsi, %rdi, %r8–%r11`），调用后内容可能被破坏。
- **栈对齐**：**在 `call` 指令执行之前 `%rsp` 必须是 16 字节的倍数**；由于 `call` 把 8 字节返回地址压栈，**进入被调用函数时 `%rsp ≡ 8 (mod 16)`**。

**对齐推导**：把 `%rsp` 的模 16 余数记作 $r$。进入函数时 $r=8$；每执行一次 `push`（8 字节）$r \leftarrow r-8 \bmod 16$，`sub $k, %rsp` 使 $r \leftarrow r - k \bmod 16$。欲在 `call` 前满足 $r=0$，函数序言中的压栈与 `sub` 之和必须是 16 的倍数（可再加 8 抵消入口的 8）。违反此约束时，被调函数若执行 `movaps` 等要求 16 字节对齐的 SSE 指令，就会触发对齐错误（SIGSEGV）。

---

## 2. 机制、硬件结构与量化分析 (Mechanisms & Metrics)

### 2.1 五级流水线与流水线寄存器

| 级 | 名称 | 主要动作 | 级间寄存器保存 |
|----|------|----------|----------------|
| IF | Instruction Fetch | 按 PC 取指，PC ← PC + 4 | PC、指令字 |
| ID | Instruction Decode | 译码、读寄存器堆、扩展立即数 | 控制信号、操作数、目标寄存器号 |
| EX | Execute | ALU 运算 / 有效地址计算 / 分支条件判断 | 运算结果、写回目标、分支标志 |
| MEM | Memory Access | Load 读数据 / Store 写数据 | 访存结果、写回目标 |
| WB | Write Back | 把结果写回寄存器堆 | （无） |

**流水线寄存器（亦称流水线锁存器）的不可省略性**：它隔离相邻两级，使得级 $k$ 的**组合逻辑延迟**只决定时钟周期，而不是整条指令的总延迟。这正是流水线能提高频率的原因，也是流水线能「重叠执行」的前提：任一时刻每条指令占据不同级、使用不同硬件资源。

### 2.2 时间-空间图：转发与气泡

考虑序列 `add → sub(RAW) → lw → and(load-use) → beq`，设完整转发存在（EX/MEM、MEM/WB 可旁路到 ALU 输入）：

| 指令 | C1 | C2 | C3 | C4 | C5 | C6 | C7 | C8 | C9 | C10 |
|------|----|----|----|----|----|----|----|----|----|-----|
| `add r1, r2, r3` | IF | ID | EX | MEM | WB | | | | | |
| `sub r4, r1, r5` | | IF | ID | EX | MEM | WB | | | | |
| `lw  r6, 0(r7)` | | | IF | ID | EX | MEM | WB | | | |
| `and r8, r6, r9` | | | | IF | ID | stall | EX | MEM | WB | |
| `beq r8, r10, L1` | | | | | IF | IF | ID | EX | MEM | WB |

- `sub` 在 EX 级（C4）需要 `add` 在 EX 末（C3 结束）产出的结果 → **转发通路**（EX/MEM → ALU 输入）直接旁路，**0 停顿**。
- `and` 需要 `lw` 从内存读出的数据，该数据最早在 MEM 末（C6 结束）才出现 → 只能把 `and` 的 EX 推迟到 C7，插入 **1 个气泡**（`stall` 列），同时取指级被冻结（`beq` 在 C5、C6 两次处于 IF）。

**load-use 必须停顿 1 个周期的证明要点**：数据通路中「访存结果」只在 MEM 级末产生，而消费者的 EX 级在时间上必须晚于数据产生时刻，即 $t_{EX}(\text{consumer}) \ge t_{MEM}(\text{producer})+1$；相邻发射时 $t_{EX}(\text{consumer}) = t_{EX}(\text{producer})+1$ 而 $t_{MEM}=t_{EX}+1$，故必须推迟 1 个周期。

### 2.3 三类冒险

| 类型 | 定义 | 典型例子 | 解决手段 |
|------|------|----------|----------|
| 结构冒险 (Structural) | 硬件资源不足导致同一周期争用 | 单端口存储器在 IF 与 MEM 同时访存 | 分离 I-Cache 与 D-Cache、多端口寄存器堆 |
| 数据冒险 (Data) | 指令间数据依赖被流水线破坏 | `add r1` 紧跟 `sub ..., r1` | 转发、停顿/气泡、寄存器重命名 |
| 控制冒险 (Control) | 分支目标/方向未知导致取指不确定 | `beq` 之后的取指 | 分支预测、延迟槽、投机执行 |

数据冒险按依赖方向细分为三类：

- **RAW (Read After Write)**：真依赖（true dependency），无法通过重命名消除，只能转发或停顿。
- **WAR (Write After Read)**：反依赖（anti-dependency），顺序执行时在流水线中也可能因乱序写回而违背 → 用**寄存器重命名**消除。
- **WAW (Write After Write)**：输出依赖（output dependency），同样可被重命名消除（这也是乱序执行必须配 ROB 与重命名的原因）。

### 2.4 转发、分支预测与乱序执行

- **转发 (Forwarding/Bypassing)**：把 EX/MEM 或 MEM/WB 寄存器中的结果直接引到 ALU 的输入多路选择器，消除绝大多数 RAW 停顿；代价是额外的加法器旁路与比较逻辑（EX/MEM 冒险检测单元）。
- **分支预测**：静态策略如「向后跳转预测跳、向前预测不跳 (BTFN)」；动态策略以 **两位饱和计数器** 构成的 BHT 为基本单元，进一步有结合全局历史的 gshare、以多表多历史长度混合的 **TAGE**（现代高性能 CPU 的主流）。
- **BTB 与延迟槽**：**BTB (Branch Target Buffer)** 以分支指令地址索引、缓存上次的跳转目标，使取指级在译码之前就能切换 PC，与方向预测器配合实现「取指不停顿」；**延迟槽 (branch delay slot)** 是早期 RISC（如 MIPS）在 ISA 层暴露惩罚的做法——固定执行分支后的一条指令，由编译器填入有效工作。现代超标量处理器惩罚可达十几周期且延迟槽束缚调度，故弃用延迟槽，改用 BTB + 预测器投机取指。
- **分支代价公式**：$\text{stall per branch} = \text{mispredict rate} \times \text{penalty}$，其中惩罚约等于「取指到分支结果确定」的周期数，流水线越深、发射宽度越大，惩罚越高。
- **乱序执行 (Out-of-Order)**：Tomasulo 算法的现代形态——**寄存器重命名**消除 WAR/WAW，**保留站**做动态调度，**重排序缓冲 (ROB)** 保证按序提交与精确异常。它把「编译期看不见的延迟」（如 Cache 缺失）用动态方式掩盖，这是静态调度无法做到的。

### 2.5 流水线性能公式

设指令数为 $N$、流水线深度为 $k$、每条指令平均停顿为 $s$：

$$T = \frac{N + (k-1) + N\cdot s}{f}, \qquad CPI = \frac{T\cdot f}{N} = 1 + s + \frac{k-1}{N}$$

- $s$ 是**稳态**的每条指令停顿，由数据冒险（load-use、多周期指令）与控制冒险（预测失败）构成。
- $(k-1)/N$ 是**填充与排空**的开销，大 $N$ 时可忽略。
- **加速比与效率**：对 $k$ 级理想流水线，$S = \frac{Nk}{N+k-1} \to k$，效率 $E = S/k \to 1$；一旦 $s>0$，实际加速比 $S = \frac{Nk}{N+(k-1)+Ns} < k$。

### 2.6 超标量、SIMD 与指令级并行

- **超标量 (Superscalar)**：每周期发射 $w$ 条指令（issue width，如 4~8），峰值 $IPC = w$；受**依赖链**限制：若一串指令互相 RAW 依赖，且每条延迟为 $L$ 周期，则无论 $w$ 多大，平均 $IPC \le 1/L$。这就是 Amdahl 式木桶效应在 ILP 上的体现。
- **SIMD**：SSE（128 位 / 4×float）、AVX2（256 位 / 8×float）、AVX-512（512 位 / 16×float）。它提高的是**吞吐**而非**延迟**：一条 `vaddps` 处理 8 个元素，但延迟往往仍有 4 个周期。
- **ILP 的来源**：(1) 指令级并行的硬件挖掘（乱序 + 多发射）；(2) 数据级并行的向量化（SIMD）；(3) 线程级并行（SMT 超线程，填充单线程无法利用的槽位）。

---

## 3. 模拟实现 (Simulation)

下面用 C++ 实现一个**轻量五级流水线时序模型**：假设存在完整转发，仅对 load-use 冒险插入气泡，并按平均惩罚计入分支预测失败，输出每条指令的发射周期与整体 CPI。

```cpp
#include <iostream>
#include <vector>
#include <string>
#include <iomanip>

enum Op { ALU, LOAD, STORE, BRANCH };

struct Instr {
    std::string text;
    Op  op;
    int rd, rs1, rs2;        // 寄存器编号，-1 表示未使用
};

struct Stats {
    int dataStalls;
    int branches;
    double cycles;
    double cpi;
    std::vector<int> issue;   // 每条指令的发射周期
};

// 顺序发射 + 完整转发的时序模型：
//   1) 相邻指令的 RAW 若为 ALU 结果，可由 EX/MEM 旁路，0 停顿；
//   2) 相邻指令的 RAW 若前一条是 LOAD，数据在 MEM 末才就绪，需 1 个气泡；
//   3) 控制冒险按 branches * mispredictRate * penalty 计入平均停顿。
Stats simulate(const std::vector<Instr>& p, double mispredictRate, int penalty) {
    const int n = (int)p.size();
    Stats s{0, 0, 0.0, 0.0, std::vector<int>(n, 0)};

    for (int i = 0; i < n; ++i) {
        int t = (i == 0) ? 1 : s.issue[i - 1] + 1;    // 顺序发射，每周期最多 1 条
        if (i > 0) {
            const Instr &prev = p[i - 1], &cur = p[i];
            bool usesPrev = prev.rd >= 0 && (cur.rs1 == prev.rd || cur.rs2 == prev.rd);
            if (prev.op == LOAD && usesPrev) { ++t; ++s.dataStalls; }  // load-use 气泡
        }
        s.issue[i] = t;
        if (p[i].op == BRANCH) ++s.branches;
    }
    double branchStall = s.branches * mispredictRate * penalty;
    s.cycles = n + 4 + s.dataStalls + branchStall;     // +4 为 IF..WB 的填充与排空
    s.cpi    = s.cycles / n;
    return s;
}

int main(void) {
    std::vector<Instr> prog = {
        {"lw   r1, 0(r2)",  LOAD,    1, 2, -1},
        {"add  r3, r1, r4", ALU,     3, 1,  4},
        {"add  r5, r3, r3", ALU,     5, 3,  3},
        {"sub  r6, r5, r1", ALU,     6, 5,  1},
        {"beq  r6, r0, L",  BRANCH, -1, 6,  0},
        {"sw   4(r2), r6",  STORE,  -1, 2,  6},
    };

    const double kMispredict = 0.20;   // 分支预测失败率
    const int    kPenalty    = 2;      // 失败惩罚（周期）
    Stats s = simulate(prog, kMispredict, kPenalty);

    std::cout << "序号  发射周期  指令\n";
    for (size_t i = 0; i < prog.size(); ++i)
        std::cout << std::setw(2) << i << std::setw(10) << s.issue[i]
                  << "   " << prog[i].text << "\n";

    double branchStall = s.branches * kMispredict * kPenalty;
    std::cout << "动态数据停顿 = " << s.dataStalls << " 周期\n"
              << "分支条数     = " << s.branches
              << "，期望分支停顿 = " << branchStall << " 周期\n"
              << std::fixed << std::setprecision(3)
              << "总周期（含填充/排空）= " << s.cycles << "\n"
              << "CPI（含填充/排空）    = " << s.cpi << "\n"
              << "稳态 CPI = 1 + s_dyn = "
              << 1.0 + (s.dataStalls + branchStall) / prog.size() << "\n";
    return 0;
}
```

> **观察**：样例程序里只有 `add r3, r1, r4` 紧跟在 `lw` 之后需要 1 个气泡；`add r5, r3, r3` 虽依赖前一条，但 ALU 结果可转发，0 停顿。把 `kMispredict` 改为 0 可看到仅剩数据停顿时的 CPI（6 条指令 11 周期，约 1.83）；把首条 `LOAD` 改为 `ALU` 则动态停顿归零。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：冒险标注与最少 `nop` 插入

**题目**：对下列序列（假设完整转发），标出 RAW 冒险并给出插入**最少** `nop` 后的代码；再给出关闭转发时的 `nop` 数。

```text
lw   r1, 0(r2)
add  r3, r1, r4
sub  r5, r3, r6
lw   r7, 8(r2)
beq  r7, r8, L1
add  r9, r7, r10
```

<details>
<summary>Check Solution</summary>

**解析**：

依赖关系：`lw→add`（r1，load-use）、`add→sub`（r3，ALU-ALU）、`lw(r7)→beq`（load-use）、`lw(r7)→add(r9)`（距离 2，可转发）。

- **完整转发**：ALU 结果在 EX 末产生，下一条指令的 EX 正好在其后一拍，故 `add→sub` 免停顿；load 结果在 MEM 末产生，故两条 load-use 各需 1 个 `nop`。最少 `nop` 数 = **2**：

```asm
lw   r1, 0(r2)
nop                     # 等待 r1 从 MEM 写回旁路
add  r3, r1, r4
sub  r5, r3, r6         # 由 EX/MEM 转发，无需 nop
lw   r7, 8(r2)
nop                     # 等待 r7
beq  r7, r8, L1
add  r9, r7, r10        # 与 lw 距离 2，可转发
```

- **关闭转发**：消费者必须在 ID 级读到已写回的值，即 $\text{IF}_{consumer} \ge \text{IF}_{producer} + 3$。逐条推进可得 `lw→add` 2 个、`add→sub` 2 个、`lw→beq` 2 个，共 **6 个** `nop`。转发把 6 降到 2——这就是它值得增加旁路硬件的原因。

</details>

### 例题 2：分支惩罚与流水线深度

**题目**：某五级流水线中分支预测失败率为 20%，预测失败惩罚为 2 个周期。求平均 CPI。若把流水线加深到 10 级，频率提升 1.6 倍而惩罚增至 5 个周期，性能如何变化？

<details>
<summary>Check Solution</summary>

**解析**：

按「每条指令平均因预测失败而损失的周期数」计：

$$CPI = 1 + 0.20 \times 2 = 1.4$$

> 口径说明：若数据是「20% 的**指令**是分支且全部预测失败」，停顿仍是 $0.20\times2 = 0.4$，结论相同；若是「分支占 20% 且分支中 20% 失败」，则为 $1 + 0.20\times0.20\times2 = 1.08$。

加深流水线后：

$$CPI' = 1 + 0.20 \times 5 = 2.0, \qquad \frac{T'}{T} = \frac{CPI' / 1.6f}{CPI / f} = \frac{2.0/1.6}{1.4} \approx 0.893$$

**结论**：频率只涨 1.6 倍，CPI 却从 1.4 恶化到 2.0，整体反而**变慢约 12%**。这说明「深流水线 + 高频率」的收益会被分支惩罚与控制冒险吃掉，除非分支预测器足够准（例如把失败率压到 5% 以下，$CPI' = 1.25$，此时才净赚）。

</details>

### 例题 3：静态调度与动态调度的对比

**题目**：同一个循环体中的依赖链，编译期静态调度（插 `nop` / 指令重排）与硬件动态调度（乱序执行）各能解决什么问题？各有什么代价？

<details>
<summary>Check Solution</summary>

**解析**：

| 维度 | 静态调度（编译器） | 动态调度（硬件乱序） |
|------|---------------------|----------------------|
| 决策时机 | 编译期，已知指令延迟 | 运行期，按实际就绪时间 |
| 能否跨分支调度 | 受基本块边界限制（除非做 trace / 软流水） | 可跨越预测成功的分支投机执行 |
| 能否隐藏访存延迟 | 只能按「假定命中延迟」排布，缺失时无能为力 | 可在等待缺失期间执行无关指令 |
| 额外开销 | 代码尺寸增大（`nop`、展开） | 重命名表、保留站、ROB 的功耗与面积 |
| 硬件复杂度 | 低（对简单/嵌入式核心友好） | 高（现代高性能 x86/ARM 核心的标配） |

**结论**：静态调度把「已知的延迟」写进代码，动态调度把「未知的延迟」交给硬件掩盖。二者不是替代关系——现代处理器两者并用：编译器做循环展开、寄存器分配与 SIMD 向量化以**暴露并行性**，硬件用乱序与分支预测来**利用这些并行性**。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：有效地址与寻址方式

**题目**：x86-64 指令 `movq 16(%rax,%rbx,8), %rcx`，已知 `%rax = 0x7FFF0000`、`%rbx = 5`。求有效地址，并说明该指令的寻址方式与数据流向。

<details>
<summary>Check Solution</summary>

**解析**：

- 寻址方式为 **基址变址带位移**（x86 的 SIB 形式），EA $=$ base $+$ index $\times$ scale $+$ disp。
- EA $= 0\text{x}7FFF0000 + 5 \times 8 + 16 = 0\text{x}7FFF0000 + 0\text{x}28 + 0\text{x}10 = 0\text{x}7FFF0038$。
- AT&T 语法中源在前、目的在后，故数据流向是：从 `EA = 0x7FFF0038` 读取 8 字节（`q` 后缀），写入 `%rcx`。

**延伸**：若 `%rbx` 越界（例如数组下标为负且未做检查），EA 会指向无关内存——这正是数组越界访问（CWE-125/787）在指令层面的形态。

</details>

### 练习 2：栈对齐的推导

**题目**：某 System V AMD64 函数序言为 `push %rbp; mov %rsp, %rbp; sub $24, %rsp`，随后直接 `call bar`。进入 `bar` 时 `%rsp` 是否满足 ABI 要求？若不满足，应如何修改？

<details>
<summary>Check Solution</summary>

**解析**：

- 进入本函数时 `%rsp ≡ 8 (mod 16)`（`call` 压入 8 字节返回地址）。
- `push %rbp`：$8 - 8 = 0$，得 `%rsp ≡ 0 (mod 16)`。
- `sub $24, %rsp`：$0 - 24 \equiv 8 \pmod{16}$。
- `call bar` 再压入 8 字节返回地址：进入 `bar` 时 `%rsp ≡ 0 (mod 16)`，而 ABI 要求是 $8$。**不满足**，`bar` 内若执行 `movaps` 写到 `%rsp` 对齐位置就会触发 `SIGSEGV`。
- **修正**：`sub` 的立即数取 16 的倍数（如 `sub $16, %rsp` 或 `sub $32, %rsp`），因为 `push %rbp` 已经把入口的 $r=8$ 补偿掉了。

</details>

### 练习 3：SIMD 向量化的实际加速比

**题目**：循环 `for (i = 0; i < N; ++i) c[i] = a[i] + b[i];`，数据为 `float`，$N = 2^{24}$。问：AVX2 向量化（8 路 float）的理论计算加速比是多少？若机器内存带宽为 20 GB/s（读写合并计），实测加速比会是多少？据此判断该循环是计算受限还是带宽受限。

<details>
<summary>Check Solution</summary>

**解析**：

- **计算侧**：标量每元素 1 条 `addss`，向量化后 1 条 `vaddps` 处理 8 个元素，理论加速比上限 **8×**。但注意 `load/store` 也需要向量化（`vmovups`），否则会被访存拖住。
- **访存侧**：每处理 1 个元素需要读 `a[i]`、`b[i]` 各 4 字节、写 `c[i]` 4 字节，共 **12 字节**。总数据量 $= 12 \times 2^{24} \approx 201$ MB。
  带宽受限的最小时间 $= \dfrac{201\,\text{MB}}{20\,\text{GB/s}} \approx 10.1\,\text{ms}$。
  作为对照，假设 3 GHz、向量版本每条指令 1 周期：$2^{24}/8 \approx 2.1\times10^{6}$ 次迭代 × 约 4 条指令（两次加载、一次加法、一次存储）$\approx 8.4\times10^{6}$ 条 → 约 $2.8\,\text{ms}$，远小于 10.1 ms。
- **结论**：**带宽受限**。标量版本的 4 条指令/元素共约 $6.7\times10^{7}$ 条指令，按 3 GHz、1 IPC 计约 22 ms；向量化把计算侧压到约 2.8 ms，但访存侧下限恒为 10.1 ms，故端到端只能从约 22 ms 降到约 10.1 ms，**实测加速比约 2× 而不是 8×**。

**方法论**：遇到「多级存储 + 并行计算」的优化，永远先算**计算强度**（FLOP/Byte）与**屋顶线 (Roofline)** 的交点，再决定该优化方向是否值得。

</details>
