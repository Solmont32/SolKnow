---
title: 继承与多态 (Inheritance & Polymorphism)
description: 对象模型 vptr/vtable、动态绑定、虚析构、菱形继承与 RTTI 的底层剖析
---

# 继承与多态：从对象模型到动态绑定

> **教材化导言**：多态 (Polymorphism) 是面向对象三大特性中最接近「运行时机制」的一个。它的实现依赖编译器在对象中插入的隐藏指针（vptr）与只读的函数指针表（vtable）。本页将揭示这层「抽象之下的机器真相」：通过基类指针调用虚函数时，CPU 究竟执行了哪几条指令？为什么虚析构是必须的？菱形继承的内存为什么要用虚基类修复？理解这些，才能真正驾驭 C++ 的运行时多态。

<KnowledgeCard type="info" title="核心定义">

**静态绑定 (Static Binding)**：函数调用在**编译期**确定目标地址（普通函数、非虚成员、非虚析构）。

**动态绑定 (Dynamic Binding)**：函数调用在**运行期**根据对象**动态类型**确定目标，依赖虚函数与虚表实现。

**vptr（虚表指针）**：编译器在每个「含虚函数」的对象中插入的隐藏指针，指向该类型对应的 vtable。通常位于对象**起始处**（Itanium ABI）。

**vtable（虚函数表）**：编译期生成的**只读**函数指针数组，按固定顺序存放各虚函数的地址，供动态绑定查表。

</KnowledgeCard>

---

## 1. 定义与理论推导 (Theory)

### 1.1 多态的成立条件

**命题**：设基类 `B` 含有虚函数 `f`，派生类 `D` 覆写 (override) `f`。则通过指向 `D` 对象的 `B*` 调用 `f`，实际执行 `D::f`。

证明依赖于两个机制：
1. **类型转换合法**：派生类对象**包含**基类子对象（is-a 关系），`D*` 可隐式转为 `B*`。
2. **运行期分派**：调用点编译为「通过 vptr 查 vtable 取函数地址」的间接调用，因而运行时才决定目标。

### 1.2 vtable 布局定理

**定理 (Vtable Layout)**：对含虚函数的类，其 vtable 中虚函数指针的**排列顺序**由**基类中虚函数的声明顺序**决定，派生类新增虚函数追加在末尾。

**推论**：因此「调用第 $i$ 个虚函数」被编译为「取 `*(vptr + i*sizeof(void*))` 并跳转」，索引 $i$ 是**编译期常量**。这也是动态绑定只需一次附加寻址的根据。

### 1.3 虚析构定理

**定理 (Virtual Destructor)**：若打算通过基类指针 `delete` 一个派生类对象，则基类析构函数**必须**为虚，否则行为未定义。

**证明**：`delete base_ptr` 会先调用指针**静态类型** `B` 的析构函数。若 `B::~B` 非虚，则只析构基类子对象，派生类的析构函数体不会执行，导致派生类拥有的资源泄露。当 `~B` 为虚时，调用点通过 vtable 分派到 `D::~D`，而 `D::~D` 会先析构派生部分、再自动调用 `~B`，从而完整释放。$\blacksquare$

### 1.4 菱形继承与虚继承

考虑 `A` 被 `B`、`C` 继承，`D` 继承 `B` 与 `C`：

```text
      A
     / \
    B   C
     \ /
      D
```

若 `A` 非虚继承，则 `D` 中会出现**两份 `A` 子对象**（二义性）。**虚继承 (virtual inheritance)** 使 `B`、`C` 共享**同一份** `A` 子对象，`D` 中只保留一份 `A`。

代价：虚基类子对象由「最终派生类」负责构造，访问虚基类成员需**额外一次间接跳转**（通过虚基表 vtt 定位偏移）。

---

## 2. 内存布局与开销分析 (Memory & Overhead)

### 2.1 含虚函数的对象布局

```cpp
struct Base {
    int x;              // 8 字节平台
    virtual void f();
    virtual void g();
};
struct Derived : Base {
    int y;
    void f() override;  // 覆写
    void h();           // 非虚：不进 vtable
};
```

布局（Itanium ABI，64 位）：

```text
Base 对象:   [ vptr | x(4) + pad(4) ]                sizeof = 16
Derived 对象:[ vptr | x(4) + pad(4) | y(4) + pad(4) ] sizeof = 24

Base::vtable:    [ &Base::f, &Base::g ]
Derived::vtable: [ &Derived::f, &Base::g ]   ← 同槽位置换，顺序不变
```

要点：
- 无论多少个虚函数，**每个对象只多出一个 vptr**（8 字节）。
- vtable 属于**类**而非对象，全程序每类型一份，存于只读段。

### 2.2 静态绑定 vs 动态绑定开销

