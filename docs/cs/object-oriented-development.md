---
title: 面向对象开发教程
description: 系统讲解面向对象思想与封装、继承、多态、抽象，类与对象、接口与组合，SOLID 原则，UML 类图与时序图，常用设计模式，依赖注入与分层架构，以及坏味道识别与重构。
---

# 面向对象开发教程

> 本教程面向已经能独立编写 C++、Java 或 Python 程序的读者。学习目标有三项：准确理解封装、抽象、继承、多态四大特性与「组合优于继承」的工程含义；掌握 SOLID 原则、UML 类图与时序图，能够在设计与评审中表达和检验结构；熟悉工厂、单例、策略、观察者、装饰器、适配器六种常用模式及其取舍，并能识别代码坏味道、实施重构。内容范围从面向对象的基本概念出发，延伸到依赖注入、分层架构与重构手法。前置知识包括类与对象的基本语法、引用与指针语义，以及函数调用与接口概念。建议边读边动手实现每节的代码示例。

<KnowledgeCard type="info" title="核心定义">

**面向对象开发（Object-Oriented Development）** 是以对象为基本单位组织软件的方法：对象把**状态**（数据）与**行为**（操作）封装在一起，通过**消息**（方法调用）协作完成任务。其四大特性为：**封装**（隐藏实现细节，只暴露稳定接口）、**抽象**（提炼共性、忽略细节）、**继承**（复用与特化已有类型）、**多态**（同一接口在不同类型上有不同行为）。面向对象设计的核心判断标准是：**变化点是否被隔离**，即新增需求时能否在不修改既有稳定代码的前提下扩展。

</KnowledgeCard>

## 1. 面向对象基础

### 1.1 从过程式到对象式

过程式程序按「要做什么步骤」组织，数据与操作分离；面向对象程序按「有哪些职责、由谁负责」组织，数据与操作绑定为对象，并通过接口交互。判断是否真正面向对象，并不看是否用了 `class`，而看是否把**职责与变化**放到了正确的对象里：若一个类只是数据容器、业务逻辑全在外部函数中，本质仍是过程式写法。

### 1.2 四大特性

| 特性 | 定义 | 实现手段 | 常见误区 |
| --- | --- | --- | --- |
| 封装 | 把状态设为私有，仅通过受控方法读写 | `private`、`protected`、属性校验 | 把字段机械地加 getter/setter 却无任何约束 |
| 抽象 | 从具体实现中抽取稳定契约 | 抽象类、接口、协议 | 过早抽象，为不存在的变化预留接口 |
| 继承 | 子类复用父类结构并可特化行为 | `extends`、`:` 派生、基类 + 虚函数 | 为复用几行代码而继承，导致父类被频繁改动 |
| 多态 | 同一调用在运行期分派到不同实现 | 虚函数表、动态分派、鸭子类型 | 把多态写成 `instanceof` / `isinstance` 分支链 |

多态在编译期与运行期之间存在一次**动态分派**：C++ 通过虚函数表（vtable），Java 通过方法表，Python 通过属性查找。以 C++ 为例，调用 `base->speak()` 会先取出对象头部的 vtable 指针，再按固定偏移取函数地址，因此多态调用的额外开销是一次间接寻址；代价换来的是调用方无需知道具体类型。

### 1.3 类、对象、接口与组合

- **类**是对象的模板，**对象**是运行期的实例，二者关系类似类型与变量；**接口**只声明契约不给出实现，实现类必须满足契约，调用方只依赖接口。
- **组合**（has-a）把另一对象作为成员，通过委托复用其行为；**继承**（is-a）强调类型兼容。

**组合优于继承**的工程理由：继承把子类与父类的实现细节永久绑定，父类任何改动都可能破坏子类（脆弱基类问题），且单继承语言中继承层级会占掉唯一的扩展维度；组合只在接口层面依赖，可以在运行期替换。经验规则是：只有满足严格的 is-a 且子类完全可替代父类时才使用继承。

### 例题 1：为支付场景建模

需求：系统支持微信、支付宝、银行卡三种支付方式，后续可能新增；订单在支付成功后要通知库存、积分、短信三个模块；要求便于替换支付渠道。

