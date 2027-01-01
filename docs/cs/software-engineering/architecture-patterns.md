---
title: 软件架构模式 (Architecture Patterns)
description: 从组件-连接件-约束的定义与质量属性场景出发，系统比较分层、六边形、整洁架构、微内核、管道-过滤器、事件驱动与微服务的代价，并给出 ADR、事件溯源与端口-适配器的可运行实现
---

# 软件架构模式：在质量属性约束下组织组件与依赖

> **教材化导言**：架构回答的是「系统如何被切分、各部分如何连接、依赖朝哪个方向」这类**改变代价极高**的决策。本节在「知识体系」中承接 [设计原则与 SOLID](/docs/cs/software-engineering/design-principles)（把类级原则放大到模块级）与 [软件工程总览](/docs/cs/software-engineering/index)，并为 [测试与质量保证](/docs/cs/software-engineering/testing-and-quality) 与 [DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd) 提供结构前提。学习目标：能写出可量化的质量属性场景；能用「意图—结构—代价」框架比较主流架构模式；能读懂并用 ADR 记录权衡；能实现端口-适配器与事件溯源的最小骨架。前置知识：面向对象与依赖倒置、模块与接口、基本的分布式系统概念（延迟、分区、一致性）。

<KnowledgeCard type="info" title="核心定义">

**软件架构**是推理系统所必需的结构集合：**组件 (components)**、**连接件 (connectors)** 及其**约束 (constraints)**。形式化地，静态结构可记为带标签有向图 $G=(V, E, \ell)$：$V$ 为模块/服务，$E$ 为「依赖或调用」关系，$\ell$ 为关系类型（依赖、同步调用、异步消息、共享数据）。

**质量属性是架构的第一驱动力**：架构决策的本质是在多个**可能互相冲突**的质量属性（可用性、性能、可修改性、可测试性、安全性、成本）之间分配优先级，因此「没有银弹」——不存在同时最优的架构。

**依赖方向不变量**：在端口-适配器与整洁架构中，源码依赖必须**只指向内层**（$e_{\text{outer} \to \text{inner}}$），内层不得感知外层。运行时控制流可以相反（由外层驱动内层），这叫**依赖倒置**在架构级的应用。

**可修改性度量（RD 指标）**：需求 $j$ 的实现代价为触及的模块数 $m_j$ 与修改行数 $L_j$，则平均代价 $\bar{C} = \frac{1}{n}\sum_j (w_m m_j + w_l L_j)$——架构好坏的最终回答是「一次典型变更要动几处」。

</KnowledgeCard>

---

## 1. 原理与形式化定义

### 1.1 架构的定义、质量属性与场景模板

Bass–Clements–Kazman 的定义强调「**结构**」：架构不是一张漂亮的框图，而是能在评审中回答「谁依赖谁、数据怎么流、故障如何传播」的可分析模型。与之等价的工程定义是 Booch 的视角：**架构是那些难以改变的决策**——语言、通信方式、数据所有权、模块边界都属于此列。

质量属性只有被**量化**才可评审。标准场景模板包含六要素：

| 要素 | 含义 | 示例 |
| :--- | :--- | :--- |
| 刺激源 | 谁触发 | 外部用户 / 运维 / 攻击者 |
| 刺激 | 发生了什么 | 突发 10× 流量 / 提交订单 |
| 制品 | 受影响的部分 | 订单服务 / 整个系统 |
| 环境 | 运行条件 | 正常负载 / 降级模式 |
| 响应 | 系统如何反应 | 拒绝部分请求并返回 429 |
| 响应度量 | 可测的量化指标 | P99 延迟 ≤ 300ms；错误率 ≤ 0.1% |

常用量化公式：

$$A_{\text{avail}} = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}}, \qquad \text{ErrorBudget} = (1 - \text{SLO}) \times T$$

