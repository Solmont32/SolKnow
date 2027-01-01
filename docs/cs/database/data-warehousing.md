---
title: 数据仓库与大数据 (Data Warehousing & Big Data)
description: 从 OLTP/OLAP 对比、维度建模、列式存储与 OLAP 引擎，到 MapReduce/Spark/流处理、湖仓一体与数据治理的系统化教程
---

# 数据仓库与大数据：从维度建模到分布式计算

> **教材化导言**：OLTP 关心「一笔事务正确地落盘」，OLAP 关心「一亿行数据聚合出一张报表」。两者在建模（范式 vs 反范式）、存储（行存 vs 列存）、执行（事务处理 vs 批量扫描）上几乎处处相反。本页在知识体系中承接[数据库系统导览](/docs/cs/database/index)的[SQL 语言详解](/docs/cs/database/sql-basics)、[索引与查询优化](/docs/cs/database/indexing-optimization)、[存储引擎原理](/docs/cs/database/storage-engines)与[NoSQL 数据库](/docs/cs/database/nosql)，向上延伸到分布式批处理与流处理。学习目标：(1) 能设计 ODS→DWD→DWS→ADS 分层与星型模型；(2) 能用量化模型解释列存、分区裁剪与预聚合的收益；(3) 能推演 MapReduce/Spark 的 shuffle 代价与数据倾斜处理；(4) 能说清湖仓 ACID、流处理 watermark 与数据治理要点。前置知识：SQL 与窗口函数、关系代数、B+ 树与哈希、分布式 CAP 基础。

<KnowledgeCard type="info" title="核心定义">

**OLTP vs OLAP**：OLTP 是「小事务、高并发、按主键读写、范式化」；OLAP 是「大扫描、低并发、列裁剪 + 聚合、反范式（维度建模）」。前者优化点查延迟，后者优化**扫描带宽的利用率**。

**事实表 (Fact)**：以业务流程的**度量**（可加数值）加一组**外键**构成的表，一行对应一次业务事件，粒度（grain）必须唯一且最细。**维度表 (Dimension)**：描述「谁、何时、何地、何物」的描述性属性集合。

**可加性**：度量分 **可加**（`SUM` 可在任意维度上重算，如金额）、**半可加**（只能在部分维度求和，如库存余额只能对「商品」求和、对「时间」只能取最后值）、**不可加**（比例/去重计数，如客单价、UV）。

**数据立方体基数**：$d$ 个维度的所有「子方体 (cuboid)」共 $\sum_{k=0}^{d}\binom{d}{k} = 2^d$ 个——这是全物化预聚合的指数爆炸来源。

</KnowledgeCard>

---

## 1. 定义与形式化

### 1.1 OLTP 与 OLAP 的对比

| 维度 | OLTP | OLAP |
|------|------|------|
| 典型查询 | 按主键 / 二级索引点查、短事务 | 全表或大分区扫描 + 分组聚合 + 排序 |
| 单查询规模 | 常数行（1 ~ 数百） | $10^6 \sim 10^{11}$ 行 |
| 写入模式 | 高频单行增删改、强一致事务 | 批量导入 / 追加写、幂等覆盖（`INSERT OVERWRITE`） |
| 数据组织 | 行存（一行的所有列连续） | 列存（一列的所有值连续 + 压缩） |
| 建模 | 范式化（3NF/BCNF）消除冗余 | 维度建模（星型）有控制地反范式 |
| 优化目标 | 事务延迟（p99 毫秒级）、并发吞吐 | 扫描吞吐（MB/s ~ GB/s）、I/O 裁剪 |
| 代表 | MySQL、PostgreSQL、Oracle | ClickHouse、StarRocks、DuckDB、Spark SQL、Hive |

> 本质区别是**访问模式决定存储布局**：OLTP 的每次请求要「取一整行」，行存局部性好；OLAP 每次请求只要「少数列的全量值」，列存才能只读需要的列并高压缩比解码。

### 1.2 数据仓库分层：ODS / DWD / DWS / ADS

| 层 | 全称 | 职责 | 典型内容 | 不变量 |
|----|------|------|----------|--------|
| **ODS** | Operational Data Store | 贴源落地 | 原始日志、业务库同步表，**几乎不加工** | 保留原始字段与重复，可回溯 |
| **DWD** | Data Warehouse Detail | 清洗与明细 | 按业务过程建明细事实表，去重、取最新、维度退化 | **粒度最细且唯一**、口径统一 |
| **DWS** | Data Warehouse Summary | 轻度汇总 | 按主题/粒度聚合（如「用户日汇总」「商品日汇总」） | 只放**可加**度量，可重算 |
| **ADS** | Application Data Store | 应用层 | 面向报表/接口/画像的最终指标 | 指标与业务口径一一对应 |

