---
title: C++ 基础教程
description: 从 C 语言平滑过渡到 C++ 的入门教材，系统讲解类与对象、构造与析构、RAII、引用与 const、重载、继承与多态、命名空间、异常处理、string/vector/iostream/algorithm 标准库基础以及 CMake 构建入门。
---

# C++ 基础教程

> **教材化导言**：本教程面向已经掌握 C 语言基础语法的读者，目标是完成从「面向过程的资源手工管理」到「面向对象的资源自动管理」的思维转变。学习结束后，你应当能够定义封装良好的类、正确编写构造函数与析构函数并理解 RAII，掌握引用、`const`、重载、继承与动态多态的基本规则，能够使用 `std::string`、`std::vector`、`iostream` 与常用算法，并用 CMake 组织多文件工程。内容范围覆盖类与对象、引用与 `const`、重载、继承与多态、命名空间、异常处理基础、标准库入门与构建工具。前置知识为 C 语言的数据类型、函数、结构体、指针与数组；模板与移动语义将在进阶教程中展开。

<KnowledgeCard type="info" title="核心定义">

**C++ 类**是把数据成员与操作这些数据的成员函数绑定在一起的用户自定义类型，通过 `public`、`protected`、`private` 控制访问，实现**封装**。**对象**是类的实例，其生命周期由**构造函数**开始、由**析构函数**结束。**RAII（Resource Acquisition Is Initialization）**指把资源（内存、文件句柄、锁）的获取放进构造函数、释放放进析构函数，于是无论函数正常返回还是因异常退出，析构函数都会自动执行，资源不会泄漏。**多态**指通过基类指针或引用调用虚函数时，实际执行的是运行期对象的版本，它是面向对象设计的核心机制。

</KnowledgeCard>

## 1. 从 C 到 C++

### 1.1 第一个 C++ 程序与编译命令

```cpp
#include <iostream>
#include <string>
int main() {
    std::string name = "SolKnow";
    int year = 2026;
    std::cout << name << " " << year << '\n';   // 流式输出，自动推导类型
    std::cin >> year;                           // 流式输入
    std::cerr << "debug: " << year << '\n';     // 标准错误
    return 0;
}
```

```bash
g++ -std=c++17 -Wall -Wextra -Werror -g main.cpp -o app
```

`.cpp` 源文件先编译为翻译单元再链接，流程与 C 相同（预处理、编译、汇编、链接），但驱动换成了 `g++`，并会接入 C++ 标准库。

### 1.2 C 与 C++ 的关键差异

| 维度 | C 语言 | C++ |
| :--- | :--- | :--- |
| 内存管理 | `malloc`/`free` 手工配对 | `new`/`delete` 配合构造与析构，RAII 自动释放 |
| 字符串 | `char` 数组与 `<string.h>` | `std::string` 值语义、自动管理长度 |
| 泛型 | `qsort` 与 `void *` 回调 | 模板与 STL 容器、迭代器、算法 |
| 类型安全 | `void *` 可隐式转换为任意指针 | 不允许 `void *` 隐式转换，引入引用与 `const` |
| 函数能力 | 不支持重载与默认参数 | 支持重载、默认参数、模板、内联 |
| 组织方式 | 文件与头文件 | 命名空间、类、模板共同组织接口 |

用写 C 的方式写 C++（继续手工 `malloc`/`free`、用 `char` 缓冲区、用裸指针表达所有权）是最常见的误区，后续章节会给出更安全的替代方案。

从 C 转过来的读者还应养成几个「新习惯」：用 `nullptr` 取代 `NULL`（它的类型是 `std::nullptr_t`，不会与整数 0 混淆）；用 `const`、`constexpr` 常量取代 `#define` 宏；用 `static_cast<int>(d)` 取代 C 风格 `(int)d`——C 风格转换连不相关的指针转换都放行，一旦写错极难检索。编译期检查也可以更严格：`static_assert(sizeof(int) == 4, "平台假设不成立");` 在编译期验证平台假设，比运行期崩溃更早暴露问题。

## 2. 类与对象：构造、析构与 RAII

### 2.1 类定义、访问控制与 this

`class` 默认访问权限是 `private`，`struct` 默认是 `public`。成员函数通过隐式 `this` 指针访问调用对象的成员；例如 `class Counter { public: void inc() { ++count_; } int value() const { return count_; } private: int count_ = 0; };`。末尾加 `const` 的成员函数承诺不修改对象，外部代码只能通过公开接口操作对象，成员不变量由类自己维护。

