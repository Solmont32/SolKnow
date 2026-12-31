---
title: NoSQL 数据库 (NoSQL Databases)
description: 从 CAP/PACELC 到键值、文档、列族、图与时序库的选型教程
---


# NoSQL 数据库：分布式妥协下的数据模型

> **教材化导言**：当数据规模与并发突破单机关系库的边界时，分布式系统理论（CAP/PACELC）开始主宰设计。NoSQL 不是"不用 SQL"，而是**在一致性、可用性、分区容忍度之间做出显式取舍**，并匹配特定的数据模型（键值/文档/列族/图/时序）。本页在**知识体系**中承接[事务与并发控制](./transactions)的分布式 2PC/Raft，横向对比[存储引擎原理](./storage-engines)的 LSM-Tree。前置知识：分布式系统基础、哈希、共识算法。

<KnowledgeCard type="info" title="核心定义">

**CAP 定理**：分布式系统在网络分区（P）发生时，无法同时满足**一致性 C**（线性一致）与**可用性 A**，只能在 C 与 A 之间取舍。

**PACELC**：在无分区（E, Else）时，仍需在**延迟 L** 与**一致性 C** 之间权衡。即：$\text{If Partition} \to \text{C or A, Else} \to \text{L or C}$。

**BASE**：Basically Available、Soft state、Eventually consistent——弱化强一致以换取可用性与扩展性。

</KnowledgeCard>

---

## 1. 分布式理论基础

### 1.1 CAP 的取舍谱系

```text
           CP (分区时保一致, 牺牲可用)
          /                              \
   MongoDB(主)  HBase  ZooKeeper    Cassandra  Dynamo  Riak
          \                              /
           AP (分区时保可用, 牺牲强一致)
```

### 1.2 一致性模型

| 模型 | 保证 |
|------|------|
| 强一致 / 线性一致 | 读写如同单副本 |
| 顺序一致 | 全局单一操作序 |
| 因果一致 | 因果相关的操作有序 |
| 最终一致 | 无更新后副本最终收敛 |

### 1.3 Quorum 读写（Dynamo 风格）

设副本数 $N$、写确认数 $W$、读确认数 $R$：

$$R + W > N \Rightarrow \text{强一致读}$$

- $W=N$：写强一致，牺牲写可用性。
- $R=1, W=1$：高可用，最终一致。
- 典型 $N=3, W=2, R=2$：强一致且容忍 1 节点故障。

**向量时钟（Vector Clock）**：为每个副本维护计数器向量，用于检测并发写与冲突（"因果关系"判定）。

### 1.4 一致性哈希

将节点与键都映射到环 $\left[0, 2^{32}\right)$，键顺时针找第一个节点。**虚拟节点**解决数据倾斜（每物理节点对应多个虚拟节点）。

```text
        0
       /   \
  nodeC     nodeA
     |   key→ |   (key 落在 nodeA 与 nodeB 之间 → 归 nodeB)
       \   /
       nodeB
```

---

## 2. 键值存储：Redis

### 2.1 数据结构

| 类型 | 底层结构 | 典型用途 |
|------|----------|----------|
| String | SDS | 缓存、计数器 |
| Hash | 哈希表 / listpack | 对象属性 |
| List | quicklist | 队列、时间线 |
| Set | 哈希表 / intset | 去重 |
| ZSet | 跳表 + 哈希 | 排行榜、延时队列 |
| HyperLogLog | 概率计数 | UV 统计 |

### 2.2 持久化

| 方式 | 原理 | 特点 |
|------|------|------|
| **RDB** | 定时快照（fork + COW） | 恢复快、可能丢数据 |
| **AOF** | 追加写命令日志 | 丢数据少、文件大、恢复慢 |
| **混合** | RDB 全量 + AOF 增量 | 兼顾二者 |

```text
RDB:   BGSAVE → fork 子进程写 dump.rdb (copy-on-write)
AOF:   appendonly yes; 每写命令追加 → 重写(rewrite)压缩
```

