---
title: Linux 基础教程
description: 面向初学者的 Linux 入门教材，覆盖内核与 Shell、文件系统与 FHS、常用命令、权限、管道与文本处理、进程、软件包、SSH 与基础 Shell 语法。
---

# Linux 基础教程

> 教材化导言：本教程面向首次系统学习 Linux 的读者，目标是掌握命令行环境下的日常操作与基本管理能力。内容包括内核与 Shell 的角色、文件系统与 FHS 目录规范、常用命令、用户组与权限、重定向与管道、文本处理、进程与信号、帮助系统、软件包管理概念、SSH 与网络命令以及基础 Shell 语法。前置知识仅为基本的计算机操作；无需编程经验，但应理解文件与目录的基本概念。

<KnowledgeCard type="info" title="核心定义">

Linux 是一个自由开源的**类 Unix 操作系统内核**，通常与 GNU 工具集、Shell、系统库和软件包管理器组合成完整发行版。内核负责管理 CPU、内存、设备和进程，通过系统调用向上层程序提供服务；Shell 是用户与内核之间的命令解释器。

</KnowledgeCard>

## 1. 内核、Shell 与系统结构

### 1.1 内核与用户空间

Linux 采用内核态与用户态分离的设计。用户程序不能直接访问硬件，而是通过系统调用（如文件读写、进程创建、网络通信）请求内核服务。内核负责进程调度、虚拟内存、文件系统、设备驱动与网络协议栈；发行版则在用户空间提供 Shell、库与软件包。

| 组件 | 示例 | 职责 |
| --- | --- | --- |
| 内核 | Linux kernel | 进程、内存、文件系统、设备与网络管理 |
| Shell | bash、zsh、sh、fish | 解释命令、展开变量与通配符、组织管道 |
| 用户空间工具 | coreutils、grep、find、ssh | 完成具体文件、文本与网络操作 |
| 包管理器 | apt、dnf、pacman | 安装、升级、卸载与依赖解析 |

### 1.2 命令执行流程

命令通常由“命令名 + 选项 + 参数”组成，选项可用短格式 `-a` 或长格式 `--all`。Shell 先解析引号、变量与通配符，再按 `PATH` 环境变量查找可执行文件并启动子进程；命令结束后的退出码保存在 `$?` 中，`0` 表示成功，非零表示失败。

```bash
echo "$PATH"               # 查看可执行文件搜索路径
type -a ls                 # 显示命令是别名、函数还是可执行文件
ls -l /etc/passwd          # 短选项与参数
ls --human-readable -l     # 长选项
echo "上一条命令退出码：$?"
```

若命令不存在会返回 127，权限不足通常返回 126。可以在一行中用分号或逻辑运算符组合命令：`cmd1 && cmd2` 表示前者成功才执行后者，`cmd1 || cmd2` 表示前者失败才执行后者。

## 2. 文件系统与 FHS

### 2.1 文件、目录与 inode

Linux 中“一切皆文件”：普通文件、目录、设备、管道和套接字都通过文件接口访问。每个文件由 inode 描述类型、权限、属主、大小与数据块位置；文件名是目录项到 inode 的映射。**硬链接**指向同一 inode，删除一个名字不会删除数据，直到链接计数归零；**符号链接**是保存目标路径的特殊文件，目标删除后链接失效。

```bash
ln report.txt report-hard.txt      # 创建硬链接，不能跨文件系统
ln -s /opt/app/config.yml current  # 创建符号链接
ls -li report.txt report-hard.txt  # 查看 inode 编号
readlink current                   # 查看符号链接目标
```

路径分为绝对路径（以 `/` 开头）与相对路径（相对于当前目录）。特殊目录 `.` 表示当前目录，`..` 表示父目录，`~` 表示当前用户家目录，`-` 在 `cd` 中表示上一个工作目录。

### 2.2 文件系统层次标准 FHS

