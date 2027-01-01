---
title: 一致性与共识 (Consistency & Consensus)
description: 从故障模型、FLP、CAP/PACELC 到一致性模型、会话保证、2PC、Paxos、Raft、Quorum、Vector Clock 与 Gossip 的形式化教程
---

# 一致性与共识：在不可靠节点与异步网络之上定义「正确」

> **教材化导言**：一致性回答「多个副本对外呈现的状态算不算对」，共识回答「多个节点如何对同一个值达成不可反悔的一致」。二者共同构成分布式系统的理论内核：**先有形式化的正确性定义与不可能性结论（FLP、CAP、PACELC），才有工程上可辩护的协议选择（2PC、Paxos、Raft、Quorum、Gossip）**。本页沿「故障模型 → 一致性模型 → 共识协议 → 可运行模拟」展开。前置知识：偏序与图论、[操作系统原理](/docs/cs/os/index)、[事务与并发控制](/docs/cs/database/transactions)。

<KnowledgeCard type="info" title="核心定义">

- **一致性 (Consistency)**：系统的操作历史满足某个一致性模型的规定。最强的是**线性一致性**：所有操作在其调用与返回之间的某一点原子生效，并尊重实时序。
- **共识 (Consensus)**：$n$ 个进程各自提出值，需满足**协议性**（所有正确进程决定同一个值）、**有效性**（决定的值必须被提出过）、**终止性**（所有正确进程最终决定）。
- **容错阈值**：仅崩溃故障需 $n \ge 2f + 1$；存在拜占庭故障时收紧为 $n \ge 3f + 1$；任意两个多数派必相交是一切安全性的根基。

</KnowledgeCard>

---
## 1. 故障模型、网络模型与不可能性

### 1.1 八大谬误 (Fallacies of Distributed Computing)

| # | 谬误 | 现实与设计对策 |
|---|------|----------------|
| 1 | 网络是可靠的 | 丢包、乱序、重复、连接重置；必须配合超时、重试与幂等 |
| 2 | 延迟为零 | 同机房 RTT 约 $0.1\text{–}0.5$ ms，跨地域可达上百 ms；批量化、就近读 |
| 3 | 带宽无限 | 扇出与序列化膨胀打满链路；压缩、裁剪、流控与背压 |
| 4 | 网络是安全的 | 内网也要 mTLS、鉴权、最小权限与审计 |
| 5 | 拓扑不变 | 扩缩容与故障迁移改变路由；服务发现、重连与退避 |
| 6 | 只有一个管理员 | 多团队并行变更；配置即代码、灰度发布与回滚 |
| 7 | 传输开销为零 | 序列化是 CPU 热点；使用二进制协议、关注零拷贝 |
| 8 | 网络是同构的 | 多语言多版本共存；依赖 IDL 与向后兼容的字段演化 |

### 1.2 故障模型与容错上限

| 模型 | 故障行为 | 典型例子 |
|------|----------|----------|
| Crash-stop | 进程永久停止，最终可被检测 | 宕机、容器被杀 |
| Crash-recovery | 可能重启：易失内存丢失、持久盘保留 | 进程 OOM 后被拉起 |
| Omission / 网络故障 | 消息丢失、重复、乱序、延迟 | 交换机丢包、GC 停顿 |
| Timing 故障 | 时钟漂移、超时误判 | 租约过期、心跳误判 |
| Byzantine（拜占庭） | 任意行为：撒谎、伪造、共谋 | 恶意节点、硬件位翻转 |

**阈值**：崩溃故障只需多数派（$n \ge 2f+1$）；拜占庭故障需 $n \ge 3f+1$。直觉：若 $n \le 3f$，把节点分成三组各至多 $f$ 个，拜占庭组可向另外两组分别展示「支持 A」与「支持 B」的矛盾视图，而每组都需等待至多 $f$ 个故障节点才能推进，无法区分「对方作恶」与「己方有 $f$ 个故障」，故无法同时保证一致性与终止性。

### 1.3 网络模型与故障检测器

**同步 (Synchronous)**：消息延迟与时钟漂移均有上界，超时能精确判故障，但假设过强；**异步 (Asynchronous)**：延迟无上界、只保证最终送达，无法用超时区分「慢」与「死」（Paxos/Raft 的安全部分不依赖它）；**部分同步 (Partially Synchronous)**：存在未知的 GST，此后网络与时钟满足同步假设，Raft、Paxos、Zab 的安全性不依赖超时，活性依赖 GST 之后的超时。

Chandra–Toueg 的最终强故障检测器 $\Diamond S$ 刻画了同一件事：最终每个进程都有一个永远可信的怀疑对象且所有正确进程都被信任；Raft 的随机选举超时就是工程化的 $\Diamond S$——网络正常靠超时选主，卡顿结束后重新选主。

