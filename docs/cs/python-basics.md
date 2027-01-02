---
title: Python 基础教程
description: 面向零基础学习者的 Python 入门教材，覆盖解释器、类型、流程控制、容器、函数、模块、文件、异常、类与常用标准库。
---

# Python 基础教程

> 教材化导言：本教程面向没有编程经验或仅有少量编程经验的读者，目标是建立独立编写中小型 Python 程序的基础。内容涵盖解释器与运行方式、基本类型与运算符、流程控制、内置容器、函数与递归、模块与虚拟环境、文件与异常、类与对象入门、常用标准库以及调试与基础测试。前置知识仅为基本计算机操作与初中数学；已有编程经验者可将重点放在 Python 的语义细节与惯用写法上。

<KnowledgeCard type="info" title="核心定义">

Python 是一种**强类型、动态类型**的高级编程语言：每个值都有确定类型，变量名在运行期才绑定到对象，且不做隐式类型转换。程序由解释器编译为字节码后执行，强调可读性、开发效率与丰富的标准库。

</KnowledgeCard>

## 1. Python 解释器与运行方式

### 1.1 执行模型

Python 源代码先由解释器编译为字节码，再由虚拟机执行，因此兼具“编译为中间表示”和“运行时解释”两个阶段。最常见的实现是 CPython，它把字节码缓存到 `__pycache__` 目录的 `.pyc` 文件中。Python 中“一切皆对象”，变量名只是指向对象的引用。

| 实现 | 特点 | 典型用途 |
| --- | --- | --- |
| CPython | 官方参考实现，生态最完整 | 通用开发、Web 后端、数据分析 |
| PyPy | 内置即时编译（JIT） | 纯 Python 计算密集型程序 |
| MicroPython | 面向微控制器裁剪 | 嵌入式与硬件原型 |

### 1.2 运行方式与脚本入口

常见运行方式有交互式解释器、命令行执行单条语句与执行脚本文件。规范脚本通常把主逻辑放入 `main()`，并写成 `if __name__ == "__main__": main()`：直接执行 `python3 app.py` 时 `__name__` 为 `"__main__"`，`main()` 被调用；被其他模块导入时 `__name__` 为模块名 `"app"`，`main()` 不会自动执行。命名脚本时还应避免与 `random.py`、`json.py` 等标准库文件同名。

```bash
python3 --version            # 查看版本
python3 -c "print('hello')"  # 执行单条语句
python3 app.py               # 运行脚本
```

## 2. 变量、基本类型与运算符

### 2.1 变量与对象引用

赋值 `a = 10` 表示让名字 `a` 指向整数对象 10，而不是把值复制进固定盒子。对可变对象，多个名字可以指向同一对象并互相影响；对不可变对象，运算会产生新对象。判断是否为同一对象用 `is`，判断值是否相等用 `==`，除 `None` 和小整数缓存等场景外不应依赖 `is` 比较数值。

```python
a = [1, 2, 3]; b = a     # b 与 a 指向同一个列表
b.append(4)
print(a)                 # [1, 2, 3, 4]
x = 10
print(x, x + 1)          # 10 11，x 未被改变
```

### 2.2 基本类型

| 类型 | 示例 | 可变性 | 说明 |
| --- | --- | --- | --- |
| `int` | `42`、`10**100` | 不可变 | 任意精度整数 |
| `float` | `3.14`、`1.5e-3` | 不可变 | IEEE 754 双精度浮点数 |
| `bool` | `True`、`False` | 不可变 | 整数的子类，参与运算时为 1 或 0 |
| `str` | `"你好"` | 不可变 | Unicode 文本序列 |
| `bytes` | `b"abc"` | 不可变 | 原始字节序列 |
| `NoneType` | `None` | 不可变 | 表示“没有值” |

整数除法满足带余除法关系：

$$a = q \cdot b + r,\qquad 0 \le r < |b|$$

Python 的 `//` 向下取整，`%` 的符号与除数一致，`divmod(a, b)` 一次返回商和余数。浮点数存在二进制舍入误差，比较时通常使用 `math.isclose`。

