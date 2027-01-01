---
title: 并行与高性能计算：模型、同步与可测量性能
description: 从并行模型、工作量—跨度分析与 Roofline 模型出发，深入同步与内存一致性、OpenMP/MPI/GPU 编程、可扩展性定律与可信性能评测。
---

# 并行与高性能计算：模型、同步与可测量性能

> **教材化导言**：并行计算把工作分配给多个执行单元，但「更多核心」不自动等于「更快」。一个并行程序的实测时间通常由四部分构成：有效计算时间、负载不均、同步与通信，以及访存与数据搬运。先有**工作量—跨度模型**与**访存屋顶线 (Roofline)** 给出上界，再用**同步原语与内存模型**保证正确性，最后用**可复现的基准与剖析**验证收益，才构成完整的性能工程闭环。本页聚焦吞吐型计算、数据并行与性能评估；操作系统的线程与调度见[进程与线程](/docs/cs/os/processes-threads)和[处理器调度](/docs/cs/os/cpu-scheduling)，共享内存同步与死锁见[同步与死锁](/docs/cs/os/synchronization)，Python 层并发与 GIL 见[并发与性能工程](/docs/cs/python/concurrency-and-performance)，分布式系统的一致性协议见[分布式系统](/docs/cs/distributed/index)。学习目标：(1) 能用工作量 $W$、跨度 $D$ 与加速比公式分析并行算法上界；(2) 能解释 Amdahl 与 Gustafson 定律的适用场景差异；(3) 能识别伪共享、数据竞争、负载不均与访存瓶颈；(4) 能设计符合实验纪律的并行性能基准。

<KnowledgeCard type="info" title="核心定义">

**并行 (Parallelism)**：多个执行单元在同一时刻执行不同工作，目标是提高吞吐或缩短墙钟时间 (Wall-clock Time)。**并发 (Concurrency)** 更强调多个任务在时间上重叠地推进（可交替执行），不一定同时运行。并发是结构，并行是同时执行的物理能力。

**工作量 $W$**：完成计算所需的总操作数（或串行执行时间）。**跨度/关键路径 $D$** (Span / Critical Path)：依赖图中最长路径的长度，表示用无限多个执行单元也无法突破的最短时间下界。

**加速比 (Speedup)**：$S_p = T_1 / T_p$，其中 $T_1$ 是同一问题在单处理器上的时间，$T_p$ 是使用 $p$ 个处理单元的时间。**效率 (Efficiency)**：$E_p = S_p / p$，理想线性加速时 $E_p = 1$。

**强扩展 (Strong Scaling)**：固定问题规模，增加处理器数量，观察运行时间如何下降。**弱扩展 (Weak Scaling)**：随处理器数量增加，按比例增大问题规模，观察每个处理器的效率能否保持。

**屋顶线模型 (Roofline Model)**：以算术强度 $AI = \text{FLOPs} / \text{DRAM 流量（字节）}$ 为横轴，性能上界为
$$
P \le \min\bigl(P_{\text{peak}},\ BW \cdot AI\bigr)
$$
其中 $P_{\text{peak}}$ 是峰值浮点性能，$BW$ 是可持续内存带宽。交点 $AI_{\text{ridge}} = P_{\text{peak}} / BW$ 称为拐点。

</KnowledgeCard>

---

## 1. 并行模型与工作量—跨度分析

### 1.1 四类常见并行模型

| 模型 | 通信方式 | 典型实现 | 优势 | 主要代价 |
|------|----------|----------|------|----------|
| 共享内存 | 共同地址空间读写 | pthread、OpenMP、C++ 线程 | 编程直观、细粒度共享 | 数据竞争、缓存一致性、伪共享 |
| 消息传递 | 显式发送/接收消息 | MPI、RPC、actor | 可跨节点扩展、无共享状态 | 序列化、网络延迟、编程复杂度 |
| 数据并行 / SIMD | 一条指令处理多数据 | CPU 向量指令、CUDA warp | 硬件效率高、规则数据表现好 | 分支发散、数据布局与对齐要求 |
| 任务图 / DAG | 任务依赖调度 | OpenMP tasks、TBB、work stealing | 表达不规则并行、动态负载均衡 | 调度开销、依赖管理 |

这些模型不是互斥的：一个 MPI 程序内部可以用 OpenMP 共享内存并行（混合编程），GPU 程序既包含大规模数据并行，也用共享内存与屏障协作。选择模型的关键是看**数据共享模式、通信成本与问题结构**，而不是追求某种「最先进」的 API。

