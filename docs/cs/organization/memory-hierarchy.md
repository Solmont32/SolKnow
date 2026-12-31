---
title: 存储层次与 Cache (Memory Hierarchy)
description: 局部性原理、Cache 映射与替换策略、AMAT 量化与虚拟内存衔接
---

# 存储层次与 Cache：局部性的量化工程

> **教材化导言**：CPU 每周期能做的事越来越多，而一次主存访问要 200 多个周期——这条越拉越大的**存储墙 (Memory Wall)** 决定了现代计算机必须用**层次化存储**来掩盖延迟。Cache 的全部设计问题都可归结为一句话：用有限的容量去赌**局部性**成立，并让赌错的代价（缺失代价）尽量小。本页将给出 Cache 的地址划分推导、三种映射与替换/写策略的权衡、AMAT 与多级递推的量化方法，并说明它与虚拟内存（TLB、页表、VIPT）如何衔接。前置知识：[数据表示与运算](/docs/cs/organization/data-representation)、[指令集与流水线](/docs/cs/organization/isa-and-pipeline)；返回 [计算机组成原理导览](/docs/cs/organization/index)。

<KnowledgeCard type="info" title="核心定义（局部性与 AMAT）">

**局部性原理 (Principle of Locality)**：
- **时间局部性**：刚被访问过的数据/指令很可能在近期再次被访问（循环、热点变量）。
- **空间局部性**：与刚访问地址邻近的数据很可能随后被访问（顺序执行的指令、数组遍历）。

**平均访存时间 (AMAT)**：设命中时间 $T_{hit}$、缺失率 $m$、缺失代价 $P_{miss}$，则

$$AMAT = T_{hit} + m \times P_{miss}$$

**不变量**：层次结构中每一级都是「以上一级缺失时搬来的**块**为单位服务后续访问」，因此任何一级的行为由三个参数完全刻画——**块大小 $B$**、**相联度 $W$**、**替换与写策略**。命中率是它们的函数，命中时间是它们的成本。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 存储层次金字塔与局部性的经验律

层次结构：`寄存器 → L1 Cache → L2 → L3（末级 Cache）→ 主存 DRAM → SSD → HDD/网络存储`。每向下一级：容量增大约一个量级、延迟增大约一个量级、单位成本下降。上层是下层的「缓存」，下层是上层的「后备存储」。

**90/10 经验律**：典型程序把 90% 的时间花在 10% 的代码上（热点循环），且对数据的访问高度空间聚集。正是这条经验律使得「小容量 + 高速度」的 L1 就能获得 90% 以上的命中率：不是 Cache 神奇，而是程序本身可预测。

### 1.2 延迟-容量-成本对照（数量级）

| 层次 | 典型容量 | 典型访问延迟 | 相对 L1 延迟 | 单位成本 | 典型器件 |
|------|----------|--------------|--------------|----------|----------|
| 寄存器堆 | ~1 KB（16~32 个 × 8 B） | 0.3 ns（1 周期内） | ~0 | 极高 | 触发器/多端口 SRAM |
| L1 Cache | 32~64 KB（每核） | ~1 ns（3~5 周期） | 1× | 很高 | 6T SRAM |
| L2 Cache | 256 KB~2 MB（每核） | ~4 ns（10~15 周期） | ~4× | 高 | SRAM |
| L3 Cache | 8~64 MB（多核共享） | ~15 ns（40~60 周期） | ~15× | 中 | SRAM |
| 主存 | 8~512 GB | ~70~100 ns（200~300 周期） | ~200× | 低 | DRAM（电容） |
| SSD | 0.5~8 TB | 随机读 ~50~100 μs | ~10^5× | 很低 | NAND Flash |
| HDD | 1~20 TB | 随机寻道 ~5~10 ms | ~10^7× | 极低 | 磁介质 |

**读表要点**：DRAM 的密度优势来自「电容存电荷 + 单管」，代价是必须周期性刷新、且要经过行激活/列读出（$t_{RCD}$、$t_{CAS}$）才能出数据；Flash 的代价是「先擦后写」，擦除块粒度大、寿命有限，故只适合作块设备而不适合放在缓存路径上。

**介质特性对照（易失性与寿命）**：

