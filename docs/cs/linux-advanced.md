---
title: Linux 进阶教程
description: 深入 Linux 系统管理，涵盖进程与作业控制、systemd、ACL 与 capabilities、存储与 RAID、网络诊断、Shell 进阶、性能排障、安全加固与容器基础。
---

# Linux 进阶教程

> 教材化导言：本教程面向已掌握 Linux 基础命令的读者，目标是建立系统级排障与运维能力，能够定位服务、权限、存储、网络与性能问题。内容包括进程与作业控制、systemd 服务管理、权限进阶、磁盘与 LVM/RAID、网络配置与抓包、Shell 脚本与 sed/awk、性能观察、日志与安全加固、容器与虚拟化以及综合排障案例。前置知识包括文件权限、重定向与管道、进程与信号、SSH 与基础 Shell 语法。

<KnowledgeCard type="info" title="核心定义">

Linux 系统管理可以看作对**资源与状态**的观测和控制：进程是调度的基本单位，systemd 管理服务生命周期，权限机制控制主体对客体的访问，文件系统与块设备提供持久化存储，网络协议栈负责通信。排障的本质是从现象出发，用工具采集证据，定位资源或配置的异常环节。

</KnowledgeCard>

## 1. 进程与作业控制

### 1.1 进程生命周期与状态

进程由 `fork()` 创建子进程，再由 `exec()` 装载新程序，父进程通过 `wait()` 回收退出状态。Linux 进程状态包括运行或可运行 `R`、可中断睡眠 `S`、不可中断睡眠 `D`、停止 `T`、僵尸 `Z`；僵尸进程已退出但父进程尚未回收其退出码，孤儿进程会被 init 或 systemd 接管。每个进程还属于进程组与会话，控制终端作业控制以进程组为单位管理。

```bash
ps -eo pid,ppid,pgid,stat,ni,comm --sort=-%cpu | head
pgrep -a sshd                 # 按名称查找进程及完整命令行
ls -l /proc/12345/fd          # 查看进程打开的文件描述符
cat /proc/12345/status        # 查看状态、内存与凭证信息
```

### 1.2 作业控制、优先级与资源限制

`Ctrl+Z` 向前台作业发送 `SIGTSTP` 使其暂停，`bg` 让暂停的作业在后台继续，`fg` 调回前台，`jobs -l` 查看作业。需要脱离终端长期运行的服务应交给 systemd 管理，临时任务可使用 `nohup`、`setsid` 或终端复用器 `tmux`。优先级由 nice 值表示，范围从 -20（最高）到 19（最低）；普通用户只能提高 nice 值，降低 nice 值需要特权。`ulimit` 控制单进程资源上限。

```bash
sleep 300 &                   # 后台运行
jobs -l
kill -STOP %1 && kill -CONT %1
nice -n 10 tar -czf backup.tar.gz /srv/data
sudo renice -n 5 -p 12345
ulimit -n                     # 查看当前打开文件数软限制
ulimit -u                     # 查看用户进程数限制
```

`SIGTERM` 允许程序清理后退出，`SIGKILL` 不可捕获且不可忽略，可能导致数据不一致，应作为最后手段；`SIGHUP` 常用于通知守护进程重载配置。

## 2. systemd 服务管理

### 2.1 Unit 与 systemctl

systemd 以 unit 描述管理对象：`service` 表示常驻服务，`socket` 提供套接字激活，`timer` 提供定时任务，`target` 表示启动目标，`mount` 表示挂载点，`slice` 划分资源控制组。`systemctl start` 仅本次启动，`systemctl enable` 设置开机自启；`enable --now` 同时完成两者。修改 unit 文件后必须执行 `daemon-reload`。

| 命令 | 作用 |
| --- | --- |
| `systemctl status demo` | 查看运行状态、最近日志与主 PID |
| `systemctl start` / `stop` / `restart` | 启动、停止、重启服务 |
| `systemctl reload` | 不重启进程重新加载配置，需服务支持 |
| `systemctl enable --now` / `disable` | 设置或取消开机自启并立即生效 |
| `systemctl list-units --failed` | 列出失败单元 |
| `systemctl cat demo` / `edit demo` | 查看或创建覆盖配置片段 |

### 2.2 Service 与 Timer

