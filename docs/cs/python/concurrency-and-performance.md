---
title: 并发与性能工程 (Concurrency & Performance)
description: GIL 约束下 asyncio、threading、multiprocessing 三种并发模型的执行机制、选型决策与量化剖析方法
---

# 并发与性能工程：GIL 约束下的选型与量化

> **教材化导言**：Python 的并发编程不是「背 API」，而是一道受 **GIL (Global Interpreter Lock)** 约束的选型题：I/O 密集任务在等待期间能否让出执行权，决定了 asyncio 与 threading 的收益；CPU 密集任务能否绕开 GIL，决定了必须付出多进程的序列化代价。本页主线有两条：**并发三选型**（asyncio / threading / multiprocessing 的执行模型、开销与决策表）与**性能剖析方法**（timeit、cProfile、py-spy 的适用边界与帕累托定位）。学习目标：① 能解释 GIL 的保护对象、释放时机与它**不能**防止的数据竞争；② 能对给定任务在三种模型间做出有依据的选型并估算收益；③ 能用剖析工具定位热点，并用启动开销、序列化开销等量级数字论证优化方案。前置知识：[Python 进阶特性](/docs/cs/python/advanced)中的迭代器与 asyncio 语法，[函数与模块化](/docs/cs/python/functions-modules)中的装饰器，以及[操作系统原理](/docs/cs/os/index)中的[进程与线程](/docs/cs/os/processes-threads)与[CPU 调度](/docs/cs/os/cpu-scheduling)概念。

<KnowledgeCard type="info" title="核心定义">

**并发 (Concurrency)**：多个任务在时间段内交替推进，宏观上「同时在处理」，微观上任一时刻可能只有一个任务在执行；**并行 (Parallelism)**：多个任务在同一时刻真正同时执行，必须依赖多个执行核。并发是任务组织方式，并行是资源利用状态，二者不等价。

**CPU 密集 vs I/O 密集**：任务时间若主要消耗在计算（循环、数值变换）则为 CPU 密集，瓶颈是处理器核数；若主要消耗在等待外部响应（网络往返、磁盘读写、数据库查询）则为 I/O 密集，瓶颈是等待窗口的数量与长短。

**GIL (Global Interpreter Lock)**：CPython 解释器中的一把全局互斥锁，同一时刻只允许一个线程在执行 Python 字节码。它是为保护对象引用计数的线程安全而存在的实现机制，而非语言规范。

**两个不变量**：

- **GIL 只保证字节码级互斥，不保证复合操作原子性**：`x += 1` 编译为「读—改—写」多条字节码，线程可能在读与写之间被切换，GIL 挡不住更新丢失。
- **事件循环是单线程协作式调度，`await` 是唯一让出点**：协程不主动 `await`，事件循环就无法回收控制权，任何阻塞调用都会让整个循环「卡死」。

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 GIL 的本质

CPython 用引用计数管理对象生命周期：`sys.getrefcount(obj)` 每减到 0 即回收。计数增减只是 `+1`/`-1`，若两个线程同时对同一对象操作计数器，就会出现丢失更新、对象被提前回收——所以 CPython 用一把全局锁把「执行字节码」这件事本身串行化，这就是 GIL 的由来（参见[进程与线程](/docs/cs/os/processes-threads)中互斥锁的动机）。

**持有与释放的规则**：

1. **阻塞 I/O 主动释放**：线程进入 `read`/`recv` 等阻塞系统调用前会先释放 GIL，等系统调用返回后重新获取。这是多线程能加速 I/O 密集任务的机制基础。
2. **按检查间隔强制切换**：解释器每隔约 5ms（`sys.getswitchinterval()`，旧版本以 100 条字节码为界）强制当前线程释放 GIL，让其他线程有机会运行，避免 CPU 密集线程饿死同伴。
3. **纯 C 扩展可不持锁**：NumPy 等扩展在长计算段内主动释放 GIL，这是「NumPy 多线程不卡」的原因。

推论：GIL 使多线程**无法并行执行字节码**，但**可以重叠 I/O 等待段**；而 CPU 计算占比越高，多线程加速越趋近于 1。

### 1.2 GIL 不防止数据竞争

一个常见误解是「有 GIL，多线程就不用加锁」。GIL 只保证**单条**字节码不被打断，而 `x += 1` 在字节码层面是三步：

```python
import dis

def incr(x):
    x += 1

# dis.dis(incr) 的关键输出（3.10 及以前；3.11+ 中 INPLACE_ADD 显示为 BINARY_OP 13 (+=)）：
# LOAD_FAST    x      ← 第 1 步：读
# LOAD_CONST   1
# INPLACE_ADD         ← 第 2 步：改（在栈上进行）
# STORE_FAST   x      ← 第 3 步：写
```

