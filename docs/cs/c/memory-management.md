---
title: 内存管理 (Memory Management)
description: 掌握 malloc/free 语义、堆分配器原理、内存泄漏与悬垂指针的成因与检测
---

# 内存管理：从堆分配器到生存期纪律

> **教材化导言**：C 把内存的所有权完全交给程序员，这既是它的性能优势，也是它的危险源。栈内存随作用域自动释放，而**堆内存必须显式 `free`**——忘记释放是内存泄漏，提前释放再使用是悬垂指针，释放两次是双重释放。本页从 `sbrk`/`mmap` 与分配器的数据结构出发，形式化地给出"每次 `malloc` 必有且仅有一次配对 `free`"这一生存期契约，并给出工程检测手段。

<KnowledgeCard type="info" title="核心定义：动态存储期与配对契约">

`malloc(size)` 返回一块**至少 `size` 字节**、按 `max_align_t` 对齐的可用内存，其**生存期**从分配开始，直到 `free` 调用或程序结束。

生存期契约：

$$
\forall \text{ 指针 } p:\quad \#\{p = \text{malloc}(\cdot)\} = \#\{\text{free}(p)\} = 1
$$

**不变量**：

- 同一指针只能 `free` 一次（否则为双重释放 UB）。
- `free(p)` 之后，`p` 变为**悬垂 (dangling)**，再解引用是 UB。
- 只有 `malloc`/`calloc`/`realloc`/`aligned_alloc` 的返回值（或其原地）才能传给 `free`。

</KnowledgeCard>

---

## 1. 分配器的物理来源

堆内存最终由内核提供，两套系统调用：

- **`brk`/`sbrk`**：移动"程序中断点"，扩展连续的堆段；适合小分配。
- **`mmap`**：映射一段匿名内存；适合大分配（glibc 阈值默认约 128 KB）。

```bash
# 观测：小分配走 brk，大分配走 mmap
strace -e trace=brk,mmap,munmap ./a.out
```

现代分配器（glibc `ptmalloc2`）维护 **free list** 与 **bins**（tcache / fastbin / smallbin / largebin）来复用已释放块，并保存**块头**记录大小与状态。

## 2. 基础 API 语义对照

| 函数 | 初始化 | 额外能力 | 失败返回 |
| :--- | :--- | :--- | :--- |
| `malloc(n)` | **不**清零 | — | `NULL` |
| `calloc(k, n)` | 清零 | 防止整数溢出 | `NULL` |
| `realloc(p, n)` | 保留原内容 | 扩容/缩容、可能搬移 | `NULL`（原块仍在）|
| `free(p)` | — | 释放 | — |
| `aligned_alloc(a, n)` | 不 | 指定对齐（DMA/向量化）| `NULL` |

<KnowledgeCard type="warning" title="realloc 的经典错误">

```c
p = realloc(p, n);   // 危险！
```

若 `realloc` 失败返回 `NULL`，原指针 `p` **丢失**，导致内存泄漏。正确写法：

```c
void *tmp = realloc(p, n);
if (!tmp) { /* 处理错误，p 仍有效 */ }
else      { p = tmp; }
```

</KnowledgeCard>

## 3. 三类内存错误

<KnowledgeCard type="danger" title="必须规避的三类 UB">

1. **内存泄漏 (Leak)**：分配后未释放，堆持续增长。长驻服务会最终 OOM。
2. **悬垂指针 / 释放后使用 (Use-After-Free)**：`free(p)` 后再 `*p` 或 `free(p)`。攻击者常借此劫持控制流。
3. **越界写 (Buffer Overflow)**：写入超出分配边界，破坏相邻块头或返回地址。

</KnowledgeCard>

```c
/* 反例：典型 use-after-free 与越界 */
void bad(void) {
    char *s = malloc(8);
    strcpy(s, "hello");
    free(s);
    puts(s);            /* UB: use-after-free */
}
```

## 4. 完整示例：可增长动态数组

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    int   *data;
    size_t len;
    size_t cap;
} Vec;

static int vec_reserve(Vec *v, size_t need) {
    if (need <= v->cap) return 0;
    size_t ncap = v->cap ? v->cap * 2 : 8;      /* 均摊 O(1)：容量翻倍 */
    while (ncap < need) ncap *= 2;
    int *tmp = realloc(v->data, ncap * sizeof(int));
    if (!tmp) return -1;                        /* 原数据仍有效，不泄漏 */
    v->data = tmp;
    v->cap  = ncap;
    return 0;
}

static int vec_push(Vec *v, int x) {
    if (vec_reserve(v, v->len + 1) != 0) return -1;
    v->data[v->len++] = x;
    return 0;
}

static void vec_free(Vec *v) {
    free(v->data);          /* 配对释放 */
    v->data = NULL;         /* 置空，防止悬垂误用 */
    v->len = v->cap = 0;
}

