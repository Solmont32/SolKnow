---
title: SQL语言详解 (SQL Fundamentals)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Code, Database, Table, Filter, SortAsc, Group } from 'lucide-react';

# SQL语言详解

SQL (Structured Query Language) 是关系数据库的标准语言，集数据定义、数据操纵、数据控制于一体。

---

## 1. SQL概述

### 1.1 SQL分类

| 类别 | 全称 | 功能 | 主要语句 |
|------|------|------|----------|
| **DDL** | Data Definition Language | 定义/修改数据结构 | CREATE, ALTER, DROP, TRUNCATE |
| **DML** | Data Manipulation Language | 操作数据 | SELECT, INSERT, UPDATE, DELETE |
| **DCL** | Data Control Language | 权限控制 | GRANT, REVOKE |
| **TCL** | Transaction Control Language | 事务控制 | COMMIT, ROLLBACK, SAVEPOINT |

### 1.2 SQL特点

1. **综合统一**：集DDL、DML、DCL于一体
2. **高度非过程化**：用户只需提出"做什么"，不必指明"怎么做"
3. **面向集合的操作方式**：操作对象和结果都是集合
4. **语法简洁**：接近自然语言

---

## 2. 数据定义语言 (DDL)

### 2.1 创建表 (CREATE TABLE)

```sql
CREATE TABLE Student (
    sid         INT PRIMARY KEY AUTO_INCREMENT COMMENT '学号',
    sname       VARCHAR(50) NOT NULL COMMENT '姓名',
    sage        INT CHECK (sage BETWEEN 15 AND 50) COMMENT '年龄',
    sgender     CHAR(1) DEFAULT 'M' COMMENT '性别',
    sdept       VARCHAR(30) COMMENT '院系',
    create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- 表级约束
    CONSTRAINT chk_gender CHECK (sgender IN ('M', 'F'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

**常用数据类型**：

| 类型 | 说明 | 示例 |
|------|------|------|
| `INT` | 整数 | `INT`, `BIGINT`, `SMALLINT` |
| `DECIMAL` | 定点数 | `DECIMAL(10,2)` - 共10位，小数2位 |
| `VARCHAR` | 变长字符串 | `VARCHAR(255)` |
| `CHAR` | 定长字符串 | `CHAR(10)` |
| `TEXT` | 长文本 | `TEXT`, `LONGTEXT` |
| `DATE` | 日期 | `DATE` |
| `DATETIME` | 日期时间 | `DATETIME` |
| `TIMESTAMP` | 时间戳 | `TIMESTAMP` |
| `BOOLEAN` | 布尔值 | `BOOLEAN` (实际存储为TINYINT) |

### 2.2 修改表 (ALTER TABLE)

```sql
-- 添加列
ALTER TABLE Student ADD COLUMN email VARCHAR(100);

-- 修改列
ALTER TABLE Student MODIFY COLUMN sage SMALLINT;

-- 删除列
ALTER TABLE Student DROP COLUMN email;

-- 添加约束
ALTER TABLE Student ADD CONSTRAINT fk_dept
    FOREIGN KEY (sdept) REFERENCES Department(dname);

-- 删除约束
ALTER TABLE Student DROP CONSTRAINT fk_dept;

-- 重命名表
ALTER TABLE Student RENAME TO Students;
```

### 2.3 删除表

```sql
-- 删除表（包括数据和结构）
DROP TABLE Student;

-- 清空表数据（保留结构，不可回滚，快）
TRUNCATE TABLE Student;
```

### 2.4 索引管理

```sql
-- 创建索引
CREATE INDEX idx_name ON Student(sname);
CREATE UNIQUE INDEX idx_email ON Student(email);
CREATE INDEX idx_composite ON Student(sdept, sage);

-- 删除索引
DROP INDEX idx_name ON Student;

-- 查看索引
SHOW INDEX FROM Student;
```

---

## 3. 数据操纵语言 (DML)

### 3.1 查询数据 (SELECT)

#### 基础查询

```sql
-- 查询所有列
SELECT * FROM Student;

-- 查询指定列
SELECT sid, sname FROM Student;

-- 去重
SELECT DISTINCT sdept FROM Student;

-- 别名
SELECT sname AS 姓名, sage AS 年龄 FROM Student;
```

#### 条件查询 (WHERE)

```sql
-- 比较运算符: =, <>, !=, <, >, <=, >=
SELECT * FROM Student WHERE sage > 20;

-- 逻辑运算符: AND, OR, NOT
SELECT * FROM Student WHERE sdept = 'CS' AND sage > 20;

-- 范围查询
SELECT * FROM Student WHERE sage BETWEEN 18 AND 22;

-- 集合查询
SELECT * FROM Student WHERE sdept IN ('CS', 'EE', 'MA');

-- 模糊查询
SELECT * FROM Student WHERE sname LIKE '张%';  -- 姓张的
SELECT * FROM Student WHERE sname LIKE '_伟';  -- 名字为X伟的
SELECT * FROM Student WHERE sname LIKE '%明%'; -- 包含"明"的