服务单元通常包含 `[Unit]`、`[Service]`、`[Install]` 三段。`After` 与 `Wants` 只控制顺序与弱依赖，`Requires` 表示强依赖；`Restart=on-failure` 使异常退出后自动重启，但配置错误导致的反复崩溃应结合 `StartLimitBurst` 排查。

```ini
[Unit]
Description=Demo API
After=network-online.target
Wants=network-online.target
[Service]
User=app
WorkingDirectory=/srv/app
ExecStart=/usr/bin/python3 /srv/app/main.py
Restart=on-failure
RestartSec=3
[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now demo.service
systemctl status demo.service --no-pager
journalctl -u demo.service -b -n 50 --no-pager
systemctl list-timers --all
```

定时任务使用 `timer` 单元驱动同名的 `service`，并设置 `Type=oneshot`。`OnCalendar=*-*-* 02:30:00` 表示每天 02:30 触发，`Persistent=true` 会在关机期间错过的任务于下次启动后补跑；可用 `systemd-analyze calendar '*-*-* 02:30:00'` 验证表达式。

## 3. 权限进阶

### 3.1 ACL 访问控制列表

传统 rwx 只能区分属主、属组和其他人，ACL 可为特定用户或组追加细粒度权限，并保持原有权限位作为 ACL mask 的映照。`setfacl -m` 修改、`-x` 删除条目、`-b` 清空、`-d` 设置目录默认 ACL，使新建文件自动继承。

```bash
setfacl -m u:alice:rw report.txt
setfacl -m g:audit:r /srv/reports
setfacl -d -m u:alice:rwx /srv/shared
getfacl /srv/shared
setfacl -x u:alice report.txt
```

`ls -l` 中权限位末尾的 `+` 表示存在扩展 ACL；`getfacl` 输出中的 `mask` 限制组及命名用户/组的最大有效权限。备份与迁移时需用支持 ACL 的工具（如 `cp -a`、`tar --acls`）保留扩展属性。

### 3.2 sudo、Capabilities 与强制访问控制

`sudo` 按 `/etc/sudoers` 与 `/etc/sudoers.d/` 中的规则临时授权，必须使用 `visudo` 或 `visudo -f` 编辑以防语法错误锁死提权。最小授权应限定命令与参数，例如 `%dev ALL=(root) /usr/bin/systemctl restart app.service`；允许 `ALL` 或配置 `NOPASSWD: ALL` 基本等价于完全 root 权限，应严格审批。

```text
# /etc/sudoers.d/dev
%dev ALL=(root) /usr/bin/systemctl restart app.service
alice ALL=(root) NOPASSWD: /usr/bin/systemctl status app.service
```

Capabilities 将 root 特权拆分为独立能力，避免整段程序以 root 运行。例如 Web 服务绑定 1024 以下端口只需 `cap_net_bind_service`，抓包只需 `cap_net_raw` 与 `cap_net_admin`。`getcap` 查看文件能力，`setcap` 设置，`getpcaps PID` 查看进程能力；升级二进制文件后需重新确认能力位。

```bash
sudo setcap cap_net_bind_service=+ep /usr/local/bin/myweb
getcap /usr/local/bin/myweb
getpcaps 12345
sudo -l -U alice
```

SELinux 与 AppArmor 提供强制访问控制（MAC），在传统权限之外按策略限制进程可访问的文件、端口与能力。SELinux 使用 `getenforce`、`sestatus` 与 `ausearch` 查看状态与拒绝记录；AppArmor 使用 `aa-status` 与 `/var/log/syslog`。排障时应先确认是 DAC、ACL 还是 MAC 拒绝，再调整最小策略，不要直接关闭安全模块。

## 4. 磁盘、分区、文件系统与存储

### 4.1 块设备、分区与挂载

`lsblk -f` 查看块设备树、文件系统与挂载点，`blkid` 读取 UUID 与文件系统类型，`findmnt` 查看挂载关系。MBR 分区表有主分区数量与 2 TiB 容量限制，GPT 支持更大磁盘与更多分区。分区后使用 `mkfs.ext4`、`mkfs.xfs` 等创建文件系统，再挂载到目录。

```bash
lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINTS
sudo parted /dev/sdb mklabel gpt
sudo parted -a optimal /dev/sdb mkpart primary ext4 0% 100%
sudo mkfs.ext4 /dev/sdb1
sudo mkdir -p /data && sudo mount /dev/sdb1 /data
sudo blkid /dev/sdb1
```

