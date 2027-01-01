---
title: 分布式存储与扩展 (Distributed Storage & Scaling)
description: 从复制模型、分片与一致性哈希到缓存、GFS/HDFS、对象存储、Cassandra、Elasticsearch 分片与容量估算的系统教程
---

# 分布式存储与扩展：用复制换可用，用分片换规模

> **教材化导言**：当单机磁盘的 IOPS、容量与可用性都触到天花板，存储系统只剩两条路：**复制 (Replication)** 把同一份数据放到多个节点，换取读吞吐与容错；**分片 (Sharding)** 把数据切开放到不同节点，换取写吞吐与容量上限。本页沿「复制与分片的形式化 → 真实存储架构（GFS/HDFS、对象存储、Cassandra、Elasticsearch）→ 缓存与一致性 → 扩缩容迁移与容量估算」的主线展开，并用可运行代码实现一致性哈希环、TTL+LRU 缓存与 3 副本 Quorum 读写。前置知识：[一致性与共识](/docs/cs/distributed/consistency-and-consensus)、[存储引擎原理](/docs/cs/database/storage-engines)、[NoSQL 数据库](/docs/cs/database/nosql)。

<KnowledgeCard type="info" title="核心定义">

- **复制 (Replication)**：同一分片保存 $N$ 个副本，任一时刻可服务读请求的副本数决定读扩展能力，可容忍的故障数由 $W/R$ 与副本放置策略决定。
- **分片 (Sharding / Partitioning)**：按分片键把数据集划分为 $P$ 个不相交分片，每片独立复制；系统吞吐近似 $P \times$ 单分片吞吐，代价是跨分片查询与分布式事务。
- **状态机复制 (SMR)**：若状态机是确定性的且所有副本以**同一顺序**执行同一日志，则副本状态必然一致：$S_{i} = \delta(S_{i-1}, c_i)$；日志的全序由共识算法（Raft/Paxos/Zab）保证。
- **核心不变量**：Quorum 读写新鲜性 $W + R \gt N$；一致性哈希增删节点迁移比例约 $1/n$；缓存永远只是「带过期时间与失效策略的副本」，不能假设它与主存实时一致。

</KnowledgeCard>

---
## 1. 复制、分片与再平衡的形式化

### 1.1 复制模型：主从、多主与无主
| 模型 | 写路径 | 冲突处理 | 优点 | 缺点 | 代表 |
|------|--------|----------|------|------|------|
| 主从 (Primary-Backup) | 写只进主副本，再复制到从副本 | 无需解决写冲突 | 语义简单、易读一致 | 主副本是写瓶颈与切换点 | MySQL 主从、HDFS（单写者）、Redis 主从 |
| 多主 (Multi-Primary) | 任意主副本可写并互相同步 | 需要 LWW / 版本向量 / CRDT | 多地域低延迟写、写可用性高 | 冲突合并复杂，易丢写 | 多活数据库、Dynamo 风格多主 |
| 无主 (Leaderless / Quorum) | 客户端或协调者写多个副本 | 版本号 + 读修复 | 无单点、可调一致性、高可用 | 读写需多副本协调、修复机制复杂 | Cassandra、Dynamo、Riak |

**同步 vs 异步复制与 RPO / RTO**：**RPO (Recovery Point Objective)** 是故障时最多可容忍丢失的数据时间窗口；**RTO (Recovery Time Objective)** 是可容忍的服务恢复时长。同步复制要求所有（或多数派）副本落盘后才返回成功，故 **RPO = 0**，但写延迟由最慢副本决定；异步复制先返回再后台同步，写延迟低但主副本宕机时**最多丢失约 replication lag 的数据**（RPO > 0）。半同步（至少一个从副本确认）在两者间折中。若主副本的复制滞后为 $\lambda$ 秒，则异步切换的 RPO 约为 $\lambda$；这也是「异步复制的 Redis / MySQL 主从切换可能丢最近写入」的根源。

### 1.2 复制日志与状态机复制 (SMR)
复制的本质不是复制「数据」，而是复制「**操作日志**」：客户端命令先写成日志条目 `(index, term, command)`，由共识协议在多数派上达成一致的全序，各副本按 index 顺序把命令交给确定性状态机执行：

$$
S_k = \delta(S_{k-1},\ \text{log}[k]), \qquad \text{log}[1..k] \text{ 在多数派副本上完全相同}
$$

这条式子把[一致性与共识](/docs/cs/distributed/consistency-and-consensus)与本页连接起来：**共识负责让日志在全副本一致（安全性），日志负责把一致的命令序列喂给状态机（确定性）**。工程含义：① 状态机必须确定性（不能依赖随机数、本地时钟或非确定遍历顺序）；② 日志要有序号与任期，用于检测分叉并截断；③ 快照 = 状态机在某个 `lastIncludedIndex` 的状态，可替代前缀日志加速新副本追赶；④ 读操作如果要求强一致，也要走日志（ReadIndex / Lease Read），否则可能读到旧状态。

