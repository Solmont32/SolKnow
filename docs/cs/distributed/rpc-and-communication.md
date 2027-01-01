---
title: 分布式通信与 RPC (RPC & Messaging)
description: 从 RPC 的语义边界、序列化与 gRPC 到超时重试、熔断限流、服务发现、消息队列、分布式事务与链路追踪的工程教程
---

# 分布式通信与 RPC：让远程调用可契约、可治理、可追溯

> **教材化导言**：分布式系统里一切跨进程交互最终都落在两种原语上——**同步的请求/响应 (RPC)** 与**异步的消息 (Messaging)**。RPC 试图让远程调用「看起来像本地函数调用」，但延迟、部分失败与序列化让它成为一个「善意的谎言」。本页从 RPC 的语义边界出发，系统推导序列化与兼容规则、超时/重试/熔断/限流/舱壁的量化模型、服务发现与负载均衡、消息队列的投递与顺序保证、分布式事务模式以及链路追踪上下文的传播，并给出可运行的「退避重试 + 幂等去重」实现。前置知识：[传输层协议](/docs/cs/network/transport-layer)、[应用层协议](/docs/cs/network/application-layer)、[一致性与共识](/docs/cs/distributed/consistency-and-consensus)。

<KnowledgeCard type="info" title="核心定义">

- **RPC（远程过程调用）**：客户端以本地调用形式调用远端服务，实际经过 **Stub 代理 → 序列化 → 传输 → 服务端分发 → 反序列化 → 执行 → 回包** 的完整链路。
- **调用语义**：**at-most-once**（不重试，最多一次，可能丢失）、**at-least-once**（超时重试，至少一次，可能重复）、**exactly-once**（恰好一次，在异步 + 故障网络下端到端不可实现）。
- **工程真相**：可实现的是「**at-least-once 投递 + 幂等处理 = exactly-once 的业务效果**」；幂等性即 $f(f(x)) = f(x)$，靠**幂等键**在服务端持久化去重表实现。
- **不变量**：客户端超时后无法区分「请求没到」与「请求已执行但响应丢了」，因此**任何非幂等写都必须携带幂等键**。

</KnowledgeCard>

---
## 1. RPC 的本质与语义边界

### 1.1 为什么 RPC 是个谎言：本地调用 vs 远程调用的 8 处差异
Waldo 等人在 1994 年的经典论文《A Note on Distributed Computing》中指出：**本地对象与远程对象的差异是本质的，不能靠透明封装消除**。把远程调用伪装成本地函数调用，会诱导开发者忽略以下 8 处差异：

| # | 维度 | 本地调用 | 远程调用 (RPC) |
|---|------|----------|----------------|
| 1 | 延迟 | 纳秒级指令跳转 | 同机房 $0.1\text{–}1$ ms、跨地域 $10\text{–}100$ ms，且 P99 远高于均值 |
| 2 | 故障模型 | 成功或抛异常，二者之一 | **部分失败**：超时后服务端可能已执行（请求丢失与响应丢失不可区分） |
| 3 | 参数传递 | 可传引用、指针、回调、惰性迭代器 | 只能按值拷贝序列化，无法传内存引用与闭包 |
| 4 | 序列化 | 无 | 编解码 CPU 开销、体积膨胀、多语言与多版本异构 |
| 5 | 并发语义 | 共享内存，锁可控 | 服务端可能重入、重复执行、乱序到达，调用方并不知情 |
| 6 | 超时 | 无需超时 | 必须设置 deadline 并向下传递，否则线程与连接被长期占满 |
| 7 | 状态与事务 | 可共享状态、本地事务 | 无跨节点共享事务，需要幂等、补偿或分布式事务协议 |
| 8 | 安全与身份 | 进程内默认可信 | 需要 mTLS、Token 鉴权、租户隔离与审计，链路每一跳都要鉴权 |

**结论**：RPC 的正确用法不是「隐藏远程性」，而是把远程性显式化为**契约**（IDL）、**预算**（deadline）、**语义**（幂等键）与**故障处理**（重试/熔断/降级）。

### 1.2 RPC 语义、exactly-once 的不可能性与幂等键设计
| 语义 | 客户端行为 | 执行次数 | 代价 |
|------|-----------|----------|------|
| At-most-once | 发出后不重试 | $0$ 或 $1$ 次 | 请求/响应丢失即「静默失败」，可能丢业务 |
| At-least-once | 超时后重试直到成功或放弃 | $\ge 1$ 次，可能重复 | 非幂等写会重复扣款/重复下单 |
| Exactly-once | 期望恰好执行一次 | 理想为 $1$ 次 | 异步故障网络下**端到端不可实现** |

> **命题（exactly-once 不可实现）**：在消息可能丢失的异步网络中，客户端在超时后无法区分两种世界：$W_1$ = 请求未到达服务端，$W_2$ = 请求已执行但响应丢失。若客户端**不重试**，则在 $W_1$ 中请求永远不执行（违反至少一次）；若客户端**重试**，则在 $W_2$ 中请求被执行两次（违反至多一次）。两个世界对客户端不可区分，因此任何确定性客户端都无法同时避免「丢失」与「重复」——**只能在服务端引入去重状态，把重复请求折叠为同一业务效果**。