### 1.2 工作量、跨度与 Brent 定理

将并行计算表示成 DAG：每个节点是一次操作，边表示依赖。定义：

- $W$：节点总数（总工作量）；串行执行时间可视为 $T_1 = W$；
- $D$：DAG 最长路径的节点数（跨度）；无限多处理器时的时间下界为 $T_\infty = D$；
- **并行度 (Parallelism)**：$W / D$，表示平均可同时执行的操作数。

对 $p$ 个处理单元，任何调度都满足下界：

$$T_p \ge \max\left(\frac{W}{p},\ D\right)$$

而 Brent 定理给出贪心调度的上界：

$$T_p \le \frac{W}{p} + D$$

因此当 $p \le W/D$ 时，工作量下界占主导；当 $p$ 超过 $W/D$ 后，关键路径成为瓶颈，继续加核收益递减。

**例：并行归约求和**。对 $n$ 个元素求和，串行需要 $W = n - 1$ 次加法；用二叉树归约，跨度 $D = \lceil \log_2 n \rceil$。当 $n = 2^{20}$ 时 $D = 20$，并行度约为 $W/D \approx 5.2 \times 10^4$。即使拥有大量线程，加法树依赖链也决定了最短可能时间为 $O(\log n)$，且每层都要同步或通信。

### 1.3 访存层次与 Roofline 模型

现代处理器算力增长快于内存带宽增长，很多并行程序并非「算得慢」，而是「等数据」。分析性能时应先判断程序受限于计算还是访存：

```text
性能
  ▲            ┌──────── 峰值算力天花板 P_peak
  │           /
  │          /  访存带宽斜线 BW × AI
  │         /
  │        /  ← 拐点 AI_ridge = P_peak / BW
  │       /
  │──────┘
  └────────────────────────────► 算术强度 AI (FLOPs/Byte)
      访存受限区        计算受限区
```

对给定内核，计算其从主存搬运的字节数与浮点操作数：

- **SAXPY**（$y_i = a x_i + y_i$，双精度）：每元素 2 FLOPs，读取 $x_i$、读取并写回 $y_i$ 共 24 字节，$AI \approx 2/24 \approx 0.083$ FLOPs/Byte，典型为访存受限；
- **点积**：每元素 2 FLOPs，读取两个双精度数 16 字节，$AI \approx 0.125$ FLOPs/Byte，同样访存受限；
- **朴素矩阵乘法**（$n \times n$ 双精度）：$2n^3$ FLOPs，若不考虑缓存复用而按流式读取三个矩阵，DRAM 流量约 $3n^2 \times 8$ 字节，$AI \approx n/12$；$n=1024$ 时约 85 FLOPs/Byte。若使用分块 (Tiling) 提高缓存复用，有效 DRAM 流量下降，算术强度还会提高，逐步接近计算受限区。

需要注意：Roofline 中的 $AI$ 应按**实际 DRAM 流量**计算，而不是按算法名义操作数计算；缓存命中、数据复用与分块策略都会改变它。提升性能有两条路线：**减少字节搬运**（数据布局、缓存分块、融合内核）或**提高计算吞吐**（向量化、指令级并行、利用专用单元）。

---

## 2. 可扩展性定律与效率分析

### 2.1 Amdahl 定律：固定问题的强扩展上限

设程序中可并行部分占串行执行时间的比例为 $f$（$0 \le f \le 1$），其余 $1-f$ 必须串行执行。使用 $p$ 个处理单元后，忽略额外开销，并行时间为：

$$T_p = (1-f)T_1 + \frac{f T_1}{p}$$

因此加速比为：

$$S_p = \frac{T_1}{T_p} = \frac{1}{(1-f) + f/p}$$

当 $p \to \infty$ 时 $S_\infty = 1/(1-f)$：串行部分是强扩展的硬上限。例如 $f = 0.9$ 时无论多少核，加速比都不超过 10；$f = 0.95$ 时上限为 20。

下表给出 $f = 0.95$ 时的理论强扩展值（忽略同步与访存竞争）：

| 处理单元数 $p$ | 加速比 $S_p$ | 效率 $E_p = S_p/p$ |
|---------------:|-------------:|-------------------:|
| 1 | 1.000 | 100.0% |
| 2 | 1.905 | 95.2% |
| 4 | 3.478 | 87.0% |
| 8 | 5.926 | 74.1% |
| 16 | 9.143 | 57.1% |
| 64 | 15.422 | 24.1% |

