---
title: 预处理器与宏 (Preprocessor & Macros)
description: 掌握对象宏、函数宏、字符串化与粘贴、条件编译与头文件保护的文本替换元编程
---

# 预处理器与宏：编译前的文本替换元编程

> **教材化导言**：C 预处理器 (cpp) 是一个**在词法分析之前的纯文本替换**引擎。它不理解类型、作用域或语法，只做"查找 - 替换"与条件包含。正因如此，宏既能实现 `MAX`/`SWAP`、日志断言、日志开关等强大工具，也极易因"缺少括号""重复求值"制造难以调试的 bug。本页形式化宏的替换规则，并给出工程上安全使用宏的准则。

<KnowledgeCard type="info" title="核心定义：宏是纯文本替换">

预处理器对 `#define NAME replacement` 的处理是：把后续代码中出现**独立单词** `NAME` 的位置，**原样**替换为 `replacement`，然后再次对结果展开（递归）。

$$
\text{source} \xrightarrow{\text{宏展开}} \text{expanded source} \xrightarrow{\text{编译}}
$$

**不变量**：

- 宏**没有类型**，不参与类型检查。
- 函数宏的参数是**文本**，不是值——同一实参在替换中出现的每一次都会被**求值一次**。
- 宏名不占用标识符命名空间，可能意外替换掉变量/函数名。

</KnowledgeCard>

---

## 1. 对象宏与函数宏

```c
#define PI          3.14159265358979      /* 对象宏 */
#define SQUARE(x)   ((x) * (x))           /* 函数宏 */

double area = PI * SQUARE(r);             /* 展开: PI * ((r) * (r)) */
```

<KnowledgeCard type="warning" title="括号是宏的生命">

**两条铁律**：

1. 参数在替换中必须**各自加括号**：`((x) * (x))`。
2. 整个替换体必须**整体加括号**：`((x) * (x))`。

反例：

```c
#define BAD_SQ(x)    x * x
int r = BAD_SQ(1 + 2);       /* 展开 1 + 2 * 1 + 2 = 5，而非期望的 9 */

#define BAD_DBL(x)   (x) + (x)
int y = BAD_DBL(3) * 4;      /* 展开 (3) + (3) * 4 = 15，而非期望的 24 */
```

</KnowledgeCard>

## 2. 重复求值陷阱

<KnowledgeCard type="danger" title="带副作用的宏参数">

```c
#define MAX(a, b)  ((a) > (b) ? (a) : (b))
int i = 0;
int m = MAX(i++, 10);     /* i 可能被自增 1 次或 2 次——UB 级陷阱！ */
```

若 `a > b` 为真则 `i++` 不执行；否则 `i++` 执行一次。含副作用的实参在宏中被**多次展开**，行为不可预期。

**工程准则**：宏参数**绝不**应含副作用（`++`、`--`、函数调用等）；对性能敏感处改用 `static inline` 函数。

</KnowledgeCard>

## 3. 字符串化 `#` 与粘接 `##`

```c
#define STR(x)      #x                    /* 转成字符串字面量 */
#define CAT(a, b)   a##b                  /* 词法粘接 */

printf("%s\n", STR(hello));               /* 输出: hello */
int CAT(var, 1) = 10;                      /* 展开为 int var1 = 10; */
```

**变参宏**（C99 起）：

```c
#define LOG(fmt, ...)  fprintf(stderr, "[LOG] " fmt "\n", ##__VA_ARGS__)
LOG("value=%d", 42);
LOG("started");                           /* GNU 的 ##__VA_ARGS__ 处理空参数 */
```

<KnowledgeCard type="tip" title="经典应用：X-Macro">

用一个列表文件同时生成枚举、字符串表与解析函数，保证**单一数据源**：

```c
#define COLOR_LIST(X) \
    X(RED)   \
    X(GREEN) \
    X(BLUE)

#define AS_ENUM(c)  COLOR_##c,
enum Color { COLOR_LIST(AS_ENUM) };       /* 生成枚举 */

#define AS_STR(c)   #c,
const char *color_names[] = { COLOR_LIST(AS_STR) };  /* 生成字符串表 */
```

</KnowledgeCard>

## 4. 条件编译

```c
#define DEBUG 1

#if DEBUG
    #define DBG(fmt, ...) fprintf(stderr, fmt, ##__VA_ARGS__)
#else
    #define DBG(fmt, ...) ((void)0)       /* 发布版零开销 */
#endif

#ifdef _WIN32
    #include <windows.h>
#elif defined(__linux__)
    #include <unistd.h>
#else
    #error "unsupported platform"
#endif
```

常用条件指令：

| 指令 | 语义 |
| :--- | :--- |
| `#if` / `#elif` / `#else` / `#endif` | 常量表达式条件 |
| `#ifdef` / `#ifndef` | 是否已定义 |
| `#error` | 触发编译错误 |
| `#pragma once` | 头文件只包含一次（非标准但广泛支持）|

## 5. 头文件保护 (Include Guard)

<KnowledgeCard type="danger" title="重复包含问题">

头文件常被多次包含，导致**重定义错误**或代码膨胀。必须用包含卫 (include guard)：

```c
#ifndef MYLIB_H
#define MYLIB_H

/* 声明、类型、宏 ... */

#endif /* MYLIB_H */
```

现代替代：文件顶部 `#pragma once`（简洁，几乎被所有主流编译器支持）。

</KnowledgeCard>

