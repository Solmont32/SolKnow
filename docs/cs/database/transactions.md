---
title: 事务与并发控制 (Transactions & Concurrency)
description: 从可串行化判定到 2PL、MVCC 与 ARIES 恢复的形式化教程
---


# 事务与并发控制：可串行化的形式化与工程实现

> **教材化导言**：事务是数据库保证"**并发正确性**"与"**故障可恢复性**"的核心抽象。它的理论支柱是**冲突可串行化**（一个调度正确 $\iff$ 存在等价的串行调度），它的工程支柱是 **2PL / MVCC / WAL / ARIES**。本页在**知识体系**中承接[关系型数据库理论](./relational-theory) §4.5 的 ACID 关系代数解释，向下游连接[存储引擎原理](./storage-engines)的日志与页管理。前置知识：并发、操作系统调度、图论（有向图判环）。

<KnowledgeCard type="info" title="核心定义">

**事务**是具有 ACID 四性的原子操作序列：
- **原子性 (Atomicity)**：全做或全不做。
- **一致性 (Consistency)**：状态转移保持完整性约束。
- **隔离性 (Isolation)**：并发结果等价于某串行顺序。
- **持久性 (Durability)**：提交后结果不因故障丢失。

**调度（Schedule）**是多个事务操作的一个交错排列；若其结果与某串行调度一致，则称**可串行化（Serializable）**——这是并发控制的**正确性判据**。

</KnowledgeCard>

---

## 1. 事务状态机与调度的形式化

### 1.1 状态机

```text
         ┌──────────┐  begin   ┌──────────┐
         │  ACTIVE  │─────────▶│ PARTIAL  │ (局部提交)
         └────┬─────┘          └────┬─────┘
              │ 故障                │ commit
              ▼                     ▼
         ┌──────────┐          ┌──────────┐
         │  FAILED  │          │ COMMITTED│
         └────┬─────┘          └──────────┘
              │ rollback/abort
              ▼
         ┌──────────┐
         │ ABORTED  │
         └──────────┘
```

### 1.2 冲突与可串行化

两个操作**冲突**当且仅当：属于不同事务、访问同一数据项、且至少一个是写。

> **定理（冲突可串行化）**：一个调度是冲突可串行化的，当且仅当其**优先图（Precedence Graph）无环**。

**优先图构造**：顶点为事务；若 $T_i$ 的某操作与 $T_j$ 的某操作冲突且 $T_i$ 在前，则加边 $T_i \to T_j$。**判环**可用拓扑排序，代价 $O(V+E)$。

### 1.3 ACID 形式化

| 性质 | 形式化 |
|------|--------|
| A | 事务映射 $f: S \to S \cup \{\bot\}$ 为全函数或恒等 |
| C | $\forall s \models \mathcal{C}:\ f(s) \models \mathcal{C}$ |
| I | 并发历史 $H$ 冲突等价于某串行历史 $H_s$ |
| D | 提交后 $f(s)$ 写入持久介质，恢复过程可重建 |

---

## 2. 锁与两阶段封锁 (2PL)

### 2.1 基本锁

- **共享锁 S (Shared)**：可读，多事务可同时持有。
- **排他锁 X (Exclusive)**：可读写，独占。
- **相容矩阵**：S-S 相容，其余互斥。

### 2.2 两阶段封锁 2PL

> **定义**：每个事务分**增长阶段**（只加锁）与**收缩阶段**（只解锁），两阶段不交叉。

> **定理**：任何遵守 2PL 的调度都是冲突可串行化的。

**证明思路**：设优先图中存在环 $T_1 \to T_2 \to \dots \to T_1$。每条边对应一次冲突加锁顺序，可推出锁点（lock point）的偏序矛盾，故无环，由 §1.2 定理得可串行化。$\blacksquare$

### 2.3 严格 2PL 与强严格 2PL

- **严格 2PL (Strict 2PL)**：持有全部 X 锁直到事务结束（提交/回滚）→ 避免级联回滚。
- **强严格 2PL**：提交前不释放任何锁（含 S 锁）。

### 2.4 死锁

**必要条件（Coffman）**：互斥、占有并等待、非抢占、循环等待。

