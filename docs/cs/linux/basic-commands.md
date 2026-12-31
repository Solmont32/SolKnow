---
title: Linux 基础命令 (Basic Commands)
description: 以 POSIX Shell 求值语义为纲，系统掌握文件、文本、进程与网络四大类命令
---

# Linux 基础命令：从 Shell 求值语义到自动化流水线

> **教材化导言**：命令不是孤立的字符串，而是 Shell 解释器（bash/zsh）解析后交给内核的**系统调用序列**。理解 Shell 的求值顺序（单词拆分 → 别名展开 → 变量代入 → 命令替换 → 重定向 → 执行），是写出健壮脚本的前提。本页将常用命令组织为"文件 / 文本 / 进程 / 网络"四大类别，并贯穿重定向与管道这一组合范式。

<KnowledgeCard type="info" title="核心定义：Shell 求值顺序">

POSIX Shell 对一行命令按如下**确定性顺序**求值：

$$
\text{分词} \to \text{别名} \to \text{花括号/波浪号展开} \to \text{参数/变量} \to \text{命令替换} \to \text{算术} \to \text{分词} \to \text{路径展开} \to \text{重定向} \to \text{执行}
$$

不变量：**重定向在执行前完成**，因此 `> file` 会先清空文件再运行命令。

</KnowledgeCard>

---

## 1. 文件与目录操作

| 命令 | 语义 | 常用选项 | 底层系统调用 |
| :--- | :--- | :--- | :--- |
| `ls` | 列出目录项 | `-l -a -h -i` | `getdents64` |
| `cd` | 切换工作目录 | `-` 返回上一目录 | `chdir` |
| `pwd` | 打印当前路径 | `-P` 解析符号链接 | `getcwd` |
| `cp` | 复制 | `-r -p -a` | `open/read/write` |
| `mv` | 移动/重命名 | `-i -v` | `rename` |
| `rm` | 删除 | `-r -f -i` | `unlink` |
| `mkdir` | 建目录 | `-p` 递归创建 | `mkdir` |
| `ln` | 创建链接 | `-s` 软链接 | `link/symlink` |

<KnowledgeCard type="warning" title="危险命令">

`rm -rf /` 会递归删除根文件系统。生产实践中请始终使用 `--` 明确分隔选项与路径：`rm -rf -- "$DIR"`，防止 `$DIR` 以 `-` 开头被误解析为选项。

</KnowledgeCard>

```bash
#!/usr/bin/env bash
# 幂等地创建目录树并建立软链接
set -euo pipefail

BASE=/opt/app
mkdir -p "$BASE"/{bin,etc,log,data}

# 软链接：指向可执行的绝对路径
ln -sf "$BASE/bin/app-v2.1" "$BASE/bin/app-current"

# 打印，验证
ls -l "$BASE/bin"
```

## 2. 文本处理三剑客

### 2.1 `grep`：正则过滤

```bash
# -E 扩展正则, -n 行号, -r 递归, -I 跳过二进制
grep -EnrI --include='*.log' 'ERROR|WARN' /var/log

# -v 反向匹配, -c 计数, -o 只输出匹配部分
grep -c 'ERROR' app.log
grep -oE '[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' access.log  # 提取 IP
```

### 2.2 `sed`：流编辑

```bash
# 将文件中的 old 替换为 new（不修改原文件，输出到 stdout）
sed 's/old/new/g' input.txt

# -i 就地修改（GNU 提供），-E 扩展正则
sed -i -E 's/\s+$//' file.txt   # 删除行尾空白
```

### 2.3 `awk`：字段化处理

```bash
# awk 默认以空白分列，$1 为第一列，NF 为列数
awk '{ sum += $3 } END { printf "total=%.2f\n", sum }' data.txt

# -F 指定分隔符，按列筛选
awk -F: '$3 >= 1000 { print $1 }' /etc/passwd  # 列出普通用户
```

<KnowledgeCard type="tip" title="组合范式">

`cat | grep | sort | uniq -c | sort -rn | head` 是最经典的文本统计流水线：统计出现频次最高的若干项。

</KnowledgeCard>

## 3. 进程管理与信号

```bash
ps aux                 # 全量进程快照（BSD 风格）
ps -ef                 # 全量进程快照（System V 风格）
top -b -n1             # 批量模式采一次快照
pgrep -a nginx         # 按名字查 PID
kill -l                # 列出所有信号
kill -TERM <pid>       # 15: 优雅终止（默认）
kill -KILL <pid>       # 9 : 强制杀死（不可捕获）
```

进程状态机（`ps` 中的 `STAT` 字段）：

$$
\text{R (运行)} \;\rightleftharpoons\; \text{S (可中断睡眠)} \;\rightleftharpoons\; \text{D (不可中断睡眠)} \;\to\; \text{Z (僵尸)} \;\to\; \text{回收}
$$

