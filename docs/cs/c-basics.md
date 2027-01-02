---
title: C 语言基础教程
description: 面向零基础读者的 C 语言入门教材，覆盖程序结构与编译链接流程、数据类型与类型转换、控制流、函数与栈帧、数组与字符串、结构体与枚举、格式化输入输出以及 gcc 和 gdb 基础调试，并配有例题与练习。
---

# C 语言基础教程

> **教材化导言**：本教程面向希望系统掌握 C 语言核心语法的读者。学习目标是能够独立编写、编译并调试结构清晰、行为可预测的 C 程序，并理解「源码如何变成可执行文件」与「变量在内存中如何表示」这两条主线。内容范围包括程序结构与编译链接流程、数据类型与变量、运算符与类型转换、控制流、函数与递归、数组与字符串、结构体与枚举、格式化输入输出、gcc 与 gdb 基础调试以及常见错误排查。前置知识仅需了解计算机的基本组成与任意一门语言的最基础概念；指针与动态内存将在进阶教程中展开。

<KnowledgeCard type="info" title="核心定义">

**C 语言**是一种面向过程的通用编程语言，程序由**函数**与**数据**构成。它采用静态类型系统，变量类型在编译期确定；它直接映射机器的内存模型，变量的值对应内存中的一段字节，数组对应一段连续存储；它遵循最小抽象原则，资源几乎全部由程序员显式管理。学习 C 语言的关键，是把每条语句还原为「对内存字节的读写」与「对控制流的跳转」。

</KnowledgeCard>

## 1. 程序结构与编译链接流程

### 1.1 最小程序与四阶段模型

```c
#include <stdio.h>
int main(void) {
    printf("Hello, SolKnow!\n");   /* \n 触发终端行缓冲刷新 */
    return 0;                      /* 返回 0 表示正常退出 */
}
```

从源码到可执行文件，GCC 驱动的工具链依次完成四个阶段：

| 阶段 | 命令 | 输入输出 | 主要工作 |
| :--- | :--- | :--- | :--- |
| 预处理 | `gcc -E` | `.c` 到 `.i` | 展开 `#include`、替换宏、处理条件编译、删除注释 |
| 编译 | `gcc -S` | `.i` 到 `.s` | 词法、语法、语义分析与优化，生成汇编 |
| 汇编 | `gcc -c` | `.s` 到 `.o` | 汇编指令翻译为机器码，得到目标文件 |
| 链接 | `gcc` 调用 `ld` | `.o` 与库到可执行文件 | 符号解析与重定位，合并目标文件与库 |

```bash
gcc -E hello.c -o hello.i && gcc -S hello.i -o hello.s
gcc -c hello.s -o hello.o && gcc hello.o -o hello
gcc -std=c17 -Wall -Wextra -Werror -g main.c math_utils.c -o app
```

链接器为每个未定义符号寻找唯一实现并重定位地址：找不到实现报 `undefined reference`，同一符号有多份强定义报 `multiple definition`。多文件项目把函数声明放入头文件（用 `#ifndef` 包含守卫防止重复展开），把定义放入 `.c` 文件，再一起传给 `gcc` 编译。

理解四个阶段最好的方式是亲眼看中间产物：`gcc -E main.c` 的输出中，原注释消失、`#include` 的位置被替换成几百行头文件声明；`gcc -S` 生成的汇编文件里能看到函数名标签与 `call` 指令。常用编译选项速查：

| 选项 | 作用 |
| :--- | :--- |
| `-std=c17` | 指定语言标准，避免各编译器默认标准不一致 |
| `-Wall -Wextra` | 打开绝大多数有价值的警告 |
| `-Werror` | 把警告升级为错误，强制修复 |
| `-g` | 生成调试信息供 gdb 使用 |
| `-O0` / `-O2` | 关闭优化便于调试 / 发布级优化 |
| `-I` / `-L` / `-l` | 头文件目录 / 库搜索目录 / 链接库名（如 `-lm` 链接数学库） |

编译是逐个翻译单元（Translation Unit）进行的：`gcc main.c math_utils.c` 实际是分别编译两个 `.c` 文件得到 `.o`，再统一链接。因此头文件中只需放声明（如 `int add(int, int);`），定义放在某一个 `.c` 中；若把定义写进头文件并被多个源文件包含，链接期就会报 `multiple definition`。

## 2. 数据类型与变量

### 2.1 基本类型与 sizeof

