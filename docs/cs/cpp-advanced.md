---
title: C++ 进阶教程
description: 面向已掌握 C++ 基础的读者，深入模板与泛型编程、移动语义与完美转发、智能指针与 RAII、STL 容器与算法、现代 C++ 特性、异常安全、并发与内存模型、构建调试工具链以及性能优化与常见陷阱。
---

# C++ 进阶教程

> **教材化导言**：本教程面向已经能够编写基本类与使用标准容器的 C++ 学习者，目标是掌握现代 C++（C++11 至 C++20）的核心工程能力。学习结束后，你应当能够编写函数模板与类模板、正确实现并使用移动语义与完美转发、用智能指针表达所有权、熟练组合 STL 容器与算法、使用现代语言特性简化代码、理解异常安全等级，并能编写线程安全且基于内存模型推理正确性的并发程序，同时掌握构建与调试工具链。内容范围覆盖模板、移动语义、智能指针、STL、现代特性、异常安全、并发、工具链与性能优化。前置知识为类、构造与析构、RAII、引用、重载、继承与多态、`std::string`/`std::vector` 与 CMake 基础。

<KnowledgeCard type="info" title="核心定义">

**泛型编程**指把类型作为参数，用同一份代码适配多种类型，C++ 通过**模板**在编译期实例化实现，属于编译期多态。**所有权**指对一个资源（堆内存、文件、锁）负责释放的责任，现代 C++ 用 RAII 类表达所有权：`std::unique_ptr` 表示独占所有权，`std::shared_ptr` 表示共享所有权，引用与裸指针表示非拥有观察者。**移动语义**允许把即将销毁对象持有的资源「窃取」给新对象，避免昂贵的深拷贝；**完美转发**借助引用折叠与 `std::forward` 把实参的左右值属性原样传递下去。**内存模型**规定了多线程访问共享内存时的可见性与顺序规则：存在数据竞争的程序行为未定义，必须用互斥量或原子操作建立 happens-before 关系。

</KnowledgeCard>

## 1. 模板与泛型编程

### 1.1 函数模板与类模板

`template` 声明一个类型参数 `T`，编译器在调用或使用处按实参类型**隐式实例化**出具体函数或类。模板定义通常放在头文件中，因为实例化需要看到完整定义；不同模板实参生成不同实例，过度使用会导致代码膨胀与编译变慢：

```cpp
#include <iostream>
template <typename T>
T max_of(const T& a, const T& b) { return a < b ? b : a; }
template <typename T>
class Box {
public:
    explicit Box(T v) : value_(v) {}
    const T& get() const { return value_; }
private: T value_;
};
int main() {
    Box<int> b(max_of(3, 5));       // 实例化 Box<int> 与 max_of<int>
    std::cout << b.get() << '\n';
}
```

类模板还可以有非类型模板参数，例如 `template <typename T, std::size_t N> struct StaticArray { T data[N]; };`，在编译期确定数组长度而无需堆分配。C++17 的**折叠表达式**（Fold Expression）则让可变参数模板的常见归约一行完成：`(args + ...)` 对参数包求和，`(... && args)` 做逻辑与，`(std::cout << ... << args)` 依次输出。可变参数模板 `template <typename... Ts> void f(Ts... ts)` 是实现 `emplace`、`make_unique`、`std::tuple` 等设施的基础，参数包在编译期展开为固定个数的实参序列，没有运行期循环开销。

### 1.2 特化、SFINAE 与 concepts

- **全特化**：`template <> struct TypeName<int> { ... };`；**偏特化**：`template <typename T> struct TypeName<T*> { ... };`。
- **SFINAE**：替换失败不算错误，配合 `std::enable_if_t<条件, T>` 只对满足条件的类型启用重载；C++17 的 `if constexpr (条件)` 在编译期裁剪分支，避免为不适用的类型生成代码。
- **concepts**（C++20）用约束替代晦涩的 SFINAE：

```cpp
template <typename T>
concept Addable = requires(T a, T b) { a + b; };
template <Addable T>
T add(const T& a, const T& b) { return a + b; }
```