持久化挂载写入 `/etc/fstab`，推荐使用 `UUID=` 避免设备名变化。典型条目为 `UUID=xxxx /data ext4 defaults,noatime 0 2`，其中最后两列为 dump 标志与 fsck 检查顺序。修改后执行 `sudo findmnt --verify --verbose`，再用 `sudo mount -a` 验证，防止配置错误导致系统无法启动。容量排查使用 `df -h`、inode 排查使用 `df -i`、目录占用排查使用 `du -xh --max-depth=1 /var | sort -h`。

### 4.2 LVM 与 RAID

LVM 在物理磁盘与文件系统之间增加逻辑卷层：物理卷（PV）组成卷组（VG），卷组再划分为逻辑卷（LV）。逻辑卷可在线扩容，文件系统支持在线扩缩时配合 `-r` 自动扩展；XFS 只能扩大不能缩小。

```bash
sudo pvcreate /dev/sdb /dev/sdc
sudo vgcreate data_vg /dev/sdb /dev/sdc
sudo lvcreate -L 50G -n logs_lv data_vg
sudo mkfs.ext4 /dev/data_vg/logs_lv
sudo lvextend -L +10G -r /dev/data_vg/logs_lv
pvs && vgs && lvs
```

RAID 通过多盘组合提升可靠性或吞吐。设单盘容量为 $C$、磁盘数为 $N$，常见可用容量为：

| 级别 | 最少磁盘 | 可用容量 | 容错能力 | 典型场景 |
| --- | --- | --- | --- | --- |
| RAID 0 | 2 | $N C$ | 无，任一盘故障即丢数据 | 临时缓存、追求吞吐 |
| RAID 1 | 2 | $C$ | 镜像允许每组坏 1 盘 | 系统盘、重要小数据 |
| RAID 5 | 3 | $(N-1)C$ | 允许坏 1 盘，重建压力大 | 读多写少的数据盘 |
| RAID 6 | 4 | $(N-2)C$ | 允许坏 2 盘 | 大容量廉价盘阵列 |
| RAID 10 | 4 | $\frac{N}{2}C$ | 每组镜像可坏 1 盘 | 数据库等高性能高可用 |

软件 RAID 可用 `mdadm` 管理，硬件 RAID 由阵列卡处理。RAID 不是备份：误删除、文件系统损坏与勒索软件会同步影响所有成员盘，仍需独立备份并定期演练恢复。

### 例题 1：RAID 容量与容错计算

现有 4 块 4 TB 磁盘，分别构建 RAID 5、RAID 6 与 RAID 10，求各自的可用容量与可容忍故障盘数，并说明哪种方案适合数据库主库。

<details><summary>Check Solution</summary>

RAID 5 可用容量为 $(4-1)\times 4 = 12$ TB，可坏 1 盘；RAID 6 可用容量为 $(4-2)\times 4 = 8$ TB，可坏 2 盘；RAID 10 可用容量为 $\frac{4}{2}\times 4 = 8$ TB，镜像对中每组可坏 1 盘，最坏情况下若同一镜像对的两块盘同时损坏仍会丢失数据。数据库主库通常写延迟敏感、随机 I/O 多，RAID 10 没有 RAID 5/6 的奇偶校验写惩罚且重建更快，因此优先选择 RAID 10，并配合独立备份与 UPS。

</details>

## 5. 网络配置与诊断

### 5.1 地址、路由与监听端口

`ip` 是查看和配置网络的标准工具：`ip -br link` 查看网卡状态，`ip -br addr` 查看地址，`ip route` 查看路由与默认网关。现代发行版常通过 NetworkManager（`nmcli`）或 netplan 持久化配置，临时 `ip addr add` 在重启或网络重载后丢失。IPv4 网段 CIDR 记作 $a.b.c.d/p$，可用主机数在常规子网中为：

$$H = 2^{32-p} - 2$$

减去的是网络地址与广播地址；点对点链路与特殊用途网段存在例外。

```bash
ip -br addr
ip route show
ip route get 8.8.8.8
ss -tulnp                         # TCP/UDP 监听端口与进程
ss -tnp state established         # 已建立连接
resolvectl status                 # systemd-resolved 的 DNS 状态
```

### 5.2 抓包与诊断流程

