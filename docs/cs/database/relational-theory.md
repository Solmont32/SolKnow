---
title: 关系型数据库理论 (Relational Database Theory)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { GitBranch, Table2, Sigma, Calculator } from 'lucide-react';

# 关系型数据库理论

关系模型由 Edgar F. Codd 于 1970 年提出，奠定了现代数据库系统的基础。它基于严格的数学基础（集合论与谓词逻辑），提供了一种声明式的数据操作方法。

---

## 1. 关系模型基础

### 1.1 基本概念

| 术语 | 定义 | 类比 |
|------|------|------|
| **关系 (Relation)** | 一张二维表 | Excel工作表 |
| **元组 (Tuple)** | 表中的一行 | 一条记录 |
| **属性 (Attribute)** | 表中的一列 | 字段 |
| **域 (Domain)** | 属性的取值范围 | 数据类型 |
| **键 (Key)** | 唯一标识元组的属性集 | 身份证号 |
| **关系模式 (Schema)** | 关系的结构定义 | 表头定义 |

### 1.2 关系的数学定义

关系是 **笛卡尔积** 的子集：

$$R \subseteq D_1 \times D_2 \times \cdots \times D_n$$

其中 $D_i$ 是域，$n$ 是关系的 **度 (Degree)**，元组数量称为 **基数 (Cardinality)**。

**示例**：
```
学生关系: 学生(学号, 姓名, 年龄, 专业)
- 度(Degree): 4 (4个属性)
- 域: 学号∈字符串, 年龄∈[15,50]
- 基数: 表中记录数
```

### 1.3 关系的性质

1. **列同质性**：每列中的值来自同一域
2. **元组唯一性**：关系中不存在重复的元组
3. **无序性**：元组和属性的顺序无关紧要
4. **原子性**：属性值不可再分（1NF要求）

---

## 2. 关系代数 (Relational Algebra)

关系代数是一种 **过程化** 查询语言，定义了关系的操作集合。

### 2.1 基本运算

#### 选择 (Selection) - σ

$$\sigma_{\text{条件}}(R) = \{t \in R \mid \text{条件}(t) \text{为真}\}$$

```sql
-- SQL对应
SELECT * FROM Student WHERE age > 20;
-- 关系代数
σ_age>20(Student)
```

#### 投影 (Projection) - π

$$\pi_{A_1, A_2, \ldots, A_k}(R) = \{t[A_1, A_2, \ldots, A_k] \mid t \in R\}$$

```sql
-- SQL对应
SELECT name, age FROM Student;
-- 关系代数
π_name,age(Student)
```

#### 并 (Union) - ∪

$$R \cup S = \{t \mid t \in R \lor t \in S\}$$

**要求**：R和S必须 **并兼容**（同度、对应属性同域）

#### 差 (Difference) - −

$$R - S = \{t \mid t \in R \land t \notin S\}$$

#### 笛卡尔积 (Cartesian Product) - ×

$$R \times S = \{t \frown s \mid t \in R \land s \in S\}$$

其中 $t \frown s$ 表示元组的拼接。

### 2.2 扩展运算

#### 交 (Intersection) - ∩

$$R \cap S = R - (R - S) = \{t \mid t \in R \land t \in S\}$$

#### 连接 (Join) - ⋈

**θ连接**：
$$R \bowtie_{\theta} S = \sigma_{\theta}(R \times S)$$

**等值连接**（θ为=）：
$$R \bowtie_{R.A = S.B} S$$

**自然连接**（自动匹配同名列）：
$$R \bowtie S$$

```sql
-- SQL对应
SELECT * FROM Student S, SC C WHERE S.sid = C.sid;
-- 关系代数
Student ⋈_Student.sid=SC.sid SC
```

#### 除法 (Division) - ÷

用于表达"包含全部"的查询：

$$R \div S = \{t \mid \forall s \in S, (t, s) \in R\}$$

**示例**：查询选修了所有课程的学生
```sql
-- 关系代数
π_sid,cid(SC) ÷ π_cid(Course)
```

### 2.3 关系代数表达式优化

```
优化规则：
1. 尽早执行选择（减少中间结果）
2. 合并选择和笛卡尔积为连接
3. 投影与选择结合
4. 找出公共子表达式
```

**优化示例**：
```
原式: π_name(σ_age>20(Student ⋈ SC))
优化: π_name(σ_age>20(Student) ⋈ SC)
```

---

## 3. 关系演算 (Relational Calculus)

关系演算是 **非过程化** 的声明式语言，分为：

### 3.1 元组关系演算 (Tuple Relational Calculus)

$$\{t \mid P(t)\}$$

表示满足谓词P的所有元组t的集合。

```
-- 查询年龄大于20的学生姓名
{t.name | Student(t) ∧ t.age > 20}

-- 查询选修了'DB'课程的学生
{t.name | Student(t) ∧ ∃s(SC(s) ∧ t.sid=s.sid ∧ s.cname='DB')}
```