-- 空值查询
SELECT * FROM Student WHERE email IS NULL;
SELECT * FROM Student WHERE email IS NOT NULL;
```

#### 排序 (ORDER BY)

```sql
-- 升序(默认)
SELECT * FROM Student ORDER BY sage;

-- 降序
SELECT * FROM Student ORDER BY sage DESC;

-- 多列排序
SELECT * FROM Student ORDER BY sdept ASC, sage DESC;
```

#### 聚合函数

```sql
-- 统计记录数
SELECT COUNT(*) FROM Student;
SELECT COUNT(DISTINCT sdept) FROM Student;  -- 去重计数

-- 数值计算
SELECT AVG(grade) FROM SC WHERE cid = 1;
SELECT MAX(grade), MIN(grade) FROM SC;
SELECT SUM(credit) FROM Course;

-- 结合其他列
SELECT cid, AVG(grade) AS avg_grade, COUNT(*) AS cnt
FROM SC GROUP BY cid;
```

#### 分组 (GROUP BY) 与过滤 (HAVING)

```sql
-- 分组统计
SELECT sdept, COUNT(*) AS num, AVG(sage) AS avg_age
FROM Student
GROUP BY sdept;

-- 分组过滤(HAVING)
SELECT sdept, COUNT(*) AS num
FROM Student
GROUP BY sdept
HAVING COUNT(*) > 30;  -- 人数超过30的院系

-- WHERE vs HAVING
SELECT sdept, AVG(sage) AS avg_age
FROM Student
WHERE sage > 18        -- 先过滤行
GROUP BY sdept
HAVING AVG(sage) > 20; -- 再过滤组
```

### 3.2 连接查询 (JOIN)

```sql
-- 内连接 (INNER JOIN)
SELECT S.sname, C.cname, SC.grade
FROM Student S
INNER JOIN SC ON S.sid = SC.sid
INNER JOIN Course C ON SC.cid = C.cid;

-- 左外连接 (LEFT JOIN)
SELECT S.sname, SC.grade
FROM Student S
LEFT JOIN SC ON S.sid = SC.sid;  -- 包括未选课的学生

-- 右外连接 (RIGHT JOIN)
SELECT S.sname, SC.grade
FROM SC
RIGHT JOIN Student S ON S.sid = SC.sid;

-- 全外连接 (FULL JOIN) - MySQL不支持，可用UNION模拟
SELECT S.sname, SC.grade
FROM Student S
LEFT JOIN SC ON S.sid = SC.sid
UNION
SELECT S.sname, SC.grade
FROM Student S
RIGHT JOIN SC ON S.sid = SC.sid;

-- 自连接
SELECT A.sname AS 学生1, B.sname AS 学生2, A.sdept
FROM Student A, Student B
WHERE A.sdept = B.sdept AND A.sid < B.sid;  -- 同院系学生对
```

### 3.3 子查询

```sql
-- 单行子查询
SELECT * FROM Student
WHERE sage > (SELECT AVG(sage) FROM Student);

-- 多行子查询 (IN)
SELECT * FROM Student
WHERE sid IN (SELECT sid FROM SC WHERE grade > 90);

-- 多行子查询 (ANY/ALL)
SELECT * FROM Student
WHERE sage > ANY (SELECT sage FROM Student WHERE sdept = 'CS');

-- 相关子查询
SELECT S.sname
FROM Student S
WHERE EXISTS (
    SELECT 1 FROM SC
    WHERE SC.sid = S.sid AND SC.grade < 60  -- 引用外层表
);

-- FROM子句子查询
SELECT dept_stats.sdept, dept_stats.avg_age
FROM (SELECT sdept, AVG(sage) AS avg_age FROM Student GROUP BY sdept) dept_stats
WHERE dept_stats.avg_age > 20;
```

### 3.4 插入数据 (INSERT)

```sql
-- 插入完整记录
INSERT INTO Student VALUES (1, '张三', 20, 'M', 'CS', NOW());

-- 插入指定列
INSERT INTO Student(sname, sage, sdept)
VALUES ('李四', 19, 'EE');

-- 批量插入
INSERT INTO Student(sname, sage, sdept) VALUES
('王五', 20, 'CS'),
('赵六', 21, 'MA'),
('钱七', 19, 'EE');

-- 插入查询结果
INSERT INTO Student_Backup
SELECT * FROM Student WHERE sdept = 'CS';
```

### 3.5 更新数据 (UPDATE)

```sql
-- 简单更新
UPDATE Student SET sage = 21 WHERE sid = 1;

-- 多列更新
UPDATE Student
SET sage = sage + 1, sdept = 'CS'
WHERE sid = 1;

-- 基于其他表更新
UPDATE Student S
SET S.sage = S.sage + 1
WHERE S.sid IN (SELECT sid FROM SC WHERE grade > 95);
```

### 3.6 删除数据 (DELETE)

```sql
-- 删除指定记录
DELETE FROM Student WHERE sid = 1;