| 类型 | 64 位 Linux | 64 位 Windows | 说明 |
| :--- | :--- | :--- | :--- |
| `char` | 1 字节 | 1 字节 | 是否带符号由实现决定 |
| `short` | 2 字节 | 2 字节 | 至少 16 位 |
| `int` | 4 字节 | 4 字节 | 通常 32 位 |
| `long` | 8 字节 | 4 字节 | 平台差异大，可移植代码慎用 |
| `long long` | 8 字节 | 8 字节 | 至少 64 位 |
| `float` / `double` | 4 / 8 字节 | 4 / 8 字节 | IEEE 754 单/双精度 |
| 指针 | 8 字节 | 8 字节 | 64 位平台一律 8 字节 |

`sizeof` 在编译期求字节数，结果是 `size_t`，用 `%zu` 打印。需要固定宽度时使用 `<stdint.h>` 的 `int32_t`、`uint64_t` 等类型。

### 2.2 补码与取值范围

$n$ 位位模式 $b_{n-1}\cdots b_0$ 的有符号值为

$$
V = -b_{n-1} \cdot 2^{n-1} + \sum_{i=0}^{n-2} b_i \cdot 2^i
$$

因此 $n$ 位有符号整数范围是 $[-2^{n-1}, 2^{n-1}-1]$，无符号范围是 $[0, 2^n-1]$；同一位模式在两种类型间转换按模 $2^n$ 取余。例如 32 位下 `-1` 的位模式全 1，按 `unsigned int` 读出为 $4294967295$，所以 `int s = -1;` 与 `unsigned int u = 1u;` 比较会得到 `s >= u`，因为 `s` 被转换为无符号数；修复方式是统一类型并开启 `-Wsign-compare`。

把 $n=8$（`int8_t`）代入公式可逐位验证补码：位模式 `1000 0000` 的值为 $-2^7 = -128$；`0111 1111` 的值为 $2^7-1 = 127$。取负的规律是「按位取反再加一」：`5` 的 8 位补码 `0000 0101`，取反得 `1111 1010`，加一得 `1111 1011`，正是 $-5$ 的补码，所以不溢出时 `~x + 1 == -x` 成立。

溢出是初学者最容易踩的坑之一，下面的例子演示中间结果溢出导致结论错误：

```c
#include <stdio.h>
#include <limits.h>
int main(void) {
    int a = 100000, b = 100000;
    printf("%d\n", a * b);            /* 中间结果 10^10 已溢出 int，结果错误 */
    long long c = (long long)a * b;   /* 先提升再乘，10000000000 正确 */
    printf("%lld %d\n", c, INT_MAX);  /* int 上限 2147483647 */
    return 0;
}
```

避免溢出的原则：看到乘法或累加先估计数量级；两个 `int` 相乘结果可能超过 $2^{31}$ 时，把其中一个先转成 `long long`；`INT_MAX`、`LLONG_MAX` 等宏在 `<limits.h>` 中，边界判断直接引用宏而不是手写数字。

### 2.3 变量的声明、定义与初始化

- 局部变量未初始化时值不确定，读取它是未定义行为，声明时应立即初始化，如 `int local = 0;`。
- `const` 常量在初始化后不可修改，比 `#define` 多一层类型检查，如 `const int MAX_LEN = 1024;`。
- 全局变量位于静态存储区，未显式初始化时自动清零；局部变量位于栈上，不会自动清零。
- 标识符由字母、数字、下划线组成，不能以数字开头，区分大小写，不能使用关键字。

## 3. 运算符与类型转换

### 3.1 运算符分类与位运算

| 类别 | 运算符 | 要点 |
| :--- | :--- | :--- |
| 算术 | `+` `-` `*` `/` `%` | 整数除法向零取整，`%` 只用于整数 |
| 关系 | `<` `<=` `>` `>=` `==` `!=` | 结果为 0 或 1 |
| 逻辑 | `&&` `\|\|` `!` | 短路求值，左侧已决定结果时不计算右侧 |
| 位运算 | `&` `\|` `^` `~` `<<` `>>` | 对无符号数使用最安全 |
| 赋值/其他 | `=` `?:` `sizeof` `&` `*` `,` | 赋值右结合 |

```c
unsigned int x = 0x0Fu;
x |= (1u << 3);      /* 第 3 位置 1 */
x &= ~(1u << 0);     /* 第 0 位清 0 */
int odd = (int)(x & 1u);
```

对有符号负数左移、移位位数不小于类型宽度都是未定义行为。

位运算是 C 语言贴近硬件的直接体现，常用技巧一览（以无符号数为例）：

| 技巧 | 写法 | 说明 |
| :--- | :--- | :--- |
| 取第 $k$ 位 | `(x >> k) & 1u` | 结果为 0 或 1 |
| 消去最低位的 1 | `x & (x - 1u)` | 结果为 0 当且仅当 $x$ 是 2 的幂 |
| 提取最低的 1 | `x & (~x + 1u)` | 即 `x & -x` 的无符号等价形式 |
| 大小写转换 | `c ^ 32` | 仅当 `c` 是同一英文字母的大小写时有效 |
| 交换两数 | `a ^= b; b ^= a; a ^= b;` | 无临时变量，可读性差，且不能用于同一对象 |