Redis 集群用 **哈希槽（16384 slots）** 分片，非一致性哈希。

---

## 3. 文档数据库：MongoDB

### 3.1 BSON 与模式

文档以 **BSON**（二进制 JSON）存储，天然支持嵌套与数组，**动态模式（Schema-less）**。

```javascript
{
  _id: ObjectId("..."),
  name: "Alice",
  age: 25,
  address: { city: "Shanghai", zip: "200000" },
  tags: ["db", "nosql"]
}
```

### 3.2 索引

- 支持单字段、复合、多键（数组）、文本、地理空间（`2dsphere`）索引。
- MongoDB 4.2+ 支持**多文档事务**（副本集内）。

### 3.3 聚合管道 (Aggregation Pipeline)

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },                    // 过滤
  { $group: { _id: "$custId", total: { $sum: "$amt" } } },  // 分组
  { $sort: { total: -1 } },                          // 排序
  { $limit: 10 }                                     // 取前 10
])
```

管道各阶段流式处理，`$match` 需前置以利用索引。

---

## 4. 列族数据库：HBase / Cassandra

### 4.1 数据模型

- **列族（Column Family）**：一组列的集合，同一列族的列物理存储在一起。
- 行键（Row Key）**字典序**排序，适合范围扫描。
- 存储层为 **LSM-Tree**（MemStore + HFile/SSTable）。

```text
RowKey        CF:info                        CF:metric
user:1001     name=Alice, age=25             logins=42
user:1002     name=Bob                       logins=7
```

### 4.2 Cassandra 一致性

- **无主（masterless）** 架构，任何节点可协调。
- **Quorum 读写**：`CONSISTENCY QUORUM`，$R+W>N$ 保证强一致。
- **Hinted Handoff** 与 **读修复（Read Repair）** 实现最终一致。

```sql
-- CQL
INSERT INTO users (id, name) VALUES (uuid(), 'Alice');
SELECT * FROM users WHERE id = ? CONSISTENCY QUORUM;
```

---

## 5. 图数据库：Neo4j

### 5.1 属性图模型

- **节点（Node）** + **关系（Relationship）**（有向、带类型）+ **属性（Property）**。
- **免索引邻接（Index-free adjacency）**：每个节点直接持有邻接边指针，遍历代价 $O(1)$ 每跳。

### 5.2 Cypher 查询

```cypher
// 查找 Alice 的朋友的朋友
MATCH (a:Person {name:'Alice'})-[:FRIEND]->(f)-[:FRIEND]->(ff)
RETURN ff.name;