### 1.3 分片策略：范围、哈希、一致性哈希与 Rendezvous
| 策略 | 路由方式 | 范围查询 | 扩容迁移量 | 负载均匀性 | 典型系统 |
|------|----------|----------|-----------|-----------|----------|
| 范围分片 | 按 key 有序区间划分 | 支持（天然有序） | 分裂/合并相邻区间，可迁移半个区间 | 单调递增 key 会打满尾部分片 | HBase、Bigtable、TiKV、MongoDB ranged |
| 哈希分片 | `h(key) mod P` | 不支持（需全分片查） | 改 $P$ 时迁移约 $\frac{P}{P+1}$ 的数据 | 均匀但依赖 $P$ 稳定 | 早期分库分表、Redis Cluster（16384 槽位） |
| 一致性哈希 | 哈希环顺时针找第一个节点（虚拟节点） | 不支持 | 增/删一个节点迁移约 $1/(n\pm 1)$ | 虚拟节点可平滑倾斜 | Cassandra、Dynamo、缓存集群 |
| Rendezvous (HRW) | 对每个节点算 $H(key, node)$ 取最大 | 不支持 | 增删一个节点迁移约 $1/(n+1)$ 或 $1/n$ | 均匀、易加权 | 分布式缓存、Shuffle 放置 |

**一致性哈希与虚拟节点**：把哈希值域 $[0, 2^{128})$ 首尾相接成一个环，每个物理节点映射为环上的 $V$ 个**虚拟节点**（如 `hash(node#i)`）。请求 key 顺时针找到第一个虚拟节点即为其归属。增删节点只影响相邻区间，迁移比例约 $1/n$；虚拟节点的作用是让每个物理节点承担多个小弧段，从而把方差降低到与 $1/\sqrt{V}$ 成正比，避免「节点负载悬殊」。**但虚拟节点无法解决热 key**：单个热点 key 仍然只落在一个节点上。

**Rendezvous 哈希（最高随机权重）**：无需维护环，对 key 与每个节点直接计算权重：

$$
\text{owner}(k) = \arg\max_{i \in \{1..n\}} H(k, i) \qquad\text{；加权版本：}\ \arg\max_i \frac{-\ln H(k, i)}{w_i}
$$

新增节点 $n+1$ 时，key 只有在该新节点得分最高时才迁移，概率恰为 $\frac{1}{n+1}$；删除节点时也只有它拥有的 $\frac{1}{n}$ 迁移，且计算是 $O(n)$ 可并行、无环结构误差。

### 1.4 再平衡、数据倾斜与热 key 治理
**再平衡（Rebalancing）** 触发条件：节点扩缩容、磁盘使用率不均（如某节点 > 80% 而其他 < 30%）、分片过大。策略有两类：**固定分片数**（分片数远大于节点数，如 64/256/1024 个逻辑分片，迁移以分片为单位，避免重算路由）与**动态分裂**（范围分片满了就 split，适合写放大可控的场景）。迁移必须限速并配合副本追平，避免打满线上磁盘与网络。

**数据倾斜与热 key**：哈希能保证「随机分布的 key 均匀」，但真实访问量服从幂律（少数明星 key 占大头），且若哈希后仍按节点数取模，扩缩容会引发全量迁移。常见热 key 治理手段：

1. **读热点**：为该分片增加只读副本、在客户端/SDK 加本地缓存、或为热 key 单独建缓存副本（多副本读）；
2. **写热点**：把热 key 加盐拆分为 $k\#0, k\#1, \dots, k\#(S-1)$ 分散到多个分片，写入时计数值分片累加，读取时汇总求和（如计数、库存分桶）；或使用本地聚合后批量写；
3. **大 key / 巨型分片**：拆分值为多个子键（Hash Tag 失效时需重新设计分片键），避免单个分片成为瓶颈与迁移单位过大；
4. **隔离与限流**：热点租户/热点 key 迁移到独立分片，并对单 key 做令牌桶限流与降级。

理论上，$m$ 个随机分布的 key 落到 $n$ 个桶，最大桶负载约为 $\frac{\ln n}{\ln \ln n}$ 量级（「两个随机选择」P2C 路由可降到 $O(\ln \ln n)$）；而真实热 key 的倾斜远超随机模型，需要上面这些应用层手段。

---
## 2. 存储系统架构、缓存与扩缩容

### 2.1 缓存模式与缓存三大问题
| 模式 | 读路径 | 写路径 | 一致性 | 风险 |
|------|--------|--------|--------|------|
| Cache-Aside（旁路） | 读缓存，未命中读 DB 并回填 | 更新 DB 后**删除**缓存 | 最终一致（删除失败/并发读会留脏数据） | 并发回填旧值、删除失败 |
| Read-Through（读穿透） | 缓存层负责加载 DB 并回填 | 同旁路或写穿 | 同上，逻辑封装在缓存组件 | 首次读慢 |
| Write-Through（写穿） | 命中返回 | 同时写缓存与 DB，写完才返回 | 较强（同一次请求内双写） | 写延迟高、写放大 |
| Write-Back（回写） | 命中直接返回 | 只写缓存，异步批量刷 DB | 弱（宕机丢最近写入） | 数据丢失风险、实现复杂 |

**Cache-Aside 的经典细节**：为何通常「先更新 DB，再删除缓存」而不是「先删缓存再更新 DB」？后者在并发下：缓存被删 → 读请求 miss 读到旧 DB 值并回填 → 更新 DB 完成，缓存里留下旧值长期不被覆盖。前者的少数竞态（读请求恰好在更新 DB 前 miss、在删除缓存后回填）可用**延迟双删**或给缓存条目加版本号/TTL 兜底。更彻底的方案是订阅 binlog（Canal/Debezium）异步失效缓存，使数据库成为唯一事实源。

