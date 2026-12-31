---
title: C 语言基础语法 (Basic Syntax)
description: 从类型系统、整型提升到运算符求值顺序，奠定可预测的 C 表达式基础
---

# C 语言基础语法：类型系统与可预测的表达式

> **教材化导言**：C 的类型系统是理解一切后续主题的地基。与许多语言不同，C 的算术运算会**隐式地**提升与转换类型，这些规则在标准中有精确定义，却常被忽视而引发"看似正确实则错误"的 bug（如 `-1 > 0u` 为真）。本页形式化地给出类型层级、整型提升与常用转换规则，并强调**序列点**与**求值顺序**对可预测性的影响。

<KnowledgeCard type="info" title="核心定义：类型层级与整型提升">

C 的基本类型形成如下**秩 (rank)** 递增序列：

$$
\text{char} \prec \text{short} \prec \text{int} \prec \text{long} \prec \text{long long}
$$

**整型提升 (Integer Promotion)** 规则：任何秩低于 `int` 的整型（`char`、`short`、位域）参与运算前，若 `int` 能表示其全部值，则提升为 `int`，否则提升为 `unsigned int`。

**不变量**：两个操作数运算前会先做**寻常算术转换 (Usual Arithmetic Conversions)** —— 向"更高秩/更宽"的类型对齐，这解释了 `int + double → double` 等行为。

</KnowledgeCard>

---

## 1. 类型、大小与补码

C 只规定**相对大小**，具体位数由实现决定。典型 64 位平台（LP64）：

| 类型 | 典型字节数 | 取值范围（有符号） |
| :--- | :--- | :--- |
| `char` | 1 | $-128 \sim 127$ |
| `short` | 2 | $-32768 \sim 32767$ |
| `int` | 4 | $\approx \pm 2.1\times 10^9$ |
| `long` | 8 (LP64) | 平台相关 |
| `long long` | 8 | $\approx \pm 9.2\times 10^{18}$ |
| `float` / `double` | 4 / 8 | IEEE-754 |

<KnowledgeCard type="warning" title="可移植性">

`int` 的宽度**不是**标准的常量。需要精确宽度时使用 `<stdint.h>` 的 `int32_t`、`uint64_t`。有符号整型溢出是**未定义行为 (UB)**：

```c
int x = INT_MAX;
x = x + 1;   // UB，不是"变成负数"
```

而无符号溢出是**定义良好**的模运算：`unsigned` 运算结果是 $\bmod 2^N$。

</KnowledgeCard>

## 2. 变量、作用域与存储类

```c
int   g_global = 10;     // 静态存储期，文件作用域
static int s_file = 0;   // 文件内可见，外部链接被禁

void f(void) {
    int local = 5;       // 自动存储期（栈）
    static int persist = 0; // 静态存储期，但作用域仅限本函数
    persist++;           // 跨调用保持
    {
        int shadow = 1;  // 块作用域
    }
}
```

存储类说明符语义：

| 说明符 | 存储期 | 链接 | 说明 |
| :--- | :--- | :--- | :--- |
| (无) | 自动 | 无 | 局部变量 |
| `static` | 静态 | 内部/无 | 文件内或函数内持久 |
| `extern` | 静态 | 外部 | 声明外部定义 |
| `register` | 自动 | 无 | 建议放入寄存器（已被现代编译器忽略）|
| `auto` | 自动 | 无 | 冗余，默认即此 |

## 3. 运算符与优先级

优先级从高到低（节选）：

$$
\text{后缀/前缀} \succ \text{乘除模} \succ \text{加减} \succ \text{移位} \succ \text{关系} \succ \text{相等} \succ \text{位与} \succ \text{位异或} \succ \text{位或} \succ \text{逻辑与} \succ \text{逻辑或} \succ \text{三元} \succ \text{赋值}
$$

<KnowledgeCard type="warning" title="经典陷阱">

- `if (a & b)` 中 `&` 优先级低于 `==`：`if (flags & MASK == 0)` 实际是 `flags & (MASK == 0)`。**务必加括号**。
- `&&` 与 `||` **短路求值**，且存在序列点；`&`、`|` 计算两侧但**不保证**左右求值顺序。

</KnowledgeCard>

## 4. 控制流

```c
// if-else：注意悬垂 else 问题
if (a)
    if (b) foo();
    else   bar();   // else 绑定最近的 if

// switch：必须 break，否则穿透 (fall-through)
switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*':
    case 'x':            // 故意穿透：'*' 与 'x' 同义
        return a * b;
    default:  return 0;
}
```

## 5. 序列点与未定义行为

<KnowledgeCard type="danger" title="序列点 (Sequence Point)">

在**两个序列点之间**对同一对象多次修改，或修改后又读取，均为 **UB**：