<KnowledgeCard type="danger" title="僵尸进程">

子进程退出后，若父进程未调用 `wait()` 回收，其进程描述符仍驻留内核，状态为 `Z`（僵尸）。僵尸**不占内存也不占 CPU**，但会耗尽 PID 表项，必须由父进程 `wait` 或杀死父进程来清理。

</KnowledgeCard>

## 4. 网络诊断命令

```bash
ip addr show                    # 查看网卡与 IP（取代 ifconfig）
ip route show                   # 路由表
ss -tulnp                       # 监听中的 TCP/UDP 端口 + 进程
curl -sS -o /dev/null -w '%{http_code}' https://example.com
dig +short example.com          # DNS 查询
traceroute -n 8.8.8.8           # 逐跳路径
```

## 5. 重定向与管道

```bash
cmd > out.txt        # stdout 覆盖写入
cmd >> out.txt       # stdout 追加
cmd 2> err.txt       # stderr 重定向
cmd &> all.txt       # stdout + stderr
cmd 2>&1             # 把 stderr 指向 stdout 当前目标
cmd | tee f.txt      # 分流：既打印又写文件
```

文件描述符占用：

$$
\text{fd } 0 = \text{stdin},\quad \text{fd } 1 = \text{stdout},\quad \text{fd } 2 = \text{stderr}
$$

退出码约定：`0` 表示成功，非零表示失败。布尔组合：

```bash
cp a b && echo "ok"     # 仅当前者成功才执行后者
cp a b || echo "fail"   # 仅当前者失败才执行后者
```

---

## 6. 教材化例题与解析

### 例题 1：统计访问日志中 Top 10 的客户端 IP

**题目**：给定 Nginx `access.log`（每行首字段为 IP），写出统计访问量最高的 10 个 IP 的单行命令。

<details>
<summary>Check Solution</summary>

**解析**：流水线拆解为"提取 → 排序 → 去重计数 → 二次排序 → 截断"：

```bash
awk '{print $1}' access.log \
  | sort \
  | uniq -c \
  | sort -rn \
  | head -n 10
```

1. `awk '{print $1}'`：取每行第一列（默认空白分隔）。
2. `uniq -c` 要求输入**已排序**（相邻重复才合并），故先 `sort`。
3. `sort -rn` 按数值降序排列频次列。
4. `head -n 10` 截断前 10 行。

</details>

### 例题 2：将标准错误与标准输出合并后再过滤

**题目**：解释 `./build 2>&1 | grep -i error` 中 `2>&1` 为何必须放在 `|` 之前，若写成 `./build | grep -i error 2>&1` 会怎样？

<details>
<summary>Check Solution</summary>

**解析**：

- Shell 从左到右处理重定向。`2>&1` 的含义是"把 fd 2 指向 **fd 1 当前所指向的地方**"。
- 在 `2>&1 | grep` 中，管道先建立，使 fd 1 指向管道的写端；随后 `2>&1` 让 fd 2 也指向管道写端。因此 build 的 stdout 与 stderr 都会进入 `grep`。
- 若写成 `./build | grep 2>&1`，`2>&1` 作用于 **grep** 而非 build：build 的 stderr 并未进入管道，仍打到终端；grep 的 stderr 被重定向到其 stdout（也就是终端）。**结论：重定向作用域由命令边界决定。**

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：查找并清理 N 天前的日志

**题目**：写出查找 `/var/log` 下修改时间超过 30 天的 `.log` 文件并安全删除的命令。

<details>
<summary>Check Solution</summary>

```bash
# 先预览，避免误删
find /var/log -type f -name '*.log' -mtime +30 -print

# 确认无误后批量删除（-delete 或 -exec）
find /var/log -type f -name '*.log' -mtime +30 -delete
```

要点：`-mtime +30` 表示"修改时间距今严格大于 30 天"；`-type f` 限定普通文件，防止误删目录。工程上更推荐用 `logrotate` 做规则化轮转。

</details>

### 练习 2：判断两条命令的等价性

**题目**：`cmd > f 2>&1` 与 `cmd &> f` 在 bash 中是否等价？在 POSIX `sh` 中呢？

<details>
<summary>Check Solution</summary>

- 在 **bash** 中二者等价（`&>` 是 bash 扩展语法）。
- 在 **POSIX sh / dash** 中 `&>` 不是标准语法，会报错或产生意外结果；应使用可移植写法 `cmd > f 2>&1`。
- 可移植替代：`cmd >f 2>&1`（顺序不可颠倒）。

**可移植性结论**：脚本首行写 `#!/bin/sh` 时应避免 bash 专有语法。

</details>
