---
title: 文件系统原理 (File Systems)
description: 从 inode、块分配、日志式一致性与崩溃恢复到 RAID 冗余的系统化教材
---

# 文件系统原理：从 inode 抽象到崩溃一致性

> **教材化导言**：文件系统是操作系统为「持久化数据」提供的最重要的抽象之一：它把一块由扇区组成的裸块设备，包装成一棵由**文件**与**目录**构成、可按名字寻址、可随机读写的树。本主题研究三件事——**如何组织数据块**（分配策略）、**如何在崩溃后保持自洽**（日志与一致性）、**如何让读写足够快**（页缓存与预取）。前置知识：进程/中断、内存层次与 Cache、以及基本的位运算。

<KnowledgeCard type="info" title="核心定义（文件与 inode）">

**文件 (File)** 是命名的字节序列，是文件系统向用户暴露的最小逻辑单元。文件的内容与元数据（大小、权限、时间戳、数据块位置）分离存放：内容存于 **数据块 (Data Block)**，元数据存于 **索引节点 (inode)**。

**inode 的核心不变量**：一个 inode 唯一标识一个文件，其 **链接计数 (link count)** 等于指向它的目录项数量；当且仅当链接计数为 0 且进程不再打开它时，文件系统回收其 inode 与数据块。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 目录：从名字到 inode 的映射

**目录 (Directory)** 本质是一张「文件名 → inode 号」的映射表，其实现有三种经典形态：

| 实现 | 查找复杂度 | 特点 |
|------|-----------|------|
| 线性列表 | $O(n)$ | 简单，小目录可用 |
| 哈希表 | 期望 $O(1)$ | 冲突处理复杂 |
| B+ 树 | $O(\log n)$ | ext4/NTFS 采用，适合大目录 |

**路径解析**：给定路径 `/a/b/c`，内核从根 inode 开始逐段用目录映射表解析，得到目标 inode。符号链接（软链接）仅存目标路径字符串，硬链接则直接增加目标 inode 的链接计数。

### 1.2 块分配方法

设文件需 $k$ 个数据块，块大小为 $B$。

- **连续分配**：文件占据起始块为 $s$、长度为 $k$ 的连续区间。随机访问块 $i$ 的地址为 $s+i$，$O(1)$；缺点是外部碎片与难以增长。
- **链式分配**：每块末尾存指向下一块的指针。顺序访问 $O(1)$/块，但随机访问最坏 $O(k)$；可靠性差（断链即丢后续数据）。**FAT** 把所有链指针集中到一张表中，改善缓存局部性。
- **索引分配**：用一个 **索引块** 保存全部数据块号，随机访问 $O(1)$，无外部碎片；缺点是每个文件至少占用一个索引块。

### 1.3 多级索引：可达块数的推导

UNIX **混合索引 inode** 结构：$d$ 个直接指针、1 个一级间接、1 个二级间接、1 个三级间接指针。设块大小为 $B$ 字节、块号占 $P$ 字节，则每个索引块可容纳

$$n = \left\lfloor \frac{B}{P} \right\rfloor$$

个块号。该 inode 能寻址的最大数据量为

$$D_{max} = d\cdot B + n\cdot B + n^2\cdot B + n^3\cdot B = B\left(d + n + n^2 + n^3\right)$$

**命题**：多级索引以 $O(\log_B D)$ 的元数据开销，换取任意大小的文件支持，是空间与寻址效率的折中。访问偏移 $o$ 处的块所需的内存访问次数，对二级索引为常数（约 3~4 次），与文件大小无关。

### 1.4 索引分配的变体：extents 与 B 树

现代文件系统（ext4、XFS）用 **extent** 代替逐块指针：一个 extent 描述一段 **连续** 的物理块区间 `(起始块, 长度)`，大幅压缩大文件的元数据。更激进者（NTFS、ReiserFS、Btrfs）直接用 **B+ 树 / B 树** 组织文件数据，天然支持大文件与高效随机访问。

---

## 2. 机制、量化分析与复杂度 (Mechanisms & Metrics)

### 2.1 空闲空间管理

- **位图 (Bitmap)**：每个块用 1 bit 标记空闲/占用。分配空闲块即扫描寻找 0 位，可用字并行加速（一次检查 64 位）。空间开销为 $N/8$ 字节（$N$ 为块数）。
- **空闲链表**：把空闲块串成链表，实现简单但难以获得连续块。
- **成组链接 (Grouping)**：UNIX 超级块记录一组空闲块号栈，栈满后把当前栈写入一个空闲块并继续，兼顾效率与大文件分配。

### 2.2 日志式文件系统与崩溃一致性

崩溃可能导致「数据块已写、inode 未更新」等**不一致**。**日志 (Journaling)** 采用 **预写日志 (Write-Ahead Logging, WAL)**：

