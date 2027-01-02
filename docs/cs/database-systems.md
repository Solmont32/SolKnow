---
title: 数据库系统教程
description: 从关系模型与关系代数出发，系统讲解 ER 建模与范式、SQL、事务 ACID 与隔离级别、并发控制、日志恢复、索引结构、查询优化、存储引擎，以及 NoSQL 与数据仓库基础。
---

# 数据库系统教程

> 本教程面向已掌握一门编程语言并具备基本数据结构知识的读者。学习目标有三项：理解关系模型、关系代数与范式理论，能够独立完成数据库逻辑设计；熟练编写 SQL 并读懂执行计划；掌握事务、并发控制、日志恢复、索引与查询优化等内核机制，从而定位性能瓶颈、设计高可靠存储方案。内容范围从关系模型的基础概念延伸到 InnoDB 与 LSM 等真实存储引擎的工程取舍。前置知识包括集合与关系的基本概念、树与哈希表的复杂度分析，以及操作系统中进程、缓冲区与磁盘 I/O 的基本原理。建议按章节顺序阅读，并亲手复现每节的 SQL 与代码示例。

<KnowledgeCard type="info" title="核心定义">

**数据库系统（Database System）** 由数据库（DB）、数据库管理系统（DBMS）、数据库应用程序与数据库管理员（DBA）组成。DBMS 是核心软件，负责数据定义、数据操纵、完整性约束、并发控制与故障恢复。**关系模型**把数据表示为若干**关系（relation）**，每个关系是属性域笛卡尔积的子集：

$$R \subseteq D_1 \times D_2 \times \cdots \times D_n$$

关系中的元素称为**元组（tuple）**，对应表中的一行；属性个数称为**度（degree）**，元组个数称为**基数（cardinality）**。

</KnowledgeCard>

## 1. 关系模型与关系代数

### 1.1 三级模式、数据独立性与键

数据库通过三级模式屏蔽物理细节：**外模式**描述用户可见的局部视图，**概念模式**描述全局逻辑结构，**内模式**描述物理存储方式。外模式/概念模式映像带来**逻辑数据独立性**（修改逻辑结构不影响应用程序），概念模式/内模式映像带来**物理数据独立性**（更换存储组织不影响逻辑结构）。

- **超键**：能唯一标识元组的属性集合；**候选键**：不含冗余属性的超键；**主键**：选定的候选键；**外键**：引用其他关系主键的属性集合。
- **实体完整性**要求主键非空且唯一；**参照完整性**要求外键为空或等于被参照关系的主键值；**用户定义完整性**由业务决定，如成绩取值范围。

### 1.2 关系代数

关系代数是 SQL 的形式化基础。设关系 $R, S$，谓词 $F$，属性集 $A \subseteq \text{attr}(R)$，五种基本运算为：

$$\sigma_{F}(R) = \{\, t \mid t \in R,\ F(t) = \text{true} \,\}, \qquad \pi_{A}(R) = \{\, t[A] \mid t \in R \,\}, \qquad R \times S = \{\, t_r t_s \mid t_r \in R,\ t_s \in S \,\}$$

以及并 $R \cup S$ 与差 $R - S$。连接是笛卡尔积与选择的复合，除运算表达「对所有」语义：

$$R \bowtie_{F} S = \sigma_{F}(R \times S), \qquad R \bowtie S = \pi_{\text{attr}(R) \cup \text{attr}(S)}\big(\sigma_{\text{同名属性相等}}(R \times S)\big)$$

$$R \div S = \{\, t \in R[U - V] \mid \forall s \in S,\ ts \in R \,\}, \quad R(U),\ S(V) \subseteq U$$

| 运算 | 符号 | 语义 | 对应的 SQL 成分 |
| --- | --- | --- | --- |
| 选择 | $\sigma$ | 按谓词筛选行 | `WHERE` |
| 投影 | $\pi$ | 选列并去重 | `SELECT DISTINCT` |
| 并 / 差 | $\cup$ / $-$ | 集合并、差 | `UNION` / `EXCEPT` |
| 笛卡尔积 | $\times$ | 两两拼接 | `CROSS JOIN` |
| 连接 | $\bowtie$ | 等值拼接 | `JOIN ... ON` |
| 除 | $\div$ | 「包含全部」 | 双重 `NOT EXISTS` |

### 例题 1：关系代数表达查询

设模式为 `Student(sid, sname, dept)`、`Course(cid, cname, credit)`、`SC(sid, cid, grade)`。请表达：(1) 选修了「数据库」课程的学生姓名；(2) 从未选过任何课程的学生的学号；(3) 选修了全部课程的学生学号。