```python
print(divmod(17, 5), divmod(-7, 3))             # (3, 2) (-3, 2)
print(0.1 + 0.2)                                # 0.30000000000000004
print("Python"[1:4], f"{'Python':>8}|{88:04d}")  # yth   Python|0088
```

### 2.3 运算符

运算符分为算术 `+ - * / // % **`、比较 `== != < <= > >=`（支持链式比较）、逻辑 `and or not`（短路求值）、成员 `in`/`not in` 与位运算 `& | ^ ~ << >>`；`/` 总返回浮点数，`//` 向下取整。

条件表达式写作 `a if cond else b`；`0 or "默认值"` 得到 `"默认值"`。优先级遵循“括号优先、幂运算高于乘除、乘除高于加减、比较高于逻辑”，不确定时直接加括号。

### 例题 1：数字拆分与闰年判断

编写 `split_digits(n)` 将三位正整数拆为百位、十位、个位并返回元组；编写 `is_leap(year)` 判断闰年，规则为：能被 4 整除但不能被 100 整除，或能被 400 整除。

<details><summary>Check Solution</summary>

```python
def split_digits(n: int) -> tuple[int, int, int]:
    hundreds, rest = divmod(n, 100)
    tens, ones = divmod(rest, 10)
    return hundreds, tens, ones

def is_leap(year: int) -> bool:
    return year % 4 == 0 and year % 100 != 0 or year % 400 == 0

print(split_digits(583), is_leap(1900), is_leap(2000))  # (5, 8, 3) False True
```

先用 `divmod(n, 100)` 同时得到百位与后两位，再对余数调用 `divmod(rest, 10)` 分离十位和个位。逻辑运算中 `and` 优先级高于 `or`，闰年条件语义正确。

</details>

## 3. 流程控制

### 3.1 条件分支

Python 用缩进而非花括号划分代码块。条件基于真值：`False`、`None`、数值 0、空字符串与空容器为假，其余对象通常为真。`if/elif/else` 自上而下匹配，命中一个分支后其余分支不再执行。

```python
def grade(score: int) -> str:
    if score >= 90: return "A"
    if score >= 80: return "B"
    if score >= 60: return "C"
    return "D"

level = "及格" if grade(75) != "D" else "不及格"
```

Python 3.10 及以上还提供 `match` 结构化模式匹配，初学阶段掌握 `if/elif/else` 与条件表达式即可覆盖多数需求。

### 3.2 循环与循环控制

`for` 遍历可迭代对象，`range(start, stop, step)` 生成左闭右开的整数序列；`while` 在条件为真时重复执行。`break` 结束整个循环，`continue` 跳过本轮剩余语句，循环的 `else` 子句在“未被 `break` 中断”时执行。遍历列表时不要直接增删元素，需要过滤时应构造新列表或遍历副本 `list(items)`。

```python
total = 0
for i in range(1, 11):
    if i % 2: total += i         # 跳过偶数
print(total)                     # 25
n = 1
while n ** 2 < 100: n += 1
print(n)                         # 10
```

### 例题 2：求最小满足条件的正整数

求最小的正整数 $n$，使得 $S_n = 1 + 2 + \cdots + n > 1000$，并输出 $S_n$。

<details><summary>Check Solution</summary>

```python
n = total = 0
while total <= 1000:
    n += 1
    total += n
print(n, total)   # 45 1035
```

由等差数列求和公式 $S_n = \dfrac{n(n+1)}{2}$，$S_{44} = 990$ 不满足条件，$S_{45} = 1035$ 首次超过 1000，因此答案为 45。循环写法无需记忆公式，并同时得到累加结果。

</details>

## 4. 容器类型与推导式

### 4.1 列表与元组

列表是可变、有序的动态数组；元组是不可变、有序序列，常用于固定记录或函数多返回值。列表切片返回浅拷贝，`nums[::-1]` 可反转序列；`remove` 删除首个匹配值，`pop` 按索引取出并删除元素。

