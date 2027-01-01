---
title: 性能量化与基准测评 (Performance Quantification)
description: 从时间恒等式归因、CPI 停顿分解、Amdahl 加速比上界到均值方法学与微基准测量陷阱的量化分析
---

# 性能量化与基准测评：把「快」翻译成公式与测量

> **教材化导言**：「快」不是形容词，而是可核算的公式与可复现的测量。本页主线分五步：先**定义性能**（延迟与吞吐的正交区分），再用**时间恒等式** $T_{CPU} = N \times CPI / f$ 把总时间归因到三个可独立优化的因素，接着用 **Amdahl 定律**给出任何优化的加速比上界，然后引入**均值方法学**（算术/几何/调和）说明「整体快多少」取决于聚合口径，最后落到**基准测评的工程实践**：坏基准如何被编译器优化成空转、四大测量陷阱与 perf 工具链。学习目标：① 给定指令频率表与各类停顿，算出加权 CPI、总时间，并评估某项优化的净收益；② 给定可加速占比 $f$ 与局部加速比 $s$，推导整体加速比及其上界，并能反向求解；③ 写出抗死代码消除的微基准，并逐行解读 perf stat 的每个计数器。前置知识：[指令集与流水线](/docs/cs/organization/isa-and-pipeline)（CPI 与停顿的来源）、[存储层次与 Cache](/docs/cs/organization/memory-hierarchy)（AMAT 与缺失代价）。

<KnowledgeCard type="info" title="核心定义">

**性能的双面定义**：**延迟 / 响应时间 (latency / response time)** 是完成单个任务从开始到结束的时间，由单个用户感知；**吞吐率 / 带宽 (throughput / bandwidth)** 是单位时间完成的任务数，由系统整体产出。二者**正交**：流水线提高吞吐但单条指令延迟不变；多核提高吞吐但单个任务延迟可能反而增加（通信与同步开销）。

**CPU 时间恒等式**：

$$T_{CPU} = \frac{N \times CPI}{f} = \frac{N \times (1 + s)}{f}$$

其中 $N$ 为动态指令数（由**编译器与 ISA** 决定）、$CPI$ 为每条指令平均周期数（由**微架构**决定，$1+s$ 中的 $s$ 即停顿项）、$f$ 为时钟频率（由**电路与工艺**决定）。

**相对性能表述规范**：无歧义的表述只有「A 的速度是 B 的 $n$ 倍」，即 $S = T_B / T_A = n$。「A 比 B 快 $p\%$」必须先约定含义：若指**时间缩短** $p\%$（$T_A = (1-p)T_B$），则 $S = 1/(1-p)$；若指**速度提升** $p\%$（$S = 1+p$），则 B 比 A 慢 $p/(1+p)$ 而非 $p$。两种解读的差距可达数十个百分点，性能报告必须先声明口径。

**两条不变量**：

1. **归因不变量**：任何优化最终只能改变 $N$、CPI、$f$ 三者之一（或其组合）。说不出「它动了哪一项」的优化叙事无法被量化验证。
2. **比较不变量**：比较两台机器必须比较**同一工作负载的总执行时间**（或其等价倒数速率）；任何单一指标（频率、IPC、缓存命中率）都可能反转排名——反例见 §4 例题 3。

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 响应时间与吞吐率的正交关系

装配线是最好的第一直觉：一辆车的**制造周期**（延迟）仍是各工序时间之和，但工厂每天下线的车辆数（吞吐）提高了 $k$ 倍——因为 $k$ 辆车同时在产线的不同工位上。计算机里同理：

| 手段 | 单任务延迟 | 吞吐率 | 代价 |
|------|-----------|--------|------|
| 五级流水线（每级 1 ns） | 单条仍 5 ns | $5\times$（1 条/ns） | 冒险处理硬件 |
| 超标量（发射宽度 $w$） | 基本不变 | $\approx w\times$ | 依赖检测、面积功耗 |
| 多核并行（$n$ 核） | 不变（任务不可拆时） | $\le n\times$ | 通信、同步开销 |
| SIMD（8 路向量） | 一条 `vaddps` 延迟不变 | $8\times$（数据级） | 数据需连续对齐 |

