---
title: 存储引擎原理 (Storage Engine Internals)
description: 从页格式、B-Tree/LSM-Tree 到 InnoDB 与列存的底层教程
---


# 存储引擎原理：数据如何在磁盘上组织

> **教材化导言**：存储引擎是数据库的"**地基**"——上层的索引、事务、查询优化最终都要落到"**页如何布局、如何读写、如何保证崩溃一致**"这些物理问题上。本页在**知识体系**中承接[索引与查询优化](./indexing-optimization)的 B+ 树结构，向下解释[事务与并发控制](./transactions)的 WAL/恢复机制。前置知识：磁盘 I/O、操作系统页缓存、缓存替换算法。

<KnowledgeCard type="info" title="核心定义">

**页（Page）**是存储引擎读写磁盘的最小单位（InnoDB 默认 16KB）。所有 I/O 以页为粒度，这是"读放大/写放大"概念的根源：改一行也要读写整页。

**两条实现主线**：
- **B-Tree 类**（InnoDB）：原地更新页，读优化，随机写。
- **LSM-Tree 类**（RocksDB/HBase）：追加写 + 后台归并，写优化，牺牲读。

</KnowledgeCard>

---

## 1. 页与记录格式

### 1.1 堆文件与 Slotted Page

记录在页内以**槽页（Slotted Page）**组织，页头维护槽数组指向记录偏移，支持记录的增删与紧凑。

```text
+--------+----------------------------------------+--------+
| Header |        Free Space                      | Slot   |
| (元数据)|    ← 记录区向右增长   槽区向左增长 →     | Array  |
+--------+----------------------------------------+--------+
   ptr1→[记录1]  ptr2→[记录2]  ...          [slot n ... slot 1]
```

### 1.2 行式 vs 列式

| 维度 | 行存 (Row) | 列存 (Column) |
|------|-----------|--------------|
| 布局 | 一行连续 | 一列连续 |
| 点查 | 快（一次读全行） | 慢（需拼行） |
| 分析聚合 | 慢（读多余列） | 快（只读相关列 + 压缩） |
| 压缩 | 弱（列类型混杂） | 强（同列同类型，RLE/字典） |
| 场景 | OLTP | OLAP |

---

## 2. B-Tree 引擎：原地更新

- 数据页构成 B+ 树，叶子 = 聚簇数据。
- 更新**原地修改**页，脏页由缓冲池延迟刷盘。
- 优点：等值/范围点查快、读放大低。
- 缺点：**随机写**，写放大高（页内整理、页分裂）。

---

## 3. LSM-Tree：日志结构合并

### 3.1 写路径

```text
Write ──▶ WAL (顺序追加) ──▶ MemTable (内存有序, 如跳表)
                                     │ 达到阈值 flush
                                     ▼
                              L0 SSTable (磁盘有序文件)
                                     │ compaction
                                     ▼
                       L1 ──▶ L2 ──▶ ... Ln (逐层归并)
```

### 3.2 各组件

- **MemTable**：内存有序结构（内存表），最新数据优先。
- **SSTable**：不可变的、按键有序的磁盘文件，配 Bloom Filter 加速存在性判断。
- **Compaction**：后台把多层 SSTable 归并（merge sort），丢弃被覆盖/删除的旧版本。

### 3.3 读路径与读放大

读一个键需从 MemTable 逐层向下查找，直到命中：L0 层文件重叠，最坏需查**所有 L0 文件 + 每层一个文件**，故**读放大** $O(\text{层数} \times \text{每层文件数})$。

### 3.4 读写放大权衡

| 指标 | 含义 | LSM 特征 |
|------|------|----------|
| **写放大 (WA)** | 实际写盘字节 / 逻辑写入字节 | compaction 反复重写 → WA 高 |
| **读放大 (RA)** | 一次读需检查的文件数 | 多层查找 → RA 高 |
| **空间放大 (SA)** | 磁盘占用 / 有效数据 | 旧版本未及时清理 → SA 高 |

