---
title: 索引与查询优化 (Indexing & Query Optimization)
description: 从 B+ 树高度上界到连接代价模型与执行计划优化的教程
---


# 索引与查询优化：从 B+ 树到代价模型

> **教材化导言**：索引是"**以空间换时间**"的经典工程取舍，而查询优化是"**以搜索换执行代价**"的编译问题。本页在**知识体系**中位于[数据库设计与范式](./design-normalization)（逻辑模式）与[存储引擎原理](./storage-engines)（物理页）之间，负责把逻辑查询翻译为 I/O 最优的物理执行计划。前置知识：B 树、哈希表、排序、组合数学。

<KnowledgeCard type="info" title="核心定义">

**B+ 树（B+ Tree）**是一棵平衡多路查找树：内部节点只存键用于导航，全部数据记录（或行指针）存于叶子，叶子之间用链表串联以支持范围扫描。

**关键不变量**：设阶为 $m$，则每个内部节点有 $\lceil m/2 \rceil \le k \le m$ 个孩子，叶子节点存放 $\lceil m/2 \rceil - 1 \le k \le m-1$ 个键。平衡性由所有叶子等深保证。

</KnowledgeCard>

---

## 1. B+ 树结构与高度上界推导

### 1.1 结构

```text
              [ 30 | 60 ]                    内部节点(导航键)
             /     |      \
      [10|20]   [40|50]   [70|80]            叶子层(数据+链表)
        ↔         ↔          ↔               叶间双向链表
```

### 1.2 高度上界定理

> **定理**：含 $N$ 个键、阶为 $m$ 的 B+ 树，高度 $h$ 满足：
> $$h \le \log_{\lceil m/2 \rceil} N$$

**推导**：根至少 2 个孩子，其余每个内部节点至少 $\lceil m/2 \rceil$ 个孩子。故第 $h$ 层至少有 $2 \cdot \lceil m/2 \rceil^{\,h-1}$ 个节点，每节点至少 $\lceil m/2 \rceil - 1$ 个键。令 $2 \lceil m/2 \rceil^{h-1} \ge N$，取对数得 $h \le \log_{\lceil m/2 \rceil} N + 1$，忽略常数项即得上界。$\blacksquare$

**工程直觉**：InnoDB 页 16KB，`INT` 主键 + 6 字节指针约 14 字节，$m \approx 1170$；一层可索引约 $1170$ 项，两层约 $1.3\times10^6$，三层约 $1.6\times10^9$。故**千万级表索引高度通常仅 3**，查一次最多 3 次页 I/O。

### 1.3 复杂度

| 操作 | 时间 | I/O |
|------|------|-----|
| 等值查找 | $O(\log_m N)$ | $O(h)$ 页 |
| 范围查找 $[a,b]$ | $O(\log_m N + k)$ | $O(h + k/B)$ 页 |
| 插入/删除 | $O(\log_m N)$ | $O(h)$（含分裂/合并） |

其中 $k$ 为结果行数，$B$ 为每页可容纳记录数。

---

## 2. 索引类型与工程原则

### 2.1 聚簇 vs 非聚簇索引

- **聚簇索引（Clustered）**：叶子即数据行，物理顺序 = 索引顺序。InnoDB 主键索引即聚簇索引。
- **非聚簇索引（Secondary/非聚簇）**：叶子存主键值（行指针），需**回表**取完整行。

```text
聚簇索引叶子:  [ key | row_data........................ ]
二级索引叶子:  [ key | primary_key ] ──回表──▶ 聚簇索引
```

### 2.2 覆盖索引与回表消除

若查询所需列全部包含在二级索引中，则无需回表（`Using index`）：

```sql
-- 建立覆盖索引
CREATE INDEX idx_dept_name ON Student(sdept, sname);

-- 覆盖查询：只读索引即可
SELECT sdept, sname FROM Student WHERE sdept = 'CS';
```

### 2.3 最左前缀原则

复合索引 `(a, b, c)` 只能被 `a`、`(a,b)`、`(a,b,c)` 前缀的条件有效利用；跳过 `a` 直接用 `b`、`c` 无法定位。