### 2.2 Gustafson 定律：随规模增长的弱扩展

实际高性能计算常通过增加问题规模来利用更多处理器（例如更大网格、更长模拟时间）。此时串行部分通常不随问题规模同比例增长。若在 $p$ 个处理器上测得可并行部分占总执行时间的比例为 $a$，则把该并行程序放回单处理器所需时间约为 $(1-a) + a p$，定义**缩放加速比**：

$$S_{\text{scaled}}(p) = (1-a) + a p = p - (1-a)(p-1)$$

例如 $p = 64$、$a = 0.95$ 时，缩放加速比约为 $0.05 + 0.95 \times 64 = 60.85$，远高于 Amdahl 在同一 $f=0.95$ 下的 15.42。二者并不矛盾：

- **Amdahl** 固定问题规模，回答「同样的任务加核能快多少」；
- **Gustafson** 固定每核工作量或允许问题规模随核数增长，回答「更大规模的问题能否在可接受时间内完成」。

### 2.3 效率、Karp–Flatt 指标与扩展性瓶颈

效率 $E_p = S_p / p$ 随 $p$ 下降，可能来自：

1. **串行部分**：Amdahl 效应；
2. **同步与通信**：屏障等待、消息延迟与带宽；
3. **负载不均**：最慢执行单元决定屏障结束时间；
4. **访存竞争**：多核共享内存带宽与缓存容量，实际带宽随核数变化；
5. **调度开销**：线程创建、任务窃取、上下文切换。

**Karp–Flatt 指标**用于从实测加速比估计固定开销的相对大小：

$$e = \frac{1/S_p - 1/p}{1 - 1/p}$$

理想线性加速时 $e = 0$；$e$ 接近 1 表示串行开销或扩展瓶颈明显。使用时应结合不同 $p$ 的测量与剖析，避免只凭一个点下结论。

---

## 3. 同步、内存一致性与正确性

### 3.1 数据竞争与内存模型

当两个线程访问同一内存位置，至少有一个是写操作，且二者之间没有明确的同步顺序（happens-before 关系）时，就存在**数据竞争 (Data Race)**。在 C/C++ 中，数据竞争是未定义行为 (UB)，不能依赖「看起来没问题」的结果，也不能通过 `volatile` 修复并发同步。

常见同步原语：

| 原语 | 语义 | 适用场景 | 注意点 |
|------|------|----------|--------|
| 互斥锁 `mutex` | 同一时刻至多一个线程进入临界区 | 保护共享不变量 | 锁粒度过粗降低并行度；防止死锁与优先级反转 |
| 自旋锁 / `atomic_flag` | 忙等获取锁 | 临界区极短、线程数少 | 占 CPU；持锁睡眠或长临界区会浪费 |
| 条件变量 | 等待条件成立并释放锁 | 生产者—消费者 | 必须循环检查谓词，防虚假唤醒 |
| 屏障 `barrier` | 所有参与者到达后继续 | 分阶段算法 | 最慢参与者拖慢全体；不适合高频细粒度 |
| 原子操作 | 不可分割的读改写与内存序 | 计数器、无锁队列 | 内存序选择与 ABA 问题 |

C++ 提供 `memory_order_relaxed`、`acquire/release`、`seq_cst` 等内存序。弱内存序平台允许编译器和硬件重排普通读写；跨线程发布数据时应使用 `release` 写与 `acquire` 读建立 happens-before：

```cpp
#include <atomic>
#include <iostream>
#include <thread>
#include <vector>

std::vector<int> data;
std::atomic<bool> ready{false};

void producer() {
    data = {1, 2, 3, 4};                    // 普通写
    ready.store(true, std::memory_order_release);  // 发布
}

void consumer() {
    while (!ready.load(std::memory_order_acquire)) {  // 获取
        /* 等待 */
    }
    // 由于 acquire 与 release 同步，这里能安全读取 data
    std::cout << data.size() << '\n';
}

int main() {
    std::thread p(producer), c(consumer);
    p.join();
    c.join();
}
```

如果 `data` 的写入与 `ready` 的置位没有同步，消费者可能读到旧数据甚至观察到部分写入；`volatile` 不提供跨线程同步语义。

### 3.2 伪共享 (False Sharing)