### 1.4 FLP 不可能性定理

> **定理（Fischer–Lynch–Paterson, 1985）**：在**完全异步**且允许**至多一个进程崩溃**的系统中，即使消息可靠投递，也不存在**确定性**共识算法能在所有合法调度下同时保证安全性（一致性）与终止性（活性）。

**直觉（二价性论证）**：把配置分为已决定 0/1 的单价配置与尚未决定的二价配置，初始配置可构造为二价。对任意二价配置与任意一个事件（计算步或消息投递），总存在延续调度使其仍为二价：延迟无上界，对手可以无限推迟那个「一执行就把配置拖入单价」的关键消息。于是存在一条无限公平执行始终停留在二价，终止性被破坏。**逃生口**：部分同步假设（Raft/Paxos 的超时）、随机化（以概率 1 终止）、放宽一致性（CRDT 与因果一致）、引入故障检测器或可信硬件。

### 1.5 CAP 定理与 PACELC 扩展

> **CAP（Brewer 2000；Gilbert & Lynch 2002 证明）**：系统无法同时满足**一致性 C**（特指线性一致性）、**可用性 A**（每个非故障节点对每个请求都在有限时间内响应）与**分区容忍 P**（在任意消息丢失造成的网络分区下仍同时满足 C 与 A）。由于分区是客观现实，系统必须在分区期间于 C 与 A 之间取舍。

**证明（两分区反证）**：设同时满足 C 与 A。网络把节点切成互不通信的 $G_1$、$G_2$。客户端向 $G_1$ 写 $x=1$ 并收到成功响应，随后另一客户端向 $G_2$ 读 $x$。由 A，$G_2$ 必须返回；由 P，$G_2$ 看不到该写入，只能返回旧值 $0$。但写完成于读开始之前，线性一致性要求读到 $1$，矛盾。◼

**PACELC（Abadi 2012）**：$\text{PACELC}:\; P \to (A \lor C)\ \land\ E \to (L \lor C)$，即分区时权衡可用性与一致性，正常时权衡延迟与一致性。

| 系统 | 分区时 (P) | 正常时 (E) |
|------|-----------|-----------|
| etcd / ZooKeeper | 选 C：少数派拒绝服务 | 选 C：多数派写多 1 RTT + fsync |
| Cassandra（可调） | 按一致性等级在 A/C 间滑动 | 默认选 L（`ONE` 读） |
| Spanner | 选 C | 选 C，TrueTime 把时钟不确定变成可控等待 |
| Dynamo / Eureka | 选 A：永远可写 / 本地读出 | 选 L：本地优先 |

---
## 2. 一致性模型谱系与会话保证

### 2.1 形式化定义：历史、实时序与程序序

**历史 (History)** $H$ 是操作调用 (invocation) 与响应 (response) 事件序列，每个操作带返回值。定义两个偏序：**实时序** $op_1 \prec_{rt} op_2$ 表示 $op_1$ 的响应早于 $op_2$ 的调用；**程序序** $op_1 \prec_{po} op_2$ 表示同一进程中 $op_1$ 先于 $op_2$ 发起。串行历史 $S$ 合法 (legal) 当且仅当每个读返回此前最近一次写的值。

$$
\text{线性一致} \iff \exists S:\ \text{legal}(S) \land \prec_{rt} \subseteq \prec_{S} \qquad\quad \text{顺序一致} \iff \exists S:\ \text{legal}(S) \land \prec_{po} \subseteq \prec_{S}
$$

**差异**：线性一致额外要求 $S$ 尊重跨进程实时序；顺序一致只要求每个进程看到一致的全局操作顺序，允许各进程观察到不同的时间线。**因果一致**把约束换成 happens-before 偏序 $\prec_{hb} = (\prec_{po} \cup \prec_{wr} \cup \prec_{ww})^{+}$：$\prec_{wr}$ 表示读观察到了某次写，$\prec_{ww}$ 表示同副本写顺序；并发写在不同副本可不同序，但禁止「先看到果、后看到因」。谱系：**线性一致 $\gt$ 顺序一致 $\gt$ 因果一致 $\gt$ 会话保证 (RYW/MR/MW/WFR) $\gt$ 最终一致**。

### 2.2 Vector Clock 与因果序判定

每个进程 $i$ 维护长度为 $n$ 的向量 $V_i$：本地事件 $V_i[i] \mathrel{+}= 1$；发送消息携带 $V_i$；接收消息 $m$ 时先逐分量取大 $V_i[j] = \max(V_i[j], V_m[j])$，再令 $V_i[i] \mathrel{+}= 1$。比较规则：

$$
V(a) \lt V(b) \iff \big(\forall k,\ V(a)[k] \le V(b)[k]\big) \land \big(\exists k,\ V(a)[k] \lt V(b)[k]\big)
$$