| 目录 | 主要用途 | 目录 | 主要用途 |
| --- | --- | --- | --- |
| `/` | 根目录，所有路径起点 | `/etc` | 系统与软件配置 |
| `/home` | 普通用户家目录 | `/root` | 超级用户家目录 |
| `/bin`、`/usr/bin` | 常用用户命令 | `/sbin`、`/usr/sbin` | 系统管理命令 |
| `/var` | 日志、缓存、队列等变动数据 | `/tmp` | 临时文件，重启可能清理 |
| `/proc` | 进程与内核运行信息的虚拟文件系统 | `/dev` | 设备文件 |
| `/opt` | 第三方独立软件安装目录 | `/media`、`/mnt` | 可移动介质与临时挂载点 |

现代发行版常把 `/bin`、`/sbin`、`/lib` 合并为指向 `/usr` 下对应目录的符号链接，但 FHS 的分类逻辑仍是定位系统资源的基础。

## 3. 基本命令与文件操作

| 任务 | 常用命令 | 说明 |
| --- | --- | --- |
| 查看位置 | `pwd`、`ls` | `ls -la` 显示隐藏文件与详细信息 |
| 切换目录 | `cd` | 不带参数回到 `~` |
| 创建 | `mkdir -p a/b/c`、`touch file` | `-p` 自动创建父目录 |
| 复制与移动 | `cp -r src dst`、`mv old new` | `mv` 也可用于重命名 |
| 删除 | `rm -i file`、`rmdir dir` | 删除目录用 `rm -r`，务必确认路径 |
| 查看内容 | `cat`、`less`、`head -n 5`、`tail -n 5` | 大文件用 `less` 或 `tail -f` |
| 查找文件 | `find /var/log -name "*.log" -size +10M` | 支持按名称、类型、大小、时间查找 |
| 归档压缩 | `tar -czf backup.tar.gz dir/` | 解包为 `tar -xzf backup.tar.gz` |

```bash
mkdir -p ~/lab/notes && cd ~/lab/notes
touch draft.txt
printf '第一行\n第二行\n' > draft.txt
cp draft.txt copy.txt
mv copy.txt renamed.txt
ls -lh
tail -n 1 draft.txt
```

`rm -rf` 会递归强制删除且通常不进入回收站；执行前应先用 `ls` 或 `find` 确认目标，避免在变量为空或路径拼接错误时误删。`find` 的 `-exec` 可对结果执行操作，例如 `find . -name "*.tmp" -delete`，但同样应先预览结果。

## 4. 用户、组与权限

### 4.1 用户与组

系统通过 UID 标识用户、GID 标识组，超级用户 root 的 UID 为 0。`/etc/passwd` 保存用户名、UID、GID、家目录与登录 Shell；`/etc/shadow` 保存加密口令散列与口令过期策略，普通用户不可读；`/etc/group` 保存组名、GID 与成员列表。

```bash
id alice                         # 查看用户的 UID、GID 与所属组
whoami                           # 当前用户名
sudo groupadd developers         # 创建组
sudo useradd -m -s /bin/bash alice
sudo passwd alice                # 设置口令
sudo usermod -aG developers alice # 追加附加组，-a 不可省略
groups alice
```

`useradd -m` 创建家目录，`-s` 指定登录 Shell；`usermod -G` 会覆盖原有附加组，追加组必须使用 `-aG`。用户重新登录后新组才在会话中生效。

### 4.2 权限模型

每个文件有属主（user）、属组（group）和其他人（other）三类身份，每类拥有读 `r`、写 `w`、执行 `x` 三种权限。权限数字满足：

$$P = 4r + 2w + x,\qquad r,w,x \in \{0,1\}$$

| 身份 | 数值位 | 普通文件含义 | 目录含义 |
| --- | --- | --- | --- |
| 属主 | 百位 | 读取、修改、执行文件 | 列出、增删条目、进入目录 |
| 属组 | 十位 | 同属组用户的权限 | 同属组用户的目录权限 |
| 其他人 | 个位 | 其他用户的权限 | 其他用户的目录权限 |

```bash
chmod u+x deploy.sh          # 符号方式：属主增加执行权限
chmod 750 deploy.sh          # 数字方式：rwxr-x---
chmod -R g+w shared/         # 递归修改属组写权限
chown alice:developers app/  # 同时修改属主与属组
chown -R alice app/          # 递归修改属主，慎用
```