**推论**：说「这台机器快」之前必须先回答「快在哪一种语义」。批处理服务器关心吞吐，交互式与实时系统关心延迟（尾延迟如 P99 同样重要），数据库两者都关心。把吞吐优化（并行、向量化）当成延迟优化来汇报，是性能报告中最常见的口径错误之一。

### 1.2 时间恒等式与三因素归因

把 $T_{CPU} = N \times CPI / f$ 的三项分给三个负责者：

| 因素 | 主要负责者 | 典型优化手段 | 典型副作用 |
|------|-----------|--------------|------------|
| $N$（指令数） | 编译器 + ISA | 更好的算法、强度削减（乘法 → 移位加） | 代码可读性、编译时间 |
| $CPI$（每指令周期） | 微架构 | 转发、分支预测、乱序执行、更大 Cache | 面积、功耗、验证成本 |
| $f$（频率） | 电路与工艺 | 更深流水线、更先进工艺节点 | 深流水线恶化分支惩罚 → CPI 上升 |

三项互相牵制是常态：更深的流水线提高 $f$ 但拉长分支失败惩罚使 $CPI$ 上升（见 [指令集与流水线](/docs/cs/organization/isa-and-pipeline) 例题 2）；RISC 的简单指令让 $CPI$ 低但 $N$ 偏大，CISC 的强寻址让 $N$ 小但译码复杂；向量化把 $N$ 压缩到 1/8 但要求数据布局配合（见 [存储层次与 Cache](/docs/cs/organization/memory-hierarchy) 的分块技术）。**因此任何单因素讨论（「频率高就是快」「IPC 高就是好」）都必须回到总时间公式上做乘法闭合**——这就是归因不变量的用法。

### 1.3 elapsed / user / sys 时间的语义

```bash
$ time ./a.out
real    0m2.00s      # elapsed（wall time）：端到端墙钟，含等待 I/O、调度、换页
user    0m12.50s     # 所有线程用户态 CPU 时间的**累加**
sys     0m0.30s      # 所有线程内核态 CPU 时间的累加（系统调用、缺页处理）
```

- **CPU time = user + sys**：这是处理器真正消耗的周期；**elapsed** 是用户等待的墙钟。
- **多核累加的解读陷阱**：上例中 `user + sys = 12.8 s` 却 `real = 2 s`——这不是矛盾，而是程序平均占用了 $12.8 / 2 \approx 6.4$ 个核。把 user 时间当作「程序要跑 12.8 秒」是第一误读；第二个误读是反过来用单核 elapsed 去推算多核并行度。
- **诊断表**：elapsed ≫ CPU time → 瓶颈在等待（磁盘、网络、锁睡眠）；sys 占比高 → 缺页/TLB 抖动或系统调用风暴；user 接近 elapsed × 核数 → 计算已吃满 CPU，优化方向是减少 $N$ 或 $CPI$。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 Amdahl 定律与加速比上界

**推导**：设旧总时间为 $T_{old}$，其中占比 $f$ 的部分可被加速 $s$ 倍，其余 $(1-f)$ 不变。时间分段可加：

$$T_{new} = T_{old}\left[(1-f) + \frac{f}{s}\right], \qquad S_{overall} = \frac{T_{old}}{T_{new}} = \frac{1}{(1-f) + f/s} \xrightarrow{s\to\infty} \frac{1}{1-f}$$

**曲线直觉**（同一行内 $s$ 翻十倍，整体加速比远不到十倍）：

| 可加速占比 $f$ | $s=2$ | $s=10$ | $s=100$ | $s\to\infty$ |
|------|-------|--------|---------|--------------|
| 25% | 1.14 | 1.29 | 1.33 | 1.33 |
| 50% | 1.33 | 1.82 | 1.98 | 2.00 |
| 90% | 1.82 | 5.26 | 9.17 | 10.0 |
| 99% | 1.98 | 9.17 | 50.3 | 100 |

**局部加速与整体加速的换算**：由 $S$ 反解局部需求

$$s = \frac{fS}{1 - (1-f)S}$$

分母为零（如 $f = 0.5$、目标 $S = 2$）意味着无论把该部分加速多少倍都达不到目标——「串行 50% 的程序永远快不过 2 倍」。工程含义：**打平长尾（提高 $f$ 的覆盖面）常常比把热点优化到极致更划算**；补充视角是 Gustafson 观察到的：若问题规模随并行度增长（负载弹性），可加速占比随之变大，前景比固定负载的 Amdahl 悲观上界乐观得多——但那是改了工作负载语义，不是推翻了公式。

