---
title: 哈希表 (Hash Tables)
description: 散列函数的性质、开放寻址与链地址法、装载因子与均摊分析
---

# 哈希表：散列函数、冲突消解与装载因子

> **教材化导言**：哈希表把「按键查找」从 $O(\log n)$ 降到**期望 $O(1)$**，代价是放弃有序性并引入冲突。本页沿着「散列函数的性质 → 冲突消解的两条主线（链地址 / 开放寻址）→ 装载因子与 rehash 的均摊分析 → 删除陷阱与工程实现 → 安全与分布式延伸」展开，每个复杂度结论都给出推导。前置知识：概率基础（期望、指示变量）、[线性结构](./linear-structures)中的均摊分析、[树与平衡树](./trees)中的有序结构对比。

<KnowledgeCard type="info" title="核心定义">

**字典 ADT**：值域是「键 → 值」映射的集合，操作集为 `search(T,k)`、`insert(T,x)`、`delete(T,x)`，不变量是表中恰含「已插入且未删除」的键。

**哈希表**：给定哈希函数 $h: U \to \{0, \dots, m-1\}$ 与冲突消解策略，把键存入 $m$ 个槽位之一；装载因子 $\alpha = n/m$。

**冲突**：$k_1 \ne k_2$ 但 $h(k_1) = h(k_2)$。当键的全集 $|U| > m$ 时由抽屉原理冲突**不可避免**。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Definitions & Proofs)

### 1.1 从直接寻址到哈希

若键取自小整数集 $U = \{0,\dots,m-1\}$，可用**直接寻址表** $T[0..m-1]$，查找 $O(1)$。但键域常常远大于实际键数 $n$（如 64 位整数或字符串），为 $|U|$ 大小的数组不现实。哈希的做法是先用 $h$ 把键压缩到 $m = \Theta(n)$ 个槽，再处理「多键同槽」的冲突。

<KnowledgeCard type="theorem" title="命题 1.1（均匀散列假设下的期望代价）">

若每个键等概率、独立地散列到 $m$ 个槽中的任一个，则对任意 $n$ 个键、装载因子 $\alpha = n/m$：

- 链地址法：**不成功**查找期望检查 $\alpha$ 个键；**成功**查找期望 $1 + \alpha/2$ 个键；
- 开放寻址法（均匀探测）：**不成功** $\le \frac{1}{1-\alpha}$，**成功** $\le \frac{1}{\alpha}\ln\frac{1}{1-\alpha}$。

当 $\alpha$ 被限制为常数（如 $\le 0.75$）时，上述均为 $O(1)$。

</KnowledgeCard>

### 1.2 散列函数的性质与三种构造

**四条要求**：① **确定性**——同一键永远得到同一槽位，且与插入顺序、时间无关；② **均匀性**——键应等概率分布到各槽（理想的「简单均匀散列假设」：各键独立、等概率落在任一槽）；③ **计算快**——$O(1)$ 时间，通常是一次或数次乘除/位移/异或；④ **雪崩效应**——输入发生 1 bit 变化时输出应有约一半 bit 翻转（如 MurmurHash/FNV 的末尾混淆），避免相近键（连续整数、同一前缀的字符串）扎堆落入相邻槽。

**除法散列**：$h(k) = k \bmod m$。必须避免 $m$ 为 2 的幂（只用到键的低位，若键的低位模式固定则冲突集中）或含小因子（如 $m = 2^p - 1$ 在某些数据上分布差）；通常取 $m$ 为不接近 2 的幂的质数。映射到工程上就是「取模一个质数桶数」或「容量取 2 的幂时用高位混合（如 `hash & mask` 前先做扰动）」。

**乘法散列**：$h(k) = \lfloor m \,(kA \bmod 1) \rfloor$，$A = (\sqrt5 - 1)/2 \approx 0.6180339887$。它对 $m$ 的取值不敏感，$m = 2^p$ 时可用整数运算实现（取高 $p$ 位）：

$$h(k) = \bigl((k \cdot 2654435769 \bmod 2^{32}) \gg (32 - p)\bigr)$$

**全域哈希 (universal hashing)**：不固定单一哈希函数，而是从函数族 $\mathcal{H}$ 中**随机**选一个 $h$。称 $\mathcal{H}$ 是全域的，若对任意不同的 $k_1, k_2 \in U$，

$$\Pr_{h \in \mathcal{H}}\bigl[h(k_1) = h(k_2)\bigr] \le \frac{1}{m}$$

