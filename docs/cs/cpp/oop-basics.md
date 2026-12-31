---
title: 面向对象基础 (OOP Basics)
description: 从类与对象的内存布局、this 指针、构造析构顺序到 RAII 与拷贝控制的系统讲解
---

# 面向对象基础：从类布局到 RAII 语义

> **教材化导言**：面向对象不是「把函数塞进结构体」，而是以**类型**为单位封装「数据 + 不变量 + 生命周期」的工程方法。本页从编译器如何为类分配内存讲起，逐步建立 `this` 指针、构造 / 析构顺序、拷贝控制（Rule of Three / Five / Zero）与 RAII 的完整认知。掌握本页后，你能精确计算任意类的大小，并为一个资源管理类写出满足异常安全的拷贝 / 移动行为。

<KnowledgeCard type="info" title="核心定义">

**类 (Class)**：一种用户自定义类型，由数据成员 (Data Members) 与成员函数 (Member Functions) 组成。对象的**内存布局**由编译器根据成员类型、对齐规则与继承关系确定。

**不变量 (Class Invariant)**：在对象生命周期内（构造完成之后、析构开始之前）恒为真的性质。例如「指针成员总是指向已分配内存」。所有成员函数的职责即「维护不变量」。

**this 指针**：非静态成员函数隐含的第一个参数，类型为 `T* const`（const 成员函数中为 `const T* const`）。它指向调用该函数的对象，是成员访问与运算符重载的基础。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 类与对象的关系

类是一个**编译期概念**，它本身不占运行时内存；对象是类的**实例化**，在运行期占用内存。二者关系类似「类型」与「变量」：

- `sizeof(ClassName)` 是编译期常量，等于该类对象所需字节数。
- 空类（不含任何成员）的 `sizeof` 至少为 $1$，因为 C++ 要求**每个对象拥有唯一地址**。

### 1.2 构造 / 析构顺序定理

**定理 (Construction / Destruction Order)**：设类 `D` 派生自 `B`，且 `D` 含有成员 `m1, m2`。

1. **构造顺序**：基类 `B` → 成员（按**声明顺序**，非初始化列表顺序）→ 派生类构造函数体。
2. **析构顺序**：与构造**严格相反**：派生类析构函数体 → 成员逆序 → 基类 `B`。

**证明（析构必须逆序）**：析构的责任是释放资源。若先析构基类，则派生类作为「更具体」的类型仍需访问其基类子对象（如虚表指针、基类成员），一旦基类已析构，派生类析构中对基类的访问即为**使用已销毁对象**。因此语言规定必须逆序，保证依赖者晚于被依赖者销毁。$\blacksquare$

<KnowledgeCard type="warning" title="常见陷阱">

成员初始化顺序由**声明顺序**决定，与初始化列表书写顺序无关。若初始化列表中 `b(a)` 而 `b` 的声明早于 `a`，则 `b` 会用**未初始化的 `a`** 初始化。编译器在 `-Wreorder` 下会给出警告。

</KnowledgeCard>

### 1.3 拷贝控制与 Rule of Three / Five / Zero

**特殊成员函数**共有 6 个：默认构造、析构、拷贝构造、拷贝赋值、移动构造、移动赋值。

**Rule of Three**：若需要自定义析构、拷贝构造、拷贝赋值中的**任意一个**，通常三者都需要自定义（因为存在需要手工管理的资源）。

**Rule of Five**：C++11 之后扩展到移动构造与移动赋值，共五个。

**Rule of Zero**：最优雅的做法——让成员自己管理资源（如使用 `std::string` / `std::vector` / 智能指针），从而使类**无需**声明任何特殊成员函数，由编译器默认生成即可正确工作。

| 规则 | 适用场景 | 是否声明特殊成员 |
| --- | --- | --- |
| Rule of Three | 手工管理裸资源 | 析构 + 拷贝构造 + 拷贝赋值 |
| Rule of Five | 手工管理且需移动优化 | 上述 + 移动构造 + 移动赋值 |
| Rule of Zero | 成员自带资源管理 | 一个都不声明 |

---

## 2. 内存布局与复杂度分析 (Memory & Complexity)

### 2.1 对象大小与对齐

C++ 对象大小满足**对齐 (Alignment)** 约束：每个成员的起始偏移必须是其对齐值的整数倍；对象总大小是其最大成员对齐值的整数倍。

设成员为上表的类型，则对象布局与填充 (Padding) 如下：

```cpp
struct Layout {
    char   a;   // offset 0
    int    b;   // 需 4 字节对齐 → offset 4（0..3 填充 3 字节）
    double c;   // 需 8 字节对齐 → offset 8
};              // sizeof(Layout) == 16
```

**填充代价公式**：若成员按「由大到小」排列，可最小化填充。最优排列下，对象大小的下界为各成员大小之和。

### 2.2 维度与函数调用成本

