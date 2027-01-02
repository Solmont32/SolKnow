---
title: C 语言进阶教程
description: 深入 C 语言的内存模型与工程实践，涵盖指针与多级指针、动态内存与常见错误、函数指针、结构体对齐与联合体、预处理器、文件 I/O、模块化与静态动态库链接、未定义行为、Sanitizer 调试以及一个完整的动态数组项目。
---

# C 语言进阶教程

> **教材化导言**：本教程面向已经掌握 C 语言基础语法、希望写出健壮工程代码的读者。学习目标是建立「程序即内存布局的操纵者」这一心智模型，能够正确管理堆内存、设计跨文件接口、理解从源码到可执行文件与共享库的链接过程，并借助工具定位内存错误与未定义行为。内容范围包括指针与内存模型、动态内存分配、多级指针与函数指针、结构体对齐与联合体、预处理器、文件 I/O、模块化与库、未定义行为、Sanitizer 调试以及一个小型动态数组项目。前置知识为变量、循环、函数、数组与结构体等 C 语言基础内容。

<KnowledgeCard type="info" title="核心定义">

**指针**是保存内存地址的对象，其类型决定了如何解释所指向的内存以及指针算术的步长。**对象生命周期**指一块存储从分配到释放的有效区间：栈对象的生命周期随作用域结束而终止，堆对象的生命周期从 `malloc` 系列函数成功返回开始、到 `free` 结束。C 语言进阶的核心，就是在任意时刻清楚「每个指针指向的对象是否仍然存活、类型是否匹配、由谁负责释放」；三者之一被破坏，程序就会进入未定义行为。

</KnowledgeCard>

## 1. 指针与内存模型

### 1.1 地址、解引用与指针算术

取地址运算符 `&` 得到对象地址，解引用运算符 `*` 访问指针所指对象。指针算术按所指类型的大小缩放：

$$
\operatorname{addr}(p + k) = \operatorname{addr}(p) + k \cdot \operatorname{sizeof}(*p)
$$

```c
#include <stdio.h>
int main(void) {
    int x = 42, *p = &x;
    *p = 43;
    int a[5] = {10, 20, 30, 40, 50}, *q = a + 2;
    printf("%d %d %td\n", x, *q, q - a);   /* 43 30 2 */
}
```

指针只有指向同一数组（含尾后位置）时才允许相减与比较，否则是未定义行为。`void *` 可与任意对象指针相互转换，但不能直接解引用或做算术；`NULL` 表示空指针，解引用前必须判空。

### 1.2 进程的内存布局

```text
高地址  [栈 stack] 局部变量与调用帧（向下增长）；[堆 heap] malloc 系列分配（向上增长）
        [BSS/数据段] 未初始化与已初始化的全局、静态变量
        [只读段] 字符串字面量、const 全局对象；低地址 [代码段] 机器指令
```

字符串字面量 `"abc"` 位于只读段，通过 `char *p = "abc"; p[0] = 'x';` 修改它是未定义行为，声明为 `const char *` 可让编译器提前拦截。

### 1.3 const 指针与复合声明

| 声明 | 含义 | 可否改指向 | 可否改对象 |
| :--- | :--- | :--- | :--- |
| `const int *p` | 指向只读 `int` 的指针 | 可以 | 不可以 |
| `int *const p` | 指向 `int` 的只读指针 | 不可以 | 可以 |
| `const int *const p` | 两者都不可变 | 不可以 | 不可以 |
| `int *a[3]` | 指针数组：3 个 `int *` | 元素可改 | 所指可改 |
| `int (*p)[3]` | 数组指针：指向 `int[3]` | 可以 | 元素可改 |

记忆方法：从变量名出发，先看右边再看左边。`int *a[3]` 中 `a` 先与 `[]` 结合，故是数组；`int (*p)[3]` 中 `p` 先与 `*` 结合，故是指针。

## 2. 动态内存分配与常见错误

### 2.1 malloc、calloc、realloc 与 free