| 维度 | 模板多态（编译期） | 虚函数多态（运行期） |
| :--- | :--- | :--- |
| 决议时机 | 编译期实例化 | 运行期查虚表 |
| 运行开销 | 可完全内联，无间接调用 | 一次间接寻址，较难内联 |
| 代码体积 | 每个实例一份代码 | 共享一份代码 |
| 可扩展性 | 新类型无需修改旧代码，但需可见定义 | 派生类可在运行期任意加入 |

模板的主要工程代价是诊断信息冗长：实例化失败时报错会嵌套展示完整的实例化栈，concepts 的价值之一正是把「类型不满足约束」提前压缩成一行清晰错误。控制编译期的常用做法：把不依赖模板参数的实现下沉到非模板基类或自由函数，缩小头文件体积；用显式实例化声明 `extern template class Box<int>;` 让常用实例只在一处生成；在模板入口用 `static_assert` 配合类型萃取给出「人话」错误信息。

## 2. 移动语义与完美转发

### 2.1 值类别与右值引用

表达式分为**左值**（有名字、可取地址）与**右值**（临时对象、字面量），C++11 进一步把右值细分为纯右值（prvalue）与将亡值（xvalue）。`T&&` 是**右值引用**，只能绑定右值，用于声明「可以窃取资源」的接口；`std::move(x)` 本身不移动任何东西，它只是一个把左值强制转换为右值引用的类型转换，告诉编译器可以调用移动版本。**引用折叠**规则：`& + &` 折叠为 `&`，`& + &&` 与 `&& + &` 折叠为 `&`，只有 `&& + &&` 折叠为 `&&`（即 $T\& \ \&\& \to \&$，$T\&\& \ \&\& \to \&\&$），这是完美转发能保留值类别的语言基础。

### 2.2 移动构造、移动赋值与 Rule of Five

```cpp
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <utility>
class Buffer {
public:
    explicit Buffer(std::size_t n) : data_(new int[n]()), size_(n) {}
    ~Buffer() { delete[] data_; }
    Buffer(const Buffer& o) : data_(o.size_ ? new int[o.size_] : nullptr), size_(o.size_) {
        if (size_) std::copy(o.data_, o.data_ + size_, data_);   // 深拷贝
    }
    Buffer& operator=(const Buffer& o) { if (this != &o) { Buffer tmp(o); swap(tmp); } return *this; }
    Buffer(Buffer&& o) noexcept : data_(o.data_), size_(o.size_) { o.data_ = nullptr; o.size_ = 0; }
    Buffer& operator=(Buffer&& o) noexcept {
        if (this != &o) { delete[] data_; data_ = o.data_; size_ = o.size_; o.data_ = nullptr; o.size_ = 0; }
        return *this;
    }
    void swap(Buffer& o) noexcept { std::swap(data_, o.data_); std::swap(size_, o.size_); }
    std::size_t size() const { return size_; }
private: int* data_; std::size_t size_;
};
int main() {
    Buffer a(4), b(std::move(a));   // 移动构造：窃取资源，a 变为空壳
    std::cout << b.size() << ' ' << a.size() << '\n';   // 4 0
}
```

**Rule of Five**：自定义了析构、拷贝构造、拷贝赋值、移动构造、移动赋值中的任意一个，通常需要显式处理全部；若类只管理标准容器或智能指针成员，遵循 **Rule of Zero**，全部交给编译器默认生成更好。移动构造与移动赋值应声明为 `noexcept`，否则 `std::vector` 在扩容时会退化为拷贝以维持强异常安全。C++17 起返回值直接构造（保证的复制消除）成为语言规则，返回局部对象通常无需 `std::move`。

被移动后的对象处于「合法但未指定」状态：对标准类型（如 `std::string`）可以安全地赋新值、调用 `size()`，但不要假设它为空，需要显式清空时写 `x = {}` 重置。两个相关细节：`std::exchange(x, {})` 一行完成「取出旧值并把 x 置空」，是移动构造内部的惯用写法；成员中含 `const` 对象、引用成员或不可移动类型的类，编译器无法生成移动操作——这解释了为什么成员应尽量用可移动的智能指针与容器，而不是 `T* const` 与引用的组合。