逐分量不可比即**并发**。例：$V(a)=[2,0,0]$、$V(b)=[1,3,0]$，第一分量 $a$ 大而第二分量 $b$ 大，二者并发，需要冲突合并策略（LWW、集合并、CRDT）。对比 Lamport 逻辑时钟 $C(e)=\max(C_{local}, C_{msg})+1$：它用进程号破平局得到全序并与因果序相容，但**不能检测并发**。

### 2.3 会话保证 (Session Guarantees)

| 保证 | 形式化要求 | 实现手段 |
|------|-----------|----------|
| 读己之写 (RYW) | 会话内写 $W$ 后的读必须看到 $W$ 或其后的写 | 会话固定到已同步副本，或读时携带版本号要求追平 |
| 单调读 (MR) | 已读到版本 $v$，之后的读返回版本 $\ge v$ | 客户端记录已见版本，副本落后则改道或等待 |
| 单调写 (MW) | 同一会话的写按程序序在所有副本生效 | 按写序号排序，或整个会话固定到同一主副本 |
| 写随读 (WFR) | 读到 $W$ 值的后续写必须排在 $W$ 之后 | 写请求携带读到的版本 / 因果上下文 |

会话保证是**客户端视角**的实用契约：刷新页面发现评论消失是单调读被破坏，发帖后自己看不到是 RYW 被破坏。

### 2.4 最终一致性与 CRDT

**最终一致**：若时刻 $t_0$ 后不再有写，则存在 $t_1 \ge t_0$，使所有副本在 $t_1$ 后对同一对象的读都返回最后一次写入的值。**CRDT** 给出构造性条件：副本状态构成半格 $(S, \sqsubseteq)$，合并 $\sqcup$ 满足交换律、结合律与幂等律（$s_i \sqcup s_j = s_j \sqcup s_i$，结合律同理，$s_i \sqcup s_i = s_i$），因此任意乱序、重复、延迟到达的合并都收敛到同一状态。典型实现：G-Counter（合并逐分量取 max、值取 sum）、OR-Set（元素带唯一 tag，删除只删对应 tag）、LWW-Register（时间戳取大，正确性依赖时钟）。

---
## 3. 共识协议与原子提交机制

### 3.1 两阶段提交 2PC 与三阶段提交 3PC

**2PC** 解决**原子提交**：多个独立参与者的本地事务要么全提交、要么全回滚。

```text
Phase 1 Prepare： C ──prepare(T)──▶ P_i；P_i 写日志、加锁、预留资源，返回 vote=YES/NO
Phase 2 Commit：  全 YES → C 持久化 COMMIT 并发送 commit；否则持久化 ABORT 并发送 abort
                  P_i 按决定提交/回滚并释放锁（提交延迟 ≥ 2 RTT + 2 次 fsync）
```

**阻塞问题**：若参与者投了 YES 并持锁，而协调者在写决定日志前崩溃，参与者无法独立判断该提交还是回滚（可能别人已收到 commit），只能持锁阻塞等待协调者恢复。**3PC** 在中间插入 PreCommit 阶段并配超时，让参与者在协调者失联时自行推进提交；但其正确性依赖**同步网络与可靠超时**，真实分区下仍可能「一边提交、一边回滚」，因此工程替代是 Saga、TCC 或基于共识的复制日志（Raft + 状态机复制）。

### 3.2 Quorum 与 $W + R \gt N$ 的读写一致性证明

设数据复制到 $N$ 个副本，写需收集 $W$ 个成功应答，读需收集 $R$ 个应答，每个值带单调版本号（时间戳或 ballot）。

> **定理**：若 $W + R \gt N$，则任何在「最近一次已完成写」之后发起的读都能观察到该写或更新的写。

**证明**：设写 $w$ 在副本集合 $W$ 上完成并携带版本 $v$，且 $w$ 完成于读 $r$ 发起之前。由 $|R| + |W| \gt N$ 与鸽巢原理得 $R \cap W \ne \emptyset$（否则 $|R| + |W| \le N$，矛盾），取 $p \in R \cap W$。$p$ 已保存版本 $v$，读收集 $R$ 的版本并取最大值，故返回值 $\ge v$。◼

**写写互斥与容错**：$W \gt N/2$ 时任意两次写必相交，交集副本拒绝旧版本写，避免并发写相互覆盖；读写各容忍 $f$ 个故障需 $W \le N-f$、$R \le N-f$，代入 $W+R \gt N$ 得 $N \gt 2f$，即 $N \ge 2f+1$，此时取 $W = R = f+1$（多数派）。读延迟约等于第 $R$ 快的副本响应，写延迟同理：增大 $W$ 提升写安全，但牺牲写延迟与写可用性。典型配置有经典多数派（$W=R=f+1$）、WARO（$W=N, R=1$，读极快但任一副本故障则写不可用）与读优化（$W$ 较大、$R=1$）。注：**sloppy quorum**（如 Dynamo 的 hinted handoff）允许写落在「临时接管」副本上，弱化严格交集语义，须配合 read repair 与版本合并才能收敛。

