---
title: 结构体与联合体 (Structures & Unions)
description: 形式化推导结构体内存对齐与 padding、位域布局、联合体类型双关与端序
---

# 结构体与联合体：内存对齐、位域与类型双关

> **教材化导言**：`struct` 与 `union` 是 C 从底层硬件"继承"来的类型：`struct` 定义了**字段的内存布局**，`union` 定义了对同一段字节的**多重解释**。理解它们必须回答两个问题：(1) 为什么 `struct { char c; int i; }` 占 8 字节而非 5？(2) `union` 的类型双关为何是 UB、却又是嵌入式与协议解析的必备手段？本页给出可计算的**对齐公式**，并延伸到 DMA 对齐、位域端序等真实工程问题。

<KnowledgeCard type="info" title="核心定义：对齐与 padding">

**对齐要求**：类型 `T` 有对齐值 `alignof(T)`——其地址必须是该值的倍数。基本类型的对齐通常等于其大小。

**结构体对齐规则**（两条不变量）：

1. 每个成员的偏移必须是该成员对齐值的倍数（不足则插入 **padding** 填充）。
2. 结构体总大小必须是**成员最大对齐值**的倍数（末尾补齐，用于数组步进）。

$$
\text{offset}(m_k) = \text{round\_up}\big(\text{offset}(m_{k-1}) + \text{size}(m_{k-1}),\; \text{alignof}(m_k)\big)
$$

$$
\text{sizeof(struct)} = \text{round\_up}\big(\text{last offset} + \text{last size},\; \max_k \text{alignof}(m_k)\big)
$$

</KnowledgeCard>

---

## 1. 对齐的推导示例

```c
struct S {
    char a;   /* offset 0, size 1 */
    int  b;   /* align 4 → offset 4, size 4 */
    char c;   /* offset 8, size 1 */
    long d;   /* align 8 → offset 16, size 8 */
};
```

逐步计算：

| 成员 | 对齐 | 偏移 | 说明 |
| :--- | :--- | :--- | :--- |
| `a` | 1 | 0 | — |
| `b` | 4 | 4 | 0+1=1，补齐到 4 |
| `c` | 1 | 8 | — |
| `d` | 8 | 16 | 9 补齐到 16 |

最大对齐为 8，末尾 24 已是 8 的倍数，故

$$
\text{sizeof(struct S)} = 24
$$

其中 padding 共 $3 + 7 = 10$ 字节。

<KnowledgeCard type="tip" title="重排字段以省内存">

将字段**按对齐值降序排列**可减少 padding。上述结构重排为：

```c
struct S2 { long d; int b; char a; char c; };  /* 8+4+1+1=14 → 补齐到 16 */
```

从 24 字节降到 16 字节，节省 33%。海量结构体场景下意义重大。

</KnowledgeCard>

## 2. 用 `offsetof` 与 `alignas` 精确控制

```c
#include <stdio.h>
#include <stddef.h>     /* offsetof */
#include <stdalign.h>   /* alignas, alignof */

struct S { char a; int b; char c; long d; };

int main(void) {
    printf("sizeof   = %zu\n", sizeof(struct S));      /* 24 */
    printf("alignof  = %zu\n", alignof(struct S));     /* 8 */
    printf("offset b = %zu\n", offsetof(struct S, b)); /* 4 */
    printf("offset d = %zu\n", offsetof(struct S, d)); /* 16 */
    return 0;
}
```

<KnowledgeCard type="warning" title="对齐控制指令">

- `#pragma pack(1)` / `__attribute__((packed))`：取消 padding，**布局与编译器/架构相关**，仅用于协议帧、硬件寄存器等必须逐字节对齐的场景。
- **代价**：未对齐访问在部分架构（ARMv7、MIPS、RISC-V 严格模式）会触发 `SIGBUS` 或异常，或由内核"陷阱-修复"导致性能骤降。

</KnowledgeCard>

## 3. 位域 (Bit Fields)

位域允许按**位**而非字节分配字段，常用于硬件寄存器与紧凑标志。

```c
struct Flags {
    unsigned int ready   : 1;   /* 1 位 */
    unsigned int error   : 1;   /* 1 位 */
    unsigned int mode    : 2;   /* 2 位 */
    unsigned int channel : 3;   /* 3 位 */
};

struct Flags f = { .ready = 1, .mode = 2, .channel = 5 };
```

<KnowledgeCard type="danger" title="位域的可移植性">

标准**未规定**位域的存放顺序（从低位还是高位开始）与跨存储单元的分配，也**不允许**对位域取地址 `&f.mode`。因此位域**不能**用于网络协议或跨平台二进制格式——应改用 `uint32_t` 手动移位掩码：

```c
uint32_t reg = (mode << 2) | (channel << 4);   /* 显式、可控、端序明确 */
```

</KnowledgeCard>

## 4. 联合体 (Union) 与类型双关

`union` 的所有成员**共享同一段内存**，其大小是最大成员的大小（并按最大对齐对齐）。

```c
union U {
    uint32_t u32;
    uint8_t  bytes[4];
};
```

**用途一：字节序探测**