**缓存穿透**：查询**不存在的 key**，每次都绕过缓存直达数据库（常见于恶意扫描）。对策：**布隆过滤器 (Bloom Filter)** 在缓存前拦截不可能的 key + 对空结果缓存一个短 TTL 的空值。布隆过滤器用 $m$ 个比特、$k$ 个独立哈希函数表示 $n$ 个元素，存在误判但**无漏判**，误判率近似为

$$
P_{\text{fp}} \approx \left(1 - e^{-kn/m}\right)^{k}, \qquad k^{*} = \frac{m}{n}\ln 2, \qquad P_{\text{fp}}^{*} \approx 0.6185^{\,m/n}
$$

例：$n = 10^8$、$m/n = 10$（约 119 MB 内存）、$k^{*} \approx 7$ 时，误判率约 $0.8\%$：即 1 亿个不存在 key 的查询中约 80 万会穿透到 DB，仍比全部穿透低两个数量级。**缓存击穿**：单个热点 key 过期的瞬间，大量并发请求同时打到 DB。对策：互斥锁/单飞（singleflight）只让一个请求重建缓存、逻辑过期（缓存不真过期，后台异步刷新）、热点 key 不做 TTL。**缓存雪崩**：大量 key 在同一时刻过期或缓存集群整体宕机，DB 被瞬时打满。对策：TTL 加随机抖动、多级缓存（本地缓存 + 分布式缓存）、缓存集群分片与高可用、入口限流熔断与降级。

### 2.2 分布式文件系统：GFS 与 HDFS
**架构**：单一 **NameNode (Master)** 保存命名空间、文件到块的映射与块位置（全部驻留内存）；多个 **DataNode / ChunkServer** 持有数据块（默认 3 副本）。客户端先向 NameNode 请求块位置，再**直接**与 DataNode 读写，NameNode 不经过数据通路。HDFS 的扩展方案是 **HA（Active/Standby NameNode + JournalNode 共享 edit log，ZooKeeper 选主）** 与 **Federation**（多命名空间分片元数据）。

**块大小与设计目标**：GFS 默认 64 MB、HDFS 默认 128 MB（可配 256 MB），大块减少元数据量、让顺序读写主导磁盘吞吐；代价是**小文件问题**——每个文件与每个块在 NameNode 中各占约 100–150 字节元数据，1 亿个 10 KB 小文件 ≈ 15 GB 堆内存与 1 亿个块报告，NameNode 会被压垮，工程上用 HAR 归档、SequenceFile 合并或对象存储替代。

**3 副本机架感知放置**：第 1 副本放在写客户端所在节点（若客户端在集群外则随机节点）；第 2 副本放在**同机架**的另一节点；第 3 副本放在**不同机架**的节点。这样单节点故障、单机架断电都能保留至少一份副本，同时满足两个机架约束保证读带宽。写入通过 `Client → DataNode1 → DataNode2 → DataNode3` 的流水线顺序复制（pipeline，而非并发广播），确认按相反方向回传，以节省每跳带宽。

**一致性语义**：HDFS 是**单写者**模型：同一时刻只有一个客户端持有写租约 (lease)，通过 edit log（WAL）+ fsync 保证元数据持久；文件在 `close()` 之前对其他读者不可见（可 `hflush` 提前可见）。GFS 的 record append 采用「至少一次」语义，可能产生重复记录与填充，应用需按唯一 ID 去重。两者都面向「一次写、多次读」的大文件批处理，不适合低延迟随机小 IO。

### 2.3 对象存储：S3 语义与一致性演进
对象存储以**扁平的键值命名空间**组织数据：`对象 = key + 数据 + 元数据`，通过 REST（PUT / GET / DELETE / HEAD / LIST、分片上传 Multipart）访问，**不支持原地修改**（覆盖 = 写新版本），也没有目录重命名（rename = copy + delete）。

**一致性的演进**：早期 S3 只对「新对象写入」提供 read-after-write 一致性，而对覆盖写与删除是**最终一致**（可能读到旧数据或已删数据）；从 2020 年 12 月起，S3 对所有 GET / PUT / LIST 操作提供**强一致性**（读后写一致、列目录一致）。这一演进说明「对象存储天然只能最终一致」并非定律：在容忍高延迟（毫秒到百毫秒级）与高成本的前提下，通过复制元数据与一致协议同样可以做到强一致。

**语义与取舍**：11 个 9 的持久性（多副本/纠删码）、几乎无限的容量与高吞吐、按量计费；短板是**单对象延迟高**（每次请求数十毫秒）、不支持细粒度随机写、LIST 较慢、请求次数收费。因此适合数据湖、备份归档、静态资源、日志与大数据输入；低延迟随机读写仍需块存储或数据库。数据湖架构中，S3 作为统一存储层，元数据用 Hive Metastore / Iceberg / Hudi / Delta Lake 管理，计算引擎（Spark、Presto、Trino）无状态弹性伸缩，正是「计算与存储解耦」的典型形态。

### 2.4 列族存储：Cassandra 的 LSM、tombstone、read repair 与 hinted handoff
**数据模型**：Keyspace → Table，行由 **partition key** 决定落在哪个节点（一致性哈希，支持虚拟节点），**clustering columns** 决定分区内有序排列，天然支持宽行与时间序列。写入由任意节点作为 **coordinator** 代理，按一致性级别写到目标副本。