| 介质 | 易失性 | 擦写寿命 | 访问粒度与机制 |
|------|--------|----------|----------------|
| SRAM | 易失，断电即丢 | 可无限次写 | 字节/字随机访问，双稳态锁存，快但占地 |
| DRAM | 易失，需周期性刷新（典型 64 ms 内把每行刷新一次） | 可无限次写 | 行缓冲 (row buffer) 激活后列读写，$t_{RCD}+t_{CAS}$ |
| NAND Flash (SSD) | 非易失 | 每块约 $10^3\sim10^5$ 次 P/E 周期 | 页读/页编程、块擦除，需 FTL 做磨损均衡与垃圾回收 |
| 磁盘 (HDD) | 非易失 | 磁记录，不受写次数限制 | 扇区读写，随机寻道毫秒级 |

**DRAM 行缓冲**：一次访存先把整行（典型 2~8 KB）读入行缓冲；随后对同一行的访问是**行命中 (row hit)**，只需列访问延迟，而跨行必须预充电再重新激活（row conflict），代价高出一个量级。这与 Cache 的块局部性在思想上同构：把「连续访问」变成「便宜的访问」。

### 1.3 Cache 的地址划分：位宽推导

设 Cache **数据容量**为 $C$ 字节、行（块）大小 $B$ 字节、相联度 $W$ 路、地址总位宽为 $A$ 位。则

$$\text{行数 } L = \frac{C}{B}, \qquad \text{组数 } S = \frac{L}{W} = \frac{C}{B\cdot W}$$

主存地址被切成三段（从低位到高位）：

$$\text{Offset} = \log_2 B, \qquad \text{Index} = \log_2 S, \qquad \text{Tag} = A - \log_2 B - \log_2 S$$

**推导**：(1) 块内任意字节由低 $\log_2 B$ 位唯一选择，故偏移位宽为 $\log_2 B$；(2) 一行可以入驻 $S$ 个组中的任一组，用 $\log_2 S$ 位索引；(3) 剩余的高位必须完整保留为标记，才能在命中时判断「这一行装的**是不是**这个主存块」，否则不同主存块会被混为一谈（假命中）。

**例**：32 位地址，$C=32\,\text{KB}$、$B=64\,\text{B}$、$W=8$ 路：$L = 512$、$S = 64$、$\text{Index}=6$、$\text{Offset}=6$、$\text{Tag}=20$。

**元数据开销**：每行需要 tag 位 + 有效位（1）+ 脏位（回写策略下 1）+ 替换策略位（LRU/伪 LRU），开销比例约为

$$\eta \approx \frac{\text{Tag} + 2 + r}{8B}$$

对上述参数，$\eta \approx (20+2+3)/512 \approx 4.9\%$，即 32 KB 数据实际占用约 33.6 KB SRAM。这就是「高相联度看起来不贵、但比较器与布线才是真成本」的原因。

### 1.4 三种映射方式

| 映射 | 组数 $S$ | 组内路数 | 比较器数 | 冲突缺失 | 命中时间 |
|------|----------|----------|----------|----------|----------|
| 直接映射 Direct-mapped | $L$ | 1 | 1 | 最多（同组只能住 1 块） | 最短 |
| 全相联 Fully-associative | 1 | $L$ | $L$（并行 CAM 式） | 最少（只有容量缺失） | 最长（比较 + 选择） |
| $W$ 路组相联 Set-associative | $L/W$ | $W$ | $W$ | 居中，随 $W$ 增大而下降 | 随 $W$ 略增 |

**结论（工程折中）**：$W$ 从 1 增到 2 时冲突缺失通常大幅下降，从 8 增到 16 收益递减而命中时间继续上升，所以典型参数是 L1 取 4~8 路、L2 取 8~16 路、TLB 与页表项索引常接近全相联。

### 1.5 AMAT 与多级 Cache 的递推

单级：$AMAT = T_{hit} + m\cdot P_{miss}$。

多级时必须区分两类缺失率：

- **局部缺失率 (local)**：$m_{L2} = \frac{\text{L2 缺失次数}}{\text{到达 L2 的次数}}$
- **全局缺失率 (global)**：$m_{global,L2} = m_{L1}\times m_{L2}$（相对 CPU 全部访存）

**递推式**（$T_{hit,L2}$ 为 L2 命中时间，$P_{mem}$ 为主存延迟）：

$$AMAT = T_{hit,L1} + m_{L1}\cdot\left(T_{hit,L2} + m_{L2}\cdot P_{mem}\right)$$

