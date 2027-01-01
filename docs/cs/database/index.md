---
title: 数据库系统 (Database Systems)
description: 从关系代数、SQL、范式设计到事务、索引、存储引擎与 NoSQL 的系统化教材
---


# 数据库系统：从关系代数到存储引擎

> **教材化导言**：数据库系统是计算机科学中"理论最优雅、工程最粗犷"的领域之一——它的上层是 Codd 基于集合论与谓词逻辑构建的关系模型，它的下层是 B+ 树、LSM-Tree、WAL 与缓冲池等硬核存储机制。本教程将沿着"**数学定义 → 机制量化 → 工程实现**"的主线，构建一个从 $\sigma/\pi/\bowtie$ 关系代数到 InnoDB Page、从 Armstrong 公理到 MVCC 版本链的完整**知识体系**。学习本板块需要具备离散数学（集合、关系、逻辑）、数据结构（树、哈希）与操作系统（内存、I/O、并发）的前置知识。

<KnowledgeCard type="info" title="体系化标准">

本课程遵循 **《数据库系统概念》(Silberschatz)** 的经典理论框架，结合 **CMU 15-445** 的实现逻辑与 **《高性能 MySQL》** 的工程经验，强调从"形式化定义"到"代价量化"再到"可验证执行计划"的方法论。凡涉及性能的主张，均须以**代价模型或复杂度上界**给出可证伪的结论。

</KnowledgeCard>

---

## 核心维度 (Core Dimensions)

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Database class="solknow-icon" /> 维度 I：关系模型与查询语言</h3>
    <p>以集合论与一阶谓词逻辑为基座，建立声明式查询与过程式代数的等价桥梁。</p>
    <ul>
      <li><a href="./relational-theory">关系型数据库理论</a></li>
      <li><a href="./sql-basics">SQL 语言详解</a></li>
      <li><a href="./design-normalization">数据库设计与范式</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Lock class="solknow-icon" /> 维度 II：事务与并发控制</h3>
    <p>以可串行化为正确性判据，量化隔离级别的异常现象与恢复算法的正确性。</p>
    <ul>
      <li><a href="./transactions">事务与并发控制</a></li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><TreeDeciduous class="solknow-icon" /> 维度 III：索引与存储引擎</h3>
    <p>从 B+ 树高度上界到 LSM-Tree 读写放大权衡，剖析数据的物理组织。</p>
    <ul>
      <li><a href="./indexing-optimization">索引与查询优化</a></li>
      <li><a href="./storage-engines">存储引擎原理</a></li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Globe class="solknow-icon" /> 维度 IV：分布式与 NoSQL</h3>
    <p>在 CAP/PACELC 约束下，权衡一致性、可用性与分区容忍度。</p>
    <ul>
      <li><a href="./nosql">NoSQL 数据库</a></li>
      <li><a href="./data-warehousing">数据仓库与大数据</a></li>
    </ul>
  </div>
</div>

---

## 学习范式 (Pedagogy)

1.  **形式化优先**：每一章均以数学定义或不变量（Invariant）为起点，例如关系的集合定义 $R \subseteq D_1 \times \dots \times D_n$、B+ 树高度上界 $h \le \log_{\lceil m/2 \rceil} N$。
2.  **机制量化**：对索引、连接、压缩等机制给出复杂度或代价模型，拒绝"经验感觉"式的性能判断。
3.  **可执行验证**：配套完整 SQL/C++ 示例，并强调以 `EXPLAIN` 执行计划作为优化结论的实证依据。

---

## 数据库系统全景架构 (System Architecture)

数据库系统自上而下分为若干层次，每一层把下层的复杂性封装为更简洁的抽象：

