---
title: 同步与死锁 (Synchronization & Deadlock)
description: 临界区问题、Peterson 算法、信号量/管程与死锁四条件及避免算法
---

# 同步与死锁：从临界区到银行家算法

> **教材化导言**：一旦多个执行流共享可写状态，「正确性」就不再由单线程的语句顺序保证，而由**同步协议**保证。本页沿「原语 → 机制 → 系统问题」三层展开：先用临界区三条件刻画问题，用 Peterson 算法与硬件原子指令给出解法；再引入信号量、管程，解决生产者-消费者、读者-写者、哲学家就餐三个经典问题；最后处理并发最棘手的失败模式——死锁，用四个必要条件、资源分配图与银行家算法完成从预防到避免的框架。前置知识：[进程与线程](./processes-threads)中的并发语义（原子性、可见性、内存模型）。

<KnowledgeCard type="info" title="核心定义：临界区问题">

**临界区 (Critical Section)** 是访问共享资源（变量、文件、设备）的那段代码。每个执行流的结构为：进入区 (entry section) → 临界区 → 退出区 (exit section) → 剩余区。

**临界区问题的三个条件**：① **互斥 (Mutual Exclusion)**——任一时刻至多一个执行流处于同一临界资源的临界区；② **前进 / 进展 (Progress)**——临界区空闲且存在有意进入者时，选择不得无限延迟；③ **有限等待 (Bounded Waiting)**——一个执行流从请求到获准进入，其他执行流插队的次数有上界（防止饥饿）。

**不变量**：任一正确同步协议必须同时满足上述三条；只满足互斥的协议仍可能导致死锁或饥饿。

</KnowledgeCard>

---

## 1. 临界区问题与 Peterson 算法 (Foundations)

### 1.1 竞争条件的交错建模

把共享读写（如 `counter++`）拆成若干原子指令，则**交错 (interleaving)** 决定最终结果：若两条指令访问不同变量，可任意交换次序；若访问同一共享变量且至少一条是写，次序就会改变结果——这就是竞态的判据。**原子区**即不可被其他执行流交错观察到中间状态的指令序列，临界区问题的实质就是把分散的指令打包成一个逻辑原子区。

### 1.2 Peterson 算法：双进程的软件互斥

```c
/* Peterson 算法（仅限两个进程）：只用两个共享变量同时满足三个条件 */
static volatile int flag[2] = {0, 0};  /* flag[i] = 1：进程 i 想进入临界区 */
static volatile int turn;              /* 礼让变量：turn = j 表示愿意让 j 先 */
static void enter_cs(int i) {
    int j = 1 - i;
    flag[i] = 1;                  /* ① 声明意愿 */
    turn = j;                     /* ② 礼让对方 */
    while (flag[j] && turn == j)  /* ③ 对方有意愿且未礼让给我 → 忙等 */
        ;
}
static void leave_cs(int i) { flag[i] = 0; }  /* ④ 撤销意愿 */
```

**① 互斥性**：反设 0、1 同时位于临界区。此时 `flag[0] = flag[1] = 1`，故两者能退出 `while` 只能靠 `turn`：进程 0 要求 `turn == 0`，进程 1 要求 `turn == 1`；但 `turn` 是单个变量，两个写操作 `turn = j` 各自发生在自检之前，最后一次写入只能取一个值，矛盾。∎

**② 前进性**：若只有 $i$ 有意愿（`flag[j] == 0`），`while` 立即为假，$i$ 进入；若两者都有意愿，`turn` 必为 0 或 1 之一，设为 $j$，则 $i$ 等待而 $j$ 的循环条件 `flag[i] && turn == i` 为假（因 `turn == j != i`），$j$ 必能进入。故至少一个可推进，不会死锁。∎

**③ 有限等待**：设 $i$ 已声明意愿并在等待（`turn == j`）。$j$ 至多进入一次：退出时置 `flag[j] = 0`，$i$ 立即通过；若 $j$ 再次想进入，它会写 `turn = i`，此后 $j$ 自己等待而 $i$ 进入。故 $i$ 最多被插队一次。∎

