---
title: Linux 权限管理 (Permissions)
description: 从 UGO 位掩码模型推导 chmod 八进制、umask 与 SUID/SGID/Sticky 特殊位
---

# Linux 权限管理：UGO 位掩码模型的形式化推导

> **教材化导言**：Linux 权限是一套**基于位掩码的访问控制模型 (DAC)**。它把"谁 (主体)"与"能做什么 (操作)"编码进 12 个比特位，由内核 VFS 层在每次 `open`/`exec`/`unlink` 时按固定判定树求值。理解这套位运算，是编写安全脚本、调试 "Permission denied"、以及设计容器镜像权限的前提。

<KnowledgeCard type="info" title="核心定义：权限三元组与位掩码">

对每个文件，内核记录三个 3 位权限组（共 9 位），外加 3 个特殊位，合计 12 位：

$$
\text{perm} = \underbrace{[s\,s\,t]}_{特殊位}\;\underbrace{[r\,w\,x]}_{属主 (User)}\;\underbrace{[r\,w\,x]}_{属组 (Group)}\;\underbrace{[r\,w\,x]}_{其他 (Other)}
$$

每一位的数值权重：

$$
r = 4,\quad w = 2,\quad x = 1
$$

因此 `rwx` 的八进制表示恰为 $4+2+1 = 7$，`rw-` 为 $6$，`r-x` 为 $5$。

**不变量**：权限判定是**从上到下第一个匹配者生效**——先比属主，再比属组，最后比其他；不存在"取并集"。

</KnowledgeCard>

---

## 1. UGO 判定树与访问语义

内核判定"进程 P 能否以 mode 访问文件 F"的过程可形式化为：

$$
\text{access}(P, F, \text{mode}) =
\begin{cases}
\text{perm}_U \;\&\; \text{mode} & P.\text{uid} = F.\text{uid} \quad (\text{属主})\\
\text{perm}_G \;\&\; \text{mode} & P.\text{gid} \in F.\text{groups} \quad (\text{属组})\\
\text{perm}_O \;\&\; \text{mode} & \text{otherwise} \quad (\text{其他})
\end{cases}
$$

其中按位与 `&` 非零即表示允许。

<KnowledgeCard type="warning" title="常见误区">

若进程 P 是文件属主但属主位无写权限，即使属组位有写权限，P **也不能写**。因为判定树"第一个匹配即停止"，属主匹配后不再看属组。这正是 `chmod g+w` 对属主无效的原因。

</KnowledgeCard>

### 1.1 r / w / x 对目录与文件的不同含义

| 权限 | 对**文件** | 对**目录** |
| :--- | :--- | :--- |
| `r` | 读取文件内容 | 列出目录项 (`ls`) |
| `w` | 修改文件内容 | 增删目录内的条目 |
| `x` | 作为程序执行 | 进入目录 (`cd`)、访问其内文件 |

<KnowledgeCard type="tip" title="目录的 x 位">

访问 `/a/b/c` 需要对 `/a`、`/a/b`、`/a/b/c` 路径上**每一级目录**都有 `x` 权限。这就是"用户能看到目录名但 `cd` 进去报 Permission denied"的原因——有 `r` 无 `x`。

</KnowledgeCard>

## 2. chmod：符号法与八进制法

### 2.1 八进制法

| 八进制 | 二进制 | 含义 |
| :--- | :--- | :--- |
| `7` | `111` | rwx |
| `6` | `110` | rw- |
| `5` | `101` | r-x |
| `4` | `100` | r-- |
| `0` | `000` | --- |

```bash
chmod 755 script.sh   # rwxr-xr-x
chmod 644 config.ini  # rw-r--r--
chmod 600 ~/.ssh/id_rsa  # rw-------  私钥必须 600
chmod 700 ~/.ssh         # rwx------  目录必须 700
```

### 2.2 符号法

语法：`[ugoa][+-=][rwxXst]`

```bash
chmod u+x  run.sh      # 给属主加执行
chmod go-w file.txt    # 去掉属组/其他的写
chmod a=r  read.txt    # 所有人只读
chmod -R u+rwX dir/    # X: 仅对目录或已有 x 的文件加执行
```

<KnowledgeCard type="tip" title="X 与 x 的区别">

大写 `X` 只对**目录**或**已含有任一执行位**的文件加 `x`。这对递归 `chmod -R` 尤为重要：可以保证目录可进入，而普通文本文件不被误加执行位。

</KnowledgeCard>

## 3. umask：默认权限的位运算

新建文件/目录的初始权限由内核按固定基数**清除** umask 中的位得到：

$$
\text{文件默认} = 0666 \;\&\; \lnot \text{umask}, \qquad \text{目录默认} = 0777 \;\&\; \lnot \text{umask}
$$

```bash
umask          # 查看当前: 通常是 0022 或 0002
umask 077      # 之后新建文件默认 600, 目录默认 700
```

**推导示例**：umask = `022` 时

$$
0666 \;\&\; \lnot 022 = 0666 \;\&\; 0755 = 0644
$$