<details>
<summary>Check Solution</summary>

第一步识别变化点与稳定点：支付渠道与通知对象是变化点，「下单—支付—通知」的流程是稳定点。第二步设计接口：`PaymentMethod { pay(orderId, amount) }` 作为支付渠道的稳定契约；`PaymentListener { onPaid(orderId) }` 作为通知方的观察者契约。

第三步实现与组合：`WechatPay implements PaymentMethod`、`Alipay implements PaymentMethod`、`CardPay implements PaymentMethod`；订单服务持有 `PaymentMethod` 与 `List<PaymentListener>`，支付成功后遍历通知。第四步说明取舍：使用接口 + 组合而非给 `Order` 派生 `WechatOrder`、`AlipayOrder`，因为「订单」与「支付方式」是两个正交维度，继承会导致类数量按维度相乘增长。

</details>

## 2. SOLID 原则

### 2.1 五个原则

| 原则 | 全称 | 含义 | 违反信号 | 典型手段 |
| --- | --- | --- | --- | --- |
| SRP | 单一职责原则 | 一个类只有一个引起它变化的原因 | 类名含「Manager/Util」、改动理由超过一个 | 拆分类、提取新类 |
| OCP | 开闭原则 | 对扩展开放，对修改关闭 | 新增类型要修改多处 `switch`/`if` 链 | 抽象 + 多态、策略、工厂 |
| LSP | 里氏替换原则 | 子类可替换父类且不破坏调用方 | 子类方法抛「不支持」异常、覆盖后改变语义 | 改继承为组合、拆接口 |
| ISP | 接口隔离原则 | 客户端不应依赖它不使用的方法 | 接口方法很多，实现类只用到少数 | 拆分为小接口 |
| DIP | 依赖倒置原则 | 高层模块依赖抽象而非细节 | 高层直接 `new` 具体实现、直接读数据库 | 接口 + 依赖注入 |

里氏替换可以形式化表述为：若 $S$ 是 $T$ 的子类型，则对 $T$ 的任何可观察性质 $P$，对任意 $y : S$ 都有

$$\forall x : T,\ P(x) \implies P(y)$$

即子类型不能弱化前置条件、不能强化后置条件、不能改变父类承诺的语义。经典反例是让 `Square` 继承 `Rectangle`：`Rectangle` 的约束「设置宽高相互独立」对 `Square` 不成立，导致 `area()` 结果不符合调用方预期。

### 2.2 开闭原则示例

需求：计算不同员工类型的奖金。违反 OCP 的写法如下，每新增一种员工都要修改这个函数：

```python
def bonus(employee):
    if employee.kind == "engineer": return employee.salary * 0.10
    if employee.kind == "manager":  return employee.salary * 0.20
    if employee.kind == "sales":    return employee.salary * 0.15
    raise ValueError("未知类型")
```

改进：把「按类型分支」改为「多态分派」，新增类型只需新增类，既有代码不动：

```python
from abc import ABC, abstractmethod

class Employee(ABC):
    def __init__(self, salary: float): self._salary = salary
    @abstractmethod
    def bonus(self) -> float: ...                  # 声明契约，由子类各自实现

class Engineer(Employee):
    def bonus(self) -> float: return self._salary * 0.10

class Manager(Employee):
    def bonus(self) -> float: return self._salary * 0.20
```

C++ 中的等价写法利用纯虚函数与 `override`，编译器可辅助检查签名：

```cpp
#include <memory>
#include <vector>

class Employee {
public:
    explicit Employee(double salary) : salary_(salary) {}
    virtual ~Employee() = default;
    virtual double bonus() const = 0;                       // 纯虚函数：接口 + 多态
protected:
    double salary_;
};

class Engineer : public Employee {
public:
    using Employee::Employee;
    double bonus() const override { return salary_ * 0.10; }   // 新增类型只新增类
};

double total_bonus(const std::vector<std::unique_ptr<Employee>>& staff) {
    double sum = 0.0;
    for (const auto& e : staff) sum += e->bonus();          // 稳定代码，不随类型变化
    return sum;
}
```