### 3.3 Paxos：Proposer / Acceptor / Learner

Paxos 解决**单个值**的共识（称为一个 Instance），Multi-Paxos 为日志每个位置跑一个 Instance 实现复制状态机。**Proposer** 发起提案、**Acceptor** 承诺与投票、**Learner** 学习选定值，提案带全局唯一且单调递增的编号（ballot）$n$。

```text
Phase 1a Prepare(n)      ：Proposer ──▶ 多数派 Acceptor
Phase 1b Promise(n, prev)：Acceptor 若 n 大于已见最大编号则承诺不再接受 < n 的提案，
                           并返回已接受过的最大编号提案 (n_acc, v_acc)
Phase 2a Accept(n, v)    ：收到多数派承诺后，若有已接受值取编号最大者的 v，否则用己方 v
Phase 2b Accepted(n, v)  ：Acceptor 未承诺更大编号则持久化接受；多数派接受即「选定」
```

**同值引理**：若 $(n, v)$ 被选定，则任何 $n' \gt n$ 的被选定提案值必为 $v$。证明取「第一个与 $v$ 不同的被选定提案」$(n', v')$：$n'$ 的 Phase 2a 多数派与 $n$ 的选定多数派交于某 Acceptor $a$；按最小性，$a$ 报告的已接受提案都形如 $(\cdot, v)$，而 $n'$ 的 Proposer 必须采用其中编号最大者的值，即 $v$，与 $v' \ne v$ 矛盾。◼ **活性问题**：两个 Proposer 交替以更高 ballot 抢占会活锁；Multi-Paxos 以稳定 Leader 摊薄 Phase 1（同一 ballot 只 Prepare 一次），与 Raft 思路一致。

### 3.4 Raft：Leader 选举、日志复制与安全性证明要点

**状态与任期**：节点处于 Follower / Candidate / Leader 三态，维护单调递增的**任期 (Term)** 与 `votedFor`；每个任期至多一个 Leader，见到更大任期立即回退为 Follower。

**Leader 选举**：① Follower 在随机超时 $T_e \in [T, 2T]$ 内未收到心跳，自增任期转 Candidate、投自己一票并发 `RequestVote`；② 每任期至多投一票，仅当 `votedFor` 为空（或就是该候选人）且候选人日志**至少与自己一样新**时投票；③ 获多数派选票即成为 Leader，立即发心跳（空 `AppendEntries`）确立权威。**选举限制**用字典序比较日志新旧：

$$
(\text{lastLogTerm},\ \text{lastLogIndex})_{\text{cand}} \ge (\text{lastLogTerm},\ \text{lastLogIndex})_{\text{voter}}
$$

**日志复制**：Leader 为每个 Follower 维护 `nextIndex` 与 `matchIndex`；`AppendEntries` 携带 `prevLogIndex`、`prevLogTerm`、新条目与 `leaderCommit`。Follower 检查 `prevLogIndex/prevLogTerm` 一致，不一致则拒绝、Leader 递减 `nextIndex` 重试；一致则追加，冲突处以 Leader 日志截断覆盖。**提交规则**：Leader 只能通过「多数派 `matchIndex >= N`」推进 `commitIndex`，且**只对当前任期条目计数提交**（§5.4.2、图 8）：旧任期条目必须由当前任期条目的提交**间接**提交。反例：Leader 在任期 2 把任期 1 的条目复制到多数派后崩溃，分区使该条目在任期 3 被截断而新 Leader 当选，若允许计数提交旧条目，就会出现「已提交日志被新 Leader 覆盖」。

| 性质 | 陈述 | 证明思路 |
|------|------|----------|
| Election Safety | 每任期至多一个 Leader | 两 Leader 的两多数派必相交，同一节点每任期只投一票 |
| Log Matching | 两日志在相同 index 有相同 term 的条目，则此前缀完全相同 | 对 `AppendEntries` 一致性检查与追加/截断规则做归纳 |
| Leader Completeness | 任期 $t$ 提交的条目出现在所有任期 $\gt t$ 的 Leader 日志中 | 新 Leader 必须得到提交该条目的多数派中某节点选票，选举限制迫使其日志至少一样新，日志匹配保证前缀一致 |
| State Machine Safety | 某节点在 index $i$ 应用 $e$，则任何节点在 $i$ 应用的必为 $e$ | Leader Completeness + Log Matching |