```python
nums = [3, 1, 4]; nums.append(2); nums.sort()
first, *middle, last = nums
print(nums, first, middle, last)  # [1, 2, 3, 4] 1 [2, 3] 4
point = (2, 5); x, y = point
single = (1,)                     # 单元素元组必须带逗号
```

### 4.2 字典与集合

字典存储键值映射，键必须可哈希且唯一；集合存储不重复元素，常用于去重与集合运算。二者都基于哈希表，平均查找复杂度为 $O(1)$，最坏为 $O(n)$。用 `scores[key]` 访问不存在的键会抛出 `KeyError`，可用 `get`、`setdefault` 或 `collections.defaultdict` 避免。

| 容器 | 有序性 | 可变性 | 元素要求 | 典型用途 |
| --- | --- | --- | --- | --- |
| `list` | 有序 | 可变 | 无 | 序列、栈、队列 |
| `tuple` | 有序 | 不可变 | 无 | 固定记录、字典键 |
| `dict` | 插入有序 | 可变 | 键可哈希 | 映射、计数、缓存 |
| `set` | 无序 | 可变 | 元素可哈希 | 去重、成员判断、集合运算 |

```python
scores = {"Alice": 90, "Bob": 85}
print(scores.get("Cindy", 0), list(scores.items()))
a, b = {1, 2, 3}, {2, 3, 4}
print(a & b, a | b, a - b)        # {2, 3} {1, 2, 3, 4} {1}
```

列表不可哈希，不能放入集合或作为字典键，元组则可以。

### 4.3 推导式与生成器表达式

推导式用一行表达式构造容器，通常比显式循环更清晰；生成器表达式使用圆括号，惰性产生元素，适合大数据流。推导式可包含多个 `for` 子句，书写顺序与嵌套循环一致，但超过两层嵌套时应改用普通循环。

```python
squares = [x * x for x in range(10) if x % 2 == 0]
lookup = {x: x * x for x in range(1, 5)}
print(squares, lookup)                      # [0, 4, 16, 36, 64] {1: 1, 2: 4, 3: 9, 4: 16}
print({ch.lower() for ch in "Hello"})       # 集合推导式去重并转小写
print(sum(x * x for x in range(1, 101)))    # 生成器表达式，不构造列表
```

字典计数与排序常配合使用，例如 `sorted(freq.items(), key=lambda item: (-item[1], item[0]))` 可按次数降序、同频按字典序升序排列。

## 5. 函数、参数、作用域与递归

### 5.1 函数定义与参数传递

函数用 `def` 定义，可返回单个值或元组。参数传递采用对象引用传递：在函数内原地修改可变参数会影响外部对象，给形参重新赋值则不会改变外部名字的指向。参数形式包括位置参数、关键字参数、带默认值的参数（`def f(a=0)`）、收集位置参数的 `*args`、收集关键字参数的 `**kwargs`，以及 `*` 之后的仅关键字参数。

```python
def summarize(title, *values, sep=", "):
    return f"{title}: {sep.join(str(v) for v in values)}"

print(summarize("成绩", 90, 85, sep=" | "))  # 成绩: 90 | 85
```

默认参数只在函数定义时求值一次，因此不要用可变对象作默认值：`def add(item, bucket=[])` 中的列表会在多次调用间共享，正确写法是 `bucket=None` 并在函数体内初始化。

### 5.2 作用域与闭包

Python 查找名字遵循 LEGB 规则：局部作用域（Local）、嵌套函数作用域（Enclosing）、全局作用域（Global）、内置作用域（Built-in）。函数内对名字赋值会创建局部变量，除非用 `global` 或 `nonlocal` 声明。

```python
def make_counter():
    count = 0
    def step():
        nonlocal count
        count += 1
        return count
    return step

c = make_counter()
print(c(), c(), c())  # 1 2 3
```

内层函数捕获外层局部变量 `count` 形成闭包；即使 `make_counter` 已返回，被捕获的变量仍然存活。闭包是装饰器与回调函数的基础。

### 5.3 递归

递归函数包含基例（终止条件）与递归步（把问题缩小为同类子问题）。每次调用都会占用调用栈，CPython 默认递归深度约为 1000，超出会触发 `RecursionError`。递归适合树形结构遍历与分治问题，深度可能很大时应改用迭代与显式栈。