### 2.2 构造函数与初始化列表

成员在进入构造函数体之前就已构造，因此成员应在**初始化列表**中初始化；初始化顺序是成员的**声明顺序**，与列表书写顺序无关。单参数构造函数应加 `explicit`，防止意外的隐式类型转换：

```cpp
class Point {
public:
    explicit Point(int x) : x_(x), y_(0) {}   // 禁止 int 隐式转为 Point
    Point(int x, int y) : x_(x), y_(y) {}     // 重载构造函数
    Point() : Point(0, 0) {}                  // 委托构造（C++11）
private: int x_, y_;
};
```

编译器会自动生成拷贝构造函数与拷贝赋值运算符，它们执行**逐成员浅拷贝**；一旦类持有裸指针，浅拷贝会让两个对象指向同一块内存，最终重复释放。

编译器何时自动生成特殊成员函数值得记一张表（C++17 语义）：

| 特殊成员函数 | 默认生成条件 | 默认行为 |
| :--- | :--- | :--- |
| 默认构造函数 | 未声明任何构造函数 | 逐成员默认初始化 |
| 拷贝构造 / 拷贝赋值 | 未声明移动操作与析构函数 | 逐成员拷贝 |
| 移动构造 / 移动赋值 | 未声明拷贝操作、移动操作与析构函数 | 逐成员移动 |
| 析构函数 | 总是生成（除非用户声明） | 逆序销毁各成员 |

注意「声明了析构函数会连带禁用移动操作」这一连锁反应：为日志加上一个析构函数后，`vector` 扩容对该类就退化为拷贝；需要保留移动时应显式写 `= default`。

### 2.3 析构函数与 RAII

对象离开作用域时自动调用析构函数，无论正常返回还是异常抛出（栈展开都会调用已构造对象的析构函数）：

```cpp
#include <cstdio>
#include <string>
class File {
public:
    File(const std::string& p, const char* m) : fp_(std::fopen(p.c_str(), m)) {}
    ~File() { if (fp_) std::fclose(fp_); }    // 离开作用域自动关闭
    File(const File&) = delete;               // 禁止拷贝，避免重复关闭
    File& operator=(const File&) = delete;
private: std::FILE* fp_;
};
/* 使用：{ File f("a.txt", "w"); ... } 离开作用域即自动关闭文件 */
```

**Rule of Three**：如果类需要自定义析构函数、拷贝构造函数、拷贝赋值运算符中的任意一个，通常三个都需要定义；禁止拷贝时显式 `= delete`，比写空实现更能表达意图。

RAII 的资源不限于内存：互斥量（进阶教程的 `std::lock_guard`）、文件（`std::fstream`）、套接字、数据库连接都可以包装成「构造获取、析构释放」的类。判断一个类是否是合格的 RAII 封装有两个标准：析构函数无条件释放资源，不依赖调用者记得调用某个 `close()`；拷贝语义要么被禁止、要么转移或复制所有权，而不是复制句柄本身。标准库的智能指针就是最通用的 RAII 封装，进阶教程将系统展开。

## 3. 引用与 const

### 3.1 引用与指针的对比

引用是对象的别名，必须初始化且终身绑定同一对象，不存在空引用与引用算术：

| 特性 | 引用 `T&` | 指针 `T*` |
| :--- | :--- | :--- |
| 能否为空 | 不能 | 可以为 `nullptr` |
| 能否重新绑定 | 不能 | 可以改变指向 |
| 访问语法 | 与普通变量相同 | 需要解引用 `*p` |
| 主要用途 | 函数参数、返回值、别名 | 可选语义、动态对象、数组遍历 |

```cpp
void swap(int& a, int& b) { int t = a; a = b; b = t; }
int main() {
    int x = 1, y = 2;
    swap(x, y);          // 引用传参修改实参，调用处无需取地址
    int& r = x; r = 10;  // r 是 x 的别名，x 也变为 10
    return y;
}
```

不要把局部变量的引用或指针返回给调用者：函数返回后对象已销毁，返回悬空引用是未定义行为。

### 3.2 const 正确性

- `const T&` 作为参数既避免拷贝又保证不修改实参，还能绑定临时对象：`void print(const std::string& s)`。
- 成员函数末尾加 `const` 表示不修改对象状态，`const` 对象只能调用 `const` 成员函数。
- `mutable` 成员可在 `const` 成员函数中修改，仅用于缓存、日志计数等逻辑上不改变对象值的情形；常量引用绑定临时对象时会把临时对象生命周期延长到引用的生命周期结束。

