---
title: STL 概览 (STL)
description: C++ 标准模板库的六大组件、迭代器分类与失效规则、容器选型与适配器，附可运行代码与例题
---

# STL 概览：容器、迭代器与算法的泛型契约

> **教材化导言**：STL (Standard Template Library) 是泛型编程的典范：它把**数据结构**与**算法**用**迭代器**这一中间层解耦，使得 $M$ 个容器与 $N$ 个算法只需 $M + N$ 份代码。理解 STL 的关键不是背 API，而是掌握迭代器**分类**（能力契约）与容器**复杂度保证**。本页是竞赛实战[数据结构总览](/docs/ds/index)的入口，重点页面见 [Map 与 Set](./map-set)。前置知识：C++ 模板与作用域基础。

<KnowledgeCard type="info" title="体系化标准">

STL 的每个组件都给出了**复杂度保证 (complexity guarantee)** 与**迭代器能力级别 (iterator category)**，这是它与“手写容器”的本质区别。本页所有结论均标注标准所承诺的渐近复杂度，并区分“保证”与“实现相关”。

</KnowledgeCard>

---

## 1. 六大组件

| 组件 | 角色 | 例子 |
| --- | --- | --- |
| 容器 (Container) | 数据存储 | `vector`、`map`、`list` |
| 算法 (Algorithm) | 数据处理 | `sort`、`lower_bound` |
| 迭代器 (Iterator) | 连接二者的胶水 | `begin()`、`end()` |
| 仿函数 (Functor) | 策略定制 | `less<int>`、`greater<int>` |
| 适配器 (Adapter) | 接口转换 | `stack`、`priority_queue` |
| 分配器 (Allocator) | 内存管理 | `std::allocator` |

<KnowledgeCard type="tip" title="半开区间约定">

STL 算法统一使用**半开区间** `[first, last)`：`begin()` 指向首元素（含），`end()` 指向尾后（不含）。这一约定让空区间判定 `first == last`、循环边界都变得统一优雅。

</KnowledgeCard>

---

## 2. 迭代器分类与失效规则

### 2.1 五类迭代器（能力递增）

1. **输入迭代器 (Input)**：单遍读取，如 `istream_iterator`。
2. **输出迭代器 (Output)**：单遍写入，如 `ostream_iterator`。
3. **前向迭代器 (Forward)**：多遍读写，可多次遍历，如 `forward_list`。
4. **双向迭代器 (Bidirectional)**：可 `--`，如 `map`、`list`。
5. **随机访问迭代器 (Random Access)**：$O(1)$ 任意跳转，如 `vector`、`deque`。

<KnowledgeCard type="theorem" title="命题 2.1（算法复杂度依赖迭代器类别）">

`std::sort` 通过 `std::iterator_traits` 在**编译期**分派：对随机访问迭代器采用内省排序 $O(n\log n)$；对仅支持双向迭代器的序列只能调用 `std::list::sort` 的归并方案。故**容器提供了什么级别的迭代器，决定了哪些算法可用**。

</KnowledgeCard>

### 2.2 迭代器失效 (Invalidation)

| 容器 | 插入 | 删除 |
| --- | --- | --- |
| `vector` | 触发扩容则**全部失效**，否则尾部之后失效 | 被删点之后全部失效 |
| `deque` | 两端插入通常不失效（迭代器可能失效） | 中间删除全部失效 |
| `list` | 不失效 | 仅被删节点失效 |
| `map` / `set` | 不失效 | 仅被删节点失效 |
| `unordered_map` | **rehash 则全部失效** | 仅被删节点失效 |

<KnowledgeCard type="warning" title="经典悬垂错误">

```cpp
std::vector<int> v = {1, 2, 3};
for (auto it = v.begin(); it != v.end(); ++it) {
    if (*it == 2) v.push_back(9);   // 可能扩容 → it 悬垂，UB！
}
```

遍历中修改 `vector` 需先预留容量 `v.reserve(n)`，或改用下标 + 记录 size 的方式。

</KnowledgeCard>

---

## 3. 容器分类与选型

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Layers class="solknow-icon" /> 序列容器 (Sequence)</h3>
    <ul>
      <li><code>vector</code>：动态数组，随机访问 $O(1)$，尾插均摊 $O(1)$</li>
      <li><code>array</code>：定长数组，零开销封装</li>
      <li><code>deque</code>：双端队列，两端 $O(1)$</li>
      <li><code>list</code> / <code>forward_list</code>：链表，中间插删 $O(1)$</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><TreeDeciduous class="solknow-icon" /> 关联容器 (Associative)</h3>
    <ul>
      <li><code>map</code> / <code>set</code>：红黑树，有序，$O(\log n)$</li>
      <li><code>multimap</code> / <code>multiset</code>：允许重复键</li>
      <li><code>unordered_map</code> / <code>unordered_set</code>：哈希表，均摊 $O(1)$</li>
    </ul>
  </div>
</div>

<KnowledgeCard type="complexity" title="选型速查">

- 要**随机访问**且以追加为主 → `vector`。
- 要**有序**遍历 / 前驱后继 → `map` / `set`。
- 只要**快速查找**且无需有序 → `unordered_map` / `unordered_set`。
- 频繁在**中间**插删且已知位置 → `list`。

</KnowledgeCard>

---

## 4. 容器适配器

适配器在底层容器之上**限制接口**，实现抽象数据类型：

```cpp
#include <stack>
#include <queue>

std::stack<int> st;                       // 默认基于 deque，LIFO
std::queue<int> q;                        // 默认基于 deque，FIFO
std::priority_queue<int> pq;              // 默认基于 vector + 大根堆
std::priority_queue<int, std::vector<int>, std::greater<int>> minpq;  // 小根堆

st.push(1); st.push(2);
int top = st.top();                        // 2
pq.push(3); pq.push(1); pq.push(2);
int mx = pq.top();                         // 3
```

