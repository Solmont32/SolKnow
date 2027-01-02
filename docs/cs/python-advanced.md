---
title: Python 进阶教程
description: 系统讲解 Python 进阶主题，包括迭代器与生成器、装饰器、上下文管理器、面向对象进阶、类型注解、并发、性能、内存、测试与打包发布。
---

# Python 进阶教程

> 教材化导言：本教程面向已掌握 Python 基础语法的读者，目标是理解 Python 的对象协议与运行机制，并具备编写可维护、可测试、可部署工程代码的能力。内容覆盖迭代器与生成器、装饰器、上下文管理器、面向对象进阶、类型注解、并发编程、性能分析与优化、内存管理与垃圾回收、工程化测试及打包发布。前置知识包括变量与容器、函数与闭包、类与继承、文件与异常；建议同时具备基本的算法复杂度概念。

<KnowledgeCard type="info" title="核心定义">

Python 进阶的核心是**对象协议**：迭代器协议规定可遍历对象的行为，描述符协议支撑属性访问控制，上下文管理协议保证资源释放，数据模型方法把自定义对象接入语言运算，类型协议则为静态检查提供结构约束。掌握协议比记忆零散语法更重要。

</KnowledgeCard>

## 1. 迭代器与生成器

### 1.1 迭代器协议

可迭代对象（Iterable）实现 `__iter__` 并返回迭代器；迭代器（Iterator）实现 `__next__`，元素耗尽时抛出 `StopIteration`。`for` 循环先调用 `iter()`，再反复调用 `next()` 直到捕获 `StopIteration`。迭代器本身也是可迭代对象，其 `__iter__` 返回自身，因此只能遍历一次。

```python
class Countdown:
    def __init__(self, start: int):
        self.current = start
    def __iter__(self):
        return self
    def __next__(self):
        if self.current <= 0:
            raise StopIteration
        value = self.current
        self.current -= 1
        return value
print(list(Countdown(3)))  # [3, 2, 1]
```

### 1.2 生成器与惰性求值

含 `yield` 的函数是生成器函数，调用后返回生成器对象而不执行函数体；每次 `next()` 运行到下一个 `yield` 并暂停，局部变量与执行位置得以保留。`yield from` 可委托给子生成器，`send()` 可向生成器发送值。

```python
from itertools import islice
def fibonacci():
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b
print(list(islice(fibonacci(), 10)))  # [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]
```

生成器表达式 `(x * x for x in range(n))` 与列表推导式计算的时间复杂度同为 $O(n)$，但前者额外空间为 $O(1)$，后者需要保存全部元素 $O(n)$，因此处理大数据流时应优先使用生成器。

### 例题 1：递归展平嵌套序列

编写生成器 `flatten(items)`，递归展平任意深度的列表与元组，并说明其时间与空间复杂度。

<details><summary>Check Solution</summary>

```python
def flatten(items):
    for item in items:
        if isinstance(item, (list, tuple)):
            yield from flatten(item)
        else:
            yield item
print(list(flatten([1, [2, [3, 4]], (5, 6)])))  # [1, 2, 3, 4, 5, 6]
```

每个叶子元素恰好产出一次，时间复杂度为 $O(L)$，$L$ 为所有元素总数；额外空间取决于嵌套深度 $D$，即 $O(D)$ 的递归栈开销。`yield from` 把子生成器的产出直接转发给调用方，避免在内存中构造中间列表。

</details>

## 2. 装饰器

### 2.1 函数装饰器

装饰器是接收函数并返回新函数的高阶函数，`@decorator` 等价于 `func = decorator(func)`。包装函数通常在原函数执行前后插入日志、计时、鉴权或缓存逻辑；使用 `functools.wraps` 保留原函数的名称与文档字符串。多个装饰器叠加时由下向上应用：`@a` 在 `@b` 之上等价于 `a(b(func))`。

```python
import functools
import time
def timed(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        result = func(*args, **kwargs)
        print(f"{func.__name__}: {time.perf_counter() - start:.4f}s")
        return result
    return wrapper
@timed
def total(n: int) -> int:
    return sum(range(n))
```

### 2.2 带参数的装饰器

带参数的装饰器本质是返回装饰器的工厂函数，通常有三层嵌套。类也可以作为装饰器，只要实现 `__call__` 方法并保存被包装函数；装饰器还可用于类本身，例如为类批量注入方法或注册子类。

```python
import functools
def repeat(times):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            return [func(*args, **kwargs) for _ in range(times)]
        return wrapper
    return decorator
@repeat(3)
def greet(name: str) -> str:
    return f"hi {name}"
print(greet("Ada"))  # ['hi Ada', 'hi Ada', 'hi Ada']
```