从实现角度看，引用通常被编译为自动解引用的 `const` 指针，占据一个机器字，「引用不占空间」只在被完全内联优化掉时成立。二者的真正差别在语义与检查：引用必须初始化、不能为空、不能改绑，编译器与阅读者都能据此排除一整类错误；接口参数可空时仍应使用指针（或 `std::optional`）显式表达「可能没有」的语义。

## 4. 函数重载与运算符重载

### 4.1 函数重载与重载决议

C++ 允许同名函数以参数个数、类型或顺序区分，例如 `int add(int, int)`、`double add(double, double)`、`int add(int, int, int)` 可以共存；仅返回值类型不同不能构成重载。编译器按「精确匹配、整型提升、标准转换、用户自定义转换」的优先级选择最佳版本，若多个版本同等匹配则报二义性错误。默认参数与重载混用时要避免调用点无法区分，例如 `int f(int, int = 0);` 与 `int f(int);` 会在 `f(1)` 处产生二义性。

### 4.2 运算符重载

运算符本质是函数：二元运算符作为成员函数时左操作数是 `*this`、右操作数是参数；赋值运算符 `=` 必须作为成员函数并检查自赋值；流插入运算符 `<<` 的左操作数是流对象，只能作为非成员函数重载：

```cpp
#include <iostream>
class Vec2 {
public:
    Vec2(double x = 0, double y = 0) : x_(x), y_(y) {}
    Vec2& operator+=(const Vec2& o) { x_ += o.x_; y_ += o.y_; return *this; }
    Vec2 operator+(const Vec2& o) const { return Vec2(*this) += o; }
    bool operator==(const Vec2& o) const { return x_ == o.x_ && y_ == o.y_; }
    double x() const { return x_; }
    double y() const { return y_; }
private:
    double x_, y_;
};
std::ostream& operator<<(std::ostream& os, const Vec2& v) {
    return os << '(' << v.x() << ", " << v.y() << ')';
}
int main() { std::cout << Vec2(1, 2) + Vec2(3, 4) << '\n'; }   // (4, 6)
```

原则：先实现 `+=` 再基于它实现 `+`，避免重复逻辑；`!=` 应基于 `==` 实现；前置递增 `operator++()` 返回引用，后置 `operator++(int)` 返回旧值副本；不要重载语义不明确的运算符。C++20 的三路比较 `<=>` 可减少比较运算符样板。

并非所有运算符都适合重载：`&&`、`||`、逗号运算符在语法上可以重载，但重载会丢失短路求值与求值顺序保证，应当避免；`?:`、`::`、`.`、`.*` 与 `sizeof` 完全不可重载。重载也不改变运算符的优先级与结合性，更不能创造新运算符——设计接口时宁可提供命名清晰的成员函数，也不要为语法糖扭曲运算符语义。

## 5. 继承、虚函数与多态

### 5.1 继承方式与访问权限

派生类定义 `class Derived : public Base`，最常见的是 `public` 继承，表示「is-a」关系。`public` 继承下基类的 `public`、`protected` 成员在派生类中保持原权限，基类的 `private` 成员始终不可直接访问；若改为 `protected` 或 `private` 继承，基类成员在派生类中的可见性还会进一步收紧。

构造派生类对象时，先执行基类构造函数，再按声明顺序构造成员，最后执行派生类构造函数体；析构顺序相反：`Derived(int x) : Base(x), m_(x) {}`。

### 5.2 虚函数、动态绑定与 vtable

基类把函数声明为 `virtual` 后，通过基类指针或引用调用该函数时，实际执行的是**运行期对象真实类型**的版本，这叫动态绑定；非虚函数按**静态类型**在编译期决定，派生类中同名函数只是隐藏而非重写。派生类应写 `override` 让编译器检查是否确实重写了虚函数：

```cpp
#include <iostream>
class Shape {
public:
    virtual ~Shape() = default;               // 多态基类必须有虚析构
    virtual double area() const = 0;          // 纯虚函数，Shape 为抽象类
};
class Circle : public Shape {
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return 3.141592653589793 * r_ * r_; }
private: double r_;
};
class Rect : public Shape {
public:
    Rect(double w, double h) : w_(w), h_(h) {}
    double area() const override { return w_ * h_; }
private: double w_, h_;
};
int main() {
    Circle c(2.0); Rect r(3.0, 4.0);
    const Shape& s1 = c; const Shape& s2 = r;   // 通过基类引用动态分派
    std::cout << s1.area() << ' ' << s2.area() << '\n';   // 12.5664 12
}
```