对象数量还体现了一个量化取舍：若系统有 $n$ 个相互正交的变化维度，第 $i$ 个维度有 $m_i$ 种实现，用「为每种组合派生一个子类」的写法需要 $\prod_{i=1}^{n} m_i$ 个类，而用「组合 + 策略」只需 $\sum_{i=1}^{n} m_i$ 个类。两个维度各 3 种实现时是 9 比 6，维度增多时差距急剧放大。

### 例题 2：找出 SOLID 违规并重构

代码如下：`ReportService` 既查询数据库、又格式化文本、又发送邮件；`send()` 中直接用 `new SmtpClient()`；某子类方法抛出 `UnsupportedOperationException`。指出违反的原则并给出重构方向。

<details>
<summary>Check Solution</summary>

- `ReportService` 同时承担数据访问、格式化、邮件发送三项职责，违反 **SRP**。重构：拆出 `ReportRepository`（取数）、`ReportFormatter`（格式化）、`MailSender`（发送），`ReportService` 只负责编排。
- `send()` 内部 `new SmtpClient()` 使高层依赖具体实现且无法替换，违反 **DIP**。重构：把 `MailSender` 定义为接口，通过构造器注入，测试时可替换为假实现。
- 子类抛 `UnsupportedOperationException` 说明子类无法履行父类契约，违反 **LSP**。重构：从父类型中拆出更小的接口（同时呼应 **ISP**），或改用组合，让该类不再继承父类型。
- 由于格式化逻辑写死在服务里，新增报表格式要改 `ReportService`，违反 **OCP**。重构后引入 `Formatter` 接口与多个实现，新增格式即新增类。

</details>

## 3. UML 类图与时序图

### 3.1 类图

类图描述系统的静态结构。一个类用三栏矩形表示：类名、属性、方法；可见性前缀为 `+` 公有、`-` 私有、`#` 保护、`~` 包内。类与类之间有六种关系：

| 关系 | 符号 | 语义 | 示例 |
| --- | --- | --- | --- |
| 依赖 | 虚线箭头 | 临时使用，如方法参数 | `OrderService` 依赖 `MailSender` |
| 关联 | 实线 | 长期持有引用 | `Order` 关联 `Customer` |
| 聚合 | 空心菱形 | 整体与部分，部分可独立存在 | `Team` 聚合 `Member` |
| 组合 | 实心菱形 | 整体与部分同生命周期 | `Order` 组合 `OrderItem` |
| 继承/泛化 | 实线三角 | is-a | `Engineer` 继承 `Employee` |
| 实现 | 虚线三角 | 实现接口 | `Alipay` 实现 `PaymentMethod` |

以订单域为例，类图可以这样描述：`Order`（属性 `orderId`、`amount`、`state`，方法 `pay()`、`cancel()`）组合多个 `OrderItem`，关联一个 `Customer`；`Order` 实现 `Payable` 接口；`OrderService` 依赖 `PaymentMethod` 与 `OrderRepository`；`PaymentMethod` 有三个实现类 `WechatPay`、`Alipay`、`CardPay`。

### 3.2 时序图

时序图描述对象之间按时间顺序的消息交互。横向排列参与者（对象或角色），向下是时间轴；实线箭头表示同步消息，虚线箭头表示返回消息，细长矩形表示**激活期**（对象正在处理），`alt`、`loop`、`opt` 表示分支、循环与可选片段。

一个「创建订单并支付」的时序图可描述为：用户向 `OrderController` 发送 `提交订单`，控制器调用 `OrderService.create()`，服务调用 `OrderRepository.save()` 并返回订单号，随后调用 `PaymentMethod.pay()`，支付返回成功后向各 `PaymentListener` 发送 `onPaid()`；`alt` 片段中支付失败则调用 `Order.cancel()` 并返回错误码。

### 例题 3：补全时序图消息序列

场景：下单时需先校验库存，再扣减库存，然后创建订单并支付。请写出参与者与消息顺序（含返回消息），并指出哪些调用适合异步。

<details>
<summary>Check Solution</summary>

参与者：`Client`、`OrderController`、`InventoryService`、`OrderRepository`、`PaymentMethod`、`EventBus`。