-- 删除所有记录（可回滚，慢）
DELETE FROM Student;

-- 基于子查询删除
DELETE FROM SC
WHERE sid IN (SELECT sid FROM Student WHERE sdept = 'CS');
```

---

## 4. 高级查询技巧

### 4.1 窗口函数

```sql
-- 行号
SELECT sname, sage,
       ROW_NUMBER() OVER (ORDER BY sage DESC) AS rank
FROM Student;

-- 分区窗口函数
SELECT sname, sdept, sage,
       RANK() OVER (PARTITION BY sdept ORDER BY sage DESC) AS dept_rank
FROM Student;

-- 累计计算
SELECT sid, grade,
       SUM(grade) OVER (ORDER BY sid) AS running_total,
       AVG(grade) OVER () AS overall_avg
FROM SC;
```

### 4.2 公共表表达式 (CTE)

```sql
-- 简单CTE
WITH CS_Students AS (
    SELECT * FROM Student WHERE sdept = 'CS'
)
SELECT * FROM CS_Students WHERE sage > 20;

-- 递归CTE (查询层级数据)
WITH RECURSIVE EmployeeHierarchy AS (
    -- 锚成员：顶级管理者
    SELECT eid, ename, manager_id, 0 AS level
    FROM Employee
    WHERE manager_id IS NULL

    UNION ALL

    -- 递归成员
    SELECT E.eid, E.ename, E.manager_id, EH.level + 1
    FROM Employee E
    JOIN EmployeeHierarchy EH ON E.manager_id = EH.eid
)
SELECT * FROM EmployeeHierarchy;
```

### 4.3 集合操作

```sql
-- 并集 (UNION去重, UNION ALL保留重复)
SELECT sid FROM Student WHERE sdept = 'CS'
UNION
SELECT sid FROM Student WHERE sage > 20;

-- 交集 (INTERSECT)
SELECT sid FROM Student WHERE sdept = 'CS'
INTERSECT
SELECT sid FROM SC WHERE grade > 90;

-- 差集 (EXCEPT/MINUS)
SELECT sid FROM Student
EXCEPT
SELECT sid FROM SC;  -- 未选课的学生
```

---

## 5. 数据控制语言 (DCL)

```sql
-- 授权
GRANT SELECT, INSERT ON Student TO 'user1'@'localhost';
GRANT ALL PRIVILEGES ON *.* TO 'admin'@'%' WITH GRANT OPTION;

-- 撤销权限
REVOKE INSERT ON Student FROM 'user1'@'localhost';

-- 查看权限
SHOW GRANTS FOR 'user1'@'localhost';
```

---

## 6. 事务控制语言 (TCL)

```sql
-- 开启事务
START TRANSACTION;
-- 或 BEGIN;

-- 执行操作
UPDATE Account SET balance = balance - 100 WHERE id = 1;
UPDATE Account SET balance = balance + 100 WHERE id = 2;

-- 提交事务
COMMIT;

-- 回滚事务
ROLLBACK;

-- 保存点
SAVEPOINT sp1;
-- ... 执行一些操作
ROLLBACK TO sp1;  -- 回滚到保存点
```

---

## 7. 综合例题

### 例题1：复杂查询

**题目**：查询每门课程成绩都高于该课程平均分的学生。

```sql
SELECT DISTINCT S.sid, S.sname
FROM Student S
WHERE NOT EXISTS (
    -- 找出该学生成绩低于该课程平均分的记录
    SELECT 1 FROM SC SC1
    WHERE SC1.sid = S.sid
    AND SC1.grade < (
        SELECT AVG(grade) FROM SC SC2 WHERE SC2.cid = SC1.cid
    )
);
```

### 例题2：排名问题

**题目**：查询每门课程成绩前三名的学生。

```sql
SELECT cid, sname, grade
FROM (
    SELECT
        SC.cid,
        S.sname,
        SC.grade,
        DENSE_RANK() OVER (PARTITION BY SC.cid ORDER BY SC.grade DESC) AS rnk
    FROM SC
    JOIN Student S ON SC.sid = S.sid
) ranked
WHERE rnk <= 3;
```

### 例题3：行列转换

**题目**：将学生成绩从行转列显示。

```sql
-- 行转列
SELECT
    sid,
    MAX(CASE WHEN cid = 1 THEN grade END) AS 'DB',
    MAX(CASE WHEN cid = 2 THEN grade END) AS 'OS',
    MAX(CASE WHEN cid = 3 THEN grade END) AS 'Networks'
FROM SC
GROUP BY sid;
```

---

## 8. SQL优化建议

1. **索引优化**：WHERE、JOIN、ORDER BY列加索引
2. **避免SELECT ***：只查询需要的列
3. **小表驱动大表**：JOIN时数据量小的表放左边
4. **避免子查询**：能用JOIN替代尽量用JOIN
5. **合理使用LIMIT**：大数据集分页查询
6. **批量操作**：INSERT使用批量插入
