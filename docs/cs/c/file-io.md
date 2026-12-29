---
title: 文件I/O操作 (File I/O)
---

# 文件I/O操作

C语言提供了丰富的文件操作函数，从标准I/O到系统级I/O。

---

## 1. 标准I/O (stdio)

### 1.1 文件打开与关闭

```c
FILE* fopen(const char* path, const char* mode);
int fclose(FILE* stream);
```

| 模式 | 说明 |
|------|------|
| "r" | 只读 |
| "w" | 只写（清空或创建） |
| "a" | 追加 |
| "r+" | 读写（文件必须存在） |
| "w+" | 读写（清空或创建） |
| "a+" | 读追加 |
| "b" | 二进制模式（如"rb"） |

### 1.2 读写函数

```c
// 字符I/O
int fgetc(FILE* stream);
int fputc(int c, FILE* stream);

// 字符串I/O
char* fgets(char* s, int size, FILE* stream);
int fputs(const char* s, FILE* stream);

// 格式化I/O
int fprintf(FILE* stream, const char* format, ...);
int fscanf(FILE* stream, const char* format, ...);

// 二进制I/O
size_t fread(void* ptr, size_t size, size_t nmemb, FILE* stream);
size_t fwrite(const void* ptr, size_t size, size_t nmemb, FILE* stream);
```

### 1.3 文件定位

```c
int fseek(FILE* stream, long offset, int whence);
long ftell(FILE* stream);
void rewind(FILE* stream);

// whence值
SEEK_SET  // 文件开头
SEEK_CUR  // 当前位置
SEEK_END  // 文件结尾
```

### 1.4 示例

```c
// 复制文件
int copy_file(const char* src, const char* dst) {
    FILE* fin = fopen(src, "rb");
    FILE* fout = fopen(dst, "wb");

    if (!fin || !fout) return -1;

    char buffer[4096];
    size_t n;
    while ((n = fread(buffer, 1, sizeof(buffer), fin)) > 0) {
        fwrite(buffer, 1, n, fout);
    }

    fclose(fin);
    fclose(fout);
    return 0;
}

// 读取整个文件
char* read_file(const char* path, size_t* size) {
    FILE* fp = fopen(path, "rb");
    if (!fp) return NULL;

    fseek(fp, 0, SEEK_END);
    *size = ftell(fp);
    rewind(fp);

    char* buffer = malloc(*size + 1);
    fread(buffer, 1, *size, fp);
    buffer[*size] = '\0';

    fclose(fp);
    return buffer;
}
```

---

## 2. 系统级I/O

```c
#include <fcntl.h>
#include <unistd.h>

int open(const char* pathname, int flags, mode_t mode);
ssize_t read(int fd, void* buf, size_t count);
ssize_t write(int fd, const void* buf, size_t count);
off_t lseek(int fd, off_t offset, int whence);
int close(int fd);
```

| 标志 | 说明 |
|------|------|
| O_RDONLY | 只读 |
| O_WRONLY | 只写 |
| O_RDWR | 读写 |
| O_CREAT | 不存在则创建 |
| O_TRUNC | 清空文件 |
| O_APPEND | 追加模式 |

```c
// 示例：系统调用复制
int copy_syscall(const char* src, const char* dst) {
    int fd_in = open(src, O_RDONLY);
    int fd_out = open(dst, O_WRONLY | O_CREAT | O_TRUNC, 0644);

    char buf[4096];
    ssize_t n;
    while ((n = read(fd_in, buf, sizeof(buf))) > 0) {
        write(fd_out, buf, n);
    }

    close(fd_in);
    close(fd_out);
    return 0;
}
```

---

## 3. 标准流

```c
FILE* stdin;   // 标准输入
FILE* stdout;  // 标准输出
FILE* stderr;  // 标准错误

// 重定向
freopen("input.txt", "r", stdin);
freopen("output.txt", "w", stdout);
```
