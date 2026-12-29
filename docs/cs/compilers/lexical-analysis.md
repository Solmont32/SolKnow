---
title: 词法分析 (Lexical Analysis)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Regex, ArrowRight, Circle, Database } from 'lucide-react';

# 词法分析

词法分析是编译的第一阶段，将源代码字符流转换为有意义的单词(Token)序列。

---

## 1. 词法分析任务

### 1.1 主要功能

1. **识别Token**：识别关键字、标识符、常量、运算符等
2. **跳过空白**：空格、换行、注释等不生成Token
3. **错误报告**：发现非法字符时报告错误
4. **建立符号表**：记录标识符信息

### 1.2 Token类型

```c
// C语言示例
int main() {
    int count = 10;  // 定义变量
    return 0;
}

Token序列:
KW_INT    ID(main)   LPAREN   RPAREN   LBRACE
KW_INT    ID(count)  ASSIGN   NUM(10)  SEMICOLON
KW_RETURN NUM(0)     SEMICOLON RBRACE
```

| Token类别 | 示例 |
|-----------|------|
| 关键字 | `int`, `if`, `while`, `return` |
| 标识符 | `count`, `main`, `studentName` |
| 常量 | `10`, `3.14`, `"hello"` |
| 运算符 | `+`, `-`, `*`, `/`, `==`, `=` |
| 界符 | `{`, `}`, `(`, `)`, `;`, `,` |

---

## 2. 正则表达式

### 2.1 基本定义

正则表达式用于描述词法规则：

| 运算符 | 含义 | 示例 |
|--------|------|------|
| \| | 或 | `a\|b` 匹配 a 或 b |
| · | 连接 | `ab` 匹配 a后接b |
| \* | 闭包 | `a*` 匹配 0个或多个a |
| + | 正闭包 | `a+` 匹配 1个或多个a |
| ? | 可选 | `a?` 匹配 0个或1个a |
| [ ] | 字符类 | `[a-z]` 匹配任意小写字母 |

### 2.2 词法规则示例

```
标识符:   [a-zA-Z_][a-zA-Z0-9_]*
整数:     [0-9]+
浮点数:   [0-9]+\.[0-9]*
关键字:   if | else | while | return
注释:     \/\/.*       (单行)
         \/\*[\s\S]*?\*\/  (多行)
```

---

## 3. 有限自动机

### 3.1 DFA (确定有限自动机)

**定义**：M = (S, Σ, δ, s₀, F)
- S：有限状态集合
- Σ：输入字母表
- δ：转移函数 S × Σ → S
- s₀：初始状态
- F：接受状态集合

**特点**：
- 每个状态对每个输入符号有且只有一个转移
- 识别速度快，无回溯

```
识别标识符的DFA:
         字母/_
    ┌─────────────┐
    ↓             │
→ (0) ───→ (1) ───┘
  开始      接受     字母/数字/_
```

### 3.2 NFA (非确定有限自动机)

**特点**：
- 允许同一输入有多个转移
- 允许ε转移（不消耗输入）

```
识别(a|b)*abb的NFA:
     ε      a      ε
→(0)──→(1)──→(2)──→(3)
  ↑    ↑      b      ε
  └────┘      ↓      ↓
   b    └────(4)──→(5)──→(6) 接受
              ε      b
```

### 3.3 正则表达式 → NFA → DFA

```
转换流程:
正则表达式
    ↓  Thompson构造法
NFA
    ↓  子集构造法
DFA
    ↓  最小化
最小DFA
```

---

## 4. 词法分析器实现

### 4.1 手工实现（状态机法）

```c
// 识别整数和标识符的简单词法分析器
typedef enum { NUM, ID, ERROR } TokenType;

TokenType getToken(const char* input, int* pos) {
    char c = input[*pos];

    // 跳过空白
    while (c == ' ' || c == '\t' || c == '\n') {
        c = input[++(*pos)];
    }

    // 识别数字
    if (isdigit(c)) {
        while (isdigit(input[*pos])) (*pos)++;
        return NUM;
    }

    // 识别标识符/关键字
    if (isalpha(c) || c == '_') {
        while (isalnum(input[*pos]) || input[*pos] == '_') (*pos)++;
        return ID;
    }

    return ERROR;
}
```

### 4.2 工具生成（Flex）

```flex
/* example.l */
%{
#include "y.tab.h"  /* 包含语法分析器的定义 */
%}

%%
[0-9]+      { yylval.num = atoi(yytext); return NUMBER; }
[a-zA-Z]+   { yylval.str = strdup(yytext); return IDENTIFIER; }
"+"         { return PLUS; }
"-"         { return MINUS; }
"*"         { return MULTIPLY; }
"/"         { return DIVIDE; }
"("         { return LPAREN; }
")"         { return RPAREN; }
[ \t\n]     { /* 忽略空白 */ }
.           { return ERROR; }
%%

int yywrap() { return 1; }
```

编译使用：
```bash
flex example.l      # 生成 lex.yy.c
gcc lex.yy.c -o lexer  # 编译
./lexer             # 运行
```

---

## 5. 常见问题处理

### 5.1 最长匹配原则

```c
输入: "count10"

错误：识别为 ID(count) + NUM(10)
正确：识别为 ID(count10)  // 最长匹配
```

### 5.2 保留字处理

```c
// 方法1：先识别为标识符，再查表判断
if (token.type == ID) {
    if (isKeyword(token.text)) {
        token.type = KEYWORD;
    }
}

// 方法2：将关键字加入正则表达式优先匹配
```

### 5.3 超前扫描

```
输入: "abc++"
问题: 识别为 ID(abc) 后，需要判断是 + 还是 ++

解决: 使用 lookahead，多读一个字符再决定
```

---

## 6. 综合例题

### 例题1：正则表达式转NFA

**题目**：为 `a*b|c` 构造NFA。

**解答**：
```
    ε     a      ε
→(0)──→(1)──→(2)──→(3)──→(7)
  │                  ↑      ↑
  │    ε     b       │      │
  └──→(4)──→(5)──→(6)─┘      │
                             │
         ε     c             │
    ───→(8)──→(9)────────────┘
```

### 例题2：设计词法规则

**题目**：为简化的C语言子集设计正则表达式。

**解答**：
```
关键字:   int | return | if | else | while
标识符:   [a-zA-Z_][a-zA-Z0-9_]*
整数:     [0-9]+
运算符:   + | - | * | / | = | == | < | > | <= | >=
界符:     { | } | ( | ) | ; | ,
空白:     [ \t\n]+
注释:     //[^\n]*
```