**幂等键 (Idempotency Key) 设计要点**：

1. **客户端生成**：同一业务请求的所有重试复用同一个 key（UUIDv4 / ULID / 业务流水号），切忌每次重试都生成新 key；
2. **服务端原子落库**：`UNIQUE(key)` 约束保存 `(key, request_digest, status, response, expires_at)`，并与业务写入放在**同一个本地事务**内提交，保证「业务成功」与「去重记录」原子；
3. **并发重复**：首个请求先写入 `in_progress` 占位；并发到达的重复请求返回 `409 Conflict` 让调用方稍后重试，而不是同时执行业务；
4. **同键不同负载**：比对请求摘要 `request_digest`，不一致直接拒绝（防止 key 被误用或重放攻击）；
5. **保留期**：`ttl` 必须大于「客户端最大重试窗口 + 重试退避总时长」，通常取 24 小时到 7 天；
6. **作用域**：幂等键只在「同一服务 + 同一业务实体」内唯一，跨服务需带业务前缀或由上游统一生成。

### 1.3 序列化格式、字段编号与向后兼容规则
| 格式 | 编码形式 | Schema | 字段标识 | 典型场景 | 兼容策略 |
|------|----------|--------|----------|----------|----------|
| JSON | 文本 | 可选/无 | 字段名 | 对外 HTTP API、配置、日志 | 新增可选字段、不删必填项、约定类型 |
| Protobuf | 二进制（TLV + varint） | `.proto` | **字段编号** | gRPC、内部 RPC、移动端 | `reserved` 保留编号、只增不改、不删除后复用 |
| Thrift | 二进制/压缩 | `.thrift` | 字段 ID | 跨语言 RPC、批处理 | 可选字段、ID 不复用、按 ID 读 |
| Avro | 二进制（无 tag） | writer/reader schema | 字段顺序 + 名称 | 大数据、Kafka 消息 | 双方 schema 解析、默认值兜底、schema registry |

**Protobuf 编码要点**：每个字段编码为 `tag = (field_number << 3) | wire_type`。wire type 0 为 varint（int32/int64/bool/enum），1 为 64 位固定，2 为 length-delimited（string/bytes/嵌套消息），5 为 32 位固定。字段号 $1\text{–}15$ 的 tag 只占 1 字节，$16\text{–}2047$ 占 2 字节，因此高频字段应分配小号码。

**向后兼容规则（Protobuf）**：① 新增字段安全（旧代码忽略未知字段，新代码读不到旧数据时用默认值）；② 删除字段必须 `reserved` 编号与名字，**严禁复用已删除编号**，否则历史数据会被按新类型错误解析；③ 不得修改字段编号；④ 跨 wire type 改类型（如 `int32` → `string`）破坏兼容，同属 varint 的 `int32/int64/uint32/uint64/bool` 之间 wire 兼容但需评估溢出与语义；⑤ `sint32` 与 `int32` 编码方式不同，互不兼容。

**Varint 编码原理**：每个字节用低 7 位存数据、最高位作为**延续位**（1 表示还有后续字节）。非负整数 $x$ 的编码长度为

$$
\text{bytes}(x) = \max\left(1,\ \left\lceil \frac{\lfloor \log_2(x+1) \rfloor}{7} \right\rceil \right)
$$

例：$300 = \texttt{0b10101100}$ 拆分——低 7 位 `0101100` 加延续位得 `10101100 = 0xAC`，高位 `10` 无延续位得 `0x02`，最终字节序列 `AC 02`（2 字节，而 int32 定长需要 4 字节）。负数（如 `int32 = -1`）按 64 位补码编码会占用 10 字节，因此负数应使用 `sint32` 配合 **ZigZag** 映射：

$$
z(n) = (n \ll 1) \oplus (n \gg 31) \quad\Rightarrow\quad -1 \mapsto 1,\ 1 \mapsto 2,\ -2 \mapsto 3,\ 2 \mapsto 4
$$

如此小绝对值负数只需 1 字节。Varint 的代价是大数值可能变长，且顺序解码才能定位后续字段。

### 1.4 IDL 与代码生成
用 **IDL（接口定义语言）** 统一描述消息与服务，再由代码生成器产出 Stub、序列化器、描述符与校验代码：

```bash
# 以 Protobuf / gRPC 为例：生成 Go 与 Python 代码
protoc --proto_path=proto --go_out=gen --go-grpc_out=gen proto/order/v1/order.proto
protoc --proto_path=proto --python_out=gen proto/order/v1/order.proto
# 在 CI 中检测破坏性变更（引用已删除字段、修改编号、类型变更）
buf breaking --against '.git#branch=main'
```

IDL 的价值：① 契约先行，接口评审可 diff；② 跨语言一致的编解码；③ CI 阶段即可拦截破坏性变更；④ 生成代码避免手写序列化 bug；⑤ 配合 schema registry / Buf 做版本治理与兼容性断言。