```sql
-- idx(a, b, c)
WHERE a=1 AND b=2          -- ✓ 用 a,b
WHERE b=2 AND c=3          -- ✗ 跳过 a, 失效
WHERE a=1 AND c=3          -- △ 用 a, c 无法定位(仅 a 有效)
WHERE a=1 AND b>2 AND c=3  -- △ a,b 范围后 c 无法继续定位
```

### 2.4 索引下推 (Index Condition Pushdown, ICP)

把可在索引层判定的条件下推到存储引擎，减少回表次数：

```sql
-- MySQL 5.6+ 默认开启 ICP
SELECT * FROM Student WHERE sdept='CS' AND sname LIKE '张%';
-- 在二级索引上先过滤 sname LIKE '张%', 再回表
```

### 2.5 哈希索引与位图索引

| 类型 | 适用 | 特点 |
|------|------|------|
| B+ 树 | 范围、排序、前缀 | 通用 |
| 哈希 | 仅等值查询 | $O(1)$，不支持范围 |
| 位图 | 低基数枚举列（性别、状态） | OLAP，位运算快，写代价高 |
| 倒排 | 全文检索 | 词→文档列表 |

---

## 3. 选择性、基数估计与直方图

- **选择性（Selectivity）** $= \dfrac{\text{满足条件的不同值数}}{\text{总行数}}$，越接近 1 越适合建索引。
- **基数（Cardinality）**：列上不同值的个数。
- **直方图（Histogram）**：等宽/等深直方图近似描述数据分布，供优化器估算选择率。

```text
等深直方图 (300 行分 3 桶, 每桶 100 行):
  bucket1: [1..10]     bucket2: [11..15]     bucket3: [16..100]
  频度不均但桶高相等 → 更好处理数据倾斜
```

**估算代价**：假设均匀分布，$|R| \times \text{选择率}$。实际因倾斜常偏离，故需直方图修正。

---

## 4. 连接算法的代价模型

设 $|R|=N_R,\ |S|=N_S$，每页 $B$ 条记录，R 页数 $P_R$，内存缓冲 $M$ 页。

### 4.1 嵌套循环连接 (Nested Loop Join)

```text
for each r in R:
    for each s in S:
        if match(r, s): emit
```

代价 $= P_R + N_R \cdot P_S$（最坏）。**块嵌套**：以块为单位，$P_R + P_R\cdot P_S$（每块一次内层扫描）。

### 4.2 排序归并连接 (Sort-Merge Join)

先排序再归并：$O(P_R \log P_R + P_S \log P_S + P_R + P_S)$。适合两表已按连接键有序或结果需排序的场景。

### 4.3 哈希连接 (Hash Join)

```text
build:  扫描 R, 建哈希表 h[key] → 桶
probe:  扫描 S, 对 s 在 h[s.key] 中找匹配
```

代价 $= P_R + P_S$（若 $R$ 的较小者能放入 $M$ 页内存）；否则分区多趟。**只支持等值连接**。

### 4.4 代价对比

| 算法 | 复杂度 | 前提 |
|------|--------|------|
| 块嵌套循环 | $P_R + P_R\cdot P_S$ | 通用 |
| 排序归并 | $P\log P + P_R + P_S$ | 等值/需要有序 |
| 哈希连接 | $P_R + P_S$ | 等值 + 内存足够 |

**连接顺序的搜索空间**：$n$ 表连接有 $\dfrac{(2n-2)!}{(n-1)!}$ 种左右树形态，故优化器用**动态规划**（System-R 风格，$O(3^n)$）或遗传/贪心（$O(n^2)$）搜索。

---

## 5. 查询重写的启发式规则

```text
1. 选择下推: 尽早过滤, 减小中间结果
2. 投影下推: 只保留后续需要的列
3. 连接重排: 让选择率高的先连接
4. 子查询去相关: EXISTS → Semi-Join
5. 表达式简化: WHERE 中常量折叠、恒真恒假消除
6. 视图内联: 展开视图再优化
```

```sql
-- 优化前: 先笛卡尔积再过滤
SELECT S.sname FROM Student S, SC WHERE S.sid = SC.sid AND SC.grade > 90;

-- 优化后: 连接 + 下推过滤(优化器通常自动完成)
SELECT S.sname FROM Student S
JOIN SC ON S.sid = SC.sid
WHERE SC.grade > 90;
```

