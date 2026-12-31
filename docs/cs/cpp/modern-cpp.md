---
title: 现代 C++ 特性 (Modern C++)
description: 移动语义、完美转发、智能指针、constexpr、optional/variant/string_view 与标准演进
---

# 现代 C++ 特性：从移动语义到智能指针

> **教材化导言**：C++11 是一场「语义革命」。它以**右值引用**为基石，引入了移动语义、完美转发、lambda 闭包、智能指针与并发库，把「资源管理」从易错的手工劳动升级为**类型系统保证**。本页从值类别与引用折叠的推导规则出发，系统梳理现代 C++ 的抽象原语，并深入分析智能指针引用计数的原子性代价与循环引用问题。掌握本页后，你将能读懂任意现代 C++ 库的类型推导，并写出既安全又高效的资源管理代码。

<KnowledgeCard type="info" title="核心定义">

**值类别 (Value Category)**：表达式的两种基本属性——**左值 (lvalue)** 有名字且可取地址；**右值 (rvalue)** 是临时的。C++11 细分为 `lvalue`、`xvalue`（将亡值）、`prvalue`（纯右值）。

**右值引用 (Rvalue Reference)** `T&&`：可绑定到将亡值的引用类型，是「移动语义」的类型基础。

**移动语义 (Move Semantics)**：把源对象的**资源所有权**转移给目标对象，避免深拷贝。

**完美转发 (Perfect Forwarding)**：通过转发引用与 `std::forward`，把实参的**值与值类别**原样传递给下层函数。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 值类别与右值引用

- **左值**：有持久身份，可取地址，如变量名 `x`。
- **纯右值**：临时对象 / 字面量，如 `42`、`x + y`。
- **将亡值**：即将被销毁、可被移动的对象，如 `std::move(x)` 的结果。

右值引用 `T&&` 专门绑定将亡值，从而让编译器选择**移动**而非拷贝。

### 1.2 引用折叠与完美转发

**引用折叠规则**（对类型别名与模板推导）：

$$
\&\,\& \to \&,\quad \&\,\&\& \to \&,\quad \&\&\,\& \to \&,\quad \&\&\,\&\& \to \&\&
$$

**命题 (转发引用)**：当模板参数 `T` 通过 `T&&` 形参推导时，`T` 对左值实参推导为 `U&`，对右值实参推导为 `U`；经折叠后 `T&&` 分别成为 `U&` 与 `U&&`。因此：

```cpp
template <class T> void f(T&& x);   // 既能接左值也能接右值
```

配合 `std::forward<T>(x)` 即可把 `x` 的原始值类别转发给下层，实现完美转发。

### 1.3 auto 与 decltype

- `auto`：按**模板推导**规则推导（按值丢弃顶层 const 与引用）。
- `auto&` / `const auto&`：保留引用与 const。
- `decltype(expr)`：返回表达式的**声明类型**，`decltype((x))`（加括号）对左值返回引用 `T&`，`decltype(x)` 返回 `T`。

### 1.4 结构化绑定 (Structured Binding, C++17)

```cpp
auto [id, name, score] = getStudent();   // 依次绑定到返回对象的成员
```

它本质是绑定到副本（`auto`）或引用（`auto&`）的各成员，极大简化了 `pair` / `tuple` / 结构体的解包。

### 1.5 constexpr / constinit

- `constexpr` 变量：编译期求值。
- `constexpr` 函数：**可**在编译期或运行期调用（C++14 起允许循环与分支）。
- `constinit`（C++20）：要求变量**在编译期完成初始化**，避免静态初始化顺序问题（SIOF）。

<KnowledgeCard type="theorem" title="移动语义的不变量">

移动构造 / 移动赋值执行后，源对象必须处于「**有效但未指定** (valid but unspecified) 状态」：可以安全析构、可以重新赋值，但其具体值不应被依赖。标准库容器与智能指针均遵守此约定。

</KnowledgeCard>

---

## 2. 智能指针：引用计数与所有权 (Ownership)

### 2.1 三种智能指针的语义

| 类型 | 所有权 | 拷贝 | 底层 | 适用 |
| --- | --- | --- | --- | --- |
| `unique_ptr<T>` | 独占 | 禁止（可移动） | 裸指针 + 无开销删除器 | 默认首选 |
| `shared_ptr<T>` | 共享 | 允许（计数 +1） | 指针 + 控制块（含强弱计数） | 多处共享生命周期 |
| `weak_ptr<T>` | 观察 | 允许（不增强计数） | 引用 `shared_ptr` 控制块 | 打破循环引用 |