| 函数（`<stdlib.h>`） | 作用 | 要点 |
| :--- | :--- | :--- |
| `malloc(n)` | 分配 `n` 字节 | 内容未初始化；失败返回 `NULL` |
| `calloc(n, size)` | 分配 `n` 个对象并清零 | 会检查乘法溢出，适合数组 |
| `realloc(p, n)` | 调整已分配块大小 | 可能搬移内存；失败返回 `NULL` 且原块仍有效 |
| `free(p)` | 释放堆块 | `free(NULL)` 安全；重复释放是未定义行为 |

推荐写法 `p = malloc(n * sizeof *p)`，把 `sizeof` 作用于解引用表达式，类型变化时无需修改。分配后必须判空；`realloc` 必须先用临时指针接收，例如 `int *tmp = realloc(arr, new_n * sizeof *tmp); if (tmp == NULL) return -1; arr = tmp;`，这样失败时原指针不会丢失。

### 2.2 常见内存错误

| 错误 | 现象 | 根因与修复 |
| :--- | :--- | :--- |
| 内存泄漏 | 长期运行占用持续增长 | 每条分配路径都要有对应 `free` |
| 堆缓冲区越界 | 静默破坏数据或崩溃 | 分配长度与下标条件严格校验 |
| 释放后使用（UAF） | 读到被覆盖的数据 | `free` 后立即把指针置为 `NULL` |
| 重复释放 | 堆结构损坏 | 唯一所有权原则，释放后置空 |
| 未初始化读取 | 结果随机 | 用 `calloc` 或在 `malloc` 后清零 |
| 返回局部数组地址 | 悬空指针 | 返回堆内存或由调用者传入缓冲区 |

## 3. 多级指针与函数指针

### 3.1 二级指针修改调用者的指针

需要在函数内改变调用者的指针本身时，传入指针的地址：

```c
#include <stdlib.h>
int make_array(int **out, size_t n) {
    int *p = calloc(n, sizeof *p);
    if (p == NULL) return -1;
    *out = p;   /* 通过二级指针写回；调用者负责 free(a) */
    return 0;
}
```

### 3.2 函数指针、回调与 qsort

函数名在表达式中退化为函数指针。`int (*op)(int, int)` 表示 `op` 是指向「接收两个 `int`、返回 `int`」的函数指针；建议用 `typedef` 命名，并用函数指针数组实现分派表：

```c
#include <stdio.h>
typedef int (*binop_t)(int, int);
int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }
int apply(const int *a, int n, int (*f)(int)) {
    int s = 0;
    for (int i = 0; i < n; ++i) s += f(a[i]);
    return s;
}
int twice(int x) { return 2 * x; }
int main(void) {
    binop_t table[2] = {add, mul};
    int a[] = {1, 2, 3};
    printf("%d %d %d\n", table[0](2, 3), table[1](2, 3), apply(a, 3, twice));
}
```

标准库 `qsort(base, count, size, cmp)` 接收比较函数 `int cmp(const void *, const void *)`，要求比较器构成严格弱序，且不能写成 `return a - b;` 以免整数溢出。函数指针能解耦调用方与实现方，是 C 语言实现多态与回调的基础。

## 4. 结构体对齐、位域与联合体

### 4.1 对齐规则与填充

编译器保证每个成员的偏移是其对齐数（通常等于自身大小，且不超过平台最大对齐）的整数倍，并使结构体总大小是最大对齐数的整数倍：

$$
\operatorname{align\_up}(x, a) = \left\lceil \frac{x}{a} \right\rceil \cdot a
$$

```c
#include <stdio.h>
#include <stddef.h>
struct S { char c; int i; char d; };
struct T { int i; char c; char d; };
int main(void) {
    printf("%zu %zu %zu\n", sizeof(struct S), offsetof(struct S, i), sizeof(struct T));
}
```

在常见平台上 `struct S` 的布局是：`c` 在偏移 0，1 到 3 为填充，`i` 在偏移 4，`d` 在偏移 8，尾部填充使总大小为 12；而 `struct T` 仅占 8 字节。把对齐要求大的成员放在前面可以减小尺寸。`#pragma pack(1)` 能取消填充，但会产生未对齐访问，跨平台协议应使用显式序列化。

