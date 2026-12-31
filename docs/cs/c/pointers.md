---
title: 内存模型与指针深度剖析 (Memory Model & Pointers)
description: 以虚拟地址空间为背景，形式化剖析指针算术、数组退化、多级指针与字节序
---

# 内存模型与指针深度剖析：地址、偏移与解引用

> **教材化导言**：指针是 C 的灵魂，也是 C 的深渊。它的本质极其简单：**指针是一个存放地址的整数**，其类型信息仅用于解释"解引用多少字节、如何步进"。真正困难的是与之绑定的**内存模型**——栈、堆、静态区、常量区各自的生存期与可见性，以及数组名退化成指针后"丢失长度"的信息。本页从进程虚拟地址空间出发，逐层推导，最终建立"看代码即见内存图"的能力。

<KnowledgeCard type="info" title="核心定义：指针 = 地址 + 类型">

指针值 $p$ 是一个地址；指针类型 `T*` 携带两个编译期信息：

- **解引用宽度**：`*p` 读取 `sizeof(T)` 个字节并按 `T` 解释。
- **步进单位**：`p + n` 的字节偏移恰为 $n \times \text{sizeof}(T)$。

形式化地，对 `T* p`，若其数值为 $a$，则

$$
p + n \;\equiv\; a + n \cdot \text{sizeof}(T) \quad (\text{单位：字节})
$$

**不变量**：指针算术只在**同一数组对象（或其后一个位置）内**定义良好；越界运算即 UB。

</KnowledgeCard>

---

## 1. 进程虚拟地址空间布局

在 x86_64 Linux 中，进程地址空间**从低到高**通常划分为：

| 内存段 (Segment) | 描述 | 权限 | 典型内容 |
| :--- | :--- | :--- | :--- |
| **Text (Code)** | 机器指令 | `R-X` | 函数体、字符串字面量 |
| **Data** | 已初始化全局/静态 | `RW-` | `int g = 10;` |
| **BSS** | 未初始化全局/静态 | `RW-` | `static int b;`（启动清零）|
| **Heap** | 程序员管理 | `RW-` | `malloc` 分配 |
| **Stack** | 函数栈帧 | `RW-` | 局部变量、返回地址 |

<KnowledgeCard type="warning" title="增长方向">

**堆向高地址增长，栈向低地址增长**。二者之间的巨大空隙用于加载共享库（mmap 区）。可用 `/proc/<pid>/maps` 观测这一布局。

</KnowledgeCard>

## 2. 数组名退化 (Array-to-Pointer Decay)

<KnowledgeCard type="info" title="退化规则">

在**绝大多数表达式**中，数组名 `a`（类型 `T[N]`）退化为指向首元素的指针 `T*`，其值为 `&a[0]`。

**两个例外**：`sizeof(a)` 与 `&a` —— 前者得整个数组字节数 $N \times \text{sizeof}(T)$，后者类型是 `T (*)[N]`（数组指针），步进单位是整个数组。

</KnowledgeCard>

```c
#include <stdio.h>

int main(void) {
    int a[4] = {10, 20, 30, 40};

    printf("sizeof(a)     = %zu\n", sizeof(a));      /* 16 = 4*4 */
    printf("sizeof(a[0])  = %zu\n", sizeof(a[0]));   /* 4 */
    printf("sizeof(a+0)   = %zu\n", sizeof(a + 0));  /* 8: 已退化为指针 */

    int *p = a;            /* 退化：p 指向 a[0] */
    printf("*(p+1) = %d\n", *(p + 1));   /* 20 */
    printf("p[1]   = %d\n", p[1]);       /* 20，等价于 *(p+1) */

    /* 数组指针：步进单位是 16 字节 */
    int (*pa)[4] = &a;
    printf("pa+1 - pa = %ld\n", (long)((char*)(pa + 1) - (char*)pa)); /* 16 */
    return 0;
}
```

## 3. 多级指针与二维数组

对 `int a[3][4]`，`a` 的类型是 `int (*)[4]`：**指向"含 4 个 int 的行数组"的指针**。

```c
int a[3][4] = {0};

/* 类型与数值的对应 */
/* a       : int (*)[4]  指向第 0 行      */
/* *a      : int[4] → 退化为 int*，指向 a[0][0] */
/* **a     : int         a[0][0] 的值      */
/* a + 1   : int (*)[4]  指向第 1 行（偏移 4*sizeof(int)=16 字节）*/
/* *(a+1)  : int*        指向 a[1][0]       */
/* *(a+1)+2: int*        指向 a[1][2]       */
```

等价关系（`p[i]` ≡ `*(p+i)`）推导出：

$$
a[i][j] \;\equiv\; *(a[i] + j) \;\equiv\; *(*(a + i) + j)
$$

## 4. 函数指针

函数指针保存的是函数在 **Text 段**的入口地址，是回调与"运行时多态"在 C 中的表达。

```c
#include <stdio.h>

/* 语法：返回值 (*名字)(参数类型...) */
typedef int (*binop)(int, int);

static int add(int a, int b) { return a + b; }
static int sub(int a, int b) { return a - b; }

/* 通用归约：用函数指针注入算子 */
static int reduce(const int *v, size_t n, int init, binop f) {
    for (size_t i = 0; i < n; ++i) init = f(init, v[i]);
    return init;
}

int main(void) {
    int v[] = {1, 2, 3, 4, 5};
    printf("sum = %d\n", reduce(v, 5, 0, add));  /* 15 */
    printf("diff= %d\n", reduce(v, 5, 0, sub));  /* -15 */
    return 0;
}
```

