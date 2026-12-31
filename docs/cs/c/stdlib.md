---
title: C 标准库详解 (Standard Library)
description: 系统梳理 string.h/stdlib.h/stdio.h/assert.h/ctype.h/math.h 的语义、陷阱与安全替代
---

# C 标准库详解：函数族的语义、陷阱与安全实践

> **教材化导言**：C 标准库是标准的一部分，却常被当作"黑盒"使用。真正理解它，需要知道每个函数的**契约**（前置条件、返回值、失败方式）与**陷阱**（`strcpy` 无边界检查、`strncpy` 不保证补 `'\0'`、`strtok` 不可重入、`atoi` 无法报错、`rand` 质量低劣）。本页按头文件组织函数族，标注每处的 UB / 实现定义边界，并给出工程上推荐的**安全替代**。

<KnowledgeCard type="info" title="核心定义：函数契约与错误约定">

标准库函数的可靠性取决于你遵守其**契约**：

- **返回 `int` 状态的函数**（如 `fclose`、`remove`）：`0` 成功，非零失败。
- **返回值的指针函数**（如 `strstr`、`strchr`）：失败返回 `NULL`。
- **设置 `errno` 的函数**（如 `strtol`、`malloc`、`fopen`）：**仅当返回值指示失败时** `errno` 才有效；成功时 `errno` 可能被置为任意值。

**不变量**：使用任何"写入缓冲区"的函数前，你必须保证目标缓冲区**足够大**——C 标准库**不会**替你检查。

</KnowledgeCard>

---

## 1. `<string.h>`：字符串与内存

### 1.1 长度与比较

```c
size_t strlen(const char *s);              /* 不含 '\0' 的长度，O(n) */
int    strcmp(const char *a, const char *b);  /* <0 / 0 / >0 */
int    strncmp(const char *a, const char *b, size_t n);
```

<KnowledgeCard type="warning" title="strlen 是 O(n)">

`strlen` 遍历到 `'\0'` 为止。在循环中反复调用 `for (i=0; i<strlen(s); i++)` 会退化为 $O(n^2)$。应在循环外缓存长度。

</KnowledgeCard>

### 1.2 拷贝与连接

```c
char *strcpy(char *dst, const char *src);         /* 无边界检查！ */
char *strncpy(char *dst, const char *src, size_t n);
char *strcat(char *dst, const char *src);         /* 无边界检查！ */
char *strncat(char *dst, const char *src, size_t n);
```

<KnowledgeCard type="danger" title="strcpy/strcat 溢出，strncpy 不保证终止">

- `strcpy`/`strcat` 是**缓冲区溢出**的头号来源，禁止用于不可信输入。
- `strncpy(dst, src, n)`：若 `src` 长度 $\ge n$，**不会**写入 `'\0'`，结果不是合法 C 字符串；若不足 `n`，会用 `'\0'` 填充剩余，代价是**额外清零开销**。

**安全替代**（POSIX `strlcpy`/`strlcat`，或手写）：

```c
size_t n = strlen(src);
if (n >= dstsz) { /* 处理截断 */ }
else memcpy(dst, src, n + 1);
```

</KnowledgeCard>

### 1.3 搜索与分词

```c
char *strchr(const char *s, int c);        /* 找字符 */
char *strstr(const char *hay, const char *needle);  /* 找子串 */
char *strtok(char *s, const char *delim);  /* 分词（有状态） */
```

<KnowledgeCard type="warning" title="strtok 的状态陷阱">

`strtok` 内部用**静态变量**保存扫描位置，因此：**不可重入、非线程安全、不能嵌套对两个字符串分词**。

**替代**：

- POSIX 可重入版 `strtok_r(s, delim, &saveptr)`。
- 或自行用 `strspn`/`strcspn` 实现无状态分词。

</KnowledgeCard>

### 1.4 内存操作

```c
void *memcpy(void *dst, const void *src, size_t n);   /* 区域不可重叠 */
void *memmove(void *dst, const void *src, size_t n);  /* 允许重叠 */
void *memset(void *s, int c, size_t n);               /* 按字节填充 */
int   memcmp(const void *a, const void *b, size_t n);
```

<KnowledgeCard type="tip" title="memcpy 与 memmove 的选择">

`memcpy` 假定源与目标**不重叠**（未定义行为否则），故可高速优化；`memmove` 会检测重叠并选择拷贝方向，稍慢但安全。**不确定是否重叠时用 `memmove`。**

`memset` 的第二个参数是 **`int` 但只取低 8 位**：`memset(arr, 1, n)` 把每个字节设为 `0x01`，**不是**把 `int` 数组设为 1。

