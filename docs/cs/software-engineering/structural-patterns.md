---
title: 结构型模式 (Structural Patterns)
---

# 结构型模式

结构型模式关注如何组合类和对象以形成更大的结构。

---

## 1. 适配器模式 (Adapter)

**意图**：将一个类的接口转换成客户希望的另外一个接口。

```cpp
// 目标接口
class Target {
public:
    virtual void request() = 0;
    virtual ~Target() = default;
};

// 被适配者
class Adaptee {
public:
    void specificRequest() {
        std::cout << "Adaptee specific request\n";
    }
};

// 对象适配器
class Adapter : public Target {
    Adaptee adaptee;
public:
    void request() override {
        adaptee.specificRequest();
    }
};

// 类适配器（多重继承）
class ClassAdapter : public Target, private Adaptee {
public:
    void request() override {
        specificRequest();
    }
};

// 使用
std::unique_ptr<Target> target = std::make_unique<Adapter>();
target->request();
```

---

## 2. 装饰器模式 (Decorator)

**意图**：动态地给对象添加额外职责。

```cpp
class Component {
public:
    virtual void operation() = 0;
    virtual ~Component() = default;
};

class ConcreteComponent : public Component {
public:
    void operation() override {
        std::cout << "ConcreteComponent\n";
    }
};

class Decorator : public Component {
protected:
    std::unique_ptr<Component> component;
public:
    explicit Decorator(std::unique_ptr<Component> c)
        : component(std::move(c)) {}

    void operation() override {
        component->operation();
    }
};

class ConcreteDecoratorA : public Decorator {
public:
    explicit ConcreteDecoratorA(std::unique_ptr<Component> c)
        : Decorator(std::move(c)) {}

    void operation() override {
        std::cout << "DecoratorA before\n";
        Decorator::operation();
        std::cout << "DecoratorA after\n";
    }
};

// 使用（Java I/O风格）
auto component = std::make_unique<ConcreteComponent>();
auto decorated = std::make_unique<ConcreteDecoratorA>(
    std::move(component)
);
decorated->operation();
```

---

## 3. 代理模式 (Proxy)

**意图**：为其他对象提供一种代理以控制对这个对象的访问。

```cpp
class Subject {
public:
    virtual void request() = 0;
    virtual ~Subject() = default;
};

class RealSubject : public Subject {
public:
    void request() override {
        std::cout << "RealSubject handling request\n";
    }
};

class Proxy : public Subject {
    std::unique_ptr<RealSubject> realSubject;

    void checkAccess() {
        std::cout << "Proxy: Checking access\n";
    }

    void logAccess() {
        std::cout << "Proxy: Logging access\n";
    }

public:
    void request() override {
        checkAccess();
        if (!realSubject) {
            realSubject = std::make_unique<RealSubject>();
        }
        realSubject->request();
        logAccess();
    }
};
```

**代理类型**：
- **虚拟代理**：延迟创建开销大的对象
- **保护代理**：控制访问权限
- **远程代理**：访问远程对象
- **智能引用**：额外操作（引用计数等）

---

## 4. 外观模式 (Facade)

**意图**：为子系统中的一组接口提供一个统一的高层接口。

```cpp
// 复杂子系统
class CPU {
public:
    void freeze() { std::cout << "CPU freeze\n"; }
    void jump(long position) { std::cout << "CPU jump\n"; }
    void execute() { std::cout << "CPU execute\n"; }
};

class Memory {
public:
    void load(long position, const std::string& data) {
        std::cout << "Memory load\n";
    }
};

class HardDrive {
public:
    std::string read(long lba, int size) {
        std::cout << "HardDrive read\n";
        return "data";
    }
};

// 外观
class ComputerFacade {
    CPU cpu;
    Memory memory;
    HardDrive hardDrive;

public:
    void start() {
        cpu.freeze();
        memory.load(0, hardDrive.read(0, 1024));
        cpu.jump(0);
        cpu.execute();
    }
};

// 使用
ComputerFacade computer;
computer.start();  // 简化复杂启动流程
```

---

## 5. 桥接模式 (Bridge)

**意图**：将抽象部分与实现部分分离，使它们可以独立变化。

```cpp
// 实现接口
class Implementation {
public:
    virtual void operationImpl() = 0;
    virtual ~Implementation() = default;
};

class ConcreteImplementationA : public Implementation {
public:
    void operationImpl() override {
        std::cout << "Implementation A\n";
    }
};

class ConcreteImplementationB : public Implementation {
public:
    void operationImpl() override {
        std::cout << "Implementation B\n";
    }
};

// 抽象
class Abstraction {
protected:
    std::unique_ptr<Implementation> implementation;
public:
    explicit Abstraction(std::unique_ptr<Implementation> impl)
        : implementation(std::move(impl)) {}

    virtual void operation() {
        implementation->operationImpl();
    }
    virtual ~Abstraction() = default;
};

class ExtendedAbstraction : public Abstraction {
public:
    explicit ExtendedAbstraction(std::unique_ptr<Implementation> impl)
        : Abstraction(std::move(impl)) {}

    void operation() override {
        std::cout << "Extended ";
        implementation->operationImpl();
    }
};

// 使用
auto implA = std::make_unique<ConcreteImplementationA>();
Abstraction abstraction(std::move(implA));
abstraction.operation();
```

---

## 6. 组合模式 (Composite)

**意图**：将对象组合成树形结构以表示"部分-整体"层次结构。

```cpp
class Component {
public:
    virtual void operation() = 0;
    virtual void add(std::unique_ptr<Component>) {}
    virtual void remove(Component*) {}
    virtual ~Component() = default;
};

class Leaf : public Component {
    std::string name;
public:
    explicit Leaf(const std::string& n) : name(n) {}
    void operation() override {
        std::cout << "Leaf " << name << "\n";
    }
};

class Composite : public Component {
    std::string name;
    std::vector<std::unique_ptr<Component>> children;
public:
    explicit Composite(const std::string& n) : name(n) {}

    void add(std::unique_ptr<Component> c) override {
        children.push_back(std::move(c));
    }

    void operation() override {
        std::cout << "Composite " << name << " [\n";
        for (const auto& child : children) {
            child->operation();
        }
        std::cout << "]\n";
    }
};

// 使用
auto root = std::make_unique<Composite>("root");
root->add(std::make_unique<Leaf>("Leaf A"));
root->add(std::make_unique<Leaf>("Leaf B"));

auto branch = std::make_unique<Composite>("branch");
branch->add(std::make_unique<Leaf>("Leaf C"));
branch->add(std::make_unique<Leaf>("Leaf D"));

root->add(std::move(branch));
root->operation();
```