**时序与运维**：广播与落盘时间 $\ll T_e \ll$ MTBF，心跳约取 $T_e/10$。**成员变更**用联合共识 $C_{old,new}$（两套多数派都同意）或每次只增删一个节点（新旧多数派必相交）。**快照**记录 `lastIncludedIndex/Term` 与状态机镜像，压缩日志后对落后者发送 `InstallSnapshot`。

### 3.5 Zab 与 Viewstamped Replication 概览

**Zab (ZooKeeper Atomic Broadcast)**：主备模型，Leader 称 primary、任期称 epoch，事务 ID `zxid = (epoch, counter)` 全局全序递增；分「发现与同步」（选出 epoch 最大的 Leader 并让多数派追平已接受历史）与「广播」（多数派持久化后提交）两阶段，保证已提交事务不被新 Leader 丢弃。**Viewstamped Replication (VR, 1988)**：以视图号划分 Leader 任期，包含正常操作、视图变更与恢复三部分；Raft 的任期、选举与日志检查与 VR 高度同构。工程对照：ZooKeeper（Zab）、etcd / TiKV（Raft）、Spanner（Paxos 变体）共享「多数派复制 + 单调任期 + 日志匹配」的骨架。

### 3.6 Gossip、反熵、Lease 与时钟漂移

**Gossip**：每轮已被感染的节点随机联系 $b$ 个节点交换信息，知情者至多按 $b+1$ 倍增长：

$$
I_{t+1} \le \min\big(N,\ (b+1)\,I_t\big) \quad\Longrightarrow\quad R \approx \lceil \log_{b+1} N \rceil
$$

例：$N=1024$、$b=3$ 时约 $\lceil \log_4 1024 \rceil = 5$ 轮覆盖全员，每轮消息量 $O(Nb)$。Gossip 提供最终一致的成员视图与故障信息（SWIM 用 ping/ack + 间接探测 + 怀疑机制，Cassandra 用其维护节点状态），但**不提供共识与全序**。**反熵 (Anti-entropy)** 周期性用 Merkle 树比对副本差异，只传差异区间，作为 Gossip 的信息修复补充。

**Lease 与时钟漂移**：Leader Lease 让 Leader 在到期前安全地自认唯一 Leader，省去读路径的多数派确认，其正确性**完全依赖漂移有界**。设时钟相对误差上界为 $\rho$，本地计量 $T$ 的真实时长落在

$$
T_{\text{true}} \in \left[\frac{T}{1+\rho},\ \frac{T}{1-\rho}\right] \approx T\,(1 \pm \rho)
$$

安全租约需预留至少 $2\rho T$ 的裕量（颁发者与持有者漂移叠加）：$\rho = 2\times 10^{-4}$、$T = 10\text{ s}$ 时约 $4\text{ ms}$。若漂移不受约束（虚拟机迁移、NTP 跳变），同一租约可能被两节点同时持有，造成双主脑裂；Spanner 用 TrueTime 返回不确定区间 $[t_{earliest}, t_{latest}]$，把这种不确定性变成可计算的等待。

---
## 4. 可运行实现：Raft 选举与日志复制的单线程事件驱动模拟

下面的 Python 模拟器（Python 3.10+，无第三方依赖）用**离散时钟 + 在途消息队列**模拟 5 节点集群，覆盖任期比较、选举限制、`AppendEntries` 一致性检查、只提交当前任期条目的多数派规则，以及「网络分区后旧 Leader 未提交日志被覆盖」的经典场景。