`tcpdump` 在链路层抓取并过滤报文，需要 root 或 `CAP_NET_RAW`/`CAP_NET_ADMIN`。抓包数据可能包含敏感信息，应限制范围、保存权限并控制留存时间；生产环境优先限定接口、端口和包数量。

```bash
sudo tcpdump -D                          # 列出可抓包接口
sudo tcpdump -ni eth0 -c 20 'tcp port 443'
sudo tcpdump -ni any 'host 10.0.0.8 and icmp'
sudo tcpdump -ni eth0 -w /tmp/dns.pcap 'udp port 53'
sudo tcpdump -nr /tmp/dns.pcap -c 5
```

故障定位按层次推进：链路与地址（`ip link`、`ip addr`）、邻居与路由（`ip neigh`、`ip route get`）、端口与连接（`ss`、`nc -vz`）、DNS（`dig +short`、`getent hosts`）、TLS 与应用（`curl -v`）、报文细节（`tcpdump`）。防火墙层可使用 `nft list ruleset`、`iptables -S`、`firewall-cmd --list-all` 或 `ufw status verbose` 检查，默认策略应拒绝入站，仅显式放行必要端口。

## 6. Shell 脚本进阶与 sed/awk/正则

### 6.1 严格模式与健壮脚本

脚本开头启用 `set -euo pipefail`：未定义变量报错、管道中任一命令失败即失败、简单命令失败退出脚本。要允许某些命令失败，应显式放在 `if` 条件或 `||` 后，而不是关闭严格模式。`trap cleanup EXIT` 确保临时目录和锁在正常或异常退出时清理；数组用 `arr=(...)` 定义，并使用 `"${arr[@]}"` 保留元素边界。

```bash
#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
cleanup() { rm -rf "$tmp"; }
trap cleanup EXIT
if (($# == 0)); then
  echo "用法：$0 文件..." >&2
  exit 2
fi
for file in "$@"; do
  [[ -f $file ]] || { echo "跳过：$file" >&2; continue; }
  printf '%s\t%s\n' "$(wc -l < "$file")" "$file"
done
```

### 6.2 sed、awk 与正则表达式

sed 面向行进行替换、删除、插入与打印，默认不改原文件，`-i` 原地修改，`-E` 启用扩展正则。awk 按记录与字段处理结构化文本，`FS` 定义输入分隔符，`NR` 为记录号，`NF` 为字段数，`$1` 到 `$NF` 为字段，`END` 块在输入结束后执行聚合计算。

```bash
sed -n '1,5p' app.log                  # 打印前 5 行
sed -E 's/[0-9]+/NUM/g' report.txt     # 所有数字替换为 NUM
sed -i.bak '/^#/d' config.ini          # 原地删除注释行并留下 .bak
awk -F: '{print $1 ":" $3}' /etc/passwd
awk '{sum += $5; n++} END {if (n) printf "%.2f\n", sum / n}' access.log
```

正则表达式描述文本模式：`^` 与 `$` 锚定行首行尾，`.` 匹配任意单字符，`[0-9]` 表示字符集合，`*`、`+`、`?` 表示重复次数，`( )` 与 `|` 表示分组和选择。`grep -E`、`sed -E` 与 awk 默认使用扩展正则的不同子集；模式中的字面量 `.`、`*`、`?` 需转义。正则匹配基于有限自动机或回溯实现，复杂表达式可能带来灾难性回溯，应避免嵌套量词。

### 例题 2：使用 awk 分析访问日志

日志 `access.log` 每行字段为 `IP 方法 路径 状态码 延迟毫秒`。请输出状态码大于等于 500 的请求次数最多的前 2 个 IP，并计算状态码为 200 的请求平均延迟。

<details><summary>Check Solution</summary>

```bash
awk '$4 >= 500 {count[$1]++} END {for (ip in count) print count[ip], ip}' access.log \
  | sort -nr | head -n 2
awk '$4 == 200 {sum += $5; n++} END {
  if (n > 0) printf "平均延迟: %.2f ms\n", sum / n
  else print "没有 200 响应"
}' access.log
```

第一段以 `$1`（IP）为关联数组下标累计 5xx 次数，`END` 中遍历数组输出“次数 IP”，再通过管道按数值降序取前两行。第二段只累加 `$4 == 200` 的请求延迟 `$5`，并用计数器 `n` 防止除零。对超大日志可先 `grep` 精确过滤减少扫描量，但注意字段可能因路径含空格而变化，健壮实现应明确日志格式并校验字段数。