<KnowledgeCard type="theorem" title="定理 1.2（全域哈希下链地址法的期望代价）">

从全域族中任取 $h$，把 $n$ 个键插入 $m$ 槽的链地址表。对任意键 $k$（可不在表中）：

- **不成功查找**的期望检查数 $\le \alpha$；
- **成功查找**（在表内、插入顺序等概率取平均）期望 $\le 1 + \alpha/2 - \alpha/(2n)$。

**证明**：对表中每个键 $l$，令指示变量 $I_{l} = [h(k) = h(l)]$，则 $T_k = \sum_{l} I_l$ 是落在 $k$ 所在桶的键数。由全域性，$\mathbb{E}[I_l] \le 1/m$，故

$$\mathbb{E}[T_k] = \sum_{l} \mathbb{E}[I_l] \le \frac{n}{m} = \alpha$$

不成功查找要扫描整条链，期望即为 $\mathbb{E}[T_k] \le \alpha$。成功查找时分两种情况合并可得上界 $1 + \alpha/2 - \alpha/(2n)$（见例题 3 与练习 1 的推导）。$\blacksquare$

</KnowledgeCard>

### 1.3 链地址法（separate chaining）

每个槽挂一条链表（或动态数组/红黑树），散列到该槽的键都插入这条链。要点：

- $\alpha$ 可以 $> 1$（链变长而已），这是链地址法最宽容之处；
- `insert` 为 $O(1)$（头插或尾插），`delete` 在**双向链表**下为 $O(1)$（必须能 $O(1)$ 摘链，单链表删除要先找前驱，退化为 $O(\alpha)$）；
- 查找代价 = $O(1 + \alpha)$：先算哈希，再走链。

### 1.4 开放寻址法（open addressing）

所有元素都存在表内，**不用指针**：若 $h(k)$ 的槽被占，则按探测序列 $h(k, 0), h(k, 1), \dots$ 依次试探，直到找到空槽（插入）或匹配键（查找）。由此不变量：**表内槽数 $m \ge n$，即 $\alpha < 1$ 是硬约束**，否则会探测到表尾无空槽。