两个线程同时执行到「读」之后、「写」之前，就可能都读到旧值 `x=100`，各自加 1 后写回 `101`——两次自增只生效一次，这就是 GIL 挡不住的数据竞争。

<KnowledgeCard type="warning" title="有 GIL ≠ 免锁">

凡是「读—改—写」形态的复合操作——`+=`、`x = x + 1`、check-then-act 的先判断后赋值——都必须用 `threading.Lock` 保护，或改用 `queue.Queue`、`itertools.count` 等线程安全结构传递。GIL 只是 CPython 的实现细节：no-GIL（自由线程）构建下，无锁共享可变状态的代码会立刻现形。

</KnowledgeCard>

### 1.3 三种并发模型的执行模型对比

| 维度 | asyncio（协程） | threading（多线程） | multiprocessing（多进程） |
| --- | --- | --- | --- |
| 调度者 | 事件循环，协作式：协程 `await` 时主动让出 | 操作系统，抢占式：按时间片强制切换 | 操作系统，进程级抢占 |
| 切换成本 | 极低（函数调用级，约亚微秒） | 中（内核上下文切换，约几十微秒） | 高（进程切换 + 地址空间隔离） |
| 并行能力 | 无（单线程） | 无（GIL 串行字节码） | 有（每进程一把独立 GIL） |
| 单任务内存开销 | 极低（KB 级协程帧） | 中（默认约 8 MB 线程栈虚拟内存） | 高（数十 MB 起的解释器映像） |
| 通信开销 | 直接共享内存（同线程） | 直接共享内存，但需加锁 | 必须经 pickle 序列化或共享内存段 |
| 适用任务 | 高并发 I/O（数千级连接） | 中等并发 I/O、调用阻塞库 | CPU 密集计算 |

三条推论：① asyncio 与 threading 的收益都来自**重叠 I/O 等待**，只是「谁来发起等待」不同——事件循环用 selector 监听就绪事件，线程用阻塞系统调用；② multiprocessing 的收益必须能覆盖**进程启动 + 参数与结果的 pickle 序列化**两项固定开销；③ 「切换成本低」使 asyncio 在连接数上千的场景独占优势，线程数千个时栈内存与切换开销都会成为负担。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 asyncio 事件循环内部

事件循环是一个「就绪队列 + 多路复用器」的组合：主线程不断执行 `select/epoll/kqueue`（由 `selectors` 模块统一抽象），把「可以继续做」的回调排进队列，再逐个执行。

- **Task 与协程调度**：`asyncio.create_task(coro)` 把协程包装成 Task 并挂入循环，循环在每一轮里运行 Task 直到它 `await` 让出、完成或失败。协程自己不抢时间——它是纯函数调用，靠 `await` 主动交回控制权。
- **await 让出点**：`await` 一个 Future 时，当前协程在此处返回给循环，循环转去执行其他 Task 或轮询 selector。在协程内直接调用 `time.sleep(1)`（错误写法）会阻塞整个循环，而 `await asyncio.sleep(1)` 注册一个定时器后立刻让出——两者的差别正是「事件循环是单线程协作式」这一不变量的直接体现。
- **gather 与 TaskGroup**：`asyncio.gather(*aws)` 并发调度多个可等待对象并按顺序收集结果，总耗时接近最慢者；Python 3.11 引入 `async with asyncio.TaskGroup() as tg: tg.create_task(...)`，任一子任务抛异常时自动取消组内其余任务，比 gather 更安全。
- **超时与取消**：`asyncio.wait_for(aw, timeout)` 与 `asyncio.timeout(t)`（3.11+）在超时后取消内部任务，向其注入 `CancelledError`。取消是「协作式」的：被取消的协程在下一个 `await` 处才真正响应，因此任务应保证 `finally` 段释放连接、文件句柄。

### 2.2 threading：为什么适合阻塞 I/O

多线程的优势在于「阻塞库零改造」：`requests`、标准库 `urllib`、老 SDK 都是同步阻塞式，在线程里调用时，进入 `read` 前释放 GIL，其他线程即刻接管 CPU——I/O 重叠无需重写任何调用代码。线程切换由操作系统抢占完成，不需要函数以 `async` 形式配合，这正是它比 asyncio 通用性强的原因。

