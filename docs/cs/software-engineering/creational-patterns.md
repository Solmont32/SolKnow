---
title: 创建型模式 (Creational Patterns)
description: 单例、工厂方法、抽象工厂、建造者与原型——对象创建的解耦与代价分析
---

# 创建型模式：对象创建的解耦

> **教材化导言**：创建型模式回答「谁来创建对象、何时创建、创建哪一个」的问题，目标是把**使用方**与**具体类型**解耦。本节在知识体系中的定位是《设计原则与 SOLID》中 DIP/OCP 的直接落地：工厂系列即「依赖抽象」的机械实现，单例则是「数量约束」的机械实现。学习目标：掌握 5 种创建型模式的意图、结构、C++ 实现与代价。前置知识：C++ 虚拟函数、模板、智能指针、并发内存序基础。

<KnowledgeCard type="info" title="核心定义">

**创建型模式一览（五类）**

| 模式 | 一句话意图 | 约束/解耦 |
| :--- | :--- | :--- |
| **Singleton** | 保证全局唯一实例 | 约束**数量** |
| **Factory Method** | 子类决定实例化哪个产品 | 解耦**类型选择** |
| **Abstract Factory** | 创建一整个**产品家族** | 解耦**家族一致性** |
| **Builder** | 分步构建复杂对象 | 解耦**构造过程与表示** |
| **Prototype** | 通过克隆创建新对象 | 解耦**创建与类型** |

</KnowledgeCard>

---

## 1. 单例模式 (Singleton)

**意图**：确保一个类只有一个实例并提供全局访问点。**结构**：私有构造 + 静态实例 + 全局访问方法。

### 1.1 三种实现

```cpp
#include <memory>
#include <mutex>

// (a) 饿汉式：程序启动即构造。线程安全、实现简单；但不支持延迟初始化、可能有静态初始化顺序问题
class EagerSingleton {
public:
    static EagerSingleton& instance() { return inst_; }
private:
    EagerSingleton() = default;
    static EagerSingleton inst_;
};

// (b) 懒汉式 + 双重检查锁 (DCL)：首次访问才构造；注意这里的原子与内存序
class LazySingleton {
public:
    static LazySingleton* instance() {
        LazySingleton* tmp = inst_.load(std::memory_order_acquire); // 获取语义
        if (tmp == nullptr) {
            std::lock_guard<std::mutex> lock(mtx_);
            tmp = inst_.load(std::memory_order_relaxed);
            if (tmp == nullptr) {                                  // 二次检查
                tmp = new LazySingleton();
                inst_.store(tmp, std::memory_order_release);       // 释放语义
            }
        }
        return tmp;
    }
private:
    LazySingleton() = default;
    static std::atomic<LazySingleton*> inst_;
    static std::mutex mtx_;
};

// (c) Meyers Singleton：C++11 起「函数内静态变量」初始化线程安全，最推荐
class MeyersSingleton {
public:
    static MeyersSingleton& instance() {
        static MeyersSingleton inst;   // 初始化由编译器加锁保证，且支持延迟初始化
        return inst;
    }
    MeyersSingleton(const MeyersSingleton&) = delete;
    MeyersSingleton& operator=(const MeyersSingleton&) = delete;
private:
    MeyersSingleton() = default;
};
```

<KnowledgeCard type="theorem" title="为什么 DCL 必须用内存序 (Memory Order)">

对象构造函数可能在 `inst_` 赋值**之后**才对外可见（编译器/CPU 重排）。若用普通指针读写，另一个线程可能读到**非空但尚未完成构造**的指针，导致使用未初始化对象。

- `store(..., release)` 保证：**此前所有写操作**（即构造）对「读到该值的线程」可见；
- `load(..., acquire)` 保证：读到该值后，**其后所有读操作**能看见发布方的全部写入。

二者配对构成 **happens-before** 关系，才使 DCL 正确。C++11 后更推荐直接用 (c) Meyers 版本，由语言保证安全。

</KnowledgeCard>

**优缺点**：优点是控制实例数、节省资源。**反模式警示**：单例本质是「全局可变状态」，会隐藏依赖、阻碍单元测试（无法替换）、多线程下需额外同步。多数「需要一个实例」的场景，用**依赖注入传一个对象**比单例更好。