**推论**：括号内的量 $T_{hit,L2} + m_{L2} P_{mem}$ 正是「L1 缺失代价」。它说明**增大 L1 容量不一定降低 AMAT**：容量增加使 $T_{hit,L1}$ 上升（更大 SRAM + 更多 tag 比较），若 $m_{L1}$ 的下降不足以补偿，净效果可能为负；而**增加 L2**只作用于缺失路径，不影响每次访问都要付的 $T_{hit,L1}$。

---

## 2. 机制、硬件结构与量化分析 (Mechanisms & Metrics)

### 2.1 替换策略

- **LRU（最近最少使用）**：精确实现需要记录 $W$ 行的访问次序，硬件代价约为 $O(W^2)$ 位（用年龄矩阵 / 位序列），4~8 路可行，16 路以上代价偏高。
- **伪 LRU (Tree-PLRU)**：用一棵二叉树的 $W-1$ 个方向位近似「上次走哪边」，命中时更新路径上的位，淘汰时沿指针走到底。代价仅 $W-1$ 位，命中率接近真 LRU，是现代 CPU 的主流选择。
- **FIFO / 随机**：FIFO 实现最省（循环指针）但会出现的 **Belady 异常**（容量增大而缺失反而增加）；随机替换无状态，最坏情况有界且实现最简单，常用于高相联（TLB、全相联）结构。
- **栈算法性质 (stack property)**：LRU 与 OPT 满足「容量 $k+1$ 的命中集合包含容量 $k$ 的命中集合」，因此**不会有 Belady 异常**。这是 LRU 在理论上优于 FIFO 的严格原因。

### 2.2 写策略

| 策略 | 写命中时 | 写缺失时 | 优点 | 缺点 |
|------|----------|----------|------|------|
| Write-through + write buffer | 同时写 Cache 与下一级（写缓冲吸收） | 视分配策略 | 一致性好、实现简单、无脏位 | 写带宽大，缓冲满时阻塞 |
| Write-back（配 write-allocate） | 只写 Cache 并置脏位 | 先把块读入 Cache 再写 | 写带宽小、写局部性好 | 淘汰时需写回；需处理一致性与 DMA |
| No-write-allocate | — | 直接写下一级，不占 Cache | 避免污染（一次性写） | 与回写组合不自然 |

**脏位 (dirty bit)** 的作用：回写策略下，只有当脏位为 1 时淘汰才需要写回下一级；否则直接丢弃。这使「读为主的负载」几乎不产生额外写流量。

### 2.3 三类缺失 (3C) 与优化手法

| 类型 | 成因 | 缓解手段 |
|------|------|----------|
| Compulsory（冷缺失 / compulsory） | 该块首次访问，必然缺失 | 增大块（空间局部性）、硬件预取、软件预取 |
| Capacity（容量缺失） | 工作集超过 Cache 容量 | 增大容量、减少工作集、分块 (tiling) |
| Conflict（冲突缺失） | 多个块映射到同一组且互相驱逐 | 提高相联度、改进替换策略、数据布局重排 |

**优化手法与代价**：

- **循环分块 (loop tiling)**：把大循环切成能放进 Cache 的小块，使工作集从 $O(N^2)$ 降到 $O(T^2)$。代价是循环开销略增、代码更复杂。
- **预取 (prefetch)**：硬件按步长检测顺序/跨步访问并提前发起读请求；软件用 `__builtin_prefetch`。预取过早会污染 Cache，过晚则无收益。
- **对齐与填充**：把热数据结构对齐到 64 B 行边界，避免一个对象跨两行产生两次访问；结构体数组 (AoS) 转数组结构 (SoA) 可提高流式访问的块利用率。
- **循环交换 / 循环合并**：把跨步访问改为连续访问（如把 `for j { for i { a[i][j] } }` 改写为分块形式），本质是把「冲突缺失」转化成「空间局部性」问题。

### 2.4 与虚拟内存的衔接：TLB、页表遍历与 VIPT

Cache 之上还有一层**地址翻译**，二者必须协同：