<KnowledgeCard type="tip" title="用连续容器提升局部性">

`priority_queue` 默认底层是 `vector`，堆是隐式完全二叉树、连续存储，缓存命中率高于链式结构。若需自定义底层，可显式传入 `std::deque` 或 `std::vector`。

</KnowledgeCard>

---

## 5. 算法与仿函数

STL `<algorithm>` 提供约百个泛型算法，核心要义是“**算法不关心容器，只关心迭代器**”：

```cpp
#include <algorithm>
#include <vector>
#include <numeric>

std::vector<int> v{5, 2, 8, 1, 9};

std::sort(v.begin(), v.end());                       // O(n log n)，随机访问
auto it = std::lower_bound(v.begin(), v.end(), 8);   // 有序区间二分 O(log n)
int s = std::accumulate(v.begin(), v.end(), 0);      // 求和

int a[5] = {1, 2, 3, 4, 5};
bool sorted = std::is_sorted(a, a + 5);
```

```bash
# 编译命令（需 C++17 或更高）
g++ -std=c++17 -O2 -o demo demo.cpp && ./demo
```

<KnowledgeCard type="warning" title="严格弱序 (Strict Weak Ordering)">

传给排序 / 关联容器的比较器必须满足**严格弱序**：对任意 $a,b,c$，

- 不可反自反性：`comp(a, a) == false`；
- 传递性：`comp(a,b) && comp(b,c) ⇒ comp(a,c)`；
- 不可比传递性：`!comp(a,b) && !comp(b,a)` 构成等价关系且可传递。

**违反者行为未定义 (UB)**，常见错误是写 `a <= b`（应为 `a < b`），或在比较中修改对象。

</KnowledgeCard>

---

## 6. 代码实现：泛型去重 + 词频统计

```cpp
#include <algorithm>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

int main() {
    // 1) 泛型去重：先排序，再用 unique + erase 消除相邻重复
    std::vector<int> v{3, 1, 3, 2, 1, 2, 2};
    std::sort(v.begin(), v.end());                 // O(n log n)
    v.erase(std::unique(v.begin(), v.end()), v.end()); // O(n)
    // v == {1, 2, 3}

    // 2) 词频统计：map 自动按键排序，operator[] 方便累加
    std::istringstream text("the quick the lazy the dog");
    std::map<std::string, int> freq;               // 红黑树，O(log n) 插入
    std::string word;
    while (text >> word) freq[word]++;             // 注意 operator[] 会默认插入

    for (const auto& [w, c] : freq) {              // C++17 结构化绑定
        std::cout << w << ": " << c << "\n";
    }
    return 0;
}
```

<KnowledgeCard type="danger" title="operator[] 的插入副作用">

`m[key]` 在键不存在时**默认构造并插入**键值对（值为 `int` 则为 0）。若只想查询，请用 `m.find(key)` 或 `m.at(key)`（越界抛异常），否则会悄悄污染容器，也可能破坏“只读查询”的语义。

</KnowledgeCard>

---

## 7. 教材化例题与解析

### 例题 1：迭代器失效定位

**题目**：下面代码在删除偶数时为何会崩溃？如何修正？

```cpp
std::vector<int> v{1, 2, 3, 4};
for (auto it = v.begin(); it != v.end(); ++it)
    if (*it % 2 == 0) v.erase(it);      // 崩溃
```

<details>
<summary>Check Solution</summary>

`erase(it)` 使 `it` 及其之后的所有迭代器失效，随后 `++it` 访问已失效迭代器，属 UB。

**修正**：使用返回新迭代器的 `erase`：

```cpp
for (auto it = v.begin(); it != v.end(); )
    it = (*it % 2 == 0) ? v.erase(it) : it + 1;
```

或直接用 `std::remove_if` 配合 `erase`：

```cpp
v.erase(std::remove_if(v.begin(), v.end(),
                       [](int x){ return x % 2 == 0; }), v.end());
```

</details>

### 例题 2：自定义比较器

**题目**：按字符串长度降序、长度相同按字典序升序排列，写出比较器。

<details>
<summary>Check Solution</summary>

```cpp
std::sort(words.begin(), words.end(),
          [](const std::string& a, const std::string& b) {
              if (a.size() != b.size()) return a.size() > b.size();  // 长度降序
              return a < b;                                           // 字典序升序
          });
```

比较器满足严格弱序：长度相等时退化为 `<`，避免了 `a.size() >= b.size()` 这类破坏反自反性的写法。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：容器选型

**题目**：需要“频繁按 key 查找 + 偶尔按 key 从小到大遍历”，应选 `unordered_map` 还是 `map`？

<details>
<summary>Check Solution</summary>

选 `map`。`unordered_map` 遍历顺序由哈希决定，无法有序输出；`map` 基于红黑树，中序遍历天然有序，查找仍为 $O(\log n)$，同时满足两类需求。

</details>

### 练习 2：适配器复用

**题目**：如何用 `vector` 与算法手工模拟一个支持 `top()` 的大根堆？

<details>
<summary>Check Solution</summary>

```cpp
#include <algorithm>
#include <functional>
#include <vector>

std::vector<int> h{3, 1, 4, 1, 5};
std::make_heap(h.begin(), h.end());        // 默认 less → 大根堆
h.push_back(9);
std::push_heap(h.begin(), h.end());        // 上浮
int top = h.front();                       // 9
std::pop_heap(h.begin(), h.end());         // 堆顶移到末尾
h.pop_back();                              // 真正移除
```

`push_heap` / `pop_heap` 均为 $O(\log n)$，`make_heap` 为 $O(n)$。

</details>
