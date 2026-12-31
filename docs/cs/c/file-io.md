---
title: 文件 I/O 操作 (File I/O)
description: 从 FILE 缓冲模型到二进制读写，掌握 fopen/fread/fwrite/fseek 与错误处理
---

# 文件 I/O 操作：缓冲流模型与二进制读写

> **教材化导言**：C 的 `<stdio.h>` 提供了一套**带缓冲的流 (stream)** 抽象，位于内核系统调用（`read`/`write`）之上。理解缓冲层是关键：`fwrite` 不一定立刻落盘、`fflush` 强制刷出、`fclose` 会刷新并释放资源；文本模式与二进制模式在 Windows 上会转换换行。本页贯穿"打开 - 读写 - 定位 - 关闭"的完整生命周期，并强调**每一个返回值的检查**。

<KnowledgeCard type="info" title="核心定义：流与缓冲">

**流 (stream)** 是 `FILE*` 指向的抽象对象，绑定一个文件描述符与一块**用户态缓冲区**。

$$
\text{用户代码} \xrightarrow{\text{fwrite}} \text{FILE 缓冲区} \xrightarrow{\text{flush/满}} \text{内核缓冲区} \xrightarrow{\text{fsync}} \text{磁盘}
$$

**不变量**：

- 缓冲模式由 `setvbuf` 决定：`_IOFBF`（全缓冲）、`_IOLBF`（行缓冲）、`_IONBF`（无缓冲）。`stdout` 接终端时默认行缓冲，重定向到文件时变为全缓冲。
- `fclose` 会刷新缓冲并关闭 fd；未 `fclose` 就 `exit` 也可能丢失数据。

</KnowledgeCard>

---

## 1. 打开与关闭

```c
#include <stdio.h>

FILE *fopen(const char *path, const char *mode);
int   fclose(FILE *stream);   /* 成功返回 0 */
```

| mode | 语义 | 文件不存在 | 文件存在 |
| :--- | :--- | :--- | :--- |
| `"r"` | 只读 | 失败 | 打开 |
| `"w"` | 只写 | 创建 | **截断清空** |
| `"a"` | 追加 | 创建 | 末尾追加 |
| `"r+"` | 读写 | 失败 | 打开 |
| `"w+"` | 读写 | 创建 | 清空 |
| `"a+"` | 读+追加 | 创建 | 读任意，写末尾 |
| 加 `b` | 二进制 | — | 如 `"rb"` |

<KnowledgeCard type="warning" title="必须检查 fopen 返回值">

```c
FILE *f = fopen("data.bin", "rb");
if (f == NULL) {
    perror("fopen");     /* 打印 "fopen: No such file or directory" */
    return -1;
}
```

`fopen` 失败返回 `NULL`，未检查即 `fread`/`fclose` 会导致**空指针解引用崩溃**。`perror` 与 `strerror(errno)` 用于把 `errno` 转为可读信息。

</KnowledgeCard>

## 2. 读写 API 族

### 2.1 格式化读写

```c
fprintf(f, "%d %s\n", n, name);     /* 写格式化文本 */
fscanf(f, "%d %s", &n, name);       /* 读格式化文本（注意缓冲区溢出风险） */
```

### 2.2 字符 / 行 I/O

```c
int ch = fgetc(f);                  /* 返回 int: EOF 或 unsigned char */
fputc('A', f);
char buf[256];
fgets(buf, sizeof buf, f);          /* 读一行（含换行），自动补 '\0' */
fputs("hello\n", f);
```

<KnowledgeCard type="danger" title="fgets 与缓冲区溢出">

`gets` 已从 C11 移除，因为它**无边界检查**。

`fgets(buf, n, f)` 会限制读取至多 `n-1` 个字符并补 `'\0'`，是安全的替代。**切勿**使用 `gets`。同理，`scanf("%s", ...)` 也不安全；应写 `scanf("%255s", buf)` 限定宽度。

</KnowledgeCard>

### 2.3 二进制块读写

```c
size_t fread(void *ptr, size_t size, size_t nmemb, FILE *f);
size_t fwrite(const void *ptr, size_t size, size_t nmemb, FILE *f);
```

返回**实际读写的元素个数**（不是字节数）。总字节数 $= \text{返回值} \times size$。

<KnowledgeCard type="warning" title="fread 的正确用法">

```c
size_t n = fread(buf, sizeof buf[0], count, f);
if (n < count) {
    if (feof(f))      puts("到达文件末尾");
    else if (ferror(f)) perror("fread");
}
```

**区分 `feof` 与 `ferror`**：`feof` 只在**尝试读越界后**才置位，写成 `while (!feof(f)) { fread(...); use(...); }` 是经典错误——会在最后一次多处理一遍旧数据。**应直接以 `fread` 的返回值控制循环。**

</KnowledgeCard>

## 3. 定位与状态

```c
int  fseek(FILE *f, long offset, int whence);   /* SEEK_SET/CUR/END */
long ftell(FILE *f);                            /* 当前偏移 */
void rewind(FILE *f);                           /* 回到开头并清除错误 */
int  fflush(FILE *f);                           /* 刷新缓冲 */
```

<KnowledgeCard type="tip" title="用 fseek/ftell 求文件大小">

```c
fseek(f, 0, SEEK_END);
long size = ftell(f);
rewind(f);
```

对超大文件（>2GB），`long` 可能溢出，应改用 POSIX 的 `fseeko`/`ftello` 或 `stat`。

</KnowledgeCard>

## 4. 完整示例：文件复制与校验