**实现原理**：含虚函数的类在每个对象中放入隐藏的虚表指针 `vptr`，指向该类的虚函数表 `vtable`，表中按声明顺序保存虚函数地址；通过基类引用调用时运行期经 `vptr` 查表得到真实函数地址。

虚函数的成本可以量化：每个含虚函数的对象多一个 `vptr`（64 位平台 8 字节），每次虚调用比直接调用多一次内存间接寻址，且编译器通常无法内联，在极高频的小函数上可测出差异；但绝大多数场景中，这点开销远小于它换来的扩展性。设计底线是：只有确实需要运行期分派时才把函数声明为 `virtual`，简单访问器不必虚化。C++11 的 `final` 能让编译器对「最终实现」做去虚化（devirtualization），兼顾扩展语义与内联优化。

**关键规则**：通过基类指针 `delete` 派生类对象时基类析构函数必须是 `virtual`，否则派生类资源泄漏；用 `override` 防止签名拼错造成意外隐藏；`final` 禁止继续继承或重写；按值传递基类对象会发生**对象切片**，派生部分被裁掉，多态失效。重载、重写与隐藏的区别是：重载在同一作用域按参数列表区分、编译期绑定；重写要求派生类重定义基类 `virtual` 函数且签名一致、运行期绑定；隐藏是派生类同名函数屏蔽基类全部同名重载。

## 6. 命名空间与作用域

命名空间用于划分作用域、避免全局符号冲突，把逻辑相关的类与函数组织在一起：

```cpp
namespace solknow::math { inline int add(int a, int b) { return a + b; } }  // C++17 嵌套命名空间
int main() { using solknow::math::add; return add(1, 2); }  // using 声明：只引入单个名字
```

- `using namespace X;` 把整个命名空间暴露到当前作用域，在**头文件或全局作用域中禁止使用**，否则污染所有包含者；匿名命名空间用于替代 C 的 `static` 内部链接，成员仅在本翻译单元可见。
- 作用域运算符 `::` 用于指定命名空间或全局作用域，例如 `::count` 表示全局变量；`std` 是标准库命名空间。

## 7. 异常处理基础

### 7.1 throw、try、catch 与栈展开

异常的抛出与捕获把「错误发生点」与「错误处理点」分离，适合处理当前函数无法就地解决的错误：

```cpp
#include <iostream>
#include <stdexcept>
double safe_divide(double a, double b) {
    if (b == 0.0) throw std::invalid_argument("division by zero");
    return a / b;
}
int main() {
    try {
        std::cout << safe_divide(1.0, 0.0) << '\n';
    } catch (const std::exception& e) { std::cerr << "错误: " << e.what() << '\n'; }
}
```

抛出异常时，运行时沿调用栈逐层寻找匹配的 `catch`，并在此过程中**逆序销毁**已构造的局部对象，这一过程称为**栈展开**。正因析构会自动执行，RAII 类在异常路径上依然能正确释放资源。`catch` 应按 `const T&` 捕获；`catch (...)` 能捕获所有类型但拿不到细节；在 `catch` 中写 `throw;` 表示把当前异常继续向上传递。

### 7.2 标准异常层次、noexcept 与异常安全

标准库异常层次以 `std::exception` 为根，`std::logic_error` 表示逻辑错误（如 `std::invalid_argument`、`std::out_of_range`），`std::runtime_error` 表示运行期才能检测的错误（如 `std::overflow_error`）；自定义异常可继承 `std::runtime_error` 并重写 `what()`。

异常无法被调用者忽略且能跨越多层调用，但抛出与栈展开有开销；错误码适合高频路径或禁用异常的环境。析构函数不应抛出异常；声明为 `noexcept` 的函数若抛出异常会直接调用 `std::terminate`，因此移动构造函数与析构函数通常标记 `noexcept`。异常安全分三级：基本保证（不泄漏，对象处于合法但未指定状态）、强保证（失败时回滚到操作前状态，常用 copy-and-swap 实现）、不抛保证（`noexcept`）。

两种错误处理机制的取舍可用下表概括：

| 维度 | 异常 | 错误码 |
| :--- | :--- | :--- |
| 正常路径开销 | 接近零（零成本异常模型） | 无 |
| 错误路径开销 | 栈展开较贵 | 低 |
| 可否被忽略 | 类型系统无法强制处理 | 容易被静默忽略 |
| 跨层传播 | 自动沿调用栈传播 | 逐层手动传递 |
| 适用环境 | 桌面与服务端（默认开启异常） | 内核、嵌入式（常禁用异常）、热路径 |