CPU 缓存以缓存行 (通常 64 字节) 为单位在核之间维护一致性。若两个线程频繁写入**位于同一缓存行但彼此独立**的变量，缓存行会在核间反复失效与转发，导致严重性能下降，这就是伪共享。

```cpp
#include <atomic>
#include <cstdint>
#include <thread>

struct Packed {
    std::atomic<std::int64_t> a{0};
    std::atomic<std::int64_t> b{0};  // 很可能与 a 位于同一缓存行
};

struct Padded {
    alignas(64) std::atomic<std::int64_t> a{0};
    alignas(64) std::atomic<std::int64_t> b{0};  // 各自独占缓存行
};

template <typename Counter>
void hammer(Counter& c) {
    std::thread t1([&] {
        for (int i = 0; i < 5'000'000; ++i)
            c.a.fetch_add(1, std::memory_order_relaxed);
    });
    std::thread t2([&] {
        for (int i = 0; i < 5'000'000; ++i)
            c.b.fetch_add(1, std::memory_order_relaxed);
    });
    t1.join();
    t2.join();
}

// 在支持的平台上，Padded 版本通常显著快于 Packed 版本；具体差距需实测
```

修复思路包括：把高频写的独立变量放到不同缓存行（`alignas(64)` 或填充字节）、让每个线程维护局部累加器最后再合并、或重构数据布局避免跨线程共享同一缓存行。注意缓存行大小因架构而异，应以目标平台为准。

### 3.3 并行归约的正确写法

朴素共享累加存在数据竞争：

```cpp
// 错误：多个线程同时对 total 执行非原子读改写
long long total = 0;
#pragma omp parallel for
for (long long i = 0; i < n; ++i) {
    total += a[i];
}
```

正确写法可以使用 OpenMP 的 `reduction` 子句，编译器会为线程生成私有副本并在结束时合并：

```cpp
#include <vector>

long long sum_parallel(const std::vector<int>& a) {
    long long total = 0;
#pragma omp parallel for reduction(+:total) schedule(static)
    for (long long i = 0; i < static_cast<long long>(a.size()); ++i) {
        total += a[i];
    }
    return total;
}
```

在手动线程实现中，应让每个线程使用独立局部变量累加，最后在临界区或通过树形归约合并。这样可以同时减少原子操作次数与伪共享。

---

## 4. 并行算法与编程模型

### 4.1 分块、归约与前缀和

并行算法的核心手段通常是**分解与重组**：

- **数据并行**：将数组分成块，各线程独立处理，必要时在边界交换数据（如 stencil 计算、矩阵乘法分块）；
- **归约**：将交换结合律的操作并行化，如求和、最大值、计数；需要保证操作的结合律与数值稳定性；
- **前缀和 (Scan)**：用并行树形扫描在 $O(\log n)$ 深度内计算前缀和，是排序、流压缩与图遍历的基础原语；
- **任务并行**：把不规则工作拆成任务，通过工作窃取队列动态平衡负载。

分块 (Tiling) 同时服务于并行与缓存：把矩阵切成能放入 L1/L2 缓存的小块，先在小块内复用数据，再跨块累加。分块大小要匹配缓存容量与向量宽度；过大放不进缓存，过小增加循环与同步开销。

### 4.2 OpenMP：共享内存的指令式并行

OpenMP 用编译指示描述并行区域与数据共享关系：

```cpp
#include <cstdio>
#include <vector>

int main() {
    const int n = 1 << 20;
    std::vector<double> x(n), y(n);
    for (int i = 0; i < n; ++i) {
        x[i] = i * 0.5;
        y[i] = 1.0;
    }

    // 静态调度：每线程划分连续块；对不规则负载可改用 schedule(dynamic, chunk)
#pragma omp parallel for schedule(static)
    for (int i = 0; i < n; ++i) {
        y[i] += 2.0 * x[i];
    }

    double sum = 0.0;
#pragma omp parallel for reduction(+:sum)
    for (int i = 0; i < n; ++i) {
        sum += y[i];
    }
    std::printf("sum=%.2f\n", sum);
    return 0;
}
```

使用 OpenMP 时要关注：默认数据共享属性容易造成意外共享或竞争；循环迭代必须相互独立（否则需要 `ordered`、归约或重构算法）；线程数、绑定 (affinity) 与调度策略会显著影响结果；避免在并行区域频繁进入临界区。

### 4.3 MPI：分布式内存的消息传递