`x & (x - 1)` 每次消去最低位的 1，反复执行直到 $x$ 为 0 的操作次数就是二进制中 1 的个数（Brian Kernighan 算法），复杂度与 1 的个数成正比，而非与总位数成正比。

### 3.2 隐式转换、显式转换与求值顺序

混合运算时先做**整型提升**（`char`、`short` 提升为 `int`），再做**寻常算术转换**（向范围更大的类型看齐；同级别有符号与无符号相遇时转为无符号）：

```c
char c = 'A';
int r = c + 1;             /* 提升为 int：66 */
double d = 3 / 2;          /* 整数除法得 1，再转 double：1.0 */
double e = 3 / 2.0;        /* 3 提升为 double：1.5 */
double f = (double)3 / 2;  /* 显式转换同样得到 1.5 */
int t = (int)3.99;         /* 截断为 3 */
```

有符号整数溢出是未定义行为，需要更大范围时改用 `long long`；无符号整数按模 $2^n$ 回绕，定义良好。`&&`、`||`、`?:` 保证有序求值，而函数实参与 `+` 两侧操作数的求值顺序未指定；`i = i++ + 1;`、`a[i] = i++;` 对同一对象既修改又读取，属于未定义行为，必须避免。

## 4. 控制流

### 4.1 选择结构

```c
int score = 87;
if (score >= 90) puts("A");
else if (score >= 60) puts("Pass");
else puts("Fail");
switch (score / 10) {
    case 10: case 9: puts("优秀"); break;
    case 8:          puts("良好"); break;
    default:         puts("其他"); break;
}
```

`switch` 的表达式与 `case` 标签必须是整型，省略 `break` 会继续执行后续分支（fallthrough）。浮点数判断相等应比较差值绝对值与误差 $\varepsilon$，字符串比较应使用 `strcmp`。

### 4.2 循环与跳转

| 循环 | 适用场景 | 特点 |
| :--- | :--- | :--- |
| `while` | 条件先行的未知次数循环 | 可能一次都不执行 |
| `for` | 计数循环、遍历数组 | 初始化、条件、步进集中管理 |
| `do ... while` | 至少执行一次（输入校验、菜单） | 先执行后判断 |

```c
int sum = 0;
for (int i = 1; i <= 100; ++i) sum += i;    /* 5050，验证 n(n+1)/2 */
int n = 0;
do { ++n; } while (n < 5);                   /* n = 5 */
```

等差数列求和公式为 $\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$。`break` 跳出最近循环或 `switch`，`continue` 跳过本轮剩余语句；`goto` 仅建议用于函数末尾的集中错误清理（如统一 `free`、`fclose`）。

循环最常见的三类陷阱需要刻意防范：一是**边界差一**，`<` 与 `<=`、下标从 0 还是从 1 开始，写完循环应先用最小规模（空数组、单元素数组）走一遍；二是**循环体内修改循环变量**，在 `for` 体中再对 `i` 赋值会让步进逻辑失控；三是**浮点循环计数**，`for (double x = 0.0; x != 1.0; x += 0.1)` 因舍入误差可能永不结束，浮点计数应改用整数计数再乘系数，或改用 `<` 加安全间隔判断。

`while` 与 `for` 可以互相改写，但 `for` 把「初始化—条件—步进」集中在头部，更适合一眼看出循环次数的场景；`while (scanf("%d", &x) == 1)` 这类「以输入是否成功作为条件」的写法在交互程序中十分常用，输入结束（EOF）时 `scanf` 返回 `EOF`，循环自然终止。

## 5. 函数、递归、作用域与栈帧

### 5.1 函数与值传递

C 语言采用**值传递**，形参是实参的副本，函数内修改形参不影响调用者；需要修改调用者数据时须传递地址（见进阶教程）。

```c
#include <stdio.h>
int square(int x) { return x * x; }                        /* 定义 */
void swap_wrong(int a, int b) { int t = a; a = b; b = t; } /* 只交换副本 */
int main(void) {
    int a = 3, b = 4;
    swap_wrong(a, b);
    printf("%d %d %d\n", square(a), a, b);   /* 9 3 4 */
}
```

### 5.2 递归与复杂度

递归必须包含**递归基**和**递归步**，例如阶乘 $n! = n \cdot (n-1)!$、$0! = 1! = 1$，时间 $O(n)$、空间 $O(n)$（每层占一个栈帧）。若无记忆化直接写朴素斐波那契递归 $F(n) = F(n-1) + F(n-2)$，则

