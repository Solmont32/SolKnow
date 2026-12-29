---
title: 异常处理 (Exception Handling)
---

# 异常处理

C++异常处理机制提供了一种结构化的错误处理方式，使错误处理代码与正常逻辑分离。

---

## 1. 基本语法

### 1.1 try-catch-throw

```cpp
try {
    // 可能抛出异常的代码
    if (error_condition) {
        throw MyException("Error message");
    }
} catch (const MyException& e) {
    // 处理特定异常
    std::cerr << e.what() << std::endl;
} catch (const std::exception& e) {
    // 处理标准异常
    std::cerr << "Standard exception: " << e.what() << std::endl;
} catch (...) {
    // 捕获所有异常
    std::cerr << "Unknown exception" << std::endl;
}
```

### 1.2 标准异常类

```cpp
#include <stdexcept>

std::exception              // 基类
├── std::logic_error        // 逻辑错误（可预先检测）
│   ├── std::invalid_argument
│   ├── std::domain_error
│   ├── std::length_error
│   └── std::out_of_range
├── std::runtime_error      // 运行时错误
│   ├── std::overflow_error
│   ├── std::underflow_error
│   └── std::range_error
├── std::bad_alloc          // 内存分配失败
├── std::bad_cast           // 动态转换失败
├── std::bad_typeid         // typeid空指针
└── std::bad_exception      // 意外异常
```

---

## 2. 自定义异常

```cpp
class MyException : public std::exception {
    std::string message;
public:
    explicit MyException(const std::string& msg) : message(msg) {}

    const char* what() const noexcept override {
        return message.c_str();
    }
};

// 使用
void riskyFunction() {
    if (somethingWrong) {
        throw MyException("Something went wrong!");
    }
}
```

---

## 3. 异常安全

### 3.1 异常安全级别

| 级别 | 保证 |
|------|------|
| **基本保证** | 异常发生后对象处于有效状态 |
| **强保证** | 异常发生后对象状态不变（提交或回滚）|
| **不抛保证** | 承诺不抛出异常 |

### 3.2 RAII与异常安全

```cpp
// 异常安全的资源管理
class FileHandler {
    FILE* file;
public:
    explicit FileHandler(const char* path)
        : file(fopen(path, "r")) {
        if (!file) throw std::runtime_error("Failed to open file");
    }

    ~FileHandler() {
        if (file) fclose(file);
    }

    // 禁止拷贝
    FileHandler(const FileHandler&) = delete;
    FileHandler& operator=(const FileHandler&) = delete;

    // 允许移动
    FileHandler(FileHandler&& other) noexcept
        : file(other.file) {
        other.file = nullptr;
    }
};

// 使用 - 即使发生异常，析构函数也会正确关闭文件
void processFile() {
    FileHandler fh("data.txt");
    // 可能抛出异常的操作
    throw std::runtime_error("Error during processing");
}  // fh在这里被正确析构
```

### 3.3 noexcept

```cpp
// 承诺不抛出异常
void safeFunction() noexcept {
    // 如果这里抛出异常，程序会terminate()
}

// 条件noexcept
template<typename T>
void func() noexcept(std::is_nothrow_copy_constructible_v<T>) {
    T t;
}

// 移动操作应标记为noexcept
std::vector<MyClass> v;
v.push_back(MyClass());  // 如果移动构造是noexcept，vector会高效扩容
```

---

## 4. 异常处理最佳实践

### 4.1 捕获方式

```cpp
// 按引用捕获（推荐）
try {
    // ...
} catch (const std::exception& e) {
    // 可以访问多态行为
    std::cerr << e.what() << std::endl;
}

// 避免按值捕获（会切片）
} catch (std::exception e) {  // 不推荐！
    // 派生类信息丢失
}

// 避免捕获指针（除非throw的是指针）
} catch (MyException* e) {  // 避免！
    // 需要手动管理内存
}
```

### 4.2 异常规格（C++11已弃用）

```cpp
// 旧的异常规格（不要使用）
void oldFunc() throw(MyException);  // 已弃用

// C++11替代方案
void newFunc() noexcept;            // 承诺不抛异常
```

### 4.3 嵌套异常

```cpp
#include <exception>

void process() {
    try {
        // 可能抛出异常
    } catch (const std::exception& e) {
        std::throw_with_nested(std::runtime_error("process failed"));
    }
}

// 打印嵌套异常
void printException(const std::exception& e, int level = 0) {
    std::cerr << std::string(level, ' ') << e.what() << '\n';
    try {
        std::rethrow_if_nested(e);
    } catch (const std::exception& nested) {
        printException(nested, level + 1);
    }
}
```

---

## 5. 综合示例

```cpp
// 异常安全的栈操作
template<typename T>
class Stack {
    std::vector<T> data;
public:
    void push(const T& value) {
        data.push_back(value);  // 如果抛出，数据保持不变
    }

    void push(T&& value) {
        data.push_back(std::move(value));
    }

    T pop() {
        if (data.empty()) {
            throw std::out_of_range("Stack is empty");
        }
        T value = std::move(data.back());
        data.pop_back();
        return value;
    }

    const T& top() const {
        if (data.empty()) {
            throw std::out_of_range("Stack is empty");
        }
        return data.back();
    }

    bool empty() const noexcept {
        return data.empty();
    }
};
```