**线程池大小的经验公式**：对 I/O 密集任务，线程数只用来填满等待窗口，$N_{\text{threads}} \approx N_{\text{cpu}} \times (1 + W/C)$，其中 $W/C$ 是等待时间与计算时间之比。等待远大于计算（典型网络爬虫 $W/C > 50$）时几十个线程即可；纯 CPU 任务（$W/C \to 0$）时公式退化到核数，但在 GIL 下再多的线程也只有 1 个在执行字节码，多开反而增加切换开销。

### 2.3 multiprocessing：进程模型与三笔开销

每个子进程是一个完整的解释器实例，拥有独立的 GIL、内存与地址空间，因此 CPU 密集任务能拿到真正的核级并行。

- **spawn vs fork**：`fork` 在 Unix 上复制父进程内存（写时复制），启动约快 50 倍，但多线程父进程 fork 只复制当前线程，极易死锁；`spawn` 重新启动解释器并 import 目标模块，开销大但安全。默认值的变化方向一致：Windows 一直是 spawn，macOS 自 3.8 改用 spawn，Linux 自 3.14 起也不再默认 fork（改为 forkserver）——fork 因死锁风险被逐出默认。
- **pickle 序列化开销**：传给 `pool.map` 的参数与返回结果都要 pickle 往返，单次约微秒到毫秒级（取决于对象大小）。返回大对象（如巨大列表）时序列化可能比计算本身还慢——**让子进程返回小的聚合结果**是 multiprocessing 的第一守则。
- **进程启动开销量级**：spawn 一个子进程约需 10~100ms（含解释器启动与模块导入），fork 约 1ms。因此任务粒度必须足够大：单任务计算量至少应有几十毫秒量级，否则「启动 + 序列化」会吞掉全部并行收益（详见例题 2 的 breakeven 计算）。
- **shared_memory**：`multiprocessing.shared_memory.SharedMemory` 让多进程映射同一段内存，绕过 pickle；适合 NumPy 大数组的零拷贝共享，需注意跨进程生命周期管理与同步。

### 2.4 选型决策

| 判据 | 推荐 | 理由 |
| --- | --- | --- |
| I/O 密集 + 高并发（>500 连接） + 可用异步库 | asyncio | 协程切换成本远低于线程，内存占用小 |
| I/O 密集 + 只有阻塞库 / 改造成本高 | ThreadPoolExecutor | 阻塞调用在系统调用前释放 GIL，零改造重叠等待 |
| CPU 密集 + 结果可汇总为小对象 | ProcessPoolExecutor | 每进程独立 GIL，真正的核级并行 |
| CPU 密集 + 数值数组 | NumPy / 向量化 + 进程 | 扩展计算段释放 GIL，向量化先消常数 |
| 混合负载 | 先测量再分层 | I/O 段与计算段分别用各自模型，或用 Amdahl 定律判断收益上界 |

量化说明：对 I/O 密集任务，asyncio 与线程池的加速比相近，都接近「等待可完全重叠」时的 $n$；区别在常数——连接数上千时线程池受栈内存与内核切换限制，asyncio 仍线性良好。对 CPU 密集任务，多进程加速比接近 $1/(s + p/n)$（$s$ 为不可并行部分占比，$p$ 为可并行部分，$n$ 为进程数，Amdahl 定律），但必须减去固定开销 $F = N_{\text{proc}} \times \text{启动} + 2 \times \text{总数据} \times \text{pickle 单价}$；任务越碎，$F$ 占比越高，加速比越快崩塌。

### 2.5 性能剖析工具链

- **timeit**：微基准的正确时钟。自动禁用 GC、多次重复取最优，比手写 `time.time()` 裸测可靠；`time.perf_counter()` 是墙钟（含 I/O 等待），`time.process_time()` 是 CPU 时间，判断「I/O 还是 CPU 密集」可对比二者。
- **cProfile**：确定性剖析，逐函数统计调用次数与耗时。读结果的关键是两个列：`tottime`（函数自身耗时，不含调用子函数）找叶子热点；`cumtime`（含所有子调用的累计耗时）找调用链上的重灾区。多进程下需要剖析每个 worker，`python -m cProfile` 默认只看主进程。
- **py-spy**：采样式剖析器，**不修改代码、不停进程**，`py-spy top --pid <PID>` 实时看热点，`py-spy record -o flame.svg` 生成火焰图；开销约 1~2%，适合生产环境。确定性剖析（cProfile）每函数调用都有记录开销，会显著放慢高频小函数。
- **80/20 帕累托法则**：先剖析定位「占用 80% 耗时的 20% 函数」再动手，否则极易优化非瓶颈。这配合 Amdahl 定律使用：若热点占比 $p$，即使优化到零，整体加速也只有 $1/(1-p)$ 倍。

