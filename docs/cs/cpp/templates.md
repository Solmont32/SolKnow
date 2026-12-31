---
title: 模板与泛型编程 (Templates)
description: 模板推导、特化与偏特化、可变参数模板、SFINAE 与 concepts、CRTP 与编译期计算
---

# 模板与泛型编程：从类型推导到编译期计算

> **教材化导言**：模板 (Template) 是 C++ 实现「零成本泛型」的核心机制。它把「类型」本身提升为可编程的参数，使一份源码能被实例化为任意类型版本，同时保留与手写代码相同的性能。本页从模板实参推导规则出发，覆盖特化、可变参数模板与折叠表达式、SFINAE 与 concepts 约束、CRTP 静态多态，直到模板元编程（TMP）在编译期完成计算。掌握本页后，你能写出既通用又零开销的泛型组件，并有能力控制代码膨胀。

<KnowledgeCard type="info" title="核心定义">

**模板 (Template)**：一类由编译器在**实例化**时生成具体代码的「代码蓝图」，分为函数模板与类模板（C++17 起还有变量模板与别名模板）。

**实例化 (Instantiation)**：编译器用具体实参替换模板参数，生成一份具体代码的过程。发生在**编译期**。

**SFINAE**：Substitution Failure Is Not An Error —— 模板实参替换失败时**不报错**，只是将该候选从重载集中移除。

**Concepts (C++20)**：对模板参数的**具名约束**，将「替换失败」转化为清晰的编译期诊断。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 模板实参推导规则

函数模板调用时，编译器从实参推导模板参数类型。核心规则：

- 按值形参 `T`：**丢弃**顶层 `const` 与引用，数组退化为指针，函数退化为函数指针。
- 引用形参 `T&`：保留 `const`，可绑定左值。
- 转发引用 `T&&`：结合**引用折叠**推导（见《现代 C++ 特性》）。
- 推导出的类型必须**唯一**，否则调用二义。

**引用折叠规则**：`& & → &`，`& && → &`，`&& & → &`，`&& && → &&`。即「**只要出现一个左值引用，结果就是左值引用**」。

### 1.2 模板特化与偏特化

**全特化 (Full Specialization)**：为模板参数的**一组确定实参**提供专属实现。

**偏特化 (Partial Specialization)**：只固定模板参数的**一部分**，或对参数施加某种结构约束（如「指针类型」「`const T`」）。偏特化**只适用于类模板**，函数模板只能重载。

### 1.3 可变参数模板与折叠表达式

**可变参数模板 (Variadic Templates)**：`template<class... Ts>` 可接受任意数量的类型 / 值。

**折叠表达式 (Fold Expression, C++17)**：把二元运算符应用到参数包上：

$$
\text{sum}(x_1,\dots,x_n) = (\cdots ((x_1 \oplus x_2) \oplus x_3) \cdots \oplus x_n)
$$

C++17 提供四种形式：`(... op pack)`、`(pack op ...)`、`(init op ... op pack)`、`(pack op ... op init)`。

### 1.4 SFINAE 与 Concepts

经典 SFINAE 依赖 `std::enable_if` 将非法类型从重载集剔除；C++20 的 concepts 将这一机制声明化：

```cpp
template <typename T>
concept Addable = requires(T a, T b) { a + b; };  // 要求表达式合法
```

**命题**：concept 约束的失败发生在**约束检查阶段**而非替换阶段，因此报错信息指向「约束不满足」，可读性远优于深层模板报错。

---

## 2. 机制、复杂度与工程影响 (Mechanism)

### 2.1 实例化的时间与空间成本

| 维度 | 影响 |
| --- | --- |
| 编译时间 | 每个 `(模板, 实参)` 组合都要实例化，组合爆炸会显著拖慢编译 |
| 目标代码 | 每个不同实参生成**独立**函数 / 类，可能造成**代码膨胀** |
| 运行时间 | 零开销：实例化后与手写代码等价，可内联 |

**代码膨胀 (Code Bloat)**：若 `f<T>` 对多种 `T` 生成几乎相同的机器码，可提取「类型无关公共部分」为非模板函数，模板只做薄封装（也称「类型擦除」或「瘦模板」技巧）。

