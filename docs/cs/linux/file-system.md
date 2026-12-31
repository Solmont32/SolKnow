---
title: Linux 文件系统 (FHS)
description: 从 inode 索引机制到 FHS 目录层次标准，剖析硬链接与软链接的数据结构本质
---

# Linux 文件系统 (FHS)：inode 索引机制与目录层次标准

> **教材化导言**：Linux 文件系统的核心抽象是 **inode（索引节点）**：文件的名字、属主、权限、数据块位置都记录在这里，而"文件名"仅仅是一个指向 inode 的目录项。FHS (Filesystem Hierarchy Standard) 则规定了目录树的**语义契约**——哪个目录该放什么。掌握 inode 机制，才能讲清硬链接与软链接的本质差异，也才能理解 `df` 与 `du` 不一致、inode 耗尽等于磁盘写满等工程现象。

<KnowledgeCard type="info" title="核心定义：inode 与目录项">

文件系统把数据分为两层元数据：

- **inode**：每个文件一个，记录 `st_ino`（编号）、`st_mode`（类型+权限）、`st_nlink`（硬链接计数）、`st_size`、属主/属组、时间戳、以及**指向数据块的指针**（直接块 + 间接块 + 双重间接块）。
- **dentry / 目录项**：`(文件名 → inode 编号)` 的映射，存储在**目录的数据块**中。

$$
\text{路径} \xrightarrow{\text{逐级目录查找}} \text{inode 编号} \xrightarrow{\text{索引}} \text{数据块}
$$

**不变量**：`st_nlink` 记录"有多少个目录项指向本 inode"；当且仅当 `st_nlink = 0` 时，内核才真正释放 inode 与其数据块。

</KnowledgeCard>

---

## 1. 目录是特殊的文件

目录本身也是一个文件，其"数据"是一张**目录项表**：

| inode 号 | 文件名 | 类型 |
| :--- | :--- | :--- |
| 131075 | `.` | 目录 |
| 2 | `..` | 目录 |
| 131080 | `readme.md` | 普通文件 |

```bash
ls -i          # 显示每个文件的 inode 号
stat readme.md # 查看完整 inode 信息
```

## 2. 硬链接 vs 软链接

### 2.1 硬链接 (Hard Link)

硬链接是在**另一个目录**里新建一个指向**同一 inode** 的目录项。

```bash
ln original.txt hard.txt     # 创建硬链接
ls -i original.txt hard.txt  # 两者 inode 号相同
```

性质：

1. 共享同一 inode，`st_nlink` 加 1。
2. 删除任一名字只是 `nlink` 减 1；只有 `nlink = 0` 才释放数据。
3. **不能跨文件系统**（inode 编号在单个文件系统内唯一）。
4. **不能指向目录**（防止产生环，破坏目录树的有向无环性）。

### 2.2 软链接 / 符号链接 (Symbolic Link)

软链接是**独立的文件**，其数据内容是**目标路径字符串**。

```bash
ln -s /usr/bin/python3.11 py     # 创建软链接
ls -l py                         # lrwxrwxrwx ... py -> /usr/bin/python3.11
stat py                          # 类型为 "symbolic link"
```

性质：

1. 拥有自己的 inode，类型为 `S_IFLNK`。
2. 目标可以是**任意路径**，可跨文件系统，可指向目录。
3. **悬空链接 (dangling)**：目标被删后链接仍在，但失效。

<KnowledgeCard type="warning" title="差异总结">

| 特性 | 硬链接 | 软链接 |
| :--- | :--- | :--- |
| inode | 与源共享 | 独立 |
| 跨文件系统 | 否 | 是 |
| 指向目录 | 否 | 是 |
| 源被删 | 仍可访问 | 失效（dangling）|
| `ls -l` 显示 | 普通文件 | `l` 开头 + `->` |

一句话：**硬链接是同一实体的多个名字，软链接是指向名字的指针。**

</KnowledgeCard>

## 3. FHS 目录层次标准

FHS 规定了各顶层目录的**语义职责**：

| 目录 | 语义 | 是否可共享 | 是否可变 |
| :--- | :--- | :--- | :--- |
| `/bin` | 基本用户命令（现多为 `/usr/bin` 软链） | 可 | 否 |
| `/sbin` | 系统管理命令 | 可 | 否 |
| `/etc` | 主机专属配置文件 | 否 | 是 |
| `/home` | 用户家目录 | 否 | 是 |
| `/root` | root 的家目录 | 否 | 是 |
| `/tmp` | 临时文件（Sticky 位，重启可能清空） | 可 | 是 |
| `/var` | 可变数据（日志、缓存、spool） | 否 | 是 |
| `/usr` | 只读的用户级程序与资源 | 可 | 否 |
| `/lib` | 共享库与内核模块 | 可 | 否 |
| `/dev` | 设备文件 | 否 | 是 |
| `/proc` | 内核与进程的伪文件系统 | 否 | 是 |
| `/sys` | 内核对象与设备树 (sysfs) | 否 | 是 |
| `/mnt` `/media` | 临时挂载点 | 否 | 是 |
| `/opt` | 附加的第三方软件包 | 否 | 是 |