---

## 3. 代码实现 (Implementation)

### 3.1 同一个 I/O 密集任务的三种实现对比

用「模拟请求 50 个各延迟 0.1s 的服务」对比串行、协程、线程池、进程池（保存为 bench_io.py 直接运行）：串行 $5s$ 起，三种并发实现都应显著低于串行。

```python
import asyncio
import time
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor

N, DELAY = 50, 0.1                       # 50 个请求，每个模拟 0.1s 网络延迟

def io_task(i: int) -> str:
    time.sleep(DELAY)                     # 模拟阻塞 I/O：休眠前释放 GIL
    return f"item-{i}"

def bench_serial() -> float:
    t0 = time.perf_counter()
    for i in range(N):
        io_task(i)
    return time.perf_counter() - t0

async def aio_task(i: int) -> str:
    await asyncio.sleep(DELAY)           # 非阻塞挂起：让出事件循环
    return f"item-{i}"

def bench_asyncio() -> float:
    async def main():
        async with asyncio.TaskGroup() as tg:      # 3.11+：异常时自动取消同伴
            tasks = [tg.create_task(aio_task(i)) for i in range(N)]
        return [t.result() for t in tasks]
    t0 = time.perf_counter()
    asyncio.run(main())
    return time.perf_counter() - t0

def bench_threads() -> float:
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=25) as pool:
        list(pool.map(io_task, range(N)))          # 阻塞等待在线程内重叠
    return time.perf_counter() - t0

def bench_processes() -> float:
    t0 = time.perf_counter()
    with ProcessPoolExecutor(max_workers=8) as pool:
        list(pool.map(io_task, range(N)))          # I/O 任务也付出 pickle 代价
    return time.perf_counter() - t0

if __name__ == "__main__":                         # 进程池要求入口保护
    for name, fn in [("serial", bench_serial), ("asyncio", bench_asyncio),
                     ("threads", bench_threads), ("processes", bench_processes)]:
        print(f"{name:10s} {fn():.3f}s")
```

```text
# 典型输出（8 核 Linux，量级仅供参考）
serial      5.0xx s    ← N × DELAY：等待完全串行
asyncio     0.1x  s    ← 50 个协程同批挂起，一轮等待覆盖全部请求
threads     0.2x  s    ← 25 线程 → 两轮 × 0.1s，与 asyncio 同量级
processes   1.0x  s    ← 进程启动 + pickle 抵消收益，反而最慢
```

结论：I/O 密集任务下进程池「能跑但没必要」——它为绕开 GIL 付出的启动与序列化开销，在一个 GIL 本来就会在 I/O 处释放的场景里纯属浪费。

### 3.2 线程安全计数器：Lock 版与无锁的坏例

```python
"""counter_race.py —— 对比有锁与无锁计数器的正确性"""
import threading

def run_count(use_lock: bool) -> int:
    counter = 0
    lock = threading.Lock()

    def worker():
        nonlocal counter
        for _ in range(100_000):
            if use_lock:
                with lock:                 # 整个 read-modify-write 持锁，原子
                    counter += 1
            else:
                counter += 1               # 坏例：三条字节码之间可被切换

    threads = [threading.Thread(target=worker) for _ in range(4)]
    for t in threads: t.start()
    for t in threads: t.join()
    return counter

if __name__ == "__main__":
    for _ in range(3):
        print("no lock :", run_count(False))   # 典型输出远小于 400000（如 35xxxx）且每次不同
        print("locked  :", run_count(True))    # 稳定 400000：锁使复合操作原子化
```

无锁版几乎必然低于 $400000$：`counter += 1` 展开为 `LOAD → ADD → STORE`，两个线程读到同一旧值后先后写回，后写者覆盖先写者。这验证了不变量「GIL 不保证复合操作原子性」。

### 3.3 cProfile 剖析与热点定位的命令行会话