### 例题 2：带次数上限的重试装饰器

实现 `@retry(times)`：被装饰函数抛出 `ValueError` 时重试，最多调用 `times` 次，最后一次仍失败则重新抛出原异常；其他异常立即向上抛出。

<details><summary>Check Solution</summary>

```python
import functools
def retry(times: int):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ValueError:
                    if attempt == times:
                        raise
        return wrapper
    return decorator

state = {"calls": 0}
@retry(3)
def task() -> str:
    state["calls"] += 1
    if state["calls"] < 3:
        raise ValueError("临时失败")
    return "成功"
print(task(), state["calls"])  # 成功 3
```

`attempt` 从 1 到 `times`，捕获 `ValueError` 后仅当最后一次仍失败时用裸 `raise` 保留原始 traceback，其余异常不在 `except` 范围内因而直接传播。生产环境还应加入指数退避、最大延迟与可重试异常类型配置。

</details>

## 3. 上下文管理器

上下文管理器协议包含 `__enter__` 与 `__exit__(exc_type, exc_value, traceback)`。`with` 进入时调用 `__enter__`，退出时必然调用 `__exit__`；若代码块内发生异常且 `__exit__` 返回真值，异常会被抑制，否则继续传播。文件对象、`threading.Lock` 与数据库事务都实现了该协议。

```python
from contextlib import contextmanager
import time

@contextmanager
def timer(label: str):
    start = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter() - start:.4f}s")
with timer("求和"):
    sum(range(10**6))
```

`contextlib.contextmanager` 把“`yield` 之前”映射为进入逻辑、“`yield` 之后”映射为退出逻辑，`finally` 保证异常路径也能执行清理。`contextlib.suppress(FileNotFoundError)` 可忽略指定异常，`ExitStack` 可动态管理数量不定的上下文资源。

## 4. 面向对象进阶

### 4.1 数据类与属性控制

`@dataclass` 根据字段注解自动生成 `__init__`、`__repr__` 与 `__eq__`。参数 `frozen=True` 使实例不可变，`slots=True` 减少实例内存占用；可变默认值必须用 `field(default_factory=list)`，不能直接写 `=[]`。

```python
from dataclasses import dataclass, field
@dataclass
class Wallet:
    owner: str
    _balance: float = 0.0
    history: list[float] = field(default_factory=list)
    @property
    def balance(self) -> float:
        return self._balance
    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("金额必须为正")
        self._balance += amount
        self.history.append(amount)
```

`@property` 把方法伪装为只读属性，在访问时执行校验或计算；`@balance.setter` 可定义赋值逻辑。私有属性采用单下划线约定，双下划线触发名称改写，但二者都不提供强制访问隔离。

### 4.2 魔术方法与抽象协议

魔术方法（dunder methods）让对象接入内置语法：`__len__` 支撑 `len()`，`__getitem__` 支撑索引与切片，`__iter__` 支撑迭代，`__eq__`/`__hash__` 控制相等与哈希，`__add__` 控制 `+`，`__enter__`/`__exit__` 支撑 `with`。重写 `__eq__` 后对象默认不可哈希，若需放入集合必须一致地实现 `__hash__`。

抽象基类（ABC）通过 `@abstractmethod` 强制子类实现方法，属于名义子类型；`typing.Protocol` 通过结构匹配定义接口，属于结构化子类型，适合解耦调用方与具体实现。

```python
from abc import ABC, abstractmethod
from typing import Protocol
class Repository(ABC):
    @abstractmethod
    def get(self, key: str) -> str: ...
class Notifier(Protocol):
    def send(self, message: str) -> None: ...
class ConsoleNotifier:
    def send(self, message: str) -> None:
        print(message)
```

| 维度 | 抽象基类 ABC | 协议 Protocol |
| --- | --- | --- |
| 匹配方式 | 名义匹配，需显式继承 | 结构匹配，只需方法签名一致 |
| 运行期检查 | 实例化时强制检查 | 默认仅在静态检查时校验 |
| 典型场景 | 类层次共享实现与模板方法 | 跨模块接口解耦、依赖倒置 |

## 5. 类型注解与 typing

类型注解在运行期只是元数据，保存在 `__annotations__` 中，并不会自动阻止错误类型；其价值在于配合 mypy、pyright 等静态检查器在编码期发现问题。Python 3.9 起可直接写内置泛型 `list[int]`，3.10 起使用联合类型 `int | None`。