| 探测方式 | 探测序列 | 特性 |
| --- | --- | --- |
| 线性探测 | $h(k,i) = (h'(k) + i) \bmod m$ | 简单、局部性好；**一次聚集 (primary clustering)**：连续占用区不断长大 |
| 二次探测 | $h(k,i) = (h'(k) + c_1 i + c_2 i^2) \bmod m$ | 缓解一次聚集，但同初始槽的键探测序列相同（**二次聚集**）；需选好 $m$ 与系数 |
| 双重散列 | $h(k,i) = (h_1(k) + i\, h_2(k)) \bmod m$ | 有 $\Theta(m^2)$ 种探测序列，表现最接近理想均匀探测；要求 $h_2(k)$ 与 $m$ 互质（$m$ 取质数，$h_2(k) \in [1, m-1]$） |

**聚集的量化**：线性探测在不成功查找时平均探测次数约为 $\frac{1}{2}\bigl(1 + \frac{1}{(1-\alpha)^2}\bigr)$，而均匀探测只需 $\frac{1}{1-\alpha}$。$\alpha = 0.9$ 时前者约 50.5、后者仅 10，差距完全来自聚集——这就是「线性探测必须把 $\alpha$ 压到 0.5~0.7 以下」的原因。

**两个现代变体（一句话）**：

- **Robin Hood 哈希**：插入时若「新元素的探测距离」小于被占槽元素的探测距离，就把二者交换并继续带更远的元素寻找空位——用均匀化探测长度换来更小的方差与更短的查找链；
- **布谷鸟哈希 (cuckoo hashing)**：两个哈希函数 + 两个表，键只能放在它的两个候选位置之一；插入时若两处都被占就「踢出」其中之一重新安置（沿增广路游走）。查找**最坏** $O(1)$（只查两个位置），插入摊还 $O(1)$，经典实现要求 $\alpha \lesssim 0.5$。

### 1.5 装载因子、rehash 与均摊分析

$\alpha = n/m$ 是哈希表唯一的总量参数：

- **链地址法**：$\alpha$ 是平均链长，$O(1+\alpha)$；
- **开放寻址**：$\alpha$ 直接出现在 $1/(1-\alpha)$ 的分母里，必须远小于 1。

当 $\alpha$ 超过阈值（链地址常取 $0.75 \sim 1.0$，开放寻址常取 $0.5 \sim 0.75$）时，分配更大的表（通常容量翻倍）并逐键**重插**（rehash，不能整块拷贝，因为新槽位由新的模数决定）。

**均摊分析**：rehash 代价为 $O(n + m)$。用与动态数组相同的势能法：取势函数 $\Phi = 2n - m$（$m$ 为当前容量，不变式 $n \le m$ 保证 $\Phi$ 可取非负版本），在没有 rehash 的插入中实际代价 $O(1)$ 而 $\Delta \Phi = O(1)$；在触发翻倍的那一次插入中实际代价 $O(n)$、$\Delta\Phi = -O(n)$，两者抵消。因此**插入均摊 $O(1)$**，与动态数组 `append` 的证明同构。

**渐进式 rehash（Redis 双表）**：一次性迁移大表会长时间阻塞服务。Redis 同时维护旧表 `ht[0]`、新表 `ht[1]` 与游标 `rehashidx`：每次增删查都**顺带**把旧表的一个桶迁到新表，全部搬完再释放旧表；迁移期间查找同时查两表、插入只写新表。这把 $O(n)$ 的搬迁摊进后续每次操作，是增量式均摊的经典工程落地。

**收缩也要防抖动**：若在 $\alpha$ 刚过阈值就扩张、刚回落到阈值就收缩，会引起连续的 rehash 抖动；正确做法是**滞回**——扩张阈值取 $\beta$，收缩阈值取 $\beta/2$。

### 1.6 删除标记 (tombstone) 与失效

开放寻址的删除**不能把槽直接置空**：查找沿探测序列前进，一旦遇到空槽就判定「键不存在」；若空洞切断了探测链，链后的键将永远找不到。标准解法是**墓碑标记**：

- 每个槽三态：`EMPTY`、`DELETED`（墓碑）、`OCCUPIED`；
- `find` 遇到 `DELETED` 继续探测，只有遇到 `EMPTY` 才停止并判定不存在；
- `insert` 可复用第一个遇到的 `DELETED` 槽，但**不能**在此结束探测（否则会插入重复键），因此要记住第一个墓碑并继续走到 `EMPTY` 或匹配键；
- `delete` 把槽改为 `DELETED`。

**退化与失效**：墓碑会不断累积，使查找路径变长，最终整个表「看起来很满」；工程上在墓碑数超过阈值时**重新散列**清理。替代方案是 backward-shift deletion（删除后把后续可前移的元素逐个回填），代价是逻辑复杂、可能搬移较长一段。无论哪种策略，**rehash 都会使指向槽位的迭代器/指针失效**——Python 在迭代 `dict` 时插入会抛出 `RuntimeError: dictionary changed size during iteration`，C++ `unordered_map` 的 rehash 会使所有迭代器失效，都是这条规律的直接后果。

### 1.7 工业实现样本

- **Python `dict`（紧凑表）**：由两部分组成——稀疏索引数组 `dk_indices`（大小为 $2^k$，每项只存 1/2/4 字节的条目下标，$-1$ 表示空）与紧凑条目数组 `dk_entries`（每项 `{hash, key, value}`，按插入顺序连续存放）。查找时先在索引数组里按扰动探测序列找到条目下标（`i = (5*i + 1 + perturb) & mask; perturb >>= 5`），再访问 `entries[i]`。收益：条目连续存储、**缓存友好**，并且自然保留**插入顺序**（Python 3.7+ 的语义保证），删除用 dummy 标记维持顺序。
- **Java `HashMap`**：链地址法，默认初始容量 16、装载因子 0.75；当某个桶的链表长度达到 8 且表容量 $\ge 64$ 时，该桶**树化为红黑树**（`TREEIFY_THRESHOLD = 8`、`MIN_TREEIFY_CAPACITY = 64`），从而把极端冲突下的单桶查找从 $O(n)$ 压到 $O(\log n)$；JDK 8 起链表插入由头插改为尾插，避免并发扩容时出现环。
- **LRU 缓存 = 哈希表 + 双向链表**：哈希表提供「按键定位节点」的 $O(1)$，双向链表提供「已知节点即 $O(1)$ 摘链 / 插头」的 $O(1)$，两者缺一不可（组合细节见 [线性结构](./linear-structures) 的 2.4 节）。

### 1.8 哈希与安全：碰撞攻击与随机化种子

若哈希函数公开且确定（如 Java `String.hashCode` 的 $h = 31h + c$、旧版 Perl/PHP 的字符串哈希），攻击者可以**离线构造**大量哈希值相同的键，使每个操作退化为 $O(n)$，从而用很少的请求打满服务器 CPU——这就是 **HashDoS / 哈希碰撞攻击**（2011 年多个 Web 框架与语言运行时的公开演示曾批量击中此弱点）。

**防御层次**：

1. **带密钥的哈希 + 随机种子**：每次进程启动生成随机种子参与哈希（Python 默认开启 `PYTHONHASHSEED` 随机化，使用 SipHash-1-3；Rust 的 `HashMap` 默认 SipHash-1-3 + 随机种子），使攻击者无法离线构造碰撞；
2. **结构兜底**：Java 8 的树化、平衡结构退路；
3. **输入限额**：限制单请求参数个数（如 PHP `max_input_vars`）。

**C++ 特别注意**：`std::unordered_map` 默认用 `std::hash`，无随机盐，且标准未规定实现（通常链地址法、不树化），面向公网输入时需自行加随机种子的自定义 hasher。

### 1.9 布隆过滤器（概率型集合）

$m$ 位的位数组 + $k$ 个独立哈希函数：插入时把 $h_1(x),\dots,h_k(x)$ 对应的 $k$ 个位置 1；查询时任一位置为 0 则**一定不存在**，全为 1 则「可能存在」。它只有**假阳性、没有假阴性**，标准版也不支持删除（计数版用计数器替代位）。插入 $n$ 个元素后某位仍为 0 的概率为 $(1-1/m)^{kn} \approx e^{-kn/m}$，故误判率

$$p \approx \left(1 - e^{-kn/m}\right)^{k}$$

对 $k$ 求导令其为零得**最优哈希个数** $k^{*} = \frac{m}{n}\ln 2 \approx 0.693\,\frac{m}{n}$，此时 $p^{*} \approx 0.6185^{m/n}$：误判率只由「每元素分到的位数 $m/n$」决定（$m/n = 10$ 时约 $0.8\%$，$m/n = 14.4$ 时约 $0.1\%$）。

### 1.10 一致性哈希（与分布式的衔接，仅概述）

普通取模 $h(k) \bmod N$ 在节点数 $N$ 变化时几乎所有键都要迁移。**一致性哈希**把哈希值域看成环（如 $[0, 2^{32})$）：

- 服务器与键都映射到环上，键归属**顺时针方向第一个服务器**；新增 / 删除一台服务器时只有落在该服务器前一段弧上的键需要迁移，**期望迁移比例约为 $1/N$**（其余键仍归原服务器）；为均衡负载，每个物理节点放多个**虚拟节点**（虚拟副本）到环上，使键的分布更均匀。

它是分布式缓存、分片存储（Dynamo / Cassandra）与负载均衡的常用基础；代价是牺牲了「区间查询」并引入一致性实现复杂度。

### 1.11 哈希 vs 有序结构

| 能力 | 哈希表 | 平衡树（红黑树 / AVL / B+ 树） |
| --- | --- | --- |
| 单键查找 / 插入 / 删除 | 期望 $O(1)$，**最坏 $O(n)$** | 最坏 $O(\log n)$ |
| 范围查询 $[l, r]$ | 不支持（需全表扫描 $O(m)$） | $O(\log n + k)$ |
| 最小/最大、前驱/后继 | 不支持 | $O(\log n)$ |
| 有序遍历 | 无序（Python 3.7+ 仅保证插入序） | 中序遍历 $O(n)$ 有序 |
| 最坏情况保证 | 依赖哈希质量，靠随机化兜底 | 由结构不变量保证 |
| 典型场景 | 去重、计数、缓存、索引到对象 | 排序、排名、区间查询、数据库索引 |

---

## 2. 数据结构布局、操作与复杂度分析

### 2.1 操作复杂度总表

| 实现 | 查找（平均） | 查找（最坏） | 插入（平均） | 删除 | 允许 $\alpha$ | 空间 |
| --- | --- | --- | --- | --- | --- | --- |
| 链地址法 | $O(1+\alpha)$（期望） | $O(n)$ | $O(1)$（期望） | $O(1+\alpha)$，双向链 $O(1)$ | $> 1$ 也可 | 桶数组 + $n$ 个节点（含指针） |
| 线性探测 | $O(1)$（$\alpha$ 有界） | $O(n)$ | $O(1)$（期望） | 需墓碑标记 | $< 1$（工程 $\le 0.7$） | 纯数组，无指针 |
| 二次探测 / 双重散列 | $O(1)$（$\alpha$ 有界） | $O(n)$ | $O(1)$（期望） | 需墓碑标记 | $< 1$（工程 $\le 0.7$） | 纯数组，无指针 |
| Robin Hood / 布谷鸟 | 布谷鸟**最坏 $O(1)$** | — | $O(1)$ 摊还 | 布谷鸟需回迁 | 布谷鸟 $\lesssim 0.5$ | 纯数组（布谷鸟为两表） |
| 树化桶（Java 8） | $O(1)$ | $O(\log n)$（单桶） | $O(1)$ | $O(\log n)$ | $0.75$ 触发扩容 | 链表 + 红黑树节点 |

### 2.2 期望查找长度数值表（成功 / 不成功）

| $\alpha$ | 链地址（成功 $\approx 1+\alpha/2$） | 链地址（不成功 $\approx \alpha$） | 均匀开放寻址（成功 $\frac{1}{\alpha}\ln\frac{1}{1-\alpha}$） | 均匀开放寻址（不成功 $\frac{1}{1-\alpha}$） | 线性探测（成功 $\approx \frac12(1+\frac{1}{1-\alpha})$） | 线性探测（不成功 $\approx \frac12(1+\frac{1}{(1-\alpha)^2})$） |
| --- | --- | --- | --- | --- | --- | --- |
| 0.25 | 1.13 | 0.25 | 1.15 | 1.33 | 1.17 | 1.39 |
| 0.50 | 1.25 | 0.50 | 1.39 | 2.00 | 1.50 | 2.50 |
| 0.75 | 1.38 | 0.75 | 1.85 | 4.00 | 2.50 | 8.50 |
| 0.90 | 1.45 | 0.90 | 2.56 | 10.0 | 5.50 | 50.5 |

读表要点：**链地址法对 $\alpha$ 的敏感度最低**；开放寻址在 $\alpha \to 1$ 时按 $(1-\alpha)^{-1}$ 或 $(1-\alpha)^{-2}$ 发散，因此必须留出 $\ge 25\%$ 的空槽。

### 2.3 内存布局与缓存行为

- **链地址法**：桶数组存指针，节点分散在堆上，逐链遍历是「指针追逐」；优势是删除简单、$\alpha$ 可大于 1、节点数只与 $n$ 成正比。
- **开放寻址法**：整张表是一块连续数组，探测是顺序内存访问，**缓存行利用率高**（一次缓存行可覆盖多个后续探测）；代价是需要空槽与墓碑，且元素较大时搬移成本高（存储键值指针而非值本身可缓解）。
- **紧凑表（Python dict 式）**：稀疏索引数组（小整数项）与紧凑条目数组分离，既保留开放寻址的查找逻辑，又让「条目本体」连续存放、按插入顺序排列，是兼顾缓存与语义的折中。

### 2.4 rehash 的成本账

一次 rehash 为 $O(n + m)$（需重算每个键的槽位并重插，不能块拷贝），容量翻倍后按 1.5 节势能法**均摊到每次插入为 $O(1)$**；代价是**所有迭代器失效**（Python 迭代 dict 时插入抛 `RuntimeError`，C++ `unordered_map` 迭代器全部失效），且收缩阈值须取扩张阈值的一半以防抖动。

---

## 3. 代码实现 (Implementation)

下面是一份完整可运行的**双实现**：开放寻址哈希表（线性探测 + 墓碑标记 + 倍容 rehash）与布隆过滤器（$k$ 个哈希位置，统计实测假阳性率）。

```cpp
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

// ---------- (1) 开放寻址哈希表：线性探测 + 墓碑标记 + 倍容 rehash ----------
class OpenAddrMap {
    enum State : uint8_t { EMPTY, DELETED, OCCUPIED };
    struct Slot { int key = 0, val = 0; State st = EMPTY; };
public:
    explicit OpenAddrMap(std::size_t cap = 8) : slots_(cap) {}

    bool contains(int key) const {
        for (std::size_t step = 0, i = hash(key); step < slots_.size(); ++step, i = (i + 1) % slots_.size()) {
            const Slot& s = slots_[i];
            if (s.st == EMPTY) return false;              // 遇空槽才停：墓碑必须继续探测
            if (s.st == OCCUPIED && s.key == key) return true;
        }
        return false;
    }

    void put(int key, int val) {
        if ((size_ + 1) * 4 > slots_.size() * 3) rehash();          // 装载因子 > 0.75 先扩容
        std::size_t tomb = slots_.size();
        for (std::size_t step = 0, i = hash(key); step < slots_.size(); ++step, i = (i + 1) % slots_.size()) {
            Slot& s = slots_[i];
            if (s.st == OCCUPIED && s.key == key) { s.val = val; return; }     // 覆盖已有键
            if (s.st == DELETED && tomb == slots_.size()) tomb = i;            // 记住首个墓碑
            if (s.st == EMPTY) {                                               // 确认键不存在
                slots_[tomb == slots_.size() ? i : tomb] = Slot{key, val, OCCUPIED};
                ++size_;
                return;
            }
        }
    }

    bool erase(int key) {
        for (std::size_t step = 0, i = hash(key); step < slots_.size(); ++step, i = (i + 1) % slots_.size()) {
            Slot& s = slots_[i];
            if (s.st == EMPTY) return false;
            if (s.st == OCCUPIED && s.key == key) { s.st = DELETED; --size_; return true; }  // 只打墓碑
        }
        return false;
    }
    std::size_t size() const { return size_; }
    std::size_t capacity() const { return slots_.size(); }

private:
    std::size_t hash(int key) const { return std::hash<int>{}(key) & (slots_.size() - 1); }  // 容量恒为 2 的幂

    void rehash() {
        std::vector<Slot> old = std::move(slots_);
        slots_.assign(old.size() * 2, Slot{});                // 容量翻倍，顺带清空墓碑
        size_ = 0;
        for (const Slot& s : old)
            if (s.st == OCCUPIED) put(s.key, s.val);          // 逐个键重插，不能块拷贝
    }

    std::vector<Slot> slots_;
    std::size_t size_ = 0;
};

// ---------- (2) 布隆过滤器：k 个哈希位置，只有假阳性、没有假阴性 ----------
class BloomFilter {
public:
    BloomFilter(std::size_t bits, int k) : bits_(bits), k_(k), word_((bits + 63) / 64, 0) {}

    void add(const std::string& s) {
        auto [h1, h2] = seeds(s);
        for (int i = 0; i < k_; ++i) set((h1 + i * h2) % bits_);
    }
    bool maybe_contains(const std::string& s) const {
        auto [h1, h2] = seeds(s);
        for (int i = 0; i < k_; ++i)
            if (!test((h1 + i * h2) % bits_)) return false;   // 任一位为 0：一定不存在
        return true;                                          // 全为 1：可能存在（假阳性）
    }

private:
    static uint64_t mix(uint64_t x) {                     // splitmix64 混淆：保证雪崩效应
        x += 0x9E3779B97F4A7C15ULL;
        x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9ULL;
        x = (x ^ (x >> 27)) * 0x94D049BB133111EBULL;
        return x ^ (x >> 31);
    }
    std::pair<uint64_t, uint64_t> seeds(const std::string& s) const {
        uint64_t h = mix(std::hash<std::string>{}(s));
        return {h, mix(h + 0x9E3779B97F4A7C15ULL)};       // 两个独立种子派生 k 个位置
    }
    void set(std::size_t i) { word_[i >> 6] |= 1ULL << (i & 63); }
    bool test(std::size_t i) const { return (word_[i >> 6] >> (i & 63)) & 1ULL; }

    std::size_t bits_;
    int k_;
    std::vector<uint64_t> word_;
};

int main() {
    OpenAddrMap m;                                   // 开放寻址：阈值 α = 0.75
    for (int i = 0; i < 1000; ++i) m.put(i, i * i);  // 触发多次 rehash
    assert(m.contains(500) && m.size() == 1000);
    assert(m.erase(500) && !m.contains(500) && m.size() == 999);
    m.put(500, -1);                                  // 墓碑被复用，键重新插入成功
    assert(m.contains(500) && m.size() == 1000);

    BloomFilter bf(1 << 12, 3);                      // m = 4096 位、k = 3 个哈希函数
    for (int i = 0; i < 100; ++i) bf.add("key-" + std::to_string(i));
    assert(bf.maybe_contains("key-42"));             // 无假阴性：一定判存在
    int fp = 0;                                      // 1000 次「查不存在的键」统计假阳性
    for (int i = 0; i < 1000; ++i) fp += bf.maybe_contains("miss-" + std::to_string(i));
    assert(fp < 50);                                 // 理论 p ≈ (1 - e^{-300/4096})^3 ≈ 0.04%
    std::cout << "size=" << m.size() << ", capacity=" << m.capacity()
              << ", fps=" << fp << "/1000\n";
    return 0;
}
```

编译运行：`g++ -std=c++17 -O2 -Wall -Wextra hash.cpp -o hash && ./hash`

---

## 4. 教材化例题与解析

### 例题 1：开放寻址的删除陷阱

**题目**：容量 8 的开环线性探测表，依次插入三个键，其初始槽分别为 $h(a)=2$、$h(b)=2$、$h(c)=3$。若直接删除 $b$（把槽置空），随后查找 $c$ 会发生什么？给出修复方案。

<details>
<summary>Check Solution</summary>

插入过程：$a \to$ 槽 2；$b$ 探测 2 已占 → 槽 3；$c$ 探测 3 已占 → 槽 4，表为 `[_,_,a,b,c,_,_,_]`。**错误删除**：把槽 3 置空后表为 `[_,_,a,_,c,_,_,_]`，查找 $c$ 从 $h(c)=3$ 开始，**槽 3 为空**，按「遇空即不存在」立刻判定 $c$ 不在表中——**漏查**。

**正确做法（墓碑标记）**：删除 $b$ 时把槽 3 置为 `DELETED`，查找 $c$ 探测到 3 得 `DELETED` 后**继续探测**到 4 命中。相应地：`find` 只在遇到 `EMPTY` 时判定不存在；`insert` 必须继续探测到 `EMPTY` 才确认键不存在，并记住途中第一个 `DELETED` 供复用（否则会插入重复键）；墓碑超过阈值时对整个表 rehash 清理，否则探测长度持续恶化。

</details>

### 例题 2：构造字符串哈希冲突

**题目**：Java 风格的多项式哈希 $h(s) = \sum c_i \cdot 31^{L-1-i} \bmod 2^{32}$（逐字符 $h = 31h + c$）。构造两个不同字符串使它们哈希相同，并说明如何让此类构造变得困难。

<details>
<summary>Check Solution</summary>

取 ASCII：`'A' = 65`、`'B' = 66`、`'a' = 97`。计算：

$$h(\text{"Aa"}) = 65 \times 31 + 97 = 2015 + 97 = 2112$$

$$h(\text{"BB"}) = 66 \times 31 + 66 = 2046 + 66 = 2112$$

故 `"Aa"` 与 `"BB"` 冲突。**一般化**：两个长度为 2 的串 $(c_1, c_2)$ 与 $(c_1+1, c_2-31)$ 的哈希相同（因为 $31(c_1+1) + (c_2-31) = 31c_1 + c_2$），只要字符仍在合法范围内即可批量构造冲突；对模 $2^{32}$ 的情形还可构造长串在溢出点对齐的碰撞。把这类构造扩展到 $n$ 个键即可制造**哈希碰撞攻击**：所有键落进同一桶，单次操作 $O(n)$。

**防御**：使用**带密钥的随机化哈希**（SipHash 等，密钥每次进程启动随机生成），使攻击者无法离线计算碰撞；Java 8 另加「单桶树化为红黑树」作为结构兜底；对公网服务还应限制单请求参数数量。

</details>

### 例题 3：全域哈希下成功查找的期望

**题目**：基于定理 1.2 的指示变量法，推导链地址法成功查找的期望检查次数 $1 + \alpha/2 - \alpha/(2n)$，并解释当 $\alpha$ 为常数时为何是 $O(1)$。

<details>
<summary>Check Solution</summary>

设 $n$ 个键等概率地作为查找目标。对第 $i$ 个被插入的键 $k_i$，在它之前已插入 $i-1$ 个键；每个已插入键与 $k_i$ 同桶的概率 $\le 1/m$，由指示变量线性性

$$\mathbb{E}[\text{检查数} \mid k_i] \le 1 + \frac{i-1}{m}$$

其中 1 是检查 $k_i$ 本身。对所有 $i$ 取平均：

$$\mathbb{E}[\text{检查数}] \le \frac{1}{n}\sum_{i=1}^{n}\left(1 + \frac{i-1}{m}\right) = 1 + \frac{1}{nm}\cdot\frac{n(n-1)}{2} = 1 + \frac{\alpha(n-1)}{2n} = 1 + \frac{\alpha}{2} - \frac{\alpha}{2n}$$

当 $\alpha \le c$（常数）时上界为 $1 + c/2 = O(1)$，与 $n$ 无关；这正是「哈希表期望 $O(1)$」的严格来源，其中**随机化来源是「$h$ 从全域族中随机选」**而非对输入分布的假设。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：链地址法平均查找长度

**题目**：设装载因子 $\alpha = n/m$。分别在「不成功查找」与「成功查找」两种情形下，写出平均查找长度 (ASL) 的表达式并说明各自含义。

<details>
<summary>Check Solution</summary>

- **不成功查找**：目标键不在表中，需把所在桶的整条链比较完；表中 $n$ 个键每个与目标同桶的概率为 $1/m$，期望比较数 $= n/m = \alpha$。
- **成功查找**：目标在表中，需比较「它自己 + 排在它前面的同桶键」，等概率取目标并取平均得 $1 + \frac{\alpha}{2} - \frac{\alpha}{2n} \approx 1 + \frac{\alpha}{2}$。

两式都表明：ASL 只依赖于**装载因子**而非 $n$ 本身。这就是哈希表能把 $O(1)$ 保持到任意规模的根本原因；也说明扩容阈值应当直接以 $\alpha$ 而非「元素个数」来设定。

</details>

### 练习 2：线性探测 vs 双重散列的选择

**题目**：$\alpha = 0.75$ 时线性探测与均匀探测的不成功查找期望分别是多少？若业务是「写一次读很多次、每次查找都可能失败（布隆过滤器式的判存在）」，应如何调整参数与策略？

<details>
<summary>Check Solution</summary>

由 2.2 表：线性探测不成功 $\approx \frac12(1 + 1/(0.25)^2) = 8.5$，均匀探测 $= 1/(0.25) = 4$，相差约 2 倍；$\alpha = 0.9$ 时差距扩大到 50.5 vs 10。根因是线性探测的**一次聚集**：连续占用块越长，后续插入越容易落入块中继续拉长块。

**调整策略**：① 把扩容阈值调到 $0.5 \sim 0.6$（用空间换探测次数，对读多写少场景收益高）；② 改用双重散列或布谷鸟哈希以压低期望与最坏探测数；③ 失败查找多时可考虑专用结构（布隆过滤器 / 位图）或把「判定存在」与「取值」拆成两级结构；④ 若删除频繁，注意墓碑累积，及时 rehash 清理。

</details>

### 练习 3：证明一致性哈希的迁移比例

**题目**：$N$ 台服务器按一致性哈希排在环上（假设均衡放置）。新增一台服务器后，期望有多少比例的键需要迁移？与取模 $h(k) \bmod N$ 方案对比。

<details>
<summary>Check Solution</summary>

**一致性哈希**：新节点在环上占据一段位置，只有落在「该节点到其逆时针方向前一个节点」这段弧内的键会改为归属新节点，其余键仍属于原来的顺时针第一个节点。环上 $N+1$ 个节点把环分成 $N+1$ 段，随机落位的新节点期望占据 $1/(N+1)$ 的弧长，故**期望迁移比例为 $1/(N+1)$**（迁移的键数期望为 $n/(N+1)$）。

**取模方案**：键的归属为 $h(k) \bmod N$，当 $N \to N+1$ 时几乎所有键的目标槽位都改变——迁移比例约为 $N/(N+1) \to 1$（几乎全量重排）。

**代价与补充**：一致性哈希牺牲了简单性与均匀性，需用**虚拟节点**改善负载均衡（每个物理节点映射到环上多个位置，权重按虚拟节点数分配），并处理节点扩缩容期间的读写一致性问题。

</details>

> **本页收束**：哈希表的三个核心问题对应三组公式——**散列质量**（全域哈希给出 $\Pr[\text{碰撞}] \le 1/m$）、**冲突消解**（链地址 $1+\alpha/2$ / $\alpha$，开放寻址 $\frac{1}{1-\alpha}$）、**装载因子**（$\alpha$ 常数 ⇒ $O(1)$，rehash 靠势能法摊还为 $O(1)$）。代价是失去有序性：需要范围查询与最坏保证时，正确答案是 [树与平衡树](./trees)，而不是更快的哈希。
