---
title: STL 容器与算法详解 (STL Containers & Algorithms)
description: 容器底层数据结构、复杂度表、迭代器失效规则、分配器与算法库的工程化讲解
---

# STL 容器与算法详解：从数据结构到复杂度保证

> **教材化导言**：标准模板库 (STL) 是「泛型编程 + 复杂度契约」的典范。它把「数据结构」与「算法」通过迭代器解耦，使 $M$ 个容器与 $N$ 个算法只需 $O(M+N)$ 的组合即可协作。本页将逐个剖析 `vector` / `list` / `deque` / `map` / `set` / `unordered_*` 的底层数据结构与复杂度，建立迭代器失效规则，并推导 `vector` 几何增长的均摊复杂度。掌握本页后，你能为任意场景选出正确的容器，并避免迭代器失效这类隐蔽 bug。

<KnowledgeCard type="info" title="核心定义">

**容器 (Container)**：管理一组元素的对象，负责元素的存储与生命周期。

**迭代器 (Iterator)**：在容器上泛化的「指针」，提供统一的遍历接口，并按其能力分为五类：输入、输出、前向、双向、随机访问。

**分配器 (Allocator)**：将容器的「内存分配 / 释放」策略参数化，默认 `std::allocator` 使用 `::operator new`。

**算法 (Algorithm)**：作用于迭代器区间的函数模板，不直接依赖具体容器类型（迭代器解耦原则）。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 容器分类

- **序列容器 (Sequence)**：`vector`、`deque`、`list`、`forward_list`、`array`。
- **关联容器 (Associative)**：`set` / `map`（红黑树，有序）、`multiset` / `multimap`。
- **无序关联容器 (Unordered)**：`unordered_set` / `unordered_map`（哈希表）。
- **容器适配器 (Adapter)**：`stack`、`queue`、`priority_queue`。

### 1.2 vector 几何增长的均摊复杂度定理

**定理 (Amortized O(1) push_back)**：设 `vector` 在容量不足时按因子 $k > 1$ 扩容（$k$ 常取 1.5 或 2），则对 $n$ 次 `push_back`，总拷贝次数为 $O(n)$，单次**均摊**复杂度为 $O(1)$。

**证明**：设初始容量为 $1$。第 $i$ 次扩容发生在容量为 $k^{i}$ 时，拷贝成本为 $k^{i}$。总成本：

$$
T(n) = \sum_{i=0}^{\lfloor \log_k n \rfloor} k^{i} = \frac{k^{\lfloor \log_k n \rfloor + 1} - 1}{k - 1} \le \frac{k n - 1}{k - 1} = O(n)
$$

故每次操作的均摊成本为 $T(n)/n = O(1)$。$\blacksquare$

**推论**：若增长因子为 $k=1$（每次只 +1 容量），则总成本为 $\sum_{i=1}^{n} i = O(n^2)$，均摊退化为 $O(n)$。这就是「必须几何增长」的根据。

### 1.3 Erase-Remove 惯用法的正确性

`std::remove` 并不真正删除元素，而是把「保留元素」前移，返回新逻辑末尾迭代器；随后 `container.erase` 删除尾段。

**命题**：`v.erase(std::remove(v.begin(), v.end(), x), v.end())` 等价于删除所有等于 `x` 的元素，且保持其余元素相对顺序。

证明：`remove` 采用双指针原地压缩，稳定地将不等于 `x` 的元素按原顺序写入前缀；返回值指向压缩后的新末尾。`erase` 删除 `[新末尾, 原末尾)`，故整体效果为「稳定删除」。$\blacksquare$

---

## 2. 底层数据结构、复杂度与失效规则 (Complexity & Invalidation)

### 2.1 容器底层结构与复杂度

| 容器 | 底层结构 | 随机访问 | 插入 / 删除 | 查找 | 有序 |
| --- | --- | --- | --- | --- | --- |
| `vector` | 连续数组 | $O(1)$ | 尾部均摊 $O(1)$，中部 $O(n)$ | $O(n)$ | 否 |
| `deque` | 分段数组 | $O(1)$ | 首尾 $O(1)$，中部 $O(n)$ | $O(n)$ | 否 |
| `list` | 双向链表 | $O(n)$ | 已知位置 $O(1)$ | $O(n)$ | 否 |
| `set` / `map` | 红黑树 | $O(n)$ | $O(\log n)$ | $O(\log n)$ | 是 |
| `unordered_set` / `unordered_map` | 哈希表 | 平均 $O(1)$ | 平均 $O(1)$ | 平均 $O(1)$，最坏 $O(n)$ | 否 |

