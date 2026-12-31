---
title: 异常处理 (Exception Handling)
description: 栈展开与 RAII、异常安全等级、noexcept 与移动语义优化、构造析构抛异常的陷阱
---

# 异常处理：从栈展开到异常安全等级

> **教材化导言**：异常 (Exception) 是 C++ 表达「无法在本地处理的错误」的机制。它把「错误检测」与「错误处理」在代码结构上解耦，并通过**栈展开 (Stack Unwinding)** 与 RAII 保证资源在异常穿越作用域时被正确回收。本页将建立异常安全的形式化分级（基本 / 强 / 不抛），剖析 `noexcept` 如何影响移动语义与容器行为，并指出「构造 / 析构中抛异常」的经典陷阱。掌握本页后，你能为每个函数声明其异常安全等级，并写出异常安全的工程代码。

<KnowledgeCard type="info" title="核心定义">

**异常 (Exception)**：`throw` 抛出的对象，沿调用栈向上传播，直到被匹配的 `catch` 捕获。

**栈展开 (Stack Unwinding)**：异常传播时，编译器自动为已构造的局部对象调用析构函数的逆序过程。

**noexcept**：声明「函数不抛异常」的契约；若违反，程序调用 `std::terminate`。

**异常安全等级 (Exception Safety Levels)**：描述函数在抛出异常后对对象状态的保证强度，由弱到强为：不抛 (nothrow) > 强 (strong) > 基本 (basic) > 无保证 (no guarantee)。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 栈展开定理

**定理 (Stack Unwinding)**：当异常从函数 $f$ 抛出并传播出去时，$f$ 中所有**已完全构造**的局部对象，其析构函数将按**构造的逆序**被调用；未完成构造的对象不调用析构。

证明依赖 RAII：语言规定异常离开作用域等价于「作用域以异常方式退出」，因而触发与正常退出相同的析构序列（逆序）。这一机制使得「在构造函数中获取、在析构函数中释放」的资源在异常路径下依然被回收。$\blacksquare$

### 1.2 异常安全等级的层级关系

| 等级 | 保证 | 示例 |
| --- | --- | --- |
| **不抛 (nothrow)** | 承诺绝不抛出 | `swap`、`std::vector::size` |
| **强 (strong)** | 操作原子：成功则生效，失败则**回滚**到操作前状态 | copy-and-swap 赋值 |
| **基本 (basic)** | 失败后对象仍**有效**且不变量成立，但值可能改变 | 可能部分修改的操作 |
| **无保证 (no)** | 失败后对象可能处于无效状态 | 裸资源手写操作 |

**蕴含关系**：强 $\Rightarrow$ 基本 $\Rightarrow$（对象至少有效）。强异常安全通常通过「先构造临时副本，成功后 `swap`」实现。

### 1.3 noexcept 与移动语义优化

**命题 (容器扩容的移动选择)**：`std::vector` 在扩容时，若元素的移动构造函数**不是 `noexcept`**，为避免「移动中途抛异常导致源容器被破坏」，容器会**退化为拷贝**元素。

证明：扩容需把旧存储的元素搬到新存储。若采用移动，一旦某次移动构造抛出，旧存储中被移动过的元素已处于未指定状态，容器无法回滚，$vector$ 将违反其基本安全保证。若移动被标记 `noexcept`，则可保证「要么全成功、要么不发生」，故安全采用移动。$\blacksquare$

**结论**：为移动构造 / 移动赋值标注 `noexcept` 是重要的性能实践。

### 1.4 构造与析构中抛异常的陷阱

- **构造函数抛出**：对象**完全未构造**，其析构函数**不会被调用**（但已构造完成的**成员与基类**会被正确析构）。因此若构造函数在「已获取资源 A 之后、获取资源 B 之前」抛出，A 必须由 RAII 成员托管，否则泄露。
- **析构函数抛出**：析构常在栈展开中被调用。若此时抛出，将出现**两个活跃异常**，语言规定直接 `std::terminate`。因此析构应声明 `noexcept`（默认），并把可能失败的操作内部捕获。

---

## 2. 机制与开销分析 (Mechanism)

### 2.1 零开销异常模型

主流实现（Itanium ABI）采用**零开销 (zero-cost)** 异常模型：

- **不抛异常的正常路径**：几乎没有额外运行时开销（不执行异常检查指令）。
- **代价转移到「抛出时」**：`throw` 时依赖编译器生成的展开表（`.eh_frame` / LSDA）回溯栈、查找匹配的 `catch`，开销较大。
- **二进制体积**：展开表会增加可执行文件体积。

对比之下，返回错误码 (error code) 的模型在正常路径有检查成本，但无展开表开销。因此「异常是否值得」取决于错误的发生频率：**罕见错误用异常，常见错误用返回值**（如 `std::optional` / `std::expected`）。

### 2.2 noexcept 对代码生成的影响