$$
T(n) = T(n-1) + T(n-2) + O(1) \implies T(n) = O(\varphi^n), \quad \varphi = \frac{1+\sqrt{5}}{2} \approx 1.618
$$

即指数级时间；改为迭代只需 $O(n)$ 时间与 $O(1)$ 空间。递归深度受栈大小限制，无限递归会导致栈溢出。

把简单递归改写为迭代是工程中常见的优化：阶乘可用一个变量累乘，斐波那契可用两个变量滚动向前，都只需 $O(1)$ 空间。并非所有递归都容易消除——树遍历、快速幂这类「先递归再合并」的结构需要显式栈保存中间状态，改写收益有限；判断标准是：递归调用是否为函数体最后一步（尾递归），尾递归最容易转成循环。

### 5.3 栈帧与调用过程

```text
高地址  调用者栈帧 -> 参数（溢出寄存器的部分）-> 返回地址
        -> 保存的 %rbp -> 被调函数局部变量 / 栈金丝雀  低地址
```

调用时参数进入寄存器或栈、返回地址压栈、跳转入口并建立新栈帧；返回时恢复栈指针与 `%rbp` 并跳回返回地址。这解释了局部变量的生命周期、递归的栈深度上限，以及「返回局部变量地址」之所以危险的根源。

### 5.4 作用域与存储类别

| 存储类别 | 作用域 | 生命周期 | 说明 |
| :--- | :--- | :--- | :--- |
| `auto` | 块 | 进入块到离开块 | 局部变量默认类别 |
| `static`（局部） | 块 | 整个程序 | 只初始化一次，跨调用保值，如函数内计数器 |
| `static`（文件） | 文件 | 整个程序 | 内部链接，仅本源文件可见 |
| `extern` | 文件 | 整个程序 | 引用其他编译单元的定义 |
| `register` | 块 | 同 `auto` | 仅提示，C17 起不推荐 |

## 6. 数组与字符串

### 6.1 数组与内存布局

`int a[5]` 是一段连续存储，`a[i]` 等价于 `*(a + i)`，地址为 $\operatorname{base} + i \cdot \operatorname{sizeof}(\text{int})$；二维数组按行主序存放。数组名传给函数时退化为首元素指针，因此必须额外传入长度，且下标不做越界检查。

二维数组作为函数参数时，除第一维外各维长度必须写明，因为编译器需要它计算行地址：

```c
#include <stdio.h>
void print_row_sums(int m[][4], int rows) {   /* 列数 4 不能省略 */
    for (int i = 0; i < rows; ++i) {
        int s = 0;
        for (int j = 0; j < 4; ++j) s += m[i][j];
        printf("%d ", s);
    }
}
int main(void) { int g[2][4] = {{1,2,3,4},{5,6,7,8}}; print_row_sums(g, 2); putchar('\n'); }
```

按行主序意味着 `m[i][j]` 的地址为 $\operatorname{base} + (i \cdot 4 + j) \cdot \operatorname{sizeof}(\text{int})$，列数正是把两个下标折算成一维偏移的关键，缺了它 `m[i]` 的寻址无法进行。C99 起还支持变长数组形参 `void f(int rows, int cols, int m[rows][cols])`，但可移植代码中更推荐直接传首元素指针与两个维度。

```c
#include <stdio.h>
int sum(const int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; ++i) s += a[i];
    return s;
}
int main(void) {
    int a[5] = {1, 2, 3, 4, 5}, m[3][4] = {{0}};
    m[1][2] = 7;
    printf("%d %zu %d\n", sum(a, 5), sizeof a / sizeof a[0], m[1][2]);
}
```

### 6.2 字符串与终止符

字符串是以 `'\0'` 结尾的字符数组：`char s[] = "abc";` 的 `sizeof` 为 4，而 `strlen(s)` 为 3；`const char *p = "abc";` 指向只读区字面量，不可修改。

| 函数（`<string.h>`） | 作用 | 注意事项 |
| :--- | :--- | :--- |
| `strlen` | 统计 `'\0'` 前的字符数 | $O(n)$，不含终止符 |
| `strcmp` | 字典序比较，返回负/零/正 | 不能用 `==` 比较字符串 |
| `strcpy` / `strcat` | 复制 / 拼接 | 不检查容量，易溢出 |
| `strncpy` | 最多复制 `n` 个字符 | 不一定补 `'\0'` |
| `strchr` | 查找字符首次出现 | 返回指针或 `NULL` |

读取一行应使用带容量的 `fgets(buf, sizeof buf, stdin)`，它会保留换行符；`gets` 已在 C11 中移除。写入固定数组时优先使用 `snprintf`、`fgets`、`strncat` 等带边界的函数。