### 2.2 均值方法学：算术 / 几何 / 调和

三种均值各有严格的语义，选错口径排名可以翻转：

| 均值 | 公式 | 适用语义 | 误用后果 |
|------|------|----------|----------|
| 算术 | $\bar{t} = \frac{1}{n}\sum t_i$ | 固定负载、关心**总时间**（各程序跑固定次数） | 用在「比值」上会产生基线依赖 |
| 几何 | $\bar{t} = \left(\prod t_i\right)^{1/n}$ | 程序**等权**、关心**相对倍数**、要求与基线选择无关 | 对绝对时长不敏感，掩盖「长程序拖垮总时间」 |
| 调和 | $\bar{t} = n \Big/ \sum \frac{1}{t_i}$ | **平均速率**：权重与各段工作量成正比 | 用算术平均速度会系统性高估 |

- **调和均值的经典场景**：三段各 1 英里的路，速度 30 / 60 / 90 mph，平均速度是 $3 / (1/30 + 1/60 + 1/90) \approx 49.1$ mph，而非算术的 60 mph——总距离除以总时间天然是调和形式。
- **SPEC 用几何均值的原因**：① **跨程序等权**——无论基准程序绝对时长差异多大，每个程序的「快慢倍数」对总分贡献等权；② **可乘性（基线无关）**：$\mathrm{GM}(A_i/B_i) = \mathrm{GM}(A)/\mathrm{GM}(B)$，即用哪台机器做归一化基线，机器间的倍数关系都不变；而算术均值对归一化比值求平均，换一个基线就可能翻转排名；③ 总分是「倍数的 $n$ 次方根」，与「整体快几倍」的自然语言一致。

### 2.3 微基准的四大陷阱

1. **死代码消除 (DCE)**：结果未被消费的循环在 `-O2` 下被整段删除，测得 0 ns——测量的是编译器优化器的智商，不是硬件（§3.1）。
2. **时钟分辨率不足**：被测代码只有几百纳秒，而计时器粒度是毫秒级，读数取整后归零。解法：内部重复放大到分辨率之上，再除以重复次数（§3.2 的 `INNER`）。
3. **缓存与分支预测器预热**：第一次迭代全 miss（冷启动），稳态行为不同。只测一次得到的是缺失惩罚；只测热态则掩盖了冷启动成本。正确做法：明确声明口径，稳态测量先 warmup 丢弃，冷态测量要显式刷缓存。
4. **测量抖动与次数统计**：睿频与温度、后台进程、页错误、核迁移都会污染单次样本。应多次运行并报告统计量：**中位数**抗离群值、**最小值**代表「无扰动潜力上界」、平均值会被离群值拉偏；单次样本没有任何统计意义。

### 2.4 测量工具链

```bash
# 1. 粗粒度三段时间：elapsed / user / sys（毫秒级，端到端口径）
time ./a.out

# 2. 硬件计数器整体验证：实测 IPC、缺失率、分支预测失败率
perf stat -e task-clock,cycles,instructions,branches,branch-misses,cache-references,cache-misses ./a.out

# 3. 采样热点归因：时间花在哪些函数（on-CPU 采样，-g 附带调用栈）
perf record -g ./a.out && perf report
```

| 问题 | 工具 | 口径与局限 |
|------|------|-----------|
| 总时间多少、并行度多少 | `time` | 毫秒级粒度，只适合端到端粗判 |
| IPC / 缺失率 / 失败率是多少，我的 CPI 模型对不对 | `perf stat` | 整个进程的计数器总量，开销极低 |
| 时间花在哪个函数 | `perf record` | 周期采样按 PC 聚合；极短函数与 off-CPU 等待（锁睡眠、磁盘）会被漏看 |
| 某一小段代码到底几纳秒 | 自写计时（rdtsc / chrono） | 微基准，必须防 §2.3 的四大陷阱 |

`perf stat` 读的是性能监视单元 (PMU) 的**硬件计数器**，不插桩、不改变被测行为，是验证理论模型（如「CPI 应该是 1.4」）的第一手段；`perf record` 是采样法，适合热点归因而非精确计时——两种工具回答不同的问题，不可互相替代。

