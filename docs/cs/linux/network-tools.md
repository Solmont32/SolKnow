---
title: 网络工具与远程登录 (Network Tools & SSH)
description: 从 TCP/IP 分层排障工具链、DNS 解析顺序到 SSH 认证加固与端口转发的系统化工程
---

# 网络工具与远程登录：从协议栈分层排障到 SSH 隧道工程

> **教材化导言**：网络排障不是"多试几个命令"，而是一条**自顶向下的证伪链**：应用层在等什么 → 端口有没有监听 → 路由是否可达 → 链路上有没有证据。本页把工具箱里的每个命令钉在协议栈的对应层上，用四元组、最长前缀匹配与端口绑定冲突三条形式化结论支撑工具选型，再进入 SSH 的密钥认证体系、`sshd_config` 加固与 `-L`/`-R`/`-D` 端口转发。前置知识：[Linux 基础命令](/docs/cs/linux/basic-commands) 的重定向与文本过滤、[Linux 权限管理](/docs/cs/linux/permissions) 中"私钥必须 `600`"的约定、[进程与作业控制](/docs/cs/linux/process-management) 中的信号、后台作业与 `SIGHUP`。

<KnowledgeCard type="info" title="核心定义：连接标识与三条不变量">

一次 TCP 连接由**五元组**唯一标识（协议固定后即四元组）：

$$
\text{Conn} \;=\; (\text{proto},\ \text{src\_ip},\ \text{src\_port},\ \text{dst\_ip},\ \text{dst\_port})
$$

不变量：① 端口是 16 位无符号整数 $0 \sim 65535$，其中 $0 \sim 1023$ 为特权端口，绑定需 root 或 `CAP_NET_BIND_SERVICE`；② 同一协议下，同一 `(ip, port)` 在任一时刻至多有一个 `LISTEN` 套接字（`SO_REUSEPORT` 组除外）；③ 名字解析走 `getaddrinfo(3)`，顺序由 `/etc/nsswitch.conf` 的 `hosts:` 行决定，**默认先 `/etc/hosts` 后 DNS**。

</KnowledgeCard>

---

## 1. 分层模型与形式化结论

### 1.1 把工具钉在协议栈的每一层

| 层次 | 观测对象 | 代表工具 | 内核对象 |
| :--- | :--- | :--- | :--- |
| 应用层 | HTTP / DNS / SSH 报文语义 | `curl -v`、`dig`、`ssh -vvv` | 进程 fd、应用缓冲 |
| 传输层 | 端口、TCP 状态、收发队列 | `ss -tulnp`、`ss -s`、`nc -zv` | `struct sock`、socket 表 |
| 网络层 | 地址、路由、ICMP 可达性 | `ip addr`、`ip route`、`ping`、`traceroute`/`mtr` | 路由表 (FIB)、网卡 |
| 链路层 | MAC、ARP、以太帧 | `ip link`、`ip neigh`、`tcpdump -e` | 邻居表 (neigh) |

排障顺序为**由上层到下层逐条排除假设**：`Could not resolve host` 说明尚未进入传输层；`Connection refused` 立即返回说明包已到达、对端回了 `RST`（没监听或只绑回环）；`Connection timed out` 说明包被丢弃（防火墙 `DROP`、安全组、路由黑洞、全连接队列打满）。

### 1.2 命题 1：路由查找是最长前缀匹配 (LPM)

**命题**：给定目的地址 $d$ 与路由表 $R=\{(p_i, \text{nexthop}_i)\}$，内核选中的下一跳为

$$
\text{next}(d) \;=\; \text{nexthop}_{j},\qquad j = \arg\max_{p_i:\ d \in p_i} \operatorname{len}(p_i)
$$

默认路由 `0.0.0.0/0` 前缀长度为 $0$，是所有匹配失败时的兜底。

*证明要点*：前缀长度定义偏序——若两条路由都匹配 $d$ 且长度不同，则长者的覆盖集合是短者的真子集，语义更具体；长度相同时若前缀不同则不可能同时匹配 $d$，故最大值唯一。实现上把前缀按长度分桶或用前缀 trie，查找代价 $O(W)$（IPv4 $W=32$，IPv6 $W=128$），与路由条数无关。*验证*：`ip route get 8.8.8.8` 直接打印内核实际选中的路由、出口网卡与源地址。