### 2.3 完美转发

在模板中，`T&&` 且 `T` 为推导类型时称为**转发引用**（万能引用）：传入左值时 `T` 推导为 `U&`，传入右值时 `T` 推导为 `U`；配合 `std::forward<T>(x)` 按原值类别转发给下层函数：

```cpp
template <typename T, typename... Args>
std::unique_ptr<T> make_object(Args&&... args) {
    return std::unique_ptr<T>(new T(std::forward<Args>(args)...));
}
/* make_object<std::string>(5, 'x') 转发右值；传入左值时保持左值并调用拷贝构造 */
```

以上片段需包含 `<memory>` 与 `<utility>`。`std::forward` 只在模板推导的转发引用上使用；对普通变量无脑写 `std::move` 会把调用者的对象搬空，是常见的语法陷阱。

## 3. 智能指针与 RAII

### 3.1 unique_ptr 与 shared_ptr

```cpp
#include <iostream>
#include <memory>
#include <string>
int main() {
    auto p = std::make_unique<std::string>("root");          // 独占所有权，仅可移动
    std::shared_ptr<std::string> sp = std::make_shared<std::string>("shared");
    std::shared_ptr<std::string> sp2 = sp;                   // 引用计数 +1
    std::cout << *p << ' ' << *sp2 << ' ' << sp.use_count() << '\n';   // root shared 2
    std::unique_ptr<std::string> q = std::move(p);           // 所有权转移，p 变为空
    // 数组用 unique_ptr<int[]>；自定义删除器写 unique_ptr<FILE, decltype(&fclose)>
}
```

- **unique_ptr**：独占所有权，不可拷贝，零额外开销，适合默认选择；用 `std::make_unique<T>(args...)` 构造（C++14），`release()` 放弃所有权并返回裸指针，`reset()` 释放当前对象。
- **shared_ptr**：共享所有权，内部维护控制块与原子引用计数，拷贝使计数加一、析构减一，计数归零时销毁对象；优先用 `std::make_shared<T>(args...)`，一次分配同时容纳对象与控制块，切勿用同一裸指针构造两个 `shared_ptr`，否则会重复释放。
- **weak_ptr**：不增加引用计数的观察者，`lock()` 尝试提升为 `shared_ptr`（对象已销毁则返回空），`expired()` 判断是否过期，用于打破循环引用与实现缓存。

| 智能指针 | 所有权 | 拷贝/移动 | 开销 | 典型用途 |
| :--- | :--- | :--- | :--- | :--- |
| `unique_ptr` | 独占 | 仅移动 | 与裸指针相同 | 默认资源管理、工厂返回值 |
| `shared_ptr` | 共享 | 拷贝增加计数 | 控制块 + 原子操作 | 多个持有者共享生命周期 |
| `weak_ptr` | 不拥有 | 可拷贝 | 不增加计数 | 打破循环引用、缓存观察 |

循环引用示例：`struct Node { std::shared_ptr<Node> next; std::shared_ptr<Node> parent; };` 中父子互相持有 `shared_ptr`，引用计数永不归零导致泄漏；把反向指针改为 `std::weak_ptr<Node>` 即可打破环。

`shared_ptr` 的成本值得量化：控制块包含强计数、弱计数与删除器，`make_shared` 一次分配同时容纳对象与控制块，比 `shared_ptr(new T)` 少一次堆操作并改善缓存局部性；引用计数增减是原子操作，多线程高频拷贝 `shared_ptr` 本身就是争用点，跨线程传递资源时应优先传 `unique_ptr` 或引用。`weak_ptr::lock()` 是「检查加提升」的原子操作，不会出现「检查时活着、使用前死亡」的竞态。`make_shared` 还有一个副作用：对象内存与控制块合并为一块分配，只要有 `weak_ptr` 存活，整块内存都不能归还——对超大对象且观察者长期存活的场景应改用 `shared_ptr(new T)` 分离释放。

## 4. STL 容器、迭代器、算法与函数对象