---

## 2. 工厂方法 (Factory Method)

**意图**：定义创建对象的接口，让**子类**决定实例化哪个类。

**结构**：`Product`（产品抽象）+ `ConcreteProduct`；`Creator` 声明 `factoryMethod()`，`ConcreteCreator` 返回具体产品。客户端只持有 `Creator` 引用。

**适用场景**：框架需要把「创建什么」推迟到使用者；或创建逻辑涉及多步配置。

```cpp
#include <iostream>
#include <memory>
#include <string>

struct Transport {                          // Product
    virtual void deliver() const = 0;
    virtual ~Transport() = default;
};

struct Truck : Transport {                  // ConcreteProduct A
    void deliver() const override { std::cout << "Deliver by land (truck)\n"; }
};
struct Ship : Transport {                   // ConcreteProduct B
    void deliver() const override { std::cout << "Deliver by sea (ship)\n"; }
};

struct Logistics {                          // Creator
    virtual std::unique_ptr<Transport> createTransport() const = 0;
    // 模板化业务：依赖抽象产品，无需知道具体类型
    void planDelivery() const {
        auto t = createTransport();
        t->deliver();
    }
    virtual ~Logistics() = default;
};

struct RoadLogistics : Logistics {          // ConcreteCreator
    std::unique_ptr<Transport> createTransport() const override {
        return std::make_unique<Truck>();
    }
};
struct SeaLogistics : Logistics {
    std::unique_ptr<Transport> createTransport() const override {
        return std::make_unique<Ship>();
    }
};
```

**优缺点**：新增产品类型 = 新增 `ConcreteCreator`，客户端零改动（OCP）；代价是类数量随产品族线性增长（类爆炸）。

---

## 3. 抽象工厂 (Abstract Factory)

**意图**：创建**相关或相互依赖的对象家族**，而不指定具体类。

**与工厂方法的区别**：工厂方法造**一个**产品；抽象工厂造**一族**产品（如「按钮 + 复选框」），并保证家族**一致**（都是 Windows 风格，不会混搭 Mac 风格）。

```cpp
#include <memory>

struct Button   { virtual void paint() const = 0; virtual ~Button() = default; };
struct Checkbox { virtual void toggle() const = 0; virtual ~Checkbox() = default; };

struct WinButton : Button { void paint() const override { /* Windows 绘制 */ } };
struct WinCheckbox : Checkbox { void toggle() const override { /* Windows 逻辑 */ } };
struct MacButton : Button { void paint() const override { /* macOS 绘制 */ } };
struct MacCheckbox : Checkbox { void toggle() const override { /* macOS 逻辑 */ } };

struct GUIFactory {                                  // AbstractFactory
    virtual std::unique_ptr<Button> createButton() const = 0;
    virtual std::unique_ptr<Checkbox> createCheckbox() const = 0;
    virtual ~GUIFactory() = default;
};

struct WinFactory : GUIFactory {                     // ConcreteFactory
    std::unique_ptr<Button> createButton() const override { return std::make_unique<WinButton>(); }
    std::unique_ptr<Checkbox> createCheckbox() const override { return std::make_unique<WinCheckbox>(); }
};
struct MacFactory : GUIFactory {
    std::unique_ptr<Button> createButton() const override { return std::make_unique<MacButton>(); }
    std::unique_ptr<Checkbox> createCheckbox() const override { return std::make_unique<MacCheckbox>(); }
};
```

<KnowledgeCard type="success" title="结论">

抽象工厂的价值是**保证产品家族的内部一致**。它的取舍与工厂方法相反：新增**产品族**（如新增 Linux 风格）很容易（加一个工厂）；但新增**产品种类**（如新增 Slider）需要修改**所有**工厂接口——这违反 OCP，是抽象工厂的固有代价。

</KnowledgeCard>

---

## 4. 建造者模式 (Builder)

**意图**：把复杂对象的**构建过程**与它的**表示**分离，使同一构建过程可造出不同表示。