目录至少要具备 `x` 权限才能穿越并访问其子项；只有 `r` 而无 `x` 时能看到文件名，但无法读取文件属性或进入目录。特殊权限位：setuid（4）让可执行文件以属主身份运行，setgid（2）作用于目录时使新建文件继承目录属组，sticky（1）用于目录，限制用户只能删除自己的文件，常见于 `/tmp` 的 `1777`。

`umask` 定义新建文件与目录时默认被屏蔽的权限位，普通文件基数为 `0666`，目录基数为 `0777`：

$$M_{\text{file}} = 0666 \mathbin{\&} \neg M_{\text{umask}},\qquad M_{\text{dir}} = 0777 \mathbin{\&} \neg M_{\text{umask}}$$

```bash
umask                        # 常见输出 0022
umask 027                    # 禁止同组写、其他人所有权限
touch new.txt && mkdir newdir
stat -c '%a %n' new.txt newdir  # 640 new.txt 与 750 newdir
```

### 例题 1：目录权限与 umask 计算

将 `/srv/app` 的属主设为 `alice`、属组设为 `dev`，要求属主可读写并进入目录，同组可读并进入目录，其他人无任何权限；目录内新建文件自动继承 `dev` 组。写出命令与数字权限，并计算 `umask 027` 时普通文件和目录的默认权限。

<details><summary>Check Solution</summary>

```bash
sudo chown alice:dev /srv/app
sudo chmod 2750 /srv/app
```

属主权限 `rwx` 为 7，属组权限 `r-x` 为 5，其他人权限为空为 0；设置 setgid 后权限为 `2750`，新文件会继承目录属组 `dev`。当 `umask` 为 `027`（二进制屏蔽位为组写与其他全部）时，普通文件默认 `0666 & ~027 = 0640`（属主读写、属组只读），目录默认 `0777 & ~027 = 0750`（属主读写执行、属组读执行）。`/srv/app` 的属主还需具备目录的进入权限 `x`，否则无法访问目录内文件。

</details>

## 5. 重定向、管道与文本处理

每个进程默认打开三个文件描述符：标准输入 0、标准输出 1、标准错误 2。重定向改变描述符指向，管道把前一命令的标准输出连接到后一命令的标准输入。

```bash
command > out.txt        # 覆盖标准输出到文件
command >> out.txt       # 追加标准输出
command 2> error.log     # 仅重定向标准错误
command > all.log 2>&1   # 标准输出与错误合并到同一文件
command < input.txt      # 从文件读取标准输入
ls -l | less             # 通过管道分页查看
make 2>&1 | tee build.log # 同时显示并保存输出
find . -name "*.tmp" -print0 | xargs -0 rm  # 安全处理含空格文件名
```

| 工具 | 典型用途 | 示例 |
| --- | --- | --- |
| `grep` | 按模式筛选行 | `grep -in "error" app.log` |
| `sort` | 排序 | `sort -k2 -n scores.txt` |
| `uniq` | 相邻去重与计数 | `uniq -c sorted_names.txt` |
| `cut` | 按分隔符取字段 | `cut -d: -f1 /etc/passwd` |
| `tr` | 字符替换或删除 | `tr 'a-z' 'A-Z'` |
| `wc` | 统计行数、词数、字节数 | `wc -l < file` |
| `head`/`tail` | 取开头或结尾若干行 | `tail -n 20 app.log` |

### 例题 2：日志统计管道

日志文件 `access.log` 每行格式为 `IP 方法 路径 状态码`，例如 `10.0.0.5 GET /index.html 200`。统计状态码为 `200` 的请求总数，并输出 200 请求次数最多的前 2 个 IP。

<details><summary>Check Solution</summary>

```bash
grep ' 200$' access.log | wc -l
grep ' 200$' access.log | cut -d' ' -f1 | sort | uniq -c | sort -nr | head -n 2
```

`grep ' 200$'` 利用行尾锚点 `$` 只匹配状态码恰好为 200 的行；`wc -l` 统计行数。第二条管道先用 `cut -d' ' -f1` 取出 IP，`sort` 将相同 IP 排到一起，`uniq -c` 统计连续重复次数，`sort -nr` 按次数数值降序排列，最后用 `head -n 2` 取前两名。若 IP 字段位置不固定，应改用 `awk` 或日志解析器。

