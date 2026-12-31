---
title: C++ 内存模型与并发 (Memory Model & Concurrency)
description: happens-before 关系、std::atomic 与内存序、互斥量与条件变量、无锁编程与 ABA 问题
---

# C++ 内存模型与并发：从 happens-before 到无锁编程

> **教材化导言**：C++11 首次把**内存模型**写入语言标准，为多线程程序提供了可移植的语义基石。它定义了什么操作「在什么之前发生」、什么样的并发访问构成**数据竞争**，以及如何用原子操作与内存序精确控制可见性与顺序。本页从偏序关系 `happens-before` 出发，系统讲解内存序（relaxed / acquire / release / seq_cst）、互斥量与条件变量、`std::thread` / `jthread` / `async`，并深入无锁编程的 ABA 问题与 false sharing。掌握本页后，你能写出正确且高效的多线程代码，并用形式化语言论证其正确性。

<KnowledgeCard type="info" title="核心定义">

**内存模型 (Memory Model)**：规定多线程程序中共享内存读写**可见性**与**顺序**的语言级契约。

**sequenced-before**：单线程内，若操作 $A$ 在源码中先于 $B$（含同一表达式的求值顺序），则 $A$ 在 $B$ 之前发生。

**happens-before**：跨线程的偏序关系，$A \to B$ 表示 $A$ 的效果对 $B$ 可见。它是判断程序是否良构的依据。

**数据竞争 (Data Race)**：两个线程对**同一内存位置**进行**并发**访问，其中**至少一个为写**且**没有 happens-before 关系**。存在数据竞争的程序行为未定义。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 顺序关系链

内存模型定义了几组偏序关系：

- **sequenced-before**：同一线程内的顺序（程序顺序）。
- **synchronizes-with**：由原子操作的同步建立，例如一次 `release` 写与读取到该值的 `acquire` 读之间同步。
- **happens-before**：`sequenced-before` 与 `synchronizes-with` 的**传递闭包**。

**定理 (数据竞争 ⇒ 未定义)**：若程序中存在数据竞争，则其行为未定义；反之，若所有并发访问都通过同步建立了 happens-before 顺序（或均为原子操作），则程序良构。

### 1.2 内存序语义

`std::atomic` 提供六种内存序，其强度递增：

| 内存序 | 语义 | 典型用途 |
| --- | --- | --- |
| `relaxed` | 仅保证原子性与单变量修改顺序，不建立跨线程顺序 | 计数器 |
| `acquire` | 读操作：后续读写不可重排到其前 | 获取锁 / 读标志 |
| `release` | 写操作：之前的读写不可重排到其后 | 释放锁 / 写标志 |
| `acq_rel` | 兼具 acquire 与 release（用于读改写） | 引用计数 |
| `seq_cst` | 建立全局单一总序，默认且最强 | 需要全局一致顺序 |

**release/acquire 配对**：若写线程以 `release` 写 `x = 1`，读线程以 `acquire` 读到 `x == 1`，则写线程在 `release` **之前**的所有写操作，对读线程在 `acquire` **之后**的读操作可见。这就是「发布—订阅」语义。

### 1.3 seq_cst 的代价与作用

`seq_cst` 在所有原子操作上维持**单一全局顺序**，是最直观也最昂贵的选项。它可防止「Dekker 式」重排问题（两个线程各自先写标志再读对方标志，可能同时读到 0）。若不需要全局一致，可用 `acq_rel` 换取性能。

$$
\text{强度}: \quad \text{relaxed} \prec \text{acquire} / \text{release} \prec \text{acq\_rel} \prec \text{seq\_cst}
$$

<KnowledgeCard type="theorem" title="happens-before 的传递性">

若 $A \xrightarrow{hb} B$ 且 $B \xrightarrow{hb} C$，则 $A \xrightarrow{hb} C$。正是这种传递性，使得「线程 A 写数据 → release 写标志 → 线程 B acquire 读标志 → 读数据」这条链上，数据的写对读可见。

</KnowledgeCard>

---

## 2. 机制与硬件分析 (Hardware & Mechanism)

### 2.1 缓存一致性与内存屏障

现代多核 CPU 采用 **MESI 协议**维护缓存一致性，但**存储缓冲 (Store Buffer)** 与**失效队列 (Invalidate Queue)** 会导致写操作对其它核的可见存在延迟与乱序。内存序本质上是编译器与 CPU 的**屏障指令**：

- `acquire` → 读屏障（LoadLoad / LoadStore）。
- `release` → 写屏障（StoreStore / StoreLoad）。
- `seq_cst` → 全屏障（如 x86 的 `mfence`）。

在 x86（强内存模型 TSO）上，多数 `acquire` / `release` 编译为空指令，但在 ARM / Power（弱内存模型）上会生成真实屏障指令——因此跨架构代码必须依赖标准内存序而非「碰巧能跑」。

### 2.2 False Sharing（伪共享）

**定义**：两个线程分别频繁写**同一个缓存行（通常 64 字节）内**的**不同**变量，导致缓存行在两个核间反复失效 / 同步，性能急剧下降。

