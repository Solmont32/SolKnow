---
title: 代码生成 (Code Generation)
---

import KnowledgeCard from '@site/src/components/KnowledgeCard';
import { Cpu, MemoryStick, Layers, Settings } from 'lucide-react';

# 代码生成

代码生成将中间表示转换为目标机器代码，需要考虑指令选择、寄存器分配和指令调度。

---

## 1. 指令选择

### 1.1 树覆盖方法

将中间代码表示为树，匹配目标指令模式：

```
IR树:               目标指令模式:
    +               ADD  reg, reg
   / \              ADD  reg, imm
  a   *             MUL  reg, reg
     / \            LOAD reg, [addr]
    b   c           STORE [addr], reg
```

### 1.2 示例

```c
// 三地址码
a = b + c * d

// x86汇编
mov  eax, [c]
imul eax, [d]    ; eax = c * d
mov  ebx, [b]
add  ebx, eax    ; ebx = b + c*d
mov  [a], ebx
```

---

## 2. 寄存器分配

### 2.1 寄存器 vs 内存

| 特性 | 寄存器 | 内存 |
|------|--------|------|
| 速度 | 1周期 | 100+周期 |
| 数量 | 16-32个 | 几乎无限 |
| 用途 | 热点数据 | 溢出数据 |

### 2.2 图着色算法

```
1. 构建冲突图：同时活跃的变量连边
2. 简化：移除度数 < k 的节点
3. 如果全部移除，逆向分配寄存器
4. 否则，溢出某个变量到内存
```

**示例**：
```c
// 变量活跃区间
a: [1, 3]
b: [2, 5]
c: [4, 6]

冲突图: a-b, b-c  (a和c不冲突，可共用寄存器)
```

---

## 3. 目标架构特性

### 3.1 x86-64 特性

| 特性 | 说明 |
|------|------|
| 寄存器 | 16个64位通用寄存器 (RAX-R15) |
| 调用约定 | System V AMD64 ABI |
| SIMD | SSE/AVX 向量指令 |

### 3.2 ARM 特性

| 特性 | 说明 |
|------|------|
| 寄存器 | 31个64位通用寄存器 (X0-X30) |
| 指令集 | RISC，定长指令 |
| 条件执行 | 大多数指令可条件执行 |

---

## 4. 代码生成示例

### 4.1 函数调用

```c
// 源代码
int add(int a, int b) {
    return a + b;
}

int main() {
    return add(3, 5);
}
```

**x86-64汇编**：
```asm
add:
    push rbp
    mov  rbp, rsp
    mov  eax, edi       ; 参数a
    add  eax, esi       ; 参数b
    pop  rbp
    ret

main:
    push rbp
    mov  rbp, rsp
    mov  edi, 3         ; 第一个参数
    mov  esi, 5         ; 第二个参数
    call add
    pop  rbp
    ret
```

### 4.2 条件分支

```c
if (a > b)
    x = 1;
else
    x = 2;
```

**汇编**：
```asm
    mov  eax, [a]
    cmp  eax, [b]
    jle  else_branch
then_branch:
    mov  dword [x], 1
    jmp  end_if
else_branch:
    mov  dword [x], 2
end_if:
```

---

## 5. 窥孔优化

在生成的代码上进行局部优化：

| 模式 | 替换为 | 说明 |
|------|--------|------|
| `push x; pop x` | 空 | 冗余操作 |
| `mov r, r` | 空 | 无意义 |
| `add r, 0` | 空 | 恒等操作 |
| `mul r, 2` | `shl r, 1` | 强度削弱 |
| `jmp L1; L1:` | `L1:` | 删除跳转 |