</details>

## 6. 进程查看与信号

程序运行后成为进程，拥有唯一 PID、父进程 PPID、状态、资源占用与优先级。`ps aux` 或 `ps -ef` 快照查看进程，`top`（或 `htop`）动态查看 CPU 与内存占用，`pgrep -a sshd` 按名称查找 PID。前台任务可用 `Ctrl+C` 中断；在命令后加 `&` 放入后台，`jobs` 查看作业，`fg %1` 调回前台，`bg %1` 让暂停的作业继续在后台运行。

| 信号 | 编号 | 默认行为与常见用途 |
| --- | --- | --- |
| `SIGTERM` | 15 | 请求进程优雅退出，可被捕获或忽略 |
| `SIGKILL` | 9 | 强制终止，不可捕获，可能留下不一致状态 |
| `SIGINT` | 2 | 键盘中断，通常对应 `Ctrl+C` |
| `SIGHUP` | 1 | 终端断开或配置热重载约定 |
| `SIGSTOP`/`SIGCONT` | 19/18 | 暂停与继续进程 |
| `SIGTSTP` | 20 | 终端挂起，通常对应 `Ctrl+Z` |

```bash
sleep 300 &                  # 后台运行
jobs -l                      # 查看作业及 PID
kill -TERM %1                # 向作业 1 发送优雅终止信号
kill -9 12345                # 强制终止 PID 为 12345 的进程，最后手段
pkill -u alice sleep         # 按用户与进程名匹配发送信号
```

应优先发送 `SIGTERM` 给程序清理资源的机会，只有进程无响应时才使用 `SIGKILL`。`kill` 默认发送 `SIGTERM`，`kill -l` 可列出信号名与编号。

## 7. 帮助与文档

`man` 是系统手册页入口，按章节组织：第 1 章用户命令、第 2 章系统调用、第 3 章库函数、第 5 章配置文件格式、第 7 章约定与杂项、第 8 章系统管理命令。同名条目出现在多个章节时需指定章节号，例如 `man 5 passwd` 查看口令文件格式，而 `man 1 passwd` 查看修改口令命令。

```bash
man ls                       # 查看命令手册，按 q 退出，/ 搜索
man 5 passwd                 # 查看 /etc/passwd 格式
man -k "copy files"          # 按关键字搜索手册
ls --help                    # 多数 GNU 命令提供简要帮助
help cd                      # 查看 Shell 内建命令帮助
type cd                      # 判定命令类型，内建命令不能用 man 查到
```

手册页通常包含 NAME、SYNOPSIS、DESCRIPTION、OPTIONS、FILES、EXAMPLES、SEE ALSO 等小节。遇到不熟悉的命令先查 `--help`，需要完整语义再查 `man`，这比依赖记忆选项更可靠。

## 8. 软件包管理概念

Linux 发行版通过软件包管理器维护软件：包文件包含程序、配置、元数据与安装脚本；仓库提供索引与包文件，客户端解析依赖关系、校验签名并记录已安装文件，以便升级与卸载。

| 发行版家族 | 高层工具 | 底层工具 | 包格式 | 常用安装与更新 |
| --- | --- | --- | --- | --- |
| Debian/Ubuntu | `apt` | `dpkg` | `.deb` | `apt update`、`apt install`、`apt upgrade` |
| RHEL/Fedora/Rocky | `dnf` | `rpm` | `.rpm` | `dnf install`、`dnf upgrade` |
| Arch Linux | `pacman` | `pacman` | `.pkg.tar.zst` | `pacman -Syu` |
| openSUSE | `zypper` | `rpm` | `.rpm` | `zypper refresh`、`zypper update` |

```bash
sudo apt update                 # 刷新仓库元数据，不安装软件
apt search "text editor"        # 搜索包
sudo apt install nginx          # 安装并自动解析依赖
apt show nginx                  # 查看版本、依赖与描述
sudo apt remove nginx           # 卸载软件但保留部分配置
sudo apt autoremove             # 清理不再需要的自动依赖
```

`apt update` 与 `apt upgrade` 不同：前者只更新索引，后者安装可用更新。不要混用不同家族的包管理器直接修改系统目录；生产环境应优先使用发行版仓库，并从官方渠道获取第三方仓库密钥。

