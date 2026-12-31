---
title: 数据库设计与范式 (Design & Normalization)
description: 从 ER 建模到 1NF~5NF 判定、分解算法与维度建模的教程
---


# 数据库设计与范式：从 ER 建模到无损分解

> **教材化导言**：数据库设计是一门"**在冗余与连接之间求最优点**"的约束优化。范式理论提供了消除冗余、防止更新异常的形式化判据，而反范式（Denormalization）又为读性能主动引入冗余。本页的**知识体系**位置是：承接[关系型数据库理论](./relational-theory)中的函数依赖与 Armstrong 公理，向下游为[索引与查询优化](./indexing-optimization)提供模式基础。前置知识：函数依赖、属性闭包、集合覆盖。

<KnowledgeCard type="info" title="核心定义">

**范式（Normal Form）**是关系模式满足的一组约束，用于消除**插入/删除/更新异常**。函数依赖 $X \to Y$ 的三种程度：
- **完全函数依赖**：$X \to Y$ 且不存在 $X$ 的真子集能决定 $Y$。
- **部分函数依赖**：$X \to Y$ 但某真子集 $X' \to Y$。
- **传递函数依赖**：$X \to Y,\ Y \to Z$ 且 $Y \not\to X$。

范式等级：$1NF \subsetneq 2NF \subsetneq 3NF \subsetneq BCNF \subsetneq 4NF \subsetneq 5NF$。

</KnowledgeCard>

---

## 1. ER 模型与关系模式转换

### 1.1 ER 基本元素

- **实体（Entity）**：矩形；**属性（Attribute）**：椭圆；**联系（Relationship）**：菱形。
- **基数约束**：1:1、1:N、M:N。

### 1.2 ER → 关系模式的转换规则

| ER 结构 | 转换规则 |
|---------|----------|
| 强实体 | 转为一张表，主键为实体标识 |
| 1:N 联系 | 把"1"端主键作为"多"端的外键，不单独建表 |
| M:N 联系 | 必须转为**独立表**，主键为两端主键的并 |
| 多值属性 | 抽出为独立表，主键 = 实体键 + 该属性 |
| 弱实体 | 主键 = 属主键 + 部分键 |

```sql
-- M:N 联系转换（学生-课程-成绩）
CREATE TABLE SC (
    sid   INT,
    cid   INT,
    grade DECIMAL(4,1),
    PRIMARY KEY (sid, cid),
    FOREIGN KEY (sid) REFERENCES Student(sid),
    FOREIGN KEY (cid) REFERENCES Course(cid)
);
```

---

## 2. 函数依赖闭包与最小覆盖

### 2.1 依赖集闭包 $F^+$

$F^+$ 为 $F$ 逻辑蕴含的全部函数依赖集合，由 Armstrong 公理闭包生成。

### 2.2 最小覆盖（正则覆盖）算法

**目标**：求出与 $F$ 等价、且最简的 $F_c$。

```text
Algorithm: MinimalCover(F)
1. 右部单一化: 将每个 X → Y1Y2 拆为 X → Y1, X → Y2
2. 去除冗余属性: 对每个依赖 left → right,
   逐一遍历 left 中属性 A, 若 (left - A)⁺ 仍包含 right 则删除 A
3. 去除冗余依赖: 对每个依赖 d, 若 (F_c - d)⁺ 仍能推出 d 则删除 d
返回 F_c
```

**复杂度**：每步均基于属性闭包 $O(|F|\cdot|U|)$，总代价多项式时间可判定。

### 2.3 判定算法：属性闭包

判定 $X\to Y$ 是否被 $F$ 蕴含，即检查 $Y \subseteq X^+$（见[关系型数据库理论](./relational-theory) §4.3）。

---

## 3. 各级范式的定义与判定

### 3.1 第一范式 1NF

> **定义**：每个属性值都是**原子**的，不可再分。

**反例**：`课程 = "DB, OS"` 为多值，违反 1NF。

### 3.2 第二范式 2NF

