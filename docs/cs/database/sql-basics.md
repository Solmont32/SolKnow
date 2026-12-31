---
title: SQL 语言详解 (SQL Fundamentals)
description: 从 DDL 到窗口函数、CTE 与执行计划阅读的 SQL 全栈教程
---


# SQL 语言详解：声明式的数据操纵与执行语义

> **教材化导言**：SQL 是关系模型的**工业级接口**，其表面语法（SELECT … FROM … WHERE）极为平易，而真正的工程深度藏于"**声明式意图 → 执行语义 → 物理执行计划**"的翻译过程。本页在**知识体系**中承接[关系型数据库理论](./relational-theory)，把每个 SQL 子句映射回关系代数运算，并量化 JOIN、子查询与窗口函数的执行代价。前置知识：关系代数、集合运算。

<KnowledgeCard type="info" title="核心定义">

SQL 按功能分为四类：
- **DDL**（数据定义）：`CREATE / ALTER / DROP / TRUNCATE`
- **DML**（数据操纵）：`SELECT / INSERT / UPDATE / DELETE`
- **DCL**（数据控制）：`GRANT / REVOKE`
- **TCL**（事务控制）：`COMMIT / ROLLBACK / SAVEPOINT`

一条 `SELECT` 的逻辑执行顺序为：`FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT`（注意与书写顺序不同）。

</KnowledgeCard>

---

## 1. DDL：数据定义

```sql
CREATE TABLE Student (
    sid     INT PRIMARY KEY AUTO_INCREMENT,
    sname   VARCHAR(50)  NOT NULL,
    sage    INT          CHECK (sage BETWEEN 15 AND 50),
    sgender CHAR(1)      DEFAULT 'M',
    sdept   VARCHAR(30),
    CONSTRAINT chk_gender CHECK (sgender IN ('M','F'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 视图：逻辑虚拟表，不落地存储
CREATE VIEW v_cs_student AS
SELECT sid, sname FROM Student WHERE sdept = 'CS';

-- 物化视图：结果物理落地（MySQL 需用触发器/表模拟）
CREATE MATERIALIZED VIEW mv_dept_stat AS
SELECT sdept, COUNT(*) AS cnt FROM Student GROUP BY sdept;
```

**视图 vs 物化视图**：

| 维度 | 视图 (View) | 物化视图 (Materialized View) |
|------|-------------|------------------------------|
| 存储 | 只存定义 | 存结果快照 |
| 查询代价 | 每次展开重算 | 直接读快照，快 |
| 更新代价 | 无 | 需刷新（全量/增量） |
| 适用 | 简化查询、安全隔离 | 大聚合、报表加速 |

**约束与触发器**：`NOT NULL / UNIQUE / PRIMARY KEY / FOREIGN KEY / CHECK` 属于声明式约束；触发器（Trigger）为命令式，在 `BEFORE/AFTER INSERT/UPDATE/DELETE` 时执行，因隐蔽副作用而应谨慎使用。

---

## 2. DML 与 JOIN 家族的执行语义

### 2.1 JOIN 语义与代价

| JOIN | 关系代数 | 语义 | 代价（嵌套循环） |
|------|----------|------|------------------|
| INNER | $R \bowtie S$ | 仅保留匹配行 | $O(|R|\cdot|S|)$ |
| LEFT | $R ⟕ S$ | 保留左表全部，右表补 NULL | 同上 |
| RIGHT | $R ⟖ S$ | 保留右表全部 | 同上 |
| FULL | $R ⟗ S$ | 保留两表全部 | 左∪右 |
| CROSS | $R \times S$ | 笛卡尔积 | $O(|R|\cdot|S|)$ |
| 自连接 | $R \bowtie_\theta R$ | 同表别名的连接 | 依 θ 而定 |

