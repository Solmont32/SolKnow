---
title: 行为型模式 (Behavioral Patterns)
description: 责任链、命令、迭代器、中介者、备忘录、观察者、状态、策略、模板方法与访问者
---

# 行为型模式：对象间的职责分配

> **教材化导言**：行为型模式刻画对象之间的**通信协议与职责分配**，解决「算法、状态、事件在运行期如何变化而不引起类爆炸」的问题。本节在知识体系中的定位是《设计原则》的运行时延伸：策略/状态对应 OCP，观察者对应低耦合，模板方法对应 DIP 的流程抽象。学习目标：掌握 10 种行为型模式的意图、结构与代价。前置知识：多态、函数对象/`std::function`、智能指针。

<KnowledgeCard type="info" title="核心定义">

**行为型模式一览（十类）**

| 模式 | 一句话意图 | 关键词 |
| :--- | :--- | :--- |
| **Chain of Responsibility** | 请求沿链传递直至被处理 | 链表 + 传递 |
| **Command** | 把请求封装为对象 | 撤销/重做/事务日志 |
| **Iterator** | 顺序访问而不暴露内部 | 遍历抽象 |
| **Mediator** | 以中介者集中交互 | 星型拓扑 |
| **Memento** | 捕获并恢复内部状态 | 快照/回滚 |
| **Observer** | 状态变化通知依赖者 | 发布-订阅 |
| **State** | 状态决定行为 | 状态机 |
| **Strategy** | 封装可互换算法 | 运行时替换 |
| **Template Method** | 骨架固定、步骤可变 | 好莱坞原则 |
| **Visitor** | 对对象结构加新操作 | 双重分派 |

</KnowledgeCard>

---

## 1. 责任链模式 (Chain of Responsibility)

**意图**：让多个处理器都有机会处理请求，沿链传递直到被处理或到达链尾。

```cpp
struct Handler {
    std::shared_ptr<Handler> next_;
    void setNext(std::shared_ptr<Handler> n) { next_ = std::move(n); }
    virtual bool handle(int request) {                 // 默认交给下一个
        return next_ ? next_->handle(request) : false;
    }
    virtual ~Handler() = default;
};
struct AuthHandler : Handler {
    bool handle(int req) override {
        if (req == 401) return false;                  // 拦截：认证失败
        return Handler::handle(req);
    }
};
```

**代价/权衡**：调用方与具体处理器解耦；但**不保证**有处理器接手（需显式处理「无人接单」），且链过长时调试与性能变差。

---

## 2. 命令模式 (Command)

**意图**：把请求封装成对象，从而参数化客户端、支持**撤销/重做**与**事务日志**。

```cpp
struct Command {
    virtual void execute() = 0;
    virtual void undo() = 0;
    virtual ~Command() = default;
};
struct Editor {                                        // Receiver
    std::string text;
};
class InsertCommand : public Command {
    Editor& ed_; std::string ins_;
public:
    InsertCommand(Editor& e, std::string s) : ed_(e), ins_(std::move(s)) {}
    void execute() override { ed_.text += ins_; }
    void undo() override { ed_.text.erase(ed_.text.size() - ins_.size()); }
};

// 调用者维护命令历史，实现撤销/重做（也可持久化为事务日志用于重放）
class Invoker {
    std::vector<std::shared_ptr<Command>> history_;
public:
    void run(std::shared_ptr<Command> c) { c->execute(); history_.push_back(std::move(c)); }
    void undo() { if (!history_.empty()) { history_.back()->undo(); history_.pop_back(); } }
};
```

<KnowledgeCard type="tip" title="技巧">

**事务日志与重放**：把命令对象序列化落盘即得**操作日志**。崩溃恢复时按顺序重放 `execute()` 即可重建状态——这是数据库 WAL、事件溯源 (Event Sourcing)、协作编辑 (CRDT/OT) 的共同雏形。`undo` 要求命令**可逆**（或记录补偿操作）。