即新建文件默认 `644`，符合"属主可读写、他人只读"的惯例。

## 4. 特殊权限位：SUID / SGID / Sticky

| 位 | 数值 | 作用于 | 语义 |
| :--- | :--- | :--- | :--- |
| SUID | `4000` | 可执行文件 | 执行时以**文件属主**的 uid 运行 |
| SGID | `2000` | 文件/目录 | 文件同 SUID；目录内新建文件**继承目录的组** |
| Sticky | `1000` | 目录 | 内文件**仅属主本人**可删除 |

```bash
# 经典 SUID 例子（有 s 位）
ls -l /usr/bin/passwd
# -rwsr-xr-x 1 root root ...

chmod u+s prog         # 设置 SUID
chmod g+s shared_dir   # 设置 SGID（共享目录）
chmod +t /tmp          # 设置 Sticky
chmod 1777 /tmp        # 八进制写法: 1(sticky)777
```

<KnowledgeCard type="danger" title="SUID 安全风险">

SUID-root 程序一旦存在缓冲区溢出等漏洞，可被提权为 root。因此现代系统对 SUID 程序有严格审查。**原则：非必要不设 SUID**；用 `find / -perm -4000` 审计所有 SUID 文件。

</KnowledgeCard>

## 5. chown 与 chgrp

```bash
chown alice file.txt              # 改属主
chown alice:devs file.txt         # 同时改属主与属组
chown -R www-data:www-data /var/www   # 递归改
chgrp devs file.txt               # 仅改属组
```

<KnowledgeCard type="warning" title="权限提升的边界">

`chown` 通常只有 root 能改属主。普通用户可以把文件"送"给别人（`chown` 目标属主），但不能"夺取"别人的文件——这是防止资源劫持的关键约束。

</KnowledgeCard>

---

## 6. 教材化例题与解析

### 例题 1：推导默认权限

**题目**：某系统 umask = `027`。求新建普通文件与新建目录的默认权限（八进制），并写出它们的符号表示。

<details>
<summary>Check Solution</summary>

**解析**：umask 的补码为 $\lnot 027$（在低 9 位内）：

$$
\text{umask}=027 = 000\,010\,111_2,\quad \lnot\text{umask} = 111\,101\,000_2 = 750_8
$$

- 文件：$0666 \;\&\; 750 = 640_8$ → `rw-r-----`
- 目录：$0777 \;\&\; 750 = 750_8$ → `rwxr-x---`

验证：

```bash
umask 027
touch f && mkdir d
ls -ld f d      # f: -rw-r-----  d: drwxr-x---
```

</details>

### 例题 2：共享目录的正确配置

**题目**：团队需要在 `/srv/share` 下协作：所有成员可读写彼此文件，但只能删除自己创建的文件，且新文件自动属于项目组 `team`。请给出完整命令序列。

<details>
<summary>Check Solution</summary>

**解析**：需要三个机制叠加：

```bash
sudo mkdir -p /srv/share
sudo chown :team /srv/share     # 属组设为 team
sudo chmod 2770 /srv/share      # 2=SGID(继承组) + 770
# 结果: drwxrws--- 属组 team
```

- `2` (SGID)：目录内新建文件与子目录继承 `team` 组。
- `770`：属主与属组可读写执行，其他人无权。
- 由于没有 Sticky，成员仍可删除他人文件；若要"只能删自己的"，需再加 Sticky：

```bash
sudo chmod 3770 /srv/share      # 3 = SGID + Sticky
```

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：读取他人的私钥为什么失败

**题目**：用户 alice 把 `~/.ssh/id_rsa` 权限设为 `664` 后，`ssh` 拒绝使用私钥并警告 "UNPROTECTED PRIVATE KEY FILE"。请解释原因并修复。

<details>
<summary>Check Solution</summary>

`664` 意味着属组与其他用户都能**读取**私钥，存在泄露风险。OpenSSH 主动检查私钥文件的权限，若过宽则拒绝加载。

修复：

```bash
chmod 600 ~/.ssh/id_rsa
chmod 700 ~/.ssh
```

要点：私钥必须 `600`（仅属主可读写），其所在目录必须 `700`。

</details>

### 练习 2：给定 ls -l 输出判断可访问性

**题目**：目录 `/data` 的权限为 `drwxr--r--  root root`。用户 bob（非 root、非 root 组）能否 `cd /data`？能否 `ls /data`？

<details>
<summary>Check Solution</summary>

- 权限串 `rwxr--r--`：属主 root 有 `rwx`，属组 `r--`，其他 `r--`。
- bob 属于"其他"，故对 `/data` 只有 `r`、无 `x`。
- **能 `ls /data`**：`r` 允许列出目录项名称。
- **不能 `cd /data`**：`cd`（进入目录）需要 `x`。
- 也不能读取 `/data` 内文件的**内容**，因为访问其内文件需要路径上每级目录的 `x`。

结论：**列目录靠 `r`，进入/遍历靠 `x`**，二者缺一不可地构成完整访问。

</details>
