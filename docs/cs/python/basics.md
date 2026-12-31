---
title: Python 基础与容器 (Basics)
description: 从 id/type/value 对象模型到 list/tuple/dict/set 底层实现与复杂度分析的 Python 基石教程
---

# Python 基础与容器：对象模型与内建数据结构

> **教材化导言**：Python 的一切语法糖都建立在“名字绑定到对象”这一唯一语义之上。理解 `id / type / value` 三元组、可变与不可变的区别，以及内建容器的内存布局，是写出可预测、可优化 Python 代码的前提。本页是 Python 板块的第一站，前置知识：任意语言的变量与循环概念。

<KnowledgeCard type="info" title="核心定义">

**对象模型**：程序中的每个值都是一个对象，具有唯一身份 `id`（CPython 中即内存地址）、类型 `type` 与值 `value`。**变量不是容器，而是名字（name）到对象的绑定**；赋值 `a = b` 使 `a` 与 `b` 指向同一对象，而非复制其值。

</KnowledgeCard>

---

## 1. 对象模型与引用语义

### 1.1 身份、类型与值

在 CPython 中，所有对象都以内核结构 `PyObject` 开头，其定义可简化为：

```c
typedef struct _object {
    Py_ssize_t ob_refcnt;   // 引用计数
    struct _typeobject *ob_type;  // 类型对象指针
} PyObject;
```

由此引出对象模型的三条判据：

- `id(x)`：返回对象身份（地址）。同一存活对象在同一时刻 `id` 恒定。
- `type(x)`：返回对象所属类型，决定其可用的属性与算子。
- `x == y`：调用 `x.__eq__(y)`，比较**值**；`x is y`：比较**身份**。

<KnowledgeCard type="theorem" title="命题 1.1（is 与 == 的关系）">

若 `x is y`，则必有 `x == y`（在 `__eq__` 与 `__hash__` 保持一致且自反的前提下）。逆命题不成立。

**证明**：`x is y` 表示二者是同一对象，即 `id(x) == id(y)`。任何满足自反性的等价关系都满足 `x == x`，故 `x == y`。逆命题的反例：整数 `1000 == 1000` 为真，但两个独立的 `1000` 对象 `is` 比较可能为假（CPython 仅缓存 $[-5, 256]$ 的小整数）。

</KnowledgeCard>

### 1.2 可变与不可变

- **不可变 (immutable)**：`int / float / str / tuple / frozenset`。对象一旦创建，其值不可改变；所有“修改”都产生新对象。
- **可变 (mutable)**：`list / dict / set / bytearray`。可就地修改。

**关键推论**：不可变对象可作为字典键或集合元素（因为其 `__hash__` 稳定）；可变对象默认不可哈希，因其哈希值可能随修改而漂移。

### 1.3 引用语义与函数传参

Python 的传参是“**按对象引用传递 (pass by object reference)**”：函数形参绑定到实参所指对象。

```python
def buggy_append(x, item):
    x = x + [item]   # 重新绑定，不影响调用方

def correct_append(x, item):
    x.append(item)   # 就地修改，影响调用方

a = []
buggy_append(a, 1)     # a 仍为 []
correct_append(a, 1)   # a 变为 [1]
```

---

## 2. 容器机制、内存布局与复杂度分析

<KnowledgeCard type="complexity" title="内建容器复杂度总表">

| 结构 | 查找 | 插入(尾部) | 插入(中间) | 删除 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `list` | $O(1)$ 下标 / $O(n)$ 值 | 均摊 $O(1)$ | $O(n)$ | $O(n)$ | 动态数组 |
| `tuple` | $O(1)$ | 不可变 | 不可变 | 不可变 | 定长数组 |
| `dict` | 均摊 $O(1)$ | 均摊 $O(1)$ | — | 均摊 $O(1)$ | 哈希表（开放寻址） |
| `set` | 均摊 $O(1)$ | 均摊 $O(1)$ | — | 均摊 $O(1)$ | 哈希表（仅键） |

</KnowledgeCard>

### 2.1 list：几何增长的动态数组

`list` 底层是一段**连续指针数组** `PyObject **ob_item`，另维护 `size` 与 `allocated`。

**均摊复杂度证明**：设扩容系数 $k > 1$，从容量 1 开始连续 `append` $n$ 次。触发扩容的代价之和为 $1 + k + k^2 + \dots + k^{\lfloor \log_k n \rfloor} = \dfrac{k^{\log_k n + 1} - 1}{k - 1} \approx \dfrac{k}{k-1}\,n = O(n)$。均摊到每次 `append` 为 $O(1)$。

### 2.2 dict / set：哈希表与冲突消解

CPython 3.6+ 的 `dict` 采用“**稀疏索引表 + 密集条目数组**”结构：

- `indices`：大小为 $2^k$ 的稀疏索引数组（开放寻址，探测序列为 `(i*5+1) & mask`）。
- `entries`：按插入顺序存放 `(hash, key, value)` 的密集数组。

该设计使 `dict` **保持插入顺序**，且删除可靠（通过 `DKIX_DUMMY` 标记）。**负载因子**超过 $2/3$ 时触发 `rehash`。