| 操作的抽象 | 运行时成本 | 说明 |
| --- | --- | --- |
| 非虚成员函数调用 | 普通函数调用 | 编译期确定地址，可内联 |
| 访问数据成员 | 一次 `this + offset` 寻址 | 与 C 结构体访问等价 |
| 构造 / 析构 | $O(\text{成员数})$ | 逐成员调用其构造 / 析构 |
| 拷贝构造 | $O(n)$，$n$ 为语义大小 | 深拷贝时含堆分配 |

<KnowledgeCard type="complexity" title="复杂度分析">

构造 / 析构的复杂度为 $O(k)$，其中 $k$ 是**递归展开后的成员总数**（含基类子对象、数组成员元素）。因此对含大量成员的聚合类型进行按值传递的**隐式拷贝**，可能带来 O(n) 的隐藏成本——这正是引入移动语义的动机之一。

</KnowledgeCard>

### 2.3 RAII 的资源收敛性

**命题 (RAII 不泄露)**：若资源 $R$ 在构造函数中获取、在析构函数中释放，则对任何控制流出口（`return`、`break`、异常抛出），$R$ 的生命周期都收敛于宿主对象的作用域。

**证明**：C++ 标准规定，对象离开作用域时（无论正常还是异常），必调用其析构函数。由于 $R$ 的生命周期与宿主对象绑定，故 $\text{lifetime}(R) \subseteq \text{lifetime}(\text{host})$，资源必然被释放。$\blacksquare$

---

## 3. 代码实现 (Implementation)

下面实现一个满足 **Rule of Five** 且提供**强异常安全**的 RAII 缓冲区类，并重载下标运算符与流输出运算符：

```cpp
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <utility>

class Buffer {
public:
    // 1) 构造函数：获取资源，可能抛出（但不会泄露）
    explicit Buffer(std::size_t n)
        : size_(n), data_(new int[n]()) {  // new int[n]() 值初始化为 0
    }

    // 2) 析构函数：释放资源，绝不抛出
    ~Buffer() { delete[] data_; }

    // 3) 拷贝构造：深拷贝，强异常安全
    Buffer(const Buffer& other)
        : size_(other.size_), data_(new int[other.size_]) {
        std::copy(other.data_, other.data_ + size_, data_);
    }

    // 4) 拷贝赋值：copy-and-swap，强异常安全（见例题 1）
    Buffer& operator=(Buffer other) {  // 注意：按值传参，复用拷贝构造
        swap(other);
        return *this;
    }

    // 5) 移动构造：窃取资源，noexcept（保证 vector 扩容走移动）
    Buffer(Buffer&& other) noexcept
        : size_(other.size_), data_(other.data_) {
        other.data_ = nullptr;
        other.size_ = 0;
    }
    // 移动赋值由 operator= 按值重载统一处理

    // 下标运算符：只读 / 可写两个重载，维护不变量（越界交由调用者负责）
    int&       operator[](std::size_t i)       { return data_[i]; }
    const int& operator[](std::size_t i) const { return data_[i]; }

    std::size_t size() const noexcept { return size_; }

    void swap(Buffer& other) noexcept {
        std::swap(size_, other.size_);
        std::swap(data_, other.data_);
    }

private:
    std::size_t size_;   // 不变量：size_ 与 data_ 指向的元素个数一致
    int*        data_;   // 不变量：非空（移动后允许为空）
};

// 流输出运算符：非成员友元风格，复用公有接口
std::ostream& operator<<(std::ostream& os, const Buffer& b) {
    os << '[';
    for (std::size_t i = 0; i < b.size(); ++i) {
        os << b[i] << (i + 1 == b.size() ? "" : ", ");
    }
    return os << ']';
}

int main() {
    Buffer a(4);
    a[0] = 10; a[1] = 20; a[2] = 30; a[3] = 40;

    Buffer b = a;              // 拷贝构造
    Buffer c = std::move(a);   // 移动构造：a 变为空

    std::cout << "b = " << b << '\n';   // [10, 20, 30, 40]
    std::cout << "a.size() = " << a.size() << '\n';  // 0
    return 0;
}
```

<KnowledgeCard type="code" title="设计要点">

- **`explicit`**：单参数构造函数应声明为 `explicit`，避免隐式转换（如 `Buffer b = 4;` 被意外允许）。
- **按值参数实现赋值**：`operator=(Buffer other)` 把拷贝 / 移动的语义选择交给调用方（左值传拷贝、右值传移动），实现「一份代码同时支持拷贝赋值与移动赋值」的 copy-and-swap。
- **`noexcept` 移动构造**：标准库容器在扩容时**优先使用 `noexcept` 的移动构造**，否则退化为拷贝以保证强异常安全。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：证明 copy-and-swap 满足强异常安全

**题目**：说明 `Buffer& operator=(Buffer other)` 为何能提供**强异常安全**（操作要么成功、要么保持原对象不变）。

<details>
<summary>Check Solution</summary>