---

## 3. 代码实现 (Implementation)

### 3.1 一个会被优化成空转的坏基准

```c
/* bench_bad.c —— 坏基准：-O2 下整个循环被删除 */
#include <stdio.h>
#include <stdint.h>
#include <time.h>

static int64_t now_ns(void) {                  /* 纳秒级墙钟（CLOCK_MONOTONIC 不受校时影响） */
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000L + ts.tv_nsec;
}

__attribute__((noinline))                     /* 防止内核被内联后与调用点一起被整体优化 */
static double kernel(double x, int n) {        /* 内核：一条浮点乘法依赖链 */
    for (int i = 0; i < n; ++i)
        x = x * 1.0000001;                    /* 结果从未写入任何可观察位置 */
    return x;
}

int main(void) {
    int64_t t0 = now_ns();
    kernel(1.0, 100000000);                    /* 返回值被丢弃——致命设计 */
    printf("elapsed = %lld ms\n",
           (long long)((now_ns() - t0) / 1000000));
    return 0;
}
```

```text
$ gcc -O2 bench_bad.c && ./a.out
elapsed = 0 ms        # 循环被整体删除：只测到一次 printf 的空转
$ gcc -O0 bench_bad.c && ./a.out
elapsed = 312 ms      # 循环保留，但测的是「不优化的翻译速度」，同样不代表硬件能力
```

两种结果都不可信。**正确写法的三要素**：① 内核 `noinline` 且返回值被**消费**；② 用 `volatile` 汇聚结果（volatile 写不可被合并或删除）；③ 用内联汇编屏障 `DoNotOptimize` 切断「结果未使用」的推导链（Google Benchmark 同思路）：

```c
volatile double g_sink;                        /* volatile 汇：写入是可观察副作用 */

static inline void DoNotOptimize(const double *p) {  /* 编译器无法分析的屏障 */
    __asm__ __volatile__("" :: "r"(p) : "memory");
}

/* 调用处： */
double r = kernel(1.0, 100000000);
DoNotOptimize(&r);                            /* 阻断 DCE：r 必须真的算出来 */
g_sink = r;                                   /* 双保险：写入 volatile 汇 */
```

### 3.2 多次重复、取中位数的计时模板

把 §2.3 的对策全部落实：内部重复放大（分辨率）、warmup（预热）、多次采样取中位数与最小值（抖动）、volatile 汇（DCE）：

```c
/* timing.c —— gcc -O2 timing.c && ./a.out（Linux, GCC/Clang） */
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define RUNS  21     /* 奇数次采样：中位数正好落在真实样本上 */
#define INNER 16     /* 每次采样内部重复：把被测代码放大到计时器分辨率之上 */

static int64_t now_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000000000L + ts.tv_nsec;
}

static int cmp_i64(const void *a, const void *b) {
    int64_t x = *(const int64_t *)a, y = *(const int64_t *)b;
    return (x > y) - (x < y);
}

volatile double g_sink;
__attribute__((noinline)) static double kernel(double x, int n) {
    for (int i = 0; i < n; ++i)
        x = x * 1.0000001;
    return x;
}

int main(void) {
    static int64_t samples[RUNS];
    kernel(1.0, 1000);                        /* warmup：填充指令 Cache 与分支预测器，丢弃 */

    for (int r = 0; r < RUNS; ++r) {
        int64_t t0 = now_ns();
        double acc = 0.0;
        for (int k = 0; k < INNER; ++k)
            acc += kernel(1.0, 1000000);      /* 16 × 1e6 次迭代 ≈ 数毫秒，远超计时粒度 */
        g_sink = acc;                         /* 消费结果，防死代码消除 */
        samples[r] = now_ns() - t0;
    }

    qsort(samples, RUNS, sizeof samples[0], cmp_i64);
    printf("median = %.3f ms, min = %.3f ms  (per kernel call)\n",
           (double)samples[RUNS / 2] / 1e6 / INNER,
           (double)samples[0] / 1e6 / INNER);
    return 0;
}
```