**四个常见质量属性的场景化表述**：可用性——「机房 A 断电时，写请求在 30s 内切到机房 B，数据丢失 ≤ 1 条」；性能——「正常负载下 99% 查询 ≤ 200ms」；可修改性——「新增一种支付方式，一名开发者在 4 小时内完成，改动不超过 3 个文件」；可测试性——「新增用例的单元测试无需启动数据库或消息队列」。

### 1.2 模块耦合的量化：不稳定度、抽象度与主序列

Robert C. Martin 用三个指标刻画包的设计位置。设 $C_a$ 为入度（依赖它的外部包数）、$C_e$ 为出度（它依赖的外部包数）、$N_a$ 为抽象类型数、$N$ 为类型总数：

$$I = \frac{C_e}{C_a + C_e} \in [0,1], \qquad A = \frac{N_a}{N} \in [0,1], \qquad D = |A + I - 1|$$

- **不稳定度 $I$**：0 表示不依赖任何外部包、被许多包依赖（**稳定**），1 表示依赖许多外部包、无人依赖（**极不稳定**）；
- **抽象度 $A$**：抽象类型（接口/抽象类）占比；
- **主序列距离 $D$**：$D \approx 0$ 表示「稳定且抽象」或「不稳定且具体」；$D \to 1$ 的角落（稳定又具体，或抽象又依赖一切）是**应重构区**。

**稳定依赖原则 (SDP)**：依赖必须指向更稳定的方向，即 $I$ 沿依赖箭头递减；**稳定抽象原则 (SAP)**：越稳定的包应越抽象。

### 1.3 架构决策记录 ADR、康威定律与架构腐化

**架构决策记录 (ADR, Architecture Decision Record)** 把「为什么这样选」写成不可变文档，五段式：`标题/编号` → `状态`（Proposed/Accepted/Superseded）→ `上下文`（约束与质量属性优先级）→ `决策` → `后果`（正面、负面、中性）＋ `备选方案及否决理由`。ADR 是**权衡的物证**，比事后画出的架构图更可信。

**没有银弹**（Brooks, 1986）：软件困难分**本质复杂度**（需求本身的语义与一致性）与**偶然复杂度**（工具与实现）。任何架构模式最多削减偶然复杂度，无法消除本质复杂度——**微服务不会自动让业务变简单**。

**康威定律**：系统设计必然复制其设计组织的沟通结构；**逆康威定律**主张先按目标架构调整团队边界（或利用康威定律，让微服务的边界对齐团队边界）。

**架构腐化 (erosion / drift)**：随着短期改动累积，依赖方向被打破（内层反向引用外层）、出现循环依赖、约束被绕过。治理手段是**架构适应度函数 (fitness function)**：把规则写成可自动验证的测试或静态检查（禁止循环依赖、领域层不得 import 基础设施层），并在 CI 中设为门禁。

### 1.4 架构评审与 ATAM 概览

ATAM（Architecture Tradeoff Analysis Method）用**效用树 (utility tree)** 把「质量属性 → 场景 → 量化阈值」排成优先级，再逐一识别：

- **敏感点 (sensitivity point)**：对某个质量属性影响很大的决策（如「是否跨进程」）；
- **权衡点 (tradeoff point)**：同时对多个质量属性敏感、一改全改的决策（如「同步还是异步通信」）；
- **风险点 / 非风险点**：证据不足或已验证的结论。

---

## 2. 模式谱系：机制、代价与度量

### 2.1 分层架构：严格分层 vs 松弛分层

结构：表现层 → 应用层 → 领域层 → 基础设施层，每层只调用下一层的接口。**严格分层**只允许相邻层调用（便于替换一层，但容易产生「每层做同样转发的 Sinkhole 反模式」）；**松弛分层**允许跨层调用（减少样板代码，但降低可替换性）。代价：典型业务变更需横穿 4 层，模板代码多；收益：职责清晰、便于分团队并行开发、便于对层做替换测试。度量：层内聚、跨层调用数、Sinkhole 调用占比（若穿过 3 层却只做转发，则接近反模式）。