</KnowledgeCard>

## 2. `<stdlib.h>`：转换、排序与内存

### 2.1 数值转换

```c
int    atoi(const char *s);      /* 无法报错！溢出/非法返回 UB 或 0 */
long   strtol(const char *s, char **end, int base);  /* 可报错 */
double strtod(const char *s, char **end);
```

<KnowledgeCard type="danger" title="禁止用 atoi 处理不可信输入">

`atoi` 在溢出或非法输入时**无法告知错误**，返回值无意义。必须用 `strtol` + `errno` + `end` 检查：

```c
errno = 0;
char *end;
long v = strtol(s, &end, 10);
if (errno == ERANGE)     /* 溢出 */
    /* ... */;
else if (end == s || *end != '\0')  /* 非法字符 */
    /* ... */;
```

</KnowledgeCard>

### 2.2 `qsort` 与 `bsearch`

```c
void qsort(void *base, size_t nmemb, size_t size,
           int (*compar)(const void *, const void *));

void *bsearch(const void *key, const void *base, size_t nmemb, size_t size,
              int (*compar)(const void *, const void *));
```

```c
#include <stdlib.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);    /* 避免相减溢出，返回规范化三值 */
}

int main(void) {
    int v[] = {5, 2, 9, 1, 7};
    size_t n = sizeof v / sizeof v[0];
    qsort(v, n, sizeof v[0], cmp_int);
    /* v = {1, 2, 5, 7, 9} */

    int key = 7;
    int *found = bsearch(&key, v, n, sizeof v[0], cmp_int);  /* 需已排序 */
    return found ? 0 : 1;
}
```

<KnowledgeCard type="warning" title="比较函数的经典 bug">

`return *(int*)a - *(int*)b;` 在差值超出 `int` 范围时**溢出**（UB）。正解是三元比较：

```c
return (x > y) - (x < y);
```

</KnowledgeCard>

### 2.3 随机数、绝对值与退出

```c
int rand(void); void srand(unsigned seed);       /* 质量低，勿用于安全 */
long labs(long); int abs(int);
void exit(int status);  void abort(void);
```

<KnowledgeCard type="danger" title="rand 不是密码学安全的">

`rand()` 实现质量与周期因平台而异，可预测，**绝不能**用于密钥、令牌、nonce。安全场景使用 `getrandom`(Linux 系统调用) 或 `arc4random`。

</KnowledgeCard>

## 3. `<assert.h>`：断言

```c
#include <assert.h>

void f(int *p, size_t n) {
    assert(p != NULL);          /* 调试期检查不变量 */
    assert(n > 0);
    /* ... */
}
```

<KnowledgeCard type="tip" title="assert 与 NDEBUG">

定义 `NDEBUG` 后（如发布编译 `-DNDEBUG`），`assert` 被展开为**空操作**。因此：

- **可以**放：不影响逻辑的**不变量**检查。
- **不可**放：带副作用的表达式（`assert(free(x));` 在发布版会被消除），或依赖它做输入校验的检查。

</KnowledgeCard>

## 4. `<ctype.h>`、`<math.h>`、`<time.h>` 速览

```c
/* ctype：注意参数必须是 unsigned char 或 EOF */
isalpha, isdigit, isspace, tolower, toupper

/* math：记得 -lm 链接 */
double sqrt(double), pow(double,double), fabs(double), floor(double), ceil(double);

/* time */
time_t   time(NULL);
struct tm *localtime(const time_t *t);
size_t   strftime(char *buf, size_t n, const char *fmt, const struct tm *tm);
```

<KnowledgeCard type="warning" title="ctype 的负值 UB">

`isdigit(c)` 等的参数**必须是 `unsigned char` 提升值或 `EOF`**。直接传负的 `char`（如带符号的字节 `0x85`）是 UB。正确写法：

```c
int c = (unsigned char)ch;
if (isdigit(c)) { /* ... */ }
```

</KnowledgeCard>

## 5. 完整示例：健壮的整数解析工具

```c
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <limits.h>

/* 解析十进制整数到 int，返回 0 成功 */
int parse_int(const char *s, int *out) {
    if (!s || !*s) return -1;               /* 空 */

    errno = 0;
    char *end = NULL;
    long v = strtol(s, &end, 10);

    if (errno == ERANGE || v < INT_MIN || v > INT_MAX) return -2;  /* 越界 */
    if (*end != '\0')                                   return -3;  /* 尾随字符 */

    *out = (int)v;
    return 0;
}

int main(void) {
    const char *samples[] = {"42", "  -7", "3.14", "999999999999", ""};
    for (size_t i = 0; i < sizeof samples / sizeof samples[0]; ++i) {
        int v;
        int rc = parse_int(samples[i], &v);
        printf("'%s' -> rc=%d", samples[i], rc);
        if (rc == 0) printf(" value=%d", v);
        puts("");
    }
    return 0;
}
```