> **rdtsc 说明**：需要周期级精度时可用 `__rdtsc()`（x86 的时间戳计数器）替代 chrono，但必须确认 CPU 具备恒定 TSC (invariant TSC) 才能换算成时间，且跨核迁移时 TSC 读数可能不一致——一般微基准用 `CLOCK_MONOTONIC` 已足够（纳秒级），先量化再上 rdtsc。

### 3.3 perf stat 输出逐行注解表

```text
$ perf stat -e task-clock,context-switches,cycles,instructions,branches,branch-misses,cache-references,cache-misses ./a.out
 Performance counter stats for './a.out':

       232.51 msec task-clock:u          #    0.99 CPUs utilized
               4      context-switches    #    0.017 K/sec
        68214393      cycles:u            #    2.940 GHz
        99337554      instructions:u      #    1.46 insn per cycle
         4521990      branches:u          #   19.505 M/sec
           16834      branch-misses:u      #    0.37% of all branches
        1234567      cache-references:u
           45678      cache-misses        #    3.696% of all cache refs

       0.234 seconds time elapsed
```

| 计数器 | 含义 | 解读与行动 |
|--------|------|------------|
| `task-clock` | 占用的 CPU 时间（含并行累加）；`0.99 CPUs utilized` 表示基本单线程 | 利用率 ×（核数）≈ 平均并行度 |
| `context-switches` | 上下文切换次数 | 异常高 → 有 I/O 阻塞或锁让出，elapsed 将大于 CPU time |
| `cycles` | 总周期数；`#` 后给出等效频率 | 频率低于标称 → 睿频/功耗限制在拖累测量 |
| `instructions` / 每周期比 | 总指令数与实测 **IPC**（= 1/CPI） | IPC ≈ 1.46 → 每条指令平均 0.69 停顿周期，可对照理论模型 |
| `branches` / `branch-misses` | 分支总数 / 预测失败数；0.37% 即失败率 | 失败率 × 惩罚 = 每分支停顿（对照 [指令集与流水线](/docs/cs/organization/isa-and-pipeline) §2.4 公式） |
| `cache-references` / `cache-misses` | 末级缓存访问与缺失；3.7% 为缺失率 | 缺失率高 → 用分块/换遍历顺序改善（见 [存储层次与 Cache](/docs/cs/organization/memory-hierarchy)） |
| `seconds time elapsed` | 墙钟时间 | 与 task-clock 相除可得平均并行度 |

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：加权 CPI、总时间与分支预测优化的净收益

**题目**：某程序在 3 GHz 机器上执行 $1.2\times10^{9}$ 条指令，指令构成与各类周期数（含停顿）如下：ALU 40%（1 周期）、Load 25%（2 周期，含 load-use 停顿）、Store 10%（1 周期）、分支 20%（失败率 15%，失败惩罚 3 周期）、乘法 5%（3 周期）。求加权 CPI 与总 CPU 时间；若分支预测改进使失败率降到 5%，净收益多少？该优化最多能带来多大加速比？

<details>
<summary>Check Solution</summary>

**解析**：

分支的平均周期数 $= 1 + 0.15 \times 3 = 1.45$。加权求和：

$$CPI = 0.40{\times}1 + 0.25{\times}2 + 0.10{\times}1 + 0.20{\times}1.45 + 0.05{\times}3 = 1.44$$

$$T_{CPU} = \frac{1.2\times10^{9} \times 1.44}{3\times10^{9}} = 0.576\ \text{s}$$

失败率降到 5% 后分支周期数 $= 1 + 0.05\times3 = 1.15$，$CPI' = 1.44 - 0.20\times(1.45-1.15) = 1.38$：

$$S = \frac{1.44}{1.38} \approx 1.043 \quad (\text{快约} 4.3\%)$$

**上界**：即使失败率降到 0，分支贡献也只能从 0.29 降到 0.20，$CPI_{min} = 1.35$，$S_{max} = 1.44/1.35 \approx 1.067$。用 Amdahl 验证：分支停顿占总时间的 $\frac{0.09}{1.44} = 6.25\%$，$1/(1-0.0625) = 1.0667$，一致。**教训**：分支只占指令的 20%、其停顿只占总 CPI 的 6.25%，预测器做得再神也封顶 6.7%——先把占比算清楚，再决定优化预算花在哪。

</details>

### 例题 2：Amdahl 双向题