### 2.2 六边形架构、洋葱架构与整洁架构的依赖规则

**六边形（端口-适配器，Hexagonal / Ports and Adapters）**：核心是业务领域，外部世界（UI、数据库、消息队列、第三方 API）通过**端口 (port)** 进入，由**适配器 (adapter)** 把技术细节翻译成端口语义。依赖方向：适配器 → 端口 ← 领域，领域不 import 任何框架。

**洋葱架构 (Onion)**：领域模型为中心 → 领域服务 → 应用服务 → 最外层（UI/基础设施）。

**整洁架构 (Clean Architecture)**：最内层 Entities → Use Cases → Interface Adapters → Frameworks & Drivers，并给出四条**依赖规则**：① 源码依赖只向内；② 跨边界的数据必须是简单 DTO，不能传递框架对象；③ 内层不能知道外层的技术；④ 需要反向控制流时用**依赖倒置**（内层定义接口，外层实现）。收益：领域逻辑可在毫秒级单元测试中验证（[测试与质量保证](/docs/cs/software-engineering/testing-and-quality) 的可测性红利）；代价：边界抽象与数据映射代码增加，小型项目可能过度设计。

### 2.3 微内核：插件化架构

结构：**内核 (core system)** 只提供最小公共服务（生命周期、插件注册表、事件总线、权限），**插件 (plugins)** 提供全部可扩展功能，通过契约（接口/扩展点）挂接。案例：VS Code 的扩展体系、Kubernetes 的 CRD + Controller、Eclipse/OSGi、浏览器扩展。

代价：插件契约一旦发布就需严格向后兼容（版本化 API）；插件隔离（进程/沙箱/权限）与故障传播是难点；性能上多一层间接调用。度量：内核与插件的编译期依赖数（应为 0）、契约破坏性变更次数。

### 2.4 管道-过滤器

结构：过滤器无共享状态、相互独立，通过单向管道传递数据；过滤器可并行、可复用、可替换。案例：Unix 管道（`grep | sort | uniq`）、编译器流水线（词法 → 语法 → 语义 → 中间代码优化 → 代码生成）、MapReduce 风格的数据流。

代价：整数/文本流频繁编解码开销（大数据场景需批处理与零拷贝）；不适合需要随机访问或交互式查询；错误定位跨多阶段困难（需携带元数据与追踪 ID）。度量：每阶段吞吐与背压（backpressure）、端到端延迟的瓶颈阶段。

### 2.5 事件驱动架构：从通知到事件溯源

| 风格 | 语义 | 耦合度 | 代价 |
| :--- | :--- | :--- | :--- |
| 事件通知 | 只通知「发生了什么」，消费者回查 | 低 | 难以端到端追踪，依赖回查放大负载 |
| 事件携带状态转移 | 事件自带所需数据快照 | 中 | 数据冗余，跨服务一致性管理复杂 |
| 事件溯源 (Event Sourcing) | 事件序列是唯一真相，状态由重放得到 | 中 | 事件演化、重放成本、查询需投影 |
| CQRS | 写模型与读模型分离，读模型由事件投影 | 中 | 两端模型与最终一致性维护成本 |

**事件溯源的形式化**：设事件序列 $E = (e_1, \dots, e_t)$，应用函数 $f(s, e)$，则

$$S_t = \text{fold}(f, S_0, e_1, \dots, e_t)$$

**投影 (projection)** 是事件序列到读模型的映射 $\pi: E^* \to R$，可随时**重放重建**；工程上用**快照 (snapshot)** 把重放代价从 $O(|E|)$ 降到 $O(|E| - kN)$（每 $N$ 个事件做快照）。

**最终一致性**：分布式副本在传播延迟 $\Delta$ 后收敛。工程上须明确：至少一次投递 → 消费者必须**幂等**（以事件 ID 去重）；事务与发消息需用 **Transactional Outbox**（业务表与 outbox 表同事务写入，再由中继器投递）；事件 schema 需**版本化**（新增字段给默认值，不删除语义）。