```python
"""简化 Raft 模拟器（单线程离散事件）：选举 + 日志复制 + 多数派提交 + 分区恢复。"""
from __future__ import annotations
import random
from typing import Dict, List
random.seed(7)
HEARTBEAT, TIMEOUT = 2, (10, 20)      # 心跳间隔；随机选举超时 [T, 2T] 打散候选人


class RaftNode:
    def __init__(self, nid: int, peers: List[int]):
        self.nid, self.peers = nid, peers
        self.term, self.voted_for, self.role = 0, None, "follower"
        self.log: List[tuple] = []        # 条目 (term, command)；下标 i 对应 index = i + 1
        self.commit, self.applied = 0, {} # 已提交的最大 index；状态机 index -> 命令
        self.votes, self.next_index, self.match_index = set(), {}, {}
        self.election_deadline, self.heartbeat_at = 0, 0
        self.reset_timer(0)
    def reset_timer(self, now):
        self.election_deadline = now + random.randint(*TIMEOUT)
    def last(self) -> tuple:              # (最后一条日志的 term, index)
        return (self.log[-1][0], len(self.log)) if self.log else (0, 0)
    def majority(self) -> int:
        return (len(self.peers) + 1) // 2 + 1
    def step_down(self, term: int, now: int) -> None:
        self.term, self.role, self.voted_for = term, "follower", None
        self.reset_timer(now)
    def apply(self) -> None:              # 按序把已提交日志应用到状态机
        while self.commit > len(self.applied):
            self.applied[len(self.applied) + 1] = self.log[len(self.applied)][1]
    def append_msg(self, peer: int) -> dict:  # AppendEntries：携带 prevLog 做一致性检查
        prev = self.next_index[peer] - 1
        return {"type": "AE", "from": self.nid, "term": self.term, "prev": prev,
                "prev_term": self.log[prev - 1][0] if prev > 0 else 0,
                "entries": self.log[prev:], "leader_commit": self.commit}
    def advance_commit(self) -> None:     # 只对当前任期条目计数提交（Raft §5.4.2）
        for idx in range(len(self.log), self.commit, -1):
            if self.log[idx - 1][0] == self.term and \
                    1 + sum(self.match_index[p] >= idx for p in self.peers) >= self.majority():
                self.commit = idx
                self.apply()
                return
    def become_candidate(self, now: int) -> List[tuple]:
        self.term, self.role, self.voted_for = self.term + 1, "candidate", self.nid
        self.votes = {self.nid}
        self.reset_timer(now)
        msg = {"type": "RV", "from": self.nid, "term": self.term, "last": self.last()}
        return [(p, msg) for p in self.peers]
    def become_leader(self, now: int) -> List[tuple]:
        self.role, self.heartbeat_at = "leader", now
        self.next_index = {p: self.last()[1] + 1 for p in self.peers}
        self.match_index = {p: 0 for p in self.peers}
        return [(p, self.append_msg(p)) for p in self.peers]
    def propose(self, command: str) -> None:
        self.log.append((self.term, command))     # 仅 Leader 接受写请求
    def handle(self, m: dict, now: int) -> List[tuple]:
        t, frm = m["type"], m["from"]
        reply = lambda **kw: [(frm, {"from": self.nid, "term": self.term, **kw})]
        if m["term"] > self.term:                 # 任期比较：见到更高任期立即回退
            self.step_down(m["term"], now)
        if t == "RV":                             # RequestVote
            ok = (m["term"] == self.term and self.voted_for in (None, frm)
                  and m["last"] >= self.last())   # 选举限制：候选人日志至少一样新
            if ok:
                self.voted_for = frm
                self.reset_timer(now)
            return reply(type="RVReply", granted=ok)
        if t == "RVReply" and self.role == "candidate" and m["granted"]:
            self.votes.add(frm)
            if len(self.votes) >= self.majority():
                return self.become_leader(now)
        elif t == "AE":                           # AppendEntries
            if m["term"] < self.term:
                return reply(type="AEReply", success=False)
            self.role = "follower"
            self.reset_timer(now)
            prev = m["prev"]
            if prev > len(self.log) or (prev > 0 and self.log[prev - 1][0] != m["prev_term"]):
                return reply(type="AEReply", success=False)
            for i, e in enumerate(m["entries"]):  # 冲突处以 Leader 日志截断覆盖
                idx = prev + 1 + i
                if idx > len(self.log):
                    self.log.append(e)
                elif self.log[idx - 1] != e:
                    self.log = self.log[:idx - 1] + [e]
            if m["leader_commit"] > self.commit:
                self.commit = min(m["leader_commit"], len(self.log))
                self.apply()
            return reply(type="AEReply", success=True, match=prev + len(m["entries"]))
        elif t == "AEReply" and self.role == "leader":
            if m["success"]:
                self.match_index[frm] = max(self.match_index[frm], m["match"])
                self.next_index[frm] = self.match_index[frm] + 1
                self.advance_commit()
            else:                                 # 日志不匹配：回退 nextIndex 重试
                self.next_index[frm] = max(1, self.next_index[frm] - 1)
                return [(frm, self.append_msg(frm))]
        return []
    def tick(self, now: int) -> List[tuple]:      # Leader 心跳 / 选举超时
        if self.role == "leader" and now >= self.heartbeat_at:
            self.heartbeat_at = now + HEARTBEAT
            return [(p, self.append_msg(p)) for p in self.peers]
        if self.role != "leader" and now >= self.election_deadline:
            return self.become_candidate(now)
        return []


class Network:
    """离散时钟网络：延迟 1~2 tick，支持随机丢包与节点隔离（模拟网络分区）。"""
    def __init__(self, nodes: Dict[int, RaftNode], drop: float = 0.05):
        self.nodes, self.drop, self.now = nodes, drop, 0
        self.isolated, self.inflight = set(), []     # 被隔离节点；在途消息
    def send(self, src: int, dst: int, msg: dict) -> None:
        if src in self.isolated or dst in self.isolated or random.random() < self.drop:
            return                                   # 隔离或丢包：消息直接消失
        self.inflight.append((self.now + random.randint(1, 2), dst, msg))
    def flush(self, outgoing: List[tuple]) -> None:
        for dst, msg in outgoing:
            self.send(msg["from"], dst, msg)
    def run(self, ticks: int) -> None:
        for _ in range(ticks):
            self.now += 1
            due = [m for m in self.inflight if m[0] <= self.now]
            self.inflight = [m for m in self.inflight if m[0] > self.now]
            for _, dst, m in due:                    # 投递到期消息并回送响应
                if dst not in self.isolated and m["from"] not in self.isolated:
                    self.flush(self.nodes[dst].handle(m, self.now))
            for nid in sorted(self.nodes):           # 驱动各节点本地定时器
                self.flush(self.nodes[nid].tick(self.now))


def brief(nodes: Dict[int, RaftNode]) -> str:        # 输出 (节点:角色,任期,提交点,日志命令)
    return " | ".join(f"n{n.nid}:{n.role[0]}{n.term}/c{n.commit}{[e[1] for e in n.log]}"
                      for n in nodes.values())


nodes = {i: RaftNode(i, [j for j in range(5) if j != i]) for i in range(5)}
net = Network(nodes)
net.run(40)                                          # ① 选举 Leader
leader = next(n for n in nodes.values() if n.role == "leader")
for cmd in ["x=1", "y=2"]:                           # ② 写日志并由多数派提交
    leader.propose(cmd)
    net.run(8)
print("① 两条日志已提交   ", brief(nodes))

old, net.isolated = leader, {leader.nid}             # ③ 隔离旧 Leader（少数派）
old.propose("stale=999")                             # 少数派写入：永远无法提交
net.run(45)
new = next(n for n in nodes.values() if n.role == "leader" and n is not old)
new.propose("z=3")
net.run(8)
print(f"② 分区中 node{new.nid} 当选并提交 z=3 ", brief(nodes))

net.isolated = set()                                 # ④ 恢复后日志收敛
net.run(45)
print("③ 恢复后旧 Leader 回退，stale 被覆盖 ", brief(nodes))
```