int main(void) {
    Vec v = {0};
    for (int i = 0; i < 100; ++i)
        if (vec_push(&v, i * i) != 0) { vec_free(&v); return 1; }

    printf("len=%zu cap=%zu last=%d\n", v.len, v.cap, v.data[v.len - 1]);
    vec_free(&v);           /* 全部释放 */
    return 0;
}
```

**复杂度**：翻倍扩容使 $n$ 次 `push` 的总搬移代价为 $\sum 2^i = O(n)$，故**均摊 O(1)**。

## 5. 用 C 模拟 RAII：清理属性

<KnowledgeCard type="tip" title="C 中的自动释放">

GCC/Clang 提供 `__attribute__((cleanup(fn)))`，可在变量离开作用域时自动调用清理函数，模拟 RAII，显著降低泄漏概率：

```c
#define AUTO_FREE __attribute__((cleanup(auto_free_impl)))
static void auto_free_impl(void *p) { free(*(void **)p); }

void f(void) {
    AUTO_FREE char *buf = malloc(256);   /* 作用域结束自动 free */
    /* ... 即使 return / goto 也会释放 ... */
}
```

</KnowledgeCard>

## 6. 检测工具链

| 工具 | 能力 | 用法 |
| :--- | :--- | :--- |
| **Valgrind** | 泄漏、越界、未初始化读 | `valgrind --leak-check=full ./a.out` |
| **ASan** | 编译期插桩，检测 UAF/溢出 | `gcc -fsanitize=address -g` |
| **UBSan** | 检测 UB（溢出、移位、对齐）| `gcc -fsanitize=undefined` |
| **MTE / HWASan** | 硬件级内存标记 (ARM) | 交叉编译开启 |

<KnowledgeCard type="warning" title="asan 与 DMA">

ASan 会改变堆布局与地址，**不能**用于验证依赖固定物理地址或 DMA 对齐的代码。此类场景应使用真实硬件或 `aligned_alloc` + 断言验证对齐。

</KnowledgeCard>

---

## 7. 教材化例题与解析

### 例题 1：诊断重复释放

**题目**：以下代码在第二次 `free` 时可能崩溃，请指出问题与修复方式：

```c
char *a = malloc(16);
char *b = a;
free(a);
free(b);
```

<details>
<summary>Check Solution</summary>

**问题**：`a` 与 `b` 指向**同一块内存**。`free(a)` 已释放该块，`free(b)` 是对同一地址的**双重释放 (double free)**，属 UB，glibc 会以 `double free or corruption` 中止程序。

**修复**：

```c
char *a = malloc(16);
char *b = a;
free(a);
a = NULL;
b = NULL;      /* 释放后立即置空，防止再次使用 */
```

**更稳妥**：明确所有权语义（谁负责释放），避免同一资源被多个别名持有而各自释放。

</details>

### 例题 2：`calloc` 的整数溢出

**题目**：`void *p = calloc(n, size);` 中若 `n * size` 溢出会发生什么？为什么 `calloc` 比 `malloc(n*size)` 更安全？

<details>
<summary>Check Solution</summary>

- `malloc(n * size)`：乘法在 `size_t` 上先行，若发生**回绕**（如 `n=2^32, size=4`），会得到一个**很小的字节数**，但代码却以为拿到了 `n` 个元素的空间，随后写入即**堆溢出**。
- `calloc` 的实现**在内部检查乘法是否溢出**，溢出时返回 `NULL` 而非静默分配过小空间。

**结论**：需要"元素数组"语义时优先用 `calloc`；若用 `malloc`，应先做溢出检查：

```c
if (n && size > SIZE_MAX / n) { /* 溢出，拒绝 */ }
```

</details>

---

## 8. 练习库 (Exercises)

### 练习 1：修复 realloc 泄漏

**题目**：指出并修复下面的内存泄漏：

```c
buf = malloc(old_size);
buf = realloc(buf, new_size);
```

<details>
<summary>Check Solution</summary>

`realloc` 失败返回 `NULL`，覆盖了原 `buf`，导致原内存**永久泄漏且不可寻回**。

```c
void *tmp = realloc(buf, new_size);
if (tmp == NULL) {
    /* 原 buf 仍有效：可选择保留、报错或 free(buf) 后退出 */
    /* 决策取决于程序语义 */
} else {
    buf = tmp;
}
```

**准则**：`realloc` 的返回值**必须**先用临时指针接收，确认非空后再赋回。

</details>

### 练习 2：判断悬垂指针

**题目**：下面函数返回局部数组地址，问题是什么？如何改正？

```c
int *make(void) { int a[10]; return a; }
```

<details>
<summary>Check Solution</summary>

**问题**：`a` 是**自动存储期**（栈）局部数组，函数返回时其栈帧被回收，返回的指针**悬垂**。调用方使用即 UB（且常"看起来正常"，因为栈尚未被覆盖——这正是危险之处）。

**改正方案**：

1. 动态分配（调用方负责释放）：
   ```c
   int *make(void) { return malloc(10 * sizeof(int)); }
   ```
2. 由调用方提供缓冲区：`void make(int *out, size_t n);`
3. 返回 `static` 数组（非线程安全，慎用）。

**工程准则**：**绝不返回指向局部（自动）变量的指针**。

</details>