### 2.6 单体、模块化单体与微服务：选型准则与代价

| 形态 | 适用 | 主要代价 |
| :--- | :--- | :--- |
| 单体 (Monolith) | 早期产品、团队小、领域未清晰 | 长期易形成「大泥球」，构建与部署耦合 |
| 模块化单体 (Modular Monolith) | 领域边界已清晰、但部署与团队规模尚不需要独立进程 | 需要自律的模块边界与架构守护（否则退化回大泥球） |
| 微服务 | 多团队并行、独立伸缩、故障隔离、独立发布节奏 | 分布式复杂度、运维成本、链路追踪、数据一致性、跨服务测试 |

**微服务的真实代价清单**：① 进程内调用变异步/网络调用（故障模式从「抛异常」变为「超时、部分成功、重复投递」）；② 数据一致性从 ACID 退化为**最终一致**，需要 Saga（补偿事务）或 TCC；③ 可观测性成本激增（[DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd) 的 Metrics/Logs/Traces 三支柱成为刚需）；④ 环境与发布复杂度（多版本共存、契约兼容）；⑤ 运维与成本。

**选型准则**（按优先级排序）：先问「是否真的需要独立部署与独立伸缩」，再问「团队是否按限界上下文组织」，最后问「团队是否具备平台工程与可观测能力」。多数团队的正确默认答案是**先把单体模块化**，把拆分当作应对组织与伸缩瓶颈的手段而非目标。

**服务治理**：**熔断器 (circuit breaker)** 三态——closed（正常放行）→ open（连续失败超阈值后快速失败）→ half-open（放少量探测请求决定恢复或再打开）；**限流**：令牌桶（容量 $b$、速率 $r$，允许突发流量 $b$）；**重试**：必须限定次数、带指数退避 + 抖动，且下游**幂等**（携带幂等键）：

$$T_{\max} = t_0(1 + b + \dots + b^{n-1}) = t_0\frac{b^n - 1}{b - 1}$$

其余还有超时（必须显式小于上游预算）、舱壁隔离（线程池/连接池按依赖拆分）、服务网格（Sidecar 如 Envoy 承担 mTLS、流量治理、遥测，把治理从业务代码剥离）。**服务拆分粒度**以「一个团队能独立负责、数据所有权清晰、变更节奏独立」为准；过细的拆分会让每次业务变更变成分布式事务。

### 2.7 DDD 概览：限界上下文与聚合

- **限界上下文 (Bounded Context)**：同一术语在不同上下文含义不同（「订单」在销售上下文与物流上下文模型不同），上下文边界就是服务与模块的天然边界，跨上下文通过**防腐层 (ACL)** 隔离。
- **实体 (Entity)**：有身份与生命周期（订单 ID）；**值对象 (Value Object)**：无身份、不可变、按值相等（金额、坐标）。
- **聚合 (Aggregate)**：由**聚合根**统一保护的一致性边界，也是事务边界；外部只能通过聚合根 ID 引用内部对象，一次事务只修改一个聚合。
- **仓储 (Repository)**：以聚合为单位的持久化抽象（端口）；**领域事件 (Domain Event)**：聚合状态变化后对外发布的既成事实。

### 2.8 前后端架构：BFF、SSR/SSG/ISR 与边缘渲染

**BFF (Backend For Frontend)**：为每类客户端（Web/App/小程序）各配一个聚合服务，把「多后端接口的编排」从客户端下沉到服务端。**渲染模式**：**SSR** 每次请求服务端渲染（首屏快、利于 SEO，服务端负载高）；**SSG** 构建期预渲染为静态文件（可走 CDN，内容更新需重建）；**ISR** 在 SSG 基础上按需/定时增量再生成（静态性能 + 数据新鲜度）；**边缘渲染**把 SSR 放到 CDN 边缘节点，缩短 TTFB。共同代价：**水合 (hydration)** 让客户端接管交互，需关注首屏 JS 体积与一致性（避免服务端/客户端时间或随机数不一致导致的失配）。

