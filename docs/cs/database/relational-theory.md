---
title: 关系型数据库理论 (Relational Database Theory)
description: 关系模型、关系代数、关系演算与函数依赖公理系统的形式化教程
---


# 关系型数据库理论：从集合论到函数依赖公理

> **教材化导言**：关系模型由 Edgar F. Codd 于 1970 年提出，其革命性在于把"数据管理"还原为**集合论与一阶谓词逻辑**问题。本页立足于**知识体系**的数学底座：先给出关系与键的严格定义，再构建过程式的关系代数与声明式的关系演算并证明其表达能力等价，最后引入函数依赖与 Armstrong 公理系统，为后续范式设计（[数据库设计与范式](./design-normalization)）提供推理引擎。前置知识：离散数学中的集合、笛卡尔积与一阶逻辑。

<KnowledgeCard type="info" title="核心定义">

设域（Domain）$D_1,\dots,D_n$ 为非空值集合。**关系（Relation）** $R$ 是笛卡尔积的子集：

$$R \subseteq D_1 \times D_2 \times \cdots \times D_n$$

其中 $n$ 称为关系的**目/度（Arity/Degree）**；$R$ 中的元素 $t=(v_1,\dots,v_n)$ 称为**元组（Tuple）**，$|R|$ 称为**基数（Cardinality）**。关系是元组的**集合**，故满足：无重复元组、元组无序、属性无序、属性值原子（不可再分）。

</KnowledgeCard>

---

## 1. 关系模型的形式化定义与键

### 1.1 关系模式、实例与完整性

- **关系模式（Schema）**：$R(A_1:D_1, \dots, A_n:D_n)$，描述结构（型）。
- **关系实例（Instance）**：某一时刻满足该模式的具体元组集合（值）。
- 二者关系如同"变量类型"与"变量取值"。

**完整性约束**：
1. **实体完整性**：主键属性不得为 `NULL`。
2. **参照完整性**：外键值要么为 `NULL`，要么等于被参照关系中某元组的主键值。
3. **用户定义完整性**：`CHECK`、`UNIQUE` 等业务约束。

### 1.2 键的形式化

设关系模式 $R(U)$，$U$ 为属性全集。

| 键类型 | 形式化定义 |
|--------|-----------|
| **超键 (Superkey)** | $K \subseteq U$，$\forall\, t_1,t_2 \in r:\ t_1 \ne t_2 \Rightarrow t_1[K] \ne t_2[K]$ |
| **候选键 (Candidate Key)** | 是超键，且其任意真子集都不是超键（极小性） |
| **主键 (Primary Key)** | 从候选键中人为指定的一个 |
| **外键 (Foreign Key)** | $R$ 中属性集 $F$，其取值参照 $S$ 的候选键 |

> **命题**：若 $K$ 是超键且 $K' \supset K$，则 $K'$ 也是超键。故超键集合在包含关系下封闭向上，候选键恰为该偏序集的**极小元**。

### 1.3 唯一性判定复杂度

判定 $K$ 是否为超键，等价于检查投影 $\pi_K(r)$ 中是否无重复：$|\pi_K(r)| = |r|$。借助索引或排序可在 $O(|r|\log|r|)$（排序）或期望 $O(|r|)$（哈希）内完成；最坏情况下无辅助结构需 $O(|r|^2)$ 两两比较。

---

## 2. 关系代数：过程式查询

关系代数是**过程化**语言，一个表达式即一棵查询树。

### 2.1 基本运算

**选择 (Selection)** —— 横向筛选：

$$\sigma_{P}(R) = \{\, t \in R \mid P(t) = \text{true} \,\}$$

**投影 (Projection)** —— 纵向裁剪（自动去重）：

$$\pi_{A_1,\dots,A_k}(R) = \{\, t[A_1,\dots,A_k] \mid t \in R \,\}$$

**并 (Union)**：

$$R \cup S = \{\, t \mid t \in R \lor t \in S \,\}\quad(\text{要求并兼容})$$

**差 (Difference)**：

$$R - S = \{\, t \mid t \in R \land t \notin S \,\}$$

**笛卡尔积 (Cartesian Product)**：

$$R \times S = \{\, t \frown s \mid t \in R \land s \in S \,\}$$

### 2.2 导出运算

**交**：$R \cap S = R - (R - S)$。

**连接 (Join)**：$\theta$ 连接 $R \bowtie_\theta S = \sigma_\theta(R \times S)$；自然连接 $R \bowtie S$ 在公共属性上做等值连接并去除重复列。

**除法 (Division)** —— 表达"包含全部"：

$$R(Z) \div S(Y) = \{\, t \mid t \in \pi_{Z-Y}(R) \land \forall s \in S:\ (t,s) \in R \,\}$$