### 1.5 gRPC：HTTP/2 + Protobuf 与四种调用模式
gRPC 以 **HTTP/2 作为传输**、**Protobuf 作为编码**：单连接多路复用消除 HTTP/1.1 的队头阻塞；HPACK 压缩请求头；双向流与流控（窗口）天然支持推送；响应元数据通过 trailer 传递 `grpc-status` / `grpc-message`；每次调用携带 `grpc-timeout` 超时头，服务端应把剩余预算继续向下游传递。

| 调用模式 | 客户端发送 | 服务端响应 | 典型场景 |
|----------|-----------|-----------|----------|
| Unary（一元） | 1 条消息 | 1 条消息 | 常规 CRUD、查询 |
| Server streaming（服务端流） | 1 条消息 | 消息流 | 大结果集分页、订阅变更、日志推送 |
| Client streaming（客户端流） | 消息流 | 1 条消息 | 批量上报、上传聚合后的确认 |
| Bidirectional streaming（双向流） | 消息流 | 消息流 | 实时会话、双向推送、消息代理 |

**状态码语义**：`OK`；`INVALID_ARGUMENT` / `NOT_FOUND` / `PERMISSION_DENIED`（**业务错误，不可重试**）；`DEADLINE_EXCEEDED` / `UNAVAILABLE` / `RESOURCE_EXHAUSTED`（**瞬态错误，幂等前提下可重试**）；`UNIMPLEMENTED`（版本不匹配）。

---
## 2. 通信治理：超时、重试、熔断、限流与消息传递

### 2.1 超时、重试与指数退避 + 抖动
**超时预算 (Deadline Budget)**：入口设置端到端 deadline，逐层递减而非层层设独立超时。例：网关 500 ms → 订单 450 ms → 库存 300 ms → 数据库 250 ms；调用下游时使用剩余预算 `min(剩余预算, 单跳上限)`，超时即取消（context cancel），避免上游已放弃而下游仍在空转。

**重试放大 (Retry Amplification)**：单跳最多重试 $r$ 次（最多 $1+r$ 次尝试），串联 $H$ 跳的最坏下游调用数为

$$
M_{\text{worst}} = \prod_{i=1}^{H} (1 + r_i) \qquad\text{；若每层都以概率 } p \text{ 失败并重试，则平均尝试数为 } \frac{1}{1-p}
$$

例：三层链路每层最多 3 次尝试，最坏放大 $3^3 = 27$ 倍；而当系统过载使失败率升至 $50\%$ 时，每层平均尝试 $2$ 次，三层合计放大 $8$ 倍——**重试会在过载时把流量变成正反馈，引发重试风暴**。治理手段：只对幂等请求且只对瞬态错误重试；设置最大尝试次数与总时间预算；**重试预算 (Retry Budget)** 限制重试流量 ≤ 正常流量的 10%–20%；熔断打开或收到 `429` / `Retry-After` 时停止重试。

**指数退避 + 抖动**：第 $n$ 次重试（$n = 0, 1, 2, \dots$）的退避时间为

$$
t_n = \min(\text{cap},\ \text{base} \cdot 2^{n}) \qquad\text{；完整抖动：}\ t = U(0,\ t_n) \quad\text{；等额抖动：}\ t = \frac{t_n}{2} + U\!\left(0,\ \frac{t_n}{2}\right)
$$

取 `base = 100 ms`、`cap = 2 s` 时，$t_n$ 依次为 $100, 200, 400, 800, 1600, 2000, 2000\ (\text{ms})$。**抖动的意义**：若 1000 个客户端同时失败且都不加抖动，它们会在同一毫秒齐刷刷重试，再次打垮下游（惊群 / thundering herd）；完整抖动把重试均匀摊到 $[0, t_n]$ 内，期望等待 $t_n/2$，瞬时峰值显著降低，等额抖动的期望则为 $0.75\,t_n$。

### 2.2 熔断三态机 (Circuit Breaker)
```text
               失败率 ≥ 阈值                 冷却期结束(可指数增长)
  ┌─────────┐ ───────────────▶ ┌──────┐ ───────────────▶ ┌───────────┐
  │ Closed  │                  │ Open │                    │ Half-Open │
  │ 正常放行 │ ◀─────────────── │ 快速失败│ ◀───────────── │ 放行少量探针│
  └─────────┘   连续成功 k 次   └──────┘   任一探针失败     └───────────┘
```

- **Closed**：正常放行并持续统计，通常在滑动窗口（如 10 s 且样本数 $\ge 20$）内失败率 $\ge 50\%$ 或错误数超阈值时跳闸；
- **Open**：立即快速失败（不消耗线程与连接），可走降级/缓存兜底；冷却期 $T_{open}$ 常取 5–30 s 并随连续失败指数增长；
- **Half-Open**：放行少量探测请求（如 1–5 个），全部成功则回到 Closed 并清空统计，任一失败则回到 Open 重新计时。