### 4.1 容器选择

| 容器 | 结构 | 随机访问 | 插入/删除 | 查找 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `vector` | 动态连续数组 | $O(1)$ | 尾部摊还 $O(1)$，中间 $O(n)$ | $O(n)$ | 默认顺序容器，缓存友好 |
| `deque` / `list` | 分段连续 / 双向链表 | deque 支持，list 不支持 | deque 首尾 $O(1)$；list 已知位置 $O(1)$ | $O(n)$ | 双端队列、频繁中间插入 |
| `array` | 固定长度连续 | $O(1)$ | 不可变容量 | $O(n)$ | 编译期确定的大小 |
| `map`/`set` | 红黑树 | 不支持（迭代器有序） | $O(\log n)$ | $O(\log n)$ | 有序键、范围查询 |
| `unordered_map`/`unordered_set` | 哈希表 | 不支持 | 平均 $O(1)$ | 平均 $O(1)$ | 高频按键查找 |
| `priority_queue` | 堆 | 仅堆顶 | 插入/删除 $O(\log n)$ | 仅堆顶 $O(1)$ | 最值维护、Dijkstra |

### 4.2 迭代器与算法

迭代器是容器与算法之间的抽象接口，按能力分为输入、前向、双向与随机访问迭代器。**迭代器失效**是常见错误来源：`vector` 扩容使所有迭代器、指针与引用失效，`erase` 使当前位置及之后的迭代器失效；`list`/`map`/`set` 只使被删除元素的迭代器失效；`unordered_*` 在 rehash 时使迭代器失效但引用与指针仍有效。删除元素应使用 `it = container.erase(it)` 的返回值推进。

```cpp
#include <algorithm>
#include <iostream>
#include <vector>
int main() {
    std::vector<int> v = {5, 2, 8, 1, 9, 2};
    std::sort(v.begin(), v.end(), [](int a, int b) { return a > b; });   // lambda 降序
    v.erase(std::remove_if(v.begin(), v.end(), [](int x) { return x % 2 == 0; }), v.end());
    int cnt = static_cast<int>(std::count_if(v.begin(), v.end(), [](int x) { return x > 2; }));
    std::cout << cnt << ':'; for (int x : v) std::cout << ' ' << x;   // 3: 9 5 1
}
```

`remove`/`remove_if` 只是把保留元素前移并返回新逻辑末尾，并不改变容器大小，必须配合 `erase` 形成 erase-remove 惯用法。`transform` 原地或目标区间映射，`accumulate` 在 `<numeric>` 中做归约，`lower_bound` 在有序区间做 $O(\log n)$ 二分查找。lambda 的捕获方式：`[x]` 按值复制、`[&x]` 按引用、`[=]`/`[&]` 默认捕获（注意悬空引用）、`[p = std::move(ptr)]` 初始化捕获（C++14），`mutable` 允许修改按值捕获的副本。

### 4.3 函数对象与 std::function

重载 `operator()` 的类或 lambda 都是**函数对象**，可内联、无类型擦除开销，常作为算法谓词与 `priority_queue` 比较器；`std::function` 是通用的可调用对象包装器，能统一存放函数指针、lambda、`bind` 表达式，但有堆分配与间接调用开销：

```cpp
#include <functional>
#include <queue>
#include <vector>
int main() {
    std::function<int(int, int)> op = [](int a, int b) { return a * b; };
    std::priority_queue<int, std::vector<int>, std::greater<int>> min_heap;  // 函数对象作比较器
    min_heap.push(3); min_heap.push(1); min_heap.push(2);
    return op(min_heap.top(), 10);   // 1 * 10 = 10
}
```

## 5. 现代 C++ 特性

### 5.1 auto、decltype 与结构化绑定

`auto` 按初始化表达式推导类型，会丢弃顶层 `const` 与引用，需要保留时写 `const auto&`；`decltype(expr)` 取表达式的声明类型，`decltype((x))` 对带括号的名字得到引用类型。C++17 的结构化绑定可一次解包 `pair`、`tuple`、结构体与数组：