```sql
-- 关系代数: π_sid,cid(SC) ÷ π_cid(Course)
-- 语义: 选修了全部课程的学生
SELECT sid FROM SC
GROUP BY sid
HAVING COUNT(DISTINCT cid) = (SELECT COUNT(*) FROM Course);
```

### 2.3 等价变换规则（查询优化的代数基础）

| 规则 | 形式 |
|------|------|
| 选择合并 | $\sigma_{P_1}(\sigma_{P_2}(R)) = \sigma_{P_1 \land P_2}(R)$ |
| 选择下推 | $\sigma_P(R \times S) = \sigma_P(R) \times S$（$P$ 仅涉 $R$） |
| 投影下推 | $\pi_L(\sigma_P(R)) = \pi_L(\sigma_P(\pi_{L \cup A(P)}(R)))$ |
| 连接交换 | $R \bowtie S = S \bowtie R$ |
| 连接结合 | $(R \bowtie S) \bowtie T = R \bowtie (S \bowtie T)$ |

> **核心启发式**：**尽早选择、优先投影**，以最小化中间结果规模。这正是查询优化器的基本法则之一。

---

## 3. 关系演算：声明式查询

### 3.1 元组关系演算 (TRC)

$$\{\, t \mid P(t) \,\}$$

**示例**（选修"DB"课程的学生）：

$$\{\, t[\text{sname}] \mid \text{Student}(t) \land \exists s\big(\text{SC}(s) \land s[\text{sid}]=t[\text{sid}] \land s[\text{cname}]=\text{'DB'}\big) \,\}$$

### 3.2 域关系演算 (DRC)

$$\{\, \langle x_1,\dots,x_n \rangle \mid P(x_1,\dots,x_n) \,\}$$

**示例**（年龄 > 20 的学生姓名）：$\{\, \langle n \rangle \mid \exists s,a,d\ \langle s,n,a,d \rangle \in \text{Student} \land a > 20 \,\}$

### 3.3 表达能力等价性

> **定理 (Codd)**：关系代数、安全的元组关系演算与安全的域关系演算**表达能力等价**。

**证明思路（双向模拟）**：任一关系代数运算可逐条翻译为演算公式（σ↔合取谓词、π↔存在量化、∪↔析取、−↔否定）；反之，对安全演算中的每一公式，可构造一张有限关系作为其"活动和值域"，用代数运算逐步求出满足集。两组翻译互为逆过程，故三者等价。$\blacksquare$

---

## 4. 函数依赖与 Armstrong 公理系统

**函数依赖（FD）**：$X \to Y$ 表示 $\forall t_1,t_2:\ t_1[X]=t_2[X] \Rightarrow t_1[Y]=t_2[Y]$。

### 4.1 Armstrong 公理

1. **自反律 (Reflexivity)**：若 $Y \subseteq X$，则 $X \to Y$。
2. **增广律 (Augmentation)**：若 $X \to Y$，则 $XZ \to YZ$。
3. **传递律 (Transitivity)**：若 $X \to Y$、$Y \to Z$，则 $X \to Z$。

派生规则：**合并**（$X\to Y, X\to Z \Rightarrow X\to YZ$）、**分解**（$X\to YZ \Rightarrow X\to Y, X\to Z$）、**伪传递**。

### 4.2 公理的可靠性与完备性

> **定理**：Armstrong 公理系统是**可靠（Sound）且完备（Complete）**的。

**可靠性**（若 $F \vdash X\to Y$ 则 $F \models X\to Y$）：对三条公理逐条验证其保真性——自反、增广、传递在任意满足 $F$ 的关系上都成立，由归纳法知推出的每条依赖都被 $F$ 逻辑蕴含。

**完备性**（若 $F \models X\to Y$ 则 $F \vdash X\to Y$）：采用**反证构造法**。设 $X\to Y$ 不可由 $F$ 推出，构造两行关系 $r$：属性在 $X^+$（$F$ 下由 $X$ 推导出的属性闭包）内取相同值、其余取不同值。可证 $r$ 满足 $F$ 但违反 $X\to Y$，与 $F\models X\to Y$ 矛盾。故必有 $F\vdash X\to Y$。$\blacksquare$

### 4.3 属性闭包算法

```text
Algorithm: ComputeClosure(X, F)
输入: 属性集 X, 函数依赖集 F
输出: 闭包 X⁺

result := X
repeat
    for each (U → V) in F:
        if U ⊆ result:
            result := result ∪ V
until result 不再变化
return result
```

**复杂度**：$O(|F| \cdot |U|)$ 轮迭代，每轮线性扫描，故多项式时间可判定。

### 4.4 无损连接分解与保持依赖

> **定理**：R 分解为 $R_1, R_2$ 是**无损连接**的，当且仅当 $R_1 \cap R_2 \to R_1$ 或 $R_1 \cap R_2 \to R_2$。