1. **TLB (Translation Lookaside Buffer)**：缓存最近使用的页表项 (PTE)，本质上是一个小规模全相联/高相联 Cache。TLB 命中时，虚拟地址到物理地址的翻译在 1 个周期内完成。
2. **页表遍历 (Page Walk)**：TLB 缺失时，硬件按多级页表逐级读出 PTE。4 级页表最坏需要 **4 次访存**才能得到物理地址，再加上取数据 1 次；若这些 PTE 也不在 Cache 中，代价可达数百周期。因此**大页 (huge page, 2 MB/1 GB)** 能显著减少 TLB 覆盖压力与遍历深度。
3. **VIPT (Virtually Indexed, Physically Tagged)**：L1 Cache 为了在地址翻译完成前就开始索引，用**虚拟地址低位**做 Index、Translate 后用**物理地址高位**做 Tag。只要页内偏移位数覆盖 Index+Offset（对 4 KB 页即 $\log_2 S + \log_2 B \le 12$），同一物理页内的不同虚拟别名不会落到不同组，从而避免 **别名 (aliasing)** 问题。
4. 反之，若索引跨出页内偏移（$S\cdot B > \text{页大小}$），就必须在索引前完成翻译（physically indexed），或在组内加地址空间标签以消除歧义。

### 2.5 局部性的定量：行/列遍历与分块

设 $N\times N$ 的 `int` 矩阵（行优先存储），Cache 为 32 KB、64 B 行、8 路、64 组（共 512 行）。取 $N=256$，每行矩阵占 $256\times4 = 1024$ B $= 16$ 个 Cache 行。

- **行优先求和**：顺序扫描，每行块 16 个元素只缺失 1 次 → 缺失率 $1/16 = 6.25\%$，命中率 **93.75%**。
- **列优先求和**：步长为 16 个 Cache 行。块号 $b = 16i + (j/16)$，组号 $= b \bmod 64$，对固定 $j$，$i$ 变化时只有 4 个组被用到，每个组被 64 行争抢而仅有 8 路 → **每次访问都缺失**，命中率 **0%**。这就是典型的冲突+容量混合型抖动。
- **分块列优先（每次处理 16 行的行块，再沿列扫描）**：工作集变成 $16 \times 16 = 256$ 行（< 512 行），且每个块在块内被连续使用 16 次 → 缺失率回落到 6.25%，命中率 **93.75%**。

**结论**：同一算法、同一数据量、同一 Cache，仅改变**访问顺序**就让命中率从 0% 变到 93.75%——存储层次的性能首先是**数据布局与遍历顺序**的问题，其次才是硬件参数问题。

### 2.6 多级 Cache 的包含性与伪共享

- **包含性 (Inclusion)**：多级 Cache 的常见约定是「上层有的块下层一定有」（L1 $\subset$ L2 $\subset$ L3），好处是下层可代为维护一致性监听 (snoop filter) 与写回，L1 命中时无需打扰更上级；代价是 L2 必须复制 L1 的内容，有效可用容量略减。相对的**排他性 (Exclusion)** 设计让同一块只驻留在某一级，命中上层时下层该行作废，以容量换复杂度；**非包含 (Non-inclusive)** 则是折中，监听需借助额外目录。
- **伪共享 (False Sharing)**：两个线程分别写同一 Cache 行内的**不同变量**（例如相邻的 `int`），但一致性协议以**行**为粒度，于是每次写都会使对方的副本失效并来回搬运整行，多线程性能可能反而低于单线程。诊断靠 `perf c2c` 或线程计数对比；修复用填充使热变量独占一行（C++17 `alignas(64)`），或先写入线程本地变量再统一归约。

---

## 3. 模拟实现 (Simulation)

下面用 C++ 实现一个**通用的 K 路组相联 Cache 模拟器**（LRU 替换），并用 §2.5 的三种遍历方式对比命中率与 AMAT。