**LSM-Tree 存储引擎**：写路径 = 顺序追加 commit log（WAL）→ 写内存 memtable → 满了 flush 成不可变 SSTable（磁盘有序文件）；后台 **compaction** 合并小 SSTable、清理过期数据（写放大换写吞吐，顺序写避免随机写放大）。读路径 = 查 memtable → 按时间从新到旧查各 SSTable，用**布隆过滤器**跳过不含该 key 的 SSTable，用 key cache / row cache 减少磁盘访问，最后按时间戳合并多版本取最新。

**tombstone（墓碑）**：删除不是立即抹除，而是写入一条带时间戳的删除标记（tombstone），由 compaction 在 `gc_grace_seconds`（默认 10 天）之后才真正回收。之所以要等待，是因为宕机副本可能有未回放的 hinted handoff 或未修复的数据——若过早删除墓碑，落后副本会把旧数据「复活」。代价是大量删除会导致读路径扫描过多墓碑（tombstone flooding），工程上应避免频繁 delete+insert，改用 TTL 或插入覆盖。

**read repair 与 hinted handoff**：读请求向 $R$ 个副本取数据，coordinator 比对校验和；若发现副本版本不一致，取最新版本返回并把最新版本回写落后副本（**read repair**，可配置为一定比例异步修复或阻塞修复）。当某副本暂时不可用时，coordinator 把写操作以 **hint** 形式暂存到其他节点，待目标恢复后回放（**hinted handoff**，有 `max_hint_window` 时间窗口）；若窗口内未回放则用反熵修复（Merkle 树比对 + `nodetool repair`）兜底。**Quorum 语义**：一致性级别 `ONE` / `QUORUM` / `ALL` / `LOCAL_QUORUM` 决定读写需要等待的副本数；$W + R \gt N$ 才能保证读到最新写（证明见 [一致性与共识](/docs/cs/distributed/consistency-and-consensus)），而 `ONE` 提供最低延迟与最高可用性，但可能读到旧值。

### 2.5 搜索引擎倒排索引分片：Elasticsearch
Elasticsearch 把索引划分为 **primary shard（主分片）** 与 **replica shard（副本分片）**：主分片数在索引创建后**不可修改**（除非 split / reindex），因为文档路由依赖分片数：

$$
\text{shard}(doc) = \mathrm{hash}(\text{routing}) \bmod P,\qquad P = \text{number of primary shards}
$$

副本数可动态调整，副本与主分片不会落在同一节点。**写入流程**：协调节点按 routing 路由到主分片 → 主分片并行写所有 in-sync 副本 → 收到全部确认后返回客户端（`wait_for_active_shards` 可调）。**近实时 (NRT)**：写入先进入内存 buffer 与 translog，默认每 `1s`（`refresh_interval`）执行一次 refresh，把内存数据刷成可搜索的 segment——因此搜索可见性有约 1 秒的延迟；`flush` 才做 fsync 与清理 translog 保障持久性。分片大小经验值为 **20–50 GB**，按数据量规划主分片数（如 2 TB、单分片 40 GB → 50 个主分片，1 副本 → 共 100 个分片），分片过多会带来集群状态与元数据开销。

### 2.6 计算与存储解耦
早期 Hadoop 把计算调度到**持有数据的 DataNode** 上（「移动计算比移动数据便宜」）。随着对象存储与存算分离普及：存储层（S3/HDFS/分布式文件系统）独立扩容、长期持有数据；计算层（Spark、Presto、Flink、K8s 上的无状态任务）按需启停、多引擎共享同一份数据。优势是弹性、多租户与成本优化；挑战是**丧失数据局部性**，需支付网络带宽与对象存储延迟，因此需要列式格式（Parquet/ORC）、谓词下推、缓存层（Alluxio/Fluid）与合理的分区裁剪。容量估算时要额外计入**跨网络扫描的数据量**：扫描 10 TB 数据，千兆网（约 125 MB/s 理论、实测 ~80 MB/s）仅传输就需 $\approx 21$ 小时，这正是存算分离必须有足够网络带宽与缓存的原因。

### 2.7 扩缩容与数据迁移：双写、影子读与灰度
在线存储迁移必须做到 **零停机、可回滚、可对账**，典型四步：

1. **双写（Dual Write）**：新老系统同时写，老系统为主、写成功为准；双写要处理部分失败（新系统失败可重试或落补偿表）、写入顺序与幂等（同一业务主键带版本号），并辅以异步 **CDC**（binlog 订阅）补齐历史与追平；
2. **影子读（Shadow Read）**：真实请求仍由老系统返回，同时异步把读请求复制一份发给新系统并比对结果（diff 率、延迟、错误率）而不影响响应；逐步从 1% → 10% → 50% 放量；
3. **灰度切流**：按用户 ID 哈希分桶或租户白名单逐步切换读写流量，配合回滚开关；
4. **对账与下线**：按行数、金额汇总、校验和抽样对账；确认无 diff 后停双写、下线老系统。

分片迁移本身应借助一致性哈希/Rendezvous 降低迁移比例，并采用固定逻辑分片数、限速迁移（如迁移带宽不超过节点带宽的 20%）、先追平副本再切主（与 Raft 成员变更/主从切换相同思路），避免一次迁移打满磁盘 IO 影响在线延迟。