### 1.3 命题 2：监听冲突是 `(proto, ip, port)` 三元组冲突

**命题**：对同一 `(proto, ip, port)` 第二次 `bind()` 返回 `EADDRINUSE`；但 `127.0.0.1:8080` 与 `10.0.0.5:8080` 可共存，而 `0.0.0.0:8080` 与任意具体地址的 `8080` 冲突。

*证明要点*：通配地址 `0.0.0.0` 的语义是"本机所有 IPv4 地址"，其匹配集合是任一具体地址匹配集合的超集，故冲突。由此推出经典误判：`ss` 里看到 `127.0.0.1:3306` 而外网连不上，**不是防火墙问题，而是只绑了回环**。

`ss -tulnp` 的字段语义随状态而变，这是最容易读错的地方：

| 字段 | `LISTEN` 状态 | `ESTAB` 状态 |
| :--- | :--- | :--- |
| `Recv-Q` | 当前**全连接队列**长度（已完成握手、等待 `accept`） | 已收但未被应用 `read` 的字节数 |
| `Send-Q` | `listen(backlog)` 设定的队列上限 | 已发但未被对端确认的字节数 |
| `State` | `LISTEN` / `UNCONN`（UDP 无连接） | `ESTAB` / `TIME-WAIT` / `CLOSE-WAIT` / `SYN-SENT` |
| `Local Address:Port` | 绑定地址（`0.0.0.0`、`[::]` 为通配）；`Peer` 恒为 `*:*` | 本端 / 对端四元组 |

`CLOSE-WAIT` 堆积的直接推论：**对端已发 FIN，我方应用未 `close()`**——这是 fd 泄漏的信号，不是内核故障。

---

## 2. 排障工具链、DNS 与防火墙

### 2.1 核心工具对照表

| 工具 | 回答的问题 | 关键用法与判读要点 |
| :--- | :--- | :--- |
| `ip -br a` / `ip route get` | 本机地址、默认网关、实际选路 | 取代已废弃的 `ifconfig`；`ip route get 1.1.1.1` 验证选路 |
| `ss -tulnp` | 谁在监听哪个端口、属于哪个 PID | 取代 `netstat -tulnp`；二者同源读 `/proc/net/*`，`ss` 走 netlink |
| `ping -c3 host` | 网络层可达性与 RTT 抖动 | ICMP 被禁时**不能**据此断定不通 |
| `traceroute -n host` / `mtr -rwzc 20 host` | 逐跳路径、每跳丢包 | `* * *` 多为中间设备不回 ICMP，非必然丢包 |
| `dig +short A example.com` | DNS 应答、TTL、权威服务器 | `dig @1.1.1.1`、`dig +trace` 逐级追踪 |
| `nslookup example.com` | 交互式 DNS 查询（老工具） | 少量环境仅有它；自动化仍优先 `dig +short` |
| `curl -v` / `-w` | 应用层请求与耗时分解 | `-w '%{time_connect} %{time_total}\n'`；`-k` 只用于排查证书 |
| `wget -c URL` | 断点续传、递归镜像下载 | 脚本下载大文件优于 `curl`（`-c` 续传） |
| `ss -s` / `nc -zv host 3306` | 套接字统计 / 只探测端口开放 | `nc -z` 不传数据 |

### 2.2 名字解析链路：`/etc/hosts` 与 DNS 的先后

```text
getaddrinfo(3)
   └─▶ /etc/nsswitch.conf 的 "hosts:" 行（典型值：files dns myhostname）
          ├─▶ files  ──▶ /etc/hosts        （静态条目，最先命中）
          └─▶ dns    ──▶ /etc/resolv.conf ──▶ nameserver :53
                              └─▶ search 域拼接、options timeout:N attempts:M
```

