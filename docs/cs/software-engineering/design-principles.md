---
title: 设计原则与SOLID (Design Principles)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Layers, Box, GitBranch, Shield, Zap, Puzzle } from 'lucide-react';

# 设计原则与SOLID

良好的软件设计原则帮助我们构建可维护、可扩展的系统。SOLID是面向对象设计的五大基本原则。

---

## SOLID原则

### 1. S - 单一职责原则 (Single Responsibility Principle)

> **一个类应该只有一个引起变化的原因。**

**反例**：
```cpp
class Employee {
    // 计算工资
    double calculatePay() { ... }
    // 保存到数据库
    void save() { ... }
    // 生成报表
    void generateReport() { ... }
};
```

**正例**：
```cpp
class Employee {
    // 只包含员工数据
    string name;
    double salary;
};

class PayrollCalculator {
    double calculatePay(const Employee& emp) { ... }
};

class EmployeeRepository {
    void save(const Employee& emp) { ... }
};

class ReportGenerator {
    void generate(const Employee& emp) { ... }
};
```

---

### 2. O - 开闭原则 (Open/Closed Principle)

> **对扩展开放，对修改关闭。**

**反例**：
```cpp
class AreaCalculator {
public:
    double calculate(const vector<Rectangle*>& rects) {
        double area = 0;
        for (auto* r : rects) {
            area += r->width * r->height;
        }
        return area;
    }
    // 如果要支持圆形，必须修改这个类！
};
```

**正例**：
```cpp
class Shape {
public:
    virtual double area() const = 0;
    virtual ~Shape() = default;
};

class Rectangle : public Shape {
    double width, height;
public:
    double area() const override { return width * height; }
};

class Circle : public Shape {
    double radius;
public:
    double area() const override { return M_PI * radius * radius; }
};

// 无需修改即可支持新形状
class AreaCalculator {
public:
    double calculate(const vector<unique_ptr<Shape>>& shapes) {
        double total = 0;
        for (const auto& s : shapes) {
            total += s->area();
        }
        return total;
    }
};
```

---

### 3. L - 里氏替换原则 (Liskov Substitution Principle)

> **子类型必须能够替换其基类型。**

**反例**：
```cpp
class Rectangle {
protected:
    double width, height;
public:
    virtual void setWidth(double w) { width = w; }
    virtual void setHeight(double h) { height = h; }
    double area() { return width * height; }
};

class Square : public Rectangle {
public:
    void setWidth(double w) override {
        width = height = w;  // 违反LSP！
    }
    void setHeight(double h) override {
        width = height = h;  // 违反LSP！
    }
};

// 使用时出现问题
void process(Rectangle& r) {
    r.setWidth(5);
    r.setHeight(4);
    assert(r.area() == 20);  // Square会失败！
}
```

**正例**：
```cpp
// Square和Rectangle应该是独立的，或用组合而非继承
class Shape {
public:
    virtual double area() const = 0;
};

class Rectangle : public Shape {
    double width, height;
public:
    Rectangle(double w, double h) : width(w), height(h) {}
    double area() const override { return width * height; }
};

class Square : public Shape {
    double side;
public:
    Square(double s) : side(s) {}
    double area() const override { return side * side; }
};
```

---

### 4. I - 接口隔离原则 (Interface Segregation Principle)

> **客户端不应依赖它们不用的方法。**

**反例**：
```cpp
class IWorker {
public:
    virtual void work() = 0;
    virtual void eat() = 0;  // 机器人不需要吃！
};

class Human : public IWorker { /* ... */ };
class Robot : public IWorker {
    void eat() override { /* 空实现或抛异常 */ }  // 被迫实现不需要的方法
};
```

**正例**：
```cpp
class IWorkable {
public:
    virtual void work() = 0;
    virtual ~IWorkable() = default;
};

class IFeedable {
public:
    virtual void eat() = 0;
    virtual ~IFeedable() = default;
};

class Human : public IWorkable, public IFeedable {
    void work() override { /* ... */ }
    void eat() override { /* ... */ }
};

class Robot : public IWorkable {
    void work() override { /* ... */ }
};
```

---

### 5. D - 依赖倒置原则 (Dependency Inversion Principle)

> **高层模块不应依赖低层模块，两者都应依赖抽象。**

**反例**：
```cpp
class MySQLDatabase {
public:
    void connect() { /* ... */ }
    void query(const string& sql) { /* ... */ }
};

class UserService {
    MySQLDatabase db;  // 直接依赖具体实现
public:
    void getUser(int id) {
        db.connect();
        db.query("SELECT * FROM users WHERE id=" + to_string(id));
    }
};
```

**正例**：
```cpp
class IDatabase {
public:
    virtual void connect() = 0;
    virtual void query(const string& sql) = 0;
    virtual ~IDatabase() = default;
};

class MySQLDatabase : public IDatabase {
    void connect() override { /* ... */ }
    void query(const string& sql) override { /* ... */ }
};

class PostgreSQLDatabase : public IDatabase {
    void connect() override { /* ... */ }
    void query(const string& sql) override { /* ... */ }
};

class UserService {
    IDatabase& db;  // 依赖抽象
public:
    explicit UserService(IDatabase& database) : db(database) {}
    void getUser(int id) {
        db.connect();
        db.query("SELECT * FROM users WHERE id=" + to_string(id));
    }
};

// 使用
MySQLDatabase mysql;
UserService service(mysql);
```

---

## 其他重要原则

### DRY (Don't Repeat Yourself)

避免代码重复，将重复逻辑提取为函数或类。

### KISS (Keep It Simple, Stupid)

保持简单，避免过度设计。

### YAGNI (You Ain't Gonna Need It)

不要为未来可能不需要的功能编写代码。

### 迪米特法则 (Law of Demeter)

> **只与你直接的朋友通信。**

```cpp
// 违反：了解太多内部结构
obj.getA().getB().doSomething();

// 更好：封装细节
obj.doSomething();
```

---

## 综合对比

| 原则 | 核心思想 | 解决的问题 |
|------|----------|------------|
| SRP | 单一职责 | 类过于复杂 |
| OCP | 扩展开放 | 修改影响大 |
| LSP | 可替换性 | 继承误用 |
| ISP | 接口细分 | 胖接口 |
| DIP | 依赖抽象 | 耦合严重 |