## 9. SSH 与常用网络命令

SSH 通过加密通道提供远程登录与文件传输。推荐使用公钥认证：客户端生成密钥对，私钥留在本地并设置严格权限，公钥写入远程主机 `~/.ssh/authorized_keys`。

```bash
ssh-keygen -t ed25519 -C "alice@laptop"   # 生成密钥对
ssh-copy-id alice@server.example.com      # 上传公钥到远程主机
ssh alice@server.example.com              # 远程登录
scp report.pdf alice@server:/home/alice/  # 复制文件到远程
sftp alice@server.example.com             # 交互式文件传输
```

`~/.ssh/config` 可为常用主机配置别名、用户名、端口与私钥路径：

```text
Host prod
    HostName 203.0.113.10
    User deploy
    Port 22
    IdentityFile ~/.ssh/id_ed25519
```

之后可直接执行 `ssh prod`、`scp file prod:/tmp/`。私钥文件权限应为 `600`，`~/.ssh` 目录应为 `700`，远程 `authorized_keys` 应为 `600`；不要把私钥上传到服务器或提交到版本库。

| 命令 | 作用 | 示例 |
| --- | --- | --- |
| `ip addr` | 查看网卡与 IP 地址 | `ip -br addr` |
| `ip route` | 查看路由表与默认网关 | `ip route get 1.1.1.1` |
| `ping` | 测试 ICMP 连通性与延迟 | `ping -c 4 example.com` |
| `ss` | 查看套接字与监听端口 | `ss -tulnp` |
| `curl` | 发起 HTTP 请求并查看响应 | `curl -I example.com` |
| `dig`/`getent` | 查询 DNS 解析 | `dig example.com`、`getent hosts example.com` |
| `traceroute` | 查看路径上逐跳路由 | `traceroute example.com` |

网络排障可遵循自下而上的顺序：先确认本机地址与链路（`ip addr`），再测试网关与外部连通性（`ping`），检查端口监听与连接（`ss`），最后验证 DNS 与应用协议（`dig`、`curl -v`）。

## 10. Shell 基础语法

Shell 脚本是解释执行的文本文件，首行 shebang 指定解释器。变量赋值等号两侧不能有空格，引用变量使用 `$name` 或 `${name}`；单引号内不做变量展开，双引号内会展开变量与命令替换，因此含空格变量应写为 `"$name"`。

```bash
#!/usr/bin/env bash
name=${1:-world}             # 位置参数 1，未提供时使用默认值
count=${2:-3}
if [[ ! $count =~ ^[0-9]+$ ]]; then
  echo "count 必须是非负整数" >&2
  exit 1
fi
for ((i = 1; i <= count; i++)); do
  printf '%s: %s\n' "$i" "$name"
done
```

脚本保存为 `hello.sh` 后执行 `chmod +x hello.sh && ./hello.sh Ada 2`，或直接 `bash hello.sh Ada 2`。常用状态码可由 `$?` 读取，`$#` 表示参数个数，`$@` 表示全部位置参数，`$0` 是脚本名。命令替换写作 `$(command)`，算术展开写作 `$((1 + 2))`。

```bash
if [ -f report.txt ] && [ -r report.txt ]; then
  echo "文件存在且可读"
fi
for file in *.log; do
  printf '%8s %s\n' "$(wc -l < "$file")" "$file"
done
while IFS= read -r line; do
  printf '行内容：%s\n' "$line"
done < input.txt
case "$1" in
  start) echo "启动" ;;
  stop) echo "停止" ;;
  *) echo "用法：$0 {start|stop}" >&2; exit 2 ;;
esac
```

条件测试中 `[ ]` 是 POSIX 语法，`[[ ]]` 是 bash 扩展并支持正则与 `&&`/`||`；文件测试如 `-e` 存在、`-f` 普通文件、`-d` 目录、`-r` 可读、`-x` 可执行。函数定义写作 `name() { ...; }`，返回值通过 `return` 设置退出码，命令替换可捕获输出。脚本应在关键命令后检查退出码，并对变量加引号，避免空格与通配符引发意外展开。