```python
from typing import Callable, TypedDict, TypeVar

T = TypeVar("T")
def first(items: list[T], default: T | None = None) -> T | None:
    return items[0] if items else default
class User(TypedDict):
    id: int
    name: str
def apply(items: list[int], fn: Callable[[int], str]) -> list[str]:
    return [fn(x) for x in items]
```

`TypeVar` 表达参数与返回值类型一致，`Generic` 可定义泛型类，`TypedDict` 描述具有固定键的字典，`Literal` 限定可选字面量，`Final` 声明不可重新绑定。前向引用可用字符串或 `from __future__ import annotations`；类型断言使用 `cast` 或 `isinstance` 收窄，`overload` 仅为静态检查提供多个签名。

## 6. 并发编程

### 6.1 线程与全局解释器锁

CPython 的全局解释器锁（GIL）保证同一时刻只有一个线程执行 Python 字节码，因此多线程无法在多个 CPU 核心上并行执行纯 Python 计算；但线程在等待 I/O 或调用会释放 GIL 的 C 扩展（如 NumPy、压缩库）时会释放 GIL，所以线程适合 I/O 密集型任务。共享可变状态时须使用 `threading.Lock`，否则会产生竞态条件。

```python
from concurrent.futures import ThreadPoolExecutor
import time

def fetch(url: str) -> str:
    time.sleep(0.2)          # 模拟网络等待，期间释放 GIL
    return url.upper()
with ThreadPoolExecutor(max_workers=3) as pool:
    print(list(pool.map(fetch, ["a", "b", "c"])))  # 约 0.2 秒完成
```

### 6.2 多进程

多进程为每个进程创建独立解释器与独立内存空间，绕过 GIL，适合 CPU 密集型计算。进程间不共享普通变量，参数与返回值通过序列化（pickle）传递，开销高于线程；入口脚本必须放在 `if __name__ == "__main__":` 保护下，以兼容 Windows 与 macOS 的 spawn 启动方式。

```python
from concurrent.futures import ProcessPoolExecutor

def heavy(n: int) -> int:
    return sum(i * i for i in range(n))
if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        print(list(pool.map(heavy, [2_000_000, 2_000_000])))
```

### 6.3 协程与 asyncio

`async def` 定义协程函数，`await` 挂起当前协程并把控制权交还事件循环。asyncio 是单线程协作式并发：只有遇到 `await` 时才会切换任务，因此不要在协程中直接调用阻塞的 `time.sleep` 或同步网络库，应使用 `asyncio.sleep`、异步驱动或 `asyncio.to_thread` 包装阻塞调用。

```python
import asyncio
async def fetch(name: str, delay: float) -> str:
    await asyncio.sleep(delay)
    return name
async def main() -> None:
    results = await asyncio.gather(fetch("A", 0.2), fetch("B", 0.1))
    print(results)  # ['A', 'B']，总耗时约 0.2 秒
asyncio.run(main())
```

| 模型 | 调度方式 | 内存开销 | 适用任务 | 并行执行 Python 计算 |
| --- | --- | --- | --- | --- |
| 线程 threading | 操作系统抢占式调度 | 较高，每线程约数 MB 栈 | I/O 密集、阻塞库封装 | 受 GIL 限制 |
| 进程 multiprocessing | 操作系统独立地址空间 | 最高，每进程独立解释器 | CPU 密集、隔离失败任务 | 可以 |
| 协程 asyncio | 事件循环协作式调度 | 低，单线程内大量并发 | 高并发网络 I/O | 不可以，需多进程配合 |

对于 $K$ 个耗时相近且互不依赖的 I/O 任务，串行总时间为 $\sum_{i=1}^{K} t_i$，理想并发总时间约为 $\max_i t_i$；对于 CPU 密集型任务，在 Amdahl 定律下加速比受串行部分比例 $s$ 限制：

$$S(N) = \frac{1}{s + \dfrac{1-s}{N}} \le \frac{1}{s}$$

## 7. 性能分析与优化

优化必须遵循“先测量、后修改、再验证”的闭环：用 `timeit` 比较微小代码片段的耗时，用 `cProfile` 找出函数级热点，用 `line_profiler` 定位逐行瓶颈，用 `tracemalloc` 分析内存分配。优先改进算法复杂度与数据结构，其次减少 Python 层循环、重复属性查找与临时对象，最后才考虑 C 扩展、NumPy 向量化或 Cython。

```python
import cProfile
import pstats

def work() -> int:
    return sum(i * i for i in range(500_000))
pr = cProfile.Profile()
pr.enable()
work()
pr.disable()
pstats.Stats(pr).sort_stats("cumtime").print_stats(5)
```