## 6. 标准预定义宏

```c
printf("file : %s\n", __FILE__);
printf("line : %d\n", __LINE__);
printf("func : %s\n", __func__);
printf("date : %s\n", __DATE__);
printf("std  : %ld\n", __STDC_VERSION__);   /* 如 201710L (C17) */
```

常用的还有 `__cplusplus`（C++ 的 `extern "C"` 判定）、`__x86_64__`、`__ARM_ARCH` 等。

## 7. 完整示例：类型安全的日志与断言

```c
#include <stdio.h>
#include <stdlib.h>

/* 断言宏：失败时打印位置并终止（模拟 assert 的行为） */
#define CHECK(cond)                                                    \
    do {                                                               \
        if (!(cond)) {                                                 \
            fprintf(stderr, "CHECK failed: %s at %s:%d\n",             \
                    #cond, __FILE__, __LINE__);                        \
            abort();                                                   \
        }                                                              \
    } while (0)

/* 类型安全的取最大值（inline 函数，优于宏） */
static inline int max_int(int a, int b) { return a > b ? a : b; }

int main(void) {
    int *p = malloc(sizeof *p);
    CHECK(p != NULL);          /* 展开为 do-while 语句块，可安全用于 if 之后 */
    *p = 7;
    printf("max = %d\n", max_int(*p, 10));
    free(p);
    return 0;
}
```

<KnowledgeCard type="tip" title="为何用 do { } while (0)">

`#define FOO() do { ... } while (0)` 让宏在语法上等价于**单条语句**，从而可安全地写在 `if (x) FOO(); else ...;` 之后，避免"多语句宏"造成的悬垂 else 与分号问题。

</KnowledgeCard>

---

## 8. 教材化例题与解析

### 例题 1：宏展开推导

**题目**：给定 `#define SQ(x) ((x)*(x))` 与 `#define DBL(x) (2*(x))`，求 `DBL(SQ(3))` 的展开结果。

<details>
<summary>Check Solution</summary>

自内向外展开：

1. `SQ(3)` → `((3)*(3))`
2. 代入 `DBL`：`DBL(((3)*(3)))` → `(2*(((3)*(3))))`

最终结果：`(2*(((3)*(3))))`，求值为 `18`。

**要点**：宏展开是**文本替换后再展开**，内层宏先被替换成其"带括号的替换体"，外层宏再把整个替换体当作参数文本。括号保证了优先级正确。

</details>

### 例题 2：`#` 与 `##` 的行为

**题目**：解释 `#define JOIN(a,b) a##b` 与 `#define STR(a) #a` 的区别，并说明 `STR(JOIN(x,y))` 展开为 `"JOIN(x,y)"` 还是 `"xy"`。

<details>
<summary>Check Solution</summary>

- `##`（粘接）：把两个记号拼成**一个**记号；`JOIN(x, y)` → `xy`。
- `#`（字符串化）：把参数文本变成**字符串字面量**；`STR(x)` → `"x"`。

**关键**：`#` 的参数**不做宏展开**（标准规定：被字符串化的参数保持原样）。因此

```c
STR(JOIN(x, y))   /* 展开为字符串 "JOIN(x, y)"，而非 "xy" */
```

若要得到 `"xy"`，需**两层间接**：

```c
#define STR_(a) #a
#define STR(a)  STR_(a)
STR(JOIN(x, y))   /* 外层 STR 先展开参数 JOIN → xy，再交给 STR_ 字符串化 → "xy" */
```

这是宏编程中经典的"额外一层"技巧。

</details>

---

## 9. 练习库 (Exercises)

### 练习 1：编写安全的最小/最大宏

**题目**：写出 `MIN`、`MAX` 宏，要求正确处理括号、且明确说明其在副作用下的局限。

<details>
<summary>Check Solution</summary>

```c
#define MIN(a, b)  ((a) < (b) ? (a) : (b))
#define MAX(a, b)  ((a) > (b) ? (a) : (b))
```

**局限**：

- 参数含副作用（如 `MAX(i++, j)`）会因三元运算符只求值一支而导致 `i` 自增次数不确定。
- 参数为不同类型时结果类型受寻常算术转换影响（如 `MAX(1, 2.0)` 得 `double`）。

**更安全的替代**（GNU 扩展，仍在 3.x 后广泛支持，可避免重复求值）：

```c
#define MAX(a, b) ({ typeof(a) _a = (a); typeof(b) _b = (b); _a > _b ? _a : _b; })
```

或在 C11 用 `_Generic` 分派到 `inline` 函数。

</details>

### 练习 2：可开关的调试输出

**题目**：设计一对宏，使得定义 `-DDEBUG` 编译时输出调试信息，未定义时**完全消除**（零运行时开销）。

<details>
<summary>Check Solution</summary>

```c
#ifdef DEBUG
    #define DBG(...) fprintf(stderr, "[DBG] " __VA_ARGS__)
#else
    #define DBG(...) ((void)0)     /* 展开为空操作 */
#endif

/* 用法 */
DBG("x=%d y=%d\n", x, y);
```

**要点**：

- 发布版 `DBG` 展开为 `((void)0)`，参数**不求值**（因为宏体里根本没有用到参数），故 `DBG(expensive())` 在发布版不产生调用。
- 编译期开关 `gcc -DDEBUG` 或 `#define DEBUG` 控制，无需运行时判断，真正实现"零开销"。

</details>