```cpp
#include <iostream>
#include <vector>
#include <list>
#include <cstdint>
#include <iomanip>

// K 路组相联 Cache：sets 个组、每组 ways 路、块大小 blockBytes 字节，LRU 替换
class Cache {
public:
    Cache(int sets, int ways, int blockBytes)
        : sets_(sets), ways_(ways), block_(blockBytes),
          tags_(sets), hits_(0), misses_(0) {}

    void access(uint64_t addr) {
        uint64_t blk = addr / (uint64_t)block_;        // 块号 = addr >> log2(B)
        int      idx = (int)(blk % (uint64_t)sets_);   // 组索引 = 块号 mod 组数
        uint64_t tag = blk / (uint64_t)sets_;          // 标记   = 块号 / 组数

        auto &lru = tags_[idx];                        // front() 为最近使用
        for (auto it = lru.begin(); it != lru.end(); ++it) {
            if (*it == tag) {                          // 命中：提升到队首
                lru.erase(it);
                lru.push_front(tag);
                ++hits_;
                return;
            }
        }
        ++misses_;                                     // 缺失：装入，必要时淘汰 LRU
        if ((int)lru.size() == ways_) lru.pop_back();
        lru.push_front(tag);
    }

    double hitRate() const { return double(hits_) / double(hits_ + misses_); }

    // AMAT = T_hit + MissRate * MissPenalty（周期为单位）
    double amat(double hitCycles, double missPenalty) const {
        return hitCycles + (1.0 - hitRate()) * missPenalty;
    }

private:
    int sets_, ways_, block_;
    std::vector<std::list<uint64_t>> tags_;
    uint64_t hits_, misses_;
};

// ---------- 被测量的工作负载：N x N 的行优先 int 矩阵 ----------
constexpr int N    = 256;
constexpr int ELEM = 4;                                // sizeof(int)
static int g_mat[N * N];

static inline uint64_t addrOf(int i, int j) {
    return (uint64_t)(i * N + j) * ELEM;               // 行优先布局
}

static double sumRowMajor(Cache &c) {                  // 行优先：顺序访问
    double s = 0;
    for (int i = 0; i < N; ++i)
        for (int j = 0; j < N; ++j) { c.access(addrOf(i, j)); s += g_mat[i * N + j]; }
    return s;
}

static double sumColMajor(Cache &c) {                  // 列优先：跨步访问
    double s = 0;
    for (int j = 0; j < N; ++j)
        for (int i = 0; i < N; ++i) { c.access(addrOf(i, j)); s += g_mat[i * N + j]; }
    return s;
}

static double sumColTiled(Cache &c, int T) {           // 列优先 + 行方向分块
    double s = 0;
    for (int ii = 0; ii < N; ii += T)
        for (int j = 0; j < N; ++j)
            for (int i = ii; i < ii + T; ++i) { c.access(addrOf(i, j)); s += g_mat[i * N + j]; }
    return s;
}

// 矩阵乘法 A*B=C（只生成访问序列）：基址 A@0、B@M²E；T=M 退化为朴素 i-j-k，T=16 为分块
static void matmul(Cache &c, int M, int T) {
    const uint64_t B = (uint64_t)M * M * ELEM;
    for (int ii = 0; ii < M; ii += T) for (int jj = 0; jj < M; jj += T)
    for (int kk = 0; kk < M; kk += T) for (int i = ii; i < ii + T; ++i)
    for (int j = jj; j < jj + T; ++j) for (int k = kk; k < kk + T; ++k) {
        c.access((uint64_t)(i * M + k) * ELEM);           // A[i][k]
        c.access(B + (uint64_t)(k * M + j) * ELEM);       // B[k][j]：朴素写法按列跨步
        c.access(2 * B + (uint64_t)(i * M + j) * ELEM);   // C[i][j]
    }
}

int main(void) {
    const int SETS = 64, WAYS = 8, BLOCK = 64;         // 64 x 8 x 64B = 32 KB

    auto report = [](const char *name, const Cache &c) {
        std::cout << std::left << std::setw(24) << name
                  << std::fixed << std::setprecision(4) << "命中率=" << c.hitRate()
                  << std::setprecision(2) << "  AMAT=" << c.amat(1.0, 200.0) << " 周期\n";
    };

    Cache row(SETS, WAYS, BLOCK);
    (void)sumRowMajor(row);
    report("行优先 (sequential)", row);

    Cache col(SETS, WAYS, BLOCK);
    (void)sumColMajor(col);
    report("列优先 (strided)", col);

    Cache tiled(SETS, WAYS, BLOCK);
    (void)sumColTiled(tiled, 16);
    report("列优先 + 16 行分块", tiled);

    const int tiles[2] = {128, 16};                    // 3 个 128x128 int 矩阵共 192 KB > 32 KB
    for (int t = 0; t < 2; ++t) {
        Cache mm(SETS, WAYS, BLOCK);
        matmul(mm, 128, tiles[t]);
        report(tiles[t] == 128 ? "matmul 朴素 i-j-k" : "matmul 分块 T=16", mm);
    }
    return 0;
}
```