```python
from functools import lru_cache

def factorial(n: int) -> int:
    return 1 if n <= 1 else n * factorial(n - 1)

@lru_cache(maxsize=None)
def fib(n: int) -> int:
    return n if n < 2 else fib(n - 1) + fib(n - 2)
print(factorial(5), fib(50))   # 120 12586269025
```

斐波那契数列满足 $F_0 = 0$、$F_1 = 1$、$F_n = F_{n-1} + F_{n-2}$。朴素递归时间复杂度为 $O(2^n)$，使用 `lru_cache` 记忆化后降为 $O(n)$。

## 6. 模块、包与虚拟环境

### 6.1 模块与包

每个 `.py` 文件都是一个模块。包是带层级的目录，传统上需要 `__init__.py` 标记，Python 3.3 起也支持命名空间包。例如目录 `myapp/` 下有 `models.py` 与 `utils.py` 时，可在包外写 `from myapp.models import User` 和 `from myapp import utils` 进行绝对导入，避免 `from module import *` 污染命名空间。直接运行脚本时，脚本所在目录会加入 `sys.path` 首位；以模块方式运行 `python3 -m myapp.tools` 时，当前工作目录在导入路径中，包内相对导入更易生效。

### 6.2 虚拟环境与依赖管理

虚拟环境为每个项目隔离解释器与第三方库，避免全局依赖冲突。创建后激活环境，再使用其中的 `pip` 安装依赖：

```bash
python3 -m venv .venv
source .venv/bin/activate          # Linux / macOS
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install requests
pip freeze > requirements.txt
deactivate
```

优先执行 `python -m pip` 而非裸 `pip`，可确保包装到当前解释器对应的环境中。`requirements.txt` 记录依赖版本，便于他人复现环境。

## 7. 文件读写与异常处理

### 7.1 文件读写

`open` 的模式决定操作行为：`r` 只读（文件不存在时抛出 `FileNotFoundError`）、`w` 覆盖写、`a` 追加、`x` 排他创建（已存在则报错），附加 `b` 表示二进制模式。文本模式应显式指定 `encoding="utf-8"`，`with` 语句保证离开代码块时自动关闭文件。逐行迭代大文件不会一次性读入全部内容；`w` 模式会立即清空原文件，只在确认无需保留或已有备份时使用。

```python
from pathlib import Path
path = Path("scores.txt")
with path.open("w", encoding="utf-8") as f:
    f.write("Alice 90\nBob 85\n")
with path.open("r", encoding="utf-8") as f:
    for line in f:
        name, score = line.split()
        print(f"{name}: {int(score)}")
```

### 7.2 异常处理

异常处理的基本结构是 `try/except/else/finally`：`else` 在无异常时执行，`finally` 无论是否异常都会执行，常用于释放资源。应捕获具体异常类型，避免裸 `except` 吞掉编程错误。

```python
def parse_age(text: str) -> int:
    try:
        age = int(text)
    except ValueError as exc:
        raise ValueError(f"非法年龄输入：{text!r}") from exc
    else:
        if not 0 <= age <= 150:
            raise ValueError("年龄超出合理范围")
        return age

try:
    print(parse_age("abc"))
except ValueError as err:
    print(f"捕获异常：{err}")
```

自定义异常通常继承 `Exception` 并在消息中保留定位信息。`raise NewError(...) from exc` 可保留原始异常链，便于排查根因。

## 8. 类与对象入门

类是对象的模板，描述属性与方法；实例是按类创建的具体对象。`__init__` 在实例创建后初始化属性，`self` 指向当前实例，`super()` 调用父类实现。特殊方法如 `__repr__`、`__str__`、`__len__` 让对象接入内置函数与运算符。