熔断与重试是互补关系：熔断防止对已经不可用的依赖继续施压，重试处理偶发抖动；**熔断打开期间必须停止重试**，否则重试会穿透快速失败路径。

### 2.3 限流：令牌桶、漏桶与滑动窗口
- **令牌桶 (Token Bucket)**：桶容量 $b$、令牌生成速率 $r$；按时间补充 $tokens \leftarrow \min(b,\ tokens + r\cdot \Delta t)$，请求消耗 1 个令牌，无令牌则拒绝或排队。它允许**有上限的突发**（最多 $b$ 个），长期平均速率为 $r$；从空桶开始，任意时长 $T$ 内最多放行 $b + rT$ 个请求。
- **漏桶 (Leaky Bucket)**：请求先入队，以恒定速率 $r$ 平滑流出；输出严格匀速，代价是排队延迟与队列溢出，适合「保护下游、整形流量」。
- **固定窗口计数器**：实现最简单，但在窗口边界会出现 2 倍突刺（前后两个窗口各放行 $r$ 个，在边界附近形成 $2r$ 的瞬时流量）。
- **滑动窗口日志 / 滑动窗口计数器**：前者精确保存每个请求时间戳（内存 $O(\text{窗口请求数})$）；后者把窗口切成 $m$ 个子段做加权估计，误差不超过 $1/m$，兼顾精度与内存。

**分布式限流**：单机令牌桶精确但无法感知集群总量；常见方案是「**本地令牌桶 + 周期性向中心（Redis + Lua 原子脚本 / 配额服务）批量领取配额**」，减少中心节点压力；限流维度按租户、接口、用户、IP 组合，并配合优先级队列保证核心流量不被挤占。

### 2.4 舱壁隔离 (Bulkhead)
把资源按依赖划分为独立隔舱：每个下游服务分配独立线程池/信号量，并发上限为 $c_i$。若总并发预算为 $C$，单个依赖故障最多占用 $c_i/C$ 比例的资源，不会因一个慢依赖拖垮全部接口。舱壁通常与「独立连接池 + 超时 + 熔断 + 降级」组合使用；典型的错误是共享线程池且无超时，结果一个慢下游就把整个应用的线程耗尽。

### 2.5 服务发现与健康检查
| 方式 | 工作机制 | 优点 | 缺点 | 代表 |
|------|----------|------|------|------|
| 客户端发现 | SDK 从注册中心拉取/订阅实例列表，本地做负载均衡 | 少一跳、低延迟、LB 策略灵活 | 多语言 SDK 维护成本高 | gRPC xDS、Nacos / Consul SDK |
| 服务端发现 | 客户端只访问 VIP/LB，由网关、L7 代理或 Sidecar 转发 | 对客户端透明、语言无关 | 多一跳延迟、LB 受限于中心组件 | K8s Service、Envoy、云 LB |

**注册中心（etcd、Consul、Nacos、Eureka、ZooKeeper）** 承担实例注册、心跳 TTL、变更推送（watch / long polling）。**健康检查**分两类：主动探测（HTTP `/healthz`、TCP、gRPC health check）与被动摘除（连续失败 $e$ 次剔除、连续成功恢复）。一致性取舍见 [一致性与共识](/docs/cs/distributed/consistency-and-consensus)：Eureka 偏 AP（可返回过期实例，靠客户端重试），etcd / Consul 默认偏 CP（选主期间短暂不可用）。**优雅下线**顺序必须是「先从注册中心摘除 → 等待在途请求完成（graceful shutdown）→ 停止进程」，否则会出现「实例已下线但流量仍在打」的 502 抖动。

### 2.6 API 网关与负载均衡算法
**API 网关**统一承担：TLS 终止、鉴权与配额、路由与重写、灰度与蓝绿（按 header/权重/租户）、限流熔断、协议转换（HTTP↔gRPC、gRPC-Web）以及可观测性（日志、指标、追踪入口）。**负载均衡算法**：

| 算法 | 选择依据 | 适用与注意 |
|------|----------|-----------|
| 随机 (Random) | 均匀随机选一个实例 | 无状态、简单；实例数少时方差大 |
| 轮询 (Round Robin) | 依次轮流 | 请求耗时均匀时最优；慢实例易堆积 |
| 加权轮询 (Weighted RR) | 按实例权重轮询 | 异构规格机器按容量配比 |
| 最少连接 (Least Connections) | 选择 $\arg\min_i \frac{c_i}{w_i}$，$c_i$ 为活跃连接数 | 请求耗时差异大时更均衡 |
| P2C（两次随机取小） | 随机抽两个实例，选负载较低者 | $O(1)$ 开销、抗惊群，近似最少连接 |
| 一致性哈希 | 按请求 key 映射到环上节点 | 缓存亲和、会话粘滞；节点变动需虚拟节点平滑 |