$$\text{无效同步次数} \propto \text{写频率} \times \frac{1}{\text{缓存行大小}}$$

**修复**：用 `alignas(64)` 将热点变量隔离到不同缓存行：

```cpp
struct alignas(64) PaddedCounter { std::atomic<long> value{0}; char pad[64]; };
```

### 2.3 无锁编程与 ABA 问题

**无锁 (lock-free)**：至少有一个线程能持续推进，不依赖互斥锁。常用 **CAS（compare-and-swap）** 实现。

**ABA 问题**：线程 1 读取共享变量值 `A`，拟用 CAS 将其改成 `C`；在此之前线程 2 把 `A` 改成 `B` 又改回 `A`。此时线程 1 的 CAS **误以为值未被改动**而成功，导致状态损坏。

**修复**：使用**带版本号的指针**（`tagged pointer`，如 128 位 CAS）或 `std::atomic<std::shared_ptr<T>>`（C++20）配以引用计数。

<KnowledgeCard type="warning" title="无锁不等于更快">

无锁结构在**低竞争**下才可能更快；高竞争下 CAS 失败重试会浪费大量 CPU，且实现复杂、易错。绝大多数场景应优先使用 `std::mutex` 与标准库设施，仅在**经测量**确认瓶颈后才谨慎引入无锁方案。

</KnowledgeCard>

---

## 3. 代码实现 (Implementation)

下面演示 `std::thread` + 条件变量实现的线程安全队列，以及一个基于内存序的自旋锁：

```cpp
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <thread>
#include <vector>

// 1) 线程安全队列：互斥量 + 条件变量（经典生产者-消费者）
template <class T>
class BlockingQueue {
public:
    void push(T value) {
        {
            std::lock_guard<std::mutex> lk(mtx_);
            q_.push(std::move(value));
        }
        cv_.notify_one();                 // 唤醒一个等待者
    }

    T pop() {
        std::unique_lock<std::mutex> lk(mtx_);
        cv_.wait(lk, [this] { return !q_.empty(); });  // 条件谓词防虚假唤醒
        T v = std::move(q_.front());
        q_.pop();
        return v;
    }

private:
    std::mutex mtx_;
    std::condition_variable cv_;
    std::queue<T> q_;
};

// 2) 基于 acquire/release 的自旋锁
class SpinLock {
public:
    void lock() {
        while (flag_.exchange(true, std::memory_order_acquire)) {
            // 自旋等待（可加 pause / yield 降低功耗）
        }
    }
    void unlock() { flag_.store(false, std::memory_order_release); }
private:
    std::atomic<bool> flag_{false};
};

int main() {
    BlockingQueue<int> bq;

    // 生产者：放入 0..9
    std::thread producer([&] {
        for (int i = 0; i < 10; ++i) bq.push(i);
    });
    // 消费者：取出并求和
    std::atomic<int> total{0};
    std::thread consumer([&] {
        for (int i = 0; i < 10; ++i) total.fetch_add(bq.pop(), std::memory_order_relaxed);
    });

    producer.join();
    consumer.join();
    std::cout << "total = " << total.load() << '\n';  // 45

    // 自旋锁演示：保护共享计数器
    int counter = 0;
    SpinLock sl;
    std::vector<std::thread> workers;
    for (int t = 0; t < 4; ++t) {
        workers.emplace_back([&] {
            for (int i = 0; i < 10000; ++i) {
                std::lock_guard<SpinLock> lk(sl);
                ++counter;
            }
        });
    }
    for (auto& w : workers) w.join();
    std::cout << "counter = " << counter << '\n';   // 40000
    return 0;
}
```

<KnowledgeCard type="code" title="并发要点">

- **条件变量必须配谓词**：`cv_.wait(lk, pred)` 防止**虚假唤醒 (spurious wakeup)** 与丢失唤醒。
- **acq_rel 配对的自旋锁**：`exchange(acquire)` 获取、`store(release)` 释放，保证临界区内的写对下一个持有者可见。
- **优先标准库**：`std::jthread`(C++20) 会在析构时自动 `join` 并支持协作式停止，比裸 `std::thread` 更安全。
- **避免无谓共享**：把只读数据设为 `const`，用 `alignas` 隔离热点计数，减少缓存争用。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：论证 release/acquire 的可见性

**题目**：下面的读线程能否保证看到 `data == 42`？

```cpp
// 线程 1
data = 42;                                  // 普通写
ready.store(true, std::memory_order_release);
// 线程 2
while (!ready.load(std::memory_order_acquire)) {}
assert(data == 42);
```

<details>
<summary>Check Solution</summary>

**能保证**。分析 happens-before 链：

1. `data = 42` **sequenced-before** `ready.store(release)`（线程 1 程序顺序）。
2. 线程 2 的 `ready.load(acquire)` 读到线程 1 写入的值，二者 **synchronizes-with**。
3. `synchronizes-with` 与 `sequenced-before` 组合成 **happens-before**：`data = 42` → `data` 的读。

