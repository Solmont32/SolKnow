---
title: "函数与模块化 (Functions & Modules)"
description: 一等函数、LEGB 作用域与闭包、装饰器与生成器原理，以及模块、包、虚拟环境与依赖管理
---

# 函数与模块化：一等函数、装饰器与工程组织

> **教材化导言**：在 Python 中，函数不是语法结构，而是**第一类对象（first-class object）**——可以赋值、传参、返回、被装饰。这一性质是闭包、装饰器、生成器乃至整个框架生态的根基。本页继[基础与容器](./basics)之后，讲解从函数语义到模块化工程的完整链路，前置知识：作用域的基本直觉与迭代概念。

<KnowledgeCard type="info" title="核心定义">

**函数对象**：`def f(...)` 语句在运行时创建一个 `function` 类型的对象，并把名字 `f` 绑定到它。函数对象持有 `__code__`（字节码）、`__globals__`（全局命名空间）、`__closure__`（闭包单元）与 `__defaults__`（默认参数）。

</KnowledgeCard>

---

## 1. 函数语义与参数传递

### 1.1 一等公民的表现

```python
def square(x):
    return x * x

fns = [abs, square]          # 放入容器
apply = lambda g, v: g(v)    # 作为参数与返回值
print(apply(square, 5))      # 25
```

### 1.2 参数的五种形态与绑定规则

```python
def f(a, b=2, *args, c, **kwargs):
    ...
```

绑定顺序（PEP 3102）：**位置参数 → 默认参数 → `*args`（位置可变）→ 仅关键字参数 → `**kwargs`（关键字可变）**。

<KnowledgeCard type="warning" title="可变默认参数">

默认值在**定义时**求值一次。切勿用 `[]`、`{}` 作默认值，应改用 `None` 哨兵（详见[基础与容器](./basics)例题 1）。

</KnowledgeCard>

### 1.3 作用域与 LEGB 规则

名字解析按 **L → E → G → B** 顺序：Local（函数内）、Enclosing（外层函数）、Global（模块级）、Builtins（内建）。

```python
x = "global"

def outer():
    x = "enclosing"
    def inner():
        nonlocal x        # 绑定到 outer 的 x
        x = "modified"
    inner()
    return x

print(outer())            # modified
print(x)                  # global（未被修改）
```

- `global` 声明用于在函数内修改模块级名字；`nonlocal` 用于修改外层函数变量。

### 1.4 闭包 (Closure)

**定义**：闭包是一个函数对象，连同其捕获的**自由变量**（free variables）的绑定环境。捕获是“按引用捕获”，故引用循环变量会得到最后一个值。

```python
def make_counters(n):
    # 每次迭代新建一个闭包，用默认参数捕获当前 i
    return [lambda x, i=i: x + i for i in range(n)]

print([c(0) for c in make_counters(3)])   # [0, 1, 2]
```

---

## 2. 装饰器、生成器与模块机制

### 2.1 装饰器原理

装饰器是**接收函数、返回函数**的高阶函数，`@deco` 等价于 `f = deco(f)`。

```python
import functools
import time

def timed(func):
    @functools.wraps(func)            # 保留原函数元数据
    def wrapper(*args, **kwargs):
        t0 = time.perf_counter()
        result = func(*args, **kwargs)
        cost = time.perf_counter() - t0
        print(f"{func.__name__}: {cost*1e3:.3f} ms")   # 埋点
        return result
    return wrapper

@timed
def slow_sum(n):
    return sum(range(n))

slow_sum(10_000_000)
```

<KnowledgeCard type="theorem" title="命题 2.1（装饰器可叠加性）">

带参数的装饰器工厂满足 `deco(p)(f)` 的单子式组合律，可安全叠加。

**证明**：设 `f: A → B`，每个装饰器 `d_i` 是 `(A→B) → (A→B)` 的映射。叠加 `d_n(…d_1(f)…)` 只是函数组合，保持类型签名 $A \to B$ 不变，故可任意嵌套。`functools.wraps` 保证 `__name__`、`__doc__` 等元数据不被破坏。

</KnowledgeCard>

### 2.2 生成器与 yield

含 `yield` 的函数调用后**不执行函数体**，而是返回生成器对象，实现惰性求值与状态保持。

```python
def fib():
    a, b = 0, 1
    while True:
        yield a          # 暂停并产出，保留局部状态
        a, b = b, a + b

from itertools import islice
print(list(islice(fib(), 8)))    # [0, 1, 1, 2, 3, 5, 8, 13]
```

- 生成器实现**迭代器协议**（`__iter__` 返回自身，`__next__` 推进至 `StopIteration`）。
- 空间复杂度：一次只驻留一个元素，$O(1)$ 额外内存（对比列表 $O(n)$）。