工程中最忌讳「两边都不靠」：既抛异常又不写 RAII 清理，或既返回错误码又半途 `throw`；同一项目内应统一约定一种机制为主。

## 8. 标准库基础：string、vector、iostream、algorithm

### 8.1 std::string 与 std::vector

`std::string` 自动管理字符缓冲区与长度，不会拿错终止符或缓冲区溢出；`std::vector` 是连续存储的动态数组，末尾插入摊还 $O(1)$，随机访问 $O(1)$，自动释放内存：

```cpp
#include <iostream>
#include <string>
#include <vector>
int main() {
    std::string s = "SolKnow";
    s += "-CS";                                 // 拼接
    std::cout << s << ' ' << s.size() << ' ' << s.find("Know") << '\n';
    std::vector<int> v = {1, 2, 3};
    v.push_back(4); v.emplace_back(5); v.reserve(16);   // 追加、就地构造、预留容量
    v[0] = 10;                                  // operator[] 不做越界检查
    std::cout << v.at(1) << ' ' << v.size() << ' ' << v.capacity() << '\n';
    for (int x : v) std::cout << x << ' ';      // 范围 for
}
```

要点：`size()` 是元素个数、`capacity()` 是当前缓冲区可容纳的元素个数；`at()` 越界抛出 `std::out_of_range`；扩容会使已保存的迭代器、指针与引用失效；`std::string::find` 找不到时返回 `std::string::npos`。`vector` 按倍增策略扩容时，元素复制总次数为

$$
\sum_{k=0}^{m-1} 2^k = 2^m - 1 < n \implies \text{摊还插入代价} = O(1)
$$

其中 $n$ 为扩容后的元素个数。

`std::string` 的一个实现细节叫**小字符串优化**（Small String Optimization，SSO）：主流实现把短字符串（如 libstdc++ 中 15 字节以内）直接存在对象内部的栈缓冲区里，只有超长字符串才在堆上分配。因此短字符串的拷贝与析构完全不碰堆，`std::move` 一个短字符串也不会发生指针转移；这也是「直接按值传递字符串」在多数场景下更快的原因之一。`c_str()` 返回的指针在字符串被修改或销毁后立即失效，不要长期保存。

### 8.2 iostream、格式化与 algorithm

`std::cout`/`std::cin` 提供类型安全的流式输入输出；格式化配合 `<iomanip>` 的 `std::setw`、`std::setprecision`、`std::fixed`。默认 `cin` 与 C 的 `stdio` 同步，大数据量输入时可在 `main` 开头调用 `std::ios::sync_with_stdio(false);` 与 `std::cin.tie(nullptr);` 提速。

```cpp
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>
int main() {
    std::vector<int> v = {5, 2, 8, 1, 9, 2};
    std::sort(v.begin(), v.end(), [](int a, int b) { return a > b; });  // lambda 降序
    int sum = std::accumulate(v.begin(), v.end(), 0);   // <numeric> 求和
    auto it = std::find(v.begin(), v.end(), 8);
    std::cout << sum << ' ' << std::count(v.begin(), v.end(), 2) << ' ' << (it - v.begin()) << '\n';
}
```

`<algorithm>` 的算法统一通过**迭代器区间** `[begin, end)` 工作，与容器解耦：`sort`、`find`、`find_if`、`count`、`transform`、`remove`、`min_element`、`binary_search`、`lower_bound` 等。`remove` 只把不满足条件的元素前移，并不删除元素，真正删除要配合 `erase`，即 `erase(remove(...), end())` 惯用法。排序平均 $O(n \log n)$，线性查找 $O(n)$，有序区间二分查找 $O(\log n)$。

## 9. CMake 与编译链接入门

### 9.1 翻译单元与头文件

每个 `.cpp` 文件独立编译为一个翻译单元，再经链接器合并。函数与类的**声明**放头文件、**定义**放 `.cpp`；非 `inline` 函数在头文件中定义会导致每个包含它的翻译单元各生成一份定义，链接时报 `multiple definition`。头文件应使用 `#pragma once` 或包含守卫；类内直接定义的成员函数隐式带有 `inline` 语义，可以出现在头文件中。

```cpp
/* vec2.h */
#pragma once
class Vec2 {
public:
    Vec2(double x, double y);
    double norm() const;
private:
    double x_, y_;
};
/* vec2.cpp */
#include "vec2.h"
#include <cmath>
Vec2::Vec2(double x, double y) : x_(x), y_(y) {}
double Vec2::norm() const { return std::sqrt(x_ * x_ + y_ * y_); }
/* main.cpp */
#include <iostream>
#include "vec2.h"
int main() { std::cout << Vec2(3.0, 4.0).norm() << '\n'; }   // 5
```