## 7. 结构体、枚举与 typedef

### 7.1 结构体

```c
#include <stdio.h>
#include <string.h>
struct Student { char name[32]; int id; double score; };
int main(void) {
    struct Student s = {"Li Hua", 1001, 92.5};
    struct Student t = s;                 /* 值拷贝 */
    strcpy(t.name, "Zhang San");
    struct Student *p = &t;
    p->id = 1002;                         /* p->id 等价于 (*p).id */
    printf("%s %d %.1f\n", s.name, p->id, p->score);
}
```

结构体赋值为浅拷贝：若成员含指针，两个结构体会指向同一内存。结构体大小不一定等于成员大小之和，编译器会为对齐插入填充字节，例如 `struct { char c; int i; }` 在常见平台上占 8 字节。

### 7.2 枚举与 typedef

```c
enum Color { RED, GREEN = 5, BLUE };   /* RED=0, GREEN=5, BLUE=6 */
typedef struct { double x, y; } Point;
int main(void) {
    enum Color c = BLUE;
    Point a = {1.0, 2.0}, b = a;       /* b 是 a 的副本 */
    return (int)c + (b.x > 0.0);
}
```

枚举为整型常量命名，提升可读性；`typedef` 仅创建类型别名而非新类型，与做文本替换的 `#define` 有本质区别。

结构体在真实项目中常与「标签 + typedef」配合，让声明不必每次写 `struct`：

```c
typedef struct Node {
    int val;
    struct Node *next;        /* 成员引用自身类型时必须用完整标签名 */
} Node;
```

自引用结构体的成员只能是指向同类型的指针——类型尚未定义完成时，指针大小已知而对象大小未知，这正是链表、树等递归数据结构在 C 中的表达方式。C11 起还允许**柔性数组成员**（Flexible Array Member）：结构体最后一个成员写成 `char data[];`，配合 `malloc(sizeof(Node) + n)` 把额外容量紧贴在结构体尾部，实现「一次分配携带变长负载」。

## 8. 格式化输入输出

### 8.1 printf 格式说明符

| 说明符 | 含义与配套类型 | 说明符 | 含义与配套类型 |
| :--- | :--- | :--- | :--- |
| `%d` | `int` | `%u` | `unsigned int` |
| `%ld` / `%lld` | `long` / `long long` | `%zu` | `size_t` |
| `%x` / `%o` | 十六进制 / 八进制 | `%p` | 指针（转 `void *`） |
| `%f` / `%g` | `double`（`float` 提升） | `%e` | 科学计数 |
| `%c` | `char` | `%s` | 以 `'\0'` 结尾的字符串 |

`printf("%8.2f", 3.14159)` 输出宽度 8、保留两位小数的 `    3.14`，`%-8d` 表示左对齐；`%%` 输出百分号。说明符与参数类型不匹配是未定义行为。

### 8.2 scanf 与 snprintf

`scanf` 返回成功赋值的项数，读取 `double` 用 `%lf`、输出用 `%f`；忘记 `&`、`%s` 不限制宽度、失败后未清空输入行都是常见错误：

```c
#include <stdio.h>
int main(void) {
    int n;
    char name[16], buf[8];
    if (scanf("%d %15s", &n, name) != 2) return 1;   /* 失败返回 1 */
    int len = snprintf(buf, sizeof buf, "%s-%d", name, n);
    printf("n=%d buf=%s len=%d\n", n, buf, len);       /* len >= 8 表示被截断 */
}
```

`snprintf` 最多写入 `size - 1` 个字符并补 `'\0'`，返回值是本应写入的长度；返回值不小于 `size` 说明发生截断。

`printf` 与 `scanf` 的返回值本身就是诊断信息：`printf` 返回输出的字符数，`scanf` 返回成功赋值的项数，遇到输入流结束返回 `EOF`。忽略返回值时，输入失败会让变量保持旧值甚至未初始化，后续逻辑全部基于脏数据运行。混用 `scanf("%d")` 与 `fgets` 还有一个隐蔽问题：`%d` 只消费数字，会把换行符留在输入缓冲区，随后的 `fgets` 立刻读到空行；解决办法是在两次读取之间用 `getchar()` 循环吃掉残留字符，或统一改用 `fgets` 加 `sscanf` 解析。

## 9. gcc 与 gdb 基础调试

### 9.1 编译选项与运行期检查

```bash
gcc -std=c17 -Wall -Wextra -Wpedantic -Werror -g -O0 hello.c -o hello
gcc -std=c17 -g -fsanitize=address,undefined hello.c -o hello_asan
```