</details>

## 7. 性能观察与排障

性能分析可采用 USE 方法：对 CPU、内存、磁盘、网络逐一检查利用率（Utilization）、饱和度（Saturation）与错误（Errors）。`top` 提供进程级概览，`vmstat` 展示可运行与阻塞进程、换页和 CPU 分布，`iostat -xz` 展示磁盘利用率与等待队列，`pidstat` 按进程观察 CPU、内存与 I/O，`sar` 可回看历史指标。负载均值包含可运行进程与不可中断睡眠进程，不能简单与 CPU 核数画等号。

| 资源或现象 | 常用工具 | 关键观察点 |
| --- | --- | --- |
| CPU 繁忙 | `top`、`mpstat`、`pidstat -u` | 用户态 `us`、内核态 `sy`、软中断 `si` |
| 内存与换页 | `free -h`、`vmstat`、`/proc/meminfo` | 可用内存、`si`/`so` 换入换出、OOM 日志 |
| 磁盘 I/O | `iostat -xz`、`iotop -o`、`df` | `%util`、`await`、队列深度、剩余空间与 inode |
| 网络 | `ss`、`sar -n DEV`、`tcpdump` | 重传、连接队列、带宽与丢包 |
| 系统调用 | `strace -c -p PID` | 耗时最高的系统调用与错误返回 |
| CPU 采样 | `perf top`、`perf stat`、`perf record` | 热点函数、指令数、缓存未命中与上下文切换 |

```bash
uptime && nproc
vmstat 1 5
iostat -xz 1 3
pidstat -u -r -d 1 3
strace -c -p 12345
perf stat -p 12345 sleep 5
sudo lsof +L1                       # 已删除但仍被进程打开的文件
```

排队论中的 Little 定律可用于容量估算：若系统平均每分钟到达 $\lambda$ 个请求，每个请求平均驻留 $W$ 秒，则系统内平均请求数为

$$L = \lambda W$$

例如每秒到达 200 个请求、平均处理时间 0.05 秒时，平均并发请求数为 10；若并发上限只有 5，请求将排队并增加响应时间。`strace` 与 `perf` 会引入额外开销并可能暴露敏感参数，生产环境应短时间采样、限定 PID，并优先在测试或预发环境复现。

## 8. 日志管理与安全加固

### 8.1 日志采集与轮转

systemd-journald 收集内核与服务日志，`journalctl -b -p err` 查看本次启动的错误及以上级别日志，`journalctl --since "1 hour ago" -u nginx` 按时间与服务过滤。默认日志可能只在内存中，创建 `/var/log/journal/` 可启用持久化存储；`journalctl --disk-usage` 与 `journalctl --vacuum-time=14d` 用于控制占用。传统文本日志常由 logrotate 按大小或日期切分、压缩和删除，`postrotate` 通知服务重开日志文件；使用 `copytruncate` 可能丢失切分瞬间的日志。

```bash
journalctl -b -p err --no-pager
journalctl -u demo.service --since today --no-pager
journalctl --disk-usage
sudo journalctl --vacuum-time=14d
logrotate -d /etc/logrotate.conf      # 仅调试，不实际执行
```

### 8.2 安全加固要点

加固的核心是最小攻击面与纵深防御：及时安装安全更新；停用不需要的服务与端口；SSH 禁止 root 直接登录与口令认证，仅允许密钥和必要用户；配置默认拒绝的防火墙；遵循最小权限原则使用 sudo 与 capabilities；对敏感文件设置严格权限；启用 SELinux/AppArmor；集中日志并设置告警；定期备份并演练恢复。公钥认证应配合口令保护私钥、登录失败限制与来源地址限制，fail2ban 之类的封禁工具只是辅助手段。

```text
# /etc/ssh/sshd_config.d/99-hardening.conf
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
AllowUsers deploy alice
```

修改 SSH 配置后先用 `sshd -t` 校验语法，再平滑重载服务，并保持一个已登录会话作为回滚通道，避免配置错误把自己锁在系统外。

## 9. 容器与虚拟化基础