<details>
<summary>Check Solution</summary>

(1) 先连接筛选课程，再连接 `SC` 求学号，最后连接 `Student` 取姓名：

$$\pi_{sname}\Big(\pi_{sid}\big(\sigma_{cname = '\text{数据库}'}(Course) \bowtie SC\big) \bowtie Student\Big)$$

(2) 全体学号减去出现过选课记录的学号：

$$\pi_{sid}(Student) - \pi_{sid}(SC)$$

(3) 用除运算，保留与 `Course` 中每个 `cid` 都配对出现的 `sid`：

$$\pi_{sid, cid}(SC) \div \pi_{cid}(Course)$$

</details>

## 2. ER 模型与关系范式

### 2.1 ER 建模与向关系模式的转换

用**实体-联系模型**描述现实世界：联系按基数分为 1:1、1:N、M:N；脱离另一实体无法独立存在的是**弱实体**；取值可重复的是多值属性，须单独建表。

| ER 结构 | 转换规则 | 结果关系 |
| --- | --- | --- |
| 普通实体 | 实体名与属性直接建表 | 主键为实体标识符 |
| 1:1 联系 | 任一方加入另一方的码，优先完全参与方 | 常合并到某实体 |
| 1:N 联系 | 在 N 端加入 1 端的码 | 不新增关系 |
| M:N 联系 | 联系单独建表，属性为两端码之并 | 主键为两端码组合 |
| 弱实体 | 单独建表，含所有者实体的码 | 主键为部分码与所有者码 |

### 2.2 函数依赖与属性闭包

设 $R(U)$，$X, Y \subseteq U$。若 $t_1[X] = t_2[X] \implies t_1[Y] = t_2[Y]$，称 $X$ 函数决定 $Y$，记作 $X \to Y$。Armstrong 公理是推理完备的基础：**自反律** $Y \subseteq X \implies X \to Y$；**增广律** $X \to Y \implies XZ \to YZ$；**传递律** $X \to Y,\ Y \to Z \implies X \to Z$。

属性闭包 $X^+$ 是可由 $X$ 推出的全部属性集合。求法是令 `result` 初值为 $X$，反复扫描依赖集 $F$：若某条依赖 $A \to B$ 满足 $A \subseteq \text{result}$ 而 $B \not\subseteq \text{result}$，就把 $B$ 并入 `result`，直到不再变化。若 $X^+ = U$ 则 $X$ 是超键；若再要求 $X$ 的任何真子集闭包不等于 $U$，则 $X$ 是候选键。

### 2.3 范式：从 1NF 到 BCNF

- **1NF**：属性不可再分，不允许表中套表。
- **2NF**：满足 1NF，且非主属性完全函数依赖于候选键，即消除**部分依赖**。
- **3NF**：满足 2NF，且非主属性对候选键不存在**传递依赖**；等价地，每个非平凡依赖 $X \to Y$ 中 $X$ 是超键或 $Y$ 是主属性。
- **BCNF**：每个非平凡依赖 $X \to Y$ 的左部 $X$ 都是超键，比 3NF 更严格。

$$R \in \text{3NF} \iff \forall\, X \to Y \text{（非平凡）},\ X \text{ 是超键 或 } Y \text{ 是主属性}; \qquad R \in \text{BCNF} \iff \forall\, X \to Y,\ X \text{ 是超键}$$

低范式会带来**插入异常**（事实无法单独记录）、**删除异常**（删一行丢失其他信息）与**更新异常**（同一事实多处修改不一致）。分解层面，$R$ 分解为 $R_1, R_2$ 无损的充要条件是 $R_1 \cap R_2 \to R_1$ 或 $R_1 \cap R_2 \to R_2$；3NF 合成算法先求最小覆盖再按左部合并，可同时保证无损与保持依赖。

| 范式 | 消除的依赖 | 典型异常 | 分解保障 |
| --- | --- | --- | --- |
| 1NF | 非原子属性、重复组 | 冗余、统计困难 | 多值属性拆表 |
| 2NF | 非主属性对候选键的部分依赖 | 插入、更新、删除异常 | 无损、保持依赖 |
| 3NF | 非主属性对候选键的传递依赖 | 系主任等信息重复存储 | 无损、保持依赖 |
| BCNF | 主属性对候选键的部分/传递依赖 | 3NF 仍可能存在的冗余 | 无损，未必保持依赖 |

### 例题 2：范式判定与分解