</KnowledgeCard>

---

## 3. 迭代器模式 (Iterator)

**意图**：提供顺序访问聚合元素的方法，而不暴露其内部表示。

```cpp
template <typename T>
class Range {
    T* begin_; T* end_;
public:
    Range(T* b, T* e) : begin_(b), end_(e) {}
    T* begin() const { return begin_; }                // 使范围 for 循环可用
    T* end()   const { return end_; }
};
```

**代价/权衡**：C++ 用「迭代器概念」替代 GoF 迭代器类（`begin()/end()` + 迭代器类别），零虚函数开销、可被 STL 算法复用。手写时注意**迭代器失效**（容器修改后迭代器可能悬空）。

---

## 4. 中介者模式 (Mediator)

**意图**：用中介者封装一组对象间的交互，把**网状**依赖化简为**星型**依赖，降低耦合。

```cpp
struct Colleague; 
struct Mediator {
    virtual void notify(Colleague* sender, const std::string& event) = 0;
    virtual ~Mediator() = default;
};
struct Colleague {
    Mediator* med_;
    explicit Colleague(Mediator* m) : med_(m) {}
    virtual ~Colleague() = default;
};
// 具体中介者持有各同事，集中编排交互；同事之间不再直接引用
```

**代价/权衡**：交互逻辑集中，耦合从 $O(n^2)$ 降到 $O(n)$；但中介者自身可能膨胀为「上帝对象」，需警惕。

---

## 5. 备忘录模式 (Memento)

**意图**：在不破坏封装的前提下，捕获并保存对象内部状态，以便日后**恢复**（快照/回滚）。

```cpp
class Editor {
    std::string text_;
public:
    struct Snapshot { std::string text; };              // 备忘录：捕获点状态
    Snapshot save() const { return {text_}; }           // 创建快照
    void restore(const Snapshot& s) { text_ = s.text; } // 恢复
    void type(const std::string& s) { text_ += s; }
};

// 管理者 (Caretaker) 只保存快照，不解释其内容
std::vector<Editor::Snapshot> undoStack;
```

**代价/权衡**：保存完整快照可能**内存开销大**；可用**增量快照**或**写时复制**降低成本。若快照暴露内部结构会破坏封装，故用友元或窄接口限制访问。

---

## 6. 观察者模式 (Observer)

**意图**：定义对象间一对多依赖，当主体状态改变时，所有观察者自动收到通知（**发布-订阅**）。

```cpp
struct Observer { virtual void onEvent(const std::string& e) = 0; virtual ~Observer() = default; };

class Subject {
    std::vector<Observer*> observers_;                 // 观察者列表
public:
    void attach(Observer* o) { observers_.push_back(o); }
    void detach(Observer* o) {
        observers_.erase(std::remove(observers_.begin(), observers_.end(), o), observers_.end());
    }
    void notify(const std::string& e) {                // 广播
        for (auto* o : observers_) o->onEvent(e);
    }
};
```

<KnowledgeCard type="complexity" title="复杂度分析">

设观察者数量为 $n$、单次通知处理开销为 $c$：

- `notify` 时间：$O(n \cdot c)$；
- 观察者增删：$O(1)$ / $O(n)$（`detach` 需查找）；
- 空间：$O(n)$ 指针。

与轮询相比，观察者把「主动轮询 $O(n)$ 次/周期」变为「变化时一次广播」，是事件驱动架构的基础。

</KnowledgeCard>

<KnowledgeCard type="warning" title="注意">

**常见陷阱**：① 通知期间观察者被销毁 → **悬空指针**，需用 `weak_ptr` 或延迟移除；② 观察者回调中再次触发 `notify` → **递归/循环通知**；③ 通知顺序无保证。工程中常以**发布-订阅 + 消息队列**解耦（发布者不知道订阅者身份），并明确**同步/异步**语义。

</KnowledgeCard>

---

## 7. 状态模式 (State)

