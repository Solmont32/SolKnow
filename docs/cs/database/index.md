---
title: 数据库系统 (Database Systems)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Database, Table, Lock, Zap, Search, Server, Layers, Shield } from 'lucide-react';

# 数据库系统

数据库系统是计算机科学中管理数据的核心技术，涵盖从数据建模、存储到查询优化的完整技术栈。

<div className="flex flex-wrap gap-2 mb-6">
  <KnowledgeCard title="关系模型" icon={<Table className="text-blue-500" />} description="基于集合论的数据组织方式" />
  <KnowledgeCard title="事务ACID" icon={<Lock className="text-green-500" />} description="原子性、一致性、隔离性、持久性" />
  <KnowledgeCard title="查询优化" icon={<Zap className="text-yellow-500" />} description="基于代价模型的执行计划选择" />
  <KnowledgeCard title="索引技术" icon={<Search className="text-purple-500" />} description="B+树、哈希、倒排索引" />
</div>

## 核心知识模块

### 1. 数据库基础理论

| 主题 | 核心概念 | 重要性 |
|------|----------|--------|
| [关系型数据库理论](relational-theory) | 关系代数、关系演算、完整性约束 | ⭐⭐⭐⭐⭐ |
| [SQL语言详解](sql-basics) | DDL、DML、DCL、高级查询 | ⭐⭐⭐⭐⭐ |
| [数据库设计与范式](design-normalization) | 函数依赖、范式分解、ER建模 | ⭐⭐⭐⭐⭐ |

### 2. 数据库系统实现

| 主题 | 核心概念 | 重要性 |
|------|----------|--------|
| [事务与并发控制](transactions) | ACID、隔离级别、锁机制、MVCC | ⭐⭐⭐⭐⭐ |
| [索引与查询优化](indexing-optimization) | B+树、查询计划、代价模型 | ⭐⭐⭐⭐⭐ |
| [存储引擎原理](storage-engines) | 页结构、缓冲区管理、日志恢复 | ⭐⭐⭐⭐ |

### 3. 数据库扩展技术

| 主题 | 核心概念 | 重要性 |
|------|----------|--------|
| [NoSQL数据库](nosql) | 键值、文档、列族、图数据库 | ⭐⭐⭐⭐ |
| [分布式数据库](distributed-db) | 分片、复制、一致性协议 | ⭐⭐⭐⭐ |

---

## 学习路径建议

```mermaid
graph LR
    A[关系模型与SQL] --> B[数据库设计]
    B --> C[事务与并发]
    C --> D[存储与索引]
    D --> E[高级主题]
    E --> F[NoSQL]
    E --> G[分布式]
```

1. **入门阶段**：掌握SQL基本操作，理解关系模型
2. **进阶阶段**：学习数据库设计理论，理解范式与反范式
3. **深入阶段**：研究事务机制、索引原理、查询优化
4. **拓展阶段**：了解NoSQL、分布式数据库、NewSQL

---

## 核心概念速览

### 关系模型三要素

1. **数据结构**：关系（表）、元组（行）、属性（列）
2. **数据操作**：选择(σ)、投影(π)、连接(⋈)、并(∪)、差(-)
3. **完整性约束**：实体完整性、参照完整性、用户定义完整性

### SQL分类

```sql
-- DDL: 数据定义语言
CREATE TABLE, ALTER TABLE, DROP TABLE

-- DML: 数据操作语言
SELECT, INSERT, UPDATE, DELETE

-- DCL: 数据控制语言
GRANT, REVOKE

-- TCL: 事务控制语言
COMMIT, ROLLBACK, SAVEPOINT
```

### ACID属性

| 属性 | 英文 | 含义 | 实现机制 |
|------|------|------|----------|
| A | Atomicity | 原子性 | 日志(Undo/Redo)、两阶段提交 |
| C | Consistency | 一致性 | 约束检查、触发器、级联操作 |
| I | Isolation | 隔离性 | 锁、MVCC、时间戳排序 |
| D | Durability | 持久性 | 预写日志(WAL)、检查点 |

---

## 数据库系统架构

```
┌─────────────────────────────────────────┐
│           应用层 (Application)           │
├─────────────────────────────────────────┤
│         SQL接口层 (SQL Interface)        │
├─────────────────────────────────────────┤
│      查询处理器 (Query Processor)        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │ 解析器  │ │ 优化器  │ │ 执行器  │   │
│  └─────────┘ └─────────┘ └─────────┘   │
├─────────────────────────────────────────┤
│      存储管理器 (Storage Manager)        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │事务管理 │ │缓冲区管 │ │文件管理 │   │
│  └─────────┘ └─────────┘ └─────────┘   │
├─────────────────────────────────────────┤
│         磁盘存储 (Disk Storage)          │
│         数据文件、索引文件、日志          │
└─────────────────────────────────────────┘
```

---

## 推荐学习资源

### 经典教材
- 《数据库系统概念》(Database System Concepts) - Silberschatz
- 《数据库系统实现》(Database System Implementation) - Garcia-Molina
- 《MySQL技术内幕：InnoDB存储引擎》
- 《高性能MySQL》

### 在线资源
- CMU 15-445: Database Systems (卡内基梅隆)
- Stanford CS145: Introduction to Databases
- MIT 6.814: Database Systems