设 $R(\text{学号}, \text{姓名}, \text{系名}, \text{系主任}, \text{课程号}, \text{成绩})$，依赖集为：学号 $\to$ 姓名，学号 $\to$ 系名，系名 $\to$ 系主任，(学号, 课程号) $\to$ 成绩。求候选键、最高范式，并分解到 3NF。

<details>
<summary>Check Solution</summary>

候选键为 `(学号, 课程号)`：其闭包覆盖全部属性，去掉任一属性都推不出 `成绩`。

(1) `姓名`、`系名` 只依赖 `学号`，是对候选键的部分依赖，故不满足 2NF，最高只达 1NF。

(2) 即使消除部分依赖，仍有 `系名 → 系主任`，其中 `系名` 不是超键、`系主任` 不是主属性，构成传递依赖，不满足 3NF。

(3) 按依赖左部合成，得 $R_1(\text{学号}, \text{姓名}, \text{系名})$、$R_2(\text{系名}, \text{系主任})$、$R_3(\text{学号}, \text{课程号}, \text{成绩})$。分解公共属性均为某一分片的候选键，故**无损连接**；三个分片保留了原全部依赖，故**保持依赖**；且各分片的非平凡依赖左部都是超键，同时满足 BCNF。

</details>

## 3. SQL 语言

示例以 SQLite 语法为准，其余主流数据库基本兼容。基础模式：`student(sid, sname, dept, age)`、`course(cid, cname, credit)`、`sc(sid, cid, grade)`。

### 3.1 数据定义 DDL 与约束

```sql
CREATE TABLE student (
    sid    INTEGER PRIMARY KEY,                 -- 主键：实体完整性
    sname  TEXT    NOT NULL,
    dept   TEXT    NOT NULL,
    age    INTEGER CHECK (age BETWEEN 15 AND 60) -- 用户定义完整性
);
CREATE TABLE sc (
    sid    INTEGER NOT NULL,
    cid    TEXT    NOT NULL,
    grade  INTEGER CHECK (grade >= 0 AND grade <= 100),
    PRIMARY KEY (sid, cid),                     -- 联合主键
    FOREIGN KEY (sid) REFERENCES student(sid) ON DELETE CASCADE  -- 参照完整性
);
```

`ALTER TABLE` 修改表结构，`DROP TABLE` 删除表。外键的 `ON DELETE CASCADE` 表示主表删除时级联删除子表记录，`ON DELETE SET NULL` 则置空。

### 3.2 数据操纵 DML

```sql
INSERT INTO student(sid, sname, dept, age) VALUES (1, '张三', '计算机', 20);
UPDATE student SET age = age + 1 WHERE sid = 1;
DELETE FROM sc WHERE grade IS NULL;
```

`DELETE` 逐行删除、支持 `WHERE` 与事务回滚；`TRUNCATE TABLE` 直接释放数据页，速度快但通常不可回滚。省略 `WHERE` 会作用到全表，生产环境应先用 `SELECT` 确认影响范围。

### 3.3 多表连接

```sql
-- 内连接：只保留两侧都匹配的行
SELECT s.sname, c.cname, sc.grade
FROM sc JOIN student s ON s.sid = sc.sid
        JOIN course  c ON c.cid = sc.cid
WHERE sc.grade >= 85;

-- 左外连接：保留左表全部行，右表无匹配时补 NULL
SELECT s.sid, s.sname, sc.cid FROM student s LEFT JOIN sc ON s.sid = sc.sid;

-- 自连接：查询与某学生同系的其他学生
SELECT a.sname, b.sname FROM student a JOIN student b ON a.dept = b.dept AND a.sid <> b.sid;
```

| 连接类型 | 保留行 | 未匹配侧 | 典型用途 |
| --- | --- | --- | --- |
| `INNER JOIN` | 两侧均匹配 | 不出现 | 关联查询 |
| `LEFT JOIN` | 左表全部 | 右侧补 `NULL` | 找「没有做过某事」的记录 |
| `RIGHT JOIN` | 右表全部 | 左侧补 `NULL` | 与左连接对称 |
| `FULL JOIN` | 两侧全部 | 各自补 `NULL` | 汇总两侧全集 |
| `CROSS JOIN` | 笛卡尔积 | 无匹配概念 | 生成组合、维度展开 |

### 3.4 聚合、分组与窗口函数

```sql
-- 每个系的平均年龄与人数
SELECT dept, COUNT(*) AS cnt, AVG(age) AS avg_age
FROM student GROUP BY dept HAVING COUNT(*) >= 2;

-- 每个学生选课平均分及排名（窗口函数不压缩行数）
SELECT s.sid, s.sname, AVG(sc.grade) AS avg_grade,
       RANK() OVER (ORDER BY AVG(sc.grade) DESC) AS rk
FROM student s JOIN sc ON s.sid = sc.sid
GROUP BY s.sid, s.sname;
```