**分层动机**：① **复用**——DWD 只算一次，DWS/ADS 共享上游，避免同一口径出现 $k$ 份 SQL；② **隔离变化**——源库加字段只改 ODS/DWD，报表不动；③ **成本可控**——上层聚合数据量小、可物化；④ **可治理**——每层有不变量，便于质量校验与血缘追踪。依赖关系必须构成**单向 DAG**（层间只允许 ODS→DWD→DWS→ADS，同层不得互相依赖），这是调度与回溯正确性的基础。

### 1.3 维度建模：事实表、维度表与星型/雪花

**事实表**：`列 = 度量 + 外键 + 退化维（如订单号）`。**维度表**：`代理键 + 自然键 + 描述属性`。设计步骤：选业务过程 → 声明粒度（一行代表什么）→ 选维度 → 选度量。

| 对比项 | 星型模型 (Star) | 雪花模型 (Snowflake) |
|--------|-----------------|----------------------|
| 结构 | 事实表直接连接若干扁平维度表 | 维度表再规范化拆出子维度（如 商品→品类→大类） |
| 查询复杂度 | join 少，路径短、易理解 | join 多，SQL 更复杂 |
| 冗余与一致性 | 维度有冗余，需一致性维度保证语义 | 冗余少，更新歧义少 |
| 性能 | 通常更好（少 join、利于广播/裁剪） | 适合维度层次极深且更新频繁的场景 |

**慢变维度 (SCD, Slowly Changing Dimension)**：

- **SCD1**：直接覆盖旧值（不保留历史）——实现最简，无法回溯；
- **SCD2**：新增一行 + `start_dt` / `end_dt`（`end_dt = '9999-12-31'` 表示当前有效），或加 `is_current` 标志——**主流方案**，支持「按历史时点还原维度」；
- **SCD3**：加一列 `prev_value` 保留上一次值——只保留一代，适合变化极少的维度。

**代理键 (Surrogate Key)**：维度表用自增整数或哈希作主键，与业务自然键解耦；事实表只存代理键。好处：① 自然键可能因业务变更而变化；② 类型统一（整数 join 快）；③ 支持 SCD2 同自然键多版本。

**一致性维度 (Conformed Dimension)** 与**总线矩阵 (Bus Matrix)**：多个事实表共享同一套维度定义（同键、同粒度、同属性），才能「按同一维度下钻/拼接」；总线矩阵是「业务过程 × 维度」的布尔矩阵（$\text{过程数} \times \text{维度数}$），它刻画了企业级数据仓库的蓝图。

### 1.4 度量与聚合：可加性分级与数据立方体

设事实表按维度集合 $D=\{d_1,\dots,d_d\}$ 组织。一个 **cuboid** 就是选择一个维度子集 $S \subseteq D$ 做 `GROUP BY`；全物化所有子集的数量为：

$$\text{cuboids}(d) = \sum_{k=0}^{d}\binom{d}{k} = 2^d, \qquad d=10 \Rightarrow 1024,\ d=20 \Rightarrow 1{,}048{,}576$$

度数越高，全物化越不可行——因此工程上采用**部分物化**（只物化高频查询的子集，见 §2.3）或**按需计算**。

**可加性**决定了一个度量能否在预聚合表上继续聚合：

| 类型 | 定义 | 例子 | 聚合约束 |
|------|------|------|----------|
| 可加 (additive) | 在所有维度上 `SUM` 均可重算 | 销售额、订单数 | 可在任意上层继续 `SUM` |
| 半可加 (semi-additive) | 只能对部分维度求和 | 库存余额、账户余额 | 时间维上只能取**期末值 / 最后一条** |
| 非可加 (non-additive) | 不能直接求和 | 客单价、UV、转化率 | 必须回到**明细**重算或用 HLL/位图草图 |

> 设计铁律：DWS 层只放可加度量与去重草图；半可加度量（如「最近一单金额」）必须回到明细取最新一条——这正是 §3 SQL 里 ADS 层要做 `ROW_NUMBER` 的原因。

---

## 2. 机制、复杂度与开销分析

### 2.1 列式存储原理：从 I/O 裁剪到向量化

设表有 $n$ 列、$N$ 行，查询只涉及 $c$ 列。行存需要把整行读入（读 $n$ 列），列存只需读 $c$ 列：

$$\frac{\text{列存 I/O}}{\text{行存 I/O}} \approx \frac{c}{n} \quad\Longrightarrow\quad c \ll n \text{ 时列存优势显著}$$

列存收益来自四类叠加机制：

1. **列裁剪**：只读 `SELECT/WHERE/ORDER BY` 用到的列（上面的 $\frac{c}{n}$）；分区裁剪再在文件级去掉不需要的分区（§2.8）。
2. **编码与压缩**：低基数列用**字典编码**（每值 $\lceil \log_2 k \rceil$ bit）；排序列用 **RLE** `(v, count)`；等值过滤用**位图**（1 bit/行）在压缩域直接做位运算；LZ4/Snappy 保速度、ZSTD 保压缩比，同时降低磁盘、内存与 shuffle 三类 I/O。
3. **向量化执行**：以 1024 ~ 4096 行为一批（vector batch）在列上跑循环，摊薄解释开销、利于 SIMD 与分支预测——相对逐元组的火山模型（Volcano iterator）常有数倍提升。
4. **延迟物化 (Late Materialization)**：先用压缩列过滤出行号/选择向量，最后才解压投影列，推迟随机访问。

