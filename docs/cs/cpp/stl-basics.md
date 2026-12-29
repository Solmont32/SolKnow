---
title: STL容器与算法详解 (STL Containers & Algorithms)
---

# STL容器与算法详解

STL（Standard Template Library）是C++标准库的核心，提供通用数据结构和算法。

---

## 1. 序列容器

### 1.1 vector

```cpp
#include <vector>

std::vector<int> vec = {1, 2, 3};
vec.push_back(4);
vec.pop_back();
vec.insert(vec.begin() + 1, 5);
vec.erase(vec.begin());

// 容量管理
vec.reserve(100);      // 预留空间
vec.shrink_to_fit();   // 收缩到实际大小

// 迭代器失效
auto it = vec.begin();
vec.push_back(5);      // 可能重新分配，it失效
```

**时间复杂度**：
| 操作 | 复杂度 |
|------|--------|
| push_back | 均摊O(1) |
| pop_back | O(1) |
| insert/erase | O(n) |
| random access | O(1) |

### 1.2 list / forward_list

```cpp
#include <list>

std::list<int> lst = {1, 2, 3};
lst.push_back(4);
lst.push_front(0);
lst.sort();            // 链表专用排序
lst.merge(other);      // 合并有序链表
lst.splice(it, other); // 拼接（O(1)）

// forward_list - 单向链表，更省内存
#include <forward_list>
std::forward_list<int> flst = {1, 2, 3};
```

### 1.3 deque

```cpp
#include <deque>

std::deque<int> deq;
deq.push_back(1);
deq.push_front(2);     // O(1)

// 分段连续存储
// 适合频繁头尾插入
```

---

## 2. 关联容器

### 2.1 set / multiset

```cpp
#include <set>

std::set<int> s = {3, 1, 4, 1, 5};
// s = {1, 3, 4, 5} - 自动排序去重

s.insert(2);
auto it = s.find(3);   // O(log n)

// multiset允许重复
std::multiset<int> ms = {1, 1, 2};
```

### 2.2 map / multimap

```cpp
#include <map>

std::map<std::string, int> scores;
scores["Alice"] = 90;
scores.insert({"Bob", 85});
scores.emplace("Charlie", 95);

// 遍历
for (const auto& [name, score] : scores) {
    std::cout << name << ": " << score << std::endl;
}

// 查找
auto it = scores.find("Alice");
if (it != scores.end()) {
    std::cout << it->second << std::endl;
}

// lower_bound / upper_bound
auto it = scores.lower_bound("B");  // 第一个>="B"的元素
```

### 2.3 unordered_set / unordered_map

```cpp
#include <unordered_map>

std::unordered_map<std::string, int> hash_map;
hash_map.reserve(100);  // 预设桶数量

// 自定义哈希
struct Person {
    std::string name;
    int age;
};

struct PersonHash {
    size_t operator()(const Person& p) const {
        return std::hash<std::string>()(p.name) ^ std::hash<int>()(p.age);
    }
};

std::unordered_set<Person, PersonHash> people;
```

---

## 3. 容器适配器

```cpp
#include <stack>
#include <queue>

// stack - 默认底层deque
std::stack<int> stk;
stk.push(1);
int top = stk.top();
stk.pop();

// queue
std::queue<int> q;
q.push(1);
int front = q.front();
q.pop();

// priority_queue - 默认大顶堆
std::priority_queue<int> pq;  // 最大堆
std::priority_queue<int, std::vector<int>, std::greater<int>> min_pq;  // 最小堆

// 自定义比较
struct Task {
    int priority;
    std::string name;
};

struct TaskCompare {
    bool operator()(const Task& a, const Task& b) {
        return a.priority < b.priority;  // 大优先级先出
    }
};

std::priority_queue<Task, std::vector<Task>, TaskCompare> tasks;
```

---

## 4. 算法 (algorithm)

### 4.1 排序与搜索

