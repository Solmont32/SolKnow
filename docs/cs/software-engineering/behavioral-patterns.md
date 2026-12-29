---
title: 行为型模式 (Behavioral Patterns)
---

# 行为型模式

行为型模式关注对象之间的通信和职责分配。

---

## 1. 观察者模式 (Observer)

**意图**：定义对象间的一对多依赖，当一个对象状态改变时，所有依赖者自动更新。

```cpp
class Observer {
public:
    virtual void update(const std::string& message) = 0;
    virtual ~Observer() = default;
};

class Subject {
    std::vector<Observer*> observers;
    std::string state;

public:
    void attach(Observer* observer) {
        observers.push_back(observer);
    }

    void detach(Observer* observer) {
        observers.erase(
            std::remove(observers.begin(), observers.end(), observer),
            observers.end()
        );
    }

    void notify() {
        for (auto* observer : observers) {
            observer->update(state);
        }
    }

    void setState(const std::string& s) {
        state = s;
        notify();
    }
};

class ConcreteObserver : public Observer {
    std::string name;
public:
    explicit ConcreteObserver(const std::string& n) : name(n) {}

    void update(const std::string& message) override {
        std::cout << name << " received: " << message << "\n";
    }
};

// 使用
Subject subject;
ConcreteObserver observer1("Observer1");
ConcreteObserver observer2("Observer2");

subject.attach(&observer1);
subject.attach(&observer2);
subject.setState("Hello Observers!");
```

---

## 2. 策略模式 (Strategy)

**意图**：定义算法族，分别封装起来，让它们可以互相替换。

```cpp
class Strategy {
public:
    virtual int doOperation(int num1, int num2) = 0;
    virtual ~Strategy() = default;
};

class AddStrategy : public Strategy {
public:
    int doOperation(int num1, int num2) override {
        return num1 + num2;
    }
};

class SubtractStrategy : public Strategy {
public:
    int doOperation(int num1, int num2) override {
        return num1 - num2;
    }
};

class MultiplyStrategy : public Strategy {
public:
    int doOperation(int num1, int num2) override {
        return num1 * num2;
    }
};

class Context {
    std::unique_ptr<Strategy> strategy;

public:
    void setStrategy(std::unique_ptr<Strategy> s) {
        strategy = std::move(s);
    }

    int executeStrategy(int a, int b) {
        return strategy->doOperation(a, b);
    }
};

// 使用
Context context;
context.setStrategy(std::make_unique<AddStrategy>());
std::cout << "10 + 5 = " << context.executeStrategy(10, 5) << "\n";

context.setStrategy(std::make_unique<SubtractStrategy>());
std::cout << "10 - 5 = " << context.executeStrategy(10, 5) << "\n";
```

---

## 3. 命令模式 (Command)

**意图**：将请求封装成对象，参数化客户端，支持撤销操作。

```cpp
class Command {
public:
    virtual void execute() = 0;
    virtual void undo() = 0;
    virtual ~Command() = default;
};

class Light {
public:
    void on() { std::cout << "Light is on\n"; }
    void off() { std::cout << "Light is off\n"; }
};

class LightOnCommand : public Command {
    Light& light;
public:
    explicit LightOnCommand(Light& l) : light(l) {}
    void execute() override { light.on(); }
    void undo() override { light.off(); }
};

class LightOffCommand : public Command {
    Light& light;
public:
    explicit LightOffCommand(Light& l) : light(l) {}
    void execute() override { light.off(); }
    void undo() override { light.on(); }
};

class RemoteControl {
    std::unique_ptr<Command> command;
    std::vector<std::unique_ptr<Command>> history;

public:
    void setCommand(std::unique_ptr<Command> cmd) {
        command = std::move(cmd);
    }

    void pressButton() {
        if (command) {
            command->execute();
            history.push_back(std::move(command));
        }
    }

    void pressUndo() {
        if (!history.empty()) {
            history.back()->undo();
            history.pop_back();
        }
    }
};
```

---

## 4. 迭代器模式 (Iterator)

**意图**：提供一种顺序访问聚合对象元素的方法，而不暴露其内部表示。

```cpp
template<typename T>
class Iterator {
public:
    virtual bool hasNext() = 0;
    virtual T next() = 0;
    virtual ~Iterator() = default;
};

template<typename T>
class Iterable {
public:
    virtual std::unique_ptr<Iterator<T>> createIterator() = 0;
    virtual ~Iterable() = default;
};

template<typename T>
class ConcreteCollection : public Iterable<T> {
    std::vector<T> items;

    class ConcreteIterator : public Iterator<T> {
        const std::vector<T>& data;
        size_t position = 0;
    public:
        explicit ConcreteIterator(const std::vector<T>& d) : data(d) {}
        bool hasNext() override { return position < data.size(); }
        T next() override { return data[position++]; }
    };

public:
    void add(T item) { items.push_back(item); }

    std::unique_ptr<Iterator<T>> createIterator() override {
        return std::make_unique<ConcreteIterator>(items);
    }
};

// C++标准方式
// 直接实现 begin()/end() 支持范围for循环
```

---

## 5. 模板方法模式 (Template Method)

**意图**：定义算法骨架，将某些步骤延迟到子类。

```cpp
class DataMiner {
public:
    // 模板方法
    void mine(const std::string& path) {
        auto file = openFile(path);
        auto rawData = extractData(file);
        auto data = parseData(rawData);
        auto analysis = analyzeData(data);
        sendReport(analysis);
        closeFile(file);
    }

    virtual ~DataMiner() = default;

protected:
    virtual std::string openFile(const std::string& path) = 0;
    virtual void closeFile(const std::string& file) = 0;
    virtual std::string extractData(const std::string& file) = 0;

    // 默认实现（钩子）
    virtual std::string parseData(const std::string& data) {
        return data;  // 默认不处理
    }

    virtual std::string analyzeData(const std::string& data) {
        return "Analysis of: " + data;
    }

    void sendReport(const std::string& report) {
        std::cout << "Sending: " << report << "\n";
    }
};

class PDFDataMiner : public DataMiner {
protected:
    std::string openFile(const std::string& path) override {
        std::cout << "Opening PDF: " << path << "\n";
        return "pdf_handle";
    }

    void closeFile(const std::string& file) override {
        std::cout << "Closing PDF\n";
    }

    std::string extractData(const std::string& file) override {
        return "PDF raw data";
    }
};
```

---

## 6. 其他重要模式

### 状态模式 (State)

```cpp
class State {
public:
    virtual void handle() = 0;
    virtual ~State() = default;
};

class Context {
    std::unique_ptr<State> state;
public:
    void setState(std::unique_ptr<State> s) {
        state = std::move(s);
    }
    void request() { state->handle(); }
};
```

### 责任链模式 (Chain of Responsibility)

```cpp
class Handler {
protected:
    std::unique_ptr<Handler> next;
public:
    void setNext(std::unique_ptr<Handler> n) { next = std::move(n); }
    virtual void handleRequest(int request) {
        if (next) next->handleRequest(request);
    }
    virtual ~Handler() = default;
};
```