### 2.2 OLAP 引擎图谱：MOLAP / ROLAP / HOLAP 与代表引擎

| 类别 | 存储形态 | 优点 | 缺点 |
|------|----------|------|------|
| MOLAP | 预计算的多维数组（数据立方体） | 聚合查询极快 | 立方体爆炸（$2^d$）、更新困难 |
| ROLAP | 关系表 / 列存 + SQL 现算 | 灵活、数据量大也可用 | 依赖索引/分区/预聚合，深 SQL 慢 |
| HOLAP | 明细/冷数据放关系表，热门聚合放多维数组 | 折中 | 架构与一致性复杂 |

| 引擎 | 定位与架构要点 | 读路径特点 | 适合场景 |
|------|----------------|-----------|----------|
| **DuckDB** | 进程内单机 OLAP（向量化执行 + 列存 + Parquet/CSV 直读，MPP 风格算子） | 直接扫描 Parquet 文件/分区，零集群 | 单机分析、数据探查、本地验证（见 §3） |
| **ClickHouse** | 列存 + MergeTree 家族（按主键排序、稀疏索引、后台 merge） | 极致的批量扫描与聚合吞吐；`Local` 表 + 分布式表 | 日志/行为分析的宽表高吞吐查询 |
| **StarRocks** | 列存 + MPP 分布式 + 物化视图 + CBO（基于代价优化） | 多表 join 走 CBO + 分布式 shuffle / 广播 | 实时报表、多表关联 OLAP |
| **Spark SQL** | 内存/磁盘混合 RDD + DataFrame；CBO + 向量化 Parquet 读取 | 基于统计信息的 join 策略选择 | 批处理 ETL + 大规模分析一站式 |

> 选型要点：**单机能解决就别上集群**（DuckDB 可轻松碾压小集群的启动与调度开销）；高并发点查型报表看物化视图与索引；日志宽表看 MergeTree 的排序键与分区键设计。

### 2.3 物化视图与预聚合：数据立方体基数的工程对策

**物化视图 (Materialized View)** 把「查询结果」存成表，后续查询改写（query rewrite）为对视图表的读取。收益：把 $O(N)$ 扫描变 $O(|MV|)$ 扫描；代价：写入放大（每次源表变更要增量维护）与存储放大（多份派生数据）。

由 §1.4，全物化需 $2^d$ 个 cuboid。工程对策：

- **按查询日志选 cuboid**：只物化「命中率高、代价大」的子集，把存储预算 $B$ 分给收益最大的子集（背包式贪心）；
- **层级维度 (hierarchical dimension)**：`天→月→年` 只需物化「天」与「月」，年可从上卷（roll-up）；
- **上界估计**：一个 cuboid 的行数约 $\prod_{i \in S} |d_i|$，与事实表行数 $N$ 取小；当 $\sum_{S}\min(N, \prod|d_i|)$ 超过预算时丢弃低收益 cuboid。

### 2.4 ETL / ELT 与调度：DAG、水位线、拉链表

**ETL vs ELT**：ETL 在写入仓库前做转换（适合强治理、小数据量）；ELT 先原样落地到湖/仓，再用 SQL 转换（充分享用列存与弹性算力，现代主流）。**调度 DAG**：每个任务是结点，依赖是边；要求无环、可重跑（幂等）、可按 `bizdate` 回溯。

**增量抽取与水位线 (Watermark)**：设水位线 $W$ 表示「事件时间不大于 $W$ 的数据已处理完」，则下次只抽取满足 `event_time > W` 的记录，并更新：

$$W_{\text{new}} = \max\big(W_{\text{old}},\ \max \text{event\_time}_{\text{抽取到的记录}}\big)$$

不变量：**已处理集合 $\subseteq \{e : e.\text{event\_time} \le W\}$**。迟到数据（`event_time < W` 才到达）需靠「回刷窗口」或幂等覆盖重跑来补偿。

**拉链表 (SCD2 落地)**：`dwd_user_zip(user_id, level, start_dt, end_dt)`，约定 `[start_dt, end_dt)` 左闭右开、`end_dt = '9999-12-31'` 表示当前有效。每日任务：① 取 `ods_user` 当日快照与拉链表当前有效行比对；② 变更的旧行 `end_dt = '${bizdate}'`（关闭）；③ 新值插入新行（`start_dt = '${bizdate}'`, `end_dt = '9999-12-31'`）；④ `FULL OUTER JOIN` 一次写出。查询「某天状态」用 `WHERE start_dt <= d AND d < end_dt`。

