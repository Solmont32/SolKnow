---
title: 设计原则与 SOLID (Design Principles)
description: 高内聚低耦合、SOLID 五原则的形式化契约、组合优于继承与可维护性度量
---

# 设计原则与 SOLID：可维护性的形式化基石

> **教材化导言**：设计原则回答的是一类元问题——「如何让代码在需求变化时改动最小、风险最低」。本节在知识体系中的定位是《创建型/结构型/行为型模式》的理论基础：设计模式是原则在特定场景下的**具体化解法**。学习目标：掌握耦合/内聚的度量视角，理解 SOLID 特别是里氏替换的**前置/后置条件契约**，并能用圈复杂度等指标评估可维护性。前置知识：面向对象基础（类、继承、多态、接口）。

<KnowledgeCard type="info" title="核心定义">

**内聚 (Cohesion) 与耦合 (Coupling)**

- **内聚**：模块内部各元素彼此关联的紧密程度。**越高越好**（单一、聚焦）。
- **耦合**：模块之间的依赖强度。**越低越好**（依赖少、依赖稳定抽象）。

**设计契约 (Design Contract)**：一个方法可被描述为三元组 $(P, Q, \text{Inv})$——前置条件 $P$（调用方须保证）、后置条件 $Q$（被调方须保证）、不变式 $\text{Inv}$（执行前后恒真）。

</KnowledgeCard>

---

## 1. 高内聚低耦合与经典原则

### 1.1 耦合的谱系

从强到弱：内容耦合 > 公共耦合（全局变量）> 外部耦合 > 控制耦合（传标志位控制流程）> 标记耦合（传整个结构却只用一处）> 数据耦合。工程目标是把耦合**推向右端**（数据耦合），并尽量依赖**抽象**。

### 1.2 DRY / KISS / YAGNI / LoD