**RUM 猜想**：读放大、写放大、空间放大三者无法同时最优，只能取其二。

### 3.5 分层/分级 Compaction

| 策略 | 特点 |
|------|------|
| Leveled（分层） | 每层大小比 ~10x，单文件不重叠，RA 低，WA 高 |
| Tiered（分级） | 每层多文件重叠，WA 低，RA 高 |
| 混合 | 上层 tiered、下层 leveled，折中 |

### 3.6 B-Tree vs LSM-Tree

| 维度 | B-Tree | LSM-Tree |
|------|--------|----------|
| 写模式 | 原地随机写 | 顺序追加写 |
| 点查 | 稳定 $O(\log N)$ | 受层数影响，需 Bloom |
| 范围扫描 | 好（叶链） | 需多路归并 |
| 写吞吐 | 受随机 I/O 限 | 高（顺序写） |
| 空间放大 | 较小 | 较大（多版本） |
| 代表 | InnoDB, PostgreSQL | RocksDB, HBase, Cassandra |

---

## 4. 缓冲池与 I/O

### 4.1 缓冲池 (Buffer Pool)

以页为单位的**内存缓存**，命中则免磁盘 I/O。核心问题是替换策略。

- **LRU**：易被全表扫描污染（扫描把热页挤出）。
- **LRU-K / 2Q**：记录第 K 次访问时间，热页才进主区，抗扫描污染。
- **InnoDB**：分区 LRU（young/old 区，old 占比约 37%），执行大扫描时控制淘汰。

### 4.2 mmap I/O

把文件映射到进程地址空间，由 OS 缺页机制按需读页。**优点**：简化代码、利用 OS 页缓存。**缺点**：页错误不可控、崩溃时脏页刷盘顺序难保证，故 InnoDB 自管缓冲池而非依赖 mmap。

### 4.3 双写缓冲 (Doublewrite Buffer)

**问题**：16KB 页写盘若中途崩溃，会留下"**撕裂页（torn page）**"（半新半旧），Redo 无法恢复（因 Redo 基于页完整）。

**方案**：写数据页前先顺序写入 doublewrite 区，再写实际位置。崩溃后若发现页损坏，从 doublewrite 副本恢复。

```text
1. 脏页 ──▶ Doublewrite Buffer (顺序写)
2. Doublewrite ──▶ 表空间实际位置
3. 若中途崩溃 → 从 Doublewrite 副本还原完整页
```

---

## 5. InnoDB 体系结构

```text
┌──────────────── 内存 Memory ────────────────┐
│ Buffer Pool (数据页/索引页)                  │
│ Redo Log Buffer   Undo   Change Buffer      │
│ Adaptive Hash Index                          │
└──────────────────┬──────────────────────────┘
                   │
┌──────────────── 磁盘 Disk ───────────────────┐
│ ibdata / .ibd (表空间, 聚簇索引)             │
│ Redo Log (ib_logfile, 循环写)                │
│ Undo Log (回滚段)   Doublewrite              │
│ Binlog (Server 层, 逻辑日志)                 │
└──────────────────────────────────────────────┘
```

- **Redo Log**：物理日志，记录"页的物理修改"，循环写，保证崩溃后重做已提交事务。
- **Undo Log**：记录旧值，支持 MVCC 版本链与回滚。
- **Change Buffer**：对非唯一二级索引的更新先缓存，待读入页时合并，减少随机读。
- **两阶段提交**：`prepare`（写 redo）→ 写 binlog → `commit`（写 redo commit），保证 redo 与 binlog 一致。

---

## 6. 列存与向量化执行

### 6.1 列式格式

**Parquet**：按行组（Row Group）→ 列块（Column Chunk）→ 页组织，每列独立压缩与统计（min/max），支持谓词下推跳过整组。

```text
Parquet Layout:
File
 ├─ RowGroup0
 │   ├─ Column(a): [Page][Page]... (含 min/max/nullcount 统计)
 │   ├─ Column(b): ...
 │   └─ Column(c): ...
 └─ RowGroup1 ...
```