### 2.8 CAP 在真实系统中的取舍
| 系统 | 定位 | 分区/故障时取舍 | 说明 |
|------|------|-----------------|------|
| ZooKeeper / etcd | 协调与元数据（选主、配置、分布式锁） | **CP**：少数派拒绝服务 | 基于 ZAB / Raft 多数派；适合小数据量强一致元数据，不适合高吞吐业务数据 |
| Eureka | 服务注册中心 | **AP**：本地缓存继续服务，可返回过期实例 | 自我保护模式；客户端需服务发现缓存与重试 |
| Redis Cluster | 缓存 / KV | 偏 **AP**：主从异步复制，主故障切换可能丢最近写入 | 16384 个哈希槽；`MOVED`/`ASK` 重定向；不强求线性一致，靠 TTL 与业务容忍 |
| Cassandra | 宽表 / 时序 | **可调**：默认偏 AP，按一致性级别滑动 | `QUORUM` 读写可接近强一致，代价是延迟与可用性 |
| HDFS / S3 | 大文件 / 对象存储 | 高可用优先，数据通道与元数据分层 | HDFS NameNode 元数据强一致；S3 现为强一致 |

取舍思路：**用在哪一层，就选哪一层的 C/A**——注册中心可以 AP（短暂脏读可接受），选主与分布式锁必须 CP（宁不可用也不能双主），缓存与计数偏 AP 靠 TTL/合并收敛，资金与库存扣减必须 CP 并配合幂等与对账。

---
## 3. 可运行实现：一致性哈希环（含虚拟节点）+ TTL/LRU 缓存 + 3 副本 Quorum 读写

下面的 Python 程序（Python 3.10+，无第三方依赖）依次实现三个核心机制：**带 100 个虚拟节点的一致性哈希环**（演示扩容后迁移比例与分布均衡）、**带过期时间与容量淘汰的 LRU 缓存**（惰性删除 + `OrderedDict` 访问序）、**3 副本 Quorum 读写**（$W=2, R=2$ 满足 $W+R>N$，并演示 read repair 与写 Quorum 不足时的拒绝）。

```python
"""三件套模拟：一致性哈希环（含虚拟节点）+ 带 TTL 的 LRU 缓存 + 3 副本 Quorum 读写（Python 3.10+）。"""
from __future__ import annotations
import bisect
import hashlib
from collections import OrderedDict
from typing import Dict, List, Tuple


# ============ 1) 一致性哈希环：每个物理节点映射为 vnodes 个虚拟节点 ============
class ConsistentHashRing:
    def __init__(self, nodes: List[str], vnodes: int = 100):
        self.vnodes = vnodes
        self.ring: Dict[int, str] = {}          # 哈希值 -> 物理节点
        self.sorted_keys: List[int] = []
        for node in nodes:
            self.add_node(node)

    @staticmethod
    def _hash(text: str) -> int:
        return int.from_bytes(hashlib.blake2b(text.encode(), digest_size=8).digest(), "big")

    def add_node(self, node: str) -> None:
        for i in range(self.vnodes):
            self.ring[self._hash(f"{node}#{i}")] = node      # 虚拟节点把负载打散
        self.sorted_keys = sorted(self.ring)

    def remove_node(self, node: str) -> None:
        for i in range(self.vnodes):
            self.ring.pop(self._hash(f"{node}#{i}"), None)
        self.sorted_keys = sorted(self.ring)

    def node_for(self, key: str) -> str:
        """顺时针找到第一个 >= hash(key) 的虚拟节点；超过环尾则回绕到第一个节点。"""
        idx = bisect.bisect_left(self.sorted_keys, self._hash(key)) % len(self.sorted_keys)
        return self.ring[self.sorted_keys[idx]]

    def distribution(self, keys: List[str]) -> Dict[str, int]:
        result: Dict[str, int] = {}
        for k in keys:
            node = self.node_for(k)
            result[node] = result.get(node, 0) + 1
        return result


# ============ 2) 带 TTL 的 LRU 缓存（OrderedDict 维护访问顺序） ============
class TTLLRUCache:
    def __init__(self, capacity: int, ttl: float, clock=lambda: 0.0):
        self.capacity, self.ttl, self.clock = capacity, ttl, clock
        self.data: "OrderedDict[str, Tuple[object, float]]" = OrderedDict()  # key -> (value, 过期时刻)

    def get(self, key: str):
        value, expire_at = self.data.get(key, (None, -1.0))
        if expire_at <= self.clock():
            self.data.pop(key, None)             # 惰性删除已过期条目
            return None
        self.data.move_to_end(key)               # 命中后移到队尾 = 最近使用
        return value

    def put(self, key: str, value) -> None:
        self.data[key] = (value, self.clock() + self.ttl)
        self.data.move_to_end(key)
        while len(self.data) > self.capacity:    # 超容量淘汰队首（最久未使用）
            self.data.popitem(last=False)


# ============ 3) 3 副本 Quorum 读写（N=3, W=2, R=2，满足 W+R>N） ============
class Replica:
    def __init__(self, name: str):
        self.name, self.value, self.version = name, None, 0


class QuorumStore:
    def __init__(self, n: int = 3, w: int = 2, r: int = 2):
        assert w + r > n, "Quorum 必须满足 W + R > N"
        self.replicas = [Replica(f"replica-{i}") for i in range(n)]
        self.w, self.r = w, r

    def write(self, value: str, version: int, down: int = 0) -> List[str]:
        """写入前 W 个存活副本；down 模拟末尾 down 个副本宕机。"""
        available = self.replicas[: len(self.replicas) - down]
        if len(available) < self.w:
            raise RuntimeError("写 Quorum 不足，拒绝写入")
        for rep in available[: self.w]:
            rep.value, rep.version = value, version
        return [rep.name for rep in available[: self.w]]

    def read(self) -> Tuple[str, int, str]:
        """读取前 R 个副本，取版本最大者；顺带把落后副本补齐（read repair）。"""
        answers = self.replicas[: self.r]
        newest = max(answers, key=lambda rep: rep.version)
        for rep in self.replicas:
            if rep.version < newest.version:
                rep.value, rep.version = newest.value, newest.version
        return newest.value, newest.version, newest.name


# ============ 演示 ============
ring = ConsistentHashRing(["node-a", "node-b", "node-c", "node-d"], vnodes=100)
keys = [f"user:{i}" for i in range(1000)]
before = {k: ring.node_for(k) for k in keys}
ring.add_node("node-e")                                  # 扩一个节点
moved = sum(1 for k in keys if ring.node_for(k) != before[k])
print("1) 5 节点分布:", dict(sorted(ring.distribution(keys).items())), f"| 扩容迁移 {moved}/1000")

now = [0.0]
cache = TTLLRUCache(capacity=3, ttl=10.0, clock=lambda: now[0])
for k in ["a", "b", "c"]:
    cache.put(k, k.upper())
cache.get("a")                                           # a 变为最近使用，b 变成最久未使用
cache.put("d", "D")                                      # 淘汰 b
print("2) LRU 淘汰 b 后剩余:", list(cache.data))
now[0] = 11.0                                            # 时间推进，所有条目超过 TTL
print("   TTL 过期后 get('a') =", cache.get("a"), "| 剩余:", list(cache.data))

store = QuorumStore(n=3, w=2, r=2)
store.write("v1", version=1)                             # 写 replica-0、replica-1
store.write("v2", version=2)                             # 再写 replica-0、replica-1；replica-2 落后
print("3) 写 v2 后:", [(r.name[-1], r.version, r.value) for r in store.replicas])
value, version, src = store.read()                       # 读前 2 副本取到 v2，并修复 replica-2
print(f"   读返回 {value!r} (v{version}, 来自 {src})；read repair 后:",
      [(r.name[-1], r.version, r.value) for r in store.replicas])
try:
    store.write("v3", version=3, down=2)                 # 仅 1 个副本存活 < W=2
except RuntimeError as exc:
    print("   两副本宕机:", exc)
```