> **内存模型提醒**：在弱内存模型（ARM/PowerPC）下，`flag[i] = 1` 与 `turn = j` 的 store 重排、或 load 重排都会破坏上述论证；真实实现需带顺序保证的存储（C11 `seq_cst`）或显式内存屏障。

### 1.3 硬件支持：TestAndSet / CAS 与自旋锁

现代处理器直接提供原子的读-改-写指令：

| 原语 | 语义 |
|------|------|
| `TestAndSet(&lock)` | 原子地返回 `lock` 旧值并将其置 true |
| `CompareAndSwap(&x, expected, new)` | 若 `x == expected` 则写入 `new` 返回 true，否则返回 false |
| `Exchange(&x, new)` | 原子交换并返回旧值，可用 CAS 自旋锁 |
| `FetchAndAdd(&x, d)` | 原子返回旧值并加 $d$，可实现 ticket lock（先来先得） |

```c
/* 自旋锁：持锁时间极短、多核、持锁者不会被抢占时适用 */
void spin_lock(spinlock_t *l) {
    while (CompareAndSwap(&l->locked, false, true) == false)
        ;                                  /* 锁被占用：循环重试（自旋） */
}
void spin_unlock(spinlock_t *l) { l->locked = false; }
```

**忙等的代价**：自旋者仍占用 CPU 周期、带宽与功耗。单核上自旋会浪费整个时间片（若持锁者被抢占，自旋者要等到时间片耗尽）；改进手段是 test-and-test-and-set（先读后 CAS，减少缓存行争用）与「先自旋若干次再睡眠」的自适应混合锁。完整 C11 实现见第 3 节。

---

## 2. 机制：信号量、管程与经典问题 (Mechanisms)

### 2.1 信号量：P/V 定义与实现骨架

**信号量 (Semaphore)** $S$ 是「非负整数 + 等待队列」的组合，两个操作原子执行：$P(S)$（wait/down/acquire，申请资源）与 $V(S)$（signal/up/release，释放资源）。**二元信号量**只取 0/1（互斥语义）；**计数信号量**取 $[0,k]$（资源池语义）。

```c
typedef struct {
    int value;                 /* 初值 = 可用资源数；负值时其绝对值 = 等待者数量 */
    struct list_head waiters;  /* 阻塞在该信号量上的实体队列 */
} sem_t;
void P(sem_t *s) {             /* 原子执行「递减 + 可能阻塞」 */
    s->value--;
    if (s->value < 0) block_current(&s->waiters);   /* 资源耗尽：阻塞并入队 */
}
void V(sem_t *s) {             /* 原子执行「递增 + 可能唤醒」 */
    s->value++;
    if (s->value <= 0) wake_one(&s->waiters);       /* 仍有等待者：唤醒一个 */
}
```

| 用法 | 初值 | 语义 | 典型场景 |
|------|------|------|----------|
| 互斥 | 1 | 同一时刻仅一个进入临界区 | 保护共享缓冲区 |
| 同步（事件通知） | 0 | 事件发生方 V、等待方 P | 生产者先生产、消费者后消费 |

> `P`/`V` 自身必须原子（关中断、硬件原子指令或内核锁）。信号量能同时表达互斥与同步，但加在哪、次序如何全靠程序员自觉，出错时表现为死锁或竞态。

### 2.2 经典问题 I：生产者-消费者（有界缓冲）

容量 $N$ 的环形缓冲：生产者写入不得覆盖未读数据，消费者不得取空。用**三个信号量**（两个同步 + 一个互斥）：

```c
#define N 8
sem_t mutex = 1;   /* 保护缓冲区的互斥信号量 */
sem_t empty = N;   /* 空槽位数（同步） */
sem_t full  = 0;   /* 已填槽位数（同步） */
item_t buf[N]; int in = 0, out = 0;

void producer(void) {
    while (1) {
        item_t item = produce();
        P(&empty);              /* ① 先等空槽：满了就在这里睡眠 */
        P(&mutex);              /* ② 再拿互斥锁 */
        buf[in] = item; in = (in + 1) % N;
        V(&mutex);              /* ③ 尽早释放互斥锁 */
        V(&full);               /* ④ 通知消费者有新数据 */
    }
}
void consumer(void) {
    while (1) {
        P(&full);               /* ① 先等数据 */
        P(&mutex);
        item_t item = buf[out]; out = (out + 1) % N;
        V(&mutex);
        V(&empty);              /* ④ 通知生产者有空槽 */
        consume(item);
    }
}
```