### 2.7 消息队列模型、投递语义与顺序保证
**两种基本模型**：**点对点队列 (Point-to-Point)** 中每条消息只被一个消费者消费，多个消费者构成竞争消费组，天然支持水平扩容；**发布订阅 (Pub/Sub)** 中每个订阅者都收到一份副本。Kafka 的 **topic + partition + consumer group** 把两者统一：组内消费者瓜分分区（点对点语义），不同组之间各自消费全量（发布订阅语义）。

**投递语义**：① 先提交位点再处理 → at-most-once，崩溃丢消息；② 先处理成功再提交位点 → at-least-once，崩溃或重平衡会重复投递；③ exactly-once：需要 Broker 协议支持（Kafka 幂等生产者 + 事务 + 消费端事务性提交），仅在特定作用域内成立，跨系统仍需业务幂等。工程默认选择是 **at-least-once + 消费端幂等**（业务唯一键 + 去重表 + `UNIQUE` 约束）。

**死信队列 (DLQ)**：为消息设置最大重试次数与退避策略，超过阈值后转入 DLQ 并告警，由人工或回放工具处理。区分**可重试错误**（下游超时、限流）与**永久错误**（反序列化失败、校验不通过——应直接进 DLQ），否则「毒消息」会在分区头部无限重试并阻塞后续消息。

**分区、消费组与位移管理**：分区既是**并行度单位**也是**顺序单位**。同一分区在同一时刻只会被消费组内一个消费者消费，因此组内有效消费者数 $\le$ 分区数 $P$；总吞吐上界约为 $P \times$ 单分区吞吐。位移（offset）提交到 Broker 的 `__consumer_offsets`，**消费滞后 lag = LEO（日志末端位移） − committed offset**，是消息队列最核心的监控指标；扩缩容或消费者崩溃会触发 rebalance，期间分区短暂停止消费并可能重复投递，因此消费逻辑必须幂等。

**顺序保证的条件**：同一业务实体必须路由到同一分区（`hash(key) % P`，通常 key 取订单号 / 用户 ID）；生产端需要幂等且限制在途请求（如 Kafka 开启幂等并设 `max.in.flight <= 5` 或严格顺序时取 `1`）；消费端同一分区内单线程顺序处理。**全局有序**必须使用单分区，代价是失去并行度——这是「顺序 vs 吞吐」的根本权衡。

### 2.8 分布式事务模式：Saga、TCC、本地消息表与 Outbox
| 模式 | 一致性 | 隔离性 | 复杂度 | 典型场景 |
|------|--------|--------|--------|----------|
| 2PC / XA | 强一致（阻塞风险） | 高（持锁） | 中，但性能差 | 同构数据库、内部短事务 |
| Saga | 最终一致 | 无隔离，可能脏读 | 中：需补偿与幂等 | 长流程、跨服务、可补偿业务 |
| TCC | 最终一致 | 资源预留 | 高：空回滚/悬挂/幂等 | 资金、库存等核心资源 |
| 本地消息表 / Outbox | 最终一致 | 无 | 低：同库事务保证 | 领域事件、跨服务通知 |
| 事务消息（MQ 半消息） | 最终一致 | 无 | 中：依赖 MQ 能力 | RocketMQ 生态的异步通知 |

- **Saga**：把长事务拆成一组本地事务 $T_1, T_2, \dots, T_n$，每步都有补偿动作 $C_i$。**编排 (Orchestration)** 由中央协调者维护状态机并按序驱动，逻辑集中、可观测性好，但协调者与业务耦合；**协同 (Choreography)** 由各服务发布/订阅事件自行推进，松耦合、去中心，但流程分散、排障困难。Saga 不提供隔离性，常用「语义锁 / pending 状态」避免中间态被误读。
- **TCC**：Try 阶段预留资源（冻结库存/额度），Confirm 阶段确认扣减，Cancel 阶段释放预留。三个经典坑：**空回滚**（Try 未到达但 Cancel 先到，需记录执行状态直接返回）、**悬挂**（Cancel 已执行后 Try 才到，需拒绝该 Try）、**幂等**（Confirm/Cancel 可能重复调用，必须按事务 ID 去重）。
- **本地消息表 / Outbox 模式**：在同一个本地数据库事务里同时写业务表与消息表（或 outbox 表），由中继进程轮询投递（或 CDC 工具如 Debezium 监听 binlog 转成事件）；因为「业务成功 ⇔ 消息已写入」由本地 ACID 保证，再由「至少一次投递 + 消费幂等」实现最终一致。Outbox + CDC 对业务代码零侵入、延迟低，是目前事件驱动架构的主流做法。

### 2.9 链路追踪与上下文传播
一次端到端调用用 **traceId**（128 位）标识，每个调用单元用一个 **spanId**（64 位）标识，并通过 parentSpanId 组织成调用树；span 记录起止时间、状态、属性与事件。**采样**：头部采样在入口按比例（1%、或每秒固定条数）决定，简单低开销；尾部采样收集完整链路后再按错误/慢请求保留，更精准但需要缓冲与更高成本。

**W3C Trace Context** 定义了跨厂商传播头：

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             │  └──────────── trace-id ────────────┘ └─ parent-id ─┘ └ flags(采样) 
             version(2 hex)