**结构**：`Builder` 定义构建步骤，`ConcreteBuilder` 实现并持有结果，`Director` 编排步骤顺序。C++ 中常用**链式调用**把 Director 折叠进 Builder 本身。

```cpp
#include <string>
#include <vector>

struct HttpRequest {
    std::string method, url;
    std::vector<std::pair<std::string, std::string>> headers;
    std::string body;
};

// 链式建造者：每个 setter 返回自身引用，最终 build() 产出不可变对象
class HttpRequestBuilder {
    HttpRequest req_;
public:
    HttpRequestBuilder& method(std::string m) { req_.method = std::move(m); return *this; }
    HttpRequestBuilder& url(std::string u)    { req_.url = std::move(u);    return *this; }
    HttpRequestBuilder& header(std::string k, std::string v) {
        req_.headers.emplace_back(std::move(k), std::move(v)); return *this;
    }
    HttpRequestBuilder& body(std::string b)   { req_.body = std::move(b);   return *this; }

    HttpRequest build() const { return req_; }     // 产出最终对象
};
```

**Director 变体**（当构建步骤需要固定编排时）：

```cpp
class Director {
public:
    explicit Director(HttpRequestBuilder& b) : b_(b) {}
    HttpRequest makeJsonGet(const std::string& url) {
        return b_.method("GET").url(url).header("Accept", "application/json").build();
    }
private:
    HttpRequestBuilder& b_;
};
```

**优缺点**：可读性好、避免「伸缩构造器反模式」（参数过多、易混淆顺序）；代价是引入额外类型，简单对象用建造者是过度设计。

---

## 5. 原型模式 (Prototype)

**意图**：通过**克隆**现有对象来创建新对象，而非调用构造函数；`Prototype` 声明 `clone()`，具体类实现深拷贝，客户端持有原型注册表。

```cpp
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>

struct Shape {
    std::string type;
    std::vector<int> points;          // 需要深拷贝的成员

    virtual ~Shape() = default;
    virtual std::unique_ptr<Shape> clone() const = 0;   // 深拷贝入口
};

struct Polygon : Shape {
    std::unique_ptr<Shape> clone() const override {
        return std::make_unique<Polygon>(*this);        // 拷贝构造完成深拷贝
    }
};

// 原型注册表：运行期按名字查原型并克隆
class Registry {
public:
    void put(const std::string& key, std::unique_ptr<Shape> proto) {
        protos_[key] = std::move(proto);
    }
    std::unique_ptr<Shape> create(const std::string& key) const {
        return protos_.at(key)->clone();                // 克隆而非 new
    }
private:
    std::unordered_map<std::string, std::unique_ptr<Shape>> protos_;
};
```

<KnowledgeCard type="tip" title="技巧">
`clone()` 必须做**深拷贝**；若克隆体多为只读，可用**写时复制 (COW)** 共享底层数据、写入时才复制。注意多线程下 `std::string` 的 COW 已被 C++11 弃用。
</KnowledgeCard>

适用场景：对象构造代价高昂、需大量相似对象、或运行期动态注册类型。

---

## 6. 教材化例题与解析

### 例题 1：单例与测试
**题目**：某 `ConfigManager` 用单例实现，单元测试 A 修改了它的字段，导致测试 B 读到脏数据而偶发失败。请解释根因（从内存模型看）并给出修复。

<details>
<summary>Check Solution</summary>

根因：单例是**进程级全局可变状态**。测试 A 与 B 在同一进程内共享**同一静态实例**，A 的写入对 B 可见（同一地址），因此 B 的初始条件被污染，产生**测试间耦合**，表现为「单独跑通过、一起跑失败」。

修复选项：
1. 把单例改为**依赖注入**：`ConfigManager&` 作为参数传入，测试中各构造独立实例；
2. 若必须保留单例，测试 tearDown 中调用 `reset()` 恢复初始状态；
3. 让配置对象**不可变**（构造后只读），从源头消除可变全局状态。

</details>

### 例题 2：工厂方法 vs 抽象工厂的选型
**题目**：某 GUI 库需支持 Windows/macOS 两套**风格**，每套含按钮、复选框、滚动条三类控件。若未来可能新增「Linux 风格」，也可能新增「滑块」控件。该用工厂方法还是抽象工厂？说明理由。