### 2.2 shared_ptr 引用计数的原子性与代价

`shared_ptr` 的**强引用计数**与**弱引用计数**是**原子变量**，其增减使用原子操作，保证多线程下拷贝 / 析构 `shared_ptr` 是线程安全的（对象本身仍可能不共享安全）。

**代价分析**：
- 每次拷贝 / 析构需一次**原子增减**，远贵于普通整数自增（涉及内存栅栏与缓存一致性）。
- 控制块往往**单独分配**（除非用 `make_shared` 合并为一次分配）。
- 高并发下多个 `shared_ptr` 指向同一对象时，对同一计数的原子写会造成**缓存行争用 (false sharing)**。

**推荐**：优先 `unique_ptr`；需要共享时才用 `shared_ptr`；用 `make_shared` / `make_unique` 减少分配次数并提升异常安全。

### 2.3 循环引用问题

**命题 (循环引用导致泄漏)**：若对象 $A$ 与 $B$ 通过 `shared_ptr` 互相持有，则两者的强引用计数**永远不会归零**，析构函数永不调用，资源永久泄漏。

证明：$A$ 被 $B$ 的成员持有（计数 $\ge 1$），$B$ 被 $A$ 的成员持有（计数 $\ge 1$）。即便外部所有 `shared_ptr` 都析构，内部仍互相持有一份强引用，计数保持 $\ge 1$，故不触发释放。$\blacksquare$

**修复**：把环中**一个方向**改为 `weak_ptr`（观察者不拥有对象），即可打破环。

---

## 3. 代码实现 (Implementation)

下面演示完美转发工厂、智能指针家族与 C++17 词法类型：

```cpp
#include <iostream>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <variant>

// 1) 完美转发工厂：把实参原样转发给构造函数
template <class T, class... Args>
std::unique_ptr<T> make(Args&&... args) {
    return std::make_unique<T>(std::forward<Args>(args)...);
}

struct Connection {
    std::string host;
    int port;
    Connection(std::string h, int p) : host(std::move(h)), port(p) {
        std::cout << "connect " << host << ':' << port << '\n';
    }
    ~Connection() { std::cout << "disconnect " << host << '\n'; }
};

// 2) 循环引用演示：双向链表节点
struct Node {
    int value;
    std::shared_ptr<Node> next;    // 强引用：拥有下一个节点
    std::weak_ptr<Node>   prev;    // 弱引用：观察上一个节点，避免环
    explicit Node(int v) : value(v) {}
};

// 3) optional / variant / string_view
std::optional<int> parse_positive(std::string_view sv) {
    try {
        int v = std::stoi(std::string(sv));
        if (v > 0) return v;
    } catch (...) {}
    return std::nullopt;           // 明确表达「无值」
}

int main() {
    // unique_ptr：独占所有权，通过基类工厂创建
    auto conn = make<Connection>("localhost", 8080);

    // shared_ptr + weak_ptr：构建双向链表，无循环泄漏
    auto a = std::make_shared<Node>(1);
    auto b = std::make_shared<Node>(2);
    a->next = b;                   // a 拥有 b
    b->prev = a;                   // b 观察 a（弱引用）

    // variant：类型安全的联合体
    std::variant<int, std::string> v = "hello";
    v = 42;
    std::visit([](auto&& x) { std::cout << "variant: " << x << '\n'; }, v);

    // optional + string_view：零拷贝解析
    if (auto n = parse_positive("123")) {
        std::cout << "parsed = " << *n << '\n';
    }

    return 0;  // 作用域结束：conn 析构，a/b 因弱引用打破环而正常释放
}
```

<KnowledgeCard type="code" title="工程要点">

- **`std::make_unique` / `std::make_shared`**：一次分配、异常安全，优于裸 `new`。
- **`std::forward<Args>(args)...`**：在可变参数转发中保留每个实参的值类别，是「工厂」类组件的标配。
- **`std::string_view`**：只是「指针 + 长度」的**非拥有**视图，零拷贝，但需保证底层字符串存活期覆盖其使用期。
- **`std::optional` / `std::variant`**：以类型系统表达「可能无值」与「多选一」，替代易错的哨兵值与裸联合体。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：引用折叠结果判定

**题目**：给出 `T` 的推导结果与形参类型。

