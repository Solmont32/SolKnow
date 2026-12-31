---
title: 结构型模式 (Structural Patterns)
description: 适配器、桥接、组合、装饰器、外观、享元与代理——对象组合的结构化复用
---

# 结构型模式：对象结构的重组

> **教材化导言**：结构型模式关注「如何把类与对象组合成更大的结构」，核心手段是**组合、委托与包装**。本节在知识体系中的定位是《设计原则》中「组合优于继承」原则的系统落地：几乎每个结构型模式都在用组合替代继承，以换取运行期的灵活性与更低的耦合。学习目标：掌握 7 种结构型模式的意图、结构与 C++ 实现及其内存/时间代价。前置知识：继承与多态、智能指针、委托。

<KnowledgeCard type="info" title="核心定义">

**结构型模式一览（七类）**

| 模式 | 一句话意图 | 关键机制 |
| :--- | :--- | :--- |
| **Adapter** | 转换接口以适配 | 包装 + 委托 |
| **Bridge** | 抽象与实现分离 | 两个继承维正交 |
| **Composite** | 树形「部分-整体」 | 递归组合 + 统一接口 |
| **Decorator** | 运行期加职责 | 递归包装 |
| **Facade** | 简化子系统 | 统一高层接口 |
| **Flyweight** | 共享细粒度对象 | 内/外部状态分离 |
| **Proxy** | 控制访问 | 间接层 + 拦截 |

</KnowledgeCard>

---

## 1. 适配器模式 (Adapter)

**意图**：把一个类的接口转换成客户端期望的另一个接口。**结构（对象适配器，首选）**：`Adapter` 实现 `Target`，内部**组合**一个 `Adaptee`，把 `request()` 委托为 `adaptee->specificRequest()`；类适配器用多重继承，耦合更紧，通常不推荐。

```cpp
// 我方接口                          // 第三方既有接口（不可改）
struct ILogger {                     class LegacyLogger {
    virtual void info(const std::string&) = 0;      public:
    virtual ~ILogger() = default;        void writeLog(int level, const char* text);
};                                   };

// 对象适配器：组合 + 委托，把 legacy 适配成 ILogger
class LegacyLoggerAdapter : public ILogger {
    std::shared_ptr<LegacyLogger> inner_;           // 组合而非继承
public:
    explicit LegacyLoggerAdapter(std::shared_ptr<LegacyLogger> inner)
        : inner_(std::move(inner)) {}
    void info(const std::string& msg) override {
        inner_->writeLog(1, msg.c_str());           // 接口转换 + 语义映射
    }
};
```

**代价/权衡**：适配器只做**接口转换**，不改底层行为，是有意的「胶水层」；若适配器遍地，说明接口设计本身需要统一。辨析：适配器**改接口**、装饰器**加职责**、代理**控访问**。

---

## 2. 桥接模式 (Bridge)

**意图**：把**抽象部分**与**实现部分**分离，使二者独立变化。若一维有 $m$ 种、另一维有 $n$ 种，继承会得到 $m\times n$ 个类；桥接拆成两棵独立继承树，只需 $m+n$ 个类。

```cpp
struct IRenderer {                                  // 实现维度
    virtual void renderCircle(float x, float y, float r) = 0;
    virtual ~IRenderer() = default;
};
struct VectorRenderer : IRenderer { void renderCircle(float, float, float r) override; };
struct RasterRenderer : IRenderer { void renderCircle(float, float, float r) override; };

class Shape {                                       // 抽象维度，持有实现（桥）
protected:
    std::shared_ptr<IRenderer> r_;
public:
    explicit Shape(std::shared_ptr<IRenderer> r) : r_(std::move(r)) {}
    virtual void draw() = 0;
    virtual ~Shape() = default;
};
class Circle : public Shape {
    float x_, y_, radius_;
public:
    Circle(std::shared_ptr<IRenderer> r, float x, float y, float rad)
        : Shape(std::move(r)), x_(x), y_(y), radius_(rad) {}
    void draw() override { r_->renderCircle(x_, y_, radius_); }
};
```