命令行可直接运行 `python -m cProfile -s cumtime script.py`。注意基准测试应在代表性数据规模与稳定环境中进行，微基准的小差异未必能推广到真实负载；优化后需重新运行测试并对比性能剖析报告，避免引入正确性缺陷。

## 8. 内存管理与垃圾回收

CPython 以引用计数为主要回收机制：每个对象记录引用数量，计数归零时立即释放。循环引用无法仅靠引用计数回收，因此 CPython 另设分代垃圾回收器，将对象分为第 0、1、2 代，按阈值触发扫描；可用 `gc.collect()` 手动回收，用 `gc.get_count()` 观察当前计数。`__slots__` 用固定槽位替代实例字典以节省内存，`weakref` 允许持有不增加引用计数的引用，避免缓存阻止对象释放。

```python
import gc
import sys
import tracemalloc
class Node:
    __slots__ = ("value", "next")
    def __init__(self, value: int):
        self.value = value
        self.next = None
gc.collect()
tracemalloc.start()
data = [Node(i) for i in range(100_000)]
print(sys.getsizeof(data), gc.get_count())
print(tracemalloc.get_traced_memory())
tracemalloc.stop()
```

在 64 位 CPython 中，列表本身仅保存对象指针，容量近似满足 $M_{\text{list}} \approx 56 + 8n$ 字节（$n$ 为长度，不含元素对象自身开销），列表还会按增长策略预分配额外容量。排查内存泄漏时，应区分“对象确实不可达”“缓存无界增长”“全局容器只增不减”与“循环引用或未取消回调”，再针对性修复。

## 9. 工程化与 pytest

可维护项目通常采用 `src/` 布局：源码放在 `src/包名/`，测试放在 `tests/`，配置集中在 `pyproject.toml`，并配合 `README`、`.gitignore` 与持续集成。开发工具链包括 pytest（测试）、pytest-cov（覆盖率）、ruff（检查与格式化）、mypy 或 pyright（静态类型检查）；这些工具应写入开发依赖并通过命令或配置统一执行。

```python
# tests/test_calc.py
import pytest

def mean(values: list[float]) -> float:
    if not values:
        raise ValueError("empty values")
    return sum(values) / len(values)
@pytest.fixture
def sample() -> list[int]:
    return [80, 90, 100]
def test_mean(sample):
    assert mean(sample) == pytest.approx(90)
@pytest.mark.parametrize("values, expected", [([1, 2], 1.5), ([5], 5)])
def test_mean_cases(values, expected):
    assert mean(values) == pytest.approx(expected)
def test_empty():
    with pytest.raises(ValueError, match="empty"):
        mean([])
```

`pytest` 自动发现 `test_*.py` 中的 `test_` 函数；fixture 提供可复用测试数据，`parametrize` 用表格化数据生成多组用例，`approx` 处理浮点误差，`raises` 校验异常类型与消息。测试应保持独立、可重复与快速，外部服务、时间、随机数与文件系统应通过依赖注入或 monkeypatch 隔离。

## 10. 打包发布与依赖管理

现代 Python 打包以 `pyproject.toml` 为唯一配置入口：`[build-system]` 声明构建后端（如 hatchling、setuptools），`[project]` 声明包名、版本、Python 版本约束与运行时依赖，可选依赖放入 `[project.optional-dependencies]`。构建产物包括源码包（sdist）与轮子（wheel）；wheel 是预构建分发包，安装更快。依赖解析应配合虚拟环境与锁定文件，发布前在干净环境中安装并运行测试。

```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
[project]
name = "my-package"
version = "0.1.0"
requires-python = ">=3.10"
dependencies = ["requests>=2.31,<3"]
[project.optional-dependencies]
dev = ["pytest>=8", "ruff>=0.6"]
```

```bash
python -m build
python -m twine upload dist/*
```

常见版本约束包括 `==1.4.2`（精确匹配）、`~=1.4.2`（大于等于 1.4.2 且小于 1.5）、`>=2.0,<3.0`（2.x 区间）。`pip`、`uv`、`poetry`、`pip-tools` 等工具可管理虚拟环境与锁定文件；生产部署应固定完整依赖树，定期审计漏洞，并为私有包配置受信索引。版本号遵循语义化版本约定：主版本表示不兼容变更，次版本表示向后兼容的功能新增，补丁版本表示向后兼容的修复。

## 11. 综合训练

### 练习