**要点**：`errno` 必须在调用前清零；用 `end` 判断尾随字符；用 `INT_MIN/INT_MAX` 二次判定范围（`long` 比 `int` 宽，故 `strtol` 成功后仍需检查是否超出 `int`）。

---

## 6. 教材化例题与解析

### 例题 1：`strncpy` 的终止问题

**题目**：`char dst[4]; strncpy(dst, "hello", 4);` 之后 `dst` 是合法 C 字符串吗？如何安全拷贝？

<details>
<summary>Check Solution</summary>

**不是合法字符串**。`strncpy` 精确拷贝 4 字节 `h e l l`，因源比 `n` 长，**不写 `'\0'`**，故 `dst` 无终止符，后续 `strlen(dst)`/`printf("%s", dst)` 会**越界读取**。

**安全写法**：

```c
char dst[5];                        /* 预留终止符 */
strncpy(dst, "hello", sizeof dst - 1);
dst[sizeof dst - 1] = '\0';         /* 手动补终止符 */
```

或（更清晰）：

```c
snprintf(dst, sizeof dst, "%s", "hello");   /* 截断且总以 '\0' 结尾 */
```

**准则**：`strncpy` 的目标缓冲区大小应**恰好等于 `n`**，且使用后**必须**手动确保 `'\0'`。

</details>

### 例题 2：`memset` 初始化 int 数组

**题目**：`int a[10]; memset(a, 1, sizeof a);` 能否把数组都设为 1？如何正确初始化？

<details>
<summary>Check Solution</summary>

**不能**。`memset` **按字节**填充，第二参数只取低 8 位。每个 `int` 字节都变成 `0x01`，于是小端下一个 `int` 为 `0x01010101 = 16843009`，而非 `1`。

**正确初始化**：

```c
int a[10];
for (size_t i = 0; i < 10; ++i) a[i] = 1;    /* 显式赋值 */

/* 仅当目标为 0 或 -1 时可用 memset： */
memset(a, 0, sizeof a);      /* 全 0，正确 */
memset(a, -1, sizeof a);     /* 全 0xFF = -1，正确（二补码） */
```

**原理**：只有 `0x00` 与 `0xFF` 这两个字节模式在任意宽度整数下语义一致（0 与 -1）。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：实现安全字符串拼接

**题目**：实现 `int safe_append(char *dst, size_t cap, const char *src)`，把 `src` 追加到 `dst` 末尾，返回 0 成功、-1 表示空间不足（不修改 `dst`）。

<details>
<summary>Check Solution</summary>

```c
#include <string.h>

int safe_append(char *dst, size_t cap, const char *src) {
    size_t dl = strlen(dst);
    size_t sl = strlen(src);

    if (dl > cap)          return -1;   /* 防御：dst 本身已越界 */
    if (dl + sl + 1 > cap) return -1;   /* 空间不足（含终止符）*/

    memcpy(dst + dl, src, sl + 1);      /* 拷贝含 '\0' */
    return 0;
}
```

**要点**：先算所需空间 `dl + sl + 1 <= cap`，满足才写入，保证原子性（失败时不改动 `dst`）。用 `memcpy` 一次搬运（已知长度，无需 `strcat` 逐字节扫描）。

</details>

### 练习 2：可重入的分词

**题目**：用 `strtok_r` 把 `"a,b,,c"` 按 `,` 分词并打印。说明为何 `strtok_r` 比 `strtok` 更适合库代码。

<details>
<summary>Check Solution</summary>

```c
#include <stdio.h>
#include <string.h>

int main(void) {
    char line[] = "a,b,,c";        /* 必须是可修改数组 */
    char *save = NULL;
    for (char *tok = strtok_r(line, ",", &save);
         tok != NULL;
         tok = strtok_r(NULL, ",", &save)) {
        printf("[%s]\n", tok);     /* 输出 [a] [b] [c]，空字段被跳过 */
    }
    return 0;
}
```

**为何 `strtok_r` 更优**：状态保存在调用方提供的 `save` 指针里，而非函数内的**静态变量**。这使其：

1. **可重入 / 线程安全**：多个线程/嵌套调用互不干扰。
2. **可并发**：同时解析多个字符串。

注意 `strtok` 系列会**跳过连续分隔符**（空字段被忽略），若需保留空字段应改用 `strsep` 或手写 `strcspn` 循环。

</details>