**输出解读**：① 5 个节点各分得约 180–230 个 key（虚拟节点把负载打散），新增 `node-e` 后仅迁移约 1/5（≈200/1000）的 key——与一致性哈希理论迁移比例 $1/(n+1)$ 吻合；② LRU 淘汰了最久未访问的 `b` 而保留刚访问过的 `a`，时间推进超过 TTL 后 `get('a')` 返回 `None` 且触发惰性删除；③ 写 `v2` 只落到 2 个副本，读 Quorum 从 2 个副本中取版本最大者并顺带把落后副本修复到 `v2`，当 2 个副本宕机、存活数 1 < $W=2$ 时写请求被拒绝——体现 Quorum 在可用性与一致性之间的边界。

---
## 4. 教材化例题与解析

### 例题 1：日志型存储的容量、QPS 与带宽估算
**题目**：某订单事件流每天写入 2 亿条事件，单条事件 JSON 平均 500 B（压缩前）。要求保留 90 天，副本数 3，额外索引/压缩/预留开销按 30% 计。(1) 估算所需原始存储与集群总容量；(2) 估算平均与峰值写入 QPS（峰值按平均值 3 倍计）；(3) 若单分区写入上限 2000 条/秒，至少需要多少分区；(4) 估算峰值写入带宽（含 3 副本复制）。

<details>
<summary>Check Solution</summary>

(1) 每日原始数据：$2\times 10^8 \times 500\text{ B} = 10^{11}\text{ B} \approx 93.1\text{ GiB}$（约 100 GB）。3 副本后每天约 300 GB；90 天 $\approx 27\text{ TB}$；叠加 30% 开销余量 $\approx 35\text{ TB}$ 的总容量规划（若开启压缩，如 3–5 倍压缩比，可显著下降，但容量规划不应假设压缩必然生效，需以实测为准）。

(2) 平均写入：$2\times 10^8 / 86400 \approx 2315$ 条/秒；峰值按 3 倍估算约 $6944 \approx 7000$ 条/秒。

(3) 所需分区数 $\lceil 6944 / 2000 \rceil = 4$ 个；若副本数 3，则集群内的实际副本写入流量约 $7000 \times 3 = 21000$ 条/秒（每个分区有 3 个副本）。工程上建议按 2 倍余量取 8 个分区。