> **定义**：满足 1NF，且不存在**非主属性对候选键的部分函数依赖**。

**判定**：若候选键为单属性，则自动满足 2NF。仅当键为复合键且非主属性只依赖其一部分时才违反。

### 3.3 第三范式 3NF

> **定义**：满足 2NF，且不存在非主属性对候选键的**传递函数依赖**。

等价判定：**对每个非平凡依赖 $X\to A$，要么 $X$ 是超键，要么 $A$ 是主属性**。

### 3.4 BCNF（Boyce-Codd）

> **定义**：对每个非平凡依赖 $X\to Y$，$X$ 必为**超键**。

**3NF vs BCNF**：BCNF 比 3NF 更严——3NF 允许右部为主属性的情况作为例外。

**反例**（3NF 非 BCNF）：$\text{SCS}(S, C, T)$，含义"学生 $S$ 选课 $C$ 由教师 $T$ 授课；每教师只教一门课"。$F=\{S T \to C,\ C \to T\}$。候选键 $ST,\ SC$。$C \to T$ 中 $C$ 非超键，$T$ 是主属性，故满足 3NF 但违反 BCNF。

### 3.5 第四范式 4NF 与第五范式 5NF

> **4NF**：消除非平凡**多值依赖（MVD）** $X \twoheadrightarrow Y$，除非 $X$ 是超键。
> **5NF（投影-连接范式 PJNF）**：消除非平凡**连接依赖**，任意无损分解都能由候选键的组合保证。

```text
范式归纳 (按约束强度递增):
1NF: 属性原子
2NF: 1NF + 无部分依赖
3NF: 2NF + 无传递依赖(右部可为主属性)
BCNF: 所有决定因素都是超键
4NF: BCNF + 无非法多值依赖
5NF: 4NF + 无非法连接依赖
```

---

## 4. 分解算法

### 4.1 3NF 合成法（保持依赖 + 无损）

```text
Algorithm: 3NF-Synthesis(R, F)
1. 求最小覆盖 Fc
2. 对 Fc 中每个依赖 X → A, 生成关系模式 (X ∪ {A})
3. 合并左部相同的关系
4. 若所有关系都不含 R 的候选键, 加入一个候选键作为独立关系
输出: 满足 3NF, 无损连接 且 保持依赖
```

### 4.2 BCNF 分解法（无损但不保证保持依赖）

```text
Algorithm: BCNF-Decompose(R, F)
while 存在关系 Ri 与非平凡 X → Y 使 X 非 Ri 的超键:
    令 R1 = X ∪ {Y}
    令 R2 = Ri - Y
    用 R1, R2 替换 Ri
输出: 无损连接但可能丢失依赖
```

### 4.3 无损连接判定（表方法 Chase）

构造 $k \times n$ 表（$k$ 个分解、$n$ 个属性），对每个依赖 $X\to Y$ 用等价符号统一行。**若某行全变为 $\checkmark$（即被某分解覆盖全属性），则无损连接。**

---

## 5. 反范式与 OLTP/OLAP 建模

### 5.1 反范式的权衡

| 维度 | 规范化（高范式） | 反范式（冗余） |
|------|------------------|----------------|
| 写异常 | 少 | 可能残留更新异常 |
| 存储 | 小 | 大（冗余） |
| 读性能 | 需多表连接 | 单表读取，快 |
| **读放大** | 低（一次命中） | 低 |
| **写放大** | 低 | 高（需同步多处冗余） |

**核心权衡**：反范式以**写放大**换取**读放大/连接开销**的降低，适合读多写少的报表场景。

### 5.2 OLTP vs OLAP

| 维度 | OLTP | OLAP |
|------|------|------|
| 负载 | 高并发短事务 | 少量大分析查询 |
| 模式 | 规范化（3NF） | 维度建模（星型/雪花） |
| 存储 | 行式 | 列式（见[存储引擎原理](./storage-engines)） |

### 5.3 星型模型 vs 雪花模型