<KnowledgeCard type="tip" title="声明读法">

从名字出发按"右-左"螺旋阅读：`int (*f)(int)` → `f` 是**指针**，指向**函数**，函数接受 `int`，返回 `int`。而 `int *f(int)` 是"`f` 是函数，接受 `int`，返回 `int*`"。两者语义完全不同。

</KnowledgeCard>

## 5. 字节序与类型双关

<KnowledgeCard type="info" title="字节序 (Endianness)">

多字节整数在内存中的存放顺序：

- **小端 (Little-Endian)**：低位字节在**低地址**（x86/ARM 默认）。
- **大端 (Big-Endian)**：高位字节在低地址（网络字节序）。

对 `uint32_t v = 0x12345678`，小端下从低到高为 `78 56 34 12`。

**网络编程不变量**：跨主机传输必须使用 `htons`/`htonl` 转为**网络字节序（大端）**。

</KnowledgeCard>

```c
#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t v = 0x12345678u;
    unsigned char *p = (unsigned char *)&v;

    /* 小端机器上输出: 78 56 34 12 */
    for (int i = 0; i < 4; ++i)
        printf("%02x ", p[i]);
    printf("\n");
    return 0;
}
```

<KnowledgeCard type="danger" title="严格别名 (Strict Aliasing)">

通过不兼容类型的指针访问同一对象是 UB（`char*`/`unsigned char*` 除外）。因此 `float f; int i = *(int*)&f;` 是 UB，应改用 `memcpy(&i, &f, 4)`。这关系到 DMA、序列化等真实场景。

</KnowledgeCard>

---

## 6. 教材化例题与解析

### 例题 1：数组退化的 sizeof 陷阱

**题目**：实现 `void f(int a[10])`，在函数内 `sizeof(a)` 是多少？如何正确求元素个数？

<details>
<summary>Check Solution</summary>

**答案**：`sizeof(a)` 等于 `sizeof(int*)` = **8**，而非 `40`。

**原因**：形参 `int a[10]` 在函数参数列表中被**调整为 `int *a`**（数组退化）。方括号内的 `10` 被编译器忽略。因此函数内无法用 `sizeof` 求数组长度。

**正确做法**：把长度作为单独参数传入：

```c
void f(int *a, size_t n) { /* 用 n 而非 sizeof(a)/sizeof(a[0]) */ }
```

</details>

### 例题 2：指针加法与整数的区别

**题目**：`int *p = (int*)0x1000;` 后，`p + 3` 的**数值**是多少？转换到 `char*` 后 `(char*)p + 3` 又是多少？

<details>
<summary>Check Solution</summary>

设 `sizeof(int) == 4`。

- `p + 3`：以 `int` 为单位步进，数值为

$$
0x1000 + 3 \times 4 = 0x1000 + 12 = 0x100\text{C}
$$

- `(char*)p + 3`：转为字节指针后步进 3 字节，数值为 `0x1003`。

**结论**：指针加法的单位由**指针的静态类型**决定，而非编译器"聪明地猜测"。这也是 `(char*)` 常用于精细字节级偏移的原因。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：解读多级指针表达式

**题目**：已知 `int a[3][4];`，解释 `a`、`*a`、`**a`、`a + 1`、`*(a + 1)` 的类型与数值含义。

<details>
<summary>Check Solution</summary>

- `a`：类型 `int (*)[4]`，指向第一行；数值为行 0 首地址。
- `*a`：类型退化为 `int*`，指向 `a[0][0]`；数值同 `&a[0][0]`。
- `**a`：类型 `int`，值 `a[0][0]`。
- `a + 1`：类型 `int (*)[4]`，指向第二行；数值增加 $4 \times \text{sizeof(int)}$ 字节。
- `*(a + 1)`：类型 `int*`，指向第二行首元素 `a[1][0]`。

**工具验证**：

```c
printf("%p %p %p\n", (void*)a, (void*)*a, (void*)(a + 1));
```

`a` 与 `*a` 数值相同但**类型不同**，故步进结果不同。

</details>

### 练习 2：编写通用的 memcpy

**题目**：不使用库函数，实现 `void *my_memcpy(void *dst, const void *src, size_t n)`，并说明为何用 `char*` 而非 `int*` 遍历。

<details>
<summary>Check Solution</summary>

```c
#include <stddef.h>

void *my_memcpy(void *dst, const void *src, size_t n) {
    unsigned char       *d = (unsigned char *)dst;      /* 按字节拷贝 */
    const unsigned char *s = (const unsigned char *)src;
    for (size_t i = 0; i < n; ++i)
        d[i] = s[i];
    return dst;
}
```

**为何用 `char*`**：

1. 拷贝单位应为**字节**，`n` 是字节数。
2. `unsigned char*` 是唯一被标准允许访问任意对象表示的指针类型（避免严格别名 UB）。
3. 用 `int*` 会因对齐要求与末尾不足一个 `int` 而出错。

**进阶**：可用 `restrict` 提示无重叠，或用字长（如 8 字节）批量搬运再处理尾部以提速。

</details>