消息序列（同步部分）：`Client -> OrderController: createOrder(req)`；`OrderController -> InventoryService: check(sku, qty)` 返回 `available`；`OrderController -> InventoryService: deduct(sku, qty)` 返回 `success`；`OrderController -> OrderRepository: save(order)` 返回 `orderId`；`OrderController -> PaymentMethod: pay(orderId, amount)` 返回 `success`；`OrderController --> Client: orderId`。

异步部分：支付成功后的库存流水、积分、短信通知通过 `EventBus` 发布领域事件 `OrderPaid`，由监听者异步消费，避免主流程被非关键路径拖慢。时序图中这几条消息画为开放箭头（异步消息），并用 `opt` 包裹失败分支：`pay` 返回失败时调用 `OrderRepository.cancel(orderId)` 并释放已扣库存。

</details>

## 4. 设计模式

### 4.1 分类

| 类别 | 关注点 | 常用模式 | 一句话记忆 |
| --- | --- | --- | --- |
| 创建型 | 对象如何创建 | 工厂方法、抽象工厂、单例、建造者、原型 | 把「new 什么」与「用在哪」解耦 |
| 结构型 | 对象如何组合 | 适配器、装饰器、代理、组合、外观、桥接、享元 | 用组合改变能力或接口形状 |
| 行为型 | 对象如何协作与分配职责 | 策略、观察者、模板方法、命令、状态、责任链、迭代器 | 把变化的行为封装成对象 |

### 4.2 工厂方法

工厂方法把对象创建延迟到子类，调用方只依赖抽象产品。简单工厂用一个函数集中创建，适合分支少且稳定的场景；工厂方法则通过多态把「新增产品」变成「新增工厂子类」。

```python
class PaymentMethod:                               # 抽象产品
    def pay(self, amount: float) -> bool: ...

class WechatPay(PaymentMethod):
    def pay(self, amount: float) -> bool:
        print(f"微信支付 {amount} 元"); return True

class Alipay(PaymentMethod):
    def pay(self, amount: float) -> bool:
        print(f"支付宝支付 {amount} 元"); return True

def payment_factory(kind: str) -> PaymentMethod:    # 简单工厂：新增方式只需注册一行
    registry = {"wechat": WechatPay, "alipay": Alipay}
    if kind not in registry: raise ValueError(f"不支持的支付方式: {kind}")
    return registry[kind]()
```

`registry` 字典把「新增支付方式」变成「注册一行」，同时天然满足开闭原则。

### 4.3 单例

单例保证一个类只有一个实例并提供全局访问点。Python 模块天然是单例，也可用 `__new__` 实现；Java 推荐用静态内部类或枚举实现，避免双重检查锁定的内存可见性陷阱：

```java
public final class ConfigHolder {
    private static volatile ConfigHolder instance;
    private ConfigHolder() {}

    public static ConfigHolder getInstance() {
        if (instance == null) {
            synchronized (ConfigHolder.class) {
                if (instance == null) instance = new ConfigHolder();
            }
        }
        return instance;
    }
}
```

单例的代价是隐藏依赖、难以测试与并发初始化复杂。工程上更推荐把「唯一实例」交给容器管理（Spring 的默认作用域、Python 的依赖注入），让业务类保持普通类，仅由框架保证实例唯一。

### 4.4 策略、观察者、装饰器、适配器

- **策略**：把可替换算法封装为接口，运行期注入；工厂关心「创建」，策略关心「行为替换」。
- **观察者**：主题维护观察者列表，状态变化时广播，实现发布-订阅式解耦。
- **装饰器**：在不修改原类的前提下，持有同接口对象并包装其返回值来叠加职责，比继承更灵活（可任意顺序叠加）；**适配器**则转换不兼容的接口，把旧系统或第三方库的 API 适配为目标接口。