### 4.2 位域与联合体

位域把整数成员按位划分，例如 `struct Flags { unsigned ready : 1; unsigned mode : 3; unsigned count : 4; };`，适合状态标志，但位序与是否跨存储单元由实现定义，不能用于可移植的二进制格式。

联合体的所有成员共享同一存储，例如 `union Value { int i; double d; unsigned char bytes[8]; };`，大小由最大成员决定。通过联合体读取非活跃成员属于实现定义的 type punning；标准允许的按字节观察方式是 `memcpy` 到字符数组，如用 `memcpy(buf, &v, sizeof v)` 观察 `double` 的字节表示。

## 5. 预处理器与宏

### 5.1 包含与条件编译

`#include "x.h"` 先搜索当前文件目录，`#include <x.h>` 搜索系统头文件目录。每个头文件都应使用包含守卫防止重复展开，形如 `#ifndef VEC_H`、`#define VEC_H`、声明内容、`#endif` 四段结构。

条件编译常用 `#if defined(DEBUG)`、`#ifdef`、`#ifndef`、`#else`、`#endif`。预定义宏 `__FILE__`、`__LINE__`、`__func__` 便于日志定位；`_Static_assert(expr, "msg")` 在编译期检查常量条件，例如断言假设的数据类型大小。

### 5.2 宏陷阱与正确写法

宏是文本替换，不会先计算参数值：

```c
#define SQUARE_BAD(x) x * x      /* SQUARE_BAD(1 + 2) 展开为 1 + 2 * 1 + 2 */
#define SQUARE(x) ((x) * (x))    /* 每个参数与整体都加括号 */
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define ARRAY_SIZE(a) (sizeof(a) / sizeof((a)[0]))
#define LOG(fmt, ...) fprintf(stderr, "[%s:%d] " fmt "\n", __FILE__, __LINE__, ##__VA_ARGS__)
```

- 即使加了括号，`SQUARE(i++)` 仍会自增两次，带副作用的参数不能传给宏。
- 多语句宏包成 `do { ... } while (0)`，才能在 `if` 语句中当作单条语句使用。
- `#x` 把参数转成字符串字面量，`a##b` 拼接记号，`#undef` 取消宏定义；能用 `static inline` 函数与 `enum`、`const` 替代函数宏时优先替代，以获得类型检查与调试信息。

## 6. 文件 I/O 与错误处理

### 6.1 流与文件操作

| 模式 | 含义 | 模式 | 含义 |
| :--- | :--- | :--- | :--- |
| `"r"` | 只读文本，文件须存在 | `"w"` | 只写文本，清空或创建 |
| `"a"` | 追加文本 | `"r+"` | 读写，文件须存在 |
| `"rb"` / `"wb"` | 二进制只读 / 只写 | `"ab"` | 二进制追加 |

常用函数：`fopen`/`fclose`、`fgetc`/`fputc`、`fgets`/`fputs`、`fread`/`fwrite`、`fseek`/`ftell`、`fflush`、`feof`/`ferror`。`fread`/`fwrite` 返回成功读写的数据项个数；判断文件结束应检查返回值，而不是以 `feof` 作为循环条件。

```c
#include <stdio.h>
#include <errno.h>
#include <string.h>
int copy_file(const char *src, const char *dst) {
    FILE *in = fopen(src, "rb"), *out = in ? fopen(dst, "wb") : NULL;
    if (in == NULL || out == NULL) {
        fprintf(stderr, "open: %s\n", strerror(errno));
        if (in) fclose(in); if (out) fclose(out); return -1;
    }
    char buf[4096]; size_t n; int rc = 0;
    while ((n = fread(buf, 1, sizeof buf, in)) > 0)
        if (fwrite(buf, 1, n, out) != n) { rc = -1; break; }
    if (ferror(in) || fclose(out) != 0) rc = -1;   /* 读错误与刷新失败都要检查 */
    fclose(in);
    return rc;
}
```

### 6.2 错误处理约定