> **观察**：输出为 `行优先 命中率=0.9375 AMAT=13.50`、`列优先 命中率=0.0000 AMAT=201.00`、`分块 命中率=0.9375 AMAT=13.50`、`matmul 朴素 i-j-k 命中率=0.6637 AMAT=68.25`、`matmul 分块 T=16 命中率=0.9981 AMAT=1.37`。仅改遍历顺序，平均访存时间相差 **约 15 倍**；矩阵乘法分块后命中率从 66.37% 升到 99.81%，AMAT 从 68.25 降到 1.37 周期。把 `WAYS` 从 8 改成 16 或把 `SETS` 改成 128 可看到冲突缺失缓解的边界效应：当工作集本身放不下（容量缺失）时，提高相联度是无效的。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：32 KB 8 路 64 B 行的地址划分

**题目**：某 32 位地址机器，L1 Cache 数据容量 32 KB，行大小 64 B，8 路组相联。求行数、组数、Offset/Index/Tag 位宽；若改为 2 路组相联，Tag 如何变化？比较两者优劣。

<details>
<summary>Check Solution</summary>

**解析**：

- 行数 $L = 32\,\text{KB}/64\,\text{B} = 32768/64 = 512$；
- 组数 $S = L/W = 512/8 = 64$；
- $\text{Offset} = \log_2 64 = 6$ 位；$\text{Index} = \log_2 64 = 6$ 位；
- $\text{Tag} = 32 - 6 - 6 = 20$ 位。

改为 2 路：$S = 512/2 = 256$，$\text{Index} = 8$ 位，$\text{Tag} = 32 - 6 - 8 = 18$ 位。

**比较**：2 路方案每行 tag 更短（元数据更省），比较器由 8 个降到 2 个（命中路径更快、功耗更低），但同组竞争更激烈、冲突缺失显著增加；8 路方案冲突缺失更少而命中时间略长。这正是 §1.4 的折中曲线。

</details>

### 例题 2：循环分块对命中率的量化

**题目**：沿用 §2.5 的参数（32 KB、64 B 行、8 路、64 组、$N=256$ 的 `int` 矩阵）。分别计算行优先、列优先、16 行分块列优先三种遍历的缺失次数与命中率。

<details>
<summary>Check Solution</summary>

**解析**：

总访问次数 $= N^2 = 65536$，矩阵总块数 $= 65536/16 = 4096$。

1. **行优先**：每块被连续使用 16 次后不再使用，缺失 $= 4096$，命中率 $= 1 - 4096/65536 = 93.75\%$。
2. **列优先**：步长 16 行；对固定 $j$，块号 $b = 16i + j/16$，组号 $b\bmod 64$ 只取 4 个值，每组要容纳 64 个块却只有 8 路，下一次访问该块前已被驱逐 → 每次访问都缺失，缺失 $= 65536$，命中率 $= 0\%$。
3. **16 行分块**：每个分块工作集 $= 16 \text{ 行} \times 16 \text{ 块/行} = 256$ 行 $< 512$ 行，且组分布均匀（每组 4 块 $< 8$ 路），无冲突驱逐。每块仍被用 16 次 → 缺失仍为 4096，命中率 $93.75\%$。

**AMAT 对比**（$T_{hit}=1$、$P_{miss}=200$）：行优先/分块 $= 1+0.0625\times200 = 13.5$ 周期；列优先 $= 1 + 1\times200 = 201$ 周期，相差约 **14.9 倍**。

</details>

### 例题 3：多级 Cache 的 AMAT 递推

**题目**：L1：命中时间 4 周期、缺失率 5%；L2：命中时间 12 周期、**局部缺失率** 20%；主存延迟 150 周期。求 L1 的缺失代价与整体 AMAT；再求 L2 相对 CPU 的全局缺失率。

<details>
<summary>Check Solution</summary>

**解析**：

按递推式，先算 L1 缺失代价（即 L2 层的平均服务时间）：

$$T_{miss,L1} = T_{hit,L2} + m_{L2}\cdot P_{mem} = 12 + 0.20\times150 = 42\ \text{周期}$$

$$AMAT = T_{hit,L1} + m_{L1}\cdot T_{miss,L1} = 4 + 0.05\times42 = 6.1\ \text{周期}$$

L2 的全局缺失率：