**题目**：(a) 某优化可对程序的 40% 部分加速 10 倍，整体加速比是多少？(b) 反向：程序有 75% 可被并行化，欲使整体达到 2 倍加速，该部分需要加速多少倍？若可并行部分只有 50%、40%，还能达到 2 倍吗？

<details>
<summary>Check Solution</summary>

**解析**：

(a) 代入公式：

$$S_{overall} = \frac{1}{0.6 + 0.4/10} = \frac{1}{0.64} = 1.5625 \quad (\text{快} 56.25\%)$$

局部 10 倍只换来整体 1.56 倍——40% 的占比把上界锁死在 $1/0.6 \approx 1.67$。

(b) 反解 $s = \dfrac{fS}{1-(1-f)S}$：

- $f = 0.75$：$s = \dfrac{0.75\times2}{1 - 0.25\times2} = \dfrac{1.5}{0.5} = 3$——把 75% 的部分加速 3 倍即可，4 核并行绰绰有余。
- $f = 0.50$：分母 $= 1 - 0.5\times2 = 0$，$s \to \infty$——**数学上不可达**：串行一半的程序永远快不过 2 倍。
- $f = 0.40$：分母 $= 1 - 0.6\times2 = -0.2 < 0$，无解（需要「负的执行时间」）。

**教训**：先算 $(1-f) \times S_{target}$ 是否 $\ge$ … 更实用地：目标加速比超过 $1/(1-f)$ 即宣告无望，应把预算转去扩大 $f$（把串行部分并行化）或压缩串行占比。

</details>

### 例题 3：几何均值 vs 算术均值——排名随口径翻转

**题目**：两个基准程序 P1、P2 在机器 A、B 上的执行时间分别为 A: (10 s, 100 s)、B: (1 s, 500 s)。分别用算术均值与几何均值比较两台机器，说明排名为何翻转，以及 SPEC 为什么选择几何均值。

<details>
<summary>Check Solution</summary>

**解析**：

- **算术均值（总时间口径）**：$\bar{T}_A = 55$ s，$\bar{T}_B = 251$ s → 总时间 A = 110 s，B = 501 s，**A 快 4.55 倍**。长程序 P2 的 500 s 主导了求和——算术均值对「绝对时长的大项」敏感。
- **几何均值（等权比值口径）**：$\mathrm{GM}_A = \sqrt{10\times100} = 31.6$ s，$\mathrm{GM}_B = \sqrt{1\times500} = 22.4$ s → **B 快 $\mathrm{GM}_A/\mathrm{GM}_B = \sqrt{2} \approx 1.41$ 倍**。逐程序看：P1 上 B 快 10 倍、P2 上 A 快 5 倍，比值乘积 $\frac{10}{1} \times \frac{500}{100}$… 换向：B 的时间比值优势 $10 \times \frac{1}{5}$，开方得 $\sqrt{2}$ 归 B。
- **为何翻转**：两种均值回答的是不同问题。「若负载就是两程序各跑一次，总时间多少」→ 算术/总和，A 完胜（P2 权重大）；「若两程序重要性相同、问整体上谁快几倍」→ 几何，B 胜（P1 上的 10 倍优势乘积压过 P2 上的 5 倍劣势）。
- **SPEC 用几何均值**：① 程序等权，不被基准时长绑架；② 可乘性 $\mathrm{GM}(A_i/B_i) = \mathrm{GM}(A)/\mathrm{GM}(B)$，与归一化基线无关——用算术均值对「相对基线的比值」求平均，换个基线排名就可能翻转；③ 总分是倍数的 $n$ 次方根，与「快几倍」的表述一致。

**教训**：报告聚合分之前必须声明工作负载语义（次数固定 → 总时间；重要性等权 → 几何均值），否则任何「整体分」都可被口径选择操纵。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：「快 30%」的表述换算

**题目**：A 比 B 快 30%。请分别按两种常见解读计算「B 比 A 慢百分之多少」，并说明为什么性能报告应改用倍数表述。

<details>
<summary>Check Solution</summary>

**解析**：