```python
class Subject:                                # 观察者：主题，维护监听者列表
    def __init__(self) -> None: self._listeners = []
    def attach(self, listener) -> None: self._listeners.append(listener)
    def notify(self, event: str) -> None:
        for listener in self._listeners: listener.on_event(event)

class Discount:                               # 策略：折扣算法
    def apply(self, price: float) -> float: ...

class FullReduction(Discount):
    def apply(self, price: float) -> float: return price - 10 if price >= 100 else price

class PercentOff(Discount):
    def apply(self, price: float) -> float: return price * 0.9

class OrderService:
    def __init__(self, discount: Discount, subject: Subject) -> None:
        self.discount, self.subject = discount, subject          # 依赖注入
    def checkout(self, price: float) -> float:
        final = self.discount.apply(price)
        self.subject.notify(f"订单完成，实付 {final}")
        return final

class Notifier:                               # 观察者：监听者
    def on_event(self, event: str) -> None: print(f"[通知] {event}")

subject = Subject()
subject.attach(Notifier())
print(OrderService(PercentOff(), subject).checkout(200))    # 180.0，并打印通知
```

```java
// 装饰器与适配器：同接口包装 + 接口转换
public interface DataSource { String read(); }

public class EncryptedSource implements DataSource {          // 装饰器：包装同接口对象
    private final DataSource inner;
    public EncryptedSource(DataSource inner) { this.inner = inner; }
    public String read() { return "解密(" + inner.read() + ")"; }
}

public class LegacyAdapter implements DataSource {            // 适配器：转换旧接口
    private final LegacyReader legacy;
    public LegacyAdapter(LegacyReader legacy) { this.legacy = legacy; }
    public String read() { return legacy.fetchOldFormat(); }
}
```

### 例题 4：为报表导出选择模式

系统需要支持导出 CSV 与 PDF 两种格式，未来还会增加；导出前可能附加压缩与加密；旧系统的导出组件只提供 `exportOld(byte[])` 式接口。请为这三点各选择合适模式并说明理由。

<details>
<summary>Check Solution</summary>

- 「支持 CSV 与 PDF 且未来增加」是算法/输出格式的变化，选择**策略**：定义 `Exporter` 接口与 `CsvExporter`、`PdfExporter` 实现，由配置或工厂注入，符合开闭原则。若创建过程也需按配置决定，可在外层再用**工厂**。
- 「导出前可能附加压缩与加密」是对同一导出的可选叠加增强，选择**装饰器**：`CompressExporter` 与 `EncryptExporter` 都实现 `Exporter` 并包装同类对象，可任意组合、任意顺序，且不产生「压缩加密 PDF」等类爆炸。
- 「旧系统组件接口不兼容」选择**适配器**：编写 `LegacyExporterAdapter implements Exporter`，在其内部调用 `exportOld`，业务代码无需感知旧接口。组合后的调用链为 `Adapter -> Encrypt -> Compress -> Pdf`，每步只依赖 `Exporter` 接口，新增能力只需新增装饰器类。

</details>

## 5. 依赖注入与分层架构

### 5.1 依赖注入与反转控制

**反转控制（IoC）** 指对象的创建与依赖装配由外部容器负责，而不是由对象自己 `new`；**依赖注入（DI）** 是实现 IoC 的手段，常见形式有构造器注入、方法注入与字段注入，其中构造器注入最推荐，因为依赖关系显式且不可为空。

```python
from typing import Protocol

class UserRepository(Protocol):              # 抽象：高层只依赖它
    def find(self, uid: int) -> dict: ...

class DbUserRepository:                      # 细节实现：可替换
    def find(self, uid: int) -> dict: return {"id": uid, "name": "alice"}

class UserService:
    def __init__(self, repo: UserRepository) -> None:
        self._repo = repo                    # 构造器注入，而不是自己 new DbUserRepository()
    def display(self, uid: int) -> str: return self._repo.find(uid)["name"]

class FakeRepo:                              # 测试替身：无需真实数据库
    def find(self, uid: int) -> dict: return {"id": uid, "name": "fake"}

print(UserService(FakeRepo()).display(1))    # 输出 fake
```

依赖方向遵循**依赖倒置原则**：高层策略（`UserService`）与低层细节（`DbUserRepository`）都依赖抽象（`UserRepository`），依赖箭头只指向更稳定的抽象，而非指向易变的具体实现。

### 5.2 分层架构

典型四层结构与职责边界：