**意图**：允许对象在内部状态改变时改变行为，看起来像换了类。

```cpp
struct Context;
struct State {
    virtual void handle(Context&) = 0;
    virtual ~State() = default;
};
struct Context {
    std::unique_ptr<State> state_;
    void setState(std::unique_ptr<State> s) { state_ = std::move(s); }
    void request() { state_->handle(*this); }
};
```

**状态迁移表**：显式建模时可用二维表描述 $(当前状态, 事件) \to 下一状态$，行为等价于状态机：

$$M: S \times E \to S,\quad M(s, e) = s'$$

**代价/权衡**：用类替代 `switch(state)`，状态转移显式化、符合 OCP；代价是状态类数量增多。转移极多时，**表驱动**实现比类实现更合适。

---

## 8. 策略模式 (Strategy)

**意图**：定义算法族，分别封装，使其可**互相替换**（运行时选择算法）。

```cpp
#include <functional>
struct SortContext {
    std::function<void(std::vector<int>&)> strategy_;  // 或抽象基类
    void setStrategy(std::function<void(std::vector<int>&)> s) { strategy_ = std::move(s); }
    void sort(std::vector<int>& v) { strategy_(v); }
};
// 使用：ctx.setStrategy([](auto& v){ std::sort(v.begin(), v.end()); });
```

**策略 vs 状态**：结构相同、**意图不同**——策略由客户端**主动选择**算法；状态由对象**内部自动迁移**。策略之间彼此独立，状态之间存在转移关系。

---

## 9. 模板方法模式 (Template Method)

**意图**：在父类中定义**算法骨架**，把某些步骤延迟到子类实现（**好莱坞原则**：「别调用我们，我们会调用你」）。

```cpp
class DataPipeline {
public:
    void run(const std::string& src) {                 // 模板方法：骨架固定
        auto raw = open(src);
        auto data = parse(raw);
        report(analyze(data));
        close(raw);
    }
    virtual ~DataPipeline() = default;
protected:
    virtual std::string open(const std::string&) = 0;  // 必有实现
    virtual void close(const std::string&) = 0;
    virtual std::string parse(const std::string& r) { return r; }  // 可选钩子
    virtual std::string analyze(const std::string& d) = 0;
    void report(const std::string&) { /* 固定收尾 */ }
};
```

**代价/权衡**：复用算法骨架、控制流程主权在父类；但通过继承实现，违反「组合优于继承」，且步骤变化需改继承层次（**策略 + 组合**常是更灵活的替代）。

---

## 10. 访问者模式 (Visitor)

**意图**：在不修改元素类的前提下，为对象结构**新增操作**。

**核心：双重分派 (Double Dispatch)**——对元素 `e` 调用 `e.accept(v)` 时，第一次分派选 `e` 的具体类型，其内部再 `v.visit(this)` 触发第二次分派选 `v` 的重载类型，从而**两次**运行时多态。

```cpp
struct Circle; struct Square;
struct Visitor {                                       // 访问者：为新操作各加一个 visit
    virtual void visit(Circle&) = 0;
    virtual void visit(Square&) = 0;
    virtual ~Visitor() = default;
};
struct Shape {
    virtual void accept(Visitor& v) = 0;               // 第一次分派（元素类型）
    virtual ~Shape() = default;
};
struct Circle : Shape {
    double r;
    void accept(Visitor& v) override { v.visit(*this); }  // 第二次分派（重载）
};
```

<KnowledgeCard type="theorem" title="访问者的取舍（表达式问题）">

访问者的取舍来自「表达式问题的两个维度」：

- **新增操作**（如加「导出 SVG」）：极易——加一个 `Visitor` 子类，**零改**元素类；
- **新增元素类型**（如加 `Triangle`）：极难——需修改**所有** `Visitor` 接口。

这与抽象工厂的取舍正好对称。选择依据是：哪一维度变化更频繁。

</KnowledgeCard>

---

## 11. 教材化例题与解析