```bash
g++ -std=c++17 -Wall -Wextra -Werror -O2 main.cpp vec2.cpp -o app
```

### 9.2 最小 CMake 工程

CMake 用声明式脚本生成各平台构建文件，统一管理源文件、头文件目录与编译选项：

```cmake
cmake_minimum_required(VERSION 3.16)
project(solknow_demo CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_executable(app main.cpp vec2.cpp)
target_include_directories(app PRIVATE include)
target_compile_options(app PRIVATE -Wall -Wextra -Werror)
```

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug && cmake --build build -j && ./build/app
```

`add_library(name STATIC|SHARED ...)` 定义库目标，`target_link_libraries(app PRIVATE libname)` 链接依赖。Debug 模式保留调试信息并关闭优化，Release 模式开启优化。链接错误的两大常见原因：只包含头文件却忘记把 `.cpp` 加入 `add_executable` 列表，导致 `undefined reference`；头文件中放非 `inline` 定义，导致 `multiple definition`。

CMake 的核心概念是**目标与传递性**：`target_include_directories(app PRIVATE include)` 中的 `PRIVATE` 表示只影响本目标的编译；库目标对外暴露头文件目录时应写成 `PUBLIC`，链接它的目标会自动继承该目录，纯内部实现细节才用 `PRIVATE`。`CMAKE_BUILD_TYPE` 常取 `Debug`（`-O0 -g`）、`Release`（`-O2 -DNDEBUG`）与 `RelWithDebInfo`（`-O2 -g`）三种，调试与性能测试应切换到对应类型再编译。

## 10. 综合小项目：命令行成绩单

本节把前九章的内容压缩进一个约 60 行的完整程序：用结构体保存学生记录、用 `vector` 动态扩容、用 `string` 处理文本、用类封装统计逻辑、用 `<iomanip>` 格式化输出。

```cpp
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>

struct Student {                      // 纯数据聚合：用 struct
    std::string name;
    int score = 0;
};

class GradeBook {                     // 行为与不变量：用 class 封装
public:
    void add(const std::string& name, int score) {
        students_.push_back({name, score});
    }
    double average() const {
        if (students_.empty()) return 0.0;
        int total = 0;
        for (const auto& s : students_) total += s.score;
        return static_cast<double>(total) / students_.size();
    }
    const Student* best() const {     // 返回指针表达「可能没有」：空表返回 nullptr
        if (students_.empty()) return nullptr;
        const Student* p = &students_[0];
        for (const auto& s : students_) if (s.score > p->score) p = &s;
        return p;
    }
    void print_report() const {
        std::cout << std::left << std::setw(10) << "姓名"
                  << std::right << std::setw(6) << "分数" << '\n';
        for (const auto& s : students_)
            std::cout << std::left << std::setw(10) << s.name
                      << std::right << std::setw(6) << s.score << '\n';
        std::cout << "平均分: " << std::fixed << std::setprecision(2)
                  << average() << '\n';
    }
private:
    std::vector<Student> students_;
};