<KnowledgeCard type="success" title="结论">

桥接的收益来自**正交维度解耦**：新增渲染方式或图形种类都只需扩展一棵树，类数量从 $O(mn)$ 降到 $O(m+n)$。代价是引入「抽象引用实现」的间接层，设计初期需预判哪两个维度会独立演化。

</KnowledgeCard>

---

## 3. 组合模式 (Composite)

**意图**：把对象组合成**树形结构**表示「部分-整体」，使客户端对单个对象与组合对象**一致对待**。`Component` 定义统一接口，`Leaf` 为叶，`Composite` 递归持有子节点。

```cpp
struct Node {                                       // Component
    virtual void list(int depth) const = 0;
    virtual size_t size() const = 0;
    virtual ~Node() = default;
};
struct File : Node {                                // Leaf
    std::string name; size_t bytes;
    File(std::string n, size_t b) : name(std::move(n)), bytes(b) {}
    void list(int depth) const override;            // 打印自身
    size_t size() const override { return bytes; }
};
struct Dir : Node {                                 // Composite
    std::string name;
    std::vector<std::unique_ptr<Node>> children;
    explicit Dir(std::string n) : name(std::move(n)) {}
    void add(std::unique_ptr<Node> c) { children.push_back(std::move(c)); }
    void list(int depth) const override {           // 递归下降
        for (const auto& c : children) c->list(depth + 1);
    }
    size_t size() const override {                  // 聚合递归
        size_t s = 0;
        for (const auto& c : children) s += c->size();
        return s;
    }
};
```

**代价/权衡**：统一接口简化客户端，但令「叶节点也需实现 `add()`」语义尴尬（空实现或抛异常）。递归深度过大有栈溢出风险，需关注树高 $h$。

---

## 4. 装饰器模式 (Decorator)

**意图**：**动态地**给对象添加职责，是继承的灵活替代。`Decorator` 与被装饰者**实现同一接口**并持有它，从而可**层层叠加**。

```cpp
struct IStream {                                    // Component
    virtual void write(const std::string& data) = 0;
    virtual ~IStream() = default;
};
struct FileStream : IStream {                       // ConcreteComponent
    void write(const std::string& data) override;
};
struct StreamDecorator : IStream {                  // 基装饰器
    std::shared_ptr<IStream> inner_;
    explicit StreamDecorator(std::shared_ptr<IStream> s) : inner_(std::move(s)) {}
    void write(const std::string& data) override { inner_->write(data); }
};
struct EncryptDecorator : StreamDecorator {         // 加密（简化：反转）
    using StreamDecorator::StreamDecorator;
    void write(const std::string& data) override {
        inner_->write(std::string(data.rbegin(), data.rend()));
    }
};
struct CompressDecorator : StreamDecorator {        // 压缩
    using StreamDecorator::StreamDecorator;
    void write(const std::string& data) override { inner_->write("[gz]" + data); }
};
```

使用：`make_shared<EncryptDecorator>(make_shared<CompressDecorator>(make_shared<FileStream>()))`，语义为「先压缩后加密」。

<KnowledgeCard type="warning" title="注意">

**装饰器 vs 继承**：继承在**编译期**静态叠加、类型爆炸（$2^n$ 种组合需 $2^n$ 类）；装饰器在**运行期**动态叠加、类数线性（$n$ 个装饰器组合出任意效果）。代价是调试时调用栈被包装层拉深，且对象标识（`==`）需注意 `inner_` 一致性——不要用装饰器做「身份装饰」。

</KnowledgeCard>

---

## 5. 外观模式 (Facade)

**意图**：为子系统的一组接口提供**统一的高层接口**，降低客户端与子系统的耦合。