### 2.2 CRTP 与静态多态

**CRTP (Curiously Recurring Template Pattern)**：派生类把自己的类型作为模板实参传给基类：

```cpp
template <class Derived> struct Base { /* 用 static_cast<Derived*>(this) 调用派生实现 */ };
struct Impl : Base<Impl> { /* ... */ };
```

它在**编译期**完成分派，无 vptr、无间接跳转，是「静态多态」的标准手段。

### 2.3 编译期计算复杂度

模板元编程在编译期完成计算。以朴素 `Fibonacci<N>` 为例，其递归实例化次数为 $O(2^N)$；引入记忆化（偏特化缓存）可降为 $O(N)$ 个实例。这解释了为何 TMP 需要谨慎设计以避免编译时间爆炸。

<KnowledgeCard type="complexity" title="编译期复杂度">

- 朴素递归 TMP：实例化数 $O(2^N)$，编译时间指数增长。
- 记忆化 / 显式特化缓存：实例化数 $O(N)$。
- `constexpr` 函数（C++14 起）通常比纯模板元编程更易读且编译更快，应优先使用。

</KnowledgeCard>

---

## 3. 代码实现 (Implementation)

下面实现一个「带约束的泛型求和 + 折叠表达式 + 编译期阶乘 + CRTP 计数器」示例，覆盖本页核心要点：

```cpp
#include <concepts>
#include <iostream>
#include <type_traits>

// 1) 概念约束：要求类型支持 operator+
template <typename T>
concept Addable = requires(T a, T b) {
    { a + b } -> std::convertible_to<T>;
};

// 2) 可变参数模板 + 折叠表达式：泛型求和（零开销）
template <Addable... Ts>
auto sum(Ts... xs) {
    return (xs + ... + 0);   // 右折叠，初始值 0 保证空包合法
}

// 3) 编译期计算：constexpr 阶乘（比 TMP 更直观）
constexpr unsigned long long factorial(unsigned n) {
    unsigned long long r = 1;
    for (unsigned i = 2; i <= n; ++i) r *= i;
    return r;
}
static_assert(factorial(5) == 120, "compile-time check");

// 4) CRTP 静态多态：编译期分派，无 vptr
template <class Derived>
struct ShapeBase {
    void describe() const {
        const Derived& self = static_cast<const Derived&>(*this);
        std::cout << self.name() << " area=" << self.area() << '\n';
    }
};

struct Square : ShapeBase<Square> {
    double side;
    explicit Square(double s) : side(s) {}
    std::string name() const { return "Square"; }
    double area() const { return side * side; }
};

int main() {
    std::cout << sum(1, 2, 3, 4) << '\n';        // 10（int）
    std::cout << sum(1.5, 2.5) << '\n';          // 4.0（double）

    Square sq(3.0);
    sq.describe();                                // Square area=9（静态分派）

    std::cout << "5! = " << factorial(5) << '\n';
    return 0;
}
```

<KnowledgeCard type="code" title="工程要点">

- **折叠表达式**统一处理参数包，避免手写递归基例，代码更短且编译更快。
- **concept 约束**把错误从「模板实例化深处」提前到「调用点」，大幅改善可读性。
- **`static_assert` + `constexpr`** 把单元测试的一部分搬到编译期，错误在构建时即暴露。
- **CRTP** 用 `static_cast<Derived*>(this)` 实现编译期多态，避免虚表开销。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：模板实参推导结果判定

**题目**：给出每次 `f` 调用中 `T` 的推导类型。

```cpp
template <class T> void f1(T);         // 按值
template <class T> void f2(T&);        // 左值引用
template <class T> void f3(const T&);  // const 左值引用

int x = 0; const int cx = 0;
f1(x); f1(cx);
f2(x);
f3(cx);
```

<details>
<summary>Check Solution</summary>

- `f1(x)`：按值推导，`T = int`。
- `f1(cx)`：按值推导**丢弃顶层 const**，`T = int`（不是 `const int`）。
- `f2(x)`：`T&` 绑定左值，`T = int`。
- `f3(cx)`：形参为 `const T&`，与 `cx` 的 `const int` 匹配，`T = int`（`const` 由形参模板提供，不需要 `T` 承载）。