### 3.2 域关系演算 (Domain Relational Calculus)

$$\{<x_1, x_2, \ldots, x_n> \mid P(x_1, x_2, \ldots, x_n)\}$$

```
-- 查询年龄大于20的学生
{<n> | ∃s,a,m(<s,n,a,m> ∈ Student ∧ a > 20)}
```

### 3.3 关系代数与关系演算的等价性

> **定理**：关系代数与关系演算具有 **等价的表达能力**。

| 关系代数 | 关系演算 |
|----------|----------|
| σ_条件(R) | \{t \| R(t) ∧ 条件\} |
| π_A(R) | \{t.A \| R(t)\} |
| R ∪ S | \{t \| R(t) ∨ S(t)\} |
| R - S | \{t \| R(t) ∧ ¬S(t)\} |
| R × S | \{t \| ∃r∃s(R(r) ∧ S(s) ∧ t=r·s)\} |

---

## 4. 完整性约束

### 4.1 实体完整性 (Entity Integrity)

> **规则**：主键属性不能取空值(NULL)。

**原因**：
- 主键用于唯一标识元组
- 空值表示"未知"或"不存在"
- 主键为空将无法标识元组

### 4.2 参照完整性 (Referential Integrity)

> **规则**：外键要么取空值，要么等于被参照关系中某个元组的主键值。

```sql
-- 学生表
CREATE TABLE Student (
    sid INT PRIMARY KEY,  -- 主键
    name VARCHAR(50)
);

-- 选课表
CREATE TABLE SC (
    sid INT,              -- 外键
    cid INT,
    grade INT,
    PRIMARY KEY (sid, cid),
    FOREIGN KEY (sid) REFERENCES Student(sid)
        ON DELETE CASCADE   -- 级联删除
        ON UPDATE CASCADE   -- 级联更新
);
```

**参照动作**：
| 动作 | 含义 |
|------|------|
| CASCADE | 级联操作 |
| SET NULL | 设为空值 |
| SET DEFAULT | 设为默认值 |
| NO ACTION | 拒绝操作 |
| RESTRICT | 限制操作 |

### 4.3 用户定义完整性

针对具体应用定义的约束：

```sql
CREATE TABLE Student (
    sid INT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,           -- 非空约束
    age INT CHECK (age >= 15 AND age <= 50), -- 检查约束
    email VARCHAR(100) UNIQUE,           -- 唯一约束
    gender CHAR(1) DEFAULT 'M'           -- 默认值
);
```

---

## 5. 综合例题

### 例题1：关系代数表达式

**题目**：设关系模式如下，写出以下查询的关系代数表达式。
- Student(sid, sname, sage, sdept)
- Course(cid, cname, credit)
- SC(sid, cid, grade)

(1) 查询计算机系(CS)年龄大于20的学生姓名
(2) 查询选修了"数据库"课程的学生学号和姓名
(3) 查询至少选修了两门课程的学生学号

**解答**：

(1)
```
π_sname(σ_sdept='CS' ∧ sage>20(Student))
```

(2)
```
π_sid,sname(Student ⋈ (SC ⋈ σ_cname='数据库'(Course)))
```

(3)
```
π_sid(σ_1=4 ∧ 2≠5(SC × SC))
-- 解释: SC与自身做笛卡尔积，找同一个学生(sid相同)选不同课程(cid不同)的元组
```

### 例题2：完整性约束分析

**题目**：分析以下模式设计的完整性约束。

```sql
CREATE TABLE Department (
    did INT PRIMARY KEY,
    dname VARCHAR(50) NOT NULL
);

CREATE TABLE Employee (
    eid INT PRIMARY KEY,
    ename VARCHAR(50),
    salary DECIMAL(10,2) CHECK (salary > 0),
    did INT,
    manager_id INT,
    FOREIGN KEY (did) REFERENCES Department(did),
    FOREIGN KEY (manager_id) REFERENCES Employee(eid)
);
```

**分析**：
1. **实体完整性**：`Department.did`, `Employee.eid` 是主键，非空且唯一
2. **参照完整性**：
   - `Employee.did` → `Department.did`
   - `Employee.manager_id` → `Employee.eid`（自引用）
3. **用户定义完整性**：
   - `dname` NOT NULL
   - `salary > 0`

---

## 6. 扩展阅读

### 关系模型的优势

1. **数学基础严格**：基于集合论和谓词逻辑
2. **数据独立性**：逻辑独立性与物理独立性
3. **声明式查询**：用户只需说明要什么，不必说明怎么做
4. **优化可能**：DBMS可自动选择最优执行计划

### Codd的12条规则

关系数据库应满足的12条准则（完整的关系系统）：
1. 信息规则：所有信息都用表中的值表示
2. 保证访问规则：每个数据项都可逻辑访问
3. 空值处理：系统支持空值表示缺失信息
4. ...（完整规则详见扩展资料）