### 2.5 数据湖与湖仓一体：Delta Lake / Apache Iceberg

数据湖（S3/HDFS 上的 Parquet 文件集合）便宜、开放，但缺少表级事务、schema 约束与小文件治理；**湖仓一体 (Lakehouse)** 用「元数据日志 + 文件清单」在上层补回数据库语义：

| 能力 | 实现要点（Delta / Iceberg 的共同思路） | 价值 |
|------|----------------------------------------|------|
| **ACID** | 以原子提交的提交日志（Delta 的 `_delta_log/` JSON + checkpoint；Iceberg 的 `snapshot` + `manifest`）标识当前有效文件集合，写 = 写新文件 + 原子切换元数据 | 失败不脏读、并发写串行化（乐观并发） |
| **Schema Evolution** | 元数据记录列 ID 与类型，新增/重命名/删列不改写数据文件 | 源表变更无需重刷历史 |
| **时间旅行 (Time Travel)** | 按 snapshot ID 或时间戳读取历史版本 | 回溯、审计、可复现报表 |
| **小文件治理 (Compaction)** | 后台合并小文件为大批量文件，并按维度重排（Z-Order / sort） | 避免「元数据瓶颈 + 扫描放大」 |

> 小文件的代价是双重的：每个文件一次打开+元数据读（数量 $F$ 使计划与调度开销 $O(F)$），且压缩/列跳过失效——所以流式入湖必须配 compaction 任务。

### 2.6 大数据计算模型：MapReduce、Spark 与数据倾斜

**MapReduce 三阶段**：`map`（逐条转换，产出中间键值）→ `shuffle`（按 key 分区、排序、跨网络拉取）→ `reduce`（按 key 聚合）。以 WordCount 推演：输入 `"a b a"`：

```text
map:      "a b a" -> [(a,1), (b,1), (a,1)]
shuffle:  按 key 分组 -> a: [1,1]     b: [1]
reduce:   sum            -> (a,2)     (b,1)
```

**代价模型**：所有记录至少被读写一次，shuffle 需落盘 + 跨节点传输：

$$T \approx T_{\text{map}} + T_{\text{shuffle}} + T_{\text{reduce}}, \qquad T_{\text{shuffle}} \propto \frac{\text{中间数据量}}{\text{网络带宽}} + \frac{\text{中间数据量}}{\text{磁盘写带宽}}\times 2$$

其中中间数据量 $\propto \sum_{w} \text{deg}(w)\cdot|\text{key}|$；**map-side combine（局部聚合）**能把 $\text{deg}(w)$ 压成 1，是 WordCount 类聚合最重要的优化。

**数据倾斜 (Data Skew)**：少数热点 key 让个别 reducer 处理 $O(N)$ 数据，总耗时由最慢的 reducer 决定。对策：**两阶段聚合（加盐）**——给 key 加随机前缀 `key#rand(0..R)` 先局部聚合、再去前缀全局聚合，把 1 个热 key 拆成 $R$ 个；**map-side 预聚合**先在 map 端压 `COUNT/SUM`；**倾斜 join** 用小表广播，或把大 key 单独切分/加盐双写后合并。

**Spark 的 DAG + RDD/DataFrame**：transformation（`map/filter/join/groupBy`）**惰性**只记血缘，action（`count/collect/write`）才触发生成 DAG 并按 stage 执行；**窄依赖**（可流水线、无 shuffle）与**宽依赖**（需 shuffle、按 key 重分布）是 stage 划分的依据。相较 MapReduce 每轮落盘，Spark 把中间结果尽量留在内存（shuffle 仍要落盘以保证容错），因此多轮迭代（如机器学习）快一个数量级。

### 2.7 流处理：时间语义、窗口、Watermark 与 Exactly-Once

| 概念 | 含义 | 工程要点 |
|------|------|----------|
| **事件时间 (Event Time)** | 事件实际发生的时刻（日志里的时间戳） | 结果可重放、可复现；需处理乱序与迟到 |
| **处理时间 (Processing Time)** | 算子处理该事件的机器时间 | 延迟低、语义简单；结果不可复现 |
| **窗口** | 滚动（固定不重叠）、滑动（重叠步长）、会话（间隙聚合） | 窗口按事件时间划分，触发条件由 watermark 决定 |
| **Watermark** | 断言「事件时间 $\le W$ 的数据已到齐」 | $W = \max(\text{已见事件时间}) - \text{允许乱序 } \delta$；$W \ge \text{窗口结束}$ 时触发并关闭窗口 |
| **Exactly-once** | 故障恢复后每条记录对结果恰好贡献一次 | 靠 checkpoint（状态快照）+ 两阶段提交/幂等写入（upsert）实现 |

