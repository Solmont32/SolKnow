---
title: C标准库详解 (Standard Library)
---

# C标准库详解

C标准库提供了大量实用函数，涵盖字符串处理、内存管理、数学计算等。

---

## 1. 字符串处理 (string.h)

```c
// 复制
char* strcpy(char* dest, const char* src);      // 复制字符串
char* strncpy(char* dest, const char* src, size_t n);  // 复制n个字符

// 连接
char* strcat(char* dest, const char* src);      // 连接字符串
char* strncat(char* dest, const char* src, size_t n);

// 比较
int strcmp(const char* s1, const char* s2);     // 比较字符串
int strncmp(const char* s1, const char* s2, size_t n);

// 查找
char* strchr(const char* s, int c);             // 查找字符
char* strstr(const char* haystack, const char* needle);  // 查找子串
char* strtok(char* str, const char* delim);     // 分割字符串

// 其他
size_t strlen(const char* s);                   // 字符串长度
void* memcpy(void* dest, const void* src, size_t n);  // 内存复制
void* memmove(void* dest, const void* src, size_t n); // 可重叠复制
int memcmp(const void* s1, const void* s2, size_t n); // 内存比较
```

---

## 2. 内存管理 (stdlib.h)

```c
// 分配
void* malloc(size_t size);           // 分配内存
void* calloc(size_t nmemb, size_t size);  // 分配并清零
void* realloc(void* ptr, size_t size);    // 重新分配

// 释放
void free(void* ptr);

// 安全使用示例
int* arr = malloc(100 * sizeof(int));
if (!arr) {
    perror("malloc failed");
    exit(EXIT_FAILURE);
}
// 使用arr...
free(arr);
arr = NULL;  // 防止野指针
```

---

## 3. 数学函数 (math.h)

```c
// 三角函数
double sin(double x);
double cos(double x);
double tan(double x);
double atan2(double y, double x);  // 四象限反正切

// 指数对数
double exp(double x);
double log(double x);     // 自然对数
double log10(double x);   // 常用对数
double pow(double x, double y);
double sqrt(double x);

// 取整
double ceil(double x);    // 向上取整
double floor(double x);   // 向下取整
double round(double x);   // 四舍五入

// 其他
double fabs(double x);    // 绝对值
double fmod(double x, double y);  // 浮点取模
```

---

## 4. 实用函数

```c
// 类型转换
int atoi(const char* nptr);
long atol(const char* nptr);
double atof(const char* nptr);
long strtol(const char* nptr, char** endptr, int base);
double strtod(const char* nptr, char** endptr);

// 随机数
int rand(void);           // 0到RAND_MAX
void srand(unsigned int seed);

// 排序与查找
void qsort(void* base, size_t nmemb, size_t size,
           int (*compar)(const void*, const void*));
void* bsearch(const void* key, const void* base, size_t nmemb, size_t size,
              int (*compar)(const void*, const void*));

// 环境
char* getenv(const char* name);
int system(const char* command);
void exit(int status);
void abort(void);
```

---

## 5. 时间日期 (time.h)

```c
time_t time(time_t* timer);           // 获取当前时间
double difftime(time_t end, time_t start);
clock_t clock(void);                   // CPU时间

struct tm* localtime(const time_t* timer);
struct tm* gmtime(const time_t* timer);
size_t strftime(char* s, size_t max, const char* format, const struct tm* tm);

// 使用示例
time_t now = time(NULL);
struct tm* local = localtime(&now);
printf("%04d-%02d-%02d\n", local->tm_year + 1900, local->tm_mon + 1, local->tm_mday);
```
