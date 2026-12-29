---
title: 结构体与联合体 (Structures & Unions)
---

# 结构体与联合体

结构体(struct)和联合体(union)是C语言中用于组合不同数据类型的复合数据类型。

---

## 1. 结构体 (struct)

### 1.1 定义与使用

```c
// 结构体定义
struct Student {
    char name[50];
    int age;
    float score;
};

// 声明变量
struct Student s1;
struct Student s2 = {"张三", 20, 85.5};

// typedef简化
typedef struct {
    int x;
    int y;
} Point;

Point p1 = {10, 20};
```

### 1.2 内存对齐

```c
struct Example {
    char c;    // 1字节
    int i;     // 4字节（需4字节对齐）
    short s;   // 2字节
};
// 实际占用: 12字节 (非 1+4+2=7)
// 布局: [c][pad][pad][pad][i][i][i][i][s][s][pad][pad]
```

**对齐规则**：
1. 成员按自身大小对齐
2. 结构体总大小是最大成员大小的倍数
3. 可用 `__attribute__((packed))` 取消对齐

---

## 2. 联合体 (union)

### 2.1 定义与使用

```c
union Data {
    int i;
    float f;
    char str[4];
};

union Data d;
d.i = 10;      // 此时f和str的值不确定
printf("%f", d.f);  // 危险！需要重新赋值
```

### 2.2 特点

- 所有成员共享同一块内存
- 大小等于最大成员的大小
- 同一时刻只能有效使用一个成员

### 2.3 应用场景

```c
// 类型双关：以不同方式解释同一块内存
union {
    float f;
    struct {
        unsigned mantissa : 23;
        unsigned exponent : 8;
        unsigned sign : 1;
    } bits;
} float_view;

float_view.f = 3.14f;
printf("Sign: %d\n", float_view.bits.sign);
```

---

## 3. 位域 (Bit Fields)

```c
struct Flags {
    unsigned is_active : 1;  // 1位
    unsigned priority : 3;   // 3位 (0-7)
    unsigned category : 4;   // 4位 (0-15)
};

struct Flags f = {1, 5, 10};
printf("Size: %zu\n", sizeof(f));  // 通常1-4字节
```

---

## 4. 链表实现示例

```c
typedef struct Node {
    int data;
    struct Node* next;
} Node;

// 创建节点
Node* create_node(int data) {
    Node* node = (Node*)malloc(sizeof(Node));
    node->data = data;
    node->next = NULL;
    return node;
}

// 插入节点
void insert(Node** head, int data) {
    Node* new_node = create_node(data);
    new_node->next = *head;
    *head = new_node;
}

// 释放链表
void free_list(Node* head) {
    while (head) {
        Node* temp = head;
        head = head->next;
        free(temp);
    }
}
```