### 例题 1：观察者与内存泄漏
**题目**：`Subject` 用裸指针 `Observer*` 保存观察者；某观察者被销毁后仍留在列表中，导致崩溃。请给出根因与两种修复。

<details>
<summary>Check Solution</summary>

根因：观察者销毁后未 `detach`，`Subject` 仍持有**悬空指针**，`notify` 时调用已释放对象 → 未定义行为。

修复：① 观察者析构时在 `Subject` 中 `detach(this)`（RAII 注册/注销）；② 用 `std::weak_ptr`/句柄保存观察者，`notify` 前 `lock()` 检查存活；③ 引入「订阅令牌」自动注销。生产级实现通常配合**延迟移除**，避免在遍历中修改列表。

</details>

### 例题 2：状态迁移表
**题目**：一个订单状态机：`待支付 --支付--> 已支付`、`已支付 --发货--> 已发货`、`待支付 --取消--> 已取消`。请写出迁移表，并说明「已支付后取消」该怎样处理。

<details>
<summary>Check Solution</summary>

迁移表（$M: S \times E \to S$，`-` 表示非法）：

| 当前 \ 事件 | 支付 | 发货 | 取消 |
| :--- | :--- | :--- | :--- |
| 待支付 | 已支付 | - | 已取消 |
| 已支付 | - | 已发货 | 需退款流程 |
| 已发货 | - | - | - |

「已支付后取消」不是简单状态迁移，而应触发**退款 + 逆操作**（可用命令模式记录补偿动作）。这体现状态机与「业务补偿」的分工：状态机管合法迁移，补偿逻辑管副作用回滚。

</details>

### 例题 3：模板方法 vs 策略
**题目**：一个「导出报表」流程含「取数 → 格式化 → 输出」，其中**只有格式化**会因格式（PDF/CSV）而异。该用模板方法还是策略？

<details>
<summary>Check Solution</summary>

优先用**策略**：把「格式化」抽象为可注入对象，`ReportExporter` 通过组合持有它。理由：算法骨架**稳定**、仅一个步骤变化，用策略**组合**优于**继承**，避免为每种格式建立子类层次，运行时还可切换格式。

只有当**多个步骤**都随类别协同变化、且确有强「同一骨架的不同变体」语义时，模板方法才更自然。二者可结合：模板方法定义骨架，内部某步骤委托给策略。

</details>

---

## 12. 练习库 (Exercises)

### 练习 1：为撤销栈实现命令
**题目**：为「文本加粗」操作实现一个可撤销的 `Command`（Receiver 持有一个 `bold` 标记），并给出撤销逻辑。

<details>
<summary>Check Solution</summary>

```cpp
struct TextModel { bool bold = false; };

class ToggleBold : public Command {
    TextModel& m_;
public:
    explicit ToggleBold(TextModel& m) : m_(m) {}
    void execute() override { m_.bold = true; }
    void undo() override    { m_.bold = false; }   // 反向操作
};
```

要点：命令需能**精确逆转**自身效果；若操作非幂等或不可逆，应记录**补偿操作**而非简单取反。

</details>

### 练习 2：用函数对象实现策略
**题目**：用 `std::function` 实现一个 `PriceCalculator`，支持「原价」与「九折」两种策略，并说明其相对继承方案的优点。

<details>
<summary>Check Solution</summary>

```cpp
class PriceCalculator {
    std::function<double(double)> strategy_ = [](double p) { return p; };
public:
    void setStrategy(std::function<double(double)> s) { strategy_ = std::move(s); }
    double calc(double base) const { return strategy_(base); }
};

PriceCalculator c;
c.calc(100);                                          // 100（原价）
c.setStrategy([](double p){ return p * 0.9; });
c.calc(100);                                          // 90（九折）
```

优点：无需为每种算法建子类，**运行期**可切换甚至传 lambda/闭包携带上下文；减少类数量与继承耦合，符合「组合优于继承」。

</details>
