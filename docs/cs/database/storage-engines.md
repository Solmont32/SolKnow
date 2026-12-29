---
title: 存储引擎原理 (Storage Engine Internals)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { HardDrive, FileText, Layers, Database, RotateCcw } from 'lucide-react';

# 存储引擎原理

数据库存储引擎负责数据的物理存储和访问，不同引擎适用于不同场景。

---

## 1. 存储引擎对比

| 特性 | InnoDB | MyISAM | Memory |
|------|--------|--------|--------|
| 事务 | 支持 | 不支持 | 不支持 |
| 行级锁 | 支持 | 不支持 | 不支持 |
| 外键 | 支持 | 不支持 | 不支持 |
| 崩溃恢复 | 支持 | 不支持 | 不支持 |
| 全文索引 | 支持(5.6+) | 支持 | 不支持 |
| 适用场景 | OLTP | OLAP/读多 | 临时数据 |

---

## 2. InnoDB存储结构

### 2.1 表空间结构

```
表空间 (Tablespace)
├── 段 (Segment)
│   ├── 数据段 (叶子节点)
│   └── 索引段 (非叶子节点)
├── 区 (Extent) - 1MB (64个页)
└── 页 (Page) - 16KB
```

### 2.2 页结构

```
┌─────────────────┐
│ File Header     │  38B - 页类型、前后页指针
├─────────────────┤
│ Page Header     │  56B - 页状态信息
├─────────────────┤
│ Infimum         │  最小记录
│ Supremum        │  最大记录
├─────────────────┤
│ User Records    │  用户数据（按主键有序）
├─────────────────┤
│ Free Space      │  空闲空间
├─────────────────┤
│ Page Directory  │  页目录（稀疏索引）
├─────────────────┤
│ File Trailer    │  8B - 校验和
└─────────────────┘
```

### 2.3 行格式

| 格式 | 特点 | 适用场景 |
|------|------|----------|
| Compact | 变长字段列表、NULL位图 | 默认格式 |
| Dynamic | 大字段存于溢出页 | 大对象存储 |
| Compressed | 数据压缩 | 节省空间 |

---

## 3. 缓冲池 (Buffer Pool)

### 3.1 LRU机制

```
New Sublist (5/8)        Old Sublist (3/8)
[热点数据] ←────────────→ [冷数据]
     ↑                        ↓
   新页插入                   淘汰页
```

### 3.2 页面管理

| 列表 | 作用 |
|------|------|
| Free List | 空闲页 |
| LRU List | 数据页 |
| Flush List | 脏页（待刷盘） |

---

## 4. 日志系统

### 4.1 Redo Log

**作用**：崩溃恢复，保证持久性

```
Redo Log Buffer → OS Cache → Disk (顺序写)
                        ↑
                   commit时刷盘
```

**LSN (Log Sequence Number)**：日志序列号，用于恢复时确定起点

### 4.2 Undo Log

**作用**：事务回滚、MVCC

```
事务T1修改行R:
1. 写Undo Log（记录R的旧值）
2. 修改行R
3. 行上设置trx_id和回滚指针
```

---

## 5. 数据恢复

### 5.1 恢复流程

```
1. 分析阶段：扫描日志，确定活跃事务
2. Redo阶段：重做所有已提交事务
3. Undo阶段：回滚未提交事务
```

### 5.2 检查点类型

| 类型 | 说明 |
|------|------|
| Sharp Checkpoint | 全部脏页刷盘，阻塞写 |
| Fuzzy Checkpoint | 部分脏页刷盘，允许并发 |

---

## 6. 存储优化

### 6.1 表分区

```sql
-- 范围分区
CREATE TABLE Log (
    id INT,
    create_time DATETIME
) PARTITION BY RANGE (YEAR(create_time)) (
    PARTITION p2023 VALUES LESS THAN (2024),
    PARTITION p2024 VALUES LESS THAN (2025)
);
```

### 6.2 表压缩

```sql
-- 启用压缩
CREATE TABLE Compressed (
    id INT PRIMARY KEY,
    data TEXT
) ROW_FORMAT=COMPRESSED KEY_BLOCK_SIZE=8;
```