```cpp
#include <algorithm>

std::vector<int> v = {3, 1, 4, 1, 5, 9};

// 排序
std::sort(v.begin(), v.end());                    // 升序
std::sort(v.begin(), v.end(), std::greater<>());  // 降序
std::partial_sort(v.begin(), v.begin() + 3, v.end()); // 部分排序

// 二分搜索（需先排序）
bool found = std::binary_search(v.begin(), v.end(), 5);
auto it = std::lower_bound(v.begin(), v.end(), 5);
auto it = std::upper_bound(v.begin(), v.end(), 5);

// 最值
auto it = std::max_element(v.begin(), v.end());
auto it = std::min_element(v.begin(), v.end());
```

### 4.2 查找与计数

```cpp
// 查找
auto it = std::find(v.begin(), v.end(), 5);
auto it = std::find_if(v.begin(), v.end(), [](int x) { return x > 5; });

// 计数
int cnt = std::count(v.begin(), v.end(), 1);
int cnt = std::count_if(v.begin(), v.end(), [](int x) { return x % 2 == 0; });

// 相邻重复
auto it = std::adjacent_find(v.begin(), v.end());
```

### 4.3 修改操作

```cpp
// 复制
std::vector<int> dest(v.size());
std::copy(v.begin(), v.end(), dest.begin());
std::copy_if(v.begin(), v.end(), std::back_inserter(dest), [](int x) { return x > 0; });

// 替换
std::replace(v.begin(), v.end(), 1, 100);
std::replace_if(v.begin(), v.end(), [](int x) { return x < 0; }, 0);

// 删除（Erase-Remove惯用法）
v.erase(std::remove(v.begin(), v.end(), 1), v.end());
v.erase(std::remove_if(v.begin(), v.end(), [](int x) { return x < 0; }), v.end());

// 变换
std::vector<int> doubled(v.size());
std::transform(v.begin(), v.end(), doubled.begin(), [](int x) { return x * 2; });

// 填充
std::fill(v.begin(), v.end(), 0);
std::generate(v.begin(), v.end(), std::rand);

// 去重（需先排序）
std::sort(v.begin(), v.end());
v.erase(std::unique(v.begin(), v.end()), v.end());
```

### 4.4 集合操作（需有序）

```cpp
std::vector<int> a = {1, 2, 3, 4, 5};
std::vector<int> b = {4, 5, 6, 7, 8};
std::vector<int> result;

// 并集
std::set_union(a.begin(), a.end(), b.begin(), b.end(), std::back_inserter(result));

// 交集
std::set_intersection(a.begin(), a.end(), b.begin(), b.end(), std::back_inserter(result));

// 差集
std::set_difference(a.begin(), a.end(), b.begin(), b.end(), std::back_inserter(result));

// 对称差集
std::set_symmetric_difference(a.begin(), a.end(), b.begin(), b.end(), std::back_inserter(result));
```

### 4.5 数值算法 (numeric)

```cpp
#include <numeric>

// 求和
int sum = std::accumulate(v.begin(), v.end(), 0);
int product = std::accumulate(v.begin(), v.end(), 1, std::multiplies<int>());

// 相邻差分
std::vector<int> diff;
std::adjacent_difference(v.begin(), v.end(), std::back_inserter(diff));

// 前缀和
std::vector<int> prefix;
std::partial_sum(v.begin(), v.end(), std::back_inserter(prefix));

// 内积（点积）
int dot = std::inner_product(a.begin(), a.end(), b.begin(), 0);
```

---

## 5. 迭代器与范围

### 5.1 迭代器类型

```cpp
// 插入迭代器
std::vector<int> v;
std::back_insert_iterator<std::vector<int>> back_it(v);
std::fill_n(std::back_inserter(v), 5, 0);

// 流迭代器
std::istream_iterator<int> in_it(std::cin);
std::istream_iterator<int> end;
std::vector<int> nums(in_it, end);

std::ostream_iterator<int> out_it(std::cout, " ");
std::copy(v.begin(), v.end(), out_it);
```

### 5.2 C++20范围

```cpp
#include <ranges>

// 管道操作
auto result = v
    | std::views::filter([](int x) { return x % 2 == 0; })
    | std::views::transform([](int x) { return x * x; })
    | std::views::take(5);
```