- 被标记 `noexcept` 的函数，编译器可省去部分展开相关代码，并允许更激进的优化（如省略栈展开表项）。
- `noexcept(expr)` 可用于条件性声明：`void f() noexcept(std::is_nothrow_move_constructible_v<T>)`。
- 标准库容器与算法依据 `noexcept` 决定是否移动元素（见 1.3）。

<KnowledgeCard type="warning" title="契约违反的后果">

`noexcept` 是**契约**而非提示。若函数实际抛出异常而声明为 `noexcept`，不会「忽略异常」，而是立即调用 `std::terminate` 终止程序。因此只应对真正不会失败的函数（或能内部吞掉异常的函数）标注 `noexcept`。

</KnowledgeCard>

---

## 3. 代码实现 (Implementation)

下面实现一个满足**强异常安全**的栈容器，并演示 RAII 守卫：

```cpp
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <stdexcept>
#include <utility>

template <class T>
class Stack {
public:
    Stack() = default;
    ~Stack() { delete[] data_; }

    Stack(const Stack& other) { copy_from(other); }

    // 强异常安全赋值：copy-and-swap
    Stack& operator=(Stack other) noexcept {
        swap(other);
        return *this;
    }

    Stack(Stack&& other) noexcept
        : data_(other.data_), size_(other.size_), cap_(other.cap_) {
        other.data_ = nullptr; other.size_ = other.cap_ = 0;
    }

    void push(const T& value) {
        ensure_capacity();            // 可能抛出；此时容器保持原状（强保证）
        data_[size_++] = value;       // 复制赋值（若抛出，元素数未增，见说明）
    }

    T pop() {
        if (empty()) throw std::out_of_range("pop on empty stack");
        return data_[--size_];        // 返回值拷贝可能抛出：已先减 size_
    }

    const T& top() const {
        if (empty()) throw std::out_of_range("top on empty stack");
        return data_[size_ - 1];
    }

    bool empty() const noexcept { return size_ == 0; }
    std::size_t size() const noexcept { return size_; }

    void swap(Stack& o) noexcept {
        std::swap(data_, o.data_);
        std::swap(size_, o.size_);
        std::swap(cap_, o.cap_);
    }

private:
    void ensure_capacity() {
        if (size_ < cap_) return;
        std::size_t new_cap = cap_ ? cap_ * 2 : 1;
        T* new_data = new T[new_cap];              // 若抛出，*this 未变（强保证）
        for (std::size_t i = 0; i < size_; ++i)
            new_data[i] = std::move_if_noexcept(data_[i]);
        delete[] data_;
        data_ = new_data;
        cap_ = new_cap;
    }

    void copy_from(const Stack& other) {
        data_ = new T[other.cap_];                 // 先分配
        for (std::size_t i = 0; i < other.size_; ++i)
            data_[i] = other.data_[i];
        size_ = other.size_;
        cap_ = other.cap_;
    }

    T* data_ = nullptr;
    std::size_t size_ = 0;
    std::size_t cap_ = 0;
};

// RAII 守卫：作用域退出时执行任意收尾动作（不限资源释放）
class ScopeGuard {
public:
    explicit ScopeGuard(std::function<void()> on_exit)
        : on_exit_(std::move(on_exit)) {}
    ~ScopeGuard() { if (on_exit_) on_exit_(); }
    ScopeGuard(const ScopeGuard&) = delete;
    ScopeGuard& operator=(const ScopeGuard&) = delete;
private:
    std::function<void()> on_exit_;
};

int main() {
    Stack<int> s;
    for (int i = 0; i < 5; ++i) s.push(i * i);
    std::cout << "top = " << s.top() << ", size = " << s.size() << '\n';

    Stack<int> t = s;              // 拷贝构造
    Stack<int> u = std::move(s);   // 移动构造，noexcept

    try {
        Stack<int> e;
        e.pop();                   // 抛出 out_of_range
    } catch (const std::exception& ex) {
        std::cout << "caught: " << ex.what() << '\n';
    }
    return 0;
}
```

<KnowledgeCard type="code" title="设计要点">

- **`std::move_if_noexcept`**：仅当元素的移动构造为 `noexcept`（或不可拷贝）时才移动，否则拷贝——这正是标准容器保证强异常安全的手法。
- **先分配后修改**：`ensure_capacity` 先成功分配新存储，再搬移元素，保证失败时容器不变。
- **pop 先减 size**：即使返回值拷贝抛出，也不破坏「已弹出的元素不再属于栈」的语义。
- **析构不抛出**：`~Stack` 仅 `delete[]`，天然 `noexcept`。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：判断异常安全等级

**题目**：`v.push_back(x)` 在 `vector` 扩容时抛出 `std::bad_alloc`，`v` 的状态如何？属于哪个等级？

<details>
<summary>Check Solution</summary>

标准库保证 `vector::push_back` 提供**强异常安全**（当元素类型可拷贝且其操作不抛异常时）：若扩容过程中分配失败或元素搬运抛出，`v` **保持操作前状态**。