逻辑执行顺序为 `FROM` → `WHERE` → `GROUP BY` → 聚合 → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`。因此 `WHERE` 不能引用聚合结果，必须先聚合再过滤，这正是 `HAVING` 存在的意义。

### 3.5 子查询与 NULL 语义

```sql
-- 标量子查询：成绩高于全表平均分的选课记录
SELECT sid, cid, grade FROM sc WHERE grade > (SELECT AVG(grade) FROM sc);

-- 相关子查询 + EXISTS：选修过课程的学生；NOT EXISTS 则表达反连接
SELECT s.sname FROM student s WHERE EXISTS (SELECT 1 FROM sc WHERE sc.sid = s.sid);
SELECT s.sid FROM student s WHERE NOT EXISTS (SELECT 1 FROM sc WHERE sc.sid = s.sid);
```

`IN` 与 `EXISTS` 在存在 `NULL` 时语义不同：`x IN (子查询)` 若子查询结果含 `NULL`，比较结果为 `UNKNOWN`，外层可能不返回任何行；`EXISTS` 只判断行是否存在，不受 `NULL` 影响，因此反连接应优先使用 `NOT EXISTS`。

### 3.6 视图与索引

```sql
CREATE VIEW v_dept_avg AS SELECT dept, AVG(age) AS avg_age FROM student GROUP BY dept;
SELECT * FROM v_dept_avg WHERE avg_age > 20;
```

视图是只保存定义的虚表，含聚合、去重、分组的视图通常不可更新。索引需要权衡查询加速与写入维护成本：在 `student(sid, dept, age)` 上建复合索引后，`WHERE sid = 1 AND dept = '计算机'` 与 `WHERE sid = 1` 都能命中，而仅 `WHERE dept = '计算机'` 无法命中，这就是最左前缀原则。

## 4. 事务与并发控制

### 4.1 ACID 与并发异常

| 特性 | 含义 | 实现机制 |
| --- | --- | --- |
| 原子性 Atomicity | 事务内操作要么全生效要么全不生效 | undo 日志、回滚段 |
| 一致性 Consistency | 事务前后满足完整性约束 | 约束检查、应用逻辑 |
| 隔离性 Isolation | 并发事务互不干扰 | 锁、MVCC、隔离级别 |
| 持久性 Durability | 提交后结果永久保存 | WAL、刷盘、双写缓冲 |

并发执行会产生四类异常：**丢失更新**（两事务读后各自写回，覆盖彼此结果）、**脏读**（读到未提交数据）、**不可重复读**（两次读同一行结果不同）、**幻读**（两次查询返回的行集合不同）。

| 隔离级别 | 脏读 | 不可重复读 | 幻读 | 典型实现 |
| --- | --- | --- | --- | --- |
| Read Uncommitted | 可能 | 可能 | 可能 | 不加读锁 |
| Read Committed | 不可能 | 可能 | 可能 | 语句级快照、行锁 |
| Repeatable Read | 不可能 | 不可能 | 标准允许，InnoDB 用 Next-Key Lock 规避 | 事务级快照 |
| Serializable | 不可能 | 不可能 | 不可能 | 串行化或范围锁 |

### 4.2 两阶段封锁 2PL

2PL 要求每个事务分两个阶段：**扩展阶段**只申请锁不释放，**收缩阶段**只释放锁不申请。**定理**：所有事务都遵守 2PL 的调度一定是冲突可串行化的。

证明思路：若冲突等价图有环 $T_1 \to T_2 \to \cdots \to T_k \to T_1$，则每条边 $T_i \to T_j$ 意味着 $T_i$ 的封锁点早于 $T_j$ 的封锁点；沿环传递得到 $T_1$ 的封锁点早于自身，矛盾，故图无环。

- **Strict 2PL**：写锁持有到事务提交或回滚，避免级联回滚，是工程主流；**死锁**指两事务互相等待对方持有的锁，可用等待图判环或超时回滚检测，预防策略有 Wound-Wait 与 Wait-Die，按事务时间戳决定抢先还是等待。

### 4.3 MVCC：多版本并发控制

MVCC 让读操作不加锁。InnoDB 每行带隐藏字段 `DB_TRX_ID`（最近修改该行的事务号）与 `DB_ROLL_PTR`（指向 undo 中的旧版本），形成版本链。读取时构造 **ReadView**，含 `m_ids`（活跃事务号集合）、`up_limit_id`（最小活跃事务号）、`next_trx_id`（下一待分配事务号）、`creator_trx_id`（当前事务号）。对版本的事务号 `trx_id` 判断可见性：

- `trx_id = creator_trx_id`：自己修改的版本，可见；
- `trx_id < up_limit_id`：修改者早已提交，可见；
- `trx_id >= next_trx_id`：属于之后开启的事务，不可见；
- 落在 `[up_limit_id, next_trx_id)` 内：在 `m_ids` 中则不可见，否则可见。

当前版本不可见时沿 `DB_ROLL_PTR` 回溯到更早版本重新判断。**Read Committed** 每条 `SELECT` 重建 ReadView，**Repeatable Read** 只在事务首次 `SELECT` 时生成一次；RR 下的幻读由 Next-Key Lock（记录锁加间隙锁）在读取时阻塞插入来规避。

```python
# 用可运行的 Python 片段模拟 ReadView 的可见性判定
def visible(trx_id, creator, m_ids, up_limit_id, next_trx_id):
    if trx_id == creator or trx_id < up_limit_id:
        return True
    if trx_id >= next_trx_id:
        return False
    return trx_id not in m_ids