- **星型（Star）**：一张**事实表** + 多张**维度表**，维度不再规范化，冗余但连接少、查询快。
- **雪花（Snowflake）**：维度进一步规范化，省空间但连接多。

```text
星型:
       [DimDate]
          |
[DimProd]-[FactSales]-[DimStore]
          |
       [DimCust]
```

```sql
-- 事实表: 度量 + 外键
CREATE TABLE FactSales (
    date_key  INT,
    prod_key  INT,
    store_key INT,
    amount    DECIMAL(12,2),   -- 度量
    qty       INT,
    PRIMARY KEY (date_key, prod_key, store_key)
);
```

---

## 6. 教材化例题与解析

### 例题 1：范式判定

**题目**：$R(A,B,C,D)$，$F=\{A\to B,\ B\to C,\ A\to D\}$，判断 $R$ 属于第几范式。

<details>
<summary>Check Solution</summary>

候选键：$A$（因为 $A^+ = \{A,B,C,D\}$）。唯一候选键为单属性 $A$，故不存在部分依赖 → 满足 2NF。检查传递依赖：$A\to B,\ B\to C$ 且 $B\not\to A$，故存在传递依赖 $A\to B\to C$（$C$ 非主属性）→ **违反 3NF**。

结论：$R$ 属于 **2NF**。

</details>

### 例题 2：BCNF 分解

**题目**：对上例做 BCNF 分解。

<details>
<summary>Check Solution</summary>

违反 BCNF 的依赖为 $B\to C$（$B$ 非超键）。分解：
- $R_1 = \{B, C\}$（$B\to C$，$B$ 为键）
- $R_2 = \{A, B, D\}$（$A\to B$，$A\to D$，$A$ 为键）

$R_1,R_2$ 公共属性 $\{B\}$，$B\to C$ 成立，故无损连接。$R_1,R_2$ 均满足 BCNF。依赖 $A\to B, A\to D$ 在 $R_2$ 中保持，$B\to C$ 在 $R_1$ 中保持，依赖亦保持。

</details>

### 例题 3：最小覆盖

**题目**：$F=\{A\to B,\ B\to C,\ A\to C\}$，求最小覆盖。

<details>
<summary>Check Solution</summary>

$A\to C$ 冗余：由 $A\to B,\ B\to C$ 可传递推出 $A\to C$。删除后 $F_c=\{A\to B,\ B\to C\}$。此时两条依赖均不可再删（删除任一条闭包不再成立），右部已单一，故 $F_c=\{A\to B,\ B\to C\}$。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：部分依赖识别

**题目**：$R(\underline{S},\underline{C},G,T)$（下划线为主键），$F=\{SC\to G,\ C\to T\}$。判断所属范式。

<details>
<summary>Check Solution</summary>

主键为 $SC$。$C\to T$ 是部分依赖（$C \subset SC$ 决定非主属性 $T$）→ **违反 2NF**。故 $R$ 属于 **1NF**。分解为 $R_1(S,C,G)$ 与 $R_2(C,T)$。

</details>

### 练习 2：无损分解构造

**题目**：$R(A,B,C)$，$F=\{A\to B\}$，分解为 $\{AB, AC\}$ 是否无损？

<details>
<summary>Check Solution</summary>

公共属性 $AB\cap AC = A$，且 $A\to B$ 成立（$A\to AB$ 中 $B$ 被 $A$ 决定），据无损判定定理成立 → **无损连接**。$A$ 是两表的公共键，故可无损还原。

</details>

### 练习 3：维度建模

**题目**：为电商订单设计星型模型，列出事实表与维度表。

<details>
<summary>Check Solution</summary>

- 事实表 `FactOrder(order_key, date_key, prod_key, cust_key, store_key, amount, qty)`
- 维度表：`DimDate`、`DimProduct`、`DimCustomer`、`DimStore`

事实表存外键与可加度量（`amount/add qty`），维度表存描述性属性。避免把维度属性放入事实表，以保持星型的"窄事实、宽维度"。

</details>