```c
#include <stdio.h>
#include <stdlib.h>

/* 以固定缓冲区复制文件，返回 0 成功 */
static int copy_file(const char *src, const char *dst)
{
    FILE *in  = fopen(src, "rb");
    FILE *out = (in ? fopen(dst, "wb") : NULL);

    if (!in || !out) { perror("open"); if (in) fclose(in); return -1; }

    unsigned char buf[4096];
    size_t n;
    while ((n = fread(buf, 1, sizeof buf, in)) > 0) {
        if (fwrite(buf, 1, n, out) != n) {   /* 检查短写 */
            perror("fwrite");
            fclose(in); fclose(out);
            return -1;
        }
    }
    if (ferror(in)) { perror("fread"); fclose(in); fclose(out); return -1; }

    fclose(in);
    if (fclose(out) != 0) { perror("fclose"); return -1; }  /* 刷新可能失败 */
    return 0;
}

int main(int argc, char **argv) {
    if (argc != 3) { fprintf(stderr, "usage: %s <src> <dst>\n", argv[0]); return 2; }
    return copy_file(argv[1], argv[2]) == 0 ? 0 : 1;
}
```

**要点**：

- 用 `"rb"`/`"wb"`（二进制）避免 Windows 换行转换。
- `fwrite` 返回值需与请求字节数比对，处理短写。
- `fclose` 的返回值不可忽略——缓冲刷新失败（如磁盘满）只有在此刻才能发现。

## 5. 缓冲行为实测

```c
#include <stdio.h>

int main(void) {
    FILE *f = fopen("out.txt", "w");
    fprintf(f, "line1\n");
    /* 此时数据可能仍在用户缓冲，文件为空 */

    fflush(f);          /* 强制刷出 */
    fclose(f);          /* 再次刷新并关闭 */
    return 0;
}
```

```bash
# 观测 stdout 的缓冲：重定向到文件时会变为全缓冲
strace -e trace=write ./a.out > out.txt
```

<KnowledgeCard type="tip" title="日志丢失的元凶">

守护进程若用 `printf` 输出日志且被重定向到文件，会变为**全缓冲**，程序崩溃时缓冲区内容**未刷出即丢失**。解决：用 `setvbuf(stdout, NULL, _IONBF, 0)` 关闭缓冲，或改用 `stderr`（默认无缓冲），或每次 `fflush`。

</KnowledgeCard>

---

## 6. 教材化例题与解析

### 例题 1：`while(!feof(f))` 为何错误

**题目**：说明下面代码为何会多输出一条记录，并给出正确写法：

```c
while (!feof(f)) {
    fscanf(f, "%d %s", &id, name);
    printf("%d %s\n", id, name);
}
```

<details>
<summary>Check Solution</summary>

**原因**：`feof(f)` 只有在**读取操作跨越文件末尾之后**才返回真。文件末尾那次循环里，`feof` 仍为假，于是进入循环；`fscanf` 读到末尾失败（可能不改变 `id`/`name`），但代码仍打印了**上一轮的旧值或未初始化值**。

**正确写法**——以**读取函数的返回值**为循环条件：

```c
while (fscanf(f, "%d %63s", &id, name) == 2) {
    printf("%d %s\n", id, name);
}
```

**准则**：`feof` 适合**事后诊断**（"是不是读到尾了"），不适合作为**循环条件**。

</details>

### 例题 2：文本与二进制模式的差异

**题目**：在 Windows 上用 `"w"` 写入 `"a\nb"`，文件实际字节是什么？在 Linux 上呢？若用 `"wb"` 呢？

<details>
<summary>Check Solution</summary>

- **Windows 文本模式 `"w"`**：`\n` 被转换为 `\r\n`，文件内容为 `a\r\nb`（4 字节）。
- **Linux 文本模式 `"w"`**：无转换，内容为 `a\nb`（3 字节）。
- **二进制模式 `"wb"`（任何平台）**：不转换，均为 `a\nb`（3 字节）。

**结论**：跨平台二进制/协议数据必须用 `b` 模式，否则在 Windows 上会产生难以察觉的字节差异，破坏文件格式。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：读取不定长文件全部内容

**题目**：用 `fseek`/`ftell`/`fread` 一次性读入整个文件到堆内存（已知大小），并说明其局限性。

<details>
<summary>Check Solution</summary>

```c
#include <stdio.h>
#include <stdlib.h>

char *read_all(const char *path, long *out_len) {
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;

    fseek(f, 0, SEEK_END);
    long len = ftell(f);
    if (len < 0) { fclose(f); return NULL; }
    rewind(f);

    char *buf = malloc((size_t)len + 1);   /* +1 便于加 '\0' */
    if (!buf) { fclose(f); return NULL; }

    size_t got = fread(buf, 1, (size_t)len, f);
    fclose(f);
    buf[got] = '\0';
    if (out_len) *out_len = (long)got;
    return buf;
}
```

**局限**：

- `long` 可能不足以表示超大文件大小；应改用 `off_t`/`stat`。
- 对管道、`/proc` 等**不可 seek** 的文件，`fseek(SEEK_END)` 无效，需逐块读入并动态增长缓冲区。

</details>

### 练习 2：判断 feof/ferror 语义

**题目**：`fread` 返回 0 后，如何区分"正常读到文件末尾"与"发生读错误"？给出判定代码。

<details>
<summary>Check Solution</summary>

```c
size_t n = fread(buf, 1, len, f);
if (n < len) {
    if (feof(f))
        /* 正常：读到文件末尾，文件比 len 短 */
        printf("EOF reached, read %zu bytes\n", n);
    else if (ferror(f))
        /* 异常：I/O 错误 */
        perror("fread");
}
```

**要点**：`feof` 与 `ferror` 是**两个独立的粘滞标志**，一旦置位就不再清除（除非 `clearerr`/`rewind`）。所以必须**先判断哪个为真**，再决定是"正常结束"还是"报错"。二者可能**同时**为真，此时以 `ferror` 优先。

</details>