- **DRY (Don't Repeat Yourself)**：每个**知识**在系统中应只有单一、权威的表示。注意是「知识」而非「代码」——盲目去重会制造错误抽象（偶然重复不算 DRY 违背）。
- **KISS (Keep It Simple)**：在满足需求的前提下选择最简单方案。
- **YAGNI (You Aren't Gonna Need It)**：不要为尚未到来的需求预先设计。
- **LoD (Law of Demeter / 迪米特法则)**：只与你**直接的朋友**通信，避免 `a.getB().getC().doX()` 这类「火车残骸」链式调用。

<KnowledgeCard type="warning" title="注意">

**DRY 的反噬**：当两段代码**恰好相似但变更原因不同**时，强行抽公共函数会造成「耦合的变化轴」——一处需求变化被迫影响另一处。此时「重复两次」比「错误抽象」的代价更低（Rule of Three：第三次出现再抽象）。

</KnowledgeCard>

---

## 2. S.O.L.I.D 五原则

### 2.1 S — 单一职责原则 (SRP)

> **一个类应该只有一个引起它变化的原因。**

形式化：类 $C$ 的职责集合 $R(C) = \{r_1, \dots, r_k\}$，SRP 要求 $|R(C)| = 1$。若某类同时承担「业务计算」与「持久化」，则数据库 schema 变化与业务规则变化都会修改它——两个变化轴耦合在一起。

### 2.2 O — 开闭原则 (OCP)

> **对扩展开放，对修改关闭。**

形式化：新增功能应通过**新增代码**（子类/策略）完成，而非修改已测试的既有代码。核心手段是**多态**与**依赖抽象**，把「变化点」抽成接口。

### 2.3 L — 里氏替换原则的形式化契约

> **子类型对象必须能替换基类型对象而不破坏程序正确性。**

设基类方法契约 $(P, Q)$，子类覆写为 $(P', Q')$。可替换性要求：

$$P' \supseteq P \quad (\text{前置条件不可加强})$$
$$Q' \subseteq Q \quad (\text{后置条件不可削弱})$$

即子类可以**接受更多**输入（放宽前置），但必须**保证至少同样多**的输出（收紧后置）。这是「契约式设计」在继承上的直接推论。

<KnowledgeCard type="theorem" title="经典反例：正方形不是长方形">

令 `Rectangle::setWidth` 后置条件为「宽被修改而高不变」。若让 `Square` 继承 `Rectangle` 并让 `setWidth` 同时改高，则后置条件被削弱（高也变了），违反 $Q' \subseteq Q$。因此从数学上，「正方形 is-a 长方形」在**可变对象契约**下不成立。

</KnowledgeCard>

### 2.4 I — 接口隔离原则 (ISP)

> **客户端不应被迫依赖它们不用的方法。**

把「胖接口」拆为多个**角色接口**，客户端只依赖它真正使用的那一个。好处：减少重编译传播、降低被不相关变更波及的概率。

### 2.5 D — 依赖倒置原则 (DIP)

> **高层模块与低层模块都应依赖抽象；抽象不应依赖细节，细节应依赖抽象。**

配合**依赖注入 (DI)** 与**控制反转 (IoC)**：由外部容器在构造时把具体实现注入高层模块，高层只持有接口引用。

```text
违反 DIP：  BusinessLogic ---> MySQLDatabase   （高层依赖细节）
遵循 DIP：  BusinessLogic ---> IDatabase <--- MySQLDatabase （都依赖抽象）
```

---

## 3. 组合优于继承

继承是**编译期、白盒、强耦合**复用；组合是**运行期、黑盒、松耦合**复用。继承的三大陷阱：脆弱基类问题（父类改动破坏子类）、子类暴露父类实现细节（破坏封装）、继承层次爆炸（多重维度交叉）。

<KnowledgeCard type="tip" title="技巧">

**「是-a」判定之外，还要问「行为是否可替换」**：仅凭语义上的「is-a」不足以决定用继承；必须通过 LSP 契约验证。若子类需要禁用父类某些方法（抛 `UnsupportedOperationException`），说明应改用**组合 + 委托**。

</KnowledgeCard>

---

## 4. 契约式设计与依赖注入

### 4.1 契约式设计 (Design by Contract)

- **前置条件**：调用方的义务（如「除数不为零」）。
- **后置条件**：被调方的承诺（如「返回值为非负」）。
- **不变式**：对象生命周期内恒真的性质（如「余额 ≥ 0」）。

违反契约属于**调用方/实现方缺陷**，应当 fail-fast，而非静默吞掉。

### 4.2 依赖注入的三种方式

| 方式 | 说明 | 优缺点 |
| :--- | :--- | :--- |
| 构造器注入 | 依赖通过构造函数传入 | **首选**：对象一创建即完整、不可变 |
| Setter 注入 | 通过 setter 设置 | 对象可能处于半初始化状态 |
| 接口注入 | 实现注入接口 | 侵入性较强，较少用 |

```cpp
// 构造器注入示例：高层只依赖抽象
class ReportGenerator {
public:
    explicit ReportGenerator(IDataSource& src) : src_(src) {}
    std::string render() { return "report:" + src_.fetch(); }
private:
    IDataSource& src_;   // 依赖抽象，而非具体实现
};
```

---

## 5. 耦合内聚与复杂度度量

### 5.1 圈复杂度 (Cyclomatic Complexity)

对控制流图 $G$（节点 $N$、边 $E$、连通分量 $P$）：

$$M = E - N + 2P$$

对单连通图 $P=1$，等价于 $M = \text{判定点数} + 1$（每个 `if`/`while`/`case`/`&&`/`||` 贡献一条路径分支）。

<KnowledgeCard type="complexity" title="复杂度与维护阈值">

| 圈复杂度 $M$ | 风险等级 | 建议 |
| :--- | :--- | :--- |
| $1\text{–}10$ | 低 | 结构清晰，可直接维护 |
| $11\text{–}20$ | 中 | 应重构，拆分条件分支 |
| $21\text{–}50$ | 高 | 难以测试，必须重构 |
| $> 50$ | 极高 | 不可测试，禁止合并 |

经验：单函数 $M \le 10$ 是多数团队的 lint 门槛。

</KnowledgeCard>

### 5.2 可维护性指数 (Maintainability Index)

$$\text{MI} = 171 - 5.2\ln V - 0.23 M - 16.2\ln L$$

其中 $V$ 为 Halstead 体积、$M$ 为圈复杂度、$L$ 为源码行数。$\text{MI} \in [0,100]$，值越高越易维护。

---

## 6. 代码实现：从违反到遵循 SOLID

```cpp
#include <iostream>
#include <memory>
#include <vector>
#include <string>
#include <cmath>

// ---- 违反 OCP/DIP 的版本：每次新增形状或存储后端都要改这个类 ----
// class AreaCalculator { double calc(...) { /* if type==CIRCLE ... */ } };

// ============ 遵循 SOLID 的重构版本 ============

// SRP + DIP：抽象「形状」，只负责面积（单一变化原因）
struct IShape {
    virtual double area() const = 0;
    virtual ~IShape() = default;
};

// OCP：新增形状 = 新增子类，无需修改计算器
struct Circle : IShape {
    double r;
    explicit Circle(double radius) : r(radius) {}
    double area() const override { return M_PI * r * r; }
};

struct Rectangle : IShape {
    double w, h;
    Rectangle(double width, double height) : w(width), h(height) {}
    double area() const override { return w * h; }
};

// SRP：面积计算器只做「累加」这一件事，依赖抽象（DIP）
class AreaCalculator {
public:
    double total(const std::vector<std::unique_ptr<IShape>>& shapes) const {
        double sum = 0.0;
        for (const auto& s : shapes) sum += s->area();   // 多态扩展
        return sum;
    }
};

int main() {
    std::vector<std::unique_ptr<IShape>> shapes;
    shapes.push_back(std::make_unique<Circle>(1.0));
    shapes.push_back(std::make_unique<Rectangle>(2.0, 3.0));

    AreaCalculator calc;
    std::cout << "total area = " << calc.total(shapes) << "\n";
    return 0;
}
```

<KnowledgeCard type="code" title="实现要点">

重构后的关键变化：`AreaCalculator::total` 不再含任何 `if (type == ...)` 分支——新增 `Triangle` 只需新增子类并加入 `shapes`，`AreaCalculator` **零修改**（OCP）；同时它只依赖 `IShape` 抽象（DIP），也因此天然满足 SRP。

</KnowledgeCard>

---

## 7. 教材化例题与解析

### 例题 1：圈复杂度计算
**题目**：下述函数包含 2 个 `if`、1 个 `for`、1 个 `&&`。求其圈复杂度，并判断是否超过 $M \le 10$ 门槛。

```cpp
int f(const std::vector<int>& v, int t) {
    int cnt = 0;
    for (int x : v) {                 // +1
        if (x > 0 && x < t) cnt++;    // if +1, && +1
        if (cnt == 100) break;        // +1
    }
    return cnt;
}
```

<details>
<summary>Check Solution</summary>

判定点：`for`(+1)、`if`(+1)、`&&`(+1)、`if`(+1) 共 4 个，因此 $M = 4 + 1 = 5$，远低于 10，风险等级为「低」，无需重构。

验证：用 $M = E - N + 2P$ 亦可。要点是 `&&`/`||` 每个短路运算符都**新增一条执行路径**，必须计入。

</details>

### 例题 2：违反 LSP 的识别
**题目**：`Bird` 有方法 `fly()`，`Penguin : Bird` 将 `fly()` 覆写为抛出异常 `CannotFlyError`。这违反了哪条原则？给出两种修复方案。

<details>
<summary>Check Solution</summary>

违反 **LSP**：`Penguin` 削弱了基类后置条件「调用 `fly()` 后处于飞行状态」，改为「抛出异常」，即 $Q' \not\subseteq Q$。

修复方案：
1. **重新抽象**：抽出 `Flyable` 接口（含 `fly()`），让会飞的鸟实现它；`Bird` 只保留 `eat/move` 等通用行为（同时满足 ISP）。
2. **改变继承关系**：若语义上「企鹅能 move 但不会飞」，则让 `Bird` 只声明 `move()`，由具体类差异化实现，避免用异常表达「不可用」。

</details>

### 例题 3：DRY 的适用边界
**题目**：模块 A 的折扣计算与模块 B 的税费计算，代码结构高度相似（都是「读配置 → 套公式 → 四舍五入」）。是否应抽公共函数？请说明判断依据。

<details>
<summary>Check Solution</summary>

**不应盲目抽取**。DRY 的对象是「知识」，而非「代码形状」。二者是**不同业务规则**（折扣规则 vs 税率规则），变更原因不同——若抽公共函数，则税率调整会波及折扣逻辑，制造「耦合的变化轴」。

正确做法：仅抽取**稳定的技术细节**（如「四舍五入工具函数」），而保留各自的业务公式。可用 Rule of Three：等第三次出现同类规则时，再评估是否上升为策略模式。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：重构胖接口
**题目**：接口 `IMachine` 含 `print()`、`scan()`、`fax()`。一个只需打印的旧式打印机被迫实现后两者。请用 ISP 重构并写出新接口。

<details>
<summary>Check Solution</summary>

拆分为三个角色接口：

```cpp
struct IPrinter { virtual void print() = 0; virtual ~IPrinter() = default; };
struct IScanner { virtual void scan() = 0;  virtual ~IScanner() = default; };
struct IFax     { virtual void fax()  = 0;  virtual ~IFax()     = default; };

// 旧式打印机只需依赖它真正实现的能力
class SimplePrinter : public IPrinter {
public:
    void print() override { /* ... */ }
};

// 多功能一体机按需组合实现多个接口
class MultiFunction : public IPrinter, public IScanner, public IFax { /* ... */ };
```

客户端按需依赖最小接口，被不相关变更波及的概率最低。

</details>

### 练习 2：判断是否违反 DIP
**题目**：`OrderService` 内部 `new MySQLOrderRepo()` 来持久化订单。这违反了什么？请给出遵循 DIP 的构造器注入版本。

<details>
<summary>Check Solution</summary>

违反 **DIP**：高层 `OrderService` 直接依赖低层细节 `MySQLOrderRepo`，无法替换存储实现，也无法在单测中注入内存假实现。

```cpp
struct IOrderRepo {
    virtual void save(const Order&) = 0;
    virtual ~IOrderRepo() = default;
};

class OrderService {
public:
    explicit OrderService(IOrderRepo& repo) : repo_(repo) {}
    void place(const Order& o) { /* 业务规则 */ repo_.save(o); }
private:
    IOrderRepo& repo_;   // 依赖抽象
};
```

测试时传入 `InMemoryOrderRepo`；生产时传入 `MySQLOrderRepo`。

</details>

### 练习 3：用度量驱动重构优先级
**题目**：三个函数：A（$M=8$，行数 30）、B（$M=45$，行数 400）、C（$M=12$，行数 80）。若只能先重构一个，选哪个？给出基于指标的理由。

<details>
<summary>Check Solution</summary>

优先重构 **B**。理由：`B` 的圈复杂度 45 远超阈值（$> 21$ 即「高」，$> 50$ 为「极高」），且行数 400 巨大，测试成本与缺陷密度都最高，维护性指数 $\text{MI} = 171 - 5.2\ln V - 0.23 M - 16.2 \ln L$ 因 $M$ 与 $L$ 双向拉低而极差。相比之下 A、C 均在可控区间。故应投入对 B 的拆分（提取函数 / 策略模式），单位投入的收益最高。

</details>