| 手段 | 方法 |
|------|------|
| 预防 | 一次性加锁、按序加锁破坏循环等待 |
| 避免 | 等待图 + 时间戳（Wait-Die / Wound-Wait） |
| 检测 | 维护等待图，检测到环则选**牺牲者**回滚 |
| 恢复 | 回滚代价最小者（年轻事务优先） |

```text
Wait-Die:   老事务可等年轻事务; 年轻事务请求老事务锁则自杀(rollback)
Wound-Wait: 老事务可抢占(wound)年轻事务; 年轻事务等待老事务
```

---

## 3. 时间戳排序与 MVCC

### 3.1 时间戳排序 (Timestamp Ordering)

给每个事务分配时间戳 $TS(T)$，数据项维护 `read_ts` 与 `write_ts`。当 $TS(T) < \text{write\_ts}(Q)$ 时，$T$ 的读会读到"未来"的值，故 $T$ 重启动。**无锁但可能反复重启**。

### 3.2 MVCC：多版本并发控制

MVCC 为每个数据项保留**版本链**，读操作读取"快照时刻可见的版本"，实现**读写不阻塞**。

```text
版本链 (行 id=1):
  v3: [trx=30, value=300, next]  ← 最新
  v2: [trx=20, value=200, next]
  v1: [trx=10, value=100, next=NULL]  ← 最旧
```

**可见性规则（以 InnoDB RC/RR 为例）**：
1. 若版本的事务号 = 当前事务 → 可见（自己改的）。
2. 若版本的 `trx_id` 在活跃事务列表中 → 不可见（未提交）。
3. 若 `trx_id` 小于最小活跃事务号 → 可见（已提交）。
4. 否则沿版本链回溯，找到第一个可见版本。

**快照隔离 (Snapshot Isolation, SI)**：事务开始时拍快照，读快照、写新版本。SI 避免了脏读/不可重复读，但可能产生**写偏斜 (Write Skew)**——两个事务各读一致快照、写不冲突数据项，破坏约束。

---

## 4. 隔离级别与异常现象

| 隔离级别 | 脏读 | 不可重复读 | 幻读 | 实现 |
|----------|:----:|:----------:|:----:|------|
| READ UNCOMMITTED | ✓ | ✓ | ✓ | 无隔离 |
| READ COMMITTED | ✗ | ✓ | ✓ | 语句级快照 |
| REPEATABLE READ | ✗ | ✗ | 部分 | 事务级快照 + 间隙锁 |
| SERIALIZABLE | ✗ | ✗ | ✗ | 2PL / SSI |

- **脏读**：读到未提交数据。
- **不可重复读**：同一行两次读结果不同（被他人改了）。
- **幻读**：同一范围两次读出现"新行"。
- **写偏斜**：两写不冲突但逻辑相关，导致约束违反（需 SERIALIZABLE）。

---

## 5. 日志与恢复：WAL 与 ARIES

### 5.1 预写日志 WAL

> **WAL 规则**：任何数据页的修改在**写盘前**，其对应的日志记录必须先写盘（force log at commit）。

这是**持久性**与**原子性**的基石，也是 Undo/Redo 得以工作的前提。

### 5.2 ARIES 三阶段恢复

```text
Phase 1: Analysis（分析）
  - 从最近检查点(Checkpoint)扫描到日志末尾
  - 重建脏页表 (Dirty Page Table) 与事务表 (Transaction Table)
  - 找出崩溃时未完成事务 → 待 Undo

Phase 2: Redo（重做）
  - 从检查点起, 重放所有更新 (Repeating History)
  - 对每个更新, 若页面 LSN < 日志 LSN 则重做, 使恢复到崩溃前一刻状态

Phase 3: Undo（撤销）
  - 反向扫描, 回滚所有未提交事务
  - 写 CLR (Compensation Log Record), 保证 Undo 本身可恢复
```

**关键概念**：**LSN**（日志序列号）、**CLR**（补偿日志）确保 Undo 不重复执行。

### 5.3 Undo/Redo 日志

| 日志类型 | 内容 | 恢复动作 |
|----------|------|----------|
| Undo | 旧值 | 回滚时写回旧值 |
| Redo | 新值 | 重做已提交更新 |
| Undo/Redo | 新旧值 | 两者结合 |