```cpp
#include <iostream>
#include <map>
#include <string>
int main() {
    std::map<std::string, int> score{{"Alice", 95}, {"Bob", 88}};
    auto [it, ok] = score.insert({"Cindy", 90});   // 解包 pair<iterator, bool>
    for (const auto& [name, val] : score)          // 遍历键值对
        std::cout << name << '=' << val << ' ';
    (void)it; (void)ok;
}
```

### 5.2 optional、variant、any 与 string_view

- `std::optional<T>`：可能没有值的对象，替代魔法值与输出参数；`has_value()` 判断，`value()` 取值（空时抛 `std::bad_optional_access`），`value_or(default)` 提供默认值。
- `std::variant<A, B, ...>`：类型安全的联合体，用 `std::visit` 配合 lambda 或重载函数访问；`std::holds_alternative<T>` 判断当前类型。
- `std::any` 可存放任意可拷贝类型（取值用 `std::any_cast`，应尽量少用）；`std::string_view` 是非拥有的只读字符串视图，避免拷贝但不能指向已销毁的临时对象；`std::filesystem` 提供跨平台路径与目录遍历。

```cpp
#include <iostream>
#include <optional>
#include <variant>
int main() {
    std::optional<int> o = std::nullopt;
    std::cout << o.value_or(-1) << ' ' << o.has_value() << '\n';   // -1 0
    std::variant<int, double> v = 3.5;
    std::visit([](auto x) { std::cout << x << '\n'; }, v);         // 3.5
}
```

| 标准 | 代表特性 |
| :--- | :--- |
| C++11 | 右值引用与移动语义、`auto`、lambda、`unique_ptr`/`shared_ptr`、`thread`/`mutex`/`atomic`、`enum class` |
| C++14 | `make_unique`、泛型 lambda、初始化捕获、变量模板 |
| C++17 | 结构化绑定、`if constexpr`、`optional`/`variant`/`any`/`string_view`、`filesystem`、保证的复制消除、`scoped_lock` |
| C++20 | concepts、ranges、协程、三路比较 `<=>`、`jthread`、`consteval`/`constinit`、`std::span` |

## 6. 异常安全

**异常安全等级**：不抛保证（操作成功且不抛异常，`noexcept`）、强保证（失败时对象状态回滚到操作前）、基本保证（失败后对象仍处于合法状态且无资源泄漏）。通过「传值 + swap」或「先构造临时对象再交换成员」可以自然获得强保证；析构函数与移动构造函数应 `noexcept`；不要用裸指针成员而应使用智能指针与标准容器，让析构自动完成清理。

```cpp
#include <utility>
#include <vector>
class Widget {
public:
    Widget& operator=(Widget o) { data_.swap(o.data_); return *this; }  // 传值 + swap：强异常安全
private: std::vector<int> data_;
};
```

`operator=(Widget o)` 把拷贝赋值与移动赋值合并为一个函数：传入左值时调用拷贝构造参数，传入右值时调用移动构造参数，再通过 `swap` 完成赋值；`swap` 对标准容器为 `noexcept`，因此该实现具备强异常安全，并且自赋值天然安全。

## 7. 并发与内存模型

### 7.1 线程与互斥量

`std::thread` 接收可调用对象与其参数（参数默认按值拷贝给新线程），必须显式 `join()` 等待结束或 `detach()` 分离，否则析构时若仍可 join 会调用 `std::terminate`；线程函数抛出的未捕获异常同样触发 `std::terminate`。C++20 的 `std::jthread` 在析构时自动 join。互斥量用 RAII 锁管理：`std::lock_guard` 用于简单临界区；`std::unique_lock` 支持延迟加锁、手动解锁与转移，配合条件变量使用；`std::scoped_lock`（C++17）可一次锁定多把互斥量并避免死锁。

避免死锁的原则是固定加锁顺序，或直接用 `std::scoped_lock lk(m1, m2);` 一次锁定多把互斥量；`std::call_once` 与 `std::once_flag` 用于一次性初始化。`std::mutex` 不可重入，同一线程重复加锁会死锁，需要递归时改用 `std::recursive_mutex`（通常意味着设计可改进）。

