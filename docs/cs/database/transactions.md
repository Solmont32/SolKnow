---
title: 事务与并发控制 (Transactions & Concurrency)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Lock, Unlock, RefreshCw, Shield, Clock, Users } from 'lucide-react';

# 事务与并发控制

事务是数据库管理系统执行的基本工作单位，ACID特性保证了数据的一致性和可靠性。并发控制机制则确保多事务并发执行时的正确性。

---

## 1. 事务基础

### 1.1 事务概念

> **事务**：数据库操作的一个逻辑单位，由一组SQL语句组成，这些操作要么全部成功，要么全部失败。

```sql
BEGIN TRANSACTION;
    UPDATE Account SET balance = balance - 100 WHERE id = 1;
    UPDATE Account SET balance = balance + 100 WHERE id = 2;
COMMIT;
```

### 1.2 ACID特性

| 特性 | 英文 | 含义 | 实现机制 |
|------|------|------|----------|
| **A** | Atomicity<br/>原子性 | 事务是不可分割的工作单位 | 日志(Undo/Redo)、影子分页 |
| **C** | Consistency<br/>一致性 | 事务执行前后数据库处于一致状态 | 约束、触发器、业务规则 |
| **I** | Isolation<br/>隔离性 | 并发事务互不干扰 | 锁、MVCC、时间戳 |
| **D** | Durability<br/>持久性 | 提交后数据永久保存 | WAL日志、检查点 |

### 1.3 事务状态

```
         开始
          ↓
    ┌─────────┐
    │  活动   │
    └────┬────┘
         │
    ┌────┴────┐
    ↓         ↓
部分提交    失败
    │         │
    ↓         ↓
 提交/失败   回滚
    │         │
    ↓         ↓
  提交     终止
```

---

## 2. 并发控制问题

### 2.1 脏读 (Dirty Read)

**场景**：事务A读取了事务B未提交的数据，B随后回滚。

```
时间线:
T1: BEGIN; UPDATE x=100;      -- x原为50
T2: BEGIN; READ x=100;        -- 脏读!
T1: ROLLBACK;                 -- x恢复为50
T2: COMMIT;                   -- 使用了无效数据
```

### 2.2 不可重复读 (Non-repeatable Read)

**场景**：同一事务内两次读取同一数据，结果不同。

```
时间线:
T1: BEGIN; READ x=50;         -- 第一次读
T2: BEGIN; UPDATE x=100; COMMIT;
T1: READ x=100;               -- 第二次读，值变了!
T1: COMMIT;
```

### 2.3 幻读 (Phantom Read)

**场景**：同一事务内两次查询，第二次发现新的"幻影"行。

```
时间线:
T1: BEGIN; SELECT * FROM A WHERE age>20;  -- 返回10行
T2: BEGIN; INSERT INTO A VALUES(..., 25); COMMIT;
T1: SELECT * FROM A WHERE age>20;         -- 返回11行！
T1: COMMIT;
```

### 2.4 丢失更新 (Lost Update)

**场景**：两个事务同时修改同一数据，后提交的事务覆盖前者。

```
时间线:
T1: BEGIN; READ x=50;
T2: BEGIN; READ x=50;
T1: UPDATE x=60; COMMIT;      -- T1的更新
T2: UPDATE x=70; COMMIT;      -- T2覆盖T1，T1更新丢失!
```

---

## 3. 隔离级别

### 3.1 SQL标准隔离级别

| 隔离级别 | 脏读 | 不可重复读 | 幻读 | 实现 |
|----------|------|------------|------|------|
| READ UNCOMMITTED | ✗ | ✓ | ✓ | 不加锁 |
| READ COMMITTED | ✗ | ✓ | ✓ | 读已提交快照 |
| REPEATABLE READ | ✗ | ✗ | ✓ | 快照读 |
| SERIALIZABLE | ✗ | ✗ | ✗ | 串行执行 |

> ✗ = 不会发生, ✓ = 可能发生

### 3.2 设置隔离级别

```sql
-- MySQL
SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- PostgreSQL
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

-- SQL Server
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
```

### 3.3 各数据库实现差异

| 数据库 | 默认隔离级别 | 特点 |
|--------|--------------|------|
| MySQL (InnoDB) | REPEATABLE READ | MVCC + Next-Key Lock防幻读 |
| PostgreSQL | READ COMMITTED | MVCC，无脏读 |
| Oracle | READ COMMITTED | 多版本读一致性 |
| SQL Server | READ COMMITTED | 乐观/悲观并发控制 |

---

## 4. 锁机制

### 4.1 锁的类型

#### 按粒度分

| 锁粒度 | 说明 | 优缺点 |
|--------|------|--------|
| 行级锁 (Row) | 锁定单条记录 | 并发高，开销大 |
| 页级锁 (Page) | 锁定一页(通常8KB) | 平衡方案 |
| 表级锁 (Table) | 锁定整个表 | 并发低，开销小 |

#### 按模式分

| 锁模式 | 说明 | 兼容性 |
|--------|------|--------|
| S (共享锁) | 读锁 | S与S兼容，与X不兼容 |
| X (排他锁) | 写锁 | 与所有锁不兼容 |
| IS (意向共享) | 准备加S锁 | 与表级锁配合 |
| IX (意向排他) | 准备加X锁 | 与表级锁配合 |