`-Wall -Wextra` 打开常见警告，`-Werror` 将警告视为错误；`-g` 生成调试信息，`-O0` 便于调试、`-O2` 用于发布；`-fsanitize=address,undefined` 在运行期检查越界、释放后使用与未定义行为。

### 9.2 gdb 常用命令

| 命令 | 缩写 | 作用 |
| :--- | :--- | :--- |
| `break main` | `b` | 在函数或行号处设断点 |
| `run` | `r` | 启动程序 |
| `next` / `step` | `n` / `s` | 单步跳过 / 进入函数 |
| `continue` | `c` | 运行到下一个断点 |
| `print x` | `p` | 打印表达式 |
| `info locals` | 无 | 打印当前栈帧局部变量 |
| `backtrace` | `bt` | 打印调用栈 |
| `x/4dw p` | 无 | 查看指针 `p` 指向的 4 个字 |

典型流程：用 `gdb -q ./hello` 启动后依次执行 `break main`、`run`、`next`、`print sum`、`continue`、`quit`。

### 9.3 一个越界案例

```c
int a[3] = {1, 2, 3};
for (int i = 0; i <= 3; ++i) a[i] = i;   /* i == 3 越界写入 */
```

普通编译下程序可能看似正常，却已破坏相邻栈空间；ASan 会立即报告 `stack-buffer-overflow` 并指出出错行。定位崩溃的通用流程：运行看崩溃信息，用 `backtrace` 找调用栈与行号，用 `info locals` 与 `print` 检查变量，最后对照源码分析越界或空指针；永远不要用「这次能跑」判断内存正确性。

gdb 还提供几个进阶手段：`break 22 if i == 3` 设置条件断点，只在条件成立时停下，免去逐次 `continue`；`watch a[i]` 设置观察点，变量被修改时自动中断，是定位「数据何时被改坏」的利器；`info break` 列出断点、`delete n` 删除指定断点；`up`/`down` 与 `frame n` 在调用栈各帧之间切换检查不同层级的局部变量。程序崩溃后若生成了 core 转储文件，用 `gdb ./app core` 可直接检查崩溃现场，无需复现操作步骤。

## 10. 常见错误与最佳实践

| 错误类型 | 典型现象 | 修复方法 |
| :--- | :--- | :--- |
| `scanf` 漏写 `&` | 崩溃或数据错乱 | 传变量地址，数组名除外 |
| `==` 写成 `=` | 条件恒真 | 开启 `-Wall` 告警 |
| 数组越界 | 数据被改或崩溃 | 循环用严格小于，启用 ASan |
| 读取未初始化变量 | 结果随机 | 声明时立即初始化 |
| 格式化类型不匹配 | 乱码或崩溃 | 严格对齐说明符与类型 |
| 有符号整数溢出 | 符号翻转 | 改用 `long long` 或先检查 |
| 字符串缺终止符 | `strlen` 越界读 | 数组留出 `'\0'` 空间 |

最佳实践：始终用 `-Wall -Wextra -Werror` 构建；声明即初始化；所有输入检查返回值；优先使用带边界的字符串函数；提交前用 ASan 与 UBSan 跑一轮测试。

## 11. 经典算法入门模板

基础教程阶段最值得手写的四段代码是素数判断、排序、二分查找与进制转换，它们覆盖了循环、数组、边界条件与复杂度比较的核心套路。

```c
#include <stdio.h>
#include <stdbool.h>

/* 素数判断：试除到 sqrt(n) 即可，复杂度 O(sqrt(n)) */
bool is_prime(long long n) {
    if (n < 2) return false;
    for (long long i = 2; i * i <= n; ++i)
        if (n % i == 0) return false;
    return true;
}

/* 冒泡排序：每轮把未排序部分的最大值「冒」到末尾，复杂度 O(n^2) */
void bubble_sort(int a[], int n) {
    for (int i = 0; i < n - 1; ++i) {
        bool swapped = false;
        for (int j = 0; j < n - 1 - i; ++j)
            if (a[j] > a[j + 1]) {
                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;
                swapped = true;
            }
        if (!swapped) break;              /* 一轮无交换说明已有序，提前结束 */
    }
}

/* 二分查找：左闭右开区间 [lo, hi)，避免端点混用出错，复杂度 O(log n) */
int binary_search(const int *a, int n, int target) {
    int lo = 0, hi = n;
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;     /* 避免 lo + hi 相加溢出 */
        if (a[mid] == target) return mid;
        if (a[mid] < target) lo = mid + 1; else hi = mid;
    }
    return -1;
}

int main(void) {
    int a[8] = {5, 3, 8, 1, 9, 2, 7, 4};
    bubble_sort(a, 8);
    printf("%d %d %d\n", is_prime(97), binary_search(a, 8, 7), binary_search(a, 8, 6));
    for (int i = 0; i < 8; ++i) printf("%d ", a[i]);   /* 1 2 3 4 5 7 8 9 */
    putchar('\n');
}
```

