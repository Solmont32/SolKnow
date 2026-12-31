---
title: Python 进阶特性 (Advanced Features)
description: 迭代器协议、上下文管理器、描述符与元类、dataclass/typing，以及 asyncio 并发、GIL 与性能剖析
---

# Python 进阶特性：协议、元编程与并发工程

> **教材化导言**：当基础语法与函数封装不足以表达复杂系统时，Python 用“**协议 (protocol)** + **反射 (reflection)**”提供了一套低成本的抽象扩展机制：迭代器协议统一了遍历，上下文管理器统一了资源生命周期，描述符与元类统一了属性访问与类创建。本页同时打通并发与性能这两条工程主线，前置知识：[函数与模块化](./functions-modules)。

<KnowledgeCard type="info" title="核心定义">

**协议 (Protocol)**：一组约定方法的名字集合，任何实现该集合的类即隐式满足协议（鸭子类型）。这是 Python 面向接口编程的基础，无需显式继承。

</KnowledgeCard>

---

## 1. 迭代器协议与 itertools

### 1.1 迭代器协议

一个对象要实现 **可迭代 (iterable)** 需提供 `__iter__`（返回迭代器）；要实现 **迭代器 (iterator)** 需提供 `__iter__`（返回自身）与 `__next__`（返回下一项或抛 `StopIteration`）。

```python
class CountDown:
    def __init__(self, n):
        self.n = n
    def __iter__(self):
        return self
    def __next__(self):
        if self.n <= 0:
            raise StopIteration     # 终止信号
        self.n -= 1
        return self.n + 1

print(list(CountDown(3)))            # [3, 2, 1]
```

<KnowledgeCard type="theorem" title="命题 1.1（for 循环的等价展开）">

`for x in it:` 精确等价于：

```python
_it = iter(it)
while True:
    try:
        x = next(_it)
    except StopIteration:
        break
    <body>
```

**证明**：由 `for` 语句的语义规范定义直接得到；这也解释了为何可迭代对象与迭代器在 `for` 中均可用。

</KnowledgeCard>

### 1.2 itertools 惰性工具

| 工具 | 作用 | 复杂度 |
| --- | --- | --- |
| `count(start, step)` | 无限等差数列 | 每项 $O(1)$ |
| `islice(it, n)` | 截取前 $n$ 项 | $O(n)$ |
| `chain(a, b)` | 串联多个迭代器 | 惰性 $O(1)$ 空间 |
| `groupby(it, key)` | 相邻分组 | $O(n)$，须先排序 |
| `product / permutations` | 笛卡尔积 / 排列 | 与结果数成正比 |

<KnowledgeCard type="tip" title="惰性优于物化">

能用生成器链路表达流水线时，**不要**中途 `list(...)`。惰性求值把空间从 $O(n)$ 降到 $O(1)$，并把“先全算再筛”变为“边算边筛”。

</KnowledgeCard>

---

## 2. 上下文管理器与 with

`with` 语句依赖**上下文管理协议**：`__enter__`（返回绑定对象）与 `__exit__(exc_type, exc, tb)`（返回 `True` 抑制异常）。

```python
class Timer:
    def __enter__(self):
        import time
        self._t0 = time.perf_counter()
        return self
    def __exit__(self, *exc):
        import time
        self.cost = time.perf_counter() - self._t0
        return False        # 不吞掉异常

with Timer() as t:
    sum(range(1_000_00))
print(f"{t.cost*1e3:.2f} ms")
```

用 `contextlib.contextmanager` 可把生成器直接变成上下文管理器：

```python
from contextlib import contextmanager

@contextmanager
def opened(path):
    f = open(path, "w")
    try:
        yield f             # yield 之前是 __enter__
    finally:
        f.close()           # yield 之后是 __exit__，异常也保证执行
```

---

## 3. 描述符协议与元类

### 3.1 描述符

**描述符**是定义了 `__get__` / `__set__` / `__delete__` 的类实例，作为**类属性**存在时可拦截对实例属性的访问。`property`、`staticmethod`、`classmethod` 都是描述符。