- 解读一「时间缩短 30%」：$T_A = 0.7\,T_B$，$S = 1/0.7 \approx 1.43$。B 比 A 慢 $\frac{T_B - T_A}{T_A} = \frac{0.3}{0.7} \approx 42.9\%$。
- 解读二「速度提升 30%」：$S = 1.3$，$T_A = T_B / 1.3 \approx 0.769\,T_B$。B 比 A 慢 $1 - \frac{1}{1.3} \approx 23.1\%$。
- 同一句「快 30%」，反推的「慢」在 23% 与 43% 之间摇摆——差了近一倍。**规范表述**：「A 的速度是 B 的 $n$ 倍」（$S = n$）或直接给出 $T_A/T_B$，先声明口径再给数字。

</details>

### 练习 2：诊断「基准显示 0 ms」

**题目**：你的微基准输出 0 ms。给出至少五个可能原因的清单，并写出对应的验证与修复动作。

<details>
<summary>Check Solution</summary>

**解析**：

| 原因 | 验证 | 修复 |
|------|------|------|
| 死代码消除：结果未消费，循环被删 | `gcc -S` 看汇编里内核循环是否消失 | volatile 汇 + `DoNotOptimize` 屏障（§3.1） |
| 常量折叠：输入全是编译期常量，答案被直接算出 | 汇编中只有 `mov $常数` | 输入经 `volatile` 或命令行运行时读入 |
| 时钟分辨率不足：被测段 < 计时器粒度 | 输出恒为 0 或 10 的整数倍 | 内部重复 `INNER` 次放大再除回（§3.2） |
| 单位错误：纳秒当毫秒打印 | 数值小得离谱却「自洽」 | 统一用 now_ns() 并显式除以 $10^{6}$ |
| 计时区间放错：包住的是空转/printf 之外的部分 | 在内核前后各打一个时间戳核对 | 区间精确包住 kernel 调用 |

首行动作：`gcc -S -O2` 读汇编——若内核循环根本不存在，其余诊断都是白费。

</details>

### 练习 3：多核 Amdahl 扩展（含通信开销）

**题目**：某程序 90% 可并行、10% 串行。用 $n$ 个核并行执行时产生线性通信/同步开销 $c(n) = 0.005(n-1)$（占总时间比例）。写出加速比 $S(n)$，计算 $n = 8, 16, 32$ 的值，并求最优核数与峰值加速比。

<details>
<summary>Check Solution</summary>

**解析**：

$$S(n) = \frac{1}{0.1 + \dfrac{0.9}{n} + 0.005(n-1)}$$

- $S(8) = 1 / (0.1 + 0.1125 + 0.035) = 1/0.2475 \approx 4.04$
- $S(16) = 1 / (0.1 + 0.05625 + 0.075) = 1/0.23125 \approx 4.33$
- $S(32) = 1 / (0.1 + 0.028 + 0.155) \approx 3.53$ —— 加核反而变慢

最优核数对 $0.9/n + 0.005n$ 求极值：$n^{*} = \sqrt{0.9/0.005} \approx 13.4$，$S \approx 4.36$。结论：通信项使扩展曲线**非单调**，存在收益峰值；纯 Amdahl（无 $c$ 项）时 $S \to 10$，但每核 0.5% 的开销就把天花板砸到 4.4 附近——多核扩展性测量的核心就是把这项开销测出来。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- **恒等式三因素的纵深**：$N$ 与编译器、数据宽度与类型选择的关系见 [数据表示与运算](/docs/cs/organization/data-representation)；$CPI$ 的停顿来源（三类冒险、转发与分支惩罚）见 [指令集与流水线](/docs/cs/organization/isa-and-pipeline)；访存停顿与 AMAT 的量化见 [存储层次与 Cache](/docs/cs/organization/memory-hierarchy)——三页中的所有优化最终都要回到本页的总时间公式上闭合。
- **elapsed 与 CPU time 的差值是操作系统课题**：调度延迟、缺页与 I/O 等待的机制见 [操作系统原理](/docs/cs/os/index)。
- **量化方法学跨语言通用**：脚本语言的采样剖析与热点归因是同一套思想的落地，见 [Python](/docs/cs/python/index) 模块；计算机学科全景见 [计算机科学导览](/docs/cs/index)。
- **纯文本延伸关键词**（本站暂无专页）：屋顶线模型 (Roofline)、SPEC CPU 基准套件、Google Benchmark、Gustafson 定律、P99 尾延迟。