tracestate : vendor1=value1,vendor2=value2   （可选，厂商私有状态）
```

传播路径必须贯通每一跳：HTTP header → gRPC metadata → 消息队列消息属性 → 线程池 / 协程上下文。最常见的断链原因是**跨线程池或异步 MQ 消费时没有显式透传上下文**；此外 `baggage` 虽然方便随请求携带业务字段，但会随之扩散到所有下游，必须严格限制字段与体积。日志里注入 `traceId` / `spanId` 才能把日志、指标、链路三者关联起来。

---
## 3. 可运行实现：指数退避 + 抖动的重试客户端与幂等键去重服务

下面的 Python 程序（Python 3.10+，无第三方依赖）包含两部分：**服务端幂等去重器**（同一幂等键只执行一次业务逻辑）与**客户端重试器**（指数退避 + 抖动，同一幂等键贯穿所有重试）。演示场景是「服务端已扣款成功但响应丢失两次」——没有幂等键会扣三次款，有幂等键则业务只执行一次。

```python
"""带指数退避 + 抖动的重试客户端，与基于幂等键的去重服务端（Python 3.10+，无第三方依赖）。"""
from __future__ import annotations
import random
import time
from dataclasses import dataclass
from typing import Callable, Dict, Optional, Tuple

random.seed(42)


# ============ 服务端：幂等键去重，保证「至多执行一次业务逻辑」 ============
@dataclass
class Record:
    status: str                              # "in_progress" | "done"
    digest: str                              # 请求内容摘要，防止同键不同请求
    response: Optional[dict] = None
    expires_at: float = 0.0


class IdempotentService:
    def __init__(self, ttl: float = 24 * 3600, clock: Callable[[], float] = time.monotonic):
        self.ttl, self.clock = ttl, clock
        self.store: Dict[str, Record] = {}
        self.executions = 0                  # 业务逻辑实际执行次数

    def handle(self, key: str, digest: str, business: Callable[[], dict]) -> dict:
        now = self.clock()
        for k in [k for k, r in self.store.items() if r.expires_at < now]:
            del self.store[k]                # 过期清理（生产环境应定期批量清理）
        rec = self.store.get(key)
        if rec and rec.status == "done":
            if rec.digest != digest:
                raise ValueError("idempotency key reused with different payload")
            return rec.response              # 重试命中：直接返回首次结果，不再执行业务
        if rec and rec.status == "in_progress":
            raise RuntimeError("request in progress; retry later")   # 并发重复请求
        self.store[key] = Record("in_progress", digest, None, now + self.ttl)
        try:
            result = business()              # 仅首次请求真正执行
            self.executions += 1
        except Exception:
            del self.store[key]              # 业务失败释放键，允许客户端重试
            raise
        self.store[key] = Record("done", digest, result, now + self.ttl)
        return result


# ============ 客户端：指数退避 + 抖动（只对可重试错误生效） ============
@dataclass
class RetryPolicy:
    max_attempts: int = 5                    # 总尝试次数（含首次）
    base: float = 0.05                       # 基准退避 50 ms
    cap: float = 1.0                         # 单次退避上限 1 s
    factor: float = 2.0
    jitter: str = "full"                     # none | equal | full
    retry_on: Tuple[type, ...] = (TimeoutError, ConnectionError)

    def delay(self, n: int) -> float:
        """第 n 次重试（n 从 0 起）的等待：t = min(cap, base * factor^n)，再按策略加抖动。"""
        exp = min(self.cap, self.base * (self.factor ** n))
        if self.jitter == "none":
            return exp
        if self.jitter == "equal":
            return exp / 2 + random.uniform(0, exp / 2)   # 期望 0.75 * exp
        return random.uniform(0, exp)                     # full jitter：期望 0.5 * exp


class RetryClient:
    def __init__(self, policy: RetryPolicy, sleep: Callable[[float], None] = time.sleep):
        self.policy, self.sleep = policy, sleep
        self.attempts = 0

    def call(self, once: Callable[[str], dict], idempotency_key: str) -> dict:
        """once(key) 内部自带单次超时（HTTP timeout / gRPC deadline），失败抛 retry_on 中的异常。"""
        last: Optional[Exception] = None
        for attempt in range(self.policy.max_attempts):
            self.attempts += 1
            try:
                return once(idempotency_key)     # 同一幂等键贯穿所有重试
            except self.policy.retry_on as exc:
                last = exc
                if attempt + 1 < self.policy.max_attempts:
                    self.sleep(self.policy.delay(attempt))
        raise RuntimeError(f"failed after {self.policy.max_attempts} attempts") from last


# ============ 演示：前两次「服务端已执行但响应丢失」 ============
ledger: list[int] = []


def transfer() -> dict:                          # 非幂等的业务副作用：只应发生一次
    ledger.append(100)
    return {"tx_id": len(ledger), "amount": 100, "to": "bob"}


service = IdempotentService()
calls = 0