虚拟化通过 Hypervisor 为每台虚拟机提供独立虚拟硬件与完整客户机内核，隔离强但启动慢、资源开销大。容器共享宿主机内核，通过 Linux namespaces 隔离挂载、PID、网络、主机名、IPC 与用户视图，通过 cgroups 限制与计量 CPU、内存和 I/O，启动快、密度高，但内核共享意味着更强的逃逸风险与更严格的内核补丁要求。

| 维度 | 虚拟机 | 容器 |
| --- | --- | --- |
| 隔离边界 | 虚拟化硬件与独立内核 | 内核 namespaces 与 cgroups |
| 启动速度 | 数十秒级 | 通常秒级以内 |
| 资源开销 | 较高，需预留操作系统资源 | 较低，共享宿主机内核 |
| 适用场景 | 不同内核、强隔离多租户 | 微服务、持续交付、弹性扩缩 |

容器镜像由只读层堆叠并通过写时复制提供容器可写层，内容寻址保证层复用，运行时由 OCI 运行时（如 runc）创建容器。常用命令包括 `docker build -t app:1.0 .`、`docker run -d -p 8080:80 -v data:/data --memory 512m app:1.0`、`docker logs -f`、`docker exec -it app sh` 与 `docker inspect`。安全实践包括使用最小基础镜像、以非 root 用户运行、禁止 `--privileged`、只挂载必要目录、只读根文件系统、限制 capabilities、扫描镜像漏洞、不把密钥写入镜像层；挂载 `docker.sock` 等同于把宿主机 root 权限交给容器。Kubernetes 在此之上提供 Pod、Deployment、Service 等编排抽象，但底层仍依赖上述隔离机制。

## 10. 综合排障案例

### 案例 1：磁盘已满但 du 结果很小

先运行 `df -h` 确认挂载点，再用 `df -i` 判断是否 inode 耗尽；若空间占用高但 `du` 找不到大文件，常见原因是文件已被删除但仍有进程持有文件描述符，用 `sudo lsof +L1` 定位。处理方式是让进程重启或对其文件描述符执行截断（`truncate -s 0 /proc/PID/fd/FD`）以立即释放空间，再修复日志轮转或清理逻辑。inode 耗尽多由缓存目录产生海量小文件引起，应按目录统计文件数而非仅看容量。

### 案例 2：systemd 服务启动失败

按 `systemctl status app -l` 查看退出码与提示，再用 `journalctl -u app -b --no-pager` 获取完整日志；检查 `systemctl cat app` 中 `User`、`WorkingDirectory`、`ExecStart` 路径与权限，`systemd-analyze verify app.service` 校验单元语法。若日志显示端口占用，用 `ss -tulpn | grep 端口` 找到冲突进程；若为配置校验失败，先运行服务自带的配置测试命令（如 `nginx -t`）。修复后 `daemon-reload` 并重启，观察状态是否稳定。

### 案例 3：负载升高且响应变慢

先用 `uptime`、`vmstat 1` 区分 CPU 饱和、内存换页与 I/O 阻塞：`r` 长期大于 CPU 核数且 `us`/`sy` 高说明 CPU 瓶颈；`b` 高、`wa` 高且 `si`/`so` 非零提示 I/O 或内存压力。随后用 `top`/`pidstat` 定位进程，用 `iostat -xz` 查看磁盘 `await` 与队列，用 `ss` 查看连接积压，用 `strace -c` 与 `perf top` 分析热点系统调用或函数。修复后需持续观察指标回归，并记录根因与改进措施。

## 11. 综合训练

### 练习

1. 为 `/usr/local/bin/backup.sh` 编写 systemd service 与 timer：每天 02:30 执行一次，以 `backup` 用户运行，失败时记录日志；写出启用与查看下次触发时间的命令。
2. 为 `/srv/reports` 配置 ACL：用户 `bob` 可读写，组 `audit` 只读，其他人无权限，并设置默认 ACL 让新文件继承；写出配置与验证命令。
3. 某主机 `iowait` 持续偏高且 `vmstat` 显示 `b` 列较大。列出你会依次使用的三个诊断命令，并说明每步要确认的假设。

<details><summary>Check Solution</summary>

```ini
# /etc/systemd/system/backup.service
[Unit]
Description=Nightly backup
After=local-fs.target
[Service]
Type=oneshot
User=backup
ExecStart=/usr/local/bin/backup.sh
```