```python
class Positive:
    def __set_name__(self, owner, name):
        self.name = "_" + name
    def __get__(self, obj, objtype=None):
        return getattr(obj, self.name)
    def __set__(self, obj, value):
        if value <= 0:
            raise ValueError("must be positive")
        setattr(obj, self.name, value)

class Order:
    qty = Positive()        # 数据描述符，拦截赋值

o = Order()
o.qty = 5
print(o.qty)                # 5
# o.qty = -1                # ValueError
```

### 3.2 元类

**元类**是“类的类”，控制类的创建过程。类也是对象，其类型即元类（默认 `type`）。

```python
class Registry(type):
    def __new__(mcs, name, bases, ns):
        cls = super().__new__(mcs, name, bases, ns)
        Registry.all[name] = cls      # 自动注册
        return cls
    all = {}

class Plugin(metaclass=Registry):
    pass

class A(Plugin):
    pass

print(sorted(Registry.all))          # ['A', 'Plugin']
```

<KnowledgeCard type="warning" title="避免过度元编程">

元类与描述符会增加阅读与调试成本。多数场景可用 `__init_subclass__`、装饰器或 `dataclass` 替代；仅在框架/ORM 等需要批量改造类行为时使用元类。

</KnowledgeCard>

---

## 4. dataclass 与类型注解

`@dataclass` 自动生成 `__init__`、`__repr__`、`__eq__`，是数据载体的首选。

```python
from dataclasses import dataclass, field

@dataclass(frozen=True, slots=True)     # 不可变 + 内存紧凑
class Point:
    x: float
    y: float
    tags: tuple[str, ...] = field(default_factory=tuple)

print(Point(1, 2) == Point(1, 2))       # True，值相等
```

- `frozen=True`：等价于不可变，并自动实现 `__hash__`。
- `slots=True`：用 `__slots__` 消除实例 `__dict__`，节省内存。
- **类型注解**是运行时可读的元数据（存于 `__annotations__`），解释器默认不强制检查，但可被 `typing`、`mypy`、`pydantic` 消费。

```python
from typing import Iterable, Protocol, TypeVar

T = TypeVar("T")

class Comparable(Protocol):
    def __lt__(self, other): ...

def max_of(items: Iterable[T]) -> T:    # 泛型签名
    return max(items)
```

---

## 5. 异步编程与 asyncio 事件循环

`async def` 定义**协程**；`await` 挂起当前协程并让出控制权给**事件循环**，在单线程内实现高并发 I/O。

```python
import asyncio

async def fetch(name, delay):
    await asyncio.sleep(delay)          # 非阻塞挂起，让出事件循环
    return f"{name} done in {delay}s"

async def main():
    # gather 并发调度，总耗时接近最慢者
    results = await asyncio.gather(
        fetch("A", 1.0),
        fetch("B", 0.5),
    )
    print(results)

asyncio.run(main())
```

<KnowledgeCard type="complexity" title="并发时长分析">

串行 $n$ 个各耗时 $t_i$ 的任务总时长 $T_{\text{seq}} = \sum t_i$；`asyncio.gather` 在 I/O 等待期间切换，总时长 $T_{\text{async}} = \max_i t_i + O(n)$。当所有任务纯 I/O 密集且 $t_i$ 相近时，加速比趋近 $n$。

</KnowledgeCard>

---

## 6. GIL、多线程与多进程

<KnowledgeCard type="theorem" title="命题 6.1（GIL 的代价与适用边界）">

设程序 CPU 计算占比为 $c \in [0, 1]$，I/O 等待占比为 $1-c$。在 GIL 下，多线程加速比上界为：

$$S_{\text{thread}}(n) = \frac{1}{c + (1-c)/n} \le \frac{1}{c}$$

**证明**：同一时刻仅一个线程持有 GIL 执行字节码，故 CPU 段无法并行，只能重叠 I/O 段。取 $n \to \infty$ 得 $S \to 1/c$。当 $c \to 1$（纯计算）时 $S \to 1$，多线程无增益；I/O 密集（$c \to 0$）时才接近 $n$ 倍。