| 层次 | 职责 | 可以依赖 | 不应包含 |
| --- | --- | --- | --- |
| 接口层 Controller | 接收请求、参数校验、格式转换 | 应用服务接口 | 业务规则、SQL |
| 应用层 Service | 用例编排、事务边界、权限校验 | 领域对象、仓储接口 | 具体存储细节、HTTP 细节 |
| 领域层 Domain | 实体、值对象、领域规则 | 无外部依赖 | 框架、数据库、IO |
| 基础设施层 Infrastructure | 仓储实现、消息、缓存、外部接口 | 领域接口定义 | 业务判断 |

规则的实质是**依赖只能向内**：领域层不依赖框架与数据库，因此可以脱离运行环境被单元测试；基础设施通过实现领域层声明的接口向内提供能力。六边形架构与整洁架构都是这一原则的进一步细化，把 IO 全部推到最外层。至于对象图的装配方式，常见三种：**手工装配**在启动脚本中显式创建并连接对象，透明、适合中小项目；**容器装配**由 Spring、Dagger、Guice 等按配置自动创建，减少样板但增加隐式行为；**服务定位器**（全局注册表查对象）会让依赖不可见，通常不推荐。

## 6. 坏味道与重构

### 6.1 常见坏味道

| 坏味道 | 表现 | 主要影响 |
| --- | --- | --- |
| 过长函数 | 单个方法几十上百行、多层嵌套 | 难读、难测、难复用 |
| 过大类 | 一个类承担过多职责、字段众多 | 违反 SRP，改动互相牵连 |
| 发散式变化 | 一个类因多种原因被修改 | 耦合混乱 |
| 霰弹式修改 | 一个小改动要改十几个文件 | 变更成本高 |
| 依恋情结 | 方法频繁访问其他类的数据 | 职责放错位置 |
| 基本类型偏执 | 用字符串表示金额、状态 | 缺少约束，易出错 |
| 重复代码 | 同一逻辑多处复制 | 修改不同步 |
| 夸夸其谈通用性 | 预留大量用不到的抽象 | 复杂度虚高 |

### 6.2 重构手法

重构是**在不改变外部行为的前提下改善内部结构**，因此必须以测试为安全网，小步、可回滚。常用手法：**提炼函数**（Extract Method，把一段可命名的逻辑抽成函数）、**提炼类**（Extract Class，拆过大类）、**内联函数/内联变量**（消除过度间接）、**以多态取代条件表达式**（Replace Conditional with Polymorphism）、**以对象取代基本类型**（Value Object）、**搬移字段/函数**（Move Field/Method）、**引入参数对象**（Introduce Parameter Object）、**以组合取代继承**、**重命名**。重构与性能优化的区别在目标：前者改结构，后者改资源消耗，二者都不改变可观察行为；而「重写」允许改变行为与结构，风险最高，应避免在缺乏测试时进行。

### 例题 5：重构一段计算代码

```python
def calc(user, items):
    total = 0
    for it in items:
        total += it["price"] * it["qty"]
    if user["vip"] == "gold": total = total * 0.9
    elif user["vip"] == "silver": total = total * 0.95
    if total > 300: total = total - 30
    return round(total, 2)
```

指出坏味道并给出重构后的结构。

<details>
<summary>Check Solution</summary>

坏味道：函数名 `calc` 表意不明，且同时做金额累加、会员折扣、满减三类计算（**过长函数 + 过长职责**）；用字典 + 字符串表示商品与会员等级（**基本类型偏执**）；`elif` 分支按等级判断折扣（**条件表达式**，新增等级必须改函数）。

重构：引入 `Money` 或 `Item`、`User` 值对象；把三类规则拆成独立函数，折扣用策略替换分支：

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Item:
    price: float
    qty: int
    def subtotal(self) -> float: return self.price * self.qty

DISCOUNTS = {"gold": 0.9, "silver": 0.95, "normal": 1.0}

def order_total(items, vip_level: str) -> float:
    total = sum(it.subtotal() for it in items) * DISCOUNTS.get(vip_level, 1.0)
    return round(total - 30 if total > 300 else total, 2)