| 对比项 | 静态绑定 | 动态绑定 |
| --- | --- | --- |
| 目标地址 | 编译期确定 | 运行期由 vptr 决定 |
| 指令 | 直接 `call func` | `mov rax,[vptr]` + `call [rax+i*8]` |
| 可内联 | 是 | 否（除非去虚化） |
| 附加成本 | 0 | 1 次内存间接寻址（可能命中缓存） |
| 典型场景 | 非虚成员 / 派生已知 | 通过基类接口调用 |

<KnowledgeCard type="complexity" title="性能真相">

虚调用本身仅是**一次间接跳转**，其绝对开销远小于许多人的直觉。真正的代价是**内联失效**与**分支预测失败**。在热循环中，若编译器能通过「去虚化 (devirtualization)」证明动态类型唯一（如 `final` 类、局部对象），仍可恢复静态绑定与内联。

</KnowledgeCard>

### 2.3 动态类型识别与 RTTI

`typeid` 与 `dynamic_cast` 依赖 RTTI（Run-Time Type Information），其信息存放在 vtable 附近（`type_info` 指针槽，通常位于 vtable 的 `-1` 槽）。`dynamic_cast` 会遍历继承图判断转换是否合法，**开销为 $O(\text{继承深度})$**（或通过哈希优化）。

---

## 3. 代码实现 (Implementation)

下面实现一个几何图形体系，演示多态、虚析构、纯虚接口与 `dynamic_cast`：

```cpp
#include <cmath>
#include <iostream>
#include <memory>
#include <numbers>
#include <vector>

// 抽象基类：含纯虚函数，无法实例化
class Shape {
public:
    virtual ~Shape() = default;              // 虚析构：通过基类指针删除安全

    virtual double area() const = 0;         // 纯虚：接口契约
    virtual double perimeter() const = 0;
    virtual std::string name() const = 0;

    // 非虚接口（NVI）：骨架固定，细节交给虚函数
    void describe() const {
        std::cout << name() << ": area=" << area()
                  << ", perimeter=" << perimeter() << '\n';
    }
};

class Circle final : public Shape {          // final：禁止再被继承
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return std::numbers::pi * r_ * r_; }
    double perimeter() const override { return 2 * std::numbers::pi * r_; }
    std::string name() const override { return "Circle"; }
    double radius() const { return r_; }
private:
    double r_;
};

class Rectangle : public Shape {
public:
    Rectangle(double w, double h) : w_(w), h_(h) {}
    double area() const override { return w_ * h_; }
    double perimeter() const override { return 2 * (w_ + h_); }
    std::string name() const override { return "Rectangle"; }
private:
    double w_, h_;
};

int main() {
    // 用基类指针的容器承载异构对象（多态容器）
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Circle>(1.0));
    shapes.push_back(std::make_unique<Rectangle>(2.0, 3.0));

    for (const auto& s : shapes) {
        s->describe();  // 动态绑定：按动态类型分派

        // RTTI：仅在确有需要时向下转型
        if (auto* c = dynamic_cast<Circle*>(s.get())) {
            std::cout << "  radius = " << c->radius() << '\n';
        }
    }
    return 0;  // 虚析构保证 unique_ptr 正确释放派生部分
}
```

<KnowledgeCard type="code" title="接口设计要点">

- **抽象基类 + 纯虚函数**：`Shape` 只定义契约，不能实例化，是「面向接口编程」的载体。
- **`override`**：显式标注覆写，若签名不匹配会**编译报错**，避免「以为覆写了其实没有」的静默错误。
- **`final`**：既表达语义（不应再派生），又允许编译器去虚化。
- **NVI 惯用法**：公有非虚 `describe()` 固定流程，把可变部分下沉为虚函数，兼顾接口稳定与可扩展。

</KnowledgeCard>

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：析构函数的调用顺序

**题目**：`delete base_ptr`（`base_ptr` 指向 `Derived` 对象，且 `~Base` 为虚）时，析构函数的调用顺序如何？

<details>
<summary>Check Solution</summary>

顺序为 `~Derived()` 函数体 → `Derived` 的成员析构 → `~Base()` 函数体 → `Base` 的成员析构。

机制：`delete` 通过 vptr 分派到 `Derived::~Derived`；`Derived::~Derived` 在执行完自身与成员析构后，**自动**调用基类 `~Base`（无需显式书写）。整个过程与「派生类析构先于基类」的逆序规则一致。

若 `~Base` **非虚**，则只调用 `~Base`，`Derived` 部分永不析构，造成资源泄露——这正是「多态基类必须虚析构」的根本原因。

</details>

### 例题 2：计算 vtable 索引

**题目**：给出 `Derived::vtable` 各槽内容。