```cpp
struct CPU    { void freeze(); void jump(); void execute(); };
struct Memory { void load(); };
struct Disk   { void read(); };

class ComputerFacade {                              // 把「开机」多步流程封装为一个方法
    CPU cpu_; Memory memory_; Disk disk_;
public:
    void start() { cpu_.freeze(); disk_.read(); memory_.load();
                   cpu_.jump(); cpu_.execute(); }
};
```

**代价/权衡**：外观**不封禁**子系统——需要精细控制时仍可绕过它直接调用。它是「便利层」，本身不含业务逻辑。

---

## 6. 享元模式 (Flyweight)

**意图**：运用**共享**技术支持大量细粒度对象。关键在**内/外部状态分离**：**内部状态 (intrinsic)** 可共享、不变（存于享元对象）；**外部状态 (extrinsic)** 随场景变化、由客户端传入。

```cpp
struct Glyph {                                      // 享元：字形，可被大量文本共享
    char code;
    std::string bitmap;                             // 内部状态：昂贵的共享数据
    void draw(int x, int y) const;                  // 外部状态 x,y 由调用方传入
};

class GlyphFactory {                                // 保证同一字符只创建一次
    std::unordered_map<char, std::shared_ptr<Glyph>> pool_;
public:
    std::shared_ptr<Glyph> get(char c) {
        auto it = pool_.find(c);
        if (it == pool_.end())
            it = pool_.emplace(c, std::make_shared<Glyph>(Glyph{c, std::string(64, '#')})).first;
        return it->second;
    }
};
```

<KnowledgeCard type="complexity" title="复杂度分析">

设文档含 $N$ 个字符、字符集大小 $k$（$k \ll N$）、单个字形内存 $s$、每字符外部状态开销 $e$：

- 不用享元：$O(N \cdot s)$；
- 使用享元：$O(k \cdot s + N \cdot e)$。

当 $N$ 很大时，内存占用从与**字符数**成正比降为与**字符种类数**成正比，这是文本编辑器、游戏粒子的常用优化。

</KnowledgeCard>

---

## 7. 代理模式 (Proxy)

**意图**：为其他对象提供一种**代理**以控制访问。`Proxy` 与 `RealSubject` 实现同一接口，转发前后插入控制逻辑。

```cpp
struct IImage { virtual void display() = 0; virtual ~IImage() = default; };

class RealImage : public IImage {                   // 加载代价高昂
    std::string file_;
public:
    explicit RealImage(const std::string& f) : file_(f) { /* 模拟昂贵 IO */ }
    void display() override;
};

class ImageProxy : public IImage {                  // 虚拟代理：首次 display 才加载
    std::string file_;
    std::unique_ptr<RealImage> real_;
public:
    explicit ImageProxy(const std::string& f) : file_(f) {}
    void display() override {
        if (!real_) real_ = std::make_unique<RealImage>(file_);   // 懒加载
        real_->display();
    }
};
```

| 变体 | 目的 |
| :--- | :--- |
| **虚代理 (Virtual)** | 延迟创建昂贵对象 |
| **保护代理 (Protection)** | 权限校验后再转发 |
| **远程代理 (Remote)** | 代表远端对象（如 RPC stub） |
| **智能引用 (Smart Ref)** | 引用计数、加锁、日志 |

<KnowledgeCard type="tip" title="技巧">

**静态代理 vs 动态代理**：静态代理在编译期手写包装类（类型安全、零反射开销，但每接口都要手写）；动态代理在运行期生成（Java `InvocationHandler`、Python `__getattr__`），可对任意接口统一织入横切逻辑（日志、事务、鉴权）。C++ 无运行时反射，通常用**静态代理**或模板/宏生成。

</KnowledgeCard>

---

## 8. 教材化例题与解析

### 例题 1：桥接消除类爆炸
**题目**：某绘图系统有 3 种图形与 3 种平台。用继承需多少个类？用桥接呢？给出一般公式。

<details>
<summary>Check Solution</summary>

继承需 $3 \times 3 = 9$ 个类（每个「图形 × 平台」组合一个子类）；桥接只需图形侧 3 个 + 平台侧 3 个 = 6 个类。一般地，两维各 $m$、$n$ 时，继承为 $O(mn)$，桥接为 $O(m+n)$；维度越多，桥接优势越大。