**Flink 概览**：以事件时间与状态为核心——Chandy-Lamport 式分布式 checkpoint 周期性快照算子状态（屏障 barrier 对齐），故障时从最近 checkpoint 恢复并重放源端 offset，配合事务性 sink 达到端到端 exactly-once；它是「批流一体」的代表（有界流即批）。**迟到数据的三种处理**：直接丢弃；`allowedLateness` 允许窗口延迟关闭并触发更新；侧输出（side output）落到补偿表离线回刷。

### 2.8 SQL 到执行：裁剪、下推与 join 策略

- **分区裁剪 (Partition Pruning)**：`WHERE dt = '...'` 让优化器只读取对应目录（§3 实测 0.40s vs 1.38s）；分区列须参与过滤条件、且类型一致（避免隐式转换导致裁剪失效）。
- **谓词下推 (Predicate Pushdown)**：过滤尽量下推到 Parquet 读层（统计信息 min/max 跳过 row group），减少解压与物化。
- **列裁剪**：只读被引用的列（§2.1）。
- **广播 join (Broadcast Hash Join)**：小表（如小于阈值 $\theta \approx 10$ MB）复制到每个节点，与本地大表做哈希探测；网络代价 $O(|B| \cdot \text{节点数})$，避免对大表的 shuffle。
- **Shuffle Hash/Sort-Merge Join**：两表都按 join key 重分区，使同 key 落到同一分区；网络与落盘代价 $O(|A|+|B|)$，适合大表 × 大表。
- **Join 倾斜**：某个 key 占绝大多数行，单个分区成为瓶颈 → 加盐打散（拆成 $R$ 份并行，最后合并）、把极端大 key 单独抽出广播、或在源头上过滤/去重。

### 2.9 数据治理：元数据、血缘、质量与口径

- **元数据与血缘**：技术元数据（表结构、分区、存储格式、任务依赖）与业务元数据（指标定义、负责人、安全等级）是搜索、权限管控与影响分析的基础；**血缘 (Lineage)** 从 SQL 解析出**表级与列级**的输入→输出关系形成有向图，用于改动影响面评估（「改 `dwd_order_detail.amount` 会影响哪些 ADS 报表？」）、故障追溯与废弃表识别。
- **数据质量校验**：完整性（`COUNT` 非空比）、唯一性（主键唯一）、有效性（值域/格式/枚举）、一致性（跨表对账）、及时性（分区产出时间 SLA）——每条规则有明确阈值与告警，最好在 DWD 层做统一卡点。
- **口径一致性**：同一指标（如「支付 GMV」）必须**唯一出处**（一个 DWD 字段 + 一个 ADS 指标定义），禁止各报表各自写 `CASE WHEN`；口径文档与指标字典纳入元数据并与血缘绑定。

---

## 3. 可运行代码实现：ODS→ADS 的 SQL 与列式加速实测

### 3.1 一个从 ODS 到 ADS 的完整 SQL 例子

```sql
-- ① ODS（贴源层）：ods_order_log(order_id, user_id, amount, status, update_time, dt)
--    原样落地：同一订单可能重复上报，状态可能乱序到达（旧状态晚到）

-- ② DWD（明细层）：窗口函数去重 —— 每个 order_id 只保留 update_time 最新的一条
INSERT OVERWRITE TABLE dwd_order_detail PARTITION (dt = '${bizdate}')
SELECT order_id, user_id, amount, status, update_time
FROM (
  SELECT order_id, user_id, amount, status, update_time,
         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY update_time DESC) AS rn
  FROM ods_order_log
  WHERE dt = '${bizdate}'
) t
WHERE rn = 1;                                   -- 粒度：一行 = 一个订单的最新状态

-- ③ DWS（汇总层）：按用户轻度汇总，只放可加度量（上卷可重算，避免半可加被二次求和）
INSERT OVERWRITE TABLE dws_user_1d PARTITION (dt = '${bizdate}')
SELECT user_id,
       COUNT(DISTINCT order_id)                              AS order_cnt,  -- 去重计数（ADS 可复用）
       SUM(CASE WHEN status = 'PAID' THEN amount ELSE 0 END) AS pay_gmv     -- 可加度量
FROM dwd_order_detail
WHERE dt = '${bizdate}'
GROUP BY user_id;

-- ④ ADS（应用层）：补上半可加度量 —— "最近一单金额"只能取最新一条，不能对历史求和
INSERT OVERWRITE TABLE ads_user_1d PARTITION (dt = '${bizdate}')
SELECT d.user_id, d.order_cnt, d.pay_gmv, l.amount AS last_order_amount
FROM dws_user_1d d
LEFT JOIN (
  SELECT user_id, amount,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY update_time DESC) AS rn
  FROM dwd_order_detail
  WHERE dt = '${bizdate}'
) l ON l.user_id = d.user_id AND l.rn = 1
WHERE d.dt = '${bizdate}';
```