```cpp
struct Base {
    virtual void a();
    virtual void b();
    virtual void c();
};
struct Derived : Base {
    void b() override;   // 覆写
    virtual void d();    // 新增
};
```

<details>
<summary>Check Solution</summary>

按「基类声明顺序 + 新增追加」规则：

| 槽 | Base::vtable | Derived::vtable |
| --- | --- | --- |
| 0 | `Base::a` | `Base::a`（未覆写，沿用） |
| 1 | `Base::b` | `Derived::b`（同槽置换） |
| 2 | `Base::c` | `Base::c` |
| 3 | — | `Derived::d`（追加在末尾） |

因此 `base_ptr->b()` 在编译期生成索引 $1$，运行时取 `Derived::vtable[1]` 得到 `Derived::b`。索引在编译期固定、与运行类型无关，这是多态可行的关键。

</details>

### 例题 3：识别未定义行为

**题目**：下面代码有什么问题？

```cpp
struct B { ~B() {} virtual void f() {} };
struct D : B { std::unique_ptr<int> p = std::make_unique<int>(42); };
// ...
B* b = new D();
delete b;
```

<details>
<summary>Check Solution</summary>

问题在于 `B::~B` 被声明为**非虚**，而 `D` 含有需要析构的资源 `p`。`delete b` 只调用 `B::~B`，`D::~D` 不会执行，`p` 指向的整数**泄露**，且是标准规定的**未定义行为**。

修复：将 `B` 的析构改为虚，例如 `virtual ~B() = default;`。经验法则：**只要类可能被多态删除，其析构就必须为虚**；否则应将析构声明为 `protected` 非虚，禁止通过基类指针删除。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：虚继承消除菱形二义性

**题目**：用虚继承修复菱形继承中访问 `A` 成员的二义性。

<details>
<summary>Check Solution</summary>

```cpp
#include <iostream>

struct A { int value = 7; };
struct B : virtual A {};   // 虚继承
struct C : virtual A {};   // 虚继承
struct D : B, C {};

int main() {
    D d;
    d.value = 42;             // 不再二义：只有一份 A 子对象
    std::cout << d.value << '\n';
    // 若 B、C 均为非虚继承，则 d.value 二义 → 编译错误
}
```

要点：只有**共同基类**在分叉点用 `virtual` 继承，`D` 中才只保留一份 `A`。代价是访问 `A` 成员需经虚基表间接定位，且 `A` 的构造由最终派生类 `D` 负责。

</details>

### 练习 2：为什么不应在构造 / 析构中调用虚函数

**题目**：解释下面代码为何不会调用 `Derived::f`，而是调用 `Base::f`。

```cpp
struct Base { Base() { f(); } virtual void f() { std::cout << "Base\n"; } };
struct Derived : Base { void f() override { std::cout << "Derived\n"; } };
Derived d;  // 输出 "Base"
```

<details>
<summary>Check Solution</summary>

对象构造顺序是「基类 → 派生类」。执行 `Base` 构造函数时，派生类部分**尚未构造**，此时对象的动态类型**被语言规定为 `Base`**（vptr 已指向 `Base::vtable`）。因此在 `Base::Base` 内调用虚函数 `f()` 分派到 `Base::f`，输出 `Base`。

若此时分派到 `Derived::f`，该函数将访问尚未初始化的派生类成员，导致未定义行为。同理，析构期间对象的动态类型会「逐层退化」，故**不应在构造 / 析构中调用虚函数并期望多态**。

</details>

### 练习 3：静态绑定与动态绑定判定

**题目**：判断下列 4 次调用分别绑定到哪个函数。

```cpp
struct Base { virtual void f() { print("Base::f"); } };
struct Derived : Base { void f() override { print("Derived::f"); } };

Derived d;
Base* pb = &d;
Base& rb = d;
pb->f();          // (1)
rb.f();           // (2)
d.f();            // (3)
d.Base::f();      // (4)
```

<details>
<summary>Check Solution</summary>

- (1) `pb->f()`：`pb` 是基类指针，`f` 为虚 → **动态绑定**，输出 `Derived::f`。
- (2) `rb.f()`：`rb` 是基类引用，`f` 为虚 → **动态绑定**，输出 `Derived::f`（引用同样参与多态）。
- (3) `d.f()`：`d` 的静态类型即 `Derived`，目标唯一 → 可**静态绑定**（等价于直接调用 `Derived::f`），输出 `Derived::f`。
- (4) `d.Base::f()`：显式限定作用域，**抑制虚分派**，静态绑定到 `Base::f`，输出 `Base::f`。

结论：**指针 / 引用的静态类型**决定是否具备多态能力；通过基类指针 / 引用且函数为虚时才发生动态绑定。

</details>
