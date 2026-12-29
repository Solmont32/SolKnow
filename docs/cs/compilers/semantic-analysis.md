---
title: 语义分析与中间代码 (Semantic Analysis & IR)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { CheckCircle, Layers, GitCommit, Type } from 'lucide-react';

# 语义分析与中间代码

语义分析检查程序的语义正确性（如类型检查），并生成中间表示(IR)供后续优化和代码生成使用。

---

## 1. 语义分析

### 1.1 主要任务

| 任务 | 说明 | 示例 |
|------|------|------|
| **类型检查** | 验证操作数类型 | `int + float` 是否合法 |
| **作用域检查** | 验证变量可见性 | 引用未定义变量 |
| **控制流检查** | 验证控制结构 | `break` 在循环外 |
| **唯一性检查** | 检查重复定义 | 同一作用域重复声明 |

### 1.2 类型系统

**类型检查规则**：
```
E → E1 + E2  {
    if (E1.type == int && E2.type == int)
        E.type = int;
    else if (E1.type == float || E2.type == float)
        E.type = float;
    else
        error("Type mismatch");
}
```

**类型转换**：
```
拓宽转换: int → float → double
收窄转换: double → float → int (需显式)
```

### 1.3 符号表

**作用**：存储标识符的属性信息

```c
typedef struct Symbol {
    char* name;        // 标识符名
    Type type;         // 类型
    int scope_level;   // 作用域层级
    int offset;        // 存储偏移
    // ... 其他属性
} Symbol;

// 作用域栈实现
SymbolTable* scope_stack[MAX_SCOPE];
int current_scope = 0;

void enter_scope() {
    scope_stack[++current_scope] = create_table();
}

Symbol* lookup(char* name) {
    // 从内层到外层查找
    for (int i = current_scope; i >= 0; i--) {
        Symbol* s = table_lookup(scope_stack[i], name);
        if (s) return s;
    }
    return NULL;  // 未找到
}
```

---

## 2. 中间代码表示

### 2.1 三地址码 (TAC)

每条指令最多三个操作数：
```
x = y op z     // 二元运算
x = op y       // 一元运算
x = y          // 复制
goto L         // 无条件跳转
if x relop y goto L  // 条件跳转
param x        // 参数传递
call p, n      // 过程调用
```

**示例**：
```c
// 源代码
a = b + c * d;

// 三地址码
t1 = c * d
a = b + t1
```

### 2.2 四元式表示

| 序号 | op | arg1 | arg2 | result |
|------|----|------|------|--------|
| 0 | * | c | d | t1 |
| 1 | + | b | t1 | a |

### 2.3 语法树 vs DAG

**抽象语法树 (AST)**：
```
      =
     / \
    a   +
       / \
      b   *
         / \
        c   d
```

**有向无环图 (DAG)**：
```
消除公共子表达式:
c = a + b;
d = a + b;  // 复用

      =       =
     / \     / \
    c   +   d   +
       / \     / \
      a   b   a───┘
              (共享)
```

---

## 3. 控制流翻译

### 3.1 布尔表达式短路求值

```c
// 源代码
if (a < b && c < d) x = 1;

// 三地址码
100: if a < b goto 102
101: goto 104
102: if c < d goto 103
103: x = 1
104: ...
```

### 3.2 循环语句

```c
// while 循环
while (E) S;

// 翻译方案
L1: code for E
    if E is false goto L2
    code for S
    goto L1
L2:
```

### 3.3 回填技术

延迟确定跳转目标，先生成代码再回填地址：

```c
typedef struct {
    int instr_list;  // 指令列表
} Label;

// makelist(i): 创建只包含i的列表
// merge(p1, p2): 合并两个列表
// backpatch(p, i): 将列表p中所有指令的目标设为i
```

---

## 4. 运行时环境

### 4.1 存储组织

```
┌─────────────────┐ 高地址
│      栈区      │ ← 局部变量，向下增长
│       ↓        │
│                │
│       ↑        │
│      堆区      │ ← 动态分配，向上增长
├─────────────────┤
│   静态数据区    │ ← 全局变量
├─────────────────┤
│   代码区       │ ← 程序代码
└─────────────────┘ 低地址
```

### 4.2 活动记录

```
┌─────────────────┐
│  返回地址       │
├─────────────────┤
│  旧BP值        │ ← 动态链
├─────────────────┤
│  参数区        │
├─────────────────┤
│  局部变量      │
├─────────────────┤
│  临时变量      │
└─────────────────┘ ← SP指向这里
```

### 4.3 参数传递方式

| 方式 | 说明 | 代表语言 |
|------|------|----------|
| 值传递 | 复制实参值 | C |
| 引用传递 | 传递地址 | C++ (&) |
| 值结果 | 复制传入，返回时复制回 | Fortran |
| 名调用 | 文本替换（宏） | Algol |

---

## 5. 综合例题

### 例题1：类型检查

**题目**：推导以下表达式的类型。
```c
int a;
float b;
a + b * 2
```

**解答**：
1. `b * 2`: int→float, result = float
2. `a + (float)`: int→float, result = float

### 例题2：中间代码生成

**题目**：将以下代码翻译为三地址码。
```c
x = (a + b) * (a + b) + c;
```

**解答**：
```
t1 = a + b
t2 = t1 * t1
t3 = t2 + c
x = t3
```

优化后（DAG）：
```
t1 = a + b
t2 = t1 * t1
x = t2 + c
```