```c
#include <stdio.h>
#include <stdint.h>

int is_little_endian(void) {
    union { uint16_t v; uint8_t b[2]; } u = { .v = 0x0102 };
    return u.b[0] == 0x02;    /* 低地址存放低位字节 → 小端 */
}

int main(void) {
    printf("%s-endian\n", is_little_endian() ? "little" : "big");
    return 0;
}
```

**用途二：标签联合 (Tagged Union)** —— 用手写标签实现代数数据类型：

```c
typedef enum { TYPE_INT, TYPE_FLT } kind_t;

typedef struct {
    kind_t kind;            /* 判别标签 */
    union {
        int   i;
        float f;
    } as;                   /* 真正的载荷 */
} Value;
```

<KnowledgeCard type="warning" title="类型双关的 UB 边界">

C 标准允许 `union` 的**公共初始序列**访问，但"写入一种成员、读取另一种成员"（type punning）在**C++ 中明确是 UB**，在 C 中是**实现定义**（许多编译器作为扩展支持）。跨平台可移植的双关应使用 `memcpy`：

```c
float f = 1.0f;
uint32_t bits;
memcpy(&bits, &f, sizeof bits);   /* 定义良好 */
```

</KnowledgeCard>

## 5. 完整示例：对齐的 DMA 缓冲区

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

/* 模拟需按 64 字节对齐的 DMA 描述符 */
typedef struct {
    uint32_t addr;
    uint32_t len;
    uint32_t flags;
    uint32_t next;
} __attribute__((aligned(64))) DmaDesc;

int main(void) {
    DmaDesc *d = aligned_alloc(64, sizeof(DmaDesc));
    if (!d) return 1;

    printf("size   = %zu\n", sizeof(DmaDesc));       /* 16（4*4 无 padding 需求）*/
    printf("aligned= %s\n",
           ((uintptr_t)d % 64 == 0) ? "yes" : "no"); /* 必须 yes */
    printf("alignof= %zu\n", _Alignof(DmaDesc));      /* 64 */

    free(d);
    return 0;
}
```

**工程价值**：DMA 引擎与某些向量指令要求缓冲区按 cache line（常见 64 字节）对齐；用 `aligned_alloc` 与类型对齐属性可保证这一点，否则会引发总线错误或隐式非对齐惩罚。

---

## 6. 教材化例题与解析

### 例题 1：计算结构体大小

**题目**：求 `struct X { double d; char c; int i; short s; };` 在 LP64 下的大小。

<details>
<summary>Check Solution</summary>

按偏移推导（对齐值：`double`=8, `char`=1, `int`=4, `short`=2）：

| 成员 | 对齐 | 偏移 |
| :--- | :--- | :--- |
| `d` | 8 | 0 |
| `c` | 1 | 8 |
| `i` | 4 | 12（8+1=9 → 补齐到 12）|
| `s` | 2 | 16（12+4=16）|

末尾：$16+2 = 18$，需补齐到最大对齐 8 的倍数 → **24**。

$$
\text{sizeof} = 24,\quad \text{padding} = 3 + 6 = 9\ \text{字节}
$$

</details>

### 例题 2：位域 + 端序陷阱

**题目**：`struct { uint8_t lo:4; uint8_t hi:4; } b = { .lo=0x1, .hi=0x2 };` 在内存中第一个字节究竟是什么？能否安全用于解析协议？

<details>
<summary>Check Solution</summary>

- 标准未定义位域在存储单元内的**填充顺序**。在小端 GCC 上，第一个声明的位域通常占据**低位**，因此该字节常为 `0x21`；但换编译器/架构可能得到 `0x12`。
- **不能**用于协议解析：不同工具链结果不一致，无法互操作。

**正确做法**：用显式移位构造/解析：

```c
uint8_t byte = (uint8_t)((hi << 4) | lo);   /* 语义明确：hi 在高半字节 */
```

**结论**：位域适合"仅供本编译器使用的寄存器映射"，不适合任何跨越编译器边界的数据格式。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：优化结构体布局

**题目**：`struct A { char a; long b; char c; int d; };` 有多大？重排字段使其最小，并给出新大小。

<details>
<summary>Check Solution</summary>

**原布局**：`a@0`，`b@8`（pad 7），`c@16`，`d@20`，末尾补到 24 → **sizeof = 24**。

**按对齐降序重排** `long, int, char, char`：

```c
struct A2 { long b; int d; char a; char c; };   /* 8 + 4 + 1 + 1 = 14 → 补到 16 */
```

**新大小 = 16**，节省 8 字节（33%）。

</details>

### 练习 2：联合体读取浮点位模式

**题目**：给出可移植地获取 `float` 的 IEEE-754 位模式的方法，并说明为何直接指针强转不安全。

<details>
<summary>Check Solution</summary>

```c
#include <string.h>
#include <stdint.h>

uint32_t float_bits(float f) {
    uint32_t bits;
    memcpy(&bits, &f, sizeof bits);   /* 定义良好 */
    return bits;
}
```

**为何指针强转不安全**：`*(uint32_t*)&f` 违反**严格别名规则 (strict aliasing)**——通过不兼容类型（`uint32_t*` 而非 `char*`）访问 `float` 对象是 UB，编译器可能在 `-O2` 下做出违背直觉的优化（如缓存旧值）。

**替代**：`memcpy` 或 `union`（C 中实现定义）。`memcpy` 有编译器内建优化，通常生成单条 `mov`，零开销。

</details>