| 文件 | 作用 | 排障命令 |
| :--- | :--- | :--- |
| `/etc/hosts` | 静态 `IP 名字` 映射，**优先于 DNS** | `getent hosts app.internal` |
| `/etc/resolv.conf` | DNS 服务器、搜索域、超时重试 | `resolvectl status`（systemd 环境） |
| `/etc/nsswitch.conf` | 解析器模块顺序（`files` 在 `dns` 前即 hosts 优先） | `grep '^hosts:' /etc/nsswitch.conf` |

**关键差异**：`dig` 直接按 `/etc/resolv.conf` 问 DNS，**绕过 `nsswitch` 与 `/etc/hosts`**；应用走 `getaddrinfo`。因此"`dig` 正常但应用解析失败"的头号原因是 `/etc/hosts` 里的过期条目，或容器内 `/etc/hosts` 与宿主机不同。**验证解析必须用 `getent hosts`，而不是 `dig`。**

### 2.3 `tcpdump`：BPF 过滤表达式

BPF（Berkeley Packet Filter）是**在内核态求值**的谓词：不匹配的包在进入用户态缓冲之前即被丢弃，因此**过滤越精确，抓包开销与丢包率越低**。

| 谓词 | 含义 | 例 |
| :--- | :--- | :--- |
| `host` / `src host` / `dst host` | 地址匹配 | `host 10.0.0.5` |
| `net` | 网段匹配 | `net 10.0.0.0/24` |
| `port` / `portrange` | 端口匹配（含源或目的） | `port 443`、`portrange 8000-9000` |
| `tcp` / `udp` / `icmp` | 协议 | `icmp` |
| `and` / `or` / `not`、括号 | 布尔组合 | `tcp and (port 80 or port 443)` |
| 字节偏移 | 只看某标志位 | `tcp[tcpflags] & (tcp-syn\|tcp-fin) != 0` |

```bash
# 抓与某主机 80 端口的交互并落盘，-s 96 限制每包截取长度以降低内存与丢包
sudo tcpdump -i any -nn -s 96 -w http.pcap 'tcp port 80 and host 93.184.216.34'
# 回读并打印 ASCII 载荷：sudo tcpdump -r http.pcap -nn -A | head -n 40
# 只看握手与挥手（SYN / FIN / RST 置位的包）
sudo tcpdump -i eth0 -nn 'tcp[tcpflags] & (tcp-syn|tcp-fin|tcp-rst) != 0'
```

**判读提示**：收尾行若出现 `packets dropped by kernel`，说明 ring buffer 溢出，样本不完整，结论不可直接采信；`-i any` 在部分平台是 `cooked` 伪设备，无链路层头（`-e` 无输出）。

### 2.4 防火墙：包路径、iptables 五链三表、nftables 与 ufw

netfilter 在协议栈的固定钩子处挂链，包按如下路径穿过：

```text
入站到本机 : PREROUTING ──▶ 路由判定 ──▶ INPUT ──▶ 本机进程
转发过本机 : PREROUTING ──▶ 路由判定 ──▶ FORWARD ──▶ POSTROUTING ──▶ 出接口
本机发出   : OUTPUT ──▶ 路由判定 ──▶ POSTROUTING ──▶ 出接口
```

| 表 | 职责 | 所在链 |
| :--- | :--- | :--- |
| `filter` | 放行/丢弃，**默认策略在这里** | `INPUT`、`FORWARD`、`OUTPUT` |
| `nat` | SNAT/DNAT/MASQUERADE 地址端口转换 | `PREROUTING`、`POSTROUTING`、`OUTPUT` |

**核心语义：链内规则自上而下、首条匹配生效**，因此 `DROP` 必须排在 `ACCEPT` 之后，否则后面的规则永远轮不到。

```bash
# iptables：表-链-规则 三段式；-A 追加链尾，-I 插入链首
sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
sudo iptables -L INPUT -n --line-numbers      # 查看规则与序号；-D INPUT 3 按序号删除
# 注意：裸 iptables 规则重启即失效，需 iptables-persistent 或迁到 nftables；nftables 是其统一后继：
# nftables：单表 + 集合 + 表达式
sudo nft add rule inet filter input tcp dport { 22, 443 } accept

# ufw：iptables/nftables 的前端，默认 deny 入站 / allow 出站，规则自动持久化
sudo ufw default deny incoming
sudo ufw allow 443/tcp && sudo ufw allow from 10.0.0.0/24 to any port 22 proto tcp
```