因此 `assert(data == 42)` 成立。关键是 `release` 保证其**之前**的普通写不会重排到其后，`acquire` 保证其**之后**的读不会重排到其前，从而建立跨线程的可见性与顺序。

若把 `release` / `acquire` 换成 `relaxed`，则无 happens-before 关系，`data == 42` 无法保证——这是「relaxed 只保证原子性、不保证顺序」的直接后果。

</details>

### 例题 2：定位并发 bug

**题目**：下面代码为何结果不确定？

```cpp
int counter = 0;
std::vector<std::thread> ts;
for (int i = 0; i < 4; ++i)
    ts.emplace_back([&]{ for (int j = 0; j < 100000; ++j) ++counter; });
for (auto& t : ts) t.join();
std::cout << counter;
```

<details>
<summary>Check Solution</summary>

存在**数据竞争**：4 个线程并发对**同一个非原子** `counter` 执行 `++`，而 `counter++` 是「读—改—写」的非原子三步骤，多个线程可能读到相同的旧值，导致部分自增丢失，最终结果**小于** 400000，且其具体值不确定。

C++ 标准规定存在数据竞争的程序行为**未定义**。修复方式：改用 `std::atomic<int> counter{0}` 并 `counter.fetch_add(1, std::memory_order_relaxed)`，或用互斥量保护自增。

</details>

### 例题 3：false sharing 诊断

**题目**：两个线程各自只写自己的计数器，但性能远低于预期，可能是什么原因？如何修复？

```cpp
struct Pair { long a; long b; };
Pair p;
std::thread t1([&]{ for (int i=0;i<1e8;++i) p.a++; });
std::thread t2([&]{ for (int i=0;i<1e8;++i) p.b++; });
```

<details>
<summary>Check Solution</summary>

原因很可能是 **false sharing**：`p.a` 与 `p.b` 位于**同一缓存行**（64 字节内）。线程 1 写 `a` 会使该缓存行在线程 2 的核上失效，反之亦然，导致缓存行在两个核间**乒乓**失效同步，即使二者逻辑上无交集。

修复：用 `alignas(64)` 将两个计数器对齐到**不同缓存行**：

```cpp
struct alignas(64) Aligned { long a; };
struct alignas(64) Aligned2 { long b; };
```

这样两核各自持有独立缓存行，消除伪共享，性能可提升数倍。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：内存序选择

**题目**：为下列场景选择合适的内存序：① 统计点击数（只求最终正确，不关心中间顺序）；② 一写多读的配置发布。

<details>
<summary>Check Solution</summary>

- ① **点击计数**：`memory_order_relaxed`。只要求每次自增的**原子性**（不丢计数），不要求跨变量顺序，relaxed 最高效。
- ② **配置发布**：写侧用 `memory_order_release`，读侧用 `memory_order_acquire`。写侧先构造好配置数据，再以 release 写 `ready` 标志；读侧以 acquire 读标志，从而保证看到完整的配置数据。

结论：默认 `seq_cst` 最安全但最慢；在确知语义需求时，用 relaxed（仅需原子）与 release/acquire（发布—订阅）可显著提升性能。

</details>

### 练习 2：用 std::async 并行计算

**题目**：用 `std::async` 并行计算 `1..N` 的和（分两段）。

<details>
<summary>Check Solution</summary>

```cpp
#include <future>
#include <numeric>
#include <vector>

long long parallel_sum(int N) {
    auto range_sum = [](long long lo, long long hi) {
        long long s = 0;
        for (long long i = lo; i <= hi; ++i) s += i;
        return s;
    };
    int mid = N / 2;
    auto fut = std::async(std::launch::async, range_sum, 1LL, (long long)mid);
    long long right = range_sum(mid + 1, N);
    return fut.get() + right;            // get() 会等待并取回结果
}
```

要点：`std::async` 返回 `std::future`，`get()` 阻塞直到结果就绪。务必显式传 `std::launch::async`，否则实现可能选择**延迟 (deferred)** 执行，退化为同步。若 future 析构时不 `get()`，`std::async` 的 future 会**阻塞等待**（而非像某些异步机制那样后台运行）——这是常见陷阱。

</details>

### 练习 3：ABA 问题的规避

**题目**：简述用「版本号」规避 ABA 问题的思路，并给出 C++20 中的替代方案。

<details>
<summary>Check Solution</summary>

**版本号思路**：把「指针 + 单调递增计数」打包成一个整体（如 128 位原子），每次 CAS 同时比较指针与版本号。这样即使指针值从 `A` 绕回 `A`，版本号已改变，CAS 会失败，从而避免误判。

**C++20 替代**：使用 `std::atomic<std::shared_ptr<T>>`（`std::atomic<std::weak_ptr<T>>` 亦可）。共享指针的原子操作内建引用计数与生命周期保证，避免了悬垂指针与 ABA，是更安全但相对更重的方案。

结论：无锁数据结构的正确性极其微妙，除非有明确性能需求与充分验证，否则应优先使用互斥量或无锁标准库设施。

</details>