> 读法：② 用窗口函数解决「重复 + 乱序」，是全链路唯一做去重的地方；③ 只沉淀可加度量；④ 回明细补半可加指标。每一步 `INSERT OVERWRITE ... PARTITION` 都是**幂等**的——重跑同一 `bizdate` 得到同一结果，这是调度可重跑的前提。

### 3.2 Python + DuckDB：列式、分区与向量化的加速实测

```python
import os, time, duckdb                        # pip install duckdb
os.makedirs("dw/ods_order", exist_ok=True)    # COPY 不会自动创建父目录

con = duckdb.connect()                        # 进程内 OLAP 引擎（列存 + 向量化执行）
con.execute("SET threads TO 4")

# 1) 造数并落地：30 万行订单流水（约 208 天），写成「按 dt 分区的 Parquet」= 目录即分区
con.execute("""
CREATE TABLE raw AS
SELECT i                                              AS order_id,
       i % 50000                                      AS user_id,
       (i % 97) + 1                                   AS amount,
       TIMESTAMP '2025-01-01' + INTERVAL (i) MINUTE   AS ts,
       strftime(TIMESTAMP '2025-01-01' + INTERVAL (i) MINUTE, '%Y-%m-%d') AS dt
FROM range(300000) t(i)
""")
con.execute("""
COPY raw TO 'dw/ods_order'
(FORMAT PARQUET, PARTITION_BY (dt), OVERWRITE_OR_IGNORE 1, COMPRESSION ZSTD)
""")

def timed(label, sql):
    t0 = time.perf_counter()
    rows = con.sql(sql).fetchall()
    print(f"{label:<20} {time.perf_counter() - t0:6.3f}s   rows={len(rows)}")

# 2) 分区裁剪 + 列裁剪：dt 过滤只读对应分区目录，且只解压 user_id/amount 两列
timed("分区裁剪+列裁剪", """
    SELECT user_id, SUM(amount) AS gmv
    FROM read_parquet('dw/ods_order/*/*.parquet')
    WHERE dt = '2025-07-01' GROUP BY user_id
""")

# 3) 对照：不写 dt 过滤 -> 读取全部 208 个分区（分区裁剪失效，列裁剪仍在）
timed("全分区扫描", """
    SELECT user_id, SUM(amount) AS gmv
    FROM read_parquet('dw/ods_order/*/*.parquet')
    GROUP BY user_id
""")

# 4) 向量化 vs 逐行：同一份内存数据，DuckDB 列式批量聚合 vs Python 逐元素循环
con.execute("CREATE TABLE mem_amount AS SELECT amount FROM read_parquet('dw/ods_order/*/*.parquet')")
vals = [r[0] for r in con.sql("SELECT amount FROM mem_amount").fetchall()]
t0 = time.perf_counter()
vec = con.sql("SELECT SUM(amount * 2 + 1) FROM mem_amount").fetchall()[0][0]
t1 = time.perf_counter()
loop = sum(x * 2 + 1 for x in vals)
t2 = time.perf_counter()
print(f"向量化聚合 {t1 - t0:.4f}s   Python 逐行 {t2 - t1:.4f}s   equal={vec == loop}")
```

```text
$ python dw_demo.py
分区裁剪+列裁剪              0.404s   rows=1440
全分区扫描                 1.384s   rows=50000
向量化聚合 0.0096s   Python 逐行 0.0431s   equal=True
```

> 实测（8 核笔记本，DuckDB 2.x，数值随机器浮动）：① 同一聚合，加 `dt` 过滤后只读 1/208 的分区，耗时从 1.38s 降到 0.40s——这就是 §2.8 的**分区裁剪**；② 向量化聚合比 Python 逐元素循环快约 4~7 倍，二者结果 `equal=True`——这就是 §2.1 的**向量化执行 + 列裁剪**。请把这两组对比当作可复现实验：固定输入行数、固定过滤条件、重复取中位数。

---

## 4. 教材化例题与解析

### 例题 1：星型 vs 雪花与分层落位

**题目**：某电商需要在 ADS 出「按省份、按品类、按月的 GMV 与客单价」，数据源为订单库 `orders(order_id, user_id, sku_id, amount, status, update_time)`、商品库 `sku(sku_id, cate_id, cate_name)`、类目表 `cate(cate_id, parent_id)`。请给出 ODS→DWD→DWS→ADS 的分层落位与建模选择。

<details>
<summary>Check Solution</summary>

**ODS**：`ods_order_log`、`ods_sku`、`ods_cate`（贴源，按 `dt` 分区）。**DWD**：① 用窗口函数按 `order_id` 去重取最新状态，得到 `dwd_order_detail(order_id, user_id, sku_id, amount, status, update_time)`；② 维度退化与打平：把 `sku` 与 `cate` 关联后**打平**成宽维表 `dim_sku(sku_id, cate_id, cate_name, parent_id, cate_l1 …)`——若维度层次只有一两层，**选星型**（少 join、易广播）；若类目树很深且频繁调整，可拆成雪花（`dim_sku → dim_cate`），但要在 CBO 下观察 join 代价。