```

新增会员等级只需在 `DISCOUNTS` 中加一行，无需修改函数逻辑；`Item.subtotal()` 与 `order_total()` 均可独立单元测试；`dataclass(frozen=True)` 保证值对象不可变。

</details>

## 7. 综合练习

### 练习

1. 用一句话区分「抽象类」与「接口」，并说明各自适用场景。
2. 说明为什么「正方形继承矩形」违反里氏替换原则，给出两种修正方案。
3. 为「日志记录器需要支持输出到控制台、文件，并可叠加时间戳前缀与脱敏处理」选择模式并画出类结构描述。
4. 写出一个构造器注入的 `OrderService` 示例（Python 或 Java），并说明如何用测试替身验证其行为。

<details>
<summary>Check Solution</summary>

1. 抽象类描述 is-a 关系并可携带共享实现，用于同一族类型共享状态与骨架流程（模板方法）；接口描述 can-do 契约且允许多实现，用于解耦调用方与实现方、支持替换。优先面向接口编程，只有当确实需要复用实现时才使用抽象类。

2. `Rectangle` 的契约包含「宽高独立可变」，而 `Square` 无法同时满足该契约，替换后 `setWidth` 会改变高度，导致调用方计算出的面积与预期不符。修正方案一：不建立继承关系，二者分别实现 `Shape` 接口并提供 `area()`；修正方案二：改为不可变值对象，`Rectangle` 与 `Square` 都实现只读的 `Shape`，不暴露独立的 `setWidth`/`setHeight`。

3. 基础接口 `Logger`（方法 `log(msg)`）；`ConsoleLogger`、`FileLogger` 为具体组件；`TimestampLogger`、`MaskLogger` 为装饰器，均实现 `Logger` 并包装一个 `Logger`，在 `log` 中加工消息后委托内层。输出目标的变化用策略/具体实现，前缀与脱敏的叠加用装饰器，可任意组合。

4. 示例：

```python
class PaymentGateway:                    # 接口
    def charge(self, order_id: str, amount: float) -> bool: ...

class OrderService:
    def __init__(self, gateway: PaymentGateway, repo) -> None:
        self._gateway, self._repo = gateway, repo
    def place(self, order_id: str, amount: float) -> str:
        if not self._gateway.charge(order_id, amount): return "failed"
        self._repo.save(order_id)
        return "paid"

class StubGateway(PaymentGateway):       # 测试替身：记录调用并固定返回 True
    def __init__(self) -> None: self.calls = []
    def charge(self, order_id, amount) -> bool:
        self.calls.append((order_id, amount)); return True
```

测试时注入 `StubGateway` 与内存仓储，断言 `place` 返回 `paid` 且 `calls` 中恰好记录一次正确金额的扣款，从而不访问真实支付渠道即可验证服务逻辑。

</details>

5. 一个报表系统需要为同一份数据提供 PDF 与 HTML 两种导出格式，且未来可能新增 CSV。选择合适的设计模式并说明理由与类结构。
6. 代码中存在「同一个约 300 行的函数被复制了三份，只在几处常量上不同」。识别坏味道并给出可验证的重构步骤。

<details>
<summary>Check Solution</summary>

5. 适用**策略模式**：定义导出接口 `Exporter`（方法 `export(report)`），`PdfExporter` 与 `HtmlExporter` 分别实现；`ReportGenerator` 持有一个 `Exporter` 并通过构造注入。新增 CSV 只需新增 `CsvExporter` 类，不修改既有代码，符合开闭原则。若导出过程中还需按不同算法处理数据，可再叠加**模板方法**：在基类定义「解析数据 → 渲染 → 输出」的骨架，由子类只实现渲染细节，避免每个导出器重复骨架代码。

6. 这是「重复代码」与「长函数」两个坏味道的组合。重构步骤：① 提取公共逻辑为单一函数 `process(data, threshold, factor)`，把三处不同的常量作为参数传入；② 消除函数内的长注释与魔法数字，提取具名常量与小函数；③ **重构前**先把当前三份函数的输出固化为测试（特征测试），锁定既有行为；④ 三处调用点改为调用新函数，逐一删除两份重复实现，每步运行测试确认行为不变。核心原则是小步走、每步可验证，避免一次性大改引入回归，这正是《重构》所强调的「测试是重构的安全网」。

</details>