// 最短路径
MATCH p = shortestPath((a:Person {name:'Alice'})-[*]-(b:Person {name:'Bob'}))
RETURN p;
```

**适用**：社交网络、知识关系、推荐、反欺诈（多跳关系查询远优于关系库的递归 JOIN）。

---

## 6. 时序数据库与选型

### 6.1 时序库（InfluxDB / TimescaleDB）

针对"时间戳 + 标签 + 度量"优化：**时间戳有序**、按时间分区/分片、**高压缩**（Delta + RLE）、自动降采样（Downsampling）与保留策略（Retention）。

```text
measurement, tag=value field=value timestamp
cpu, host=web1, region=us usage_idle=92.5 1700000000000000000
```

### 6.2 选型决策矩阵

| 需求 | 推荐 | 理由 |
|------|------|------|
| 缓存/会话/计数 | Redis | 内存、极低延迟 |
| 半结构化文档 | MongoDB | 动态模式、嵌套 |
| 海量写 + 宽表 | HBase/Cassandra | LSM、水平扩展 |
| 多跳关系 | Neo4j | 图遍历 |
| 监控指标 | InfluxDB | 时序压缩、降采样 |
| 强一致 + 事务 | PostgreSQL / Spanner | ACID、SQL |

---

## 7. NewSQL 与分布式事务

- **Raft / Paxos**：通过多数派复制日志达成共识，提供线性一致与容错。
- **Spanner**：用 **TrueTime**（GPS+原子钟，返回时间区间 $[t_{earliest}, t_{latest}]$）实现**外部一致性**。写提交前等待 $t_{latest}$ 过去（commit-wait），从而用物理时钟界定全局顺序。

```text
TrueTime.now() = [t - ε, t + ε]   (ε = 不确定性区间)
写入提交: commit-wait 直到 now.earliest > s (指派时间戳)
```

- **TiDB / CockroachDB**：Raft + MVCC + 时间戳（HLC），提供分布式 ACID 与 SQL。

---

## 8. 教材化例题与解析

### 例题 1：CAP 选择

**题目**：一个跨机房部署的库存扣减系统，要求"绝不能超卖"，应选 CP 还是 AP？

<details>
<summary>Check Solution</summary>

应选 **CP**。"绝不超卖"是强一致要求（线性一致），宁可牺牲分区期间的可用性（拒绝部分写），也不能让两个分区各自成功扣减。可用 Raft/Paxos 复制 + 多数派提交；分区时少数派拒绝写入。若选 AP，则分区下两方各自可写，合并时冲突无法自动裁决，可能超卖。

</details>

### 例题 2：Quorum 计算

**题目**：$N=5$，要求容忍 2 个节点故障且读强一致，$W$、$R$ 至少取多少？

<details>
<summary>Check Solution</summary>

容忍 2 个故障要求写集合 $W \ge 3$（多数派，即 $N-2$）。强一致要求 $R+W>N=5$，取 $W=3$ 时 $R \ge 3$。故 $W=R=3$。这样任一写至少落在 3 个副本，任读至少访问 3 个，读集合与写集合必有交集，保证读到最新值。

</details>

### 例题 3：模型选型

**题目**：社交 App 需支持"共同好友""3 度人脉"查询，选关系库还是图库？

<details>
<summary>Check Solution</summary>

选 **图数据库**（Neo4j）。"3 度人脉"在关系库中需多次自连接或递归 CTE，代价随深度指数/高次方增长；而图库借助**免索引邻接**，每跳 $O(1)$ 指针跳转，多跳查询代价与深度线性相关。关系库在此类多跳关系上**连接爆炸**。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：最终一致冲突合并

**题目**：同一购物车在两副本中并发加入不同商品，合并策略有哪些？

<details>
<summary>Check Solution</summary>

1. **最后写入胜出 (LWW)**：按时间戳取新——简单但可能丢失一方数据。
2. **并集合并 (OR-Set, CRDT)**：把两副本的添加项取并集，删除用墓碑标记。适合"加入商品"这类可交换操作，保证最终收敛。
3. **向量时钟检测并发**：判定是否真并发，交由应用层合并。

推荐用 CRDT（无冲突复制数据类型）实现自动收敛。

</details>

### 练习 2：Redis 持久化权衡

**题目**：对"允许丢失最近 1 秒数据"的缓存，RDB 与 AOF 如何选？

<details>
<summary>Check Solution</summary>

选 **AOF + `appendfsync everysec`**：每秒刷盘，最多丢 1 秒数据，满足需求且性能尚可。RDB 快照间隔通常更长（分钟级），会丢更多。若可容忍较大丢失且追求恢复速度与低开销，则 RDB。生产常二者结合（混合持久化）。

</details>

### 练习 3：Raft 与 2PC

**题目**：Raft 与 2PC 都用于分布式，本质区别是什么？

<details>
<summary>Check Solution</summary>

**2PC** 是**原子提交协议**，解决"多个参与者要么全提交要么全回滚"，但可能阻塞（协调者崩溃持锁），不提供容错共识。**Raft** 是**共识算法**，在多数派存活时能就"日志顺序"达成一致并容忍少数节点故障，用于复制日志/状态机。实践中常**组合**：用 Raft 复制分片的日志，跨分片再叠加 2PC/原子提交，即 NewSQL 的典型架构。

</details>