<details>
<summary>Check Solution</summary>

选用 **抽象工厂**（每个风格一个工厂，工厂方法产出三类控件）。

理由：需求的核心是「**产品族一致性**」——同一界面的按钮、复选框、滚动条必须来自同一风格。抽象工厂的接口天然保证这一点。

代价权衡：新增「Linux 风格」只需加一个 `LinuxFactory`（符合 OCP）；但新增「滑块」控件需修改**所有**工厂接口（违反 OCP，此为该模式的固有代价）。若未来「新增控件种类」比「新增风格」更频繁，则抽象工厂不划算，应重新评估。

</details>

### 例题 3：建造者解决伸缩构造器
**题目**：`HttpRequest` 有 6 个可选参数。用构造函数需写 `HttpRequest(method, url, "", "", "", false)` 这类难读代码。请说明建造者如何改善，并指出它引入的一个代价。

<details>
<summary>Check Solution</summary>

改善：建造者用**具名方法**替代位置参数，形成 `builder.method("GET").url(u).header(k, v).build()` 的链式表达，可读性高、参数顺序无关、可选参数天然可省略，消除了「伸缩构造器反模式」。

代价：引入额外的 `HttpRequestBuilder` 类型与一次对象复制的可能；对只有 2~3 个参数的简单对象属过度设计。此外链式 `build()` 返回的是**新对象**，需明确其不可变语义。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：实现线程安全的懒汉单例
**题目**：用 Meyers Singleton 实现一个 `Logger` 单例，要求：延迟初始化、线程安全、禁止拷贝，并提供 `log(msg)` 接口。

<details>
<summary>Check Solution</summary>

```cpp
#include <iostream>
#include <string>
#include <mutex>

class Logger {
public:
    static Logger& instance() {
        static Logger inst;          // C++11 起函数内静态变量初始化线程安全
        return inst;
    }
    Logger(const Logger&) = delete;
    Logger& operator=(const Logger&) = delete;

    void log(const std::string& msg) {
        std::lock_guard<std::mutex> lk(mtx_);   // 保护并发写入
        std::cout << "[LOG] " << msg << "\n";
    }
private:
    Logger() = default;
    std::mutex mtx_;
};
```

要点：实例本身由语言保证安全，但日志输出（共享 `std::cout`）仍需互斥保护；禁止拷贝防止意外的第二实例。

</details>

### 练习 2：注册表驱动的原型
**题目**：基于 §5 的 `Registry`，写出如何注册一个 `Polygon` 原型并克隆出两个独立实例，并验证二者 `points` 互不影响。

<details>
<summary>Check Solution</summary>

```cpp
Registry reg;
auto proto = std::make_unique<Polygon>();
proto->type = "polygon";
proto->points = {0, 0, 1, 0, 1, 1};
reg.put("polygon", std::move(proto));

auto a = reg.create("polygon");
auto b = reg.create("polygon");
a->points.push_back(42);            // 只改 a

// 验证深拷贝：b 不应受影响
assert(b->points.size() == 6);      // true，证明 clone() 做了深拷贝
```

要点：`clone()` 内部用拷贝构造 `*this`，`std::vector` 的拷贝构造完成深拷贝，故 `a`、`b` 各自独立。

</details>

### 练习 3：识别模式滥用
**题目**：某项目中 `DatabaseConnection` 用单例，且其 `getInstance()` 在构造函数中直接 `new` 了一个具体 `MySQLDriver`。请指出两处可改进的坏味道及对应原则。

<details>
<summary>Check Solution</summary>

1. **单例坏味道**：全局可变状态，阻碍测试与并行。改进：改为依赖注入，由容器管理「是否只创建一份」，把「数量约束」从语言机制转为装配策略。
2. **硬编码具体驱动**：`new MySQLDriver` 使高层依赖低层细节，违反 **DIP**。改进：依赖 `IDriver` 抽象，通过构造器或工厂注入具体实现，从而支持切换 PostgreSQL 或在测试中用 FakeDriver。

两处结合，本质是把「创建什么、创建几个」外移到**组合根 (composition root)**，让核心逻辑只依赖抽象。

</details>