---

## 6. 慢查询定位

```sql
-- 开启慢查询日志
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 1;

-- 查看执行计划
EXPLAIN SELECT ...;
EXPLAIN ANALYZE SELECT ...;   -- 含实际耗时
```

**定位流程**：① 慢日志/monitor 找到慢 SQL → ② `EXPLAIN` 看 `type`/`key`/`rows`/`Extra` → ③ 判断是否全表扫描（`type=ALL`）、是否 `Using filesort`/`Using temporary` → ④ 建/改索引或重写 SQL → ⑤ 再 `EXPLAIN` 验证。

```text
常见根因:
- 索引缺失 → type=ALL
- 索引失效(函数/隐式类型转换/前导通配符) → key=NULL
- 回表过多 → 用覆盖索引
- 排序/临时表 → Using filesort / Using temporary
```

---

## 7. 教材化例题与解析

### 例题 1：B+ 树高度

**题目**：InnoDB 页 16KB，主键 `BIGINT`(8B)+6B 指针，问索引 10 亿行数据需要几层？

<details>
<summary>Check Solution</summary>

每指针项约 $8+6=14$ 字节，一个 16KB 页可容约 $16384/14 \approx 1170$ 个指针，故 $m\approx1170$，$\lceil m/2\rceil\approx585$。

由 $h \le \log_{585}(10^9)$：$\log_{585}10^9 = \dfrac{9\ln10}{\ln585} = \dfrac{20.72}{6.37} \approx 3.25$。

考虑叶子容量，实际约 **3~4 层**。即一次等值查找最多 3~4 次页 I/O。

</details>

### 例题 2：最左前缀

**题目**：索引 `idx(a,b,c)`，以下哪些查询能用上索引？(1) `WHERE a=1`；(2) `WHERE a=1 AND b=2`；(3) `WHERE b=2`；(4) `ORDER BY a,b`。

<details>
<summary>Check Solution</summary>

1. ✓ 用 `a`。
2. ✓ 用 `a,b`。
3. ✗ 未含最左列 `a`，失效（全扫）。
4. ✓ 可用索引有序性直接输出，免 `filesort`。

</details>

### 例题 3：连接算法选择

**题目**：$R$ 1000 行 100 页，$S$ 10 行 1 页，内存 5 页，做等值连接，选哪种算法？

<details>
<summary>Check Solution</summary>

小表 $S$ 仅 1 页，可整体载入内存作 build 侧，用**哈希连接**代价约 $P_R+P_S = 101$ 页 I/O。块嵌套亦可行但代价约 $100 + 100\times1=200$ 页，故哈希连接更优。若结果需排序则考虑排序归并。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：索引选择性

**题目**：某表 100 万行，`status` 列只有 3 个取值，`email` 列几乎唯一。哪个列更适合建索引？

<details>
<summary>Check Solution</summary>

`email`。选择性 $\approx 1$（几乎唯一），索引可把查询从全表 $O(N)$ 降到 $O(\log N)$。`status` 选择性 $= 1/3$，索引扫描可能反而不如全扫（优化器常放弃）。低基数列宜用**位图索引**或组合进复合索引。

</details>

### 练习 2：覆盖索引改写

**题目**：`SELECT sname FROM Student WHERE sdept='CS'`，已有 `idx(sdept)`，如何消除回表？

<details>
<summary>Check Solution</summary>

把 `sname` 加入索引：`CREATE INDEX idx_dept_name ON Student(sdept, sname)`。此时查询所需列全在索引中，`EXPLAIN` 的 `Extra` 显示 `Using index`，无需回表。

</details>

### 练习 3：索引失效

**题目**：`WHERE phone = 13800000000`（`phone` 为 `VARCHAR`）为何可能失效？

<details>
<summary>Check Solution</summary>

隐式类型转换：常量是数值，MySQL 会把 `phone` 列转换为数值再比较（对列施加函数），破坏索引有序性。改写为字符串字面量 `WHERE phone = '13800000000'` 即可走索引。

</details>