<KnowledgeCard type="complexity" title="选择原则">

- 需要随机访问且以尾部增长为主 → `vector`（缓存友好，通常最快）。
- 频繁头部插入删除 → `deque`。
- 频繁在中间插入删除且已有迭代器 → `list`（但缓存不友好）。
- 需要有序且 O(log n) 查找 → `map` / `set`。
- 只需快速存取、不在乎顺序 → `unordered_map`。

</KnowledgeCard>

### 2.2 迭代器失效规则

| 容器 | 插入 | 删除 |
| --- | --- | --- |
| `vector` | 触发重分配则**全部失效**；否则仅尾部之后失效 | 删除点及其后**全部失效** |
| `deque` | 首尾插入仅使引用失效（迭代器通常失效） | 删除点附近失效 |
| `list` | **仅被删元素**的迭代器失效，其余不变 | 仅被删元素失效 |
| `set` / `map` | 不失效 | 仅被删元素失效 |

**推断规则**：凡是可能引起**底层存储重分配**或**元素整体移动**的操作，就会使迭代器失效；节点式容器（`list` / 树 / 哈希）除被删节点外通常保持有效。

### 2.3 分配器

容器模板的第二个参数是分配器，可用于自定义内存池、调试或对齐：

```cpp
template <class T, class Allocator = std::allocator<T>> class vector;
```

分配器把「存储」与「逻辑」分离，使同一容器可挂在不同的内存策略上（如竞技场分配器、PMR 多态分配器）。

---

## 3. 代码实现 (Implementation)

下面演示本页核心算法与 Erase-Remove 惯用法：

```cpp
#include <algorithm>
#include <iostream>
#include <numeric>
#include <string>
#include <vector>

struct Person {
    std::string name;
    int age;
};

void print(const std::vector<Person>& v) {
    for (const auto& p : v) std::cout << p.name << '(' << p.age << ") ";
    std::cout << '\n';
}

int main() {
    std::vector<Person> people = {
        {"Alice", 30}, {"Bob", 17}, {"Carol", 25}, {"Dave", 15}, {"Eve", 40}
    };

    // 1) sort：按年龄升序（lambda 比较器）
    std::sort(people.begin(), people.end(),
              [](const Person& a, const Person& b) { return a.age < b.age; });
    std::cout << "sorted: "; print(people);

    // 2) Erase-Remove：删除所有未成年（age < 18），稳定且 O(n)
    people.erase(
        std::remove_if(people.begin(), people.end(),
                       [](const Person& p) { return p.age < 18; }),
        people.end());
    std::cout << "after erase: "; print(people);

    // 3) transform：生成姓名首字母向量
    std::vector<char> initials(people.size());
    std::transform(people.begin(), people.end(), initials.begin(),
                   [](const Person& p) { return p.name.front(); });
    std::cout << "initials: ";
    for (char c : initials) std::cout << c << ' ';
    std::cout << '\n';

    // 4) accumulate：求和（含初始值 0）
    int total = std::accumulate(
        people.begin(), people.end(), 0,
        [](int acc, const Person& p) { return acc + p.age; });
    std::cout << "total age = " << total << '\n';

    // 5) vector 预留容量，避免多次重分配
    std::vector<int> nums;
    nums.reserve(1000);               // 一次性预留，push_back 不再扩容
    for (int i = 0; i < 1000; ++i) nums.push_back(i);
    std::cout << "size=" << nums.size() << " cap=" << nums.capacity() << '\n';
    return 0;
}
```

<KnowledgeCard type="tip" title="性能技巧">

- **`reserve`**：已知元素数量上限时提前预留，可消除扩容拷贝并避免迭代器失效。
- **`std::sort` vs `std::stable_sort`**：前者 $O(n\log n)$ 但不稳定；需要稳定时用后者（代价是额外空间）。
- **`emplace_back` 优于 `push_back`**：直接在容器内构造对象，省去临时对象与一次移动。
- **不要边遍历边 `erase`**：若必须，使用 `it = v.erase(it)`（返回下一个有效迭代器）。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：证明 push_back 均摊复杂度

**题目**：设 `vector` 每满就翻倍容量（$k=2$），从容量 1 起执行 $n=2^m$ 次 `push_back`，求总拷贝次数并给出均摊值。

<details>
<summary>Check Solution</summary>

扩容发生在容量为 $1, 2, 4, \dots, 2^{m-1}$ 时，拷贝次数分别为 $1, 2, 4, \dots, 2^{m-1}$。