def read(chain, rv):                      # 版本链自新到旧，返回第一个可见版本
    return next((v for t, v in chain if visible(t, *rv)), None)

rv = (107, {102, 105}, 102, 108)          # creator, m_ids, up_limit_id, next_trx_id
print(read([(108, "v4"), (105, "v3"), (101, "v2")], rv))   # 跳过 108、105，输出 v2
```

### 例题 3：调度可串行化判定

给定调度 $S$：$r_1(A),\ r_2(B),\ w_1(A),\ r_2(A),\ w_2(B),\ c_1,\ c_2$。判断它是否冲突可串行化，并说明它能否出现在 2PL 下；另判断 $r_1(A), r_2(A), w_1(A), w_2(A)$。

<details>
<summary>Check Solution</summary>

对 $S$ 建冲突等价图（同一数据项、至少一个写、不同事务才构成冲突）：$w_1(A)$ 先于 $r_2(A)$，产生边 $T_1 \to T_2$；$r_2(B)$ 与 $w_2(B)$ 同属 $T_2$，无跨事务边；其余操作作用于不同数据项，不冲突。图中无环，故 $S$ 冲突等价于串行调度 $T_1, T_2$，它也能出现在 2PL 下（各自先拿到 $A$、$B$ 的锁，无循环等待）。

对第二个调度：$r_2(A)$ 先于 $w_1(A)$ 得边 $T_2 \to T_1$，$w_1(A)$ 先于 $w_2(A)$ 得边 $T_1 \to T_2$，成环，因此不可串行化；2PL 下 $w_1(A)$ 会受到 $T_2$ 读锁的阻塞，需要等待或死锁回滚。

</details>

## 5. 日志与恢复

### 5.1 预写日志 WAL

WAL（Write-Ahead Logging）有两条不可动摇的规则：**写日志先于写数据页**；**事务提交前其日志必须刷盘**。日志记录携带 LSN（日志序列号），典型格式为 `〈T, X, old, new〉` 更新记录与 `〈T, start〉`、`〈T, commit〉`、`〈T, abort〉` 状态记录。

```text
日志示例：
1  <T1, start>         2  <T1, A, 100, 50>    3  <T2, start>
4  <T2, B, 200, 250>   5  <T1, commit>        --- 此处崩溃 ---
恢复：T1 已提交，Redo 把 A 置为 50；T2 未提交，Undo 把 B 恢复为 200
```

### 5.2 Undo/Redo 与 ARIES

- **Undo** 撤销未提交事务的修改，保证原子性；**Redo** 重做已提交事务的修改，保证持久性。WAL 保证已提交日志在磁盘上，因此数据页即使未刷盘也能重做。
- 在严格 2PL 下未提交事务的写锁持有到提交，不会产生脏写，Undo 只需回滚没有提交记录的事务。

ARIES 把恢复分为三阶段，核心思想是「重复历史」：

| 阶段 | 作用 | 关键动作 |
| --- | --- | --- |
| Analysis | 确定脏页表与活跃事务表 | 从最近检查点扫描日志，重建 DPT 与 ATT |
| Redo | 重演全部历史，即使事务未提交也重做 | 从日志起点按 LSN 重做 |
| Undo | 回滚崩溃时仍活跃的事务 | 反向扫描日志并写 CLR（补偿日志记录） |

CLR 使回滚本身可重做：恢复中若再次崩溃，Redo 看到 CLR 便不会重复撤销，保证恢复幂等。**检查点**用于缩短恢复扫描起点：一致性检查点阻塞事务并刷出全部脏页，开销大；模糊检查点只把 DPT 与 ATT 快照写入日志、允许并发继续，ARIES 采用后者。

## 6. 索引与存储结构

### 6.1 B+ 树索引

B+ 树是平衡的多路查找树：所有键值都在叶节点，内部节点只存索引键与孩子指针，叶节点按键有序并用链表相连。每个节点最多 $m$ 个孩子、至少 $\lceil m/2 \rceil$ 个孩子（根除外），树高为 $h \approx \log_m N$。设页大小 $B$、键大小 $K$、指针大小 $P$，单页索引项数约为：

$$f = \left\lfloor \frac{B - H}{K + P} \right\rfloor, \qquad h \approx \log_{f} N + 1$$

取 $B = 16\text{KB}$、$K = 8\text{B}$、$P = 6\text{B}$ 得 $f \approx 1170$，三层树可索引约 $1170^3 \approx 1.6 \times 10^9$ 条记录，故点查通常只需 3 次 I/O。范围查询定位起点后沿叶链表顺序扫描，复杂度 $O(\log_m N + k)$。

| 索引结构 | 等值查询 | 范围查询 | 排序支持 | 典型引擎 |
| --- | --- | --- | --- | --- |
| B+ 树 | $O(\log_m N)$ | 优，顺序扫描 | 支持 | InnoDB、MyISAM |
| B 树 | $O(\log_m N)$ | 一般 | 支持 | 部分文件系统 |
| 哈希表 | 平均 $O(1)$ | 不支持 | 不支持 | Memory 引擎、Redis |
| 位图索引 | 低基数列极快 | 位运算 | 不适用 | 分析型数据库 |
| 倒排索引 | 文本检索 | 关键词匹配 | 不支持 | Elasticsearch |

### 6.2 哈希索引

哈希索引把键映射为桶地址，等值查询平均 $O(1)$，但不支持范围查询与 `ORDER BY`。**静态哈希**桶数固定，冲突时溢出链变长；**可扩展哈希**按全局深度分裂桶；**线性哈希**按固定顺序逐步分裂、无需目录，适合渐进式扩容。哈希按完整键值计算地址，多列哈希索引只有在全部列都给定时才能命中。

### 6.3 聚簇索引、二级索引与回表

InnoDB 的主键索引即**聚簇索引**，叶节点直接存完整行；二级索引叶节点存「索引键 + 主键值」，查询非索引列时需再查主键索引，称为**回表**；所需列都在二级索引中则无需回表，称为**覆盖索引**。复合索引按最左前缀命中，常见失效情形包括：索引列上做函数或算术运算、隐式类型转换、`LIKE` 以通配符开头、`OR` 中部分列无索引、`<>` 与 `NOT IN` 导致选择性估计失效。

### 6.4 缓冲池与页面置换

缓冲池把热点页留在内存，命中率 $H = 1 - \text{miss} / \text{total}$ 决定实际磁盘 I/O 次数，即实际 I/O 等于 $(1 - H)$ 乘以访问次数。朴素 LRU 会被全表扫描冲刷一遍，导致热点页被淘汰。工业实现常用 **LRU-K**（按最近 $K$ 次访问区分冷热）、**2Q**、**Clock**（近似 LRU 的环形扫描），或 InnoDB 的中点插入策略（新页插入旧区头部，避免一次性扫描污染热点区），并配合预读与异步 I/O 隐藏延迟。

### 6.5 存储引擎对比

| 引擎 | 索引组织 | 事务与锁 | 写入路径 | 适用场景 |
| --- | --- | --- | --- | --- |
| InnoDB | 聚簇 B+ 树 | ACID、行锁、MVCC | WAL + 更新内存页 + 脏页异步刷盘 | 通用 OLTP |
| MyISAM | 非聚簇 B+ 树 | 无事务，表锁 | 直接写表文件 | 只读、历史归档 |
| RocksDB | LSM-Tree 分层归并 | 可封装事务 | 写 memtable 与 WAL，定期 flush/compaction | 写密集 KV |
| Redis | 内存哈希表/跳表 | 命令原子性 | 内存操作 + AOF/RDB | 缓存、低延迟 KV |

LSM-Tree 用顺序写换取随机读代价，其写放大约为各层数据量倍率之积 $WA \approx \sum_{i=1}^{L} T_i / T_{i-1}$，leveled compaction 下通常为 10 至 30；B+ 树的随机写则依赖 WAL 与缓冲池批量刷盘摊薄 I/O。

## 7. 查询优化与执行计划

### 7.1 逻辑优化：关系代数等价变换

逻辑优化不依赖统计信息，主要做等价变换：选择下推、投影下推、消除多余运算、连接交换与结合、合并选择。其中选择下推最关键，因为提前过滤能显著缩小中间结果：

$$\sigma_{F}(R \bowtie_{G} S) = \sigma_{F_1}(R) \bowtie_{F_2}(S), \quad F = F_1 \wedge F_2 \wedge G,\ F_1 \text{ 仅涉及 } R,\ F_2 \text{ 仅涉及 } S$$

### 7.2 代价模型与基数估计

优化器以「读写页数 × I/O 代价 + 处理元组数 × CPU 代价」比较候选计划：

$$C_{\text{scan}}(R) = \left\lceil \frac{N_R}{B} \right\rceil t_{IO} + N_R t_{CPU}, \qquad sel(a = v) \approx \frac{1}{V(R,a)}, \qquad |R \bowtie_{a} S| \approx \frac{N_R \cdot N_S}{\max\big(V(R,a),\ V(S,a)\big)}$$

三类连接的代价（$M$ 为缓冲页数，$B_R, B_S$ 为两侧页数）：

$$C_{NLJ} = C_{\text{scan}}(R) + N_R \cdot C_{\text{scan}}(S), \quad C_{BNLJ} = C_{\text{scan}}(R) + \left\lceil \frac{B_R}{M - 2} \right\rceil C_{\text{scan}}(S), \quad C_{HJ} \approx C_{\text{scan}}(R) + C_{\text{scan}}(S) + (N_R + N_S)\, t_{hash}$$

两表规模同量级且内存足够时哈希连接通常更优；外表很小时，利用内表索引的嵌套循环连接代价最低。统计信息过期会导致基数估计偏差，是执行计划选错的常见原因。

### 7.3 物理算子与执行计划

| 算子 | 实现算法 | 代价特征 | 适用条件 |
| --- | --- | --- | --- |
| 全表扫描 | 顺序读页 | $B$ 次 I/O | 无可用索引或选择率高 |
| 索引扫描 | B+ 树定位 | $\sim h$ 次 I/O 加回表 | 高选择性等值或小范围 |
| 嵌套循环连接 | 双重循环 | 随两表乘积增长 | 外表小、内表有索引 |
| 哈希连接 | 建表 + 探测 | 线性于输入规模 | 等值连接、内存可容纳 |
| 排序归并连接 | 双路归并 | 需要预排序 | 输入已有序或需排序输出 |
| 排序 | 外部归并排序 | $O(B \log_M B)$ | `ORDER BY`、`GROUP BY` |

```text
EXPLAIN ANALYZE SELECT s.sname, c.cname FROM sc
JOIN student s ON s.sid = sc.sid JOIN course c ON c.cid = sc.cid WHERE sc.grade >= 85;