```sql
-- INNER JOIN：仅选课学生
SELECT S.sname, C.cname, SC.grade
FROM Student S
JOIN SC     ON S.sid = SC.sid
JOIN Course C ON SC.cid = C.cid;

-- LEFT JOIN：含未选课学生（右表补 NULL）
SELECT S.sname, SC.grade
FROM Student S
LEFT JOIN SC ON S.sid = SC.sid;

-- FULL JOIN（MySQL 用 UNION 模拟）
SELECT S.sname, SC.grade FROM Student S LEFT  JOIN SC ON S.sid=SC.sid
UNION
SELECT S.sname, SC.grade FROM Student S RIGHT JOIN SC ON S.sid=SC.sid;

-- 自连接：同院系学生对
SELECT A.sname, B.sname
FROM Student A JOIN Student B
  ON A.sdept = B.sdept AND A.sid < B.sid;
```

> **执行语义要点**：`ON` 在 JOIN 阶段生效，`WHERE` 在 JOIN 之后过滤。对 LEFT JOIN，把右表条件写进 `WHERE` 会退化为 INNER JOIN（因 NULL 不满足条件），应写在 `ON` 中。

### 2.2 子查询与相关子查询

```sql
-- 非相关子查询：先算子查询，再用于外层
SELECT * FROM Student WHERE sage > (SELECT AVG(sage) FROM Student);

-- 相关子查询：对每一外层行重算（可能退化为 O(N·M)）
SELECT S.sname FROM Student S
WHERE EXISTS (
  SELECT 1 FROM SC WHERE SC.sid = S.sid AND SC.grade < 60
);
```

**去相关（Decorrelation）**：优化器常把相关子查询改写成半连接（Semi-Join），把 $O(N \cdot M)$ 降为一次哈希连接。

### 2.3 聚合、GROUP BY 与 HAVING

```sql
SELECT sdept,
       COUNT(*)     AS num,
       AVG(sage)    AS avg_age
FROM Student
WHERE sage > 18            -- 分组前过滤行
GROUP BY sdept
HAVING AVG(sage) > 20;     -- 分组后过滤组
```

**执行模型**：`WHERE` → 分组键哈希/排序 → 逐组聚合 → `HAVING` 过滤组。分组本身可用哈希（期望 $O(N)$）或排序（$O(N\log N)$）实现。

---

## 3. 高级特性：窗口函数与 CTE

### 3.1 窗口函数 (Window Functions)

窗口函数在**不折叠行**的前提下做跨行计算：

```sql
SELECT sname, sdept, sage,
       ROW_NUMBER() OVER (PARTITION BY sdept ORDER BY sage DESC) AS rn,
       RANK()       OVER (PARTITION BY sdept ORDER BY sage DESC) AS rk,
       SUM(sage)    OVER (ORDER BY sid)                            AS running_total
FROM Student;
```

- `ROW_NUMBER`：唯一序号，无并列。
- `RANK`：并列同名，后续跳号（1,1,3）。
- `DENSE_RANK`：并列不跳号（1,1,2）。
- `OVER (ORDER BY …)` 默认构成**累计窗口**（默认 frame 为 `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`）。

**实现**：多数引擎按 `PARTITION BY` 排序后做一次线性扫描，代价 $O(N \log N)$。

### 3.2 CTE 与递归 CTE

```sql
-- 普通 CTE：提升可读性，等价于内联视图
WITH CS AS (SELECT * FROM Student WHERE sdept = 'CS')
SELECT * FROM CS WHERE sage > 20;

-- 递归 CTE：组织层级
WITH RECURSIVE Org AS (
    SELECT eid, ename, manager_id, 0 AS lvl
    FROM Employee WHERE manager_id IS NULL          -- 锚成员
    UNION ALL
    SELECT E.eid, E.ename, E.manager_id, Org.lvl + 1
    FROM Employee E JOIN Org ON E.manager_id = Org.eid  -- 递归成员
)
SELECT * FROM Org;
```

**不动点语义**：递归 CTE 反复应用递归成员直到结果集不再增长（最小不动点），即 $R_{n+1} = R_n \cup f(R_n)$。

### 3.3 阅读执行计划 (EXPLAIN)

```sql
EXPLAIN ANALYZE
SELECT S.sname FROM Student S
JOIN SC ON S.sid = SC.sid WHERE SC.grade > 90;
```