```python
class Book:
    def __init__(self, title: str, pages: int):
        self.title, self.pages = title, pages
    def summary(self) -> str:
        return f"{self.title}，共 {self.pages} 页"
    def __repr__(self) -> str:
        return f"Book({self.title!r}, {self.pages!r})"

class EBook(Book):
    def __init__(self, title: str, pages: int, size_mb: float):
        super().__init__(title, pages)
        self.size_mb = size_mb
    def summary(self) -> str:
        return f"{super().summary()}，文件 {self.size_mb:.1f} MB"

book, ebook = Book("Python 入门", 320), EBook("Python 入门", 320, 8.5)
print(book, ebook.summary())  # Book('Python 入门', 320) Python 入门，共 320 页，文件 8.5 MB
```

封装把数据与操作数据的方法组织在类内，单下划线前缀表示非公开约定；继承让子类复用并扩展父类；多态让不同子类对同一方法名给出不同实现。进阶教程将系统讨论 `dataclass`、`property`、抽象基类与协议。

## 9. 常用标准库

常用标准库包括 `pathlib`（路径操作）、`json`（序列化）、`datetime`（日期时间）、`re`（正则）与 `collections`（`Counter`、`defaultdict`、`deque` 等专用容器），下面演示前四者的典型用法。

```python
from pathlib import Path
import json

base = Path("data"); base.mkdir(exist_ok=True)
file = base / "config.json"
config = {"name": "demo", "tags": ["python", "tips"]}
file.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding="utf-8")
loaded = json.loads(file.read_text(encoding="utf-8"))
print(loaded["tags"], list(base.glob("*.json")))
```

`Path` 用 `/` 拼接路径，自动适配操作系统分隔符。JSON 仅支持对象、数组、字符串、数字、布尔值与 `null`，自定义对象需先转换为可序列化结构。

```python
from datetime import datetime, timedelta
import re
now = datetime(2026, 3, 7, 14, 30)
print((now + timedelta(days=3, hours=2)).isoformat())  # 2026-03-10T16:30:00
print(datetime.strptime("2026-03-07", "%Y-%m-%d").date())
text = "订单 A1024 金额 128.50 元，订单 B2048 金额 99.00 元"
pattern = re.compile(r"订单\s+(?P<id>[A-Z]\d+)\s+金额\s+(?P<amount>\d+\.\d+)")
for m in pattern.finditer(text):
    print(m.group("id"), float(m.group("amount")))
```

正则表达式应使用原始字符串 `r"..."`，避免反斜杠被 Python 提前转义。涉及金额精确计算时应使用 `decimal.Decimal`，不要用二进制浮点数累计财务数据。

## 10. 调试与基础测试

### 10.1 调试手段

阅读 traceback 时从下往上看：最后一行是异常类型与消息，其上依次是调用栈。`logging` 比 `print` 更易控制级别与输出格式，生产代码应使用日志而非临时打印。交互式调试可在可疑位置插入 `breakpoint()` 进入 pdb，常用命令有 `n`（下一行）、`s`（进入函数）、`c`（继续）、`p expr`（打印表达式）、`l`（查看源码）、`q`（退出）。断言 `assert condition, message` 适合检查内部不变量，但优化模式 `python -O` 会移除断言，因此不能替代输入校验。

### 10.2 基础测试

自动化测试用于固定预期行为、防止回归。标准库 `unittest` 提供测试用例类与断言方法，测试文件通常命名为 `test_*.py`，可用 `python3 -m unittest discover` 自动发现执行。测试应覆盖正常路径、边界输入与异常路径；一个测试只验证一个清晰行为，命名要说明场景与期望。

```python
# test_text.py
import unittest

def normalize_name(name: str) -> str:
    return " ".join(part.capitalize() for part in name.split())

class TestNormalizeName(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(normalize_name("  alice   smith "), "Alice Smith")
    def test_empty(self):
        self.assertEqual(normalize_name("   "), "")
    def test_invalid(self):
        with self.assertRaises(AttributeError):
            normalize_name(None)

if __name__ == "__main__":
    unittest.main()
```

## 11. 小结与练习

本教程形成了 Python 基础语法的完整闭环：用类型、容器与流程控制表达数据与逻辑，用函数与模块组织代码，用文件、异常与类处理真实输入，用标准库与测试提升效率与可靠性。建议先独立完成下面的练习，再继续学习迭代器、装饰器与并发等进阶主题。