```text
┌───────────────────────────────────────────┐
│  应用层 (Application)                       │  业务逻辑、ORM、连接池
├───────────────────────────────────────────┤
│  接口层 (SQL / API Interface)               │  语句解析、协议处理
├───────────────────────────────────────────┤
│  查询处理器 (Query Processor)               │
│   ┌────────┐  ┌────────┐  ┌────────┐        │  解析 → 重写 → 优化 → 执行
│   │ 解析器 │→│ 重写器 │→│ 优化器 │  ──▶ 执行器 │
│   └────────┘  └────────┘  └────────┘        │
├───────────────────────────────────────────┤
│  事务管理器 (Transaction Manager)           │  锁 / MVCC / 日志 / 恢复
├───────────────────────────────────────────┤
│  存储引擎 (Storage Engine)                  │  Buffer Pool / B+ Tree / LSM
├───────────────────────────────────────────┤
│  物理存储 (Disk Storage)                    │  表空间 / 日志文件 / 索引文件
└───────────────────────────────────────────┘
```

**纵向贯穿的两条主线**：其一是**声明式查询 → 物理执行的翻译**（查询处理器），其二是**并发与故障下的状态一致性**（事务管理器）。本板块的子页正是沿这两条主线展开。

## 数据管理技术的演进 (Evolution)

```text
1960s  层次/网状模型 (IMS, IDMS)      —— 指针导航, 物理耦合强
1970   Codd 提出关系模型              —— 声明式, 数学基础
1980s  SQL 标准化, B+ 树索引           —— 工业普及
1990s  数据仓库, OLAP, 星型模型         —— 分析型负载兴起
2000s  分布式 NoSQL, CAP, 最终一致      —— 规模与可用性驱动
2010s  NewSQL / 分布式 SQL (Spanner)   —— 兼顾 ACID 与水平扩展
2020s  HTAP, 向量化执行, 云原生数据库    —— 混合负载与弹性
```

## 核心概念地图 (Concept Map)

| 术语 | 一句话定义 | 所在子页 |
|------|-----------|----------|
| 关系 (Relation) | 域上笛卡尔积的子集 | [关系型数据库理论](./relational-theory) |
| 函数依赖 (FD) | $X$ 唯一决定 $Y$，范式判定基石 | [数据库设计与范式](./design-normalization) |
| 可串行化 (Serializable) | 并发结果等价于某串行调度 | [事务与并发控制](./transactions) |
| MVCC | 多版本并发控制，读写不阻塞 | [事务与并发控制](./transactions) |
| B+ 树 | 平衡多路查找树，索引默认结构 | [索引与查询优化](./indexing-optimization) |
| LSM-Tree | 日志结构合并树，写优化引擎 | [存储引擎原理](./storage-engines) |
| CAP | 分区容忍下一致性/可用性二选一 | [NoSQL 数据库](./nosql) |
| Quorum | $R+W>N$ 保证强一致读 | [NoSQL 数据库](./nosql) |

## 各子页定位与先修关系 (Module Map)

| 子页 | 核心产出 | 直接前置 |
|------|----------|----------|
| [关系型数据库理论](./relational-theory) | 关系代数、演算、Armstrong 公理 | 离散数学 |
| [SQL 语言详解](./sql-basics) | DDL/DML/窗口函数/执行计划 | 关系代数 |
| [数据库设计与范式](./design-normalization) | 1NF~5NF、无损分解、维度建模 | 函数依赖 |
| [事务与并发控制](./transactions) | 2PL/MVCC/ARIES/2PC | 操作系统并发 |
| [索引与查询优化](./indexing-optimization) | B+ 树、代价模型、重写规则 | 数据结构、算法 |
| [存储引擎原理](./storage-engines) | 页格式、LSM、InnoDB、列存 | 磁盘 I/O、缓存 |
| [NoSQL 数据库](./nosql) | CAP、四类 NoSQL、选型 | 分布式基础 |

## 学习路线 (Learning Path)

```text
阶段一 · 理论奠基
  关系代数 → 关系演算 → 函数依赖与 Armstrong 公理

阶段二 · 语言与设计
  SQL 全栈 → 范式判定与分解 → OLTP/OLAP 建模

阶段三 · 系统实现
  事务与并发控制 → B+ 树与代价模型 → 存储引擎与缓冲池

阶段四 · 分布式扩展
  CAP/PACELC → NoSQL 四类模型 → NewSQL 与分布式事务
```

