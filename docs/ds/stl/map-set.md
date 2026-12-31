---
title: "Map 与 Set (Map & Set)"
description: std::map/set/multimap 与 unordered_map/set 的底层红黑树与哈希表、复杂度、迭代器失效、自定义比较器与哈希及常见陷阱
---

# Map 与 Set：有序树与哈希表的抉择

> **教材化导言**：`map` 与 `set` 是使用频率最高的关联容器，但它们分属两条技术路线：基于**红黑树**的有序容器与基于**哈希表**的无序容器。选错了，或写错了比较器/哈希函数，轻则性能骤降，重则触发未定义行为。本页承接[STL 概览](./index)，将其中的契约落到这两个容器的每一个操作上。前置知识：迭代器失效规则与严格弱序。

<KnowledgeCard type="info" title="核心定义">

- **有序关联容器**：`map / set / multimap / multiset`，底层为**红黑树 (RB-Tree)**，键始终有序，操作复杂度 $O(\log n)$。
- **无序关联容器**：`unordered_map / unordered_set / ...`，底层为**哈希表 (Hash Table)**，平均 $O(1)$、最坏 $O(n)$。
- `set` 是只存键的 `map`；`multi` 前缀表示**允许重复键**。

</KnowledgeCard>

---

## 1. 底层结构与复杂度

### 1.1 红黑树的不变量

<KnowledgeCard type="theorem" title="定理 1.1（红黑树高度上界）">

红黑树满足：(R1) 节点非红即黑；(R2) 根为黑；(R3) 红节点的子必为黑（无连续红）；(R4) 任一节点到其所有叶子的路径含**相同数目**的黑节点（黑高相等）。则树高 $h \le 2\log_2(n+1)$。

**证明思路**：由 (R3)(R4)，最长路径不超过最短路径的两倍；最短路径黑高为 $bh$，则至少含 $2^{bh}-1$ 个节点，故 $n \ge 2^{bh}-1$，$bh \le \log_2(n+1)$，从而 $h \le 2\,bh \le 2\log_2(n+1)$。

</KnowledgeCard>

由此，`find` / `insert` / `erase` / `lower_bound` 均为 $O(\log n)$——这是标准**保证的**最坏界，而非摊销。

### 1.2 哈希表的平均与最坏

`unordered_map` 用**链地址法**（桶数组 + 链表，冲突多时转红黑树，如 GCC 与 libstdc++ 的实现策略）。设负载因子 $\alpha = n/m$：

- **平均**：查找 / 插入 / 删除 $\Theta(1 + \alpha)$，限制 $\alpha < 1$ 后为 $O(1)$。
- **最坏**：所有键落入同一桶，退化为 $O(n)$（故需好的哈希函数）。

<KnowledgeCard type="complexity" title="复杂度对照表">

| 操作 | `map` / `set` | `unordered_map` / `unordered_set` |
| --- | --- | --- |
| 查找 | $O(\log n)$ | 平均 $O(1)$，最坏 $O(n)$ |
| 插入 | $O(\log n)$ | 平均 $O(1)$，可触发 rehash |
| 删除 | $O(\log n)$ | 平均 $O(1)$ |
| 有序遍历 | 天然升序 $O(n)$ | 无序 |
| 区间查询 `lower_bound` | $O(\log n)$ | 不支持（需 `equal_range` 仅精确键） |
| 内存开销 | 每节点 3 指针 + 颜色位 | 桶数组 + 节点，通常更省但连续遍历更差 |

</KnowledgeCard>

---

## 2. 迭代器失效与稳定性

<KnowledgeCard type="warning" title="失效规则速记">

- **`map` / `set`（红黑树）**：插入**不失效**任何迭代器；删除仅使**被删节点**的迭代器失效，其余（含 `end()`）保持有效。
- **`unordered_map` / `unordered_set`（哈希表）**：插入若触发 **rehash**，则**全部迭代器失效**；不发生 rehash 时插入不失效。删除仅使被删节点的迭代器失效。
- **引用与指针**：两者对元素的**引用/指针**在插入时都保持有效（节点不搬家），可用于安全地保存指向元素的引用。