- 系统调用与标准库函数通过返回值报告失败，详情保存在 `errno` 中，可用 `perror` 或 `strerror(errno)` 转成可读文本；只对确实失败的调用读取 `errno`。
- 释放资源采用与获取相反的顺序，配合 `goto` 清理模式，确保每条错误路径都释放已获得的 `FILE *` 与堆内存。

## 7. 模块化、头文件与库

### 7.1 声明与定义分离

头文件只放声明（函数原型、类型、宏、`extern` 变量声明），源文件放定义；只在本文件使用的辅助函数声明为 `static`，获得内部链接，避免符号冲突。头文件应自包含且可被多次包含：

```c
/* vec.h */
#ifndef VEC_H
#define VEC_H
#include <stddef.h>
int vec_sum(const int *a, size_t n);
#endif
/* vec.c */
#include "vec.h"
int vec_sum(const int *a, size_t n) {
    int s = 0;
    for (size_t i = 0; i < n; ++i) s += a[i];
    return s;
}
```

### 7.2 静态库、动态库与链接

```bash
gcc -std=c17 -Wall -Wextra -c vec.c -o vec.o && gcc main.c vec.o -o app
ar rcs libvec.a vec.o && gcc main.c -L. -lvec -o app_static        # 静态库
gcc -fPIC -c vec.c -o vec_pic.o && gcc -shared -o libvec.so vec_pic.o
gcc main.c -L. -lvec -Wl,-rpath,'$ORIGIN' -o app_dyn                # 动态库
```

| 特性 | 静态库 `.a` | 共享库 `.so` |
| :--- | :--- | :--- |
| 链接时机 | 链接期把用到的目标文件复制进可执行文件 | 链接期只记录依赖，加载期由动态链接器映射 |
| 可执行文件大小 | 较大 | 较小 |
| 库更新 | 需重新链接 | 替换 `.so` 即可生效（保持 ABI 兼容） |
| 运行期依赖 | 无 | 需要 `rpath`、`LD_LIBRARY_PATH` 或系统路径找到库 |
| 典型用途 | 单体部署、无依赖分发 | 多程序共享、插件系统 |

动态库还可通过 `dlopen`、`dlsym`、`dlclose`（链接时加 `-ldl`）在运行期按名称加载符号，实现插件机制，但调用方需自行处理符号不存在与版本不匹配。

## 8. 未定义行为与可移植性

### 8.1 未定义行为及其危险

**未定义行为（UB）**是指标准对程序行为不作任何要求：编译器可以假定它永不发生，并据此删除检查、重排语句甚至生成任意代码。常见 UB 包括数组越界、解引用空指针或悬空指针、有符号整数溢出、移位位数超出宽度或有符号左移、读取未初始化对象、违反严格别名规则、在同一表达式中多次修改同一对象。

```c
int abs_bad(int x) { return (x < 0) ? -x : x; }  /* x 为 INT_MIN 时 -x 溢出，属于 UB */
int always_true(int x) { return x + 1 > x; }     /* 编译器可假定不溢出，直接优化为 1 */
```

同一程序在 `-O0` 下可能得到「预期」结果，在 `-O2` 下却行为诡异，这正是 UB 最危险之处。任何依赖未定义行为的代码都没有正确性可言，必须通过改写消除。

### 8.2 可移植性要点

- 用 `<stdint.h>` 的 `int32_t`、`uint64_t` 等固定宽度类型，替代依赖平台宽度的 `long`。
- `char` 是否有符号由实现决定，处理字节时显式使用 `unsigned char`，传给 `ctype.h` 函数前先转换。
- 字节序不可假设：整数 `1` 在内存中最低地址字节为 `1` 是小端，为 `0` 是大端，可用 `unsigned char b; memcpy(&b, &v, 1);` 判断。
- 不要用 `fwrite` 直接写出含指针或位域的结构体作为文件格式，应逐字段按明确字节序序列化；C99 起整数除法向零截断，余数符号随被除数，浮点数不要直接用 `==` 比较。

## 9. Sanitizer 与调试案例

### 9.1 工具命令