机制：`vector` 先分配更大的新存储，再搬运元素；只有全部成功后，才更新内部指针并释放旧存储（或使用 `move_if_noexcept` 在移动可能抛出时退回拷贝）。因此异常发生时旧存储完好。

</details>

### 例题 2：为什么移动构造应标注 noexcept

**题目**：若类 `T` 的移动构造未标注 `noexcept`，`std::vector<T>` 扩容会怎样？

<details>
<summary>Check Solution</summary>

`vector` 在扩容时使用 `std::move_if_noexcept<T>`：当 `T` 的移动构造**不是 `noexcept`** 且 `T` 可拷贝时，容器会选择**拷贝**元素，以保证强异常安全（避免移动中途抛出导致源容器被破坏）。

因此未标注 `noexcept` 的移动构造会**丧失扩容时的移动优化**，退化为 O(n) 次深拷贝。结论：移动构造 / 移动赋值应尽量声明 `noexcept`，这对放入标准容器的类型尤为重要。

</details>

### 例题 3：构造函数抛异常的资源泄露

**题目**：下面构造函数抛出时，`buffer` 是否泄露？如何修复？

```cpp
struct Widget {
    int* buffer;
    Widget() {
        buffer = new int[1024];
        // 若此后抛异常...
        throw std::runtime_error("boom");
    }
};
```

<details>
<summary>Check Solution</summary>

**会泄露**。由于构造函数抛出，`Widget` 对象**未完成构造**，其析构函数**不会被调用**，`buffer` 指向的内存永久泄露（尽管任何**已完全构造**的成员 / 基类仍会被析构）。

修复：用 RAII 成员托管资源，例如 `std::unique_ptr<int[]> buffer;`。这样即使构造函数体抛出，`buffer` 作为已构造成员仍会在栈展开中被析构、自动释放。这体现了「**构造函数中获取的每个资源都应由成员托管**」的原则。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：为函数声明异常安全等级

**题目**：为下列函数标注其异常安全等级，并说明理由：`swap`、`vector::clear`、自定义 `push_back`（内部保证先分配后搬移）。

<details>
<summary>Check Solution</summary>

- `swap`（对可使用 `noexcept` 交换的类型）：**不抛 (nothrow)**。只交换指针与整数，不分配内存，标记 `noexcept`。
- `vector::clear`：**不抛**（对析构不抛的元素类型）。仅调用元素析构并置 `size=0`，不释放容量，不分配。
- 自定义 `push_back`（先分配后搬移）：**强 (strong)**。分配失败或搬移抛出时，容器保持操作前状态，原子生效。

等级判定经验：涉及「分配 / 可能抛出的用户代码」的操作，尽量设计为强；纯交换 / 释放类的操作应做到不抛。

</details>

### 练习 2：实现异常安全的资源包装

**题目**：写一个 RAII 包装 `malloc` / `free` 的类，保证异常安全。

<details>
<summary>Check Solution</summary>

```cpp
#include <cstdlib>
#include <utility>

class RawBuffer {
public:
    explicit RawBuffer(std::size_t bytes)
        : ptr_(std::malloc(bytes)) {
        if (!ptr_) throw std::bad_alloc();       // 失败即抛出，无资源泄露
    }
    ~RawBuffer() { std::free(ptr_); }            // 默认 noexcept

    RawBuffer(const RawBuffer&)            = delete;
    RawBuffer& operator=(const RawBuffer&) = delete;
    RawBuffer(RawBuffer&& o) noexcept : ptr_(o.ptr_) { o.ptr_ = nullptr; }
    RawBuffer& operator=(RawBuffer&& o) noexcept {
        if (this != &o) { std::free(ptr_); ptr_ = o.ptr_; o.ptr_ = nullptr; }
        return *this;
    }

    void* get() const noexcept { return ptr_; }

private:
    void* ptr_;
};
```

要点：构造函数在失败时**直接抛出**，绝不会构造出半成品对象；析构负责释放且不抛。这就是「异常安全的资源管理类」标准形态。

</details>

### 练习 3：noexcept 误用排查

**题目**：下面的 `noexcept` 标注有何问题？

```cpp
std::string to_upper(std::string s) noexcept {
    std::string r;
    for (char c : s) r += std::toupper(static_cast<unsigned char>(c));
    return r;
}
```

<details>
<summary>Check Solution</summary>

**问题**：`std::string` 的追加会**分配内存**，可能抛出 `std::bad_alloc`；函数体本身也可能因构造 / 拷贝抛出。一旦抛出，由于声明了 `noexcept`，程序将直接 `std::terminate`，而非让调用者捕获处理。

修复：**移除 `noexcept`**，让异常正常传播；仅当函数确实不会失败（不涉及分配、不调用可能抛出的用户代码）时才标注 `noexcept`。这个例子说明：`noexcept` 不能随意添加，它是必须被兑现的契约。

</details>