**证明**：
1. 参数 `other` 是**拷贝**，其构造（含深拷贝分配）在进入函数体前完成；若此处抛出，`*this` **未被触碰**，保持原状。
2. 函数体内仅执行 `swap`，而 `swap` 只交换两个指针与两个整数，**不分配、不抛出**（标记 `noexcept`）。
3. 因此任何异常都发生在「修改 `*this` 之前」，一旦进入 `swap` 则必成功。

结论：要么整体成功，要么原对象不变，满足**强异常安全**。此外，当实参为右值时，`other` 由移动构造生成，`swap` 后原右值资源被正确接管，天然支持移动赋值。$\blacksquare$

</details>

### 例题 2：计算类的大小

**题目**：求下面类在 64 位平台上的 `sizeof`，并给出成员偏移。

```cpp
struct S {
    char   a;
    double b;
    char   c;
    int    d;
};
```

<details>
<summary>Check Solution</summary>

- `a`：offset 0（1 字节）。
- `b`：需 8 字节对齐 → offset 8，前面填充 7 字节。
- `c`：offset 16（1 字节）。
- `d`：需 4 字节对齐 → offset 20。
- 对象总大小须为最大对齐（8）的整数倍，故 `sizeof(S) = 24`（末端填充 3 字节）。

内存图（`x` 为填充）：

```text
offset: 0  1        8        16 17       20       24
        [a][xxxxxxx][   b   ][c ][  d  ][xxx]
```

若将成员重排为 `double b; int d; char a; char c;`，则 `sizeof` 可降为 16，印证「由大到小排列减少填充」。

</details>

### 例题 3：初始化顺序陷阱

**题目**：输出什么？

```cpp
struct P {
    int x, y;
    P(int a) : y(a), x(y) { }
};
```

<details>
<summary>Check Solution</summary>

成员初始化顺序由**声明顺序**决定：先 `x`，后 `y`。因此 `x(y)` 使用**尚未初始化的 `y`**，为**未定义行为**（`y` 此时是垃圾值）；随后 `y = a` 才被赋值。

修正方式：在初始化列表中按声明顺序书写 `x(a), y(a)`，或令初始化依赖关系与声明顺序一致。这也是为什么许多风格指南要求**初始化列表顺序与声明顺序保持一致**。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：实现最小 RAII 文件句柄

**题目**：用 RAII 封装一个文件句柄，要求不可拷贝、可移动，析构时自动关闭。

<details>
<summary>Check Solution</summary>

```cpp
#include <cstdio>
#include <utility>

class FileHandle {
public:
    explicit FileHandle(const char* path)
        : fp_(std::fopen(path, "r")) {
        if (!fp_) throw std::runtime_error("open failed");
    }
    ~FileHandle() { if (fp_) std::fclose(fp_); }

    // 禁拷贝：文件句柄是独占资源
    FileHandle(const FileHandle&)            = delete;
    FileHandle& operator=(const FileHandle&) = delete;

    // 允许移动：转移所有权
    FileHandle(FileHandle&& o) noexcept : fp_(o.fp_) { o.fp_ = nullptr; }
    FileHandle& operator=(FileHandle&& o) noexcept {
        if (this != &o) {
            if (fp_) std::fclose(fp_);
            fp_ = o.fp_;
            o.fp_ = nullptr;
        }
        return *this;
    }

    std::FILE* get() const noexcept { return fp_; }

private:
    std::FILE* fp_;
};
```

要点：独占资源应**禁用拷贝语义**（`= delete`），只保留移动；`std::unique_ptr` 配自定义删除器亦可达同样效果（Rule of Zero 的体现）。

</details>

### 练习 2：为什么析构函数应可隐式 noexcept

**题目**：解释为何类的析构函数默认是 `noexcept`，以及若析构中抛出异常会发生什么。

<details>
<summary>Check Solution</summary>

析构函数默认被隐式声明为 `noexcept`（除非某成员析构可能抛出）。原因是析构常在**栈展开**过程中被调用：若此时析构再抛出异常，将导致**两个异常同时活跃**，标准规定调用 `std::terminate` 直接终止程序。

因此若析构中确有可能失败的操作，必须在析构内部**捕获并吞掉异常**（记录日志），绝不让异常逃出析构函数。这也是 RAII「释放资源」操作通常设计为不抛出的原因。

</details>

### 练习 3：Rule of Zero 重构

**题目**：将例题 1 的 `Buffer` 用 Rule of Zero 改写。

<details>
<summary>Check Solution</summary>

```cpp
#include <vector>
#include <cstddef>

class Buffer {
public:
    explicit Buffer(std::size_t n) : data_(n, 0) {}
    // 无需声明任何特殊成员函数：编译器生成的拷贝 / 移动 / 析构均正确
    int&       operator[](std::size_t i)       { return data_[i]; }
    const int& operator[](std::size_t i) const { return data_[i]; }
    std::size_t size() const noexcept { return data_.size(); }
private:
    std::vector<int> data_;  // 由 vector 负责资源管理
};
```

结论：把资源托管给标准容器后，五个特殊成员函数全部由编译器生成即可正确工作，代码更短、更不易出错，且天然满足异常安全。

</details>