### 2.5 开销、容量与常见故障

复杂度结论：`ss` 遍历套接字表 $O(N)$；路由查找 $O(W)$；每包 BPF 求值 $O(K)$（$K$ 为谓词数）——过滤表达式应尽量写成常量级谓词。容量侧的典型故障：建连超时但 `ss` 无记录，多为 `INPUT` 被 DROP 或**全连接队列打满**（`ss -lnt` 的 `Recv-Q` 贴近 `Send-Q`，需调 `net.core.somaxconn` 与 `listen(backlog)`）；`nf_conntrack: table full` 是连接跟踪表耗尽（看 `sysctl net.netfilter.nf_conntrack_{count,max}`）；`TIME-WAIT` 堆积是主动关闭方保留 $2\,\text{MSL}$ 的正常行为（服务端设 `SO_REUSEADDR`，勿盲调内核参数）。

---

## 3. SSH 原理、认证、隧道与加固

### 3.1 协议握手四阶段

| 阶段 | 内容 | 密钥承担的角色 |
| :--- | :--- | :--- |
| ① 版本协商 | 交换协议版本串 | 无 |
| ② 密钥交换 | ECDH / X25519 协商会话密钥，并签名交换内容 | **主机密钥**签名防中间人；提供前向保密 |
| ③ 主机认证 | 客户端比对服务端主机公钥与 `known_hosts` | 用户核对指纹 |
| ④ 用户认证 | 客户端用**私钥**对挑战签名，服务端用 `authorized_keys` 验签 | 用户密钥对 |

非对称算法**不**加密整个会话（太慢），只承担"身份证明"与"防篡改"；会话的机密性来自②协商出的对称密钥。因此**私钥永不传输**，只在本地完成签名——这正是私钥必须 `chmod 600` 的原因。

### 3.2 `known_hosts`、钥匙生成与 `ssh-agent`

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub   # 打印服务端主机指纹 SHA256:...
ssh-keygen -t ed25519 -C "ops@laptop"              # 生成 ~/.ssh/id_ed25519{,.pub}
ssh-copy-id -i ~/.ssh/id_ed25519.pub ops@host      # 追加公钥到远端 ~/.ssh/authorized_keys
chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys
```

`authorized_keys` 权限过宽（或家目录可被同组/其他用户写）时，`sshd` 因 `StrictModes` 直接拒绝公钥登录，`/var/log/auth.log` 有明确记录。首次连接会提示把主机公钥写入 `known_hosts`（应先经可信渠道核对指纹，如 `ssh-keyscan` 后离线比对）；之后若出现 `REMOTE HOST IDENTIFICATION HAS CHANGED`，可能是主机重装换密钥，也可能是**中间人攻击**——确认新指纹可信后用 `ssh-keygen -R host.example.com` 清除旧记录。

`ssh-agent` 解决"私钥带口令、每次连接都要输"的矛盾：

```bash
eval "$(ssh-agent -s)"          # 启动代理，导出 SSH_AUTH_SOCK
ssh-add ~/.ssh/id_ed25519       # 解锁一次，私钥由代理持有并代签（ssh-add -l 列出，-D 清空）
```

代理只把"签名请求"交给持有私钥的进程，私钥本身不暴露。风险随之而来：**不要在不受信主机上转发 agent**（`ForwardAgent yes` 等于把钥匙借给了对方），跳板场景应改用 `ProxyJump`（每跳认证在本地完成）。

### 3.3 `~/.ssh/config`：别名与连接参数固化

```text
# ~/.ssh/config
Host jump
  HostName 203.0.113.10
  User ops
  Port 2222
  IdentityFile ~/.ssh/id_ed25519
  ServerAliveInterval 30        # 每 30s 发保活包，防 NAT 空闲断连
  ServerAliveCountMax 3         # 连续 3 次无响应才断开
  IdentitiesOnly yes            # 只用配置指定的密钥，不逐个试 agent 里的私钥