**DWS**：按「用户 × 日期」做 `dws_user_1d(order_cnt, pay_gmv)`；GMV 是可加度量，可按月/品类上卷；`COUNT(DISTINCT order_id)` 已在 DWD 粒度唯一，可在报表层直接复用或保留 HLL 草图。**ADS**：按「省份 × 品类 × 月」聚合 GMV；**客单价 = GMV / 下单用户数** 是非可加度量——必须由 `SUM(gmv) / COUNT(DISTINCT user_id)` **从分子分母重算**，绝不能把各天的客单价再求平均（会产生辛普森悖论式偏差）。

</details>

### 例题 2：数据立方体基数与物化视图选择

**题目**：事实表 `fact_order` 有 $N = 10^8$ 行，维度基数分别为：日期 365、省份 34、品类 50、渠道 8、用户 5000 万。若全物化所有 cuboid，(a) 共多少个 cuboid？(b) 存储量上界如何估算？(c) 只有 6 个 cuboid 的存储预算，你会怎么选？

<details>
<summary>Check Solution</summary>

(a) $d = 5$，cuboid 总数 $= 2^5 = 32$（含最细粒度的自身与 `GROUP BY ()` 的全局汇总）。

(b) 一个 cuboid $S$ 的行数 $\approx \min\big(N, \prod_{i \in S}|d_i|\big)$：全部维度为 $\min(10^8, 365 \times 34 \times 50 \times 8 \times 5\times10^7) = 10^8$ 行（最细，通常就是事实表本身，不必物化）；去掉「用户」为 $365 \times 34 \times 50 \times 8 = 4{,}964{,}000$ 行；日期 × 省份 × 品类为 $620{,}500$ 行；仅日期 × 省份为 $12{,}410$ 行。

(c) **选「高收益、小体积」的 cuboid**：去掉用户维度后基数骤降 4 个数量级，是收益最大的聚合（几乎覆盖全部非用户粒度报表）；其次选日期×省份×品类×渠道、日期×品类、日期×省份、月×省份×品类（若日期有层级 `天→月`，月级可由天级上卷得到）。原则：① 优先物化「维度基数乘积小但命中率高」的子集；② 利用层级关系（年/月/周由上卷得到），避免同时物化父子 cuboid；③ 把存储留给**查询日志中 80% 命中**的组合——这就是实践中的贪心选择思路。

</details>

### 例题 3：WordCount 的 MapReduce 推演与数据倾斜

**题目**：对输入分片 `"a b a"`、`"b c a"` 做 WordCount，写出 map/shuffle/reduce 的中间结果；若输入中 `"the"` 出现 $10^8$ 次而其他词各出现 1 次，说明倾斜现象与处理方案。

<details>
<summary>Check Solution</summary>

**map**（按行）：
- 分片 1 → `[(a,1), (b,1), (a,1)]`；分片 2 → `[(b,1), (c,1), (a,1)]`

**map-side combine**（可选但重要）→ `[(a,2), (b,1)]` 与 `[(a,1), (b,1), (c,1)]`，shuffle 量减半。**shuffle**（按 key 分区 + 排序）→ `a: [2, 1]`、`b: [1, 1]`、`c: [1]`；**reduce**（sum）→ `(a,3), (b,2), (c,1)` ✓

**倾斜**：`"the"` 的 $10^8$ 条记录全落到同一个 reducer/同一个分区，任务长尾，总耗时 ≈ 处理 `"the"` 的时间，其余 reducer 早早空闲。处理：① **两阶段聚合**：map 端先输出 `("the#" + rand(0..9), 1)`，先按加盐 key 聚合（10 个 reducer 分摊），第二阶段去掉 `#` 后缀再 `SUM` 得到最终计数；② **map-side combine** 先把 `"the"` 压成 `("the", 10^7)` 级别的一条；③ 若 `"the"` 是停用词，直接在 map 端过滤（最省力的工程解）。

</details>

## 5. 练习库 (Exercises)

### 练习 1：SCD2 拉链表的增量 SQL

**题目**：`dwd_user_zip(user_id, level, start_dt, end_dt)` 保存用户等级历史；`ods_user(user_id, level, update_dt, dt)` 是每日全量快照。写出 `bizdate` 当天的拉链更新 SQL（变更行关旧开新，未变行不动）。

<details>
<summary>Check Solution</summary>