三个模板各有值得记忆的细节：素数判断用 `i * i <= n` 而不是调用 `sqrt`，避免浮点误差且省去 `<math.h>`；冒泡排序的 `swapped` 标志让已有序输入的最好情况降到 $O(n)$；二分查找采用左闭右开区间与 `lo + (hi - lo) / 2` 的中点写法，这两处正是二分最容易写错的边界。量化对比一下复杂度的威力：$n = 10^4$ 时冒泡约需 $10^8$ 量级的比较，而在 $10^9$ 规模的有序数组中定位一个元素，二分查找也只需约 $\log_2 10^9 \approx 30$ 次比较——规模越大，复杂度差异呈数量级拉开。

进制转换演示「除基取余」与位运算两种视角的等价性：

```c
void print_binary(unsigned int x) {
    for (int k = 31; k >= 0; --k) putchar('0' + (x >> k & 1u));   /* 逐位右移取位输出 */
    putchar('\n');
}
```

## 12. 教材化例题

### 例题 1：闰年判断与月份天数

输入年份与月份（1 到 12），输出该月天数。闰年规则：能被 400 整除，或能被 4 整除但不能被 100 整除。

```c
#include <stdio.h>
int is_leap(int y) { return (y % 400 == 0) || (y % 4 == 0 && y % 100 != 0); }
int days_of_month(int y, int m) {
    static const int days[12] = {31,28,31,30,31,30,31,31,30,31,30,31};
    return (m == 2 && is_leap(y)) ? 29 : days[m - 1];
}
int main(void) {
    int y, m;
    if (scanf("%d %d", &y, &m) != 2 || m < 1 || m > 12) return 1;
    printf("%d\n", days_of_month(y, m));
}
```

<details>
<summary>Check Solution</summary>

逻辑说明：闰年条件是三个整除判断的布尔组合，加括号让优先级意图更清晰；用 `static const` 查表替代 12 个 `case`，只在首次调用时初始化一次；二月在闰年时特判为 29 天；输入阶段同时校验 `scanf` 返回值与月份范围，避免非法下标访问。时间与空间复杂度均为 $O(1)$。

</details>

### 例题 2：递归快速幂

计算 $a^b \bmod m$，其中 $0 \le a, b < 2^{31}$，$1 \le m < 2^{31}$。

```c
#include <stdio.h>
long long mod_pow(long long a, long long b, long long m) {
    if (b == 0) return 1 % m;
    long long half = mod_pow(a, b / 2, m);
    long long res = half * half % m;
    return (b % 2 == 1) ? res * (a % m) % m : res;
}
int main(void) { printf("%lld\n", mod_pow(3, 1000000000LL, 1000000007LL)); }
```

<details>
<summary>Check Solution</summary>

由 $a^b = (a^{\lfloor b/2 \rfloor})^2 \cdot a^{b \bmod 2}$ 得到递推：

$$
\mathrm{pow}(a, b) = \begin{cases} 1, & b = 0 \\ \mathrm{pow}(a, \lfloor b/2 \rfloor)^2 \bmod m, & b \text{ 为偶数} \\ \left(\mathrm{pow}(a, \lfloor b/2 \rfloor)^2 \cdot a\right) \bmod m, & b \text{ 为奇数} \end{cases}
$$

每层把指数减半，递归深度为 $O(\log b)$，时间与空间复杂度均为 $O(\log b)$。取模前对小于 $2^{31}$ 的两个余数相乘，结果小于 $2^{62}$，可用 64 位 `long long` 安全表示。

</details>

### 例题 3：字符串逆置与回文判断

输入一行字符串（长度不超过 1000），输出它的逆置，并判断原串是否为回文串。

```c
#include <stdio.h>
#include <string.h>
int main(void) {
    char buf[1001];
    if (!fgets(buf, sizeof buf, stdin)) return 1;
    size_t len = strcspn(buf, "\r\n");            /* 截断 fgets 保留的换行符 */
    buf[len] = '\0';
    for (size_t i = 0; i < len / 2; ++i) {        /* 双指针原地交换 */
        char t = buf[i]; buf[i] = buf[len - 1 - i]; buf[len - 1 - i] = t;
    }
    puts(buf);
    int ok = 1;
    for (size_t i = 0; ok && i < len / 2; ++i)    /* 回文性在逆置前后不变 */
        if (buf[i] != buf[len - 1 - i]) ok = 0;
    printf("%s\n", ok ? "yes" : "no");
}
```

<details>
<summary>Check Solution</summary>