MPI 程序由多个进程组成，每个进程有独立地址空间，通过 `MPI_Send` / `MPI_Recv` 或集合通信交换数据。最基本的性能模型是：

$$T_{\text{msg}}(m) \approx \alpha + \beta m$$

其中 $\alpha$ 是启动/延迟开销，$\beta$ 是每字节传输时间，$m$ 是消息大小。小消息受延迟主导，大消息受带宽主导；因此应尽量合并小消息并使用集合通信。

以 **Ring All-Reduce** 为例：$p$ 个进程各持有一段长度为 $M$ 字节的数据，Reduce-Scatter 与 All-Gather 各需 $p-1$ 个通信步骤，每步每个进程发送约 $M/p$ 字节，总传输量约为：

$$\text{每进程通信量} \approx \frac{2(p-1)}{p} M \quad \text{字节}$$

当 $p$ 较大时趋近 $2M$，与进程数近似无关；但步骤数为 $2(p-1)$，延迟项仍随 $p$ 增长。这正是环形集合通信在大规模并行训练中常用的原因，也是拓扑与带宽不均衡会影响尾延迟的原因。

```c
#include <mpi.h>
#include <stdio.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);

    int local = rank + 1;
    int global = 0;
    MPI_Allreduce(&local, &global, 1, MPI_INT, MPI_SUM, MPI_COMM_WORLD);

    if (rank == 0) {
        printf("size=%d, sum=%d\n", size, global);
    }
    MPI_Finalize();
    return 0;
}
```

实际 MPI 程序需要处理：死锁（如双方都先阻塞发送）、消息匹配标签与顺序、非阻塞通信的重叠与完成检查、进程数变化与容错。

### 4.4 SIMD 向量化

SIMD 在一条指令中处理多个数据元素（如 AVX2 的 256 位、AVX-512 的 512 位或 ARM NEON/SVE）。向量化要求循环各迭代独立、访存连续或可预测、分支少且数据对齐。常见障碍包括：

- **循环携带依赖**：`a[i] = a[i-1] + 1` 无法直接跨迭代并行；
- **别名**：编译器无法确认指针是否重叠，可用 `restrict` 或局部复制；
- **分支发散**：`if` 使迭代走不同路径；
- **数据结构布局**：AoS (Array of Structs) 中只读取一个字段会浪费带宽并破坏向量化，改为 SoA (Struct of Arrays) 通常更友好。

```cpp
// SoA 布局：每个分量单独连续存储，适合 SIMD
struct ParticlesSoA {
    float *x, *y, *z, *w;
};

void update_velocity(float *vx, const float *ax, float dt, int n) {
#pragma omp simd
    for (int i = 0; i < n; ++i) {
        vx[i] += ax[i] * dt;
    }
}
```

是否真正向量化需要查看编译器优化报告或汇编，并用实测确认收益；某些情况下向量化会增加寄存器压力或降低频率，必须结合目标平台评估。

### 4.5 GPU 与 SIMT 编程模型

GPU 采用 SIMT（单指令多线程）执行模型：大量轻量线程分成 warp（典型 32 线程）一起执行，线程块 (block) 在调度器上分配执行。GPU 性能依赖三个关键点：

1. **并行度与占用率**：足够多的活跃 warp 隐藏内存与指令延迟；
2. **内存合并 (Coalescing)**：warp 内线程访问连续对齐的全局内存，可合并为少量缓存行事务；
3. **避免分支发散**：同一 warp 内不同路径会串行化执行各分支。

一个简单的向量加法内核：

```cpp
// CUDA 风格伪代码：blockIdx.x 与 threadIdx.x 组成全局线程编号
__global__ void vec_add(const float* __restrict__ a,
                        const float* __restrict__ b,
                        float* __restrict__ c, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) {
        c[i] = a[i] + b[i];
    }
}
```

GPU 调用成本必须算**端到端时间**：

$$T_{\text{total}} = T_{\text{transfer}} + T_{\text{launch}} + T_{\text{kernel}} + T_{\text{sync}}$$

其中主机到设备、设备到主机的数据搬运可能成为瓶颈。对很小的数据量，内核计算时间可能远小于传输与启动开销，此时 CPU 串行实现反而更快。工程上应尽量减少主机—设备往返、合并内核启动、使用异步流重叠传输与计算，并先确认瓶颈是访存、计算还是启动延迟。

---