# 内网主机走跳板：Host db / HostName 10.0.1.20 / ProxyJump jump（等价 ssh -J jump dba@10.0.1.20）
```

### 3.4 端口转发：`-L` / `-R` / `-D` 的方向推导

一句话模板：**`-L` 本地监听、目标按 SSH 服务器视角解析；`-R` 远端监听、目标按本地视角解析；`-D` 本地起 SOCKS5 动态代理。**

```text
本地转发 -L  ssh -L 13306:10.0.1.20:3306 ops@jump
  本地应用 ──▶ 127.0.0.1:13306 ══SSH 隧道══▶ jump 代连 10.0.1.20:3306
远程转发 -R  ssh -R 9000:127.0.0.1:8080 ops@jump
  jump 上 127.0.0.1:9000 ══SSH 隧道══▶ 本地 127.0.0.1:8080
动态转发 -D  ssh -D 1080 ops@jump
  本地应用(SOCKS5 127.0.0.1:1080) ──▶ jump 按 SOCKS 请求的目标发起连接
```

```bash
ssh -N -f -L 13306:10.0.1.20:3306 ops@jump     # -N 不执行远程命令，-f 转后台
ssh -N -R 9000:127.0.0.1:8080 ops@jump         # 默认只绑远端回环，见 GatewayPorts
ssh -N -D 1080 ops@jump                        # 代理出口在 jump
curl --socks5-hostname 127.0.0.1:1080 http://intranet.example.com/
```

`-L` 与 `-R` 的目标地址解析方不同，这是最常踩的坑：`-L 13306:10.0.1.20:3306` 中的 `10.0.1.20` 必须是**跳板机能访问到**的地址。可在 config 中用 `LocalForward 13306 10.0.1.20:3306` + `ExitOnForwardFailure yes` 固化，使转发失败立即报错而非静默继续；长期隧道用 `autossh -M 0 -N ...` 加保活。

### 3.5 `scp` 与 `rsync`：全量拷贝与增量传输原理

| 工具 | 语义 | 典型命令 |
| :--- | :--- | :--- |
| `scp` | 基于 SSH 的整文件拷贝，**每次全量** | `scp -r ./dist ops@host:/srv/app/` |
| `rsync` | 按块校验、**只传差异** | `rsync -avz --delete ./dist/ ops@host:/srv/app/` |
| `tmux` / `screen` | 服务端会话保持，断线可重连（`sftp` 则用于交互式传输） | `tmux new -s work`、`tmux attach -t work` |

**增量传输原理**：`rsync`（默认 delta 算法）把目标端同名文件切成长度 $B$ 的块，对每块算**弱滚动校验**（Adler-32，可 $O(1)$ 滑动更新）与**强校验**（MD5/xxhash）。源端在待传数据上滑动计算弱校验做哈希匹配，命中候选块后再用强校验确认，从而在目标文件里找出"已存在的数据块"，最终只传输**未命中的差异块 + 指令流**。因此对"大文件小改动"（日志追加、镜像同步），传输量近似 $O(\Delta)$ 而非 $O(|F|)$。`-z` 让差异块先压缩再传；`-a` 等价 `-rlptgoD`（保留权限、链接、时间戳等）。

**易错点**：源目录**带斜杠**表示"同步该目录的内容"，不带表示"同步目录本身（目标下会多一级）"；`--delete` 会删除目标端多余文件，先用 `--dry-run` 预演；跨主机 shell 由 SSH 承担，故 `rsync` 天然走公钥。`tmux` 能保住任务的原因见 [进程与作业控制](/docs/cs/linux/process-management)：它把进程置于脱离 SSH 前台进程组的会话中，终端挂断不会触发 `SIGHUP`。

### 3.6 `sshd_config` 加固与 Fail2ban 思路

| 配置项 | 推荐值 | 理由 |
| :--- | :--- | :--- |
| `PermitRootLogin` | `no` | 禁止 root 登录，缩小爆破面 |
| `PasswordAuthentication` | `no` | 只留公钥认证，抵御口令暴力破解 |
| `KbdInteractiveAuthentication` | `no` | 关闭 PAM 键盘交互，堵住另一条口令通道 |
| `AllowUsers` / `AllowGroups` | 明确白名单 | 默认拒绝、显式放行 |
| `MaxAuthTries` | `3` | 限制单连接认证尝试次数 |
| `Port` | 非默认端口（如 `2222`） | 仅降低扫描噪声，**不等于安全措施** |

改完先 `sshd -t` 校验语法，再 `systemctl reload sshd` 平滑重载，并**始终保持另一个已登录会话**作为回退保险。改端口只减少日志噪声，真正的边界来自：`PasswordAuthentication no` + 白名单 `AllowUsers`/`ListenAddress` + 防火墙只对可信网段放行 22 + Fail2ban + 密钥 `600` 的权限纪律。

**Fail2ban 的工作原理**：周期性 `tail` 匹配日志（`/var/log/auth.log` 或 `journalctl -u ssh`），用正则识别失败记录，按来源 IP 计数，超阈值即调用动作（`iptables`/`nftables` 加封禁规则），并在 `bantime` 后自动解封；`recidive` jail 对反复被封的 IP 施加更长封禁。

```bash
sudo fail2ban-client status sshd          # 查看当前 jail 状态与封禁 IP
sudo fail2ban-client set sshd unbanip 203.0.113.7
```

---

## 4. 教材化例题与解析

### 例题 1：解读 `ss -tulnp` 输出并给出处置建议

**题目**：给定如下输出，指出哪些端口对外可达、哪些仅本机可达、哪些存在风险，并说明 `LISTEN` 行 `Recv-Q`/`Send-Q` 的含义。

```text
Netid State  Recv-Q Send-Q Local Address:Port   Peer Address:Port Process
tcp   LISTEN 0      128    0.0.0.0:22           0.0.0.0:*         users:(("sshd",pid=812,fd=3))
tcp   LISTEN 0      511    127.0.0.1:6379       0.0.0.0:*         users:(("redis-server",pid=1042,fd=6))
tcp   LISTEN 0      4096   [::]:8080            [::]:*            users:(("java",pid=2210,fd=57))
udp   UNCONN 0      0      0.0.0.0:53           0.0.0.0:*         users:(("systemd-resolve",pid=533,fd=12))
```

<details>
<summary>Check Solution</summary>

- 选项含义：`-t` TCP、`-u` UDP、`-l` 仅监听态、`-n` 不做名字解析、`-p` 附进程信息。
- `0.0.0.0:22`（`sshd`）：**全部网卡可达**，需按 3.6 加固（`PermitRootLogin no`、`PasswordAuthentication no`）。
- `127.0.0.1:6379`（Redis）：**仅回环可达**，是正确且安全的配置；由命题 2，绑定具体地址不会与 `0.0.0.0` 冲突。
- `[::]:8080`（Java）：IPv6 通配地址，在 `bindv6only=0`（Linux 默认）下同时接受 IPv4 映射连接，故**对外可达**，须确认业务是否真需公网暴露。
- `0.0.0.0:53`（UDP，`UNCONN`）：`systemd-resolved` 的本地 DNS 存根；UDP 无连接，状态是 `UNCONN` 而非 `LISTEN`。
- `LISTEN` 行的 `Recv-Q`/`Send-Q` 是**全连接队列当前长度 / `listen(backlog)` 上限**。`Recv-Q` 长期贴近 `Send-Q` 时客户端会看到建连超时，应调大 backlog 与 `net.core.somaxconn` 或优化 `accept` 速率；而在 `ESTAB` 行，`Recv-Q` 的含义变为"已收但应用尚未 `read` 的字节数"，长期增长即为应用消费过慢。

</details>

### 例题 2：三层报错定位——从 `curl` 到 `tcpdump`

**题目**：三台客户端访问 `http://app.internal:8080` 分别返回：(A) `Could not resolve host: app.internal`；(B) `Failed to connect ... Connection refused`；(C) `Failed to connect ... Connection timed out`。分别说明停在哪一层、用什么命令验证、最可能的根因。