</KnowledgeCard>

```cpp
std::map<int, int> m{{1, 10}, {2, 20}};
int& ref = m[1];          // 保存引用
m[3] = 30;                // 插入不使 ref 失效
ref = 99;                 // 安全：m[1] 变为 99
```

---

## 3. 自定义比较器与哈希

### 3.1 有序容器：严格弱序

`map` / `set` 的键比较必须满足**严格弱序**（见 [STL 概览](./index)）。默认用 `std::less<Key>`（升序）。自定义方式有两种：

```cpp
// 方式一：仿函数（作为模板参数）
struct ByLenDesc {
    bool operator()(const std::string& a, const std::string& b) const {
        if (a.size() != b.size()) return a.size() > b.size(); // 长度降序
        return a < b;                                          // 同长字典序升序
    }
};
std::set<std::string, ByLenDesc> s;

// 方式二：lambda（需 C++20 或显式类型）
auto cmp = [](int a, int b) { return a > b; };
std::set<int, decltype(cmp)> desc(cmp);   // 降序集合
```

<KnowledgeCard type="danger" title="比较器返回 true 的两元素视为等价">

若 `comp(a, b) == false` 且 `comp(b, a) == false`，容器视 $a$ 与 $b$ **等价**，`set` 只保留先插入者。若比较器写成 `a <= b`（非严格），则 `comp(a,a)==true` 违反反自反性，导致**未定义行为**。

</KnowledgeCard>

### 3.2 无序容器：自定义哈希与相等

对自定义类型作键，需提供 `std::hash` 特化（或传哈希对象）与 `operator==`：

```cpp
struct Point { int x, y; };
bool operator==(const Point& a, const Point& b) { return a.x == b.x && a.y == b.y; }

struct PointHash {
    std::size_t operator()(const Point& p) const {
        // 组合两个整数的哈希，避免简单异或的对称碰撞
        return std::hash<int>{}(p.x) * 31u + std::hash<int>{}(p.y);
    }
};
std::unordered_set<Point, PointHash> pts;
```

<KnowledgeCard type="tip" title="哈希函数的优良性质">

好的哈希应具备**确定性、均匀性、雪崩性**（输入微变则输出大变）。简单 `x ^ y` 会让 `(1,2)` 与 `(2,1)` 碰撞；用质数乘法或 `std::hash` 组合更稳妥。需抗碰撞攻击时，可用带随机种子的哈希。

</KnowledgeCard>

---

## 4. 常用操作

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Search class="solknow-icon" /> 查询与访问</h3>
    <ul>
      <li><code>find(k)</code>：返回迭代器或 <code>end()</code>，$O(\log n)$ / 均摊 $O(1)$</li>
      <li><code>count(k)</code>：返回 0/1（<code>multi</code> 为个数）</li>
      <li><code>contains(k)</code>（C++20）：布尔判定</li>
      <li><code>at(k)</code>：越界抛 <code>out_of_range</code></li>
      <li><code>lower_bound / upper_bound</code>：仅有序容器，$O(\log n)$</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><PenTool class="solknow-icon" /> 修改与维护</h3>
    <ul>
      <li><code>insert({k, v})</code> / <code>emplace(args...)</code>：就地构造</li>
      <li><code>erase(it)</code> / <code>erase(k)</code>：按键或迭代器删除</li>
      <li><code>operator[](k)</code>：不存在则默认插入（仅 <code>map</code>）</li>
      <li><code>reserve(n)</code> / <code>max_load_factor(f)</code>：仅无序容器</li>
    </ul>
  </div>
</div>

<KnowledgeCard type="warning" title="operator[] vs at vs find">

- `m[k]`：**不存在就插入**，即使是只读场景也会污染容器（见下方陷阱）。
- `m.at(k)`：不存在抛异常，只读更安全。
- `m.find(k)`：最通用，返回迭代器，不插入。

**只读访问一律用 `find` / `at`，不要用 `[]`。**

</KnowledgeCard>

---

## 5. 代码实现：两种容器解决同一问题