- **查找期望复杂度**：在均匀哈希假设下，成功查找期望探测次数为 $\Theta(1/(1-\alpha))$，其中 $\alpha$ 为负载因子。由于 $\alpha \le 2/3$，期望为常数。

### 2.3 切片与推导式

- **切片** `lst[a:b:c]` 生成**浅拷贝**的新 list，代价 $O(k)$（$k$ 为切片长度）。
- **推导式** `[f(x) for x in it if p(x)]` 由编译器优化为等价的 `for` 循环 + `append`，比显式循环略快，但**不降低渐近复杂度**。

<KnowledgeCard type="warning" title="浅拷贝陷阱">

`b = a[:]` 或 `copy.copy(a)` 只复制最外层容器。若元素本身是可变对象（如嵌套 list），修改 `b[i]` 会**同时影响 `a`**。需深拷贝请用 `copy.deepcopy`（代价与嵌套规模成正比）。

</KnowledgeCard>

---

## 3. 代码实现：一个带统计功能的容器包装

```python
from collections import Counter

class Bag:
    """基于 dict 的多重集：记录元素出现次数，并支持均摊 O(1) 增删。"""

    def __init__(self, iterable=None):
        # dict 的键为元素，值为计数；均摊 O(1) 的计数更新
        self._c = Counter(iterable or [])

    def add(self, item):
        self._c[item] += 1          # 均摊 O(1)

    def discard(self, item):
        if item in self._c:         # 均摊 O(1) 成员检查
            self._c[item] -= 1
            if self._c[item] <= 0:
                del self._c[item]   # 均摊 O(1)

    def count(self, item):
        return self._c.get(item, 0) # 均摊 O(1)

    def __len__(self):
        return sum(self._c.values())  # O(d)，d 为不同元素个数

    def __repr__(self):
        return f"Bag({dict(self._c)})"


if __name__ == "__main__":
    b = Bag("abracadabra")
    print(b)                    # Bag({'a': 5, 'b': 2, 'r': 2, 'c': 1, 'd': 1})
    print(b.count("a"))         # 5
    b.discard("a")
    print(len(b))               # 10
```

<KnowledgeCard type="tip" title="关于 GIL 的前置认知">

CPython 中同一进程内**同一时刻只有一个线程执行 Python 字节码**，这一全局锁称为 **GIL (Global Interpreter Lock)**。它简化了内存管理与引用计数的线程安全，但也意味着纯 Python 计算无法靠多线程并行加速。GIL 的完整讨论见[进阶特性](./advanced)。

</KnowledgeCard>

---

## 4. 教材化例题与解析

### 例题 1：默认参数的陷阱

**题目**：解释下列代码为何输出 `[1, 2, 3]`，并给出修复方案。

```python
def acc(x, box=[]):
    box.append(x)
    return box

print(acc(1), acc(2), acc(3))
```

<details>
<summary>Check Solution</summary>

**原因**：默认参数表达式**只在函数定义时求值一次**，`box` 指向同一可变 list 对象并跨调用复用。

**修复**：

```python
def acc(x, box=None):
    if box is None:
        box = []
    box.append(x)
    return box
```

用 `None` 哨兵把“缺省”与“空容器”区分开，每次调用新建容器。

</details>

### 例题 2：验证 dict 的插入顺序与哈希

**题目**：写出代码，验证 `dict` 保持插入顺序，并说明为何 `set` 不保证顺序。

<details>
<summary>Check Solution</summary>

```python
d = {}
for ch in "python":
    d[ch] = d.get(ch, 0) + 1
print(list(d))   # ['p', 'y', 't', 'h', 'o', 'n']，严格等于插入顺序

s = {3, 1, 2}
print(list(s))   # 顺序取决于元素哈希值与槽位，通常与插入顺序无关
```

`dict` 的 `entries` 数组按插入追加，因此遍历有序；`set` 只有稀疏哈希表、无独立条目数组，遍历顺序由哈希槽位决定，故无序。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：复杂度辨析

**题目**：判断以下操作的时间复杂度并说明理由：`lst.insert(0, x)`、`x in lst`、`d[x]`（d 为 dict）、`t + (x,)`（t 为 tuple）。

<details>
<summary>Check Solution</summary>

- `lst.insert(0, x)`：$O(n)$，需把全部后继元素后移一位。
- `x in lst`：$O(n)$，线性扫描。
- `d[x]`：均摊 $O(1)$，哈希定位。
- `t + (x,)`：$O(n)$，tuple 不可变，拼接必然整体复制。

</details>

### 练习 2：引用语义实现就地去重

**题目**：实现函数 `dedup_inplace(nums)`，在不新建列表的前提下删除其中的重复元素，并**保留首次出现顺序**。

<details>
<summary>Check Solution</summary>

```python
def dedup_inplace(nums):
    seen = set()
    write = 0
    for x in nums:
        if x not in seen:      # 均摊 O(1)
            seen.add(x)
            nums[write] = x    # 就地覆盖
            write += 1
    del nums[write:]           # 截断多余尾部
    return nums

nums = [1, 2, 2, 3, 1, 4]
print(dedup_inplace(nums))     # [1, 2, 3, 4]
```

总时间 $O(n)$，原地操作仅用了 `write` 指针，额外空间为 `seen` 集合。

</details>
