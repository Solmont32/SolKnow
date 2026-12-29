---
title: 语法分析 (Syntax Analysis)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { GitBranch, TreePine, ArrowDown, AlertCircle } from 'lucide-react';

# 语法分析

语法分析是编译的第二阶段，根据文法规则将Token序列组织成语法树，检查程序结构是否正确。

---

## 1. 上下文无关文法

### 1.1 文法定义

**四元组**：G = (V, T, P, S)
- V：非终结符集合（变量）
- T：终结符集合（Token）
- P：产生式规则
- S：开始符号

### 1.2 示例文法

```
// 简单表达式文法
E → E + T | T
T → T * F | F
F → ( E ) | id

V = {E, T, F}
T = {+, *, (, ), id}
S = E
```

### 1.3 推导与语法树

**最左推导**：每次替换最左边的非终结符

```
输入: id + id * id

推导过程:
E ⇒ E + T
  ⇒ T + T
  ⇒ F + T
  ⇒ id + T
  ⇒ id + T * F
  ⇒ id + F * F
  ⇒ id + id * F
  ⇒ id + id * id
```

**语法树**：
```
        E
      / | \
     E  +  T
     │    /|\
     T    T * F
     │    │   │
     F    F   id
     │    │
    id   id
```

---

## 2. 语法分析技术分类

```
语法分析器
├── 自上而下 (Top-Down)
│   ├── 递归下降
│   ├── LL(1) 预测分析
│   └── 回溯分析
└── 自下而上 (Bottom-Up)
    ├── LR(0)
    ├── SLR(1)
    ├── LR(1)
    └── LALR(1)  ← Yacc/Bison使用
```

---

## 3. 自上而下分析

### 3.1 递归下降分析

为每个非终结符编写递归函数：

```c
// 文法: E → T E', E' → + T E' | ε

void parse_E() {
    parse_T();
    parse_E_prime();
}

void parse_E_prime() {
    if (current_token == PLUS) {
        match(PLUS);
        parse_T();
        parse_E_prime();
    }
    // else: ε产生式，什么都不做
}

void parse_T() {
    // ...
}
```

### 3.2 LL(1)分析

**条件**：
1. 无左递归
2. 无左公因子
3. SELECT集互不相交

**消除左递归**：
```
原: A → Aα | β
改: A → βA'
   A' → αA' | ε
```

**提取左公因子**：
```
原: A → αβ | αγ
改: A → αA'
   A' → β | γ
```

### 3.3 FIRST集与FOLLOW集

| 集合 | 定义 | 作用 |
|------|------|------|
| FIRST(α) | α能推导出的第一个终结符集合 | 选择产生式 |
| FOLLOW(A) | A后面能跟随的终结符集合 | 处理ε产生式 |

**计算示例**：
```
文法:
E → T E'
E' → + T E' | ε
T → F T'
T' → * F T' | ε
F → ( E ) | id

FIRST(F) = {(, id}
FIRST(T) = FIRST(F) = {(, id}
FIRST(E) = FIRST(T) = {(, id}

FOLLOW(E) = {), $}
FOLLOW(E') = FOLLOW(E) = {), $}
FOLLOW(T) = {+, ), $}
FOLLOW(T') = FOLLOW(T) = {+, ), $}
```

---

## 4. 自下而上分析

### 4.1 移进-归约分析

```
栈          输入            动作
─────────────────────────────────────────
$           id + id * id$   移进
$id         + id * id$      归约 F→id
$F          + id * id$      归约 T→F
$T          + id * id$      归约 E→T
$E          + id * id$      移进
$E+         id * id$        移进
$E+id       * id$           归约 F→id
$E+F        * id$           归约 T→F
$E+T        * id$           移进
$E+T*       id$             移进
$E+T*id     $               归约 F→id
$E+T*F      $               归约 T→T*F
$E+T        $               归约 E→E+T
$E          $               接受
```

### 4.2 LR分析器

**LR(k)**：L(从左到右扫描)，R(最右推导逆序)，k( lookahead 符号数)

**LR分析表构成**：
| 状态 | ACTION | GOTO |
|------|--------|------|
|      | 终结符 | 非终结符 |

**分析动作**：
- **移进 (s_n)**：将状态n压栈
- **归约 (r_k)**：用第k条产生式归约
- **接受 (acc)**：分析成功
- **报错 (空白)**：语法错误

### 4.3 SLR、LR、LALR对比

| 方法 | 能力 | 表大小 | 工具 |
|------|------|--------|------|
| SLR(1) | 较弱 | 小 | 手工构造 |
| LR(1) | 最强 | 大 | 理论用 |
| LALR(1) | 中等 | 中等 | **Yacc/Bison** |

---

## 5. 语法分析工具

### 5.1 Bison使用示例

```bison
/* parser.y */
%{
#include <stdio.h>
void yyerror(const char* s);
int yylex(void);
%}

%token NUMBER
%token PLUS MINUS

%%
expr: expr PLUS term   { $$ = $1 + $3; }
    | term             { $$ = $1; }
    ;

term: NUMBER           { $$ = $1; }
    ;

%%

void yyerror(const char* s) {
    fprintf(stderr, "Error: %s\n", s);
}

int main() {
    yyparse();
    return 0;
}
```

编译命令：
```bash
bison -d parser.y    # 生成 parser.tab.c 和 parser.tab.h
flex lexer.l         # 生成 lex.yy.c
gcc parser.tab.c lex.yy.c -o parser
```

---

## 6. 错误恢复

### 6.1 错误处理策略

| 策略 | 说明 |
|------|------|
| 紧急方式 | 跳过直到找到同步符号 |
| 短语级恢复 | 局部修正错误 |
| 错误产生式 | 文法中包含常见错误模式 |
| 全局纠正 | 找到最小修改使程序合法 |

### 6.2  panic-mode 恢复

```c
void panic_mode_recovery() {
    while (current_token != EOF) {
        if (is_sync_token(current_token)) {
            return;  // 找到同步点
        }
        get_next_token();  // 跳过错误符号
    }
}
```

---

## 7. 综合例题

### 例题1：构造LL(1)分析表

**题目**：为以下文法构造LL(1)分析表。
```
S → aBa
B → bB | ε
```

**解答**：
1. 计算FIRST集：FIRST(B) = \{b, ε\}
2. 计算FOLLOW集：FOLLOW(B) = \{a\}
3. 构造分析表：

| 非终结符 | a | b | $ |
|----------|---|---|---|
| S | S→aBa | | |
| B | B→ε | B→bB | |

### 例题2：识别文法二义性

**题目**：判断以下文法是否二义。
```
E → E + E | E * E | id
```

**分析**：
- 对于 `id + id * id` 有两种推导：
  1. E ⇒ E+E ⇒ id+E ⇒ id+E*E ⇒ id+id*E ⇒ id+id*id
  2. E ⇒ E*E ⇒ E+E*E ⇒ id+E*E ⇒ id+id*E ⇒ id+id*id

- **结论**：文法是二义的，需要通过优先级规则或改写文法消除二义性。