**关键**：① 必须早于 ②。若先 `P(&mutex)` 再 `P(&empty)`，缓冲区满时生产者会「抱着互斥锁睡觉」，消费者无法进入临界区腾出空槽——死锁（见第 4 节例题 3）。

### 2.3 经典问题 II：读者-写者

多个读者可同时读，写者独占。读者优先版本：

```c
sem_t rw = 1;  /* 数据互斥：第一个读者锁住写者，最后一个读者放行写者 */
sem_t m  = 1;  /* 保护 readcount */
int readcount = 0;
void reader(void) {
    P(&m); readcount++;
    if (readcount == 1) P(&rw);   /* 第一个读者负责锁住写者 */
    V(&m);
    read_data();                  /* 多个读者可并发进入 */
    P(&m); readcount--;
    if (readcount == 0) V(&rw);   /* 最后一个读者放行写者 */
    V(&m);
}
void writer(void) {
    P(&rw); write_data(); V(&rw);
}
```

**饥饿问题**：读者优先下只要读者持续到来，`readcount` 永不归零，写者被无限推迟。修正思路是给写者一个**入口闸门**（写者到来后新读者必须排队），见第 4 节例题 2；但反过来也可能使读者饥饿，公平性需在两者间取舍。

### 2.4 经典问题 III：哲学家就餐

5 位哲学家围坐圆桌，每人需左右两根筷子才能进餐。朴素实现下 5 人同时拿起左筷子再等右筷子，形成循环等待而**死锁**。三种出路：① **资源层级（锁序）**——规定先拿编号小的筷子再拿编号大的，持有大号者不会再请求小号，循环等待被打破；② **限流**——加一个初值为 4 的信号量，保证至少一人能拿齐两根筷子；③ **奇偶策略**——奇数号先左后右、偶数号先右后左。

### 2.5 管程与条件变量

**管程 (Monitor)** 把「共享状态 + 操作过程 + 互斥保证」封装为语言级抽象：任一时刻至多一个线程在管程内执行（自动加锁），并额外提供**条件变量 (Condition Variable)**：

- `cond.wait(c, lock)`：**释放锁并阻塞**，进入 $c$ 的等待队列；被唤醒后重新获取锁再返回；
- `cond.signal(c)`：唤醒 $c$ 上一个等待者；**若无人等待则什么也不发生**（条件变量没有记忆性）；
- `cond.broadcast(c)`：唤醒全部等待者。

**等待必须写在 `while` 里而非 `if`**：`while (!predicate()) cond_wait(&cond, &lock);`——被唤醒时条件可能已被别的线程改变（Mesa 语义中 signal 只是提示）、可能存在虚假唤醒、且 `signal` 不释放锁，被唤醒者需重新竞争锁并重新检查条件。

**Hoare 语义 vs Mesa 语义**——区别在于 `signal` 之后谁先跑：

| 语义 | `signal` 的行为 | 被唤醒者能否用 `if` |
|------|-----------------|---------------------|
| **Hoare** | 立即把 CPU 交给被唤醒者，调用者阻塞直到对方再次等待或离开管程 | 可以，被唤醒瞬间条件必然成立 |
| **Mesa** | 只把等待者移入就绪队列，调用者继续执行并持有锁 | 不可以，条件可能已被他人改回，必须用 `while` 重检 |

Java 的 `notify`、POSIX `pthread_cond_signal`、C++ `condition_variable` 均实现 **Mesa 语义**：无需额外两次上下文切换，代价是等待方必须用循环重新判定谓词。

| 维度 | 信号量 | 管程 + 条件变量 |
|------|--------|-----------------|
| 互斥 | 手动 `P/V(&mutex)` | 运行时自动保证 |
| 状态记忆 | 有（value 计数） | 无（无人等待时 signal 丢失） |
| 封装性 | 弱，易漏 V 或次序错 | 强，共享状态私有化 |