## 5. 性能测量与实验方法

### 5.1 指标定义与测量边界

先明确要回答的问题：

- **延迟 (Latency)**：单个任务从开始到完成的墙钟时间；
- **吞吐 (Throughput)**：单位时间完成的任务数或处理的数据量；
- **加速比与效率**：相对于同一实现的串行基线，而非不同语言或不同算法；
- **资源消耗**：CPU 时间、内存带宽、缓存缺失率、能耗与成本。

测量时使用单调时钟（如 `std::chrono::steady_clock`、`time.perf_counter()`），区分墙钟时间与 CPU 时间，并确保多线程版本**结果正确**。如果为了速度牺牲了正确性，得到的加速比没有意义。

### 5.2 可复现基准的纪律

```text
1. 固定并记录：硬件型号、核数、频率策略、编译选项、库版本、线程数
2. 预热 (Warm-up)：让缓存、JIT、线程池与频率进入稳定状态
3. 重复测量：至少多次运行，报告中位数与分位数（如 p95）
4. 控制变量：同一输入规模、同一算法、仅改变并行方式
5. 校验结果：与串行基线逐元素或哈希比对
6. 分离阶段：初始化、数据传输、计算、同步与收尾分别计时
7. 观察扩展曲线：p = 1, 2, 4, 8 ... 以及强弱扩展
```

基准中的常见错误：只跑一次；使用不同工作量比较；忽略预热与冷启动；没有固定线程亲和性；把 I/O 或初始化算入内核时间；在共享机器上直接比较不同时间的绝对数值。

### 5.3 代码：通用基准框架

下面的 Python 示例演示如何对函数做重复测量、校验正确性与计算加速比。它同样适用于包装 C/C++ 扩展或 GPU 调用（但应通过目标平台的剖析工具获得更细的阶段数据）。

```python
import statistics
import time

def benchmark(fn, repeats=7):
    """返回中位数、最小值与最大值（单位：秒），不包含初始化。"""
    times = []
    for _ in range(repeats):
        start = time.perf_counter()
        result = fn()
        elapsed = time.perf_counter() - start
        times.append(elapsed)
    return statistics.median(times), min(times), max(times), result

def parallel_sum_reference(n: int) -> int:
    return sum(range(n))

def parallel_sum_worker(n: int, workers: int) -> int:
    # 仅示意分块并行；真实 CPU 密集型 Python 任务应使用 multiprocessing
    from concurrent.futures import ThreadPoolExecutor
    chunk = (n + workers - 1) // workers
    ranges = [(i, min(i + chunk, n)) for i in range(0, n, chunk)]
    with ThreadPoolExecutor(max_workers=workers) as ex:
        partials = list(ex.map(lambda r: sum(range(*r)), ranges))
    return sum(partials)

if __name__ == "__main__":
    n = 2_000_000
    t1, _, _, base = benchmark(lambda: parallel_sum_reference(n))
    tp, _, _, got = benchmark(lambda: parallel_sum_worker(n, 4))
    assert got == base, "并行结果与串行基线不一致"
    speedup = t1 / tp
    print(f"serial={t1:.4f}s, threaded={tp:.4f}s, speedup={speedup:.2f}")
    print(f"efficiency={speedup / 4:.1%}")
```

注意：在 CPython 中，纯 Python 计算密集循环受 GIL 限制，多线程通常无法获得 CPU 并行加速；该示例主要用于演示测量框架与结果校验，真实计算密集型任务应改用多进程、C 扩展或数值库，并参考[Python 并发与性能工程](/docs/cs/python/concurrency-and-performance)。测量工具还应报告环境信息，避免「在我机器上更快」式结论。

### 5.4 常见瓶颈的定位顺序

面对「并行后没有变快」的问题，可按以下顺序排查：

1. **正确性**：是否存在数据竞争、错误归约或粒度划分错误？
2. **串行部分**：用串行执行时间与 Amdahl 上界估算是否已接近天花板；
3. **负载不均**：各线程/进程的耗时是否差异很大？是否应使用动态调度或任务窃取？
4. **同步与通信**：屏障、锁竞争、消息延迟与集合通信是否占据主要时间？
5. **访存**：是否伪共享？是否缓存缺失高、带宽饱和？数据布局是否适合合并访问与向量化？
6. **算法与并行度**：是否值得换算法（如减少比较、分块、稀疏化）？并行度是否足够覆盖跨度？