### 7.2 条件变量

`std::condition_variable` 用于线程间等待「某个条件成立」，必须配合 `unique_lock` 使用，并且等待时要传谓词以正确处理虚假唤醒：`cv.wait(lk, [] { return !q.empty(); });` 等价于 `while (!条件) cv.wait(lk);`。生产者修改状态后调用 `notify_one()` 或 `notify_all()`，通知前应尽量释放锁以减少争用（在持锁时通知也是正确的）。

```cpp
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <queue>
#include <thread>
std::mutex mtx; std::condition_variable cv; std::queue<int> q;
constexpr int kEnd = -1;   // 结束哨兵
void producer() {
    for (int i = 0; i <= 5; ++i) {
        std::lock_guard<std::mutex> lk(mtx);
        q.push(i == 5 ? kEnd : i);
        cv.notify_one();
    }
}
void consumer() {
    while (true) {
        std::unique_lock<std::mutex> lk(mtx);
        cv.wait(lk, [] { return !q.empty(); });   // 谓词防止虚假唤醒
        int v = q.front(); q.pop();
        lk.unlock();                              // 提前释放锁再做耗时工作
        if (v == kEnd) break;
        std::cout << v << ' ';
    }
}
int main() { std::thread t1(producer), t2(consumer); t1.join(); t2.join(); }  // 输出 0 1 2 3 4
```

### 7.3 原子操作与内存模型

数据竞争（两个及以上线程访问同一内存位置、至少一个写且无同步）是**未定义行为**，`volatile` 不能提供线程同步。`std::atomic<T>` 提供原子读写与读改写操作：`load`、`store`、`fetch_add`、`exchange`、`compare_exchange_weak`（比较并交换，循环实现无锁算法时使用）。默认内存序 `memory_order_seq_cst` 最严格也最易推理；`memory_order_relaxed` 只保证原子性与修改顺序，不提供同步；`memory_order_release`（写）与 `memory_order_acquire`（读）配对可建立**同步于**关系，从而在无锁队列等场景下传递可见性。Happens-before 由程序顺序、互斥量解锁到加锁、原子 release 到 acquire 以及传递性组合而成。异步任务还可使用 `std::async` 返回 `std::future<T>`，调用 `get()` 阻塞获取结果并传播异常，或使用 `std::promise` 手动设置值。

多线程加速受 **Amdahl 定律**约束，设程序中可并行部分占比为 $f$、处理器数为 $p$，理论加速比为

$$
S(p) = \frac{1}{(1 - f) + \frac{f}{p}} \le \frac{1}{1 - f}
$$

即当 $p \to \infty$ 时加速比上限由串行部分决定，因此减少锁竞争、提高并行比例比单纯增加线程更有效。

## 8. 构建与调试工具链

```bash
g++ -std=c++17 -Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror -g -O1 \
    -fsanitize=address,undefined -fno-omit-frame-pointer main.cpp -o app_asan
g++ -std=c++17 -g -O1 -fsanitize=thread main.cpp -o app_tsan   # 数据竞争检测，单独使用
clang-tidy main.cpp -- -std=c++17 -Iinclude                       # 静态分析
valgrind --leak-check=full --tool=memcheck ./app                   # 内存错误与泄漏
```

- **编译警告**：`-Wall -Wextra -Wconversion -Wshadow -Werror` 能提前发现隐式窄化、变量遮蔽等问题，工程中应视为必须通过的门槛。
- **Sanitizer**：ASan（越界、释放后使用、双重释放与泄漏）、UBSan（未定义行为）、TSan（数据竞争）与 MSan（未初始化读取）通过编译插桩工作，ASan 与 TSan 不能同时启用；Valgrind 无需重新编译但更慢。
- **gdb 与 CMake**：开启 `-g -O0` 调试，`bt` 看调用栈、`p` 看变量，启用 libstdc++ pretty printer 后可直接打印容器；CMake 以目标为中心声明依赖与选项，构建类型交给 `CMAKE_BUILD_TYPE`：