### 2.6 死锁：必要条件与资源分配图

**死锁 (Deadlock)**：一组执行流中的每一个都在等待只能由该组内其他成员引发的事件，导致全体永久阻塞。**四个必要条件**（同时成立才可能死锁）：

1. **互斥**：资源同一时刻只能被一个执行流占有；
2. **持有并等待**：已持有资源的执行流又在等待其他被占用的资源；
3. **不可抢占**：资源不能被强行剥夺，只能由持有者自愿释放；
4. **循环等待**：存在等待环 $P_1 \to P_2 \to \dots \to P_n \to P_1$。

**资源分配图 (Resource Allocation Graph)**：进程与资源为顶点（资源类型画矩形、实例画点），进程 → 资源的边是**请求**，资源 → 进程的边是**已分配**。若每类资源只有 1 个实例，**图中有环 $\iff$ 有死锁**；若资源有多个实例，有环只是必要条件，需用**化简法**判定：反复寻找「请求可被当前可用量满足」的进程，假设其执行完毕并释放全部持有资源，若最终所有进程都能化简则无死锁，否则死锁。

**死锁检测**：对单实例资源，把资源分配图投影为**等待图 (Wait-for Graph)**——$P_i$ 等待 $P_j$ 持有的资源就连边 $P_i \to P_j$，检测退化为有向图找环（DFS 为 $O(V+E)$）；多实例资源则用上述化简法。检测通常在 CPU 利用率跌破阈值或周期性定时触发，以摊薄检查开销。

### 2.7 死锁的处理策略

| 策略 | 思想 | 手段 | 代价 |
|------|------|------|------|
| **预防** | 破坏四个必要条件之一 | 互斥→资源虚拟化/假脱机；持有并等待→一次性申请全部资源；不可抢占→允许抢占；循环等待→资源编号按序申请 | 利用率低、并发度受限 |
| **避免** | 分配前判断是否进入不安全状态 | 银行家算法 / 安全性检查 | 需预知最大需求，检查有开销 |
| **检测与恢复** | 允许死锁发生、事后处理 | 定期化简资源分配图；恢复：终止进程、回滚检查点、抢占资源 | 检测开销与数据一致性问题 |
| **鸵鸟策略** | 忽略死锁 | UNIX/Linux 的默认态度 | 依赖死锁概率低、重启可接受 |

**安全状态**：存在完成顺序 $\langle P_{k_1},\dots,P_{k_n}\rangle$，使每个 $P_{k_i}$ 的剩余需求 `Need` 不超过「当前可用 + 前面所有进程释放的资源」。安全状态必无死锁；不安全状态**可能**进入死锁。

**银行家算法**：数据结构为 `Available[m]`、`Max[n][m]`、`Allocation[n][m]`、`Need[n][m] = Max - Allocation`。安全性检查：令 `Work = Available`、`Finish` 全 false；反复找满足 `Finish[i] == false` 且 `Need[i] <= Work` 的 $i$，置 `Work += Allocation[i]`、`Finish[i] = true`；若所有 `Finish` 为 true 则安全并给出安全序列。**请求处理**：当 $P_i$ 请求 `Request` 时，检查 `Request <= Need[i]`、`Request <= Available`，试分配后运行安全性检查；安全则真正分配，否则回退并让 $P_i$ 等待（数值示例见第 4 节例题 1）。

### 2.8 活锁与饥饿的区别

| 现象 | 定义 | 状态 | 典型成因 |
|------|------|------|----------|
| 死锁 (Deadlock) | 互相等待，谁也无法推进 | 全部 Blocked，静止 | 循环等待 |
| 活锁 (Livelock) | 一直在运行、状态不断变化，却始终完不成任务 | Running 但无进展 | 对称退避重试（互相礼让） |
| 饥饿 (Starvation) | 某执行流长期得不到所需资源，系统整体在推进 | Ready 但久久不被选中 | 优先级策略、无界插队 |

解决思路：活锁需**随机化退避**打破对称；饥饿需**老化**、公平队列或有限等待保证。

### 2.9 从互斥到无锁：内存序与语言并发原语