```c
i = i++ + i++;        // UB：i 被多次修改
arr[i] = i++;         // UB：修改 i 又在同表达式读取 i

int a = 1;
printf("%d %d\n", a++, a++);  // UB：实参求值顺序未定义
```

C11 起改用"定序 (sequenced before)"描述，但原理相同：**不要在无序列点的表达式里对同一对象既写又读。**

</KnowledgeCard>

## 6. 完整示例：安全的输入解析

```c
#include <stdio.h>
#include <stdint.h>
#include <limits.h>
#include <inttypes.h>

/* 安全解析：返回 0 成功，非 0 失败（演示类型与边界检查） */
static int parse_u32(const char *s, uint32_t *out)
{
    char *end = NULL;
    unsigned long v;

    if (s == NULL || *s == '\0') return -1;   /* 空串 */

    errno = 0;                                 /* <errno.h> */
    v = strtoul(s, &end, 10);

    if (errno != 0 || *end != '\0')  return -2; /* 非法字符/溢出 */
    if (v > UINT32_MAX)              return -3; /* 超出 uint32 范围 */

    *out = (uint32_t)v;                        /* 已确认在范围内 */
    return 0;
}

int main(void)
{
    uint32_t x;
    if (parse_u32("4294967295", &x) == 0)
        printf("parsed = %" PRIu32 "\n", x);   /* 类型安全的格式串 */
    else
        printf("parse failed\n");
    return 0;
}
```

**要点**：`strtoul` 的溢出由 `errno` 与 `end` 双重判定；`PRIu32` 来自 `<inttypes.h>`，保证格式串与类型匹配，避免 `%d`/`%u` 误用。

---

## 7. 教材化例题与解析

### 例题 1：有符号与无符号混合比较

**题目**：说明下面代码输出，并解释原因：

```c
int a = -1;
unsigned int b = 1;
printf("%d\n", a > b);
```

<details>
<summary>Check Solution</summary>

**输出 `1`（即"真"）**。

原因：在比较 `a > b` 前，两个操作数做寻常算术转换。`unsigned int` 的秩不低于 `int`，且宽度相同，因此 `int a` 被**转换为 `unsigned int`**。`-1` 的补码为全 1，转换后为 `4294967295`（$2^{32}-1$）。于是比较变为 `4294967295 > 1`，结果为真。

**规避**：比较时显式统一类型，或对可能为负的值先做判断，或在编译时打开 `-Wsign-compare`。

</details>

### 例题 2：整型提升下的位运算

**题目**：`unsigned char x = 0x80; int y = ~x;` 中，`y` 的值是多少（假设 `int` 32 位、`char` 8 位）？

<details>
<summary>Check Solution</summary>

**解析**：`~` 前先做整型提升：`unsigned char 0x80` 提升为 `int`，值为 `0x00000080`。对其按位取反：

$$
\sim 0x00000080 = 0xFFFFFF7F
$$

即 `y = -129`。

**陷阱**：若误以为"在 8 位内取反"会得到 `0x7F`（即 127），则错。C 的位运算始终在提升后的类型上进行。

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：判断表达式是否 UB

**题目**：以下哪些是未定义行为？(a) `++i + ++i`；(b) `x = i + 1`（i 为局部 int，无并发）；(c) `arr[0] = arr[0] + 1`；(d) `i = i++ + 1`。

<details>
<summary>Check Solution</summary>

- (a) **UB**：`i` 在无序列点的表达式中被修改两次。
- (b) **定义良好**：只是读取 `i`。
- (c) **定义良好**：先读 `arr[0]` 再写，读写之间不是"同一表达式内对同一标量两次修改"，且自增自减未涉及。实际上这是良定义的。
- (d) **UB**：`i++` 与赋值写 `i` 在同一序列点之间，读写冲突。

**准则**：任何"同一表达式内对同一对象既写又读（无序列点隔离）"都要拆成多行。

</details>

### 练习 2：安全地求两数平均值

**题目**：`int avg = (lo + hi) / 2;` 在 `lo`、`hi` 都接近 `INT_MAX` 时会溢出（UB）。给出无溢出的写法。

<details>
<summary>Check Solution</summary>

```c
/* 方法一：先减后加，避免中间和溢出 */
int avg = lo + (hi - lo) / 2;

/* 方法二：用无符号做模运算再转回（注意语义） */
int avg2 = (int)(((unsigned)lo + (unsigned)hi) >> 1);
```

方法一在 `lo <= hi` 时不会溢出。方法二利用无符号回绕是良定义的性质，但只在 `lo`、`hi` 同号时结果语义正确，需谨慎。工程上推荐方法一并加断言 `assert(lo <= hi)`。

</details>