---

## 3. 可运行实现

### 3.1 重构前后对比：从「用例绑定数据库」到「端口-适配器」

```python
# ---- 重构前：业务用例直接依赖 SQLite 细节（内层依赖外层，无法单测） ----
import sqlite3

class OrderServiceBefore:
    def place_order(self, user_id: str, sku: str, qty: int) -> int:
        if qty <= 0:
            raise ValueError("qty must be positive")
        db = sqlite3.connect("app.db")                  # 基础设施细节侵入用例
        cur = db.execute(
            "INSERT INTO orders(user_id, sku, qty) VALUES (?,?,?)", (user_id, sku, qty))
        db.commit()
        return cur.lastrowid
```

```python
# ---- 重构后：端口由内层定义，适配器由外层实现（依赖方向只向内） ----
from dataclasses import dataclass
from typing import Protocol

@dataclass(frozen=True)                       # 值对象：跨边界只传简单 DTO
class Order:
    id: int
    user_id: str
    sku: str
    qty: int

class OrderRepository(Protocol):              # 端口：领域/用例层定义
    def save(self, user_id: str, sku: str, qty: int) -> int: ...

class SqliteOrderRepository:                  # 适配器：所有 SQL 细节关在这里
    def __init__(self, conn) -> None:
        self._conn = conn
    def save(self, user_id: str, sku: str, qty: int) -> int:
        cur = self._conn.execute(
            "INSERT INTO orders(user_id, sku, qty) VALUES (?,?,?)", (user_id, sku, qty))
        self._conn.commit()
        return cur.lastrowid

class InMemoryOrderRepository:                # 测试适配器（fake）：无需数据库
    def __init__(self) -> None:
        self._rows: dict[int, Order] = {}
    def save(self, user_id: str, sku: str, qty: int) -> int:
        oid = len(self._rows) + 1
        self._rows[oid] = Order(oid, user_id, sku, qty)
        return oid

class PlaceOrder:                             # 用例：只依赖端口，控制流由外向内
    def __init__(self, repo: OrderRepository) -> None:
        self._repo = repo
    def __call__(self, user_id: str, sku: str, qty: int) -> int:
        if qty <= 0:
            raise ValueError("qty must be positive")
        return self._repo.save(user_id, sku, qty)

if __name__ == "__main__":
    # 组合根 (composition root)：唯一知道「用哪个适配器」的地方
    use_case = PlaceOrder(InMemoryOrderRepository())
    assert use_case("u1", "sku-1", 2) == 1
```

### 3.2 事件溯源最小实现：事件表 + fold + 投影

```python
# event_sourcing.py —— 事件序列是唯一真相，状态由 fold 计算，读模型由投影重建
from dataclasses import dataclass

@dataclass(frozen=True)
class Deposited:
    amount: int

@dataclass(frozen=True)
class Withdrawn:
    amount: int

Event = Deposited | Withdrawn

def fold_balance(events: list[Event], initial: int = 0) -> int:
    """S_t = fold(f, S_0, e_1..e_t)：纯函数，可重放、可重算"""
    balance = initial
    for e in events:
        balance += e.amount if isinstance(e, Deposited) else -e.amount
    return balance

class EventStore:
    """只追加的事件日志；写入前校验聚合不变量（余额不得为负）"""
    def __init__(self) -> None:
        self._stream: dict[str, list[Event]] = {}

    def append(self, account: str, event: Event) -> None:
        if isinstance(event, Withdrawn):
            if fold_balance(self.load(account)) - event.amount < 0:
                raise ValueError("insufficient funds")       # 聚合不变量
        self._stream.setdefault(account, []).append(event)

    def load(self, account: str) -> list[Event]:
        return list(self._stream.get(account, []))

    def balance(self, account: str) -> int:
        return fold_balance(self.load(account))

    def snapshots(self, account: str, every: int = 2) -> list[int]:
        """每 every 个事件记录一次余额快照：重放代价由 O(|E|) 降为 O(|E| mod N)。"""
        events = self.load(account)
        return [fold_balance(events[:i]) for i in range(every, len(events) + 1, every)]

def project_statement(events: list[Event]) -> list[tuple[str, int]]:
    """CQRS 读模型投影：只用于查询，可随时从事件重放重建"""
    out, bal = [], 0
    for e in events:
        bal += e.amount if isinstance(e, Deposited) else -e.amount
        out.append((type(e).__name__, bal))
    return out

if __name__ == "__main__":
    store = EventStore()
    store.append("acc-1", Deposited(100))
    store.append("acc-1", Withdrawn(30))
    print(store.balance("acc-1"), project_statement(store.load("acc-1")))  # 70 [...]
```