---

## 6. 两阶段提交 2PC 与分布式一致性

```text
Coordinator            Participants
    │  ── prepare ──▶      │  (写日志, 锁资源)
    │  ◀── vote(yes/no) ─   │
    │                      │
    │  若全 yes:            │
    │  ── commit ──▶        │  (提交, 释放锁)
    │  ◀── ack ───          │
    │  否则: abort          │
```

**缺点**：阻塞式协议——协调者崩溃会使参与者长期持锁（阻塞）。**改进**：3PC、Paxos/Raft 复制、Spanner 的 TrueTime（见 [NoSQL 数据库](./nosql)）。

---

## 7. 教材化例题与解析

### 例题 1：优先图判可串行化

**题目**：调度 $H = r_1(A)\, w_2(A)\, r_1(B)\, w_1(B)\, w_2(B)$，判断是否冲突可串行化。

<details>
<summary>Check Solution</summary>

冲突分析：
- $r_1(A)$ 与 $w_2(A)$ 冲突（读-写），$T_1$ 在前 → 边 $T_1 \to T_2$。
- $r_1(B)$ 与 $w_2(B)$ 冲突，$T_1$ 在前 → 边 $T_1 \to T_2$。
- $w_1(B)$ 与 $w_2(B)$ 冲突（写-写），$T_1$ 在前 → 边 $T_1 \to T_2$。

优先图：$T_1 \to T_2$，**无环** → 冲突可串行化，等价于串行顺序 $T_1, T_2$。

</details>

### 例题 2：2PL 加锁分析

**题目**：$T_1: read(A), write(A)$；$T_2: read(A), write(A)$。给出一个遵守严格 2PL 的交错调度。

<details>
<summary>Check Solution</summary>

```text
T1: XL(A)          ... read(A) write(A) ... Unlock(A) [commit]
T2:            (等待) ... XL(A) read(A) write(A) Unlock(A) [commit]
```

$T_2$ 因 $T_1$ 持有 X 锁而阻塞，直到 $T_1$ 提交释放锁。结果等价于串行 $T_1, T_2$，满足严格 2PL。

</details>

### 例题 3：写偏斜

**题目**：约束"两账户余额之和 ≥ 0"。$T_1$ 读 $A,B$ 后扣 $A$；$T_2$ 读 $A,B$ 后扣 $B$，各写成 $A=-1, B=-1$（初始各 $100$）。在 SI 下是否安全？

<details>
<summary>Check Solution</summary>

SI 下两事务写不同数据项，无写冲突，均可提交。但结果 $A=-1, B=-1$ 之和为 $-2 < 0$，违反约束——即**写偏斜**。SI 无法阻止。需使用 **SERIALIZABLE**（如 PostgreSQL SSI）或显式加锁（对读到的一行加锁）。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：隔离级别选择

**题目**：某报表需在一次查询内看到一致快照，且不能加锁阻塞写。应选哪个隔离级别？

<details>
<summary>Check Solution</summary>

选 **REPEATABLE READ / Snapshot Isolation**。事务级快照保证查询内一致（无不可重复读），且读不阻塞写（MVCC）。若还需排除幻读/写偏斜，则升级为 SERIALIZABLE。

</details>

### 练习 2：ARIES Redo 起点

**题目**：为什么 ARIES 的 Redo 阶段要从检查点开始而不是从日志头？

<details>
<summary>Check Solution</summary>

检查点已把部分脏页刷盘并记录了脏页表与活跃事务表。从检查点起重做可跳过已持久化的更新，使恢复时间只与"最后一个检查点之后的日志量"成正比，避免全量重放。Redo 从检查点中的 `RecLSN` 开始即可。

</details>

### 练习 3：2PC 阻塞

**题目**：协调者在发出 prepare 后、commit 前崩溃，参与者状态如何？

<details>
<summary>Check Solution</summary>

参与者已投 yes 并持有锁，处于"不确定态"，既不能提交也不能回滚，只能阻塞等待协调者恢复。这是 2PC 的**阻塞问题**。解决：引入超时+恢复协调者日志重放，或用 Raft 复制协调者状态。

</details>