## 11. 综合训练

### 练习

1. 创建用户 `devuser` 并设置其主组为 `developers`、附加组为 `sudo`；说明 `/etc/passwd` 与 `/etc/shadow` 分别存储哪些信息。
2. 生成 ed25519 SSH 密钥，将公钥部署到 `server`，配置别名 `web` 使用用户 `deploy`，并把本地 `site.tar.gz` 传到远程 `/tmp/`。
3. 编写脚本 `count_log.sh`：接收一个文件路径参数，若文件不存在或不可读则报错退出，否则输出总行数与含 `ERROR` 的行数。

<details><summary>Check Solution</summary>

```bash
# 1. 用户与组
sudo groupadd -f developers
sudo useradd -m -s /bin/bash -g developers devuser
sudo usermod -aG sudo devuser
id devuser
# /etc/passwd 保存用户名、UID、GID、家目录与登录 Shell；
# /etc/shadow 保存口令散列与口令有效期策略，仅 root 可读。
```

```bash
# 2. SSH 与传输
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -C "dev@local"
ssh-copy-id deploy@server
cat >> ~/.ssh/config <<'EOF'
Host web
    HostName server
    User deploy
    IdentityFile ~/.ssh/id_ed25519
EOF
scp site.tar.gz web:/tmp/
```

```bash
#!/usr/bin/env bash
# count_log.sh
file=${1:?用法：$0 文件路径}
if [[ ! -f $file || ! -r $file ]]; then
  echo "文件不存在或不可读：$file" >&2
  exit 1
fi
printf '总行数：%s\n' "$(wc -l < "$file")"
printf 'ERROR 行数：%s\n' "$(grep -c 'ERROR' "$file")"
```

第 1 题用 `useradd -g` 指定已存在的 `developers` 为主组，`-aG` 仅用于追加附加组；管理员组在 Debian/Ubuntu 中通常为 `sudo`，在 RHEL 系中通常为 `wheel`。第 2 题应确保私钥权限为 `600`，`ssh-copy-id` 会创建远程 `~/.ssh` 与 `authorized_keys` 并设置合适权限。第 3 题用 `${1:?消息}` 在缺少参数时立即报错退出；`wc -l < "$file"` 避免把文件名计入输出，`grep -c` 输出匹配行数且无匹配时返回状态码 1，但在命令替换中仍会正常输出 `0`。

</details>

4. 把权限 `rwxr-xr--` 转换为八进制表示；若某可执行文件属主为 `root` 且权限为 `4755`，解释 `4` 的含义与潜在安全风险。
5. 统计 `access.log` 中状态码为 `200` 的请求数，并输出出现次数最多的 3 个 IP 及其次数（日志格式：`IP 时间 请求 状态码 字节数`）。

<details><summary>Check Solution</summary>

```bash
# 4. 权限换算与特殊位
# rwx=7  r-x=5  r--=4  →  rwxr-xr-- = 754
chmod 754 file
# 4755 中的 4 是 setuid 位：程序执行时进程以文件属主 root 的权限运行，
# 典型例子是 passwd、sudo。若可执行文件存在漏洞，攻击者可借此提权，
# 因此对 setuid 程序要格外审计，且脚本类文件上的 setuid 通常被内核忽略。
stat -c '%a %U %n' /usr/bin/passwd   # 查看典型 setuid 程序
```

```bash
# 5. 日志统计
ok=$(awk '$4 == 200 {n++} END {print n+0}' access.log)
echo "200 请求数：$ok"
awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -3
```

第 4 题中八进制权限由「属主、属组、其他」三组各三位二进制位（`r=4, w=2, x=1`）相加得到：`rwx=7`、`r-x=5`、`r--=4`，合起来即 754。`4755` 的前导 `4` 是 setuid，后三位 755 表示属主 `rwx`、属组与其他 `r-x`。第 5 题 `awk '$4 == 200'` 按空格分隔后的第 4 列（状态码）过滤，`uniq -c` 前必须 `sort` 把相同 IP 聚到一起，最后的 `sort -rn | head -3` 得到 Top 3；若状态码列含非数字字符，可改用 `awk '$4 ~ /^200$/'` 精确匹配。

</details>