<details>
<summary>Check Solution</summary>

**(A) 名字解析阶段，尚未发包。** 应用走 `getaddrinfo`，顺序由 `/etc/nsswitch.conf` 决定。验证链：

```bash
getent hosts app.internal    # 走 nsswitch，最接近应用视角；再对照 /etc/hosts 是否有过期条目
dig @$(awk '/^nameserver/{print $2; exit}' /etc/resolv.conf) app.internal +short
```

结论：`dig` 成功而 `getent` 失败，多为 `/etc/hosts` 旧条目或 `hosts:` 行缺 `dns`；两者都失败则是 DNS 服务器不可达。

**(B) 传输层，收到 `RST`。** 包已到达对端但该 `(ip, port)` 无监听，或只绑了 `127.0.0.1`。验证：在对端执行 `ss -lntp '( sport = :8080 )'`；由命题 2，看到 `127.0.0.1:8080` 即为**绑定地址**问题，把服务改为 `0.0.0.0` 或经 `-L` 隧道访问。

**(C) 包被静默丢弃。** 两端同时抓包定位方向：

```bash
# 对端看 SYN 有没有到达；客户端看有 SYN 发出却无 SYN-ACK 回程（去程或回程被丢）
sudo tcpdump -nn -i any 'tcp port 8080 and tcp[tcpflags] & tcp-syn != 0'
sudo tcpdump -nn -i any 'host app.internal and tcp port 8080'
ip route get <app.internal 的 IP> ; sudo iptables -S INPUT | head -n 20
```