```bash
gcc -g -O1 -fsanitize=address,undefined -fno-omit-frame-pointer demo.c -o demo_asan
gcc -g -O1 -fsanitize=thread demo.c -o demo_tsan   # 仅检数据竞争，单独编译
valgrind --leak-check=full --error-exitcode=1 ./demo
```

AddressSanitizer（ASan）在编译期插桩，检查堆/栈/全局越界、释放后使用与双重释放；LeakSanitizer 通常随 ASan 开启，报告未释放内存；UBSan 检查未定义行为；ThreadSanitizer（TSan）检查数据竞争，不能与 ASan 同时使用。Valgrind 无需重新编译，但运行较慢。

### 9.2 两个典型案例

```c
#include <stdlib.h>
int main(void) {
    int *p = malloc(4 * sizeof *p);
    p[4] = 1;                 /* 越界写：heap-buffer-overflow */
    free(p);
    return p[0];              /* 释放后使用：heap-use-after-free */
}
```

运行 ASan 版本会立即在第一处越界处终止并打印 `heap-buffer-overflow` 与栈回溯；删去越界写后会报告 `heap-use-after-free`；若两处都删去但忘记 `free`，程序退出时报告 `LeakSanitizer: detected memory leaks` 并给出分配位置。排查顺序：读报告中的错误类型、出错地址与分配/释放栈回溯，回到源码核对下标、生命周期与释放路径，修复后重新用 Sanitizer 验证。

## 10. 项目示例：小型动态数组

下面实现一个带自动扩容的 `int` 动态数组，演示接口设计、容量倍增、错误处理与资源释放。

```c
/* vec.h */
#ifndef VEC_H
#define VEC_H
#include <stddef.h>
typedef struct { int *data; size_t size, cap; } Vec;
void vec_init(Vec *v);
int  vec_push(Vec *v, int x);          /* 成功返回 0，失败返回 -1 */
void vec_free(Vec *v);
#endif
```

```c
/* vec.c */
#include "vec.h"
#include <stdlib.h>
void vec_init(Vec *v) { v->data = NULL; v->size = v->cap = 0; }
void vec_free(Vec *v) { free(v->data); v->data = NULL; v->size = v->cap = 0; }
int vec_push(Vec *v, int x) {
    if (v->size == v->cap) {
        size_t ncap = v->cap ? v->cap * 2 : 4;
        int *nd = realloc(v->data, ncap * sizeof *nd);
        if (nd == NULL) return -1;     /* 失败不改变原数组 */
        v->data = nd; v->cap = ncap;
    }
    v->data[v->size++] = x;
    return 0;
}
```

```c
/* main.c */
#include <stdio.h>
#include "vec.h"
int main(void) {
    Vec v; vec_init(&v);
    for (int i = 0; i < 10; ++i) if (vec_push(&v, i * i) != 0) { vec_free(&v); return 1; }
    for (size_t i = 0; i < v.size; ++i) printf("%d ", v.data[i]);
    putchar('\n'); vec_free(&v); return 0;
}
```

```bash
gcc -std=c17 -Wall -Wextra -g -fsanitize=address,undefined main.c vec.c -o vec_demo
```

**扩容的摊还分析**：容量从 4 开始按 $c_k = 4 \cdot 2^k$ 倍增，在大小为 $n$ 时复制元素的总次数为

$$
\sum_{k=0}^{m-1} c_k = 4(2^m - 1) < 2n \implies \text{每次 push 的摊还代价} = O(1)
$$

`vec_free` 把指针置空防止误用悬空指针；`vec_push` 先把 `realloc` 的返回值交给临时指针，失败时仍保留原数组，满足强异常安全；接口用 `size_t` 表示下标、用返回值报告错误。

## 11. 教材化例题

### 例题 1：动态字符串拼接

实现 `int append(char **dst, const char *src)`，把 `src` 追加到动态字符串 `*dst` 末尾，初始 `*dst` 可为 `NULL`，成功返回 0，失败返回 -1。