### 练习

1. 编写 `second_largest(nums)`，返回列表中严格第二大的数；若不存在则返回 `None`，要求不使用排序。
2. 文本文件 `access.log` 每行格式为 `IP 路径 状态码`。统计状态码为 200 的请求数，并输出出现次数最多的 IP。
3. 使用 `pathlib` 与 `json` 将字典列表写入 `students.json`，再读回并按成绩降序打印姓名。

<details><summary>Check Solution</summary>

```python
# 1. 一次遍历维护最大值与严格次大值
def second_largest(nums):
    first = second = None
    for x in nums:
        if first is None or x > first:
            second = first if x != first else second
            first = x
        elif x != first and (second is None or x > second):
            second = x
    return second

# 2. 文件统计
from collections import Counter
ok, ips = 0, Counter()
with open("access.log", encoding="utf-8") as f:
    for ip, _, status in map(str.split, f):
        if status == "200":
            ok += 1; ips[ip] += 1
print(ok, ips.most_common(1))

# 3. JSON 读写
from pathlib import Path
import json
students = [{"name": "Alice", "score": 90}, {"name": "Bob", "score": 85}]
path = Path("students.json")
path.write_text(json.dumps(students, ensure_ascii=False, indent=2))
rows = sorted(json.loads(path.read_text(encoding="utf-8")), key=lambda s: s["score"], reverse=True)
print([(s["name"], s["score"]) for s in rows])
```

第 1 题仅当新元素严格大于当前最大值时更新次大值，并跳过与最大值相等的重复元素；空列表或只有一个不同值时应返回 `None`。第 2 题若文件为空，`most_common(1)` 返回空列表，调用方需处理无数据情形。第 3 题使用 `ensure_ascii=False` 保留中文，`reverse=True` 实现降序。

</details>

4. 统计字符串 `text` 中每个单词出现的次数，并按次数降序、同频按字典序升序输出前 3 个单词（忽略大小写与标点，单词以空格分隔）。
5. 编写装饰器 `count_calls`，统计被装饰函数被调用的次数，并让每次调用后可通过属性或函数读取累计次数；用它对一个简单函数做三次调用并验证计数。

<details><summary>Check Solution</summary>

```python
# 4. 词频统计（Counter + 排序）
from collections import Counter
import re

text = "the quick brown fox jumps over the lazy dog the fox"
words = re.findall(r"[a-z]+", text.lower())
top3 = Counter(words).most_common()[:3]
# 同频按字典序：先按 -次数 再按 单词
top3 = sorted(Counter(words).items(), key=lambda kv: (-kv[1], kv[0]))[:3]
print(top3)   # [('the', 3), ('fox', 2), ('brown', 1)]
```

第 4 题用 `re.findall(r"[a-z]+", ...)` 去掉标点并统一小写，`Counter.most_common()` 默认已按次数降序，但同频元素顺序不保证字典序；需要「次数降序、同频字典序升序」时改用 `sorted(items, key=lambda kv: (-kv[1], kv[0]))`，负号让次数大的排在前面。

```python
# 5. 计数装饰器（闭包 + 函数属性）
def count_calls(func):
    def wrapper(*args, **kwargs):
        wrapper.count += 1
        return func(*args, **kwargs)
    wrapper.count = 0            # 用闭包变量 wrapper.count 保存状态
    return wrapper

@count_calls
def greet(name):
    return f"hello, {name}"

for _ in range(3):
    greet("SolKnow")
print(greet.count)   # 3
```

第 5 题把计数存放在装饰器返回的 `wrapper` 函数对象的属性上，避免了在闭包内用 `nonlocal` 声明；`wrapper.count` 对调用方通过 `greet.count` 可见。若要支持多个函数各自计数，装饰器为每次装饰生成独立的 `wrapper`，互不干扰。这一模式是「装饰器 + 闭包」的最小组合，进阶教程会进一步讨论带参数的装饰器与 `functools.wraps` 保留元信息。

</details>