$$
T(n) = 1 + 2 + 4 + \cdots + 2^{m-1} = 2^{m} - 1 = n - 1
$$

故总拷贝次数为 $n-1 = O(n)$，**单次均摊为 $\dfrac{n-1}{n} < 1 = O(1)$**。库实现中按 $k \approx 1.5$ 或 $2$ 增长，均可保证 $O(1)$ 均摊。$\blacksquare$

</details>

### 例题 2：判断迭代器失效

**题目**：下面代码是否安全？

```cpp
std::vector<int> v = {1, 2, 3, 4, 5};
auto it = v.begin() + 2;   // 指向 3
v.push_back(6);            // 可能触发扩容
std::cout << *it;          // 使用 it
```

<details>
<summary>Check Solution</summary>

**不安全**。`push_back(6)` 时若 `size == capacity`，`vector` 会重新分配更大的存储块并**移动所有元素**，导致 `it` 成为**悬垂迭代器**（指向已释放的旧内存），`*it` 为未定义行为。

即便未触发扩容，按标准 `push_back` 也会使**尾后迭代器**失效，但此处 `it` 指向中间元素，若未扩容仍有效。由于「是否扩容」取决于运行时容量，此代码在实践中随时可能崩溃。

修复：`push_back` 后重新获取迭代器，或在之前 `v.reserve(v.size() + 1)` 保证不重分配。

</details>

### 例题 3：Erase-Remove 为什么比循环 erase 好

**题目**：为什么 `v.erase(remove(v.begin(), v.end(), x), v.end())` 优于在循环中对每个匹配调用 `v.erase(it)`？

<details>
<summary>Check Solution</summary>

- **复杂度**：循环逐个 `erase` 每次都要把后续元素左移一位，$k$ 个待删元素会产生 $O(k \cdot n)$ 的开销；Erase-Remove 只做**一趟**压缩，$O(n)$。
- **迭代器安全**：循环 `erase` 使被删点及其后迭代器失效，若处理不当会跳过元素或越界；Erase-Remove 通过返回的新末尾一次性删除，语义清晰。
- **稳定性**：`std::remove` 保证剩余元素**相对顺序不变**。

结论：批量删除应优先使用 Erase-Remove（或 C++20 的 `std::erase` / `std::erase_if`）。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：为自定义类型选择容器

**题目**：某场景需按「用户 ID」做 $O(1)$ 平均查找，且记录数在运行中增减频繁。应选哪个容器？为什么？

<details>
<summary>Check Solution</summary>

选 **`std::unordered_map<Id, Record>`**。

理由：需求是「按主键快速查找」且「动态增删」。哈希表平均查找 / 插入 / 删除均为 $O(1)$，优于 `map` 的 $O(\log n)$（但 `map` 提供有序性与稳定最坏复杂度）。

注意：哈希表最坏为 $O(n)$（哈希冲突），且迭代器在 `rehash` 时可能失效；对延迟敏感的实时系统需评估。

</details>

### 练习 2：统计词频（容器组合）

**题目**：给定 `std::vector<std::string>`，统计每个单词出现次数并按次数降序输出。

<details>
<summary>Check Solution</summary>

```cpp
#include <algorithm>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>

int main() {
    std::vector<std::string> words = {"a", "b", "a", "c", "b", "a"};

    std::unordered_map<std::string, int> freq;
    for (const auto& w : words) ++freq[w];      // 平均 O(n)

    std::vector<std::pair<std::string, int>> items(freq.begin(), freq.end());
    std::sort(items.begin(), items.end(),
              [](auto& x, auto& y) { return x.second > y.second; });

    for (const auto& [w, c] : items) std::cout << w << ": " << c << '\n';
    // a: 3, b: 2, c: 1
}
```

要点：`unordered_map` 做计数，转 `vector` 后 `sort` 排序，是「哈希统计 + 排序输出」的经典组合。

</details>

### 练习 3：稳定排序的选择

**题目**：需要对学生按成绩降序排序，且成绩相同时保持原输入顺序。应使用哪个算法？

<details>
<summary>Check Solution</summary>

使用 **`std::stable_sort`**：

```cpp
std::stable_sort(students.begin(), students.end(),
                 [](const Student& a, const Student& b) {
                     return a.score > b.score;   // 成绩降序
                 });
```

理由：`std::sort` 不保证相等元素的相对顺序（不稳定），而 `std::stable_sort` 保证**稳定性**，故成绩相同者维持原有次序。其复杂度仍为 $O(n\log n)$（最坏 $O(n\log^2 n)$，视实现与内存而定）。

</details>