```cpp
template <class T> void g(T&& x);
int a = 0;
g(a);      // (1)
g(42);     // (2)
```

<details>
<summary>Check Solution</summary>

- (1) `g(a)`：`a` 是左值，转发引用规则推导 `T = int&`，形参 `T&&` 经引用折叠 `int& && → int&`，即 `int&`。
- (2) `g(42)`：`42` 是右值，推导 `T = int`，形参为 `int&&`。

这解释了为何 `T&&` 是「万能引用」：它既能绑定左值也能绑定右值，具体类型由实参的值类别决定。

</details>

### 例题 2：为什么移动后源对象未指定

**题目**：下面代码输出什么？是否可依赖？

```cpp
std::string s = "hello world, a long string";
std::string t = std::move(s);
std::cout << s.size() << '\n';
```

<details>
<summary>Check Solution</summary>

`std::move` 只是把 `s` 转换为右值引用，触发 `std::string` 的**移动构造**。移动后 `s` 处于「有效但未指定」状态：常见实现下 `s` 变为空串，`size()` 输出 `0`，但**标准不保证**其值。

因此可以安全地析构 `s` 或对其重新赋值（如 `s = "new"`），但**不应依赖** `s` 在移动后仍为原值或空串。这是「移动语义不变量」的直接体现。

</details>

### 例题 3：识别循环引用

**题目**：下面的 `Parent` / `Child` 是否会泄漏？如何修复？

```cpp
struct Child;
struct Parent { std::shared_ptr<Child> child; };
struct Child  { std::shared_ptr<Parent> parent; };
```

<details>
<summary>Check Solution</summary>

会**泄漏**。`Parent` 持有 `shared_ptr<Child>`，`Child` 持有 `shared_ptr<Parent>`，两者强引用计数互相支撑，永不归零，构成循环引用。

修复：把其中一个方向改为 `std::weak_ptr`，例如：

```cpp
struct Child { std::weak_ptr<Parent> parent; };  // 子观察父，不拥有父
```

`weak_ptr` 不增加强引用计数，因此当外部 `shared_ptr` 全部释放后，环被打破，对象正常析构。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：实现泛型完美转发包装

**题目**：写一个 `invoke_twice`，把同一组参数完美转发给一个函数并调用两次。

<details>
<summary>Check Solution</summary>

```cpp
#include <utility>

template <class F, class... Args>
void invoke_twice(F&& f, Args&&... args) {
    // 注意：若被调函数可能「消费」参数（如移动），第二次调用需重传副本
    std::forward<F>(f)(std::forward<Args>(args)...);
    std::forward<F>(f)(std::forward<Args>(args)...);   // 谨慎：可能重复移动
}
```

要点：完美转发会**保留值类别**，若下层函数按值接收并移动了 `args`，第二次转发的实参可能已被移动。工程中若需多次使用，应先拷贝或改为传左值。这体现了「转发并不复制」的语义边界。

</details>

### 练习 2：unique_ptr 的所有权转移

**题目**：解释 `std::unique_ptr` 为什么不能拷贝、却可以放入 `std::vector`？

<details>
<summary>Check Solution</summary>

`unique_ptr` 表达**独占所有权**，拷贝会导致两个指针指向同一资源并重复释放，因此拷贝构造 / 拷贝赋值被 `= delete`。

但它**支持移动**：`std::move` 明确转移所有权，源指针置空。`std::vector` 在扩容 / 元素搬移时对元素执行**移动**而非拷贝，因此 `std::vector<std::unique_ptr<T>>` 合法且常用。这也说明「可移动」是放入标准容器的充分条件。

</details>

### 练习 3：constexpr 与运行期计算

**题目**：`constexpr int fib(int n)` 既能在编译期也能在运行期调用。如何确保某个值**一定**在编译期求值？

<details>
<summary>Check Solution</summary>

用 `constexpr` 变量初始化，或 `static_assert`：

```cpp
constexpr int f10 = fib(10);                 // 编译期求值（结果用作常量）
static_assert(fib(10) == 55, "check");       // 强制编译期求值
```

若只需编译期常量而不关心是否真的在编译期算，用 `constexpr` 变量即可；若要**强制**编译期求值，`static_assert` 或把结果用于模板实参（如 `std::array<int, fib(10)>`）是可靠手段。C++20 的 `consteval` 更进一步：函数**只能**在编译期调用。

</details>