### 3.3 ADR 模板示例（架构决策记录）

```text
# ADR-0007: 订单完成通知采用「异步事件 + Outbox」而非同步 HTTP 调用

状态: Accepted (2027-01-01)   |  决策者: 订单域 / 平台组
上下文:
  - 质量属性优先级：可用性 > 可修改性 > 通知延迟
  - 通知下游（短信、积分、推荐）任一不可用时，下单接口 P99 必须 ≤ 300ms
  - 现有约束：仅有单实例 PostgreSQL，无 Kafka；团队 8 人，运维能力中等
决策:
  订单事务同时写 orders 与 outbox 表；中继器轮询 outbox 投递事件到消息队列，
  消费者以事件 ID 幂等去重，失败重试采用指数退避 + 抖动。
备选方案:
  A. 同步 HTTP 调用下游 —— 否决：下游故障会放大为下单失败，P99 不可控
  B. 直接引入 Kafka —— 否决：运维成本与团队能力不匹配，Outbox 已够用
  C. 两阶段提交 —— 否决：跨服务 2PC 可用性差，锁持有时间长
后果:
  正面: 下单不被下游拖垮；新增消费者无需改订单代码（开闭）；事件可重放补偿
  负面: 通知变为最终一致（延迟秒级）；需运维中继器与死信队列，增加可观测性负担
  中性: outbox 表需定期清理归档
```

---

## 4. 教材化例题与解析

### 例题 1：不稳定度、抽象度与主序列距离

**题目**：三个包：`domain`（$C_a=2, C_e=0$，4 个接口、0 个实现类）；`usecase`（$C_a=1, C_e=2$，1 个接口、3 个实现类）；`adapter`（$C_a=0, C_e=3$，0 个接口、4 个实现类）。分别求 $I, A, D$，并判断设计是否健康。

<details>
<summary>Check Solution</summary>

`domain`：$I = 0/(2+0) = 0$，$A = 4/4 = 1$，$D = |1+0-1| = 0$ ——「稳定且抽象」，位于主序列，健康（最内层应如此）。

`usecase`：$I = 2/(1+2) \approx 0.667$，$A = 1/4 = 0.25$，$D = |0.25+0.667-1| \approx 0.083$ ——贴近主序列，可接受。

`adapter`：$I = 3/(0+3) = 1$，$A = 0/4 = 0$，$D = |0+1-1| = 0$ ——「不稳定且具体」，位于主序列，健康（外层适配器应如此）。

验证稳定依赖原则：依赖方向 `adapter → usecase → domain` 上 $I$ 依次为 $1 \to 0.667 \to 0$，递减，符合 SDP；且越稳定越抽象，符合 SAP。若出现 `domain → adapter`（$I$ 从 0 指向 1），则同时违反 SDP 与依赖规则，必须用依赖倒置修复。

</details>

### 例题 2：事件溯源的重放代价与快照

**题目**：某账户累计 100 万个事件。① 若不做快照，每次读取余额需重放多少事件？② 每 1000 个事件做一次快照，读取当前余额最坏需重放多少事件？③ 若某次发布修改了 `Withdrawn` 的语义（改为预扣手续费），应如何处理？