```text
# 1) 微基准：对比两个实现的纯速度（timeit 自动重复并取最优值）
$ python -m timeit -s "xs = list(range(10000))" "sum(xs)"
10000 loops, best of 5: 21.3 usec per loop
$ python -m timeit -s "xs = list(range(10000))" "total = 0
> for x in xs: total += x"              # 循环版慢一个量级以上：解释器开销主导

# 2) 剖析整体脚本，按累计耗时排序看调用链重灾区
$ python -m cProfile -s cumtime app.py
      5 function calls in 0.512 seconds
ncalls  tottime  cumtime  filename:lineno(function)
     1    0.004   0.512   app.py:1(main)        ← cumtime 高：热点在其子调用
   100    0.495   0.495   app.py:15(transform)  ← tottime 高：自身就是叶子热点
     1    0.001   0.001   app.py:30(load)

# 3) 生产进程不想改代码、不能停服：采样剖析
$ py-spy top --pid 12345                 # 实时热点表
$ py-spy record -o flame.svg --pid 12345 --duration 30   # 30s 火焰图

# 4) 墙钟远大于 CPU 时间 → I/O 密集；二者接近 → CPU 密集
$ python -c "import time, urllib.request; t=time.perf_counter(); c=time.process_time();
urllib.request.urlopen('https://example.com').read(); print('wall', time.perf_counter()-t, 'cpu', time.process_time()-c)"
```

定位热点的标准流程：`py-spy`（生产快照）→ `cProfile`（本地确定性定位）→ `timeit`（对候选改法做微基准）→ 重新剖析验证，每一步只处理帕累托头部那一两个函数。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：GIL 下 `x += 1` 为何丢更新

**题目**：4 个线程各自对共享变量 `x` 执行 $10^5$ 次 `x += 1`，理论终值 $4 \times 10^5$，实测仅 $3.1 \times 10^5$ 左右且每次不同。（1）给出一次丢失更新的交错序列并解释 GIL 为何没能阻止；（2）估算「发生交错」所需的时间窗口条件；（3）为什么单线程 Python 写 `x += 1` 永远正确，而 Java 的 `volatile int` 也不行、`AtomicInteger` 却可以？

<details>
<summary>Check Solution</summary>

**解析**：

（1）`x += 1` 编译为连续四条字节码，构成「读—改—写」三段：`LOAD` → `ADD` → `STORE`。丢更新只需线程 A、B 按下表交错：

```text
时刻  线程 A          线程 B          x 的值
 1    LOAD x ──► 100                  100
 2    （检查间隔到，释放 GIL）
 3                   LOAD x ──► 100   100
 4                   ADD ──► 101      100
 5                   STORE x ──► 101  101
 6    （重新获得 GIL）
 7    ADD ──► 101                     101
 8    STORE x ──► 101                 101   ← A 覆盖 B，一次自增丢失
```

GIL 保证的是**任一时刻只有一个线程在执行字节码**，即第 6 行之前 A 的执行被暂停了；但 A 在第 1 行**读到的旧值 100 仍留在它的栈帧里**，恢复后基于旧值继续加与写。GIL 是「执行互斥」，不是「操作原子」——暂停发生在复合操作中间时，锁释放反而制造了竞态窗口。

（2）`x += 1` 单次执行约 100ns 量级，实验全程墙钟约 0.1~0.3s。丢失更新的窗口条件是：某线程在「LOAD 之后、STORE 之前」恰好被切换——每次这样的交错恰好丢失 1 次更新，而该窗口约占单次自增指令流的 $1/3$，故丢失次数 $\approx$ 交错次数 $\times\, 1/3$。理论上解释器每 5ms 才强制切换一次，似乎只该丢几十次；但多核机器上等待 GIL 的线程会持续触发切换请求（convoy 护送效应），实际交错频率高出一到两个数量级——这正是 $4 \times 10^5$ 次自增能丢失数万次、且每次运行结果都不同的原因：调度时机非确定，竞态的后果也非确定。

（3）单线程没有交错者，`LOAD/ADD/STORE` 序列天然原子。Java 的 `volatile` 只保证可见性与顺序性、不保证复合操作原子性，原理与 GIL 一样挡不住 read-modify-write 竞态；`AtomicInteger` 之所以可以，是因为它把「读—改—写」实现在一条原子指令（CAS / `lock xadd`）层面——Python 里的等价物是 `itertools.count`（单次 `next()` 由 GIL 保证原子）或显式 `threading.Lock`。

</details>

### 例题 2：进程池 breakeven：任务粒度下限

**题目**：某机器 8 核。spawn 启动一个子进程约 50ms，父→子 pickle 一次参数约 0.2ms，子→父 pickle 一次结果约 0.2ms。现有 $10^6$ 个小计算任务，每个纯计算 1ms。（1）若直接把 $10^6$ 个任务逐个喂给 `ProcessPoolExecutor(8)`，估算总耗时；（2）求「多进程开始优于单线程」的任务粒度下限（即每个 chunk 的纯计算时长）；（3）若任务改为 8 个大块（每块纯计算 125s），估算加速比。

<details>
<summary>Check Solution</summary>

**解析**：