**观察要点**：① 分区期间旧 Leader 仍自认 Leader，`stale=999` 只存在于它的本地日志且永不提交；② 多数派在更高任期选出新 Leader，`commit` 只按新任期条目计数推进；③ 恢复后旧 Leader 见到更高任期消息立即 `step_down`，因 `prevLogTerm` 不一致触发回退，最终被 Leader 截断对齐，`stale` 被丢弃——这正是 Log Matching 与 Leader Completeness 的运行时体现。

---
## 5. 教材化例题与解析

### 例题 1：判定历史是否线性一致
**题目**：寄存器 $x$ 初值为 0。P1 的 `write(x, 1)` 在 $t_1$ 发起、$t_4$ 返回；P2 的 `read(x)` 在 $t_2$ 发起、$t_3$ 返回结果 0，其中 $t_1 \lt t_2 \lt t_3 \lt t_4$。该历史是否线性一致？

<details>
<summary>Check Solution</summary>

**是线性一致的**。线性一致只要求存在合法的全序 $S$，使每个操作在「调用与返回之间」的某一点原子生效，并尊重实时序。两操作**并发重叠**（读在写返回前已结束），实时序没有要求读在写之后，因此可取顺序 `read(x) → 0` 先于 `write(x, 1)`，读返回 0 合法。反过来，若读在 $t_4$ 之后才发起却返回 0，则违反线性一致（写已完成，读必须看到 1）。

</details>

### 例题 2：Quorum 参数选择
**题目**：5 副本系统（$N=5$）要求容忍任意 2 个节点宕机，且读必须读到最新已完成的写，求 $W$ 与 $R$，并说明读延迟代价。

<details>
<summary>Check Solution</summary>

写路径容忍 2 个故障需 $W \le N-2 = 3$，读路径需 $R \le 3$；新鲜性要求 $W + R \gt 5$，故 $W = R = 3$ 是唯一同时满足两者的最小配置（多数派）。任意写读集合大小都为 3，交集至少 $3+3-5 = 1$ 个副本，配合版本号取最大者即能读到最新写；写写互斥 $3 \gt 5/2$ 同样成立。读延迟为等待 3 个副本中最慢者的时间；若想降低读延迟可改为 $W=4, R=2$，代价是写路径只能容忍 1 个故障。

</details>

### 例题 3：Raft 选举限制与图 8 提交规则
**题目**：5 节点集群中，候选人 A 的日志为 `[(1,'a')]`，候选人 B 的日志为 `[(1,'a'), (2,'b')]`。两人同时竞选，谁可能获得多数派选票？另：Leader 在任期 4 把一条 `term=2` 的旧条目复制到多数派，能否据此直接把 `commitIndex` 推进到该条目？