-> Nested loop inner join  (cost=12.5 rows=40) (actual time=0.05..0.31 rows=37 loops=1)
   -> Filter: (sc.grade >= 85)  (cost=2.1 rows=40) (actual rows=37)
      -> Table scan on sc
   -> Single-row index lookup on student using PRIMARY (sid=sc.sid)
   -> Single-row index lookup on course using PRIMARY (cid=sc.cid)
```

读计划时先看访问类型（全表扫描还是索引查找），再看 `rows` 估计与实际行数的偏差，最后看连接顺序是否把小表放在外侧。

## 8. NoSQL 与数据仓库

### 8.1 NoSQL 分类与 CAP

| 类型 | 代表系统 | 数据模型 | 典型场景 |
| --- | --- | --- | --- |
| 键值存储 | Redis、DynamoDB | key 映射 value | 缓存、会话、计数器 |
| 文档数据库 | MongoDB、CouchDB | JSON 文档，模式灵活 | 内容管理、商品详情 |
| 列族数据库 | HBase、Cassandra | 按列族存储的稀疏宽表 | 海量写入、时序与日志 |
| 图数据库 | Neo4j | 节点与边 | 社交关系、推荐 |

**CAP 定理**：分布式系统在一致性（C）、可用性（A）与分区容忍性（P）三者中最多同时满足两项；网络分区不可避免，因此系统要在分区期间选择 CP 还是 AP。**PACELC** 补充指出：即使无分区（E），也要在延迟（L）与一致性（C）间权衡。**BASE** 是 AP 方向的工程方法论：基本可用、软状态、最终一致。

### 8.2 数据仓库与 OLAP

| 维度 | OLTP | OLAP |
| --- | --- | --- |
| 主要操作 | 增删改查单条记录 | 大规模聚合分析 |
| 数据量 | 当前业务数据 | 历史全量数据 |
| 访问模式 | 随机小范围读写 | 顺序扫描与列聚合 |
| 存储方式 | 行式存储 | 列式存储 |
| 典型系统 | MySQL、PostgreSQL | ClickHouse、Doris、Snowflake |

数据仓库建模以**星型模型**为核心：一张事实表（度量与各维度外键）加若干维度表；维度表进一步规范化即成为**雪花模型**。数据经 **ETL** 采集、清洗、转换后加载入仓。列式存储把同一列连续存放并配合压缩与向量化执行，显著提升聚合查询的带宽利用率；预聚合与物化视图加速高频查询，但需权衡维护成本。

## 9. 综合练习

### 练习

1. 设 $R(A, B, C, D)$，$F = \{A \to B,\ BC \to D,\ A \to C\}$。求候选键、最高范式，并给出无损且保持依赖的 3NF 分解。
2. 编写 SQL：查询平均成绩高于全表平均成绩的课程名称。
3. 说明 ReadView 中 `m_ids` 为空时 Repeatable Read 与 Read Committed 的可见性差异及原因。
4. 某表 200 万行、每行 200 字节、页大小 16KB、主键 8 字节、指针 6 字节，估算主键点查需要几次页访问。

<details>
<summary>Check Solution</summary>

1. $(A)^+ = \{A, B, C, D\}$，且 $A$ 的任一真子集闭包都不含 $D$，故 $A$ 是唯一候选键。$D$ 经 $A \to C \to BC \to D$ 传递依赖于 $A$，故满足 2NF 但不满足 3NF。分解为 $R_1(A, B, C)$ 与 $R_2(A, D)$：公共属性 $A$ 是 $R_1, R_2$ 的键，无损；两分片依赖之并等价于原依赖集，保持依赖；两分片均满足 BCNF。

2. 连接 `course` 与 `sc` 后按课程分组，再用 `HAVING AVG(sc.grade) > (SELECT AVG(grade) FROM sc)` 过滤；内连接会自然排除无成绩的课程。

3. `m_ids` 为空说明 ReadView 创建时没有其他活跃事务。RR 只生成一次 ReadView，后续新事务提交产生的版本满足 `trx_id >= next_trx_id`，始终不可见，读结果稳定；RC 每条语句重建 ReadView，新事务号被纳入新快照，于是能看到新提交的数据，表现为不可重复读。

4. 页数约为 $\lceil 2\times10^6 \times 200 / 16384 \rceil \approx 24415$。页内指针数 $f = \lfloor (16384 - 64)/(8 + 6) \rfloor \approx 1165$，单个叶页约容纳 $16384/200 \approx 82$ 行，故两层结构（根 + 叶）仅能索引约 $1165 \times 82 \approx 9.5 \times 10^4$ 行，必须使用三层：根页、内部页、叶页各一次访问，约 3 次页访问。

</details>

5. 事务 $T_1$ 与 $T_2$ 的调度为 $R_1(A), W_2(A), W_1(B), R_2(B), C_1, C_2$，判断该调度是否冲突可串行化；若可，给出等价的串行顺序。
6. 表 `emp(id, name, salary, dept_id)`，编写 SQL 找出每个部门工资最高的员工（并列最高时都输出）。

<details>
<summary>Check Solution</summary>

5. 冲突操作对：$R_1(A)$ 与 $W_2(A)$ 之间，$T_1$ 先读 $A$、$T_2$ 后写 $A$，构成 $T_1 \to T_2$ 的读-写冲突；$W_1(B)$ 与 $R_2(B)$ 之间，$T_1$ 写 $B$、$T_2$ 读 $B$，构成 $T_1 \to T_2$ 的写-读冲突。优先图中只有边 $T_1 \to T_2$，无环，故**冲突可串行化**，等价于串行执行 $T_1$ 后执行 $T_2$。注意 $W_2(A)$ 与 $W_1(B)$ 操作的是不同数据项，不构成冲突。

6. 窗口函数写法最简洁：

```sql
SELECT id, name, salary, dept_id
FROM (
  SELECT *, RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rk
  FROM emp
) t
WHERE rk = 1;
```

`RANK()` 给并列最高工资的行相同的排名，因此并列时都输出；`ROW_NUMBER()` 会随机淘汰并列者，`DENSE_RANK()` 排名连续但此处不影响结果。等价的相关子查询写法为 `WHERE salary = (SELECT MAX(salary) FROM emp e2 WHERE e2.dept_id = emp.dept_id)`，可读性稍差但兼容性更好；若部门表可能为空，还要用左连接保留无员工的部门。

</details>