（1）粗算三笔账。串行计算量 $10^6 \times 1\,\text{ms} = 1000\,\text{s}$，8 进程理想并行 $\approx 125\,\text{s}$；但每个任务还有 $0.4\,\text{ms}$ 的 pickle 往返（参数去程 + 结果回程），8 进程下每进程处理 $1.25 \times 10^5$ 个任务，pickle 时间 $1.25\times10^5 \times 0.4\,\text{ms} = 50\,\text{s}$，与计算时间同进程串行叠加；再加 8 个子进程启动 $50 \times 8 = 0.4\,\text{s}$。总计约 $125 + 50 + 0.4 \approx 175\,\text{s}$——**pickle 开销吃掉了 40% 的并行收益**。若再算上队列传输与调度抖动，实际还会更糟；不过线程池在此场景同样退化为串行的 1000s（GIL 使 1ms 计算段无法重叠），进程池仍然大幅胜出，只是远低于理想的 8 倍。

（2）把 $k$ 个小任务打包为一个 chunk，每个 chunk 的固定开销 $F_c = 0.4\,\text{ms}\times k$ 不变——注意打包**不减少 pickle 总量**，真正省的是**进程启动与调度次数**；因此更准确的粒度问题是「任务本身就太小」。设单个任务的固定开销（往返 pickle + 队列调度）为 $f = 0.4\,\text{ms}$，计算时长为 $t$，8 进程下多进程优于单线程要求：

$$\frac{N(t + f)}{8} + T_{\text{start}} < N \cdot t \quad\Longrightarrow\quad \frac{f}{7} + \frac{8\,T_{\text{start}}}{7N} < t$$

当 $N$ 很大时右端趋近 $f/7 \approx 0.06\,\text{ms}$——即只看「是否优于单线程」，粒度下限极低；但工程上更有意义的门槛是「并行效率至少 50%」，即固定开销不超过计算时间：$t \ge f = 0.4\,\text{ms}$，取整量级为**任务粒度应至少在 1ms 以上**。1ms 的任务勉强达标，$10^6$ 个 1ms 任务已处于边界；再小一个量级（如 0.1ms/个）时固定开销是计算的 4 倍，必须先合并任务再分发。

（3）8 个大块、每块 125s：总计算 $1000\,\text{s}$，8 进程恰好一进程一块，启动 $0.4\,\text{s}$ + pickle（块参数与结果都很小，可忽略）。总耗时 $\approx 125\,\text{s} + 0.4\,\text{s}$，加速比 $S \approx 1000/125.4 \approx 7.97$，接近理想 8——**大粒度任务下固定开销占比 $\to 0$**。这就是「把 $10^6$ 个小任务改写成 8000 个 125 任务的 chunk（每 chunk 计算时长 $\approx 0.125\,\text{s} \gg f$）」后 pickle 账变成 $8000 \times 0.4\,\text{ms} = 3.2\,\text{s}$ 的原因。

</details>

### 例题 3：asyncio 爬虫的吞吐计算

**题目**：用 asyncio 爬 $n = 200$ 个页面，单请求的 HTTP 往返延迟 $r = 200\,\text{ms}$，响应处理耗时 $c = 5\,\text{ms}$，服务器限制并发 $k = 20$。（1）估算总耗时与相对串行的加速比；（2）若把并发限制提到 50，能再快多少？受什么物理量约束？（3）若开发者误用阻塞的 `time.sleep(0.2)` 模拟延迟，实测总耗时 $>40\,\text{s}$，解释原因。

<details>
<summary>Check Solution</summary>

**解析**：

（1）事件循环把 $n$ 个请求分成 $\lceil n/k \rceil$ 批，每批的墙钟时间约等于一次往返 $r$ 加处理时间 $c$（等待期间其他协程都在并发推进，处理段因单线程而串行排队）。于是

$$T \approx \left\lceil \frac{n}{k} \right\rceil \times (r + c) = \left\lceil \frac{200}{20} \right\rceil \times 205\,\text{ms} = 2.05\,\text{s}$$

串行耗时 $T_{\text{seq}} = n \times (r+c) = 41\,\text{s}$，加速比 $\approx 20$——在「并发数受服务器限制在 $k$」的前提下，asyncio 的加速比上限就是 $k$，而不是 $n$。

（2）更精确的模型要把等待与处理分开：等待段可并发、处理段单线程串行，故 $T \ge \max\left(\left\lceil n/k \right\rceil r,\ n c\right)$。代入 $k=50$：等待侧 $\lceil 200/50 \rceil \times 200\,\text{ms} = 0.8\,\text{s}$，处理侧 $n \times c = 200 \times 5\,\text{ms} = 1\,\text{s}$，故 $T \approx 1.0\,\text{s}$——加速比约 41 而非 50。继续加并发不再有效：当 $\left\lceil n/k \right\rceil r < nc$（即 $k > r/c = 40$）后瓶颈切换到处理侧，再提高并发只会先撞上服务器限流与连接池上限（如 aiohttp 的 `TCPConnector`）等物理约束，总时长不再缩短。