<KnowledgeCard type="tip" title="可共享/可变的二维分类">

FHS 用两个正交维度描述目录：**是否可共享**（能否跨主机网络挂载）与**是否可变**（内容是否随运行改变）。`/usr` 是可共享只读，`/var` 是不可共享可变，`/home` 是不可共享可变。这为容器镜像分层提供了理论依据。

</KnowledgeCard>

## 4. 挂载与 `/proc` 伪文件

```bash
mount /dev/sdb1 /mnt/data     # 把设备挂到挂载点
findmnt                       # 以树形显示挂载
df -hT                        # 显示各挂载点用量与类型
```

`/proc` 与 `/sys` **不占用磁盘**，而是内核对内存数据结构的实时视图：

```bash
cat /proc/cpuinfo             # CPU 信息
cat /proc/meminfo             # 内存信息
ls /proc/$$                   # 当前 shell 进程的目录
cat /proc/$$/status           # 进程状态
```

## 5. 实测 inode 机制

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "hello" > a.txt
ln a.txt b.txt          # 硬链接
ln -s a.txt c.txt       # 软链接

echo "== ls -li =="
ls -li a.txt b.txt c.txt

echo "== stat nlink =="
stat -c '%n inode=%i links=%h' a.txt b.txt c.txt

rm a.txt
echo "== a 删除后 =="
cat b.txt               # 仍可读 (nlink 从 2 减为 1)
cat c.txt 2>/dev/null || echo "c.txt 悬空链接"
```

预期输出要点：`a.txt` 与 `b.txt` inode 相同、`links=2`；删除 `a.txt` 后 `b.txt` 内容不变，而 `c.txt` 因目标消失变为悬空。

---

## 6. 教材化例题与解析

### 例题 1：硬链接能否跨分区

**题目**：在 `/`（ext4）上对 `/mnt/usb/file`（vfat 分区）执行 `ln /mnt/usb/file ./link`，会发生什么？为什么？

<details>
<summary>Check Solution</summary>

**命令失败**，报 `Invalid cross-device link`。

**原因**：硬链接通过"在目录项里写入目标 inode 编号"实现，而 inode 编号仅在**单个文件系统内唯一**。跨文件系统时，源 inode 编号在目标文件系统中没有意义，甚至可能撞号，因此内核拒绝该操作。

**替代方案**：跨分区只能用软链接 `ln -s`，或直接 `cp`。若源是目录，无论何种链接都要用 `-s`。

</details>

### 例题 2：磁盘没满却写不进文件

**题目**：某服务器 `df -h` 显示根分区还有 40% 空闲，但新建文件报 "No space left on device"。请给出最可能的原因与排查命令。

<details>
<summary>Check Solution</summary>

**最可能原因：inode 耗尽**。大量小文件（如缓存、邮件队列、session 文件）耗尽了文件系统的 inode 表。inode 数量在 `mkfs` 时固定，与磁盘容量独立。

**排查**：

```bash
df -i                # 查看 inode 使用率（若 Inodes IUse% 达 100% 即确诊）
# 找出小文件最多的目录
find / -xdev -type f -printf '%h\n' 2>/dev/null | sort | uniq -c | sort -rn | head
```

**处理**：清理海量小文件；或（需重建）用 `mkfs -i` 调整 inode 密度，或选 `xfs`/`btrfs` 等动态 inode 的文件系统。

</details>

---

## 7. 练习库 (Exercises)

### 练习 1：df 与 du 不一致

**题目**：`df` 显示磁盘已用 100G，但 `du -sh /` 只统计出 60G。解释 40G 差值最可能的来源。

<details>
<summary>Check Solution</summary>

常见原因：

1. **已删除但仍被打开的文件**：进程持有 fd 未关闭时，`rm` 后空间不释放，`du` 看不到（无目录项），但 `df` 计入。
   ```bash
   lsof +L1        # 列出被删除但仍打开的文件
   ```
2. **挂载覆盖**：某目录下原有文件被新挂载点遮挡，`du` 不遍历被遮挡内容。
3. **inode 元数据、日志、预留块**：ext4 默认预留 5% 给 root，`df` 计入。
4. **稀疏文件/保留区的差异**。

**修复(常见第 1 类)**：重启或让持有 fd 的进程关闭文件（`service X restart`）。

</details>

### 练习 2：识别软链接的删除行为

**题目**：`ln -s /data/real.dat link.dat` 之后执行 `rm link.dat`，`/data/real.dat` 是否被删除？若执行 `rm -r 目标目录/`（目标是目录软链接）呢？

<details>
<summary>Check Solution</summary>

- `rm link.dat`：仅删除**软链接文件本身**，`/data/real.dat` 完好无损。软链接与目标是两个独立实体。
- `rm -r 目录软链接`：对**软链接**加 `-r` 通常也只删链接（GNU coreutils 不会跟随）。但要警惕 `rm -r 目录软链接/`（末尾带 `/`）——某些实现会跟随进入目标目录并删除其内容。**结论：删除软链接等同删除一个普通小文件；末尾斜杠会改变语义，务必谨慎。**

</details>