(4) 客户端入口带宽：$6944 \times 500\text{ B} \approx 3.47\text{ MB/s}$；3 副本复制带来约 3 倍内部写入流量 $\approx 10.4\text{ MB/s}$，再计入协议头与网络冗余（约 1.2 倍）约 $12.5\text{ MB/s}$——带宽不是瓶颈，真正需要关注的是**磁盘随机写、分区数与保留期的磁盘容量**以及消费延迟 lag。

</details>

### 例题 2：缓存击穿/穿透/雪崩的识别与治理
**题目**：大促期间商品详情页出现三类故障：A. 某爆款商品缓存过期瞬间，DB QPS 瞬间飙升并触发雪崩式超时；B. 攻击者用随机不存在的商品 ID 高频请求，缓存命中率为 0，请求直达 DB；C. 零点批量预热时大量 key 设置相同 TTL，整点同时失效导致 DB 被打满。分别指出故障类型并给出治理方案；若用布隆过滤器拦截 B，$n=10^8$ 个合法商品 ID、内存 $m = 10^9$ bit，求最优哈希函数个数与误判率。

<details>
<summary>Check Solution</summary>

- **A = 缓存击穿**：单个热点 key 失效瞬间大量并发落到 DB。治理：热点 key 逻辑过期/后台异步刷新；互斥重建（singleflight 只放一个请求查 DB 并回填）；热点 key 不设 TTL 或提前续期；接口层限流与熔断兜底。
- **B = 缓存穿透**：查询不存在的数据必然 miss。治理：布隆过滤器前置拦截不存在的 ID + 空结果缓存（短 TTL，如 60 s）+ 参数校验与风控限流。
- **C = 缓存雪崩**：大量 key 同时过期。治理：TTL 加随机抖动（如基础 TTL ± 10%–20%）、分批预热、多级缓存（本地缓存 + Redis）、Redis 集群高可用与读写分离、入口限流降级。

布隆过滤器：$m/n = 10^9 / 10^8 = 10$，最优哈希个数 $k^{*} = \frac{m}{n}\ln 2 \approx 6.93 \approx 7$；误判率约 $(1 - e^{-7 \times 10^8 / 10^9})^{7} = (1 - e^{-0.7})^{7} \approx 0.0082$，即约 **0.8%**。注意布隆过滤器无漏判但会误判（约 0.8% 的不存在 ID 会被放行到 DB），因此仍需与空值缓存、限流配合；且标准布隆过滤器不支持删除（需 Counting Bloom 或 Cuckoo Filter）。

</details>

### 例题 3：CAP 取舍与 Quorum 配置
**题目**：一个 3 副本系统跨两个可用区部署，采用无主复制（$N=3$）。(1) 取 $W=2, R=2$ 时，若一个可用区（1 个副本）宕机，读写是否可用？若 2 个副本宕机呢？(2) 若业务改为 $W=1, R=1$ 以追求极致可用性，会带来什么风险？(3) 对比注册中心（Eureka）与选主协调服务（etcd），说明它们为什么一个选 AP、一个选 CP。

<details>
<summary>Check Solution</summary>

(1) $W=2, R=2$：1 个副本宕机时仍有 2 个存活副本，读写都能凑齐 2 个确认，**可用**；此时任意读写集合都是全部 2 个存活副本，仍满足 $W+R=4 \gt 3$，读到的一定是最新写（CP 倾向）。2 个副本宕机时只剩 1 个存活副本，写与读都无法凑齐 2 个，服务**不可用**（但保证了不会出现脑裂与不一致写）——这就是 CP 的典型表现：宁可在少数派一侧拒绝服务，也不允许两个分区各自写入导致数据不一致。

(2) $W=1, R=1$：任意 1 个存活副本即可读、写，可用性极佳（AP），但 $W + R = 2 \le N = 3$，读请求可能落到尚未收到最新写入的副本而读到旧值；并且两个并发写可能落在不同副本上冲突，需要版本合并/读修复/LWW 等冲突解决机制，无法保证线性一致。适合会话、计数、推荐等「可容忍旧值、可合并」的业务，不适合库存与余额。

(3) Eureka 作为服务注册中心，实例列表短暂过期只会让客户端多打一次失败的实例（有重试与本地缓存兜底），可用性远比「列表绝对实时」重要，因此选择 AP 并允许返回旧列表；etcd 承担选主、分布式锁与配置强一致读取，若在网络分区时两侧都能写入，就会出现「双主」「同一把锁被两个客户端同时持有」，后果远大于短暂不可用，所以必须选 CP，在少数派一侧拒绝服务并依赖超时与重试恢复。

</details>

---
## 5. 练习库 (Exercises)

### 练习 1：一致性哈希、取模哈希与 Rendezvous 的迁移量
**题目**：(1) 有 4 个节点存放 1000 个 key，若使用 `hash(key) % 4`，扩到 5 个节点时约有多少 key 需要迁移？(2) 改用一致性哈希（100 个虚拟节点），预期迁移多少 key？(3) 改用 Rendezvous 哈希，预期迁移多少？(4) 热点 key `hot:iphone` 占全部访问量的 30%，一致性哈希能否解决该节点的负载倾斜？应如何治理？

<details>
<summary>Check Solution</summary>

(1) 取模哈希扩从 $N=4$ 到 $N+1=5$ 时，只有满足 `h mod 4 == h mod 5` 的 key 能留在原节点，概率为 $\frac{1}{N+1} = \frac{1}{5}$，故约 **80%**（约 800 个）需要迁移，几乎等于全量抖动。这也是早期分库分表扩容痛苦的原因，通常用「成倍扩容 + 双写迁移」缓解。