建议按"**先形式化、再实现、后权衡**"的顺序推进；每一阶段结束时，用一道综合题自测该阶段的核心不变量是否真正掌握。

## 常见误区 (Common Pitfalls)

1.  **把索引当万能药**：低基数列建索引可能反不如全表扫描；复合索引须遵循最左前缀。
2.  **混淆逻辑与物理执行顺序**：`SELECT` 的书写顺序与逻辑执行顺序（`FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY`）不同。
3.  **误解隔离级别**：`READ COMMITTED` 仍有不可重复读与幻读；`REPEATABLE READ` 仍可能有写偏斜。
4.  **重形式而轻代价**：理论上"更优"的连接顺序，在具体数据分布与统计信息下未必最优，须以 `EXPLAIN` 验证。
5.  **盲目反范式**：冗余换来的性能提升，可能被写放大的同步成本抵消。

## 环境与实验建议 (Lab Setup)

本板块的验证以 **MySQL 8.x / PostgreSQL 15+** 为主，配合命令行与执行计划分析：

```bash
# 连接与基本元数据
mysql -u root -p solknow
SHOW TABLE STATUS;
SHOW INDEX FROM Student;

# 执行计划与统计
EXPLAIN FORMAT=JSON SELECT ...;
ANALYZE TABLE Student;      -- 刷新统计信息

# 慢查询
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 0.5;
```

对于 LSM-Tree 与 NoSQL 主题，建议用 **RocksDB / Redis / MongoDB** 做对照实验：同一工作负载分别在 B-Tree 与 LSM 引擎上运行，观察读写放大的差异。

## 关键不变量速查 (Invariants Cheatsheet)

| 主题 | 不变量 | 意义 |
|------|--------|------|
| 关系模型 | 元组唯一、属性原子 | 关系是集合，无重复、无嵌套 |
| 范式 | $X \to Y \Rightarrow X$ 超键（BCNF） | 消除更新异常 |
| B+ 树 | 所有叶子等深、$\lceil m/2 \rceil \le$ 度 $\le m$ | 保证 $O(\log N)$ 查找 |
| 事务 | 冲突可串行化 $\iff$ 优先图无环 | 并发正确性判据 |
| 恢复 | 数据页写盘前日志必先写盘（WAL） | 保证原子性与持久性 |
| 分布式 | $R + W > N$ | Quorum 强一致读 |

## 自测清单 (Self-Check)

完成本板块后，应能不查资料地完成下列任务：

1.  写出关系的数学定义，并说明为何关系中不允许出现重复元组。
2.  用 Armstrong 公理证明"分解律"，并给出属性闭包的计算过程。
3.  将给定的 SQL 查询翻译为关系代数表达式，并指出可下推的选择与投影。
4.  判定一个关系模式属于第几范式，并给出无损且保持依赖的 3NF 分解。
5.  由给定调度构造优先图，判断是否冲突可串行化。
6.  推导 B+ 树在所给页大小与键长下的高度上界，并估算点查 I/O 次数。
7.  对给定两表与内存大小，比较嵌套循环、排序归并、哈希连接的代价。
8.  解释 LSM-Tree 的读放大、写放大、空间放大的来源及 RUM 权衡。
9.  在 CAP 框架下论证某业务应选 CP 还是 AP，并给出 Quorum 配置。

## 推荐教材与在线资源 (References)

- 《数据库系统概念》(Database System Concepts) — Silberschatz, Korth, Sudarshan
- 《数据库系统实现》(Database System Implementation) — Garcia-Molina, Ullman, Widom
- 《高性能 MySQL》— Baron Schwartz 等
- 《MySQL 技术内幕：InnoDB 存储引擎》— 姜承尧
- 《Designing Data-Intensive Applications》— Martin Kleppmann
- CMU 15-445 / 15-721 Database Systems（课程讲义与实现项目）

---

<div class="solknow-center">
  <a class="VPButton big brand" href="./relational-theory">开始学习</a>
</div>