</details>

### 例题 2：装饰器叠加顺序
**题目**：`Encrypt(Compress(File))` 与 `Compress(Encrypt(File))` 对 `"abc"` 的输出顺序是否相同？

<details>
<summary>Check Solution</summary>

不同。装饰器**递归包装**，`write` 沿 `inner_` 链由外向内传递：前者先压缩外层再加（反转）内容，后者先反转再在内层加 `[gz]` 前缀。因此叠加**顺序影响结果**，装饰器组合一般不满足交换律——链式包装的顺序是有语义的，需明确约定「内层最贴近原始对象」。

</details>

### 例题 3：享元的内存收益估算
**题目**：一篇 $N = 10^6$ 字符的文档，字符集 $k = 60$，每字形约 128 字节。采用享元后字形对象数量级是多少？相比不用享元节省多少？

<details>
<summary>Check Solution</summary>

采用享元后字形对象为 $k = 60$ 个（每字符一个），与 $N$ 无关，量级 $O(k)$。不用享元约 $N \times 128 \approx 1.28\times10^8$ 字节（≈128 MB）；用享元约 $60 \times 128 \approx 7.7\times10^3$ 字节（≈7.5 KB）加每字符外部状态。节省量级 $N/k \approx 1.67\times10^4$ 倍。核心：把「随位置变化」的信息外置，只共享「随字符变化」的稳定信息。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：为不兼容接口写适配器
**题目**：你的代码依赖 `ISmsSender { void send(const std::string&) }`，要改用第三方 `TwilioClient::sendSms(std::string to, std::string body)`。写出适配器。

<details>
<summary>Check Solution</summary>

```cpp
struct ISmsSender {
    virtual void send(const std::string& message) = 0;
    virtual ~ISmsSender() = default;
};
class TwilioSmsAdapter : public ISmsSender {
    TwilioClient& c_; std::string to_;
public:
    TwilioSmsAdapter(TwilioClient& c, std::string to) : c_(c), to_(std::move(to)) {}
    void send(const std::string& message) override { c_.sendSms(to_, message); }
};
```

要点：用**对象适配器（组合 + 委托）**而非类适配器（多重继承），避免绑定具体实现、便于测试时替换假客户端。

</details>

### 练习 2：组合模式统计目录大小
**题目**：基于 §3 的 `Node`，写调用代码计算某 `Dir` 总大小并输出层级树，说明时间复杂度。

<details>
<summary>Check Solution</summary>

```cpp
auto root = std::make_unique<Dir>("root");
auto sub  = std::make_unique<Dir>("src");
sub->add(std::make_unique<File>("main.cpp", 1200));
sub->add(std::make_unique<File>("util.cpp", 800));
root->add(std::move(sub));
root->add(std::make_unique<File>("README.md", 300));

root->list(0);                                     // 递归打印层级
std::cout << root->size() << "\n";                 // 1200+800+300 = 2300
```

复杂度：设节点数 $V$，`size()` 与 `list()` 各访问每节点一次，时间 $O(V)$，递归栈空间 $O(h)$（$h$ 为树高，最坏 $O(V)$）。

</details>

### 练习 3：判断该用哪种结构型模式
**题目**：(a) 不修改类的前提下动态给对象加日志/缓存；(b) 真正需要时才加载大图；(c) 「消息类型」与「收发通道」两维独立扩展。各对应哪种模式？

<details>
<summary>Check Solution</summary>

- (a) **装饰器**：运行期叠加职责，同类接口层层包装。
- (b) **虚拟代理**：延迟到首次使用才创建真实对象。
- (c) **桥接**：把两个维度拆成两棵独立继承树，正交演化。

辨析：三者都用「组合 + 接口」，区别在**意图**——装饰器**加职责**、代理**控访问时机**、桥接**分离两个变化维度**。

</details>