(2) 一致性哈希新增 1 个节点时只有新节点顺时针接管的那段弧上的 key 会迁移，预期比例约 $\frac{1}{n+1} = \frac{1}{5} = 20\%$，即约 **200 个** key（与第 3 节模拟结果一致），其余 80% 原地不动。

(3) Rendezvous 哈希同理：新节点只在它是某个 key 的最高得分节点时才接管，概率 $\frac{1}{n+1}$，预期约 **200 个** key 迁移；删除节点时迁移比例为其拥有的约 $\frac{1}{5}$。

(4) 不能。虚拟节点只平滑「节点数少」导致的桶间方差，**无法拆分单个热 key**（`hot:iphone` 始终落在一个节点）。治理：为热 key 建多份缓存副本或本地缓存分摊读；若为写热点则将 key 加盐拆成 `hot:iphone#0..#9` 分散到多个分片，读写时聚合；或为该热点分配独立分片/独立限流，并配合客户端批量合并与降级。

</details>

### 练习 2：HDFS 小文件与副本放置
**题目**：(1) 某集群存放 1 亿个 10 KB 的小文件，块大小 128 MB、副本数 3，估算 NameNode 元数据内存（按每个文件+块约 150 B 计），说明为何这是「小文件问题」；(2) 若把这些小文件合并为 1000 个约 1 GB 的大文件，估算元数据内存并对比；(3) 某文件 3 个副本应如何放置到 2 个机架的 5 个 DataNode 上？为什么？

<details>
<summary>Check Solution</summary>

(1) 每个 10 KB 文件只占 1 个块，因此约 1 亿个 inode + 1 亿个块 ≈ $10^8 \times 150\text{ B} \approx 15\text{ GB}$ 的 NameNode 堆内存（实际还要考虑对象头与映射开销，通常更高），且 1 亿个块扫描与心跳块报告会拖垮主节点，远超普通 JVM 堆的合理范围——这就是小文件问题：**文件数量而非数据总量决定元数据开销**。同时每个块 3 副本意味着 3 亿次块管理，计算任务也会被大量小文件拖慢。

(2) 合并后总量仍约 1 TB，但文件数只有 1000 个，每个 1 GB 文件按 128 MB 切分为约 8 个块，共约 8000 个块，元数据约 $8000 \times 150\text{ B} \approx 1.2\text{ MB}$，下降约 5 个数量级，NameNode 压力消失；代价是合并/归档的工具链与数据组织成本。

(3) 放置策略：副本 1 放写入客户端所在节点（若客户端在集群内，否则随机选节点），副本 2 放**同一机架**的另一个 DataNode，副本 3 放**另一个机架**的 DataNode。例如机架 A 的 `dn1`、`dn2` 与机架 B 的 `dn3`：这样单节点故障至少还留 2 份，单机架（A 整柜断电）故障仍有 1 份在 B 机架存活；写时由客户端向流水线 `dn1 → dn2 → dn3` 顺序发送数据包、反向确认，既满足机架容灾约束又减少跨机架带宽占用。

</details>

### 练习 3：Elasticsearch 分片规划与 Cassandra 墓碑
**题目**：(1) 某索引数据量 3 TB（含 1 副本），单分片目标 30–50 GB，计划 10 个数据节点、预留 20% 磁盘余量，求主分片数与总分片数，并说明主分片能否直接扩容；(2) Cassandra 中某表频繁执行「删除后立即重插同一主键」，出现读延迟持续升高，解释原因与改进方式。

<details>
<summary>Check Solution</summary>

(1) 按单分片 40 GB 估算，主分片数 $P = 3\text{ TB} / 40\text{ GB} = 75$（宜取 3 的倍数或 2 的幂以便均匀分布，例如 72 或 96；此处取 75–96 区间均可）；含 1 副本时总分片数 $= 2P$（如 $P=75$ 时 150 个），10 个节点平均每节点 15 个分片，每节点磁盘占用 $= 3\text{ TB} \times 2 / 10 = 600\text{ GB}$，预留 20% 余量后需按约 720 GB/节点规划。**主分片数创建后不能直接修改**（路由公式 `hash(routing) % P` 依赖分片数，改变会打乱已有文档位置），扩容存储需增加节点把分片迁移过去，或调整副本数、使用 Split / Shrink（有限条件）或 Reindex 重建索引并配合别名（alias）切换。

(2) 删除在 LSM 中写入 **tombstone**，重插又写入新版本；读路径需要同时定位并合并墓碑与新数据，频繁删除会产生大量墓碑（tombstone flooding），读放大与延迟升高；墓碑只能在 `gc_grace_seconds`（默认 10 天）之后且经 compaction 才回收，期间还需覆盖修复与 hinted handoff 窗口。改进：① 避免「删后立即重插」，改为插入带更新时间的新版本/让最新版本覆盖旧值（Cassandra 以时间戳取最新）；② 用 **TTL** 自动过期替代显式删除；③ 降低删除频率、批量删除；④ 调优 compaction 策略并定期在低峰执行 `nodetool repair`/compaction 回收墓碑；⑤ 高删除场景考虑时序/分区表设计，将过期数据整体分区删除。

</details>