```cpp
#include <iostream>
#include <map>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

int main() {
    std::vector<std::string> logs{"a", "b", "a", "c", "b", "a"};

    // 1) 有序统计：结果按键升序，可直接输出排行榜
    std::map<std::string, int> ordered;             // 红黑树，O(log n)/次
    for (const auto& k : logs) ordered[k]++;

    for (const auto& [k, v] : ordered)              // a:3 b:2 c:1（升序）
        std::cout << k << ":" << v << " ";

    // 2) 无序去重：平均 O(1)/次，但遍历无序
    std::unordered_set<std::string> uniq;           // 哈希表
    uniq.reserve(logs.size());                      // 预留，减少 rehash
    for (const auto& k : logs) uniq.insert(k);
    std::cout << "\nunique = " << uniq.size() << "\n";  // 3

    // 3) 只读查询必须用 find，避免 operator[] 插入副作用
    std::unordered_map<std::string, int> cache;
    cache["hits"] = 5;
    auto it = cache.find("misses");
    if (it == cache.end())
        std::cout << "misses not present, size=" << cache.size() << "\n"; // size=1
    // 若写成 cache["misses"]，size 会悄悄变成 2！
    return 0;
}
```

```bash
g++ -std=c++17 -O2 -o demo demo.cpp && ./demo
# 输出：a:3 b:2 c:1
#      unique = 3
#      misses not present, size=1
```

---

## 6. 教材化例题与解析

### 例题 1：`operator[]` 的隐蔽插入

**题目**：下列代码本意是查询，为何最后 `size()` 变为 2？

```cpp
std::map<std::string, int> m;
m["a"] = 1;
if (m["b"] == 0) std::cout << "b empty\n";
std::cout << m.size();   // ?
```

<details>
<summary>Check Solution</summary>

`m["b"]` 在键 `b` 不存在时**默认构造一个 `int()`（即 0）并插入**，返回其引用后再比较。因此 `m` 多出 `b:0`，`size()` 变为 2。

**修正**：改用只读接口。

```cpp
if (m.find("b") == m.end()) std::cout << "b empty\n";
// 或 C++20： if (!m.contains("b")) ...
```

</details>

### 例题 2：自定义键的相等与哈希一致性

**题目**：为什么 `unordered_map` 的键类型必须让 `operator==` 与 `Hash` 保持一致？

<details>
<summary>Check Solution</summary>

哈希表先按哈希值定位桶，再在桶内用 `operator==` 精确匹配。若两个**相等**的对象产生**不同**哈希值，它们会落入不同桶，查找 `a` 时永远找不到已插入的等值对象 `b`，导致“插入后查不到”的逻辑错误。

**不变量**：`a == b ⇒ hash(a) == hash(b)`（逆命题不要求）。这也是 `mutable` 类型不宜作键的原因——若键在容器内被修改，其哈希/序可能改变，破坏容器内部结构。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：容器选型

**题目**：实现“区间内有多少个分数 ≥ 90 的元素计数”，应选 `map` 还是 `unordered_map`？说明理由。

<details>
<summary>Check Solution</summary>

若查询形如“统计键 $\ge 90$ 的元素”，需要**有序**能力，应选 `map` 并用 `lower_bound(90)` 定位后遍历/计数。`unordered_map` 无序，无法做区间查询，只能全表扫描 $O(n)$。

</details>

### 练习 2：`multiset` 的第 k 小

**题目**：用 `multiset` 求动态数据流的第 $k$ 小元素，说明复杂度。

<details>
<summary>Check Solution</summary>

`multiset` 允许重复键且有序。维护全部元素，取第 $k$ 小时从头迭代前进 $k$ 步：

```cpp
std::multiset<int> ms{3, 1, 4, 1, 5};
auto it = ms.begin();
std::advance(it, k - 1);   // 0-based，第 k 小
int kth = *it;
```

插入 $O(\log n)$；取第 $k$ 小为 $O(k)$（双向迭代器无法 $O(1)$ 跳转）。若需多次查询，应改用**树状数组 / 平衡树**等支持 $O(\log n)$ 次序统计的结构。

</details>