无锁 (lock-free) 编程不用互斥锁，而用原子读-改-写配合**内存序**建立 happens-before：发布者先初始化数据、再以 `release` 公开指针，读者以 `acquire` 读到该指针后，必然看到完整的对象，不会出现「指针已可见、字段还是旧值」的半初始化状态。

```cpp
std::atomic<Node*> head{nullptr};
Node* n = new Node{42};
head.store(n, std::memory_order_release);          // 发布：先初始化、后公开
Node* p = head.load(std::memory_order_acquire);    // 消费：p->value 必为 42
```

```python
import threading
lock, counter = threading.Lock(), 0      # GIL 只保证单条字节码原子，x += 1 不是
def worker():
    global counter
    for _ in range(100000):
        with lock:                       # 等价于 acquire / release 的临界区
            counter += 1
```

> **衔接**：互斥量本身就是「原子指令 + 内存序」的封装——`lock` 前缀指令保证原子性，`acquire/release` 保证临界区内的读写不被重排到锁外。纯计数可用 `fetch_add(1, memory_order_relaxed)` 做无锁递增；而一旦要维护跨多个字段的复合不变量，锁仍是可读性与正确性的首选。

---

## 3. 代码实现：C11 原子 CAS 自旋锁

```c
/* spinlock.c —— C11 atomic 实现 CAS 自旋锁并用双线程计数器验证
 * 编译：cc -O2 -std=c11 -pthread spinlock.c -o spinlock && ./spinlock */
#include <stdatomic.h>
#include <pthread.h>
#include <stdio.h>

typedef struct { atomic_bool locked; } spinlock_t;
#define SPINLOCK_INIT { .locked = false }
static spinlock_t lock = SPINLOCK_INIT;
static long counter = 0;                    /* 受自旋锁保护 */

static inline void spin_lock(spinlock_t *l) {
    /* 原子交换 true 并检查旧值；失败则先轻量读再重试（test-and-test-and-set） */
    while (atomic_exchange_explicit(&l->locked, true, memory_order_acquire)) {
        while (atomic_load_explicit(&l->locked, memory_order_relaxed)) {
#if defined(__x86_64__) || defined(__i386__)
            __asm__ volatile("pause");      /* 提示 CPU 自旋中，降低流水线代价 */
#endif
        }
    }
}
static inline void spin_unlock(spinlock_t *l) {
    /* release 语义：保证临界区内的写对下一个持锁者可见 */
    atomic_store_explicit(&l->locked, false, memory_order_release);
}
static void *worker(void *arg) {
    (void)arg;
    for (int i = 0; i < 1000000; i++) {
        spin_lock(&lock);
        counter++;                          /* 临界区：读-改-写 */
        spin_unlock(&lock);
    }
    return NULL;
}
int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, worker, NULL);
    pthread_create(&b, NULL, worker, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("counter = %ld (expected 2000000)\n", counter);
    return counter == 2000000 ? 0 : 1;
}
```

> **观察**：把 `spin_lock` 换成空操作再运行，输出会小于 $2\,000\,000$（竞态）；加锁后稳定正确。`acquire`/`release` 语义不可省：若用 `memory_order_relaxed`，编译器或 CPU 可能把 `counter++` 挪到加锁之前、或把释放提前，互斥形同虚设。自旋锁不适用于持锁时间长或可能睡眠的临界区（含 I/O、缺页处理），那种场景应使用睡眠锁（互斥量）。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：银行家算法的安全性判定与请求批准

**题目**：系统有 A、B、C 三类资源共 $(10,5,7)$，当前 `Allocation`/`Max` 为：P0 $(0,1,0)/(7,5,3)$、P1 $(2,0,0)/(3,2,2)$、P2 $(3,0,2)/(9,0,2)$、P3 $(2,1,1)/(2,2,2)$、P4 $(0,0,2)/(4,3,3)$。(1) 求 `Need` 与 `Available`，判断状态是否安全并给出安全序列；(2) P1 请求 $(1,0,2)$ 能否立即分配？(3) P4 请求 $(3,3,0)$ 能否立即分配？

<details>
<summary>Check Solution</summary>

**解析**：