int main() {
    GradeBook book;
    book.add("Alice", 90);
    book.add("Bob", 85);
    book.add("Cindy", 95);
    book.print_report();
    if (const Student* p = book.best())                 // 判空后再解引用
        std::cout << "最高分: " << p->name << '\n';
}
```

这个程序刻意展示了四组对比：纯数据的 `struct` 与封装行为的 `class` 如何分工；`average()` 返回 `double`、`best()` 返回指针以表达「可能为空」的语义；`const` 成员函数承诺只读，因此 `const GradeBook&` 也能完成统计与打印；输出流用 `std::left`/`std::right`、`std::setw`、`std::fixed` 完成表格对齐。由于 `GradeBook` 只持有 `vector` 成员，遵循 Rule of Zero，五个特殊成员函数全部使用编译器默认生成——拷贝即深拷贝、析构自动释放，这正是标准容器带来的解放。

## 11. 教材化例题

### 例题 1：RAII 动态数组类（Rule of Three）

实现一个管理堆数组的类 `IntArray`，要求支持元素访问、正确拷贝与赋值，保证不重复释放、不泄漏。

```cpp
#include <algorithm>
#include <cstddef>
#include <iostream>
#include <utility>
class IntArray {
public:
    explicit IntArray(std::size_t n = 0) : data_(n ? new int[n]() : nullptr), size_(n) {}
    IntArray(const IntArray& o) : IntArray(o.size_) { if (size_) std::copy(o.data_, o.data_ + size_, data_); }
    IntArray& operator=(const IntArray& o) { IntArray tmp(o); swap(tmp); return *this; }  // copy-and-swap
    ~IntArray() { delete[] data_; }
    void swap(IntArray& o) noexcept { std::swap(data_, o.data_); std::swap(size_, o.size_); }
    int& operator[](std::size_t i) { return data_[i]; }
    const int& operator[](std::size_t i) const { return data_[i]; }
private: int* data_; std::size_t size_;
};
int main() {
    IntArray a(3), b(a); a[0] = 1; b[0] = 42;   // b 为 a 的深拷贝
    IntArray c; c = b; std::cout << a[0] << ' ' << b[0] << ' ' << c[0] << '\n';   // 1 42 42
}
```

<details>
<summary>Check Solution</summary>

要点：构造函数在初始化列表中申请内存并用 `new int[n]()` 清零；拷贝构造函数先委托构造同尺寸数组再 `std::copy` 复制元素，实现深拷贝；拷贝赋值采用 copy-and-swap：先构造副本再与 `*this` 交换，`tmp` 离开作用域时释放旧数据，自赋值安全且提供强异常安全保证；析构函数用 `delete[]` 与 `new[]` 匹配；`operator[]` 提供 `const` 与非常量两个重载。拷贝 $O(n)$，访问 $O(1)$。

</details>

### 例题 2：多态图形面积计算

定义抽象基类 `Shape`，派生 `Circle` 与 `Rect`，通过基类引用调用 `area()` 计算面积。

```cpp
#include <iostream>
class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const = 0;          // 纯虚函数：Shape 为抽象类
};
class Circle : public Shape {
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return 3.141592653589793 * r_ * r_; }
private: double r_;
};
class Rect : public Shape {
public:
    Rect(double w, double h) : w_(w), h_(h) {}
    double area() const override { return w_ * h_; }
private: double w_, h_;
};
void print_area(const Shape& s) { std::cout << s.area() << '\n'; }
int main() { Circle c(2.0); Rect r(3.0, 4.0); print_area(c); print_area(r); }  // 12.5664 与 12
```

<details>
<summary>Check Solution</summary>

要点：`area()` 是纯虚函数，使 `Shape` 成为抽象类，不能直接实例化；派生类用 `override` 让编译器校验签名；基类析构函数为 `virtual`，保证通过 `Shape*` 删除派生对象时调用完整析构链；`print_area` 接收 `const Shape&`，避免对象切片，运行期经虚表分派到真实类型的函数。若误写为按值参数 `Shape s`，会因抽象类而编译失败，即便基类非抽象也会发生切片，多态失效。

</details>

### 例题 3：不可拷贝、可移动的计时器类

实现 `Timer` 类：构造时记录起点，`elapsed_ms()` 返回经过的毫秒数；禁止拷贝，允许移动（移动后源对象不再负责计时语义）。

```cpp
#include <chrono>
class Timer {
public:
    Timer() : start_(std::chrono::steady_clock::now()) {}
    Timer(const Timer&) = delete;
    Timer& operator=(const Timer&) = delete;
    Timer(Timer&&) noexcept = default;                // 移动：逐成员转移
    Timer& operator=(Timer&&) noexcept = default;
    double elapsed_ms() const {
        using namespace std::chrono;
        return duration<double, std::milli>(steady_clock::now() - start_).count();
    }
private:
    std::chrono::steady_clock::time_point start_;
};
```

<details>
<summary>Check Solution</summary>

要点：计时器持有「逻辑上的测量状态」，拷贝会让两个对象报告同一区间，语义混乱，因此显式 `= delete` 拷贝操作；声明删除拷贝后，移动操作必须显式 `= default` 才能保留（否则被连带禁用），且应标记 `noexcept` 以便容器安全扩容。时钟选择上，`steady_clock` 单调递增、不受系统时间被调整的影响，是测量时间间隔的正确时钟；`duration<double, std::milli>` 把时长换算为毫秒浮点数。测量本身 $O(1)$。

</details>

### 例题 4：用 string_view 实现安全整数解析

实现 `std::optional<int> parse_int(std::string_view sv)`：当全部内容为十进制数字（可有前导正负号）时解析为 `int` 并返回，任何非法字符、空串或溢出返回 `std::nullopt`。

```cpp
#include <limits>
#include <optional>
#include <string_view>
std::optional<int> parse_int(std::string_view sv) {
    std::size_t i = 0;
    bool neg = false;
    if (i < sv.size() && (sv[i] == '+' || sv[i] == '-')) neg = (sv[i++] == '-');
    if (i >= sv.size()) return std::nullopt;          // 只有符号没有数字
    long long v = 0;
    for (; i < sv.size(); ++i) {
        if (sv[i] < '0' || sv[i] > '9') return std::nullopt;
        v = v * 10 + (sv[i] - '0');
        if (v > std::numeric_limits<int>::max()) return std::nullopt;   // 溢出防护
    }
    return static_cast<int>(neg ? -v : v);
}
```

<details>
<summary>Check Solution</summary>

`string_view` 让函数零拷贝地接受 `std::string`、字面量与子串，比 `const std::string&` 更通用——后者接收 `const char*` 时会隐式构造临时 `string`。解析循环维护不变量：处理完前 $k$ 个数字后 `v` 等于它们构成的值；每步先检查字符合法性再累加，累加后立即用 `long long` 与 `int` 上限比较防止溢出——注意 $-2147483648$ 的绝对值比 `INT_MAX` 大 1，但纯数字串不可能解析出它，故只需检查 `max`。空串、裸符号、非数字与溢出统一返回 `nullopt`，调用方用 `value_or` 或 `has_value()` 分支处理。复杂度 $O(n)$。

</details>

## 12. 综合练习

### 练习

**练习 1**：在 `Vec2` 类的基础上补充 `operator-`、标量乘法 `Vec2 * double` 与 `double * Vec2`、`operator!=`，并说明哪些应作为成员函数、哪些作为非成员函数。

<details>
<summary>Check Solution</summary>

```cpp
#include <iostream>
class Vec2 {
public:
    Vec2(double x = 0, double y = 0) : x_(x), y_(y) {}
    Vec2& operator+=(const Vec2& o) { x_ += o.x_; y_ += o.y_; return *this; }
    Vec2 operator+(const Vec2& o) const { return Vec2(*this) += o; }
    Vec2 operator-(const Vec2& o) const { return Vec2(x_ - o.x_, y_ - o.y_); }
    Vec2 operator*(double k) const { return Vec2(x_ * k, y_ * k); }   // 成员
    bool operator==(const Vec2& o) const { return x_ == o.x_ && y_ == o.y_; }
    bool operator!=(const Vec2& o) const { return !(*this == o); }
    double x() const { return x_; }
    double y() const { return y_; }
private: double x_, y_;
};
Vec2 operator*(double k, const Vec2& v) { return v * k; }   // 非成员：左操作数不是 Vec2
std::ostream& operator<<(std::ostream& os, const Vec2& v) { return os << '(' << v.x() << ", " << v.y() << ')'; }
int main() {
    Vec2 a(1, 2), b(2, 4);
    std::cout << 2.0 * a << ' ' << (b - a) << ' ' << (a != b) << '\n';   // (2, 4) (1, 2) 1
}
```

左操作数类型为 `Vec2` 的运算符适合写成成员函数；左操作数不是 `Vec2` 的运算符（`double * Vec2`、`<<`、`>>`）必须写成非成员函数，需要访问私有成员时可声明为 `friend`。`!=` 基于 `==` 实现可保证逻辑一致。

</details>

**练习 2**：把下面的 C 风格代码改写为现代 C++：`char buf[64]; FILE* f = fopen("log.txt", "a"); fprintf(f, "value=%d\n", x); fclose(f);` 要求使用 `std::string`、`std::ofstream` 与 RAII，并说明每处改动带来的安全性收益。

<details>
<summary>Check Solution</summary>

```cpp
#include <fstream>
#include <string>
void append_log(int x) {
    std::ofstream f("log.txt", std::ios::app);        // RAII：离开作用域自动关闭
    std::string line = "value=" + std::to_string(x) + '\n';
    f << line;
}
```

收益逐条对应原风险：`ofstream` 的析构函数保证任何退出路径（提前 `return`、抛异常）都会关闭文件，消除忘记 `fclose` 的资源泄漏；`std::to_string` 与 `operator+` 自动管理缓冲区，消除 `char buf[64]` 可能的截断与溢出；`std::string` 值语义使拼接结果可以安全返回与复用。若文件打开失败，`ofstream` 进入失败状态、写入静默无效，工程中应检查 `f.is_open()` 或启用异常模式。

</details>