关键点有三个：`fgets` 会把换行符存入缓冲区，必须用 `strcspn(buf, "\r\n")` 定位并截断，否则逆置会把 `\n` 挪到开头；逆置只需遍历一半长度，`len / 2` 次镜像交换即可完成，复杂度 $O(n)$、空间 $O(1)$；回文判断复用同一对镜像下标 `buf[i]` 与 `buf[len - 1 - i]`，由于「是回文」这一性质在逆置前后不变，逆置之后判断结果与原串一致，无需额外数组。

</details>

### 例题 4：位数与逆序数

输入一个正整数 $n$（$n < 2^{31}$），输出它的十进制位数与逆序数（如 1200 的逆序数为 21，前导零不计）。

```c
#include <stdio.h>
int main(void) {
    long long n;
    if (scanf("%lld", &n) != 1 || n <= 0) return 1;
    int digits = 0;
    long long rev = 0;
    for (; n > 0; n /= 10) {
        rev = rev * 10 + n % 10;    /* 每步把末位追加到结果尾部 */
        ++digits;
    }
    printf("%d %lld\n", digits, rev);
}
```

<details>
<summary>Check Solution</summary>

循环不变量是：执行 $k$ 轮后，`rev` 等于原数末 $k$ 位构成的数，`n` 等于原数去掉末 $k$ 位后的商。`n % 10` 取末位、`n / 10` 去末位、`rev * 10 + d` 把新位追加到尾部，三者组合是十进制分解的标准套路；位数即循环轮次，与以 10 为底的对数相差 1。逆序数最大可达 $10^{10}$ 量级（如 1999999999 逆序后为 9999999991），用 `long long` 存储才稳妥——这正是基础教程反复强调的「先估数量级再选类型」。每轮一次除法与一次乘加，复杂度 $O(\log_{10} n)$。

</details>

## 13. 综合练习

### 练习

**练习 1**：输入整数 $n$（$0 \le n \le 1000$），输出其各位数字之和与十进制位数。

<details>
<summary>Check Solution</summary>

```c
#include <stdio.h>
int main(void) {
    long long n;
    if (scanf("%lld", &n) != 1 || n < 0) return 1;
    if (n == 0) { printf("0 1\n"); return 0; }
    int sum = 0, cnt = 0;
    for (; n > 0; n /= 10) { sum += (int)(n % 10); ++cnt; }
    printf("%d %d\n", sum, cnt);
}
```

零需要单独处理，否则循环一次都不执行，位数会被错误地输出为 0。循环每次取末位并去掉末位，执行次数等于十进制位数。

</details>

**练习 2**：用二维数组打印 $n$ 行杨辉三角（$1 \le n \le 20$），每行元素用空格分隔。

<details>
<summary>Check Solution</summary>

```c
#include <stdio.h>
int main(void) {
    int n, c[20][20] = {0};
    if (scanf("%d", &n) != 1 || n < 1 || n > 20) return 1;
    for (int i = 0; i < n; ++i) {
        c[i][0] = c[i][i] = 1;
        for (int j = 1; j < i; ++j) c[i][j] = c[i - 1][j - 1] + c[i - 1][j];
        for (int j = 0; j <= i; ++j) printf("%d%c", c[i][j], j == i ? '\n' : ' ');
    }
}
```

递推关系为 $C_i^j = C_{i-1}^{j-1} + C_{i-1}^j$，边界 $C_i^0 = C_i^i = 1$。第 20 行最大元素为 $\binom{19}{9} = 92378$，在 `int` 范围内，无需 64 位类型。

</details>

**练习 3**：用 `fgets` 读入一行（长度不超过 1000），统计其中大写字母、小写字母、数字与其他字符的个数并输出。

<details>
<summary>Check Solution</summary>

```c
#include <stdio.h>
#include <string.h>
#include <ctype.h>
int main(void) {
    char buf[1001];
    if (!fgets(buf, sizeof buf, stdin)) return 1;
    int upper = 0, lower = 0, digit = 0, other = 0;
    for (size_t i = 0; i < strlen(buf); ++i) {
        unsigned char c = (unsigned char)buf[i];   /* 传给 ctype 函数前转为 unsigned char */
        if (isupper(c)) ++upper;
        else if (islower(c)) ++lower;
        else if (isdigit(c)) ++digit;
        else ++other;                              /* 换行符也计入 other */
    }
    printf("%d %d %d %d\n", upper, lower, digit, other);
}
```

要点：`ctype.h` 的分类函数要求参数可表示为 `unsigned char` 或 `EOF`，`char` 恰为负值时（如中文字节）直接传入是未定义行为，必须先转换；换行符属于「其他字符」，若不想统计可在循环前用 `strcspn` 截断。单次遍历完成，复杂度 $O(n)$。

</details>