<details>
<summary>Check Solution</summary>

第一问：**只有 B 可能当选**。选举限制要求候选人的 $(\text{lastLogTerm}, \text{lastLogIndex})$ 不小于投票者的对应元组：A 为 $(1,1)$，B 为 $(2,2)$。持有 B 日志的节点会以 $(1,1) \lt (2,2)$ 为由拒绝 A；而 B 的日志比 A 新，包括 A 在内的节点在比较后都会投 B（且同任期只投一票）。

第二问：**不能**。Raft 只允许 Leader 对**当前任期**条目做多数派计数提交（§5.4.2）。旧任期条目必须等当前任期新条目被多数派确认时**间接**提交。否则会出现论文图 8 的反例：任期 2 的 Leader 把任期 1 的条目复制到多数派后崩溃，分区使该条目在任期 3 被截断而新 Leader 当选，已提交日志遂被覆盖，违反状态机安全性。

</details>

---
## 6. 练习库 (Exercises)

### 练习 1：向量时钟与因果序判定
**题目**：三个事件的向量时钟为 $V(a) = [2, 1, 0]$、$V(b) = [2, 3, 0]$、$V(c) = [1, 1, 4]$。判断 $a \to b$（因果先于）、$a \parallel b$（并发）、$b \parallel c$ 是否成立，并说明 $a$ 与 $b$ 若是对同一键的两次写该如何合并。

<details>
<summary>Check Solution</summary>

- $a \to b$ 成立：$[2,1,0] \le [2,3,0]$ 逐分量成立且第二分量 $1 \lt 3$，故 $V(a) \lt V(b)$，$b$ 覆盖 $a$（后者已看到前者）。
- $a \parallel b$ 不成立；而 $b \parallel c$：$V(b)=[2,3,0]$ 与 $V(c)=[1,1,4]$ 不可比（前两分量 $b$ 大、第三分量 $c$ 大），二者并发，不能凭向量时钟判断「谁更新」，必须按应用语义合并（LWW 需可信时钟、G-Counter 取和、OR-Set 取并集，或交给业务处理）。
- $a$ 与 $c$ 也不可比，同为并发。向量时钟能精确刻画因果序与并发，但**不给全序**，工程上可用 `(向量时钟, 节点 ID)` 破平局得到确定性的全序。

</details>

### 练习 2：2PC 阻塞场景与架构改造
**题目**：订单服务（协调者）调用库存与支付服务的 2PC 事务中，支付服务已投 YES 并加锁，协调者在写提交日志前宕机且长时间无法恢复。支付服务应如何处理？若业务要求「不允许无限期持锁阻塞」，如何改造？

<details>
<summary>Check Solution</summary>

支付服务处于 **in-doubt（不确定）状态**：它不知道协调者是否已向库存服务发出 commit。此时**不能单方面回滚**（库存可能已提交，造成不一致），只能持锁等待协调者恢复，这就是 2PC 的阻塞问题。恢复手段：协调者持久化事务日志，恢复后执行终止协议（依据日志决定 commit/abort）；参与者之间也可协作终止，但至少需要有一个记录决定的节点存活。若不能接受无限阻塞：改用 **Saga**（本地事务 + 补偿，最终一致、无长锁）、**TCC**（Try 预留、Confirm/Cancel、配合超时与对账兜底），或把协调者本身做成 Raft/Paxos 复制状态机，消除「写决定日志」的单点故障。

</details>

### 练习 3：Gossip 轮数与租约裕量
**题目**：(1) 4096 个节点的集群用 fanout $b=3$ 的 Gossip 传播成员变更，估算覆盖全员所需轮数；(2) Leader 租约 $T = 5\text{ s}$，最大时钟漂移 $\rho = 100\text{ ppm}$，求必须预留的安全裕量，并说明使用无漂移约束的普通 NTP 校时会有什么风险。

<details>
<summary>Check Solution</summary>

(1) 每轮知情者最多扩大 $b+1 = 4$ 倍，故轮数 $R \approx \lceil \log_{4} 4096 \rceil = 6$ 轮；每轮消息量 $O(Nb) = O(3N)$，且部分消息丢失不阻止后续扩散，具备容错性。

(2) 裕量 $\Delta \ge 2\rho T = 2 \times 10^{-4} \times 5\text{ s} = 1\text{ ms}$，即按本地时钟计量的可用租约应压缩到约 $T(1-2\rho) = 4.999\text{ s}$，并提前续约。若时钟可被 NTP 大幅校正或虚拟机暂停（clock jump），漂移界 $\rho$ 失效，持有者可能在自认「仍持有租约」时租约实际已过期，而新 Leader 已上任，造成**双主脑裂**与数据不一致；这正是 Spanner 引入 TrueTime 不确定区间与 commit-wait 的原因。

</details>
