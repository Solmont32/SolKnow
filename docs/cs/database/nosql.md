---
title: NoSQL数据库 (NoSQL Databases)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Database, Layers, Share2, Hash, FileJson, Grid } from 'lucide-react';

# NoSQL数据库

NoSQL（Not Only SQL）数据库提供非关系型的数据存储方案，适用于大数据、高并发场景。

---

## 1. NoSQL分类

| 类型 | 代表产品 | 数据模型 | 适用场景 |
|------|----------|----------|----------|
| **键值存储** | Redis, DynamoDB | key-value | 缓存、会话 |
| **文档型** | MongoDB, CouchDB | JSON文档 | 内容管理 |
| **列族** | Cassandra, HBase | 列簇 | 日志、时序 |
| **图数据库** | Neo4j, JanusGraph | 节点-边-属性 | 社交网络 |

---

## 2. Redis

### 2.1 数据结构

| 类型 | 命令 | 应用 |
|------|------|------|
| String | SET/GET | 缓存、计数器 |
| Hash | HSET/HGET | 对象存储 |
| List | LPUSH/RPOP | 队列、栈 |
| Set | SADD/SMEMBERS | 去重、交集 |
| Sorted Set | ZADD/ZRANGE | 排行榜 |
| Bitmap | SETBIT/GETBIT | 签到统计 |
| HyperLogLog | PFADD/PFCOUNT | UV统计 |

### 2.2 持久化

| 方式 | 说明 | 优缺点 |
|------|------|--------|
| RDB | 快照 | 文件小，可能丢数据 |
| AOF | 日志 | 数据安全，文件大 |
| 混合 | RDB+AOF | 平衡方案 |

### 2.3 高可用

```
主从复制:
Master ──→ Slave1
      └──→ Slave2

哨兵模式:
Sentinel监控主从，自动故障转移

集群模式:
数据分片到多个节点，支持水平扩展
```

---

## 3. MongoDB

### 3.1 文档模型

```json
{
    "_id": ObjectId("..."),
    "name": "张三",
    "address": {
        "city": "北京",
        "zip": "100000"
    },
    "tags": ["学生", "程序员"]
}
```

### 3.2 核心概念对比

| RDBMS | MongoDB |
|-------|---------|
| 数据库 | 数据库 |
| 表 | 集合(Collection) |
| 行 | 文档(Document) |
| 列 | 字段(Field) |
| 索引 | 索引 |
| 主键 | _id |

---

## 4. CAP定理

```
        Consistency (一致性)
              /\
             /  \
            /    \
           /      \
          /   CAP  \
         /    定理   \
        /______________\
   Partition         Availability
   Tolerance         (可用性)
   (分区容错)
```

| 组合 | 说明 | 代表 |
|------|------|------|
| CP | 牺牲可用性 | HBase, MongoDB |
| AP | 牺牲一致性 | Cassandra, DynamoDB |
| CA | 牺牲分区容错 | 传统单机数据库 |

---

## 5. 选型建议

| 场景 | 推荐方案 |
|------|----------|
| 高速缓存 | Redis |
| 会话存储 | Redis |
| 排行榜 | Redis Sorted Set |
| 内容管理 | MongoDB |
| 日志存储 | Elasticsearch, Cassandra |
| 社交网络 | Neo4j |
| 时序数据 | InfluxDB, TimescaleDB |