```ini
# /etc/systemd/system/backup.timer
[Unit]
Description=Run backup daily at 02:30
[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true
Unit=backup.service
[Install]
WantedBy=timers.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now backup.timer
systemctl list-timers backup.timer
journalctl -u backup.service -n 20 --no-pager
```

第 1 题中 `Type=oneshot` 适合执行完即退出的任务，脚本内部应自行记录标准输出或由 journald 收集；`Persistent=true` 保证关机期间错过的任务在下次启动后补跑。

```bash
sudo setfacl -m u:bob:rwx,g:audit:r-x,o::--- /srv/reports
sudo setfacl -d -m u:bob:rw-,g:audit:r--,o::--- /srv/reports
getfacl /srv/reports
```

第 2 题中目录需要 `x` 权限才能进入，因此 `bob` 使用 `rwx`、`audit` 组使用 `r-x`，其他人设为 `---`；默认 ACL 作用于目录内新建的子项，文件的实际权限还会受创建时 mode 与 mask 影响，需用 `getfacl` 验证。

第 3 题可依次执行：`vmstat 1 5` 观察 `b`、`wa`、`si`/`so`，确认是磁盘阻塞还是内存不足导致的换页；`iostat -xz 1 3` 查看设备 `%util`、`await` 与队列深度，定位高延迟磁盘；`pidstat -d 1 5` 或 `iotop -o` 找出产生大量 I/O 的进程，必要时再用 `strace -c -p PID` 确认系统调用类型。若发现大量换页，应优先排查内存压力与 OOM 日志，而不是只优化磁盘。

</details>

4. 某数据库所在逻辑卷 `vg0/lv_data` 空间不足，写出一套「在线扩容」的安全步骤（假设卷组 `vg0` 仍有空闲空间），并说明每步如何验证结果。
5. 用户反馈无法通过 SSH 登录远程服务器 `db01`，写出一套从本机到远程、由低层到高层的有序排查命令序列。

<details><summary>Check Solution</summary>

```bash
# 4. LVM 在线扩容（假设 vg0 有 50G 空闲，扩到 +40G）
sudo vgs vg0                          # 1. 确认空闲空间充足
sudo lvextend -r -L +40G /dev/vg0/lv_data   # 2. -r 自动调用 resize2fs/xfs_growfs 同步文件系统
df -h /data                           # 3. 验证挂载点容量已增长
sudo lvs vg0                          # 4. 验证 LV 新大小与剩余空间
```

第 4 题中 `-r` 会在线扩容文件系统（ext4 用 `resize2fs`、XFS 用 `xfs_growfs`），必须在文件系统**已挂载**时执行；若省略 `-r`，则 `lvextend` 只扩大块设备，还需手动运行对应的文件系统扩容命令，否则 `df` 显示不变。扩容前建议先确认文件系统类型（`lsblk -f`）并做好备份，因为虽然 LVM 扩容通常是安全的，但一旦命令参数写错（如 `-L` 误写为收缩的大小）可能立即破坏数据。

```bash
# 5. SSH 登录失败排查（从本机到远程）
ping -c 3 db01                        # 网络连通性
ss -tulpn | grep ':22'                # 本机是否在监听（非必需）
ssh -vv deploy@db01                   # 详细模式看握手卡在哪一步
telnet db01 22   # 或 nc -vz db01 22   # TCP 22 端口是否可达
sudo ss -tulpn | grep ':22'           # 在远程：确认 sshd 监听
sudo systemctl status sshd            # 在远程：服务状态
sudo tail -n 50 /var/log/secure       # 在远程：查看认证拒绝原因（RHEL 系为 /var/log/secure，Debian 系为 /var/log/auth.log）
```

第 5 题的核心是从低到高定位：`ping` 判网络层，`nc -vz` 判 TCP 层，`ssh -vv` 看协议层，最后到远程用服务状态与认证日志定位。常见根因依次是：防火墙拦截 22 端口、`sshd` 未运行或监听在非默认端口、`PasswordAuthentication`/`PermitRootLogin` 被关闭、`/etc/hosts.deny` 或 `fail2ban` 封禁了来源 IP、以及 `~/.ssh` 或 `authorized_keys` 权限过宽（应为 `700`/`600`）。排查时始终保持一个已登录会话作为回滚通道。

</details>