```cmake
cmake_minimum_required(VERSION 3.16)
project(solknow_adv CXX)
set(CMAKE_CXX_STANDARD 17)
find_package(Threads REQUIRED)
add_executable(app src/main.cpp)
target_include_directories(app PRIVATE include)
target_compile_options(app PRIVATE -Wall -Wextra -Werror)
target_link_libraries(app PRIVATE Threads::Threads)
```

## 9. 性能与常见陷阱

优化前先测量（`perf`、benchmark 库、`-pg` 或计时器），优先保证算法与数据结构正确，再考虑常数优化：预分配 `reserve` 避免反复扩容；按 `const&` 传参避免拷贝；用 `emplace_back` 原地构造；返回局部对象依赖 NRVO 而非手动 `std::move`；避免在热路径使用 `std::endl`、`std::function`、`shared_ptr` 拷贝与过度虚调用。缓存局部性方面，连续存储的 `vector` 通常比链表 `list` 快一个数量级；多线程中若不同线程频繁写同一缓存行的不同变量，会产生**伪共享**，可用 `alignas(64)` 填充或让每个线程写入独立缓冲后再归约。

| 常见陷阱 | 原因 | 对策 |
| :--- | :--- | :--- |
| 迭代器失效 | `vector` 扩容或 `erase` 后继续使用旧迭代器 | 预先 `reserve`，使用 `erase` 返回值 |
| 悬空引用 | lambda 或对象保存了临时对象的引用 | 延长被引用对象生命周期，或按值捕获 |
| 移动对象后继续使用源对象 | 源对象只保证处于合法但未指定状态 | 移动后不再读取源对象 |
| 数据竞争 | 未同步的共享非原子读写 | 互斥量或原子操作建立 happens-before |
| `std::vector<bool>` 取引用 | 位压缩导致返回代理对象 | 需要引用语义时用 `std::vector<char>` |
| 有符号溢出与越界 | 未定义行为，优化后表现异常 | 使用无符号或检查边界，开启 UBSan |
| 无谓拷贝 | 传值参数或容器赋值未用移动 | `const&` 参数、`std::move` 赋值、`emplace` |

## 10. 教材化例题

### 例题 1：可变参数模板与完美转发