（3）`time.sleep` 是阻塞系统调用，且**不释放**事件循环对线程的控制权（它不经过 selector，也没有 `await` 让出点）。200 个协程顺序进入各自的 `time.sleep(0.2)` 段，每段都把整个循环钉住 0.2s，事件退化成完全串行：$T \approx 200 \times 0.2\,\text{s} = 40\,\text{s}$，与串行版无异甚至更慢（还多了协程包装开销）。修复：改用 `await asyncio.sleep(0.2)` 或真实异步 HTTP 库；若必须调用阻塞函数，用 `await asyncio.to_thread(blocking_fn, ...)` 把它丢进线程池，让事件循环在等待期间继续调度其他协程。这正是不变量「`await` 是唯一让出点」的定量体现：让出点不存在，并发度为 1。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：修复一个 asyncio 常见错误

**题目**：下面的异步服务用于并发查询上游接口，部署后监控发现：并发一高，所有请求的 P99 都劣化到秒级，CPU 却几乎空闲。阅读代码，指出问题行并修复。

```python
import asyncio, time

async def query_upstream(i: int) -> int:
    time.sleep(0.05)                      # (A) 模拟上游请求（阻塞）
    return i * 2

def parse(rows: list) -> int:
    total = sum(r * r for r in rows)      # (B) 100 万行的聚合，约 0.3s
    return total

async def handle(reqs: list) -> int:
    results = []
    for i in reqs:
        results.append(await query_upstream(i))   # (C) 循环内逐个 await
    return parse(results)
```

<details>
<summary>Check Solution</summary>

**解析**：

三处叠加，全部指向同一不变量「事件循环是单线程，`await` 是唯一让出点」：

- **(A) 阻塞调用占死循环**：`time.sleep` 不经过 selector、不让出控制权，每个请求把整个循环钉住 50ms，全部请求退化为串行。改为 `await asyncio.sleep(0.05)`；真实场景中对应的错误是 `requests.get` / 同步数据库驱动。
- **(B) CPU 密集段吞掉循环**：0.3s 的纯计算同样不让出，期间所有并发请求排队。改为 `await asyncio.to_thread(parse, results)`（计算量大时用进程池），或改写为增量式异步聚合。
- **(C) 逐个 await 无并发**：循环内 `await` 是「等完一个再发下一个」，并发度恒为 1。改为 `results = await asyncio.gather(*(query_upstream(i) for i in reqs))` 或 TaskGroup。

修复后的 `handle`：

```python
async def handle(reqs: list) -> int:
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(query_upstream(i)) for i in reqs]   # 并发发起
    return await asyncio.to_thread(parse, [t.result() for t in tasks])
```

验证方法：修复前 100 个请求约 $100 \times 0.05 + 0.3 = 5.3\,\text{s}$；修复后所有等待并发完成（约 0.05s），解析经 `to_thread` 移出循环另耗 0.3s，合计约 0.35s。「CPU 空闲但 P99 劣化」正是阻塞调用占死事件循环的特征签名。

</details>

### 练习 2：为给定场景选型并论证

**题目**：为以下三个场景各选一种并发方案（asyncio / threading / multiprocessing / 向量化库），并用一行量级数字论证，再各给一条「选错会怎样」的后果。(a) 抓取 5 万个商品页，单页延迟约 300ms，目标机出口带宽 200Mbps；(b) 对 2000×2000 的浮点矩阵做 500 次幂迭代，纯 Python 写法约 2 小时；(c) 读取并解析 3000 个本地 JSON 文件（各 2MB），磁盘顺序读约 100MB/s。

<details>
<summary>Check Solution</summary>

**解析**：

(a) **asyncio（配合异步 HTTP 库与并发信号量）**。串行耗时 $5\times10^4 \times 0.3\,\text{s} = 4.2$ 小时；并发 50 时约 $5\,\text{min}$。总数据量约 $5\times10^4 \times 50\,\text{KB} = 2.5\,\text{GB}$，下载时间下界 $2.5\,\text{GB}/200\,\text{Mbps} \approx 100\,\text{s}$，与并发窗口同量级，选型合理。若选 threading：几万请求配几十个线程也可行，只是线程栈与调度开销高于协程，并发规模再上一个量级时会先撞资源上限；若选 multiprocessing：进程池为 I/O 任务白付启动与 pickle 代价，是最差选择。