- **保持依赖 (Dependency Preservation)**：$\big(F_{R_1} \cup F_{R_2}\big)^+ = F^+$，即所有依赖都能在单表内验证，无需重构连接。
- 3NF 分解可同时做到无损连接且保持依赖；BCNF 分解保证无损连接但可能**丢失依赖**。

### 4.5 ACID 的关系代数解释

| 性质 | 关系代数视角 |
|------|-------------|
| **原子性 A** | 事务是"全有或全无"的状态跃迁：$r \to r'$ 或 $r \to r$，不存在中间态可见 |
| **一致性 C** | 每个事务把满足完整性约束集 $\mathcal{C}$ 的状态映射到仍满足 $\mathcal{C}$ 的状态 |
| **隔离性 I** | 并发执行的结果 $\equiv$ 某串行调度，即历史可串行化 |
| **持久性 D** | 提交后映射 $r \to r'$ 写入持久介质，崩溃不影响已提交的 $r'$ |

---

## 5. 教材化例题与解析

### 例题 1：关系代数表达式

**题目**：设 $\text{Student}(sid, sname, sage, sdept)$、$\text{SC}(sid, cid, grade)$、$\text{Course}(cid, cname)$。写出：(1) 计算机系年龄 > 20 的姓名；(2) 至少选修两门课的学生学号。

<details>
<summary>Check Solution</summary>

(1) 选择下推：

$$\pi_{\text{sname}}\Big(\sigma_{\text{sdept}='CS' \land \text{sage}>20}(\text{Student})\Big)$$

(2) 自连接 + 投影：

$$\pi_{\text{sid}}\Big(\sigma_{1=4 \land 2 \ne 5}\big(\text{SC} \times \text{SC}\big)\Big)$$

其中下标 $1,4$ 为两次出现的 `sid`，$2,5$ 为 `cid`；条件表示"同一学生选了不同课程"。

</details>

### 例题 2：属性闭包计算

**题目**：设 $R(A,B,C,D,E)$，$F=\{A\to B,\ B\to C,\ C\to D,\ AB\to E\}$。求 $(A)^+$，判定 $A\to E$ 是否成立。

<details>
<summary>Check Solution</summary>

迭代：
1. $A$：由 $A\to B$ 得 $B$，结果 $\{A,B\}$。
2. 由 $B\to C$ 得 $C$，结果 $\{A,B,C\}$。
3. 由 $C\to D$ 得 $D$，结果 $\{A,B,C,D\}$。
4. 由 $AB\to E$（$AB \subseteq$ 结果）得 $E$，结果 $\{A,B,C,D,E\}$。

故 $(A)^+=\{A,B,C,D,E\}$，包含 $E$，因此 $A \to E$ 成立。

</details>

### 例题 3：无损连接判定

**题目**：$R(A,B,C)$，分解 $\rho=\{AB,\ BC\}$，判断是否无损连接。

<details>
<summary>Check Solution</summary>

公共属性 $AB \cap BC = \{B\}$。若 $B\to A$ 或 $B\to C$ 成立，则无损连接。

一般地，只要 $\{B \to A\} \cup \{B\to C\}$ 之一成立即可。例如 $BC$ 满足 $B\to C$（$C$ 在 $BC$ 全依赖 $B$）时成立，故该分解在 $B\to C$ 前提下无损。若不成立任何依赖，则可能产生"虚假元组"（lossy）。

</details>

---

## 6. 练习库 (Exercises)

### 练习 1：公理推导

**题目**：仅用 Armstrong 公理由 $X\to YZ$ 推导出 $X\to Y$ 与 $X\to Z$。

<details>
<summary>Check Solution</summary>

由自反律得 $YZ \to Z$ 与 $YZ \to Y$。由 $X\to YZ$ 与传递律 $YZ\to Y$ 得 $X\to Y$；同理 $X\to Z$。这正是"分解律"的证明。$\blacksquare$

</details>

### 练习 2：除法查询

**题目**：用关系代数表达"选修了学生 S1 所选修全部课程的学生学号"。

<details>
<summary>Check Solution</summary>

$$\pi_{\text{sid},\text{cid}}(\text{SC}) \div \pi_{\text{cid}}\big(\sigma_{\text{sid}='S1'}(\text{SC})\big)$$

即先取 S1 选过的课程集，再对全体选课关系做除法。

</details>

### 练习 3：集合并兼容

**题目**：判断 $R(A:\text{INT}, B:\text{INT})$ 与 $S(A:\text{INT}, C:\text{VARCHAR})$ 能否做并运算。

<details>
<summary>Check Solution</summary>

不能。并运算要求**并兼容**：同度且对应属性同域。此处度为 2 相同，但第二列一方为 `INT` 一方为 `VARCHAR`，域不同，故非法。若必须合并，需先显式投影/类型转换使域一致。

</details>
