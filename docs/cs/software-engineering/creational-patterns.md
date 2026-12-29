---
title: 创建型模式 (Creational Patterns)
---

# 创建型模式

创建型模式处理对象创建机制，帮助系统在合适的情况下创建合适的对象。

---

## 1. 单例模式 (Singleton)

**意图**：确保一个类只有一个实例，并提供全局访问点。

```cpp
class Singleton {
public:
    static Singleton& getInstance() {
        static Singleton instance;  // C++11起线程安全
        return instance;
    }

    // 删除拷贝构造和赋值
    Singleton(const Singleton&) = delete;
    Singleton& operator=(const Singleton&) = delete;

private:
    Singleton() = default;
    ~Singleton() = default;
};

// 使用
Singleton::getInstance().doSomething();
```

**应用场景**：配置管理器、日志系统、连接池

---

## 2. 工厂方法 (Factory Method)

**意图**：定义创建对象的接口，让子类决定实例化哪个类。

```cpp
class Product {
public:
    virtual void use() = 0;
    virtual ~Product() = default;
};

class ConcreteProductA : public Product {
public:
    void use() override { std::cout << "Using A\n"; }
};

class ConcreteProductB : public Product {
public:
    void use() override { std::cout << "Using B\n"; }
};

class Creator {
public:
    virtual std::unique_ptr<Product> factoryMethod() = 0;
    virtual ~Creator() = default;
};

class CreatorA : public Creator {
public:
    std::unique_ptr<Product> factoryMethod() override {
        return std::make_unique<ConcreteProductA>();
    }
};

class CreatorB : public Creator {
public:
    std::unique_ptr<Product> factoryMethod() override {
        return std::make_unique<ConcreteProductB>();
    }
};
```

---

## 3. 抽象工厂 (Abstract Factory)

**意图**：创建相关或依赖对象的家族，而不需明确指定具体类。

```cpp
class Button {
public:
    virtual void render() = 0;
    virtual ~Button() = default;
};

class Checkbox {
public:
    virtual void check() = 0;
    virtual ~Checkbox() = default;
};

class GUIFactory {
public:
    virtual std::unique_ptr<Button> createButton() = 0;
    virtual std::unique_ptr<Checkbox> createCheckbox() = 0;
    virtual ~GUIFactory() = default;
};

// Windows风格
class WindowsButton : public Button {
    void render() override { std::cout << "Windows Button\n"; }
};
class WindowsCheckbox : public Checkbox {
    void check() override { std::cout << "Windows Checkbox\n"; }
};
class WindowsFactory : public GUIFactory {
public:
    std::unique_ptr<Button> createButton() override {
        return std::make_unique<WindowsButton>();
    }
    std::unique_ptr<Checkbox> createCheckbox() override {
        return std::make_unique<WindowsCheckbox>();
    }
};

// Mac风格
class MacButton : public Button {
    void render() override { std::cout << "Mac Button\n"; }
};
class MacCheckbox : public Checkbox {
    void check() override { std::cout << "Mac Checkbox\n"; }
};
class MacFactory : public GUIFactory {
public:
    std::unique_ptr<Button> createButton() override {
        return std::make_unique<MacButton>();
    }
    std::unique_ptr<Checkbox> createCheckbox() override {
        return std::make_unique<MacCheckbox>();
    }
};
```

---

## 4. 建造者模式 (Builder)

**意图**：将复杂对象的构建与其表示分离。

```cpp
class Computer {
public:
    std::string cpu;
    std::string ram;
    std::string storage;

    void show() const {
        std::cout << "CPU: " << cpu << ", RAM: " << ram
                  << ", Storage: " << storage << "\n";
    }
};

class ComputerBuilder {
public:
    virtual void buildCPU() = 0;
    virtual void buildRAM() = 0;
    virtual void buildStorage() = 0;
    virtual Computer getResult() = 0;
    virtual ~ComputerBuilder() = default;
};

class GamingComputerBuilder : public ComputerBuilder {
    Computer computer;
public:
    void buildCPU() override { computer.cpu = "i9-13900K"; }
    void buildRAM() override { computer.ram = "64GB DDR5"; }
    void buildStorage() override { computer.storage = "2TB NVMe SSD"; }
    Computer getResult() override { return computer; }
};

class Director {
    ComputerBuilder& builder;
public:
    explicit Director(ComputerBuilder& b) : builder(b) {}

    void construct() {
        builder.buildCPU();
        builder.buildRAM();
        builder.buildStorage();
    }
};

// 使用
GamingComputerBuilder builder;
Director director(builder);
director.construct();
Computer pc = builder.getResult();
pc.show();
```

---

## 5. 原型模式 (Prototype)

**意图**：通过复制现有对象来创建新对象。

```cpp
class Prototype {
public:
    virtual std::unique_ptr<Prototype> clone() const = 0;
    virtual ~Prototype() = default;
};

class Document : public Prototype {
    std::string title;
    std::string content;
public:
    Document(const std::string& t, const std::string& c)
        : title(t), content(c) {}

    std::unique_ptr<Prototype> clone() const override {
        return std::make_unique<Document>(*this);
    }

    void show() const {
        std::cout << title << ": " << content << "\n";
    }
};

// 使用
Document original("Report", "Q4 Financial Data");
auto copy = std::unique_ptr<Document>(
    static_cast<Document*>(original.clone().release())
);
```