### 4.2 两阶段锁协议 (2PL)

> **协议内容**：事务分为两个阶段：
> - **加锁阶段**：只能加锁，不能解锁
> - **解锁阶段**：只能解锁，不能加锁

```
事务执行:
  LOCK(A);    -- 加锁阶段开始
  READ(A);
  LOCK(B);
  WRITE(B);
  UNLOCK(A);  -- 解锁阶段开始
  UNLOCK(B);
```

**严格两阶段锁 (Strict 2PL)**：事务提交后才释放所有排他锁，可防止级联回滚。

### 4.3 锁的相容矩阵

|  | IS | IX | S | X |
|--|----|----|---|---|
| IS | ✓ | ✓ | ✓ | ✗ |
| IX | ✓ | ✓ | ✗ | ✗ |
| S | ✓ | ✗ | ✓ | ✗ |
| X | ✗ | ✗ | ✗ | ✗ |

### 4.4 死锁

#### 死锁条件

1. **互斥**：资源非共享
2. **占有并等待**：持有资源同时等待新资源
3. **不可抢占**：资源只能自愿释放
4. **循环等待**：形成等待环

#### 死锁检测与处理

| 方法 | 说明 |
|------|------|
| **超时检测** | 等待超过阈值则认为死锁 |
| **等待图检测** | 检测图中是否有环 |
| **死锁预防** | 一次申请所有资源；按序申请 |
| **死锁解除** | 牺牲 youngest/cheapest 事务 |

```
等待图示例:
T1 → T2 (T1等待T2持有的锁)
T2 → T3
T3 → T1  (形成环，死锁!)
```

---

## 5. 多版本并发控制 (MVCC)

### 5.1 MVCC原理

> **核心思想**：保存数据的多个版本，读操作不加锁，通过版本选择实现一致性读。

```
数据存储:
┌─────────┬───────┬─────────────┬────────────────┐
│  trx_id │ data  │ create_ver  │  expire_ver    │
├─────────┼───────┼─────────────┼────────────────┤
│   100   │  old  │     100     │     200        │
│   200   │  new  │     200     │    NULL        │
└─────────┴───────┴─────────────┴────────────────┘
```

### 5.2 快照读 vs 当前读

| 类型 | 说明 | SQL示例 |
|------|------|---------|
| **快照读** | 读取历史版本 | SELECT ... |
| **当前读** | 读取最新版本 | SELECT ... FOR UPDATE |

### 5.3 MySQL InnoDB MVCC实现

**隐藏字段**：
- `DB_TRX_ID`：最后修改事务ID
- `DB_ROLL_PTR`：回滚指针
- `DB_ROW_ID`：行ID（聚簇索引）

**Read View**：决定事务能看到哪个版本
- `creator_trx_id`：创建者事务ID
- `up_limit_id`：活跃事务最小ID
- `low_limit_id`：下一个分配的事务ID
- `trx_ids`：活跃事务ID列表

---

## 6. 恢复技术

### 6.1 日志类型

| 日志 | 作用 | 内容 |
|------|------|------|
| **Undo Log** | 事务回滚 | 修改前的值 |
| **Redo Log** | 故障恢复 | 修改后的值 |
| **Binlog** | 主从复制 | SQL语句或行变更 |

### 6.2 WAL (Write-Ahead Logging)

> **原则**：先写日志，再写磁盘。

```
修改数据流程:
1. 修改内存中的数据页
2. 写Redo Log (prepare)
3. 写Binlog
4. Redo Log commit
5. 异步刷脏页到磁盘
```

### 6.3 检查点 (Checkpoint)

**作用**：缩短恢复时间，将已提交事务的修改刷盘。

| 类型 | 说明 |
|------|------|
| Sharp Checkpoint | 全部脏页刷盘，暂停写操作 |
| Fuzzy Checkpoint | 部分脏页刷盘，允许并发 |

---

## 7. 综合例题

### 例题1：锁分析

**题目**：分析以下调度是否存在死锁。

```
T1: LOCK(A);          T2: LOCK(B);
    READ(A);              READ(B);
    LOCK(B);              LOCK(A);
    WRITE(B);             WRITE(A);
    UNLOCK(B);            UNLOCK(A);
    UNLOCK(A);            UNLOCK(B);
```

**分析**：
1. T1持有A，请求B
2. T2持有B，请求A
3. 形成循环等待 → **死锁**

**解决方案**：按相同顺序申请锁（如都先申请A再申请B）

### 例题2：隔离级别选择

**场景**：银行转账系统，要求严格数据一致性。

**解答**：
- 选择 **SERIALIZABLE** 或 **REPEATABLE READ**
- 转账操作使用 `SELECT ... FOR UPDATE` 加行锁
- 确保余额检查和扣减是原子操作

```sql
BEGIN;
SELECT balance FROM Account
WHERE id = 1 FOR UPDATE;  -- 加排他锁
UPDATE Account SET balance = balance - 100 WHERE id = 1;
COMMIT;
```

### 例题3：MVCC版本选择

**题目**：事务T(100)执行SELECT时，数据行的trx_id=80，已提交。另一版本trx_id=120，未提交。T应看到哪个版本？

**解答**：
- 100 > 80，且80已提交 → 可以看到trx_id=80的版本
- 100 < 120，120未提交且是将来事务 → 看不到
- 结论：**看到trx_id=80的版本**