```sql
WITH changed AS (                              -- 等级变化或新出现的用户
  SELECT s.user_id, s.level AS new_level
  FROM (SELECT user_id, level FROM ods_user WHERE dt = '${bizdate}') s
  LEFT JOIN (SELECT user_id, level FROM dwd_user_zip WHERE end_dt = '9999-12-31') c
    ON s.user_id = c.user_id
  WHERE c.user_id IS NULL OR s.level <> c.level
),
keep AS (                                      -- ① 未变化的当前行：原样保留
  SELECT z.user_id, z.level, z.start_dt, z.end_dt FROM dwd_user_zip z
  WHERE z.end_dt = '9999-12-31' AND NOT EXISTS (SELECT 1 FROM changed x WHERE x.user_id = z.user_id)
),
closed AS (                                    -- ② 变化的旧行：关闭 end_dt = bizdate
  SELECT z.user_id, z.level, z.start_dt, '${bizdate}' AS end_dt
  FROM dwd_user_zip z JOIN changed ch ON ch.user_id = z.user_id
  WHERE z.end_dt = '9999-12-31'
),
opened AS (                                    -- ③ 变化的新行：开新版本（当前有效）
  SELECT user_id, new_level AS level, '${bizdate}' AS start_dt, '9999-12-31' AS end_dt
  FROM changed
)
INSERT OVERWRITE TABLE dwd_user_zip PARTITION (dt = '${bizdate}')
SELECT * FROM keep UNION ALL SELECT * FROM closed UNION ALL SELECT * FROM opened;
```

要点：① `changed` 由「当日快照」与「当前有效行」比对得到（`LEFT JOIN` 且 `old_level IS NULL OR new_level <> old_level`）；② 变化的旧行把 `end_dt` 关到 `bizdate`（左闭右开口径：`[start_dt, end_dt)`）；③ 变化的新行开 `start_dt = bizdate, end_dt = '9999-12-31'`；④ 未变化行原样保留；⑤ 三路 `UNION ALL` 后用 `INSERT OVERWRITE` 覆盖当日分区，因此**重跑幂等**。查询历史某天：`WHERE start_dt <= d AND d < end_dt`。

</details>

### 练习 2：列存与分区的 I/O 估算

**题目**：表有 200 列、$10^9$ 行、每值 8 字节未压缩。查询需要 4 列并对 1 年的 365 个日分区中的 1 天过滤。分别估算：(a) 行存全表扫描；(b) 列存列裁剪后全扫描；(c) 列存 + 分区裁剪。假设压缩比 5×。

<details>
<summary>Check Solution</summary>

原表大小：$10^9 \times 200 \times 8\text{ B} = 1.6 \times 10^{12}\text{ B} \approx 1.6$ TB。

(a) **行存全表扫描**：读全部 1.6 TB（行存无法跳过列），压缩后约 $0.32$ TB。**(b) 列存 + 列裁剪**（未裁剪分区）：只读 4/200 列 → $1.6 \times 10^{12} \times \frac{4}{200} = 3.2 \times 10^{10}\text{ B} \approx 32$ GB，压缩后 $\approx 6.4$ GB。**(c) 再加分区裁剪**：只读 1/365 的日分区 → $32\text{ GB} \times \frac{1}{365} \approx 90$ MB，压缩后 $\approx 18$ MB。

结论：I/O 从 320 GB 降到 18 MB（约 18000 倍），其中**列裁剪贡献 50×、分区裁剪贡献 365×**——这就是为什么数仓建表时「分区列和排序列」的设计比索引更重要，也解释了 §3 实测中 1.38s → 0.40s 的来源。

</details>

### 练习 3：流处理的 Watermark 与迟到数据

**题目**：Flink 按事件时间做 10 分钟滚动窗口（窗口 `[10:00, 10:10)`），允许乱序 $\delta = 2$ 分钟。问：(1) 何时触发该窗口？(2) 一条事件时间为 `10:05`、但 `10:13` 才到达的记录会被怎样处理？(3) 如何做到端到端 exactly-once？

<details>
<summary>Check Solution</summary>

(1) watermark $W = \max(\text{已见事件时间}) - \delta$；当 $W \ge 10{:}10$ 时窗口触发并关闭，即已见事件时间达到 `10:12` 之后（若之后不再有更大的事件时间，则依靠 source 空闲/有界流的结束标记推进）。

(2) `10:13` 到达时已见最大值至少 `10:13` → $W \ge 10{:}11 > 10{:}10$，窗口已触发关闭，按默认策略该记录**被丢弃**；若设置 `allowedLateness = 5min`，窗口保留到 $W \ge 10{:}15$，记录仍会参与一次更新后的聚合结果；也可用侧输出（side output）收集迟到数据到补偿表离线回刷。

(3) **端到端 exactly-once** = ① Source 可重放（Kafka offset 记录在 checkpoint 中）；② 算子状态通过 Chandy-Lamport 屏障对齐做分布式快照，故障从最近 checkpoint 恢复并重放；③ Sink 端事务提交（两阶段提交，checkpoint 完成时才 commit）或**幂等写入**（按 `(主键, 窗口)` upsert，重放不产生重复）。仅靠「至少一次 + 幂等」也能在结果层面等价于 exactly-once，这是工程上最常见的选择。

</details>