工具上可使用 `perf stat`/`perf record` 查看周期、指令数、IPC、缓存缺失率与上下文切换；Intel VTune、AMD uProf、NVIDIA Nsight Systems 与 Nsight Compute 可提供硬件计数器、访存合并与内核级剖析；MPI 程序可用 `mpiP` 或厂商工具分析通信时间占比。

---

## 6. 例题与练习

### 例题 1：Amdahl 上界与实测效率

某程序单线程运行 100 秒，其中 80 秒可完美并行、20 秒必须串行。使用 8 个线程时，忽略线程创建、同步与访存竞争，求理论加速比、运行时间与效率；并给出 $p \to \infty$ 的上限。

<details><summary>Check Solution</summary>

可并行比例 $f = 0.8$。

$$S_8 = \frac{1}{(1-0.8) + 0.8/8} = \frac{1}{0.2 + 0.1} = \frac{1}{0.3} \approx 3.33$$

并行时间约为 $100 / 3.33 \approx 30$ 秒；效率 $E_8 = 3.33 / 8 \approx 41.7\%$。当 $p \to \infty$ 时，$S_\infty = 1/(1-0.8) = 5$，最短时间为 20 秒。可见 20 秒串行部分构成硬上限；若 8 线程实测明显低于 3.33，应进一步检查同步、负载不均与内存带宽。

</details>

### 例题 2：强扩展与弱扩展的差异

某科学计算程序在 64 个处理器上运行时，95% 的执行时间花在可并行部分，5% 花在串行初始化与 I/O 上。分别按固定问题规模（Amdahl 视角）和随规模增长（Gustafson 视角）估算加速比，并解释差异。

<details><summary>Check Solution</summary>

- **固定问题规模（强扩展）**：$f = 0.95$，
  $$S_{64} = \frac{1}{0.05 + 0.95/64} = \frac{1}{0.06484375} \approx 15.42.$$
- **随规模增长（弱扩展）**：设并行执行时并行部分占比 $a = 0.95$，则
  $$S_{\text{scaled}} = (1-a) + a p = 0.05 + 0.95 \times 64 = 60.85.$$
- 差异原因：Amdahl 假设问题规模不变，串行部分耗时固定，处理器越多串行部分占比越高；Gustafson 假设问题规模随处理器增加，串行初始化与 I/O 在总时间中的比例下降，新增处理器处理更多有效工作。两种指标回答不同问题，报告中必须说明采用哪种扩展定义与问题规模策略。

</details>

### 例题 3：Roofline 判断瓶颈

某处理器峰值双精度性能为 1 TFLOP/s，可持续内存带宽为 100 GB/s。对一个双精度 SAXPY 内核（$y_i = a x_i + y_i$），其算术强度约为多少？该内核受什么瓶颈限制？若通过融合多个内核把主存流量减半而浮点操作数不变，理论上性能最多提升多少？

<details><summary>Check Solution</summary>

SAXPY 每个元素 2 FLOPs，读取 $x_i$ 与 $y_i$、写回 $y_i$ 共 $3 \times 8 = 24$ 字节，故

$$AI \approx \frac{2}{24} \approx 0.083\ \text{FLOPs/Byte}.$$

该机器拐点 $AI_{\text{ridge}} = 1\ \text{TFLOP/s} / 100\ \text{GB/s} = 10\ \text{FLOPs/Byte}$，$0.083 \ll 10$，因此 SAXPY 是**访存受限**，性能上界约 $100 \times 0.083 \approx 8.3$ GFLOP/s，远低于 1 TFLOP/s。若通过内核融合把主存流量减半（AI 翻倍到约 0.167），在访存受限区理论上吞吐最多提升约 2 倍，直到接近计算上限；实际收益还需考虑缓存、寄存器与内核融合带来的额外开销。

</details>

### 练习 1：并行归约的工作量与跨度

对 $n = 10^8$ 个双精度数求和，使用二叉归约树。请回答：

1. 总工作量 $W$ 与跨度 $D$ 分别是多少？
2. 在 $p = 8$ 个处理器上，由 $T_p \ge \max(W/p, D)$ 能得出的时间下界是什么（以加法操作计）？
3. 若采用每线程维护局部累加器、最后树形合并的实现，为什么通常比所有线程原子加更快？

<details><summary>Check Solution</summary>