1. 编写生成器 `chunked(iterable, size)`，把任意可迭代对象按固定大小分块，要求不把输入一次性全部载入内存。
2. 编写装饰器 `memoize`，缓存函数返回值并支持 `functools.wraps`；再使用 `dataclass` 与 `property` 实现余额不可为负的 `Account` 类。
3. 使用 `asyncio.Semaphore(2)` 限制 5 个异步任务的并发数为 2，统计总耗时。

<details><summary>Check Solution</summary>

```python
# 1. 分块生成器
def chunked(iterable, size):
    chunk = []
    for item in iterable:
        chunk.append(item)
        if len(chunk) == size:
            yield chunk
            chunk = []
    if chunk:
        yield chunk
# 2. memoize 装饰器与 Account 数据类
import functools
from dataclasses import dataclass
def memoize(func):
    cache = {}
    @functools.wraps(func)
    def wrapper(*args):
        if args not in cache:
            cache[args] = func(*args)
        return cache[args]
    return wrapper

@dataclass
class Account:
    owner: str
    _balance: float = 0.0
    @property
    def balance(self) -> float:
        return self._balance
    def withdraw(self, amount: float) -> None:
        if amount <= 0 or amount > self._balance:
            raise ValueError("余额不足或金额非法")
        self._balance -= amount
# 3. asyncio 并发限流
import asyncio, time
async def job(i: int, sem: asyncio.Semaphore) -> int:
    async with sem:
        await asyncio.sleep(0.1)
        return i
async def main() -> None:
    sem = asyncio.Semaphore(2)
    start = time.perf_counter()
    result = await asyncio.gather(*(job(i, sem) for i in range(5)))
    print(result, round(time.perf_counter() - start, 2))
asyncio.run(main())
```

第 1 题只保留当前块，空间复杂度为 $O(\text{size})$，时间复杂度为 $O(n)$；若输入为空则不会产出任何块。第 2 题用参数元组作为缓存键，因此要求参数可哈希；装饰器内缓存生命周期与函数相同。第 3 题信号量容量为 2，5 个任务每个耗时 0.1 秒，分三批执行，理论耗时约 0.3 秒；并发时任务之间由事件循环切换，不需要线程。

</details>

4. 实现上下文管理器 `Timer`，用 `with Timer() as t:` 记录代码块耗时，退出时打印；说明 `__enter__` 的返回值如何绑定到 `as` 后的名字，以及 `__exit__` 返回 `True` 的后果。
5. 用 `typing` 写一个泛型函数 `first(seq: Sequence[T]) -> T`，返回序列第一个元素、空序列抛 `ValueError`；解释 `TypeVar` 的作用，并给出一个让静态检查器能推断返回类型的具体调用。

<details><summary>Check Solution</summary>

```python
# 4. 计时上下文管理器
import time

class Timer:
    def __enter__(self):
        self.start = time.perf_counter()
        return self                 # __enter__ 的返回值绑定到 as 后的 t
    def __exit__(self, exc_type, exc, tb):
        elapsed = time.perf_counter() - self.start
        print(f"耗时 {elapsed:.4f}s")
        return False                # 返回 False：不吞掉异常，让它继续向上传播

with Timer() as t:
    total = sum(range(10_000_000))
```

第 4 题中 `__enter__` 的返回值就是 `with ... as t` 中 `t` 的值，通常返回 `self` 或某种句柄；`__exit__` 的三个参数在无异常时都是 `None`，返回 `False`（或 `None`）表示**不抑制**异常，返回 `True` 则吞掉异常、代码块外的流程照常继续——生产代码几乎不应无差别返回 `True`，否则会掩盖真实错误。

```python
# 5. 泛型函数与 TypeVar
from typing import Sequence, TypeVar

T = TypeVar("T")

def first(seq: Sequence[T]) -> T:
    if not seq:
        raise ValueError("空序列没有第一个元素")
    return seq[0]

name: str = first(["Alice", "Bob"])      # 静态检查器推断 first 返回 str
count: int = first([1, 2, 3])            # 推断返回 int
```

第 5 题中 `TypeVar("T")` 声明一个类型变量，让 `first` 的入参与返回值共享同一个类型：传入 `list[str]` 时返回类型被推断为 `str`，传入 `list[int]` 时推断为 `int`，避免了把返回类型写成 `object` 或 `Any` 后丢失类型信息。`Sequence` 是只读协议，`list`、`tuple`、`str` 都满足；若需要可变序列则用 `MutableSequence`。空序列的判断在 `__len__` 为 0 时抛出 `ValueError`，调用方应提前校验或捕获。

</details>