(1) `Need = Max − Allocation`：P0 = $(7,4,3)$，P1 = $(1,2,2)$，P2 = $(6,0,0)$，P3 = $(0,1,1)$，P4 = $(4,3,3)$。已分配总量为 $(7,2,5)$，故 `Available` $= (10,5,7) - (7,2,5) = (3,3,2)$。

安全性检查（`Work` 初值 $(3,3,2)$）：P1 $(1,2,2) \le (3,3,2)$ → `Work` $= (5,3,2)$；P3 $(0,1,1)$ → `Work` $= (7,4,3)$；P4 $(4,3,3)$ → `Work` $= (7,4,5)$；P0 $(7,4,3)$ → `Work` $= (7,5,5)$；P2 $(6,0,0)$ → `Work` $= (10,5,7)$。全部完成，**状态安全**，安全序列 $\langle P_1,P_3,P_4,P_0,P_2\rangle$。

(2) P1 请求 $(1,0,2)$：不超过 `Need` $= (1,2,2)$ 也不超过 `Available` $= (3,3,2)$。试分配后 `Available` $= (2,3,0)$，P1 的 `Allocation` $= (3,0,2)$、`Need` $= (0,2,0)$。复查：P1 → `Work` $= (5,3,2)$；P3 → $(7,4,3)$；P4 → $(7,4,5)$；P0 → $(7,5,5)$；P2 → $(10,5,7)$，仍安全，**可以分配**。

(3) P4 请求 $(3,3,0)$：合法且可满足，但试分配后 `Available` $= (0,0,2)$，P4 的 `Need` $= (1,0,3)$。此时 P0 需 A=7、P1 需 A=1、P2 需 A=6、P3 需 B=1、P4 需 A=1，**没有任何进程的需求能被 $(0,0,2)$ 满足**，无法形成安全序列 → 状态不安全，**P4 必须等待**。

</details>

### 例题 2：用信号量实现写者优先的读者-写者

**题目**：2.3 节的读者优先实现会让写者饥饿。请增加一个信号量给出写者优先方案，并说明其公平性。

<details>
<summary>Check Solution</summary>

**解析**：引入 `w`（初值 1）作为写者入口闸门：写者先占 `w` 再抢 `rw`；读者进入前也要 `P(&w)`，若已有写者等待（`w` 被占），新读者就排在写者之后，不再插队。

```c
sem_t rw = 1;   /* 数据互斥 */
sem_t m  = 1;   /* 保护 readcount */
sem_t w  = 1;   /* 写者优先闸门 */
int readcount = 0;
void writer(void) {
    P(&w);           /* 先占闸门：后续读者无法插队 */
    P(&rw);          /* 等现有读者全部退出 */
    write_data();
    V(&rw); V(&w);
}
void reader(void) {
    P(&w);           /* 有写者排队时在此等待 */
    P(&m); readcount++;
    if (readcount == 1) P(&rw);   /* 第一个读者锁住写者 */
    V(&m); V(&w);    /* 立刻放行闸门：后续读者仍可并发读 */
    read_data();
    P(&m); readcount--;
    if (readcount == 0) V(&rw);
    V(&m);
}
```

**分析**：写者 `P(&w)` 成功后，新读者都被挡在 `P(&w)` 处，现有读者逐个退出，最后一个读者 `V(&rw)` 后写者获得数据互斥，完成写操作并释放 `w`。因此写者不会被持续到达的读者饿死；但若写者源源不断，读者也可能长期等待，实际系统通常采用「读写公平队列」或带超时的锁。

</details>

### 例题 3：P 操作顺序错误导致的死锁

**题目**：把 2.2 节生产者代码改为先 `P(&mutex)` 再 `P(&empty)`（消费者仍为先 `P(&full)` 再 `P(&mutex)`）。当缓冲区已满时会发生什么？

<details>
<summary>Check Solution</summary>

**解析**：设缓冲区已满（`empty = 0`、`full = N`）。生产者先 `P(&mutex)` 成功、**持有互斥锁**，随后 `P(&empty)` 使 `empty = -1` 并阻塞。消费者此时 `P(&full)` 成功，却卡在 `P(&mutex)` 上（互斥锁被生产者持有）。于是生产者等消费者腾出空槽（需进入临界区），消费者等生产者释放互斥锁（需拿到空槽才继续）——**循环等待，死锁**。