```text
+----+-------+--------+---------+------+------------------+--------+
| id | type  | table  | key     | rows | Extra            | ...    |
+----+-------+--------+---------+------+------------------+--------+
| 1  | ALL   | S      | NULL    | 1000 | Using where      |        |
| 1  | ref   | SC     | idx_sid |   10 | Using index      |        |
+----+-------+--------+---------+------+------------------+--------+
```

关键列：`type`（访问类型，越靠前越好：`system > const > eq_ref > ref > range > index > ALL`）、`key`（实际使用的索引）、`rows`（预估扫描行数）、`Extra`（`Using index`=覆盖索引、`Using filesort`=额外排序、`Using temporary`=临时表）。

---

## 4. 教材化例题与解析

### 例题 1：每门课前 3 名

**题目**：查询每门课程成绩前三名的学生姓名与成绩。

<details>
<summary>Check Solution</summary>

用窗口函数排名后过滤：

```sql
SELECT cid, sname, grade FROM (
  SELECT SC.cid, S.sname, SC.grade,
         DENSE_RANK() OVER (PARTITION BY SC.cid ORDER BY SC.grade DESC) AS rk
  FROM SC JOIN Student S ON SC.sid = S.sid
) ranked
WHERE rk <= 3;
```

`DENSE_RANK` 允许并列占位不跳号，若需严格"取 3 条"则用 `ROW_NUMBER`。

</details>

### 例题 2：全高于课程均分的学生

**题目**：查询"每门课成绩都高于该课程平均分"的学生。

<details>
<summary>Check Solution</summary>

用 `NOT EXISTS` 表达"不存在低于均分的记录"：

```sql
SELECT DISTINCT S.sid, S.sname
FROM Student S
WHERE NOT EXISTS (
  SELECT 1 FROM SC a
  WHERE a.sid = S.sid
    AND a.grade < (SELECT AVG(grade) FROM SC b WHERE b.cid = a.cid)
);
```

</details>

### 例题 3：行列转换

**题目**：将 SC 中每门课成绩转成一行多列。

<details>
<summary>Check Solution</summary>

用条件聚合（Pivot）：

```sql
SELECT sid,
       MAX(CASE WHEN cid = 1 THEN grade END) AS db,
       MAX(CASE WHEN cid = 2 THEN grade END) AS os,
       MAX(CASE WHEN cid = 3 THEN grade END) AS net
FROM SC GROUP BY sid;
```

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：LEFT JOIN 陷阱

**题目**：`SELECT * FROM A LEFT JOIN B ON A.id=B.id WHERE B.status='active'` 是否等价于 INNER JOIN？如何修正以保留 A 的全部行？

<details>
<summary>Check Solution</summary>

不等价。`WHERE B.status='active'` 会过滤掉 `B` 为 NULL 的行（NULL 不满足等于），使 LEFT JOIN 退化为 INNER JOIN。修正：把条件移到 `ON` 中：

```sql
SELECT * FROM A LEFT JOIN B ON A.id=B.id AND B.status='active';
```

</details>

### 练习 2：递归 CTE 路径

**题目**：用递归 CTE 求每个员工到 CEO 的层级路径。

<details>
<summary>Check Solution</summary>

```sql
WITH RECURSIVE Path AS (
  SELECT eid, ename, CAST(ename AS CHAR(200)) AS chain, 0 AS lvl
  FROM Employee WHERE manager_id IS NULL
  UNION ALL
  SELECT E.eid, E.ename, CONCAT(P.chain,' > ',E.ename), P.lvl+1
  FROM Employee E JOIN Path P ON E.manager_id = P.eid
)
SELECT eid, chain, lvl FROM Path ORDER BY lvl;
```

</details>

### 练习 3：索引友好写法

**题目**：`WHERE YEAR(create_time)=2026` 为何可能不走索引？如何改写？

<details>
<summary>Check Solution</summary>

对列施加函数 `YEAR(create_time)` 破坏了**索引的有序性**，无法用 B+ 树做范围定位（除非引擎支持函数索引）。改写为范围条件保持 sargable：

```sql
WHERE create_time >= '2026-01-01' AND create_time < '2027-01-01'
```

</details>