实现 `template <typename T, typename... Args> std::unique_ptr<T> my_make_unique(Args&&... args)`，把任意数量与值类别的参数转发给 `T` 的构造函数。

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>
template <typename T, typename... Args>
std::unique_ptr<T> my_make_unique(Args&&... args) {
    return std::unique_ptr<T>(new T(std::forward<Args>(args)...));
}
struct Point { int x, y; Point(int a, int b) : x(a), y(b) {} };
int main() {
    std::string s = "hello"; auto p = my_make_unique<Point>(3, 4), q = my_make_unique<std::string>(s);
    auto r = my_make_unique<std::string>(std::move(s));   // 转发右值：移动构造，s 被搬空
    std::cout << p->x << q->size() << ' ' << s.empty() << '\n';   // 3 5 1
}
```

<details>
<summary>Check Solution</summary>

要点：`Args&&...` 是包展开的转发引用，`std::forward<Args>(args)...` 在展开的同时保留每个实参的左值或右值类别：对 `s` 左值，`Args` 推导为 `std::string&`，`forward` 返回左值从而选择拷贝构造；对 `std::move(s)` 右值，`Args` 推导为 `std::string`，`forward` 返回右值引用从而选择移动构造，所以 `s` 被搬空。模板实例化发生在编译期，无运行期类型擦除开销；与手写 `new` 相比，返回值直接交给 `unique_ptr`，即使构造函数抛出异常也不会泄漏内存。

</details>

### 例题 2：多线程并行求和

用 4 个线程并行计算 $1 + 2 + \dots + N$（$N = 10^7$），每个线程负责一个连续区间并写入自己的部分和，主线程等待后合并。

```cpp
#include <iostream>
#include <thread>
#include <vector>
int main() {
    constexpr int T = 4; constexpr long long N = 10000000;
    std::vector<long long> part(T, 0);
    std::vector<std::thread> workers;
    for (int t = 0; t < T; ++t) {
        workers.emplace_back([&, t] {
            long long lo = N / T * t + 1, hi = (t == T - 1) ? N : N / T * (t + 1), sum = 0;
            for (long long i = lo; i <= hi; ++i) sum += i;
            part[t] = sum;                    // 每个线程只写自己的位置
        });
    }
    for (auto& w : workers) w.join();         // 必须等待所有线程结束
    long long total = 0;
    for (long long x : part) total += x;
    std::cout << total << '\n';               // 50000005000000
}
```

<details>
<summary>Check Solution</summary>

正确性：`part` 在启动线程前一次性分配，运行期间不再扩容，因此各线程写入 `part[t]` 不会触发重分配；每个下标只由一个线程写入，线程之间不存在数据竞争；主线程在 `join` 之后才读取结果，`join` 建立同步关系保证可见性。可用公式验证结果：$\sum_{i=1}^{N} i = \frac{N(N+1)}{2} = 50000005000000$。性能分析：每个线程执行 $O(N/T)$ 次加法，合并为 $O(T)$；但 `part` 中相邻的 `long long` 位于同一缓存行，多线程同时写入会产生伪共享导致缓存行乒乓，可用 `struct alignas(64) Padded { long long value; };` 将每个部分和隔离到独立缓存行改善；理论加速比还受线程创建、合并等串行部分限制（Amdahl 定律）。

</details>

## 11. 综合练习

### 练习

**练习 1**：写函数 `std::optional<double> safe_sqrt(double x)`，负数返回 `std::nullopt`；再用 `std::variant<int, double, std::string>` 保存三种值，并通过 `std::visit` 输出每个值的类型与内容。

<details>
<summary>Check Solution</summary>

```cpp
#include <cmath>
#include <iostream>
#include <optional>
#include <string>
#include <type_traits>
#include <variant>
std::optional<double> safe_sqrt(double x) { return x < 0 ? std::nullopt : std::optional<double>(std::sqrt(x)); }
int main() {
    std::cout << safe_sqrt(9.0).value_or(-1) << ' ' << safe_sqrt(-1.0).has_value() << '\n';  // 3 0
    std::variant<int, double, std::string> v = std::string("SolKnow");
    std::visit([](const auto& x) {
        using T = std::decay_t<decltype(x)>;
        if constexpr (std::is_same_v<T, int>) std::cout << "int: " << x << '\n';
        else if constexpr (std::is_same_v<T, double>) std::cout << "double: " << x << '\n';
        else std::cout << "string: " << x << '\n';
    }, v);
}
```

要点：`optional` 用 `nullopt` 表达「无值」，`value_or` 在空时返回默认值，避免用 `-1` 之类的魔法值；`variant` 在运行期安全持有备选类型之一，`std::visit` 对当前类型调用访问器；泛型 lambda 配合 `if constexpr` 在编译期为每个备选类型选择分支。时间复杂度均为 $O(1)$（字符串输出与其长度线性相关）。

</details>

**练习 2**：下面代码在多线程下结果错误，指出问题并用两种方式修复（`std::atomic<int>` 与 `std::mutex`）：`int counter = 0; auto work = [&] { for (int i = 0; i < 100000; ++i) ++counter; }; std::thread t1(work), t2(work); t1.join(); t2.join();`。

<details>
<summary>Check Solution</summary>

`++counter` 是「读取、加一、写回」三步非原子操作，两个线程可能同时读到相同旧值并互相覆盖，构成数据竞争，属于未定义行为，最终计数可能明显小于 200000。修复一：`std::atomic<int> counter{0};` 并在循环中使用 `++counter;` 或 `counter.fetch_add(1, std::memory_order_relaxed);`（只做计数无需同步顺序时可用 relaxed）。修复二：`std::mutex mtx;` 在 `++counter` 外层加 `std::lock_guard<std::mutex> lk(mtx);`，注意锁的保护范围应尽量小（放在循环体内保护单次自增，而不是包住整个循环，否则两个线程完全串行化）。原子自增通常比互斥量更快，但涉及多变量不变量时仍应使用互斥量统一保护。

</details>