1. 二叉归约共有 $n - 1$ 次加法，故 $W = n - 1 \approx 10^8$；树高为 $\lceil \log_2 n \rceil$，故 $D = \lceil \log_2 10^8 \rceil = 27$。
2. $T_8 \ge \max((n-1)/8, 27) \approx 1.25 \times 10^7$ 次加法。工作量下界占主导；理想加速比接近 8，但会受访存带宽与同步影响。
3. 原子加会让所有线程竞争同一缓存行，产生大量串行化与缓存一致性流量；每线程局部累加把写操作限制在各自私有变量或缓存行上，最后只做 $p$ 次合并，显著减少原子操作与伪共享。同时要注意局部累加器对齐到独立缓存行或使用编译器归约支持。

</details>

### 练习 2：伪共享与同步审计

以下代码在 8 核机器上运行时扩展性很差。请指出至少两个性能问题，并给出修改方案：

```cpp
struct Counters {
    long long hits;
    long long misses;
};

Counters counters;

void worker(int id) {
    for (int i = 0; i < 10'000'000; ++i) {
        if (i % 2 == 0) {
            counters.hits++;
        } else {
            counters.misses++;
        }
    }
}
```

<details><summary>Check Solution</summary>

1. **数据竞争**：多个线程同时对非原子 `hits`、`misses` 做非原子读改写，属于未定义行为，结果可能错误。应使用原子操作、互斥锁或每线程独立累加器。
2. **伪共享**：`hits` 与 `misses` 很可能在同一缓存行，不同线程写入会引发缓存行反复失效；应把每线程计数器放在独立缓存行（`alignas(64)` 或填充），最后合并。
3. **额外问题**：所有线程都在同一循环中频繁写共享位置，还可以让每个线程使用栈上局部计数，循环结束后一次性归并；若工作极度不均衡，可考虑分块与动态调度。仅把 `long long` 换成 `std::atomic<long long>` 能修复竞争但无法消除高竞争带来的性能问题。

</details>

### 练习 3：设计可信的并行基准

你要比较一个图像卷积核的单线程版本、OpenMP 多线程版本与 GPU 版本。请列出基准设计要点，并说明如何判断某个版本是否真正从并行中获益。

<details><summary>Check Solution</summary>

- **固定输入与工作量**：使用相同图像尺寸、卷积核与数据类型；预热 GPU 与线程池，排除首次编译/加载开销。
- **校验正确性**：对三个版本的输出做逐像素误差检查或哈希比对，确认结果一致。
- **分离计时**：分别测量 CPU 初始化、主机到设备传输、GPU 内核、设备到主机回传、同步等待；GPU 端到端时间应包含传输与启动开销。
- **重复与统计**：多次重复，报告中位数与 p95，记录硬件、驱动、编译选项、线程数、块大小与频率状态。
- **扩展性分析**：分别在 1、2、4、8 线程以及不同 GPU 块大小下测量，计算加速比、效率与 Karp–Flatt 指标；结合 `perf`/Nsight 的带宽、缓存缺失与占用率判断瓶颈。
- **结论方式**：只有在结果正确、输入工作量相同且包含端到端开销的前提下，才能说某版本更快；若 GPU 只在大批量上胜出，应报告交叉点与工作负载范围。

</details>

---

## 7. 小结

并行与高性能计算的知识可以串成一条完整的分析链：

```text
问题结构
  → 选择并行模型（共享内存 / 消息传递 / 数据并行 / 任务图）
  → 计算工作量 W、跨度 D 与并行度上界
  → 用 Amdahl / Gustafson / Roofline 估算性能天花板
  → 设计同步与数据布局，避免数据竞争与伪共享
  → 实现（OpenMP / MPI / SIMD / GPU）
  → 基准、剖析、扩展曲线与正确性校验
  → 依据瓶颈迭代优化
```

三条实用原则：

1. **先量化，再优化**：先确定是串行部分、同步、负载不均还是访存受限，再选择优化手段；
2. **正确性优先**：数据竞争、内存序错误与错误归约会让性能数据失去意义；
3. **报告完整上下文**：硬件、线程数、问题规模、调度方式与统计口径缺一不可，否则加速比不可比较。

延伸阅读：[计算机组成原理：存储层次与 Cache](/docs/cs/organization/memory-hierarchy)、[操作系统：同步与死锁](/docs/cs/os/synchronization)、[分布式系统](/docs/cs/distributed/index) 与 [云服务模型与部署实践](/docs/cs/cloud/service-models-and-deployment)。