### 2.3 模块、包与 import 机制

- **模块**：`.py` 文件，导入时执行一次并缓存到 `sys.modules`。
- **包**：含 `__init__.py` 的目录（命名空间包可省略）。
- `import a.b` 导入的是**对象绑定**，`sys.path` 决定搜索顺序。

<KnowledgeCard type="warning" title="循环导入">

模块 A 顶层导入 B，B 顶层又导入 A，会导致部分初始化状态。解法：将导入下沉到函数内部，或抽取公共依赖到第三个模块。

</KnowledgeCard>

`__name__ == "__main__"` 使模块既能被导入、又能作为脚本运行：

```python
def main():
    print("running as script")

if __name__ == "__main__":
    main()      # 仅当直接执行本文件时进入，被 import 时不触发
```

### 2.4 虚拟环境与依赖管理

```bash
python -m venv .venv          # 创建隔离环境
.venv\Scripts\activate        # Windows 激活
pip install requests           # 安装依赖
pip freeze > requirements.txt  # 锁定版本
```

<KnowledgeCard type="tip" title="依赖管理演进">

`requirements.txt` 适合简单项目；现代工程更推荐 `pyproject.toml`（PEP 621）配合 Poetry / PDM / uv，以声明式方式管理依赖图与锁定文件。

</KnowledgeCard>

---

## 3. 代码实现：可缓存装饰器 + 生成器管道

```python
import functools
from itertools import islice

def memoize(func):
    """带缓存的装饰器：以参数元组为键，命中则直接返回。"""
    cache = {}
    @functools.wraps(func)
    def wrapper(*args):
        if args not in cache:          # 均摊 O(1) 哈希查找
            cache[args] = func(*args)
        return cache[args]
    return wrapper

@memoize
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

def primes():
    """惰性素数生成器（埃氏筛内存版，无界产出）。"""
    d = {}
    q = 2
    while True:
        if q not in d:                 # q 是素数
            d[q * q] = [q]
            yield q
        else:
            for p in d[q]:
                d.setdefault(p + q, []).append(p)
            del d[q]
        q += 1

if __name__ == "__main__":
    print(fib(30))                     # 832040，缓存后接近线性
    print(list(islice(primes(), 6)))   # [2, 3, 5, 7, 11, 13]
```

---

## 4. 教材化例题与解析

### 例题 1：手写带参数的装饰器

**题目**：实现 `@repeat(n)`，使被装饰函数被调用 1 次但重复执行 `n` 次，并保留原函数元数据。

<details>
<summary>Check Solution</summary>

```python
import functools

def repeat(n):
    def deco(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            result = None
            for _ in range(n):
                result = func(*args, **kwargs)
            return result
        return wrapper
    return deco

@repeat(3)
def hello(name):
    print(f"hi {name}")

hello("sol")     # 打印 3 次 hi sol
```

`repeat(n)` 返回真正的装饰器 `deco`，`functools.wraps` 保证 `hello.__name__ == "hello"`。

</details>

### 例题 2：闭包实现计数器

**题目**：写一个 `counter()` 函数，每次调用返回自增后的值，且外部无法直接修改内部计数。

<details>
<summary>Check Solution</summary>

```python
def counter():
    count = 0
    def inc():
        nonlocal count
        count += 1
        return count
    return inc

c = counter()
print(c(), c(), c())     # 1 2 3
```

`count` 是 `inc` 的自由变量，通过 `nonlocal` 修改；外部无法访问 `count`，实现了轻量封装。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：区分 `*args` 与解包

**题目**：说明 `f(*[1, 2])` 与 `def f(*args)` 中 `*` 的两处语义差异。

<details>
<summary>Check Solution</summary>

- 在**调用处**，`*` 是**解包 (unpacking)**：把序列拆成位置实参。
- 在**定义处**，`*args` 是**收集 (collecting)**：把多余位置实参打包成 tuple。

二者是逆运算，可组合为 `f(*args)` 完成透传。

</details>

### 练习 2：生成器实现批量分块

**题目**：实现 `chunks(iterable, size)`，把迭代器按固定大小切块，惰性产出。

<details>
<summary>Check Solution</summary>

```python
from itertools import islice

def chunks(iterable, size):
    it = iter(iterable)
    while chunk := list(islice(it, size)):   # 海象运算符，Python 3.8+
        yield chunk

print(list(chunks(range(7), 3)))   # [[0, 1, 2], [3, 4, 5], [6]]
```

每次都只从底层迭代器取 `size` 个元素，额外空间 $O(\text{size})$。

</details>