```c
#include <stdlib.h>
#include <string.h>
int append(char **dst, const char *src) {
    size_t n1 = *dst ? strlen(*dst) : 0, n2 = strlen(src);
    char *tmp = realloc(*dst, n1 + n2 + 1);   /* realloc(NULL, n) 等价于 malloc */
    if (tmp == NULL) return -1;
    memcpy(tmp + n1, src, n2 + 1);            /* 连同终止符 '\0' 一起复制 */
    *dst = tmp;
    return 0;
}
/* 用法：char *s = NULL; append(&s, "Sol"); append(&s, "Know"); puts(s); free(s); */
```

<details>
<summary>Check Solution</summary>

要点：用二级指针把新地址写回调用者的指针；`n1 + n2 + 1` 为终止符预留一个字节；`memcpy` 复制 `n2 + 1` 字节恰好包含 `'\0'`；`realloc` 失败时原指针未变，由调用者在错误分支释放。设追加字符总数为 $N$，每次追加都是线性拷贝，最坏时间 $O(N^2)$；若需频繁追加，可维护容量并按倍增策略扩容，使摊还代价降为 $O(N)$。

</details>

### 例题 2：用 qsort 回调排序结构体

对学生数组按成绩降序排序，成绩相同按姓名字典序升序。

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { char name[16]; int score; } Stu;
int cmp_by_score(const void *pa, const void *pb) {
    const Stu *a = pa, *b = pb;
    if (a->score != b->score) return (a->score < b->score) ? 1 : -1;  /* 降序 */
    return strcmp(a->name, b->name);
}
int main(void) {
    Stu a[] = {{"Bob", 90}, {"Alice", 95}, {"Cindy", 90}};
    qsort(a, 3, sizeof a[0], cmp_by_score);
    for (int i = 0; i < 3; ++i) printf("%s %d\n", a[i].name, a[i].score);
}
```

<details>
<summary>Check Solution</summary>

输出依次为 `Alice 95`、`Bob 90`、`Cindy 90`。要点：回调参数必须是 `const void *` 并在函数内转回 `const Stu *`；比较器返回负数、零、正数分别表示小于、等价、大于，且必须构成严格弱序；用条件判断而非 `a->score - b->score`，避免大整数相减溢出；`sizeof a[0]` 作为元素大小传给 `qsort`，回调无需知道数组类型。`qsort` 平均时间复杂度 $O(n \log n)$。

</details>

## 12. 综合练习

### 练习

**练习 1**：实现 `char *my_strdup(const char *s)`，复制字符串到新分配的堆内存；输入为 `NULL` 返回 `NULL`，分配失败返回 `NULL` 且不泄漏内存。

<details>
<summary>Check Solution</summary>

```c
#include <stdlib.h>
#include <string.h>
char *my_strdup(const char *s) {
    if (s == NULL) return NULL;
    size_t len = strlen(s) + 1;          /* 含终止符 */
    char *p = malloc(len);
    if (p == NULL) return NULL;
    memcpy(p, s, len);
    return p;
}
```

要点：先判空再求长度；`strlen(s) + 1` 预留终止符；`malloc` 后立即判空；用 `memcpy` 一次复制完成；调用者负责 `free` 返回值。字符串长度为 $n$ 时时间与空间均为 $O(n)$。

</details>

**练习 2**：指出下面片段中的未定义行为并给出修正：`int *f(void) { int x = 5; return &x; }`，主函数中 `int *p = f(); int a[3] = {0}; a[3] = *p + 1;`。

<details>
<summary>Check Solution</summary>

两处错误：其一，`f` 返回局部变量 `x` 的地址，函数返回后栈帧失效，`p` 是悬空指针，解引用 `*p` 是未定义行为；其二，`a[3]` 越界写入，同样是未定义行为。修正方式：`f` 改为通过输出参数写入调用者提供的存储，或返回 `malloc` 分配的堆内存并由调用者释放；数组写入改为合法下标，例如写入 `a[2]` 或把数组长度改为 4。定位时先用 `-Wall -Wextra` 发现「返回局部变量地址」告警，再用 ASan 捕获越界与悬空指针访问。

</details>