<details>
<summary>Check Solution</summary>

① 不做快照：每次读余额需重放 $|E| = 10^6$ 个事件，读取复杂度 $O(|E|)$。

② 每 $N = 1000$ 个事件快照：取最近快照（已折叠前 $kN$ 个事件），再重放尾部 $(|E| \bmod N) \le 999$ 个事件，故最坏重放 $\approx 1000$ 个事件；总成本降为 $O(|E|/N + N)$，在 $N \approx \sqrt{|E|} \approx 1000$ 时达到最小值 $2\sqrt{|E|} \approx 2000$。

③ **不能直接改历史语义**：事件日志是既成事实。正确做法是**新增事件类型或事件版本**（如 `FeeCharged` / `WithdrawnV2`），或发布**修正事件**并重算投影；同时把旧事件标记为 v1，投影函数要能同时处理多版本。必要时新建读模型并做全量重放（新投影与旧投影并行一段时间后切换）。这体现了事件溯源的核心权衡：**写入不可变，演化靠版本与重放**。

</details>

### 例题 3：把需求改写为质量属性场景并做架构权衡

**题目**：某在线题库系统（团队 6 人，日活 1 万，以 CRUD 与简单判题为主），产品要求「判题接口要快、题库内容要能随时更新、以后可能要独立扩展判题」。请① 写出三条可量化的质量属性场景；② 说明选「模块化单体」还是「微服务」，并指出一个权衡点。

<details>
<summary>Check Solution</summary>

① 场景：
- 性能：「正常负载（200 QPS）下，判题接口 99% 请求 ≤ 500ms」；
- 可修改性：「题库新增字段，一名开发者在 2 小时内完成，改动不超过 3 个模块」；
- 可用性：「判题服务不可用时，浏览与管理功能仍可用，错误率 ≤ 1%」。

② 选型：**模块化单体 + 判题模块内部异步队列**。理由：6 人团队、单一日活 1 万量级，拆分进程带来的分布式一致性、运维与链路追踪成本远高于收益；通过清晰的模块边界（题库模块 / 判题模块 / 用户模块）与架构守护，把「以后可独立扩展判题」保留为可演进的选项（若判题负载真的成为瓶颈，再把判题模块按现有接口抽成独立服务，即**先模块化、后服务化**）。

③ **权衡点**：判题执行「同步返回」还是「异步队列 + 轮询/回调」——同步实现简单、延迟可预期（P99 低），但慢用例会拖垮线程池、难以独立伸缩；异步提升隔离与吞吐，但引入最终一致、需要任务状态机与回调幂等。按当前质量属性优先级（性能 > 可修改性），可在单体内部先用「线程/进程池 + 超时」满足 P99，待判题独立伸缩成为真实瓶颈时再迁移到异步服务，并在 ADR 中记录该触发条件。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：依赖规则诊断与架构守护

**题目**：某「整洁架构」仓库出现三条依赖：① `domain/order.py` 中 `import sqlalchemy`；② `usecase/place_order.py` 中 `import fastapi` 并直接返回 `HTTPException`；③ `adapter/sqlite_repo.py` 中 `from domain.order import Order`。哪些违反依赖规则？如何修复？如何用 CI 固化？

<details>
<summary>Check Solution</summary>

① **违反**：领域层依赖了外层框架（ORM），使领域不可脱离数据库测试，且数据库迁移会波及领域。修复：领域层只定义纯数据结构与端口（`OrderRepository` Protocol），SQL 细节移入 `SqliteOrderRepository`；用数据映射器在适配器内完成对象↔行转换。

② **违反**：用例层依赖 Web 框架与 HTTP 语义（`HTTPException`），把「传输层关注点」渗入应用层。修复：用例抛出领域/应用异常（`OrderNotFound`、`ValidationError`），由接口适配器统一映射为 HTTP 状态码（如 404/422）。

③ **合规**：适配器 → 领域是向外向内允许的方向，适配器可以实现领域端口、使用领域类型。