(b) **NumPy 向量化（必要时再上进程池）**。浮点幂迭代的正确加速路径是 BLAS 例程（单次矩阵乘下沉到 C 层完成且释放 GIL），2000×2000 的 `A @ B` 约 10ms 量级，500 次迭代秒级完成——比 2 小时快约三个数量级。若上 multiprocessing：每个任务参数（整个矩阵）pickle 一次就要 32MB 往返，序列化时间可能超过计算；若上 threading：纯 Python 循环受 GIL 串行，加速比 $\to 1$。

(c) **线程池（或 asyncio + `to_thread`）**。3000 × 2MB = 6GB，磁盘下界约 60s；解析是 CPU 段但很碎（单文件几十 ms），多进程的 spawn 启动 + 结果 pickle 会抵消收益。线程池下 `json.loads` 在 C 层执行，读盘阻塞段释放 GIL 与解析重叠，总耗时接近 max(60s 磁盘, 解析总 CPU)。若上 asyncio 却直接用同步 `open()` 读文件：每次读盘都阻塞整个循环（除非每步 `to_thread`），得不偿失——**「文件 I/O 没有统一的异步 API」正是线程池在此场景仍然主流的原因**。

</details>

### 练习 3：解释为什么「加了 async 反而更慢」

**题目**：同事把一个批量计算脚本「异步化」：处理函数加 `async`、调用点加 `await`，其余逻辑不变。脚本内部要处理 100 个计算单元，同步版整批 2.0s；改造后 2.3s，而同事预期「并发」后应接近 $2.0\,\text{s} / 100 = 20\,\text{ms}$。指出三个原因，并说明什么情况下这种改造是负优化。

<details>
<summary>Check Solution</summary>

**解析**：

- **没有让出点就没有并发**：计算密集的代码里没有真正的 I/O `await`，每个「异步」任务从头算到尾不让出，事件循环退化为一个昂贵的 for 循环——100 个任务串行执行，总耗时 $\approx 100 \times$ 单任务 + 包装开销。协程只改变「等待的组织方式」，不创造并行能力（单线程不变量）。
- **纯增加包装开销**：`async def` 函数对象、Task 创建、事件循环调度，每次让出/唤醒都有固定成本（亚微秒到微秒级），对计算任务只增不减。2.0s → 2.3s 的 15% 就是这些固定成本。
- **GIL 下 CPU 段无处可躲**：即使同事后来把循环内加 `await asyncio.sleep(0)` 希望让出，也只换来「轮流执行」，总 CPU 时间不变（还多切换开销），吞吐没有任何提升——`sleep(0)` 让出的是**等待的组织权**，不是**计算核**。

何时是负优化：任务 CPU 占比高（$c \to 1$）且无 I/O 重叠空间时，async 化的期望收益为 0、固定成本为正，必然变慢。判断式：异步收益上界 $\approx \dfrac{1}{c}$（同线程模型），$c$ 不够小就不要改。正确出路是先剖析（此题是 CPU 密集），再向量化或多进程；「把 async 当免费的并行」是概念性错误——并发不等于并行。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- 并发的底层资源模型——进程与线程的地址空间、上下文切换代价、互斥与同步原语——在[进程与线程](/docs/cs/os/processes-threads)中展开；调度器的抢占式设计对比 asyncio 的协作式调度，可参考[CPU 调度](/docs/cs/os/cpu-scheduling)。
- asyncio 的 `selectors` 抽象对应操作系统的 I/O 多路复用机制，epoll/kqueue 的就绪队列思想与[操作系统原理](/docs/cs/os/index)中的中断与轮询的取舍一脉相承。
- 多进程绕过 GIL 后，跨机扩展会遇到 TCP 上的序列化与部分失败问题——Python 单机并发之外的世界由[分布式系统](/docs/cs/distributed/index)接管，pickle 的边界正是消息序列化议题的起点；把多进程模型装进容器、用 cgroups 限制 CPU 与内存时，「进程数等于加速比」的直觉会被 limit 打破，相关量化方法见[容器与编排](/docs/cs/cloud/containers-and-orchestration)。
- 语法层面（迭代器、上下文管理器、生成器驱动的 `@contextmanager`）在[Python 进阶特性](/docs/cs/python/advanced)中已铺垫；函数式封装与装饰器技巧见[函数与模块化](/docs/cs/python/functions-modules)，语言基础见[基础语法](/docs/cs/python/basics)。