</KnowledgeCard>

- **多线程**：适合 I/O 密集（网络、磁盘）。`concurrent.futures.ThreadPoolExecutor`。
- **多进程**：绕过 GIL，适合 CPU 密集。`ProcessPoolExecutor` / `multiprocessing`，代价是进程间通信（pickle 序列化）。
- **注意**：CPython 3.13 引入实验性自由线程构建（no-GIL），但生态默认仍以 GIL 为准。

```python
from concurrent.futures import ProcessPoolExecutor

def heavy(n):
    return sum(i * i for i in range(n))

with ProcessPoolExecutor() as pool:
    print(sum(pool.map(heavy, [100_000] * 4)))   # 真正并行
```

---

## 7. 性能剖析与 C 扩展加速

<KnowledgeCard type="tip" title="先测量，再优化">

**Amdahl 定律**：若某部分占比 $p$、加速 $s$，整体加速 $S = \dfrac{1}{(1-p) + p/s}$。务必先用剖析工具找到热点，避免优化非瓶颈。

</KnowledgeCard>

```bash
python -m cProfile -s cumtime script.py     # 按累计耗时排序找出热点
python -m timeit "[x*x for x in range(1000)]"   # 微基准
```

加速手段（由轻到重）：

1. 换用内置函数 / 向量化（`sum`、`map`、`numpy`）。
2. 用 `Cython` 为热点加静态类型，编译为 C。
3. 编写 C 扩展（`ctypes` / `cffi` / CPython C API）彻底移除解释器开销。

```python
# Cython 片段（保存为 hot.pyx，用 cythonize 编译）
# def dot(double[:] a, double[:] b):
#     cdef Py_ssize_t i, n = a.shape[0]
#     cdef double s = 0.0
#     for i in range(n):
#         s += a[i] * b[i]      # 静态类型，编译后无解释器开销
#     return s
```

---

## 8. 教材化例题与解析

### 例题 1：用装饰器实现自动重试

**题目**：实现 `@retry(times)`，在函数抛出 `ValueError` 时重试至多 `times` 次。

<details>
<summary>Check Solution</summary>

```python
import functools, time

def retry(times):
    def deco(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ValueError:
                    if attempt == times:
                        raise
                    time.sleep(0.1 * attempt)   # 退避
        return wrapper
    return deco

@retry(3)
def flaky():
    ...
```

利用闭包保存 `times`；退避策略降低下游压力。

</details>

### 例题 2：把生成器函数变成上下文管理器

**题目**：不用类，仅用 `contextlib.contextmanager` 实现“计时块”。

<details>
<summary>Check Solution</summary>

```python
from contextlib import contextmanager
import time

@contextmanager
def timer(label):
    t0 = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter()-t0:.3f}s")

with timer("sum"):
    sum(range(1_000_000))
```

`yield` 前是进入逻辑、`finally` 段是退出逻辑，异常时也保证执行，等价于手写 `__enter__/__exit__`。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：迭代器 vs 可迭代

**题目**：说明 `list` 是可迭代但不是迭代器，并写出判断代码。

<details>
<summary>Check Solution</summary>

`list` 有 `__iter__` 但无 `__next__`，故是可迭代对象而非迭代器；每次 `iter(lst)` 返回一个**新的、独立的**迭代器。

```python
lst = [1, 2]
print(hasattr(lst, "__iter__"))    # True
print(hasattr(lst, "__next__"))    # False
it = iter(lst)
print(hasattr(it, "__next__"))     # True
```

</details>

### 练习 2：选择并发模型

**题目**：以下两个任务应分别用多线程还是多进程？(a) 抓取 1000 个网页；(b) 对 1 亿个整数做质因数分解。

<details>
<summary>Check Solution</summary>

- (a) **多线程 / asyncio**：任务为 I/O 密集，等待期可重叠，GIL 在 I/O 时释放。
- (b) **多进程**：任务为 CPU 密集，受 GIL 限制多线程无并行收益，需多进程绕过 GIL。

选型依据即命题 6.1：以计算占比 $c$ 判定。

</details>
