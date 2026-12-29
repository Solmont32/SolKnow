---
title: 模板与泛型编程 (Templates)
---

# 模板与泛型编程

模板是C++泛型编程的基础，允许编写与类型无关的代码。

---

## 1. 函数模板

### 1.1 基本语法

```cpp
template<typename T>
T max(T a, T b) {
    return (a > b) ? a : b;
}

// 使用
int i = max(3, 5);           // 隐式推导
float f = max<float>(3, 5);  // 显式指定
```

### 1.2 多模板参数

```cpp
template<typename T, typename U>
auto add(T a, U b) -> decltype(a + b) {
    return a + b;
}

// C++14起可简化为
template<typename T, typename U>
auto add(T a, U b) {
    return a + b;
}
```

### 1.3 非类型模板参数

```cpp
template<typename T, int Size>
class Array {
    T data[Size];
public:
    T& operator[](int i) { return data[i]; }
    int size() const { return Size; }
};

Array<int, 100> arr;  // Size在编译期确定
```

---

## 2. 类模板

### 2.1 基本类模板

```cpp
template<typename T>
class Stack {
    std::vector<T> data;
public:
    void push(const T& val) { data.push_back(val); }
    void pop() { data.pop_back(); }
    T& top() { return data.back(); }
    bool empty() const { return data.empty(); }
};

Stack<int> intStack;
Stack<std::string> strStack;
```

### 2.2 特化 (Specialization)

```cpp
// 通用模板
template<typename T>
class Container {
    // 通用实现
};

// 全特化
template<>
class Container<bool> {
    // 针对bool的优化实现（如bitset）
};

// 偏特化
template<typename T>
class Container<T*> {
    // 针对指针类型的特化
};
```

### 2.3 成员函数特化

```cpp
template<typename T>
class MyClass {
public:
    void func();
};

// 类外定义
template<typename T>
void MyClass<T>::func() {
    // 通用实现
}

// 全特化成员
template<>
void MyClass<int>::func() {
    // int类型的特殊实现
}
```

---

## 3. 模板高级特性

### 3.1 可变参数模板 (C++11)

```cpp
// 递归终止
template<typename T>
void print(T t) {
    std::cout << t << std::endl;
}

// 可变参数展开
template<typename T, typename... Args>
void print(T t, Args... args) {
    std::cout << t << " ";
    print(args...);  // 递归调用
}

// 使用
print(1, 2.5, "hello", 'a');
```

### 3.2 折叠表达式 (C++17)

```cpp
// 一元右折叠
template<typename... Args>
auto sum(Args... args) {
    return (args + ...);  // ((a1 + a2) + a3) + ...
}

// 二元左折叠
template<typename... Args>
void printAll(Args... args) {
    (std::cout << ... << args) << std::endl;
}
```

### 3.3 SFINAE

```cpp
// Substitution Failure Is Not An Error
// 条件模板启用

template<typename T>
std::enable_if_t<std::is_integral_v<T>, T>
square(T x) {
    return x * x;
}

template<typename T>
std::enable_if_t<std::is_floating_point_v<T>, T>
square(T x) {
    return x * x;
}

// C++20概念（更简洁）
template<std::integral T>
T square(T x) { return x * x; }
```

### 3.4 类型推导

```cpp
// auto
template<typename T, typename U>
auto multiply(T t, U u) -> decltype(t * u) {
    return t * u;
}

// decltype(auto) - C++14
template<typename Container>
decltype(auto) getFirst(Container& c) {
    return c.front();  // 保留引用性
}

// 完美转发
template<typename T>
void wrapper(T&& arg) {
    foo(std::forward<T>(arg));  // 保持值类别
}
```

---

## 4. 模板元编程

### 4.1 编译期计算

```cpp
// 编译期阶乘
template<int N>
struct Factorial {
    static constexpr int value = N * Factorial<N-1>::value;
};

template<>
struct Factorial<0> {
    static constexpr int value = 1;
};

int fact5 = Factorial<5>::value;  // 120, 编译期计算
```

### 4.2 类型特征

```cpp
// 自定义类型特征
template<typename T>
struct is_smart_pointer : std::false_type {};

template<typename T>
struct is_smart_pointer<std::unique_ptr<T>> : std::true_type {};

template<typename T>
struct is_smart_pointer<std::shared_ptr<T>> : std::true_type {};

// 使用
static_assert(is_smart_pointer<std::shared_ptr<int>>::value);
```

---

## 5. 综合例题

### 实现一个通用的单例模式

```cpp
template<typename T>
class Singleton {
public:
    static T& getInstance() {
        static T instance;
        return instance;
    }

    Singleton(const Singleton&) = delete;
    Singleton& operator=(const Singleton&) = delete;

protected:
    Singleton() = default;
};

// 使用
class Config : public Singleton<Config> {
    friend class Singleton<Config>;
    Config() = default;
public:
    void load() { /* ... */ }
};

Config::getInstance().load();
```