$$m_{global,L2} = m_{L1}\times m_{L2} = 0.05\times0.20 = 1\%$$

**解读**：看似 L1 命中率高达 95%，但 AMAT 仍比命中时间高出 52%——因为 5% 的缺失被 42 周期的代价放大。若想改进，优先压缩括号内的 42（例如提高 L2 命中率或降低主存延迟），而不是继续堆 L1 容量。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：另一组参数的地址划分

**题目**：64 KB、4 路组相联、行大小 32 B、32 位地址。求行数、组数、三段位宽与 tag 元数据占比（忽略脏位与替换位）。

<details>
<summary>Check Solution</summary>

**解析**：

- $L = 65536/32 = 2048$，$S = 2048/4 = 512$；
- $\text{Offset} = \log_2 32 = 5$ 位；$\text{Index} = \log_2 512 = 9$ 位；$\text{Tag} = 32 - 5 - 9 = 18$ 位；
- 每行元数据 $= 18$ 位 tag + 1 位有效位 $= 19$ 位；每行数据 $= 32\times8 = 256$ 位；
- 占比 $= 19/256 \approx 7.4\%$。行越小、相联度越低，tag 占比越高——这是「小块提升局部性但增加元数据开销」的定量体现。

</details>

### 练习 2：LRU 与 FIFO 的手工模拟

**题目**：Cache 为 1 组 2 路（即 2 行全相联），访问块号序列为 `1, 2, 1, 3, 1`。分别用 LRU 与 FIFO 计算缺失次数；并说明为什么 LRU 不会出现 Belady 异常。

<details>
<summary>Check Solution</summary>

**解析**：

**LRU**（淘汰最久未使用者）：

| 访问 | 结果 | 行内容（左新右旧） |
|------|------|--------------------|
| 1 | 缺失 | 1 |
| 2 | 缺失 | 2, 1 |
| 1 | 命中 | 1, 2 |
| 3 | 缺失，淘汰 2（最久未用） | 3, 1 |
| 1 | 命中 | 1, 3 |

缺失 3 次，命中 2 次。

**FIFO**（淘汰最早进入者）：

| 访问 | 结果 | 队列（左旧右新） |
|------|------|------------------|
| 1 | 缺失 | 1 |
| 2 | 缺失 | 1, 2 |
| 1 | 命中（位置不变） | 1, 2 |
| 3 | 缺失，淘汰 1 | 2, 3 |
| 1 | 缺失 | 3, 1 |

缺失 4 次，命中 1 次。差异的根源是：`1` 虽被再次访问，但 FIFO 不更新次序，于是把「刚刚还在用的 1」淘汰了。

**Belady 异常**：FIFO 的命中集合随容量增大并不单调，经典反例是 3 行时缺失 9 次、4 行时缺失 10 次。LRU 属于**栈算法**：容量 $k+1$ 的 Cache 中包含容量 $k$ 的 Cache 的全部内容（严格嵌套），因此不会出现该异常。

</details>

### 练习 3：AMAT 优化的取舍

**题目**：现有 L1：$T_{hit}=8$、$m=4\%$、缺失代价 120 周期。两个候选方案——A：容量翻倍，$m$ 降到 2%，但 $T_{hit}$ 升到 10；B：新增 L2（$T_{hit,L2}=20$、$m_{L2}=25\%$、主存 120 周期），L1 参数不变。分别计算 AMAT 并评价。

<details>
<summary>Check Solution</summary>

**解析**：

- **基线**：$AMAT = 8 + 0.04\times120 = 8 + 4.8 = 12.8$ 周期。
- **方案 A**：$AMAT = 10 + 0.02\times120 = 10 + 2.4 = 12.4$ 周期，仅改善 3%。原因是命中时间上升作用在**全部**访问上，而缺失率下降只作用在少数访问上。
- **方案 B**：$T_{miss,L1} = 20 + 0.25\times120 = 50$，$AMAT = 8 + 0.04\times50 = 8 + 2 = 10.0$ 周期，改善 22%。

**结论**：降低**缺失代价**（加一级 Cache、优化预取/内存通道）通常比继续堆大 L1 更划算——因为 $T_{hit}$ 是「人人有份」的成本，而 $P_{miss}$ 是「少数人」的成本。只有当缺失率下降幅度足够大（例如从 4% 降到 1% 以下）时，加容量才是净收益。

</details>