def flaky_transport(key: str) -> dict:
    global calls
    calls += 1
    result = service.handle(key, "alice->bob:100", transfer)   # 请求真实到达并被执行
    if calls <= 2:
        raise TimeoutError("response lost after commit")       # 响应丢失 → 客户端超时
    return result


waits: list[float] = []
client = RetryClient(RetryPolicy(max_attempts=5, base=0.05, cap=1.0, jitter="full"),
                     sleep=waits.append)
resp = client.call(flaky_transport, idempotency_key="transfer-order-7f3a9c")
print("最终响应      :", resp)
print("客户端总尝试  :", client.attempts)
print("业务执行次数  :", service.executions, "| 账本:", ledger)
print("各次退避(ms)  :", [round(w * 1000, 1) for w in waits])
```

**输出与解读**：输出应为「客户端总尝试 3、业务执行次数 1、账本 `[100]`、各次退避为 2 个随机值（每次 ≤ 50 ms、≤ 100 ms）」。**关键点**：三次请求携带同一幂等键，后两次命中 `done` 记录直接返回首次结果；`executions == 1` 证明「at-least-once 传输 + 幂等去重」实现了 exactly-once 的业务效果。生产环境需把去重表换成数据库唯一索引或 Redis `SET NX` + 持久化兜底，并确保 `record` 与业务更新处于同一事务。

---
## 4. 教材化例题与解析

### 例题 1：重试放大与治理
**题目**：某链路为「网关 → 订单 → 库存 → 支付」共 3 跳 RPC，每个上游对下游最多尝试 3 次（含首次）。(1) 最坏情况下支付服务会收到多少次调用？(2) 若过载时每跳失败率升至 50% 且上游对每个失败都重试一次，估算稳态放大倍数。(3) 给出三条治理措施。

<details>
<summary>Check Solution</summary>

(1) 每跳最多放大 3 倍，3 跳串联最坏为 $3^3 = 27$ 次调用。

(2) 单跳以 $p = 0.5$ 失败并重试一次，平均尝试次数为几何级数 $\sum_{k=0}^{\infty} p^k = \frac{1}{1-p} = 2$；三跳串联的平均放大为 $2^3 = 8$ 倍。这说明**重试会在高失败率下形成正反馈**，把 100% 的入口流量放大成 800% 的下游压力，可能压垮本已吃紧的服务。

(3) 治理措施示例：① 退避加抖动（`base·2^n` 截断到 `cap`，并叠加 full/equal jitter），避免同步重试；② 重试预算限制重试流量不超过正常流量的 10%–20%，且只对幂等请求与瞬态错误重试；③ 熔断器在失败率超阈值时打开，打开期间禁止重试并快速失败/降级；④ 端到端 deadline 预算传递，上游超时后 cancel 下游；⑤ 服务端主动限流返回 `429` + `Retry-After` 引导客户端退避。

</details>

### 例题 2：指数退避与抖动计算
**题目**：`base = 100 ms`、`cap = 2 s`、`factor = 2`，求第 0 至 5 次重试的无抖动退避时间；分别计算 full jitter 与 equal jitter 的期望等待；并说明 10000 个客户端同时失败时抖动的作用。

<details>
<summary>Check Solution</summary>

$t_n = \min(2000, 100 \times 2^n)$ ms，依次为：$n=0:100$，$n=1:200$，$n=2:400$，$n=3:800$，$n=4:1600$，$n=5:2000$（触及 cap，之后保持 2000 ms）。

- Full jitter：$t = U(0, t_n)$，期望 $\mathbb{E}[t] = t_n/2$，即 50、100、200、400、800、1000 ms；
- Equal jitter：$t = t_n/2 + U(0, t_n/2)$，期望 $\mathbb{E}[t] = t_n/2 + t_n/4 = 0.75\,t_n$，即 75、150、300、600、1200、1500 ms。

若 10000 个客户端同时失败且无抖动，它们会在同一时刻集中重试，形成 10000 个请求的尖峰；加入 full jitter 后，例如 $t_3$ 的最坏退避为 1.6 s，请求在 $[0, 1.6\text{ s}]$ 内被摊开，平均瞬时压力约下降一个数量级，同时仍保留「重试间隔随失败次数指数增长」的退避特性。

</details>

### 例题 3：支付回调的「恰好一次」效果设计
**题目**：支付网关会以至少一次的方式回调订单服务「支付成功」，订单服务随后要发 MQ 通知库存扣减。网络抖动下回调可能重复、MQ 也可能重复消费，如何保证「订单只置为已支付一次、库存只扣减一次」？

<details>
<summary>Check Solution</summary>

分两段保证：① **回调入口幂等**：以支付流水号 `pay_id` 作为幂等键，订单库建唯一约束或去重表 `(pay_id, status, response)`；业务更新（订单状态 `PAID`）与去重记录在同一本地事务提交；并发重复请求因唯一约束/`in_progress` 失败后返回首次结果或 409。② **消息可靠发出**：在同一个本地事务中写入 **Outbox（或本地消息表）** 记录，由中继进程轮询或 CDC 监听 binlog 投递到 MQ（至少一次）；消费端以 `pay_id` / `order_id` 作为唯一键做**消费幂等**（去重表或业务状态机 CAS：仅当状态从 `CREATED` 变为 `PAID` 时才执行扣减），并先成功处理再提交位点；失败重试有上限，超限进入 DLQ 并告警回放。如此任意重复都被折叠成一次业务效果，即 exactly-once 的语义由「幂等 + 去重 + 事务性 outbox」共同保证。

</details>

---
## 5. 练习库 (Exercises)

### 练习 1：令牌桶参数与突发流量
**题目**：某接口限流配置为令牌桶 `r = 200 req/s`、`b = 400`，桶初始为空。$t = 0$ 时刻突然涌入 1000 个请求，(1) 立即能放行多少？(2) 剩余请求全部放行需要多久？(3) 从空桶起 2 s 内最多可放行多少请求？

<details>
<summary>Check Solution</summary>

(1) 初始桶空，$t=0$ 时无令牌，立即放行 0 个；若桶初始为满则立即放行 $b = 400$ 个。按「初始为空」计：令牌以 200/s 累积，第 0.5 s 放行前 100 个，此后持续以 200/s 放行。(2) 1000 个请求需 1000 个令牌，从空桶开始需 $1000 / 200 = 5\text{ s}$ 全部放行（若桶初始为满，则剩余 600 个需 $600/200 = 3\text{ s}$）。(3) 时长 $T = 2\text{ s}$ 内从空桶最多放行 $rT = 400$ 个；若桶初始为满则为 $b + rT = 400 + 400 = 800$ 个。这说明令牌桶用容量 $b$ 允许**有界突发**，但长期平均速率被 $r$ 锁定。

</details>

### 练习 2：Protobuf 字段演化的兼容性判断
**题目**：判断以下对 `.proto` 的修改是否保持 wire 兼容与语义兼容，并说明原因：(a) 新增字段号 16 的 `string note`；(b) 删除字段号 5 后立刻用编号 5 定义新字段 `int64 amount`；(c) 把字段 3 从 `int32` 改为 `string`；(d) 把字段 3 从 `int32` 改为 `int64`；(e) 仅把字段 2 从 `user_name` 重命名为 `userName`（编号不变）。

<details>
<summary>Check Solution</summary>

(a) **兼容**：旧代码忽略未知字段，新代码在旧数据上得到默认值 `""`；注意编号 16 及以上的 tag 占 2 字节，略增体积。

(b) **破坏兼容**：旧数据中编号 5 是原类型的编码，新代码按 `int64` 解析会得到错误值；正确做法是 `reserved 5; reserved "old_name";` 并永不复用该编号。

(c) **破坏兼容**：`int32` 是 varint（wire type 0），`string` 是 length-delimited（wire type 2），tag 中的 wire type 变化会导致解析失败或错位。

(d) **wire 兼容**：两者同为 varint，但要注意 `int64` 值超出 32 位范围时旧客户端会截断；需业务上保证取值域或视为语义风险。

(e) **兼容**：Protobuf 二进制编码只依赖字段编号，不依赖字段名；但若同时使用 Protobuf JSON 映射，键名会变化，需要评估对外 JSON 消费者（可用 `json_name` 固定）。

</details>

### 练习 3：消息队列的顺序与扩容设计
**题目**：订单事件流每天 2 亿条，峰值 10000 msg/s，单个分区吞吐上限 2000 msg/s，业务要求同一 `order_id` 的事件严格有序，且消费失败需重试。(1) 至少需要多少分区？(2) 消费组最多能有多少个有效消费者？(3) 如何保证顺序并避免重试阻塞？(4) 扩容分区或消费者时要注意什么？

<details>
<summary>Check Solution</summary>

(1) 分区数 $P \ge \lceil 10000 / 2000 \rceil = 5$，工程上预留峰值与增长余量通常取 8–12 个分区。

(2) 组内同一分区同一时刻只被一个消费者消费，故有效消费者数 $\le P$；超过 $P$ 的消费者会空闲，且每次 rebalance 都会带来短暂的消费停顿与重复投递。

(3) 顺序保证三要素：生产端以 `order_id` 作为消息 key 路由到固定分区（`hash(order_id) % P`）；同一分区内单线程顺序消费；生产端开启幂等并控制 `max.in.flight`。失败重试不能无限阻塞分区：设置有限次重试 + 退避后转入 **DLQ**（或按 `order_id` 单独延迟队列重投），消费逻辑保持幂等（唯一键去重），先成功处理再提交位点；区分永久错误（直接 DLQ）与瞬态错误（重试）。

(4) 扩容消费者需等待 rebalance，期间相关分区暂停消费并可能重复投递——消费必须幂等；扩容分区会改变 `hash(key) % P` 的映射，导致部分 key 的分区归属变化，若需保持历史顺序应避免频繁扩分区，或采用一致性哈希/预分足够多的分区（如 64 个，实际消费者远少于分区数）；全程监控 lag 与 DLQ 数量。

</details>
