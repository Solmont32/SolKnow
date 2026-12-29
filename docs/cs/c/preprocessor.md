---
title: 预处理器与宏 (Preprocessor & Macros)
---

# 预处理器与宏

C预处理器在编译前处理源代码，执行宏替换、文件包含和条件编译。

---

## 1. 预处理指令

| 指令 | 功能 |
|------|------|
| `#include` | 包含头文件 |
| `#define` | 定义宏 |
| `#undef` | 取消宏定义 |
| `#ifdef/#ifndef` | 条件编译 |
| `#if/#elif/#else/#endif` | 条件编译 |
| `#error` | 产生编译错误 |
| `#pragma` | 编译器特定指令 |

---

## 2. 宏定义

### 2.1 对象宏

```c
#define PI 3.14159
#define MAX_BUFFER_SIZE 1024
#define DEBUG  // 仅定义，无值
```

### 2.2 函数宏

```c
// 简单宏
#define SQUARE(x) ((x) * (x))

// 多行宏 (使用反斜杠)
#define MAX(a, b) \
    ((a) > (b) ? (a) : (b))

// 注意括号的重要性
#define BAD_SQUARE(x) x * x      // BAD: SQUARE(1+2) → 1+2*1+2 = 5
#define GOOD_SQUARE(x) ((x)*(x)) // GOOD: SQUARE(1+2) → 9
```

### 2.3 特殊宏

```c
__FILE__      // 当前文件名
__LINE__      // 当前行号
__DATE__      // 编译日期
__TIME__      // 编译时间
__func__      // 当前函数名 (C99)
__VA_ARGS__   // 变参宏

// 变参宏示例
#define LOG(format, ...) \
    printf("[%s:%d] " format "\n", __FILE__, __LINE__, ##__VA_ARGS__)

LOG("Value: %d", 42);
// 展开: printf("[%s:%d] Value: %d\n", "file.c", 10, 42);
```

---

## 3. 条件编译

```c
// 头文件保护
#ifndef MY_HEADER_H
#define MY_HEADER_H
// ... 头文件内容
#endif

// 平台检测
#ifdef _WIN32
    #include <windows.h>
#elif defined(__linux__)
    #include <unistd.h>
#elif defined(__APPLE__)
    #include <TargetConditionals.h>
#endif

// 调试开关
#ifdef DEBUG
    #define debug_print(fmt, ...) fprintf(stderr, fmt, ##__VA_ARGS__)
#else
    #define debug_print(fmt, ...) ((void)0)
#endif
```

---

## 4. 预定义宏使用示例

```c
// 自定义断言
#define MY_ASSERT(expr) \
    do { \
        if (!(expr)) { \
            fprintf(stderr, "Assertion failed: %s\n", #expr); \
            fprintf(stderr, "  at %s:%d in %s\n", __FILE__, __LINE__, __func__); \
            abort(); \
        } \
    } while(0)

// 编译时检查数组大小
#define ARRAY_SIZE(arr) (sizeof(arr) / sizeof((arr)[0]))

// 字符串化
#define STR(x) #x
#define XSTR(x) STR(x)

// 连接
#define CONCAT(a, b) a##b
```