**修复原则**：同步信号量（资源可用性）永远在互斥信号量之前申请，互斥锁只包裹真正访问共享数据的最短片段。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：计数信号量的状态追踪

**题目**：计数信号量初值 $s = 3$，按顺序执行原子操作：$P, P, P, P, P, V, V, P$（约定 `value` 为负时其绝对值等于等待者数量，`V` 使 `value` 加 1 后若 $\le 0$ 则唤醒一个等待者）。逐步填写 `value` 与阻塞实体数，并求最终值。

<details>
<summary>Check Solution</summary>

**解析**：

| 步骤 | 操作 | value | 阻塞数 | 说明 |
|------|------|-------|--------|------|
| 初始 | — | 3 | 0 | 3 个可用资源 |
| 1–3 | P, P, P | 0 | 0 | 三个资源依次被取走 |
| 4 | P | −1 | 1 | 无资源，阻塞 |
| 5 | P | −2 | 2 | 无资源，阻塞 |
| 6 | V | −1 | 1 | 释放并唤醒一个等待者 |
| 7 | V | 0 | 0 | 释放并再唤醒一个 |
| 8 | P | −1 | 1 | 再次阻塞 |

**结论**：最终 `value = -1`，1 个实体阻塞。可见 `value` 在负值时编码的是**等待者数量**，是判断资源瓶颈的重要指标。

</details>

### 练习 2：资源分配图与死锁判定

**题目**：系统有三类资源各 1 个实例：R1 由 P1 持有、R2 由 P2 持有、R3 由 P3 持有，P4 不持有资源。请求为：P1→R2，P2→R1，P3→R2，P4→R3。(1) 是否死锁？(2) 最小等待环是什么？(3) 若强行把 R2 从 P2 抢占给 P1，死锁是否解除？

<details>
<summary>Check Solution</summary>

**解析**：

(1) 可用量为 $(0,0,0)$，所有请求都无法满足，化简法找不到任何可完成的进程 → **死锁**，死锁集合为 $\{P_1,P_2,P_3,P_4\}$。

(2) P1 等 R2（持有者 P2）、P2 等 R1（持有者 P1），构成**最小环** $P_1 \to R_2 \to P_2 \to R_1 \to P_1$。P3 等待的 R2 由 P2 持有，P4 等待的 R3 由 P3 持有——二者不在环上，但被环永久拖累。由于每类资源只有一个实例，有环即等价于死锁。

(3) 抢占 R2 给 P1 后：P1 完成并释放 R1、R2 → P2 得到 R1 完成 → P3 得到 R2 完成并释放 R3 → P4 得到 R3 完成，**死锁解除**。这说明破坏「不可抢占条件」是一种恢复手段，代价是被抢占进程需回滚到安全状态。

</details>

### 练习 3：为什么条件变量必须配 `while`

**题目**：某同学实现缓冲区时写成 `if (count == 0) cond_wait(&not_empty, &lock); item = buf[--count];`。若两个消费者同时等待，生产者放入一个元素后执行 `cond_signal`，指出可能发生的错误，并给出正确写法及理由。

<details>
<summary>Check Solution</summary>

**解析**：用 `if` 只检查一次条件，被唤醒后不再验证：① **虚假唤醒**——条件变量允许无 `signal` 就返回，线程直接取数会使 `count` 变负；② **条件已被改变**——生产者 `signal` 后，另一个消费者先抢到锁取走元素，被唤醒者看到 `count == 0` 却因 `if` 已通过而继续取数；③ `signal` 只唤醒一个线程，语义是「提示条件可能成立」，不是「把资源转移给你」。

正确写法是 `while (count == 0) cond_wait(&not_empty, &lock);`：配合 `cond_wait` 内部「释放锁 → 睡眠 → 被唤醒后重新加锁」的原子语义，`while` 保证线程只有在**真正观察到条件成立**时才离开循环；生产者侧同理写 `while (count == N) cond_wait(&not_full, &lock);`。

</details>