1. **写日志**：把即将修改的元数据（或含数据）以事务形式写入日志区。
2. **提交 (Commit)**：日志落盘后写提交记录，此时事务「已持久」。
3. **检查点 (Checkpoint)**：把日志中的修改应用到实际位置。
4. **恢复**：崩溃后 **重放 (Redo)** 已提交事务、**撤销 (Undo)** 未提交事务。

| 日志模式 | 记录内容 | 性能 | 一致性 |
|----------|----------|------|--------|
| `journal` | 元数据 + 数据 | 慢 | 最强 |
| `ordered`（ext4 默认） | 仅元数据，但数据先于元数据落盘 | 中 | 元数据一致 |
| `writeback` | 仅元数据 | 快 | 元数据可能指向旧数据 |

### 2.3 页缓存与写回策略

文件读写并不直达磁盘，而是经过 **页缓存 (Page Cache)**，以页为粒度缓存最近的磁盘块。

- **读**：命中页缓存则直接返回；未命中触发 **预读 (Read-ahead)**，把后续若干块一并载入。
- **写**：默认 **回写 (Write-back)**——先写页缓存、标记脏页，由内核按策略（时间/脏页比例）异步刷盘。`fsync()` 强制同步落盘。
- **一致性问题**：回写模式下，崩溃可能丢失尚未刷盘的已确认写；数据库必须依赖 `fsync` 与 WAL 自行保证持久性。

### 2.4 RAID：用冗余换可靠性

| 级别 | 机制 | 容错 | 空间利用率 | 读性能 | 写性能 |
|------|------|------|-----------|--------|--------|
| RAID 0 | 条带化 | 无 | 100% | 高 | 高 |
| RAID 1 | 镜像 | 单盘 | 50% | 高 | 中 |
| RAID 5 | 分布奇偶校验 | 单盘 | $(n-1)/n$ | 高 | 中（写惩罚） |
| RAID 6 | 双校验 | 双盘 | $(n-2)/n$ | 高 | 低 |
| RAID 10 | 镜像 + 条带 | 每对一盘的容错 | 50% | 高 | 高 |

**MTTF 建模**：假设单盘年故障率 $AFR$，则 $n$ 盘 RAID 0 阵列的任一盘故障即全损，其平均无故障时间为 $MTTF_{disk}/n$；RAID 1/5 可容忍单盘故障，但 **重建窗口 (Rebuild Window)** 期间再度故障将导致数据全失，这是大容量机械盘必须考虑的现实风险。

### 2.5 数据恢复原理

删除文件（如 `rm`）通常只把对应目录项移除、把 inode 链接计数与位图相应位置更新，**并不擦除数据块**。因此「误删恢复」的核心是：**立即停止对该分区的写入**，避免数据块被新文件覆盖；随后扫描 inode 表 / 位图差异（如 ext 的 `extundelete`、`debugfs`）重建文件。**TRIM / 安全擦除** 则是主动清零，使恢复不可行。

---

## 3. 代码实现或模拟 (Simulation)

下面用 C++ 模拟 **混合索引 inode 的块寻址**，验证多级索引的最大寻址能力与寻址路径。

```cpp
#include <iostream>
#include <vector>
#include <cstdint>

// 模拟 UNIX 混合索引 inode 的块寻址
class Inode {
public:
    static constexpr int  DIRECT   = 12;   // 直接指针数
    static constexpr uint32_t NIL   = 0;   // 空指针
    uint64_t blockSize;                    // 块大小
    uint32_t ptrsPerBlock;                 // 每块可存块号数 = blockSize / 4

    // 仅用于演示：把「数据块」简化为线性数组，索引即块号
    std::vector<uint32_t> dataBlocks;      // 逻辑块号 -> 物理块号
    // 索引块：id -> 块号数组
    std::vector<std::vector<uint32_t>> indexBlocks;

    Inode(uint64_t bs) : blockSize(bs), ptrsPerBlock(uint32_t(bs / 4)) {}

    // 逻辑块 to 记录第 i 个逻辑块对应的物理块号（此处简化为恒等映射）
    uint32_t logicalToPhysical(uint32_t logical) { return logical + 1; }

    // 分配逻辑块所在物理块号；演示单/双/三级间接结构
    uint32_t getBlock(uint32_t logical) {
        uint32_t per = ptrsPerBlock;
        if (logical < DIRECT) {                       // 直接块
            return logicalToPhysical(logical);
        }
        logical -= DIRECT;
        if (logical < per * per) {                    // 单级间接
            uint32_t idx = logical / per;
            uint32_t off = logical % per;
            (void)idx; (void)off;
            return logicalToPhysical(DIRECT + 1 + logical);
        }
        throw std::out_of_range("beyond 2-level for demo");
    }

    uint64_t maxFileSize() const {
        uint64_t per = ptrsPerBlock;
        return blockSize * (DIRECT + per + per * per + per * per * per);
    }
};

int main() {
    Inode ino(4096);  // 4 KB 块，块号 4 字节 => 每块 1024 个块号
    std::cout << "ptrs per block : " << ino.ptrsPerBlock << "\n";
    std::cout << "max file size  : " << ino.maxFileSize()
              << " bytes (~" << ino.maxFileSize() / (1024.0 * 1024 * 1024 * 1024)
              << " TiB)\n";

    uint32_t logical = 5000;
    std::cout << "logical block " << logical
              << " -> physical " << ino.getBlock(logical) << "\n";
    return 0;
}
```