CI 固化（架构适应度函数）：用 `import-linter` / `dependency-cruiser` / ArchUnit 等声明「`domain` 不得 import 任何基础设施或框架包」「不得存在环」，并把它作为流水线中与单测同级的**门禁**；违反即构建失败。这样架构约束从「评审时的口头约定」变成「持续可执行的测试」。

</details>

### 练习 2：重试预算、退避与熔断阈值

**题目**：某服务调用下游超时设为 800ms；失败重试策略为最多 3 次重试，初始退避 $t_0 = 100\text{ms}$，底数 $b = 2$（不含抖动）。① 求最坏总耗时（含首次请求）；② 若无熔断且下游 100% 故障，一个上游请求会给下游带来几倍流量？③ 设计熔断器阈值并说明半开状态的作用。

<details>
<summary>Check Solution</summary>

① 最坏总时间（尝试总次数 $= 1 + 3 = 4$，退避 3 次）：

$$T_{\max} = 4 \times 800 + 100(1 + 2 + 4) = 3200 + 700 = 3900\text{ms}$$

可见若无调用方超时预算约束，一次请求可占用近 4 秒；上游必须设置更短的调用超时，并给退避加**抖动 (jitter)** 以避免重试风暴同步到达。

② 重试放大：每个原始请求最坏产生 $1 + 3 = 4$ 次下游调用，即 **4 倍流量**；下游故障时这 4 倍流量还全部失败，进一步拖垮恢复。

③ 熔断器示例阈值：统计窗口 10s、最小请求数 20、失败率 ≥ 50% 则进入 open（持续 10s），期间直接快速失败（不再打下游）；10s 后进入 **half-open**，放行少量（如 2 个）探测请求：全部成功则 closed 并清零统计，否则重新 open 且退避时间指数增长。半开状态的作用是**用最小流量探活**，既避免持续打爆正在恢复的下游，也避免永久熔断导致不可用。所有重试请求必须带幂等键，否则超时重试会造成重复扣款等副作用。

</details>

### 练习 3：为架构决策写一份 ADR

**题目**：团队需要为「缓存策略」做决策：方案 A 本地内存缓存（Guava/`functools.lru_cache`），方案 B Redis 集中缓存。请按 ADR 模板（上下文 / 决策 / 备选方案 / 后果）写出要点，并说明在什么条件下该推翻这个决策。

<details>
<summary>Check Solution</summary>

要点（参考答案）：

- **上下文**：商品详情读取 QPS 约 3000，容忍 60s 陈旧；服务实例 6 个且需横向扩容；已有一主从 Redis；质量属性优先级：性能 > 一致性强 > 运维成本。
- **决策**：采用 **Redis 集中缓存 + 本地 LRU 作为二级缓存**（TTL 30s 本地、60s Redis），写路径主动失效 Redis key 并在消息中广播本地失效事件。
- **备选方案**：A 仅本地缓存——否决：多实例不一致、实例重启冷启动；B 仅 Redis——可行但每次读多一次网络 RTT，P99 上升，且 Redis 故障时全部穿透；C 不缓存——数据库无法承受 3000 QPS。
- **后果**：正面：命中率与一致性兼顾，Redis 故障时本地缓存可降级兜底；负面：引入缓存失效广播的复杂性、需处理**缓存穿透/击穿/雪崩**（空值缓存、单飞 single-flight、过期时间加抖动）；中性：需增加缓存命中率与陈旧度监控（纳入 [DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd) 的 SLI）。
- **触发推翻的条件**：若业务要求强一致（读己之写、跨实例立即可见）或出现资金/库存类敏感数据，则本地缓存层必须移除，改为「写后禁用缓存 + 版本号校验」；若 Redis 成为单点且可用性 SLO 无法满足，则应演进为主从 + 哨兵/集群，或改用「数据库读副本 + 极短 TTL」方案。条件一旦触发，应新写一份 ADR 并把本 ADR 状态标为 `Superseded`。

</details>