结论：客户端有 SYN 发出而对端抓不到 → 路径上（云安全组 / 中间防火墙）`DROP`；对端收到 SYN 但回程未到 → 查对端 `OUTPUT` 策略与路由；此外全连接队列打满也会表现为超时（见例题 1）。

</details>

### 例题 3：用 `ssh -L` 打通不对外暴露的内网数据库

**题目**：拓扑为「笔记本 → 跳板机 `jump`（`ops@203.0.113.10:2222`）→ 内网数据库 `10.0.1.20:3306`」，数据库不对外网开放。要求本地通过 `127.0.0.1:13306` 访问它，写出命令并解释流量方向；若失败，给出排障步骤。

<details>
<summary>Check Solution</summary>

```bash
ssh -N -f -L 13306:10.0.1.20:3306 -p 2222 ops@203.0.113.10
mysql -h 127.0.0.1 -P 13306 -u app -p
```

**方向推导**（`-L local_port:host:hostport`）：

1. SSH 客户端在**本地** `127.0.0.1:13306` 建立监听；
2. 本地 MySQL 客户端连接 `127.0.0.1:13306`，SSH 客户端把该连接的数据封装进加密隧道发往 `jump`；
3. `jump` 上的 `sshd` 解密后，**以跳板机的网络视角**连接 `10.0.1.20:3306`，回程数据沿同一隧道返回本地。

据此，`host` 参数 `10.0.1.20` 必须**能被跳板机解析并访问**，而不是能被本地访问。选项含义：`-N` 不执行远程命令（纯转发）、`-f` 认证后转后台、`-p 2222` 指定跳板机端口；可在 `~/.ssh/config` 固化 `LocalForward 13306 10.0.1.20:3306` 并设 `ExitOnForwardFailure yes`。

**排障步骤**：`ss -ltn | grep 13306` 确认本地已监听；`ssh -vvv` 看通道建立与拒绝原因；跳板机上 `nc -zv 10.0.1.20 3306` 验证可达；MySQL 报 `Host '...' is not allowed` 属数据库账号授权（应用层），与隧道无关。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：反向隧道与动态代理的适用场景

**题目**：(1) 如何让**公网跳板机**的 `127.0.0.1:9000` 访问到内网机器 A 上的 `8080` 服务？(2) 如何用 `-D` 让本地浏览器经跳板机访问内网站点？分别写出命令并说明方向与安全副作用。

<details>
<summary>Check Solution</summary>

**(1) 远程转发 `-R`**（在内网机器 A 上执行）：

```bash
ssh -N -R 9000:127.0.0.1:8080 ops@203.0.113.10
```

方向：`jump` 上监听 `127.0.0.1:9000` → 数据经隧道回到 A → A 连接自己的 `127.0.0.1:8080`；目标 `127.0.0.1` 按**本地（A）视角**解析。默认只在 `jump` 的**回环**上监听，想让其他主机访问需服务端 `GatewayPorts yes`（或 `-R 0.0.0.0:9000:...`，同受该配置约束），而这会把内网服务暴露出去，务必评估风险。