要点：**按值形参丢弃顶层 const**，是 `auto` 与模板推导最易混淆之处。

</details>

### 例题 2：偏特化匹配优先级

**题目**：给定下列模板，`TypeTraits<int*>` 与 `TypeTraits<const int>` 分别实例化到哪个版本？

```cpp
template <class T> struct TypeTraits { static constexpr int v = 0; };       // 主模板
template <class T> struct TypeTraits<T*> { static constexpr int v = 1; };   // 指针偏特化
template <class T> struct TypeTraits<const T> { static constexpr int v = 2; }; // const 偏特化
```

<details>
<summary>Check Solution</summary>

- `TypeTraits<int*>`：匹配指针偏特化，`v = 1`。
- `TypeTraits<const int>`：匹配 const 偏特化，`v = 2`。

匹配规则是「**最特化者优先**」：优先选择约束更强、更具体的偏特化。若某个类型同时满足多个偏特化且均不更特殊，则产生**二义**编译错误（例如 `const int*` 同时匹配「指针」与「const」两个偏特化）。

</details>

### 例题 3：为什么要避免无约束模板

**题目**：`template <class T> T max(T a, T b) { return a > b ? a : b; }` 在 `max("abc", "def")` 时会发生什么？

<details>
<summary>Check Solution</summary>

`"abc"` 是 `const char[4]`，按值推导退化为 `const char*`，`T = const char*`。函数体内 `a > b` 比较的是两个**指针地址**而非字符串内容，结果由地址大小决定，属于**语义错误**而非编译错误。

修复：使用 `concept` 或 `std::totally_ordered` 约束模板参数，把「不支持 `<` / `>` 语义」的类型排除在外；对字符串显式比较 `std::string`。这正体现了「无约束模板 = 隐式契约」的风险。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：用折叠表达式实现打印任意参数

**题目**：实现 `print_all(xs...)`，用逗号分隔打印任意数量参数。

<details>
<summary>Check Solution</summary>

```cpp
#include <iostream>

void print_all() {}  // 空包基例（可选，用折叠也可）

template <class T, class... Rest>
void print_all(const T& first, const Rest&... rest) {
    std::cout << first;
    ((std::cout << ", " << rest), ...);  // 折叠处理其余参数
    std::cout << '\n';
}

// 调用：print_all(1, 2.5, "hi");  → 1, 2.5, hi
```

要点：C++17 折叠表达式让「遍历参数包」无需手写递归基例，写法更简洁。

</details>

### 练习 2：用 concepts 约束容器打印

**题目**：写一个 `dump` 函数，只接受「可迭代且元素可打印」的容器。

<details>
<summary>Check Solution</summary>

```cpp
#include <concepts>
#include <iostream>
#include <ranges>

template <std::ranges::range R>
requires requires (std::ranges::range_value_t<R> v) { std::cout << v; }
void dump(const R& r) {
    std::cout << '[';
    bool first = true;
    for (const auto& e : r) {
        if (!first) std::cout << ", ";
        std::cout << e;
        first = false;
    }
    std::cout << "]\n";
}
```

要点：`std::ranges::range` 约束「可迭代」，嵌套 `requires` 进一步要求元素可 `<<`。约束失败时编译器会明确指出「哪条约束不满足」，这就是 concepts 相对裸 SFINAE 的工程优势。

</details>

### 练习 3：判断代码膨胀

**题目**：`template<class T> void log(T v){ std::cout << v << '\n'; }` 对 `int`、`long`、`short` 各实例化一次，是否产生三份完全相同的代码？如何优化？

<details>
<summary>Check Solution</summary>

三者会各生成一份 `log<int>`、`log<long>`、`log<short>`。尽管逻辑一致，但由于类型不同，机器码通常**并不复用**（各自调用对应 `operator<<` 重载），因此存在一定膨胀。

优化思路：把与类型无关的公共逻辑抽出为非模板函数，模板仅做薄转发；或对可统一为同一底层类型的实参（如整型）在调用前进行显式转换。对**热点但实例众多**的模板，这一技巧可显著减小二进制体积。

</details>