**ORC**：类似，额外支持复杂索引与轻量级索引（每 10000 行一个 stride）。

### 6.2 压缩编码

| 编码 | 适用 |
|------|------|
| 字典编码 (Dictionary) | 低基数枚举 |
| RLE (Run-Length) | 连续重复值 |
| 位打包 (Bit-Packing) | 小整数范围 |
| Delta | 递增/时序 |

### 6.3 向量化执行

传统执行是**一行一算子**（火山模型），函数调用开销大。**向量化**按**批（batch，如 1024 行）**处理，循环内连续操作、利于 CPU 流水线与 SIMD。

```text
火山模型:  for each row: op(row)           # 每行一次虚函数调用
向量化:    for each batch: op(batch[])     # 批内 SIMD, 无分支
```

---

## 7. 教材化例题与解析

### 例题 1：写放大估算

**题目**：LSM 采用分层 compaction，层大小比 10x，最多 7 层。估算最坏写放大。

<details>
<summary>Check Solution</summary>

每条记录最终从 L0 归并到 Ln，每层约被重写一次。最坏情况下记录在每层都参与一次 compaction，故写放大 $\approx$ 层数 $\approx 7$（若层间比更小或数据量大则更高）。这解释为何 LSM 写放大常达 10~30 倍。降低层数或采用 tiered 策略可减小 WA。

</details>

### 例题 2：撕裂页

**题目**：为什么仅靠 Redo Log 不能恢复断电时的 16KB 页写入？

<details>
<summary>Check Solution</summary>

断电可能使页只写入一半（页内部分扇区旧、部分新），即"撕裂页"。Redo 是**物理逻辑日志**，其重做假设页的结构是完整的（如"页内偏移 100 处改值"）。若页本身结构损坏，则无法定位与重做。故需 **Doublewrite** 先落一份完整副本，崩溃时用副本还原整页后再 Redo。

</details>

### 例题 3：RUM 权衡

**题目**：某系统读多写少，LSM 读放大大（多层次查找）。应如何调整？

<details>
<summary>Check Solution</summary>

采用 **Leveled Compaction**（每层单文件不重叠）+ **增大 Bloom Filter 位宽**降低误判 + **减小最大层数/增大层比**使层次更少。读放大下降，但写放大上升。因负载读多写少，此权衡合理，符合 RUM 只能取其二。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：行存 vs 列存

**题目**：`SELECT AVG(salary) FROM Emp WHERE dept='Eng'` 在行存与列存上各需读取多少？假设 100 万行，20 列。

<details>
<summary>Check Solution</summary>

行存需读全部 20 列（至少 `salary`、`dept` 所在行的全部列）→ 约 100 万行 × 20 列。列存只需读 `salary` 与 `dept` 两列 → 约 100 万 × 2，且同列压缩率高，I/O 显著更低。故 OLAP 聚合场景列存优势明显。

</details>

### 练习 2：缓冲池替换

**题目**：为何纯 LRU 在数据库场景表现差？如何改进？

<details>
<summary>Check Solution</summary>

一次全表扫描会把大量"一次性访问"的页塞进 LRU 头部，把真正的热页挤出，造成**缓存污染**。改进：**LRU-K**（仅当第 K 次访问才晋升主区）、**2Q**（分测区与主区）、或 InnoDB 的**分区 LRU**（新页先入 old 区，约 37% 占比，二次访问才升 young）。

</details>

### 练习 3：Change Buffer 收益

**题目**：更新非唯一二级索引时，Change Buffer 如何减少 I/O？

<details>
<summary>Check Solution</summary>

非唯一二级索引的更新无法像唯一索引那样在内存判定唯一性，需读入磁盘页。Change Buffer 把多个更新**暂存内存**，当该页因其他原因被读入时批量合并写回，把多次随机读合并为一次，显著减少随机 I/O。代价是崩溃恢复更复杂（需随 redo 一起恢复）。

</details>