> **观察**：块大小 4 KB、块号 4 字节时，三级索引理论最大文件约 $4096\times(12 + 1024 + 1024^2 + 1024^3)\approx 4$ TB，这正是经典 ext2 的寻址上限。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：多级索引的可达文件大小

**题目**：某文件系统块大小 4 KB，块号占 4 字节，inode 含 10 个直接指针、1 个一级间接、1 个二级间接指针。求该 inode 支持的最大文件大小。

<details>
<summary>Check Solution</summary>

**解析**：

每块可存块号数 $n = 4096 / 4 = 1024$。

$$D_{max} = 4096 \times (10 + 1024 + 1024^2) = 4096 \times (10 + 1024 + 1048576)$$

$$= 4096 \times 1049610 \approx 4.0\ \text{GB}$$

**结论**：仅用二级间接即可支持约 4 GB 文件，说明多级索引的空间效率极高。

</details>

### 例题 2：FAT 与 inode 型文件系统的对比

**题目**：从随机访问性能、大文件支持、可靠性三个角度比较 FAT 与 inode 型文件系统。

<details>
<summary>Check Solution</summary>

**解析**：

- **随机访问**：inode 通过多级索引直接计算块位置，为 $O(\log n)$ 甚至 $O(1)$；FAT 需沿链表遍历，最坏 $O(k)$。inode 更优。
- **大文件支持**：FAT32 单文件上限 4 GB（32 位 FAT 表项）；inode 多级索引可达 TB 级。
- **可靠性**：FAT 表集中存放，一处损坏可能影响大量文件；inode 分散存储，故障局部化，且配合日志可保证一致性。

**结论**：现代系统普遍采用 inode/extent/B 树型设计。

</details>

### 例题 3：日志模式与崩溃恢复

**题目**：在 ext4 `ordered` 模式下，一次「先写数据块、再更新元数据并提交日志」的操作在步骤之间崩溃，恢复后可能出现哪些状态？

<details>
<summary>Check Solution</summary>

**解析**：

- 若在 **数据块写完、元数据未提交** 时崩溃：日志无该事务记录，恢复时元数据维持原状，文件**看不到**新数据，但**保持一致**。
- 若在 **元数据已提交、检查点未完成** 时崩溃：恢复时 **重放** 已提交事务，元数据更新，由于 `ordered` 保证数据先于元数据落盘，文件能正确读到新数据。
- **关键点**：`ordered` 模式保证了「不会出现元数据指向未写入的垃圾数据块」这一最危险的幻读。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：位图分配的开销

**题目**：一个 1 TB 的磁盘，块大小 4 KB，采用位图管理空闲空间。求位图占用的存储空间。

<details>
<summary>Check Solution</summary>

**解析**：

块数 $= 1\,\text{TB} / 4\,\text{KB} = 2^{40}/2^{12} = 2^{28} = 268435456$ 块。

位图大小 $= 2^{28}\ \text{bit} = 2^{28}/8\ \text{字节} = 2^{25} = 33554432\ \text{字节} \approx 32\ \text{MB}$。

**结论**：位图开销约为磁盘容量的 $1/32768$，可忽略不计，这正是位图被广泛采用的原因。

</details>

### 练习 2：RAID 5 容量与性能

**题目**：5 块 4 TB 磁盘组成 RAID 5，求可用容量；若一块盘故障，重建期间系统性能会如何变化？

<details>
<summary>Check Solution</summary>

**解析**：

- 可用容量 $= (5-1)\times4\ \text{TB} = 16\ \text{TB}$（1 块盘的空间用于分布奇偶校验）。
- 重建时需读取其余 4 块盘的全部数据重建故障盘，造成**大量顺序读 I/O**，会显著挤占正常读性能；同时阵列降级，任何再次故障都将导致数据全失，故重建窗口是 RAID 5 最脆弱的阶段。

</details>

### 练习 3：链接计数与硬链接

**题目**：给定 `/home/a/file` 的 inode 链接计数为 3，解释可能的目录结构，并说明删除其中一个硬链接后 inode 是否被回收。

<details>
<summary>Check Solution</summary>

**解析**：

- 链接计数为 3 表示有 3 个目录项指向同一 inode，例如 `/home/a/file`、`/home/b/link1`、`/backup/link2`（跨目录甚至跨挂载点前的同一文件系统内）。
- 删除其中一个硬链接只会执行「目录项移除 + 链接计数减 1」，inode 与数据块**仍然存在**。
- 只有当链接计数减到 0 **且** 没有进程打开该文件时，文件系统才回收 inode 与数据块。硬链接不能跨文件系统、不能指向目录（避免环）。

</details>