**(2) 动态转发 `-D`**（在本地执行）：

```bash
ssh -N -D 1080 ops@203.0.113.10
curl --socks5-hostname 127.0.0.1:1080 http://intranet.example.com/
```

方向：本机 `127.0.0.1:1080` 起一个 **SOCKS5** 代理，目标由应用在 SOCKS 协议中指定、`jump` 代为发起——无需预先知道目标端口，等价于"把跳板机当作网络出口"。`--socks5-hostname` 让域名在跳板机侧解析，更贴近内网视角。副作用：`-D` 打开了一条**可访问内网的通路**，用完立即断开。

</details>

### 练习 2：`dig` 正常但 `curl` 报 `Could not resolve host`

**题目**：`dig app.internal +short` 返回 `10.0.2.15`，但 `curl http://app.internal/` 报 `Could not resolve host`。给出排查步骤与最可能的原因。

<details>
<summary>Check Solution</summary>

**关键差异**：`dig` 按 `/etc/resolv.conf` 直连 DNS，**绕过** `nsswitch` 与 `/etc/hosts`；`curl` 走 `getaddrinfo(3)`，顺序由 `/etc/nsswitch.conf` 的 `hosts:` 行决定（典型 `files dns`）。

```bash
getent hosts app.internal                  # 走 nsswitch，最接近应用视角
grep '^hosts:' /etc/nsswitch.conf          # 是否缺 dns 模块
grep -n app.internal /etc/hosts            # 是否有过期静态条目覆盖 DNS
cat /etc/resolv.conf                       # nameserver 可达性、search 域、timeout（必要时改）
```

**最可能原因**：`/etc/hosts` 中存在 `app.internal` 的旧记录（`files` 在 `dns` 之前，静态条目优先），或运行环境（容器、systemd 网络命名空间）内的 `/etc/hosts`、resolver 与宿主不同；其次可能是应用自带的解析器或缓存（Go 的纯 Go 解析器、JVM 的 DNS 缓存）。**处置**：删除过期条目、确认 `hosts: files dns`、必要时重启应用清缓存；验证一律用 `getent hosts`。

</details>

### 练习 3：包路径、规则顺序与持久化

**题目**：(1) 外部主机访问本机 443 端口时，包依次经过哪些链与表？(2) 写出用 `iptables`、`nftables`、`ufw` 放行入站 443/tcp 的等价命令，并说明 `-A` 与 `-I` 的区别。(3) 为什么"加了 `ACCEPT` 规则还是不通"？

<details>
<summary>Check Solution</summary>

**(1) 路径**：`PREROUTING`（先 `mangle` 后 `nat`，若需 DNAT）→ 路由判定（目的地址是本机）→ `INPUT`（`mangle` → `filter`，此处决定放行/丢弃）→ 本机进程。回程走 `OUTPUT`，若做过地址转换还会经过 `POSTROUTING` 的 `nat` 表。**发往本机的包不经过 `FORWARD`**，只有转发给他机的包才走 `PREROUTING → FORWARD → POSTROUTING`。

**(2) 三条等价命令**：

```bash
sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
sudo nft add rule inet filter input tcp dport 443 accept
sudo ufw allow 443/tcp
```

`-A` 追加到链尾，`-I` 插入链首（`-I INPUT 1 ...` 可指定位置）。

**(3) 原因**：链内规则**首条匹配生效**，若链首已有 `DROP`/`REJECT`（例如 `ufw default deny` 生成的前置规则或某条宽泛 drop），追加在链尾的 `ACCEPT` 永远轮不到。应 `iptables -L INPUT -n --line-numbers` 查顺序、用 `-I` 插到 `DROP` 之前，或在 ufw 下用 `ufw insert 1 allow ...`。另注意持久化：裸 `iptables` 规则重启失效，需 `iptables-persistent` 或迁到 `nftables`；`ufw` 自身会把规则落盘到 `/etc/ufw/`。

</details>
