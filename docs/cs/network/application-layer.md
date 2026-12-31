---
title: 应用层与 Socket 编程 (Application Layer & Socket)
description: HTTP/1.1 到 HTTP/3、TLS 1.3、DNS 与邮件协议、WebSocket、Socket API 与 epoll 事件循环的教材化推导
---

# 应用层与 Socket：从协议语义到 epoll 事件循环

> **教材化导言**：应用层是唯一直接服务于人的一层：**DNS** 把名字解析为地址，**HTTP** 定义请求/响应语义，**TLS** 在其下注入机密性、完整性与身份认证，而所有协议最终都通过操作系统提供的 **Socket 接口** 落到传输层。本专题沿「**一次 HTTPS 请求的生命周期**」展开：先看 HTTP 的报文语义与版本跃迁，再看 TLS 握手与 DNS 解析链，然后落到 `socket/bind/listen/accept/connect` 这些系统调用以及 `epoll` 驱动的高并发事件循环。前置知识：TCP/UDP 基础、字节序、对称与非对称加密的基本概念。

<KnowledgeCard type="info" title="核心定义（协议三要素、套接字与同源）">

应用层协议由三部分组成：**报文语法**（字段如何排布）、**语义**（每个字段的含义）与**时序规则**（何时发送、如何应答）。

**Socket（套接字）** 是内核向应用暴露的传输层编程接口。一个 TCP 连接由四元组 `(源IP, 源端口, 目的IP, 目的端口)` 唯一标识；**监听套接字**与**连接套接字**是两种角色的 fd——`listen` 的 fd 只负责收新连接，`accept` 返回的才是用于收发数据的 fd。

**同源 (Same-Origin)**：协议、域名、端口三者全部相同才是同源；它是浏览器隔离脚本权限的基石，跨源读取响应必须由服务端通过 **CORS** 显式授权。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 HTTP/1.1 报文格式、方法与状态码

HTTP 报文是**文本首部 + 可选正文**，首部与正文以空行（`\r\n\r\n`）分隔：

```text
请求报文                                响应报文
GET /index.html HTTP/1.1                HTTP/1.1 200 OK
Host: example.com                       Content-Type: text/html; charset=utf-8
User-Agent: curl/8.6                    Content-Length: 1234
Accept: text/html                       Cache-Control: public, max-age=60
Cookie: SID=abc123                      ETag: "v3-9f2c"
Connection: keep-alive                  Last-Modified: Wed, 01 Jan 2027 00:00:00 GMT
                                        （空行）
（空行，GET 无正文）                      <!DOCTYPE html>...
```

**方法的两条正交性质**：**安全 (Safe)** 表示不改变服务器状态（只读）；**幂等 (Idempotent)** 表示执行一次与多次效果相同——它决定客户端或代理在超时后能否**自动重试**。

| 方法 | 安全 | 幂等 | 语义 |
|------|------|------|------|
| GET / HEAD | 是 | 是 | 获取资源表示 / 仅取首部 |
| PUT | 否 | 是 | 以请求体整体替换资源 |
| DELETE | 否 | 是 | 删除资源 |
| POST | 否 | **否** | 提交数据，可能创建新资源（不可自动重试） |
| OPTIONS | 是 | 是 | 查询支持的方法（CORS 预检） |

**状态码族**：`1xx` 信息（`100 Continue`、`101 Switching Protocols`）；`2xx` 成功（`200`、`201`、`204`、`206` 断点续传）；`3xx` 重定向（`301` 永久、`302` 临时、`304 Not Modified` 走缓存、`307/308` 保持方法与正文重发）；`4xx` 客户端错误（`400`、`401` 未认证、`403` 禁止、`404`、`429` 限流）；`5xx` 服务端错误（`500`、`502` 网关错误、`503` 不可用、`504` 网关超时）。

**无状态与 Cookie/Session**：HTTP 本身不保存上下文，每个请求必须自描述。为在无状态之上承载登录态，服务器用 `Set-Cookie: SID=...; HttpOnly; Secure; SameSite=Lax` 下发标识，浏览器此后在 `Cookie` 头中回带：`HttpOnly` 阻止脚本读取（防 XSS 窃取），`Secure` 仅走 HTTPS，`SameSite` 限制跨站携带（防 CSRF）。服务端 **Session** 存在内存/Redis 中便于即时吊销但需共享存储；**Token（JWT）** 无状态便于水平扩展但难以即时失效——这是可用性与可控性的经典权衡。

### 1.2 持久连接、管线化与缓存控制

- **持久连接**：HTTP/1.1 默认 `Connection: keep-alive`，复用同一 TCP 连接承载多个请求，省去重复三次握手与慢启动。
- **管线化 (Pipelining)**：不等响应就连续发送多个请求，但**响应必须按请求顺序返回**——慢请求堵住其后所有响应，形成应用层**队头阻塞 (HOL Blocking)**，因此浏览器实际禁用管线化，改为每域名开约 6 条连接分担。

把缓存中的响应看作带**时间寿命**的实体：$L$ 为 `Cache-Control: max-age`（或由 `Expires` 换算），已存时间为 $age$。若 $age < L$ 直接使用缓存（fresh hit，网络零开销）；若 $age \ge L$ 则向源站**再验证 (revalidation)**——带 `If-None-Match: "etag"`（或 `If-Modified-Since`）发条件请求：内容未变回 **304 Not Modified**（仅首部无正文），变了回 200 与新内容。

| 首部 | 作用 |
|------|------|
| `Cache-Control: max-age=N` | 相对新鲜期（与 `Expires` 并存时以它为准） |
| `Cache-Control: no-cache` | **可缓存但每次使用前须再验证**（不等于 no-store） |
| `Cache-Control: no-store` | 完全禁止缓存（敏感页面） |
| `Cache-Control: immutable` | 声明内容永不变化，连再验证都省（配指纹资源） |
| `ETag` / `If-None-Match` | 内容指纹（强/弱验证器）；命中回 304 |
| `Last-Modified` / `If-Modified-Since` | 时间戳验证器，精度仅到秒，弱于 ETag |
| `Vary` | 缓存键的附加维度（如 `Accept-Encoding`、`Origin`） |

### 1.3 HTTP/2 的多路复用与 HPACK、HTTP/3 与 QUIC 概览

| 版本 | 底层 | 关键机制 | 残留瓶颈 |
|------|------|----------|----------|
| HTTP/1.1 | TCP | 持久连接、管线化、Host 虚拟主机 | **应用层 HOL**：响应须按序；并发靠多连接，握手开销大 |
| HTTP/2 | TCP | **二进制分帧**、单连接**多路复用**（Stream 并发）、**HPACK** 首部压缩、流优先级 | 共享一条有序字节流：**丢一个包阻塞所有流**（传输层 HOL） |
| HTTP/3 | **QUIC over UDP** | 流之间独立可靠传输与拥塞控制、**0-RTT** 恢复、连接迁移（Connection ID 标识）、内建 TLS 1.3 | UDP 在部分网络被限速/屏蔽；实现与调试复杂 |

- **HPACK**：静态表（61 条常见首部）+ 动态表 + 霍夫曼编码，把动辄 500~800 B 的请求首部压到几十字节，对首屏大量小请求尤为关键；HTTP/2 的服务器推送因收益有限已被弃用，继任者是 `103 Early Hints`。
- **QUIC**：把可靠传输、拥塞控制与 TLS 1.3 握手合并进同一个 UDP 载荷。首次连接 1 RTT；恢复连接用缓存的 PSK 在第一个数据报中直接携带应用数据（0-RTT），代价是重放风险（仅对幂等请求安全）。

### 1.4 同源策略与 CORS 预检

**同源策略**限制脚本读取跨源响应：`https://a.com` 的脚本可以向 `https://b.com` 发请求（如 `fetch`），但默认**读不到响应内容**，除非响应携带匹配的 `Access-Control-Allow-Origin`。

**简单请求**（GET/HEAD/POST，且首部限于 `Accept`/`Content-Type: text/plain` 等安全集合）直接发出，浏览器在响应上检查 CORS 头；**非简单请求**（`PUT`/`DELETE`、`Content-Type: application/json`、自定义首部）必须先发**预检 (preflight)**：

```text
OPTIONS /api/me HTTP/1.1                       ← 浏览器自动发出的预检
Origin: https://a.com
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: content-type, authorization

HTTP/1.1 204 No Content                        ← 服务端授权后才发真正的 PUT
Access-Control-Allow-Origin: https://a.com
Access-Control-Allow-Methods: GET, POST, PUT
Access-Control-Allow-Headers: Content-Type, Authorization
Access-Control-Max-Age: 600                    ← 预检结果缓存 600 秒
```

**要点**：CORS 是**浏览器侧**的读取授权机制，不是服务端访问控制（攻击者可绕过浏览器直接发包，仍须服务端鉴权）；携带凭证（Cookie）时 `Allow-Origin` 不能为 `*` 且需 `Access-Control-Allow-Credentials: true`。

---

## 2. 协议机制、字段结构与量化分析 (Mechanisms & Metrics)

### 2.1 HTTPS 与 TLS 1.3 握手

HTTPS = HTTP over TLS。TLS 1.3 把完整握手压到 **1-RTT**：

1. **ClientHello**：支持的版本与密码套件、客户端随机数、**SNI**（同 IP 多站点靠它选证书）、ALPN（协商 h2/http1.1），并**附带 `key_share`**（临时 ECDHE 公钥）；
2. **ServerHello**：选定套件与 `key_share`，立即算出共享秘密 $Z$，此后所有握手消息均加密；
3. **EncryptedExtensions + Certificate + CertificateVerify + Finished**：服务器下发证书链，用证书私钥对握手摘要签名（证明持有私钥），并校验 Finished MAC；
4. 客户端校验证书后回 **Finished**，双方以 HKDF 从 $Z$ 与会话密钥导出对称密钥，进入加密通信。

**混合加密分工**：**ECDHE**（非对称）只用于**密钥协商**——每次连接生成临时密钥对，即使服务器长期私钥日后泄露也推不出历史会话密钥，这就是**前向保密 (Forward Secrecy)**；**AEAD 对称加密**（AES-GCM / ChaCha20-Poly1305）用于**大批量数据**，同时保证机密性与完整性。

**证书链校验**：浏览器用内置根 CA 公钥验证中间 CA 证书，再用中间 CA 公钥验证服务器证书；同时校验证书有效期、域名匹配（SAN）、用途扩展与吊销状态（CRL/OCSP 或 OCSP Stapling）。根证书是整个 Web PKI 的信任锚。

**会话复用**：**1-RTT 完整握手**首次连接使用；**0-RTT** 复用缓存的会话票据（PSK），在首条报文即带应用数据，但存在重放风险，只应作用于幂等请求（如 GET）。TLS 1.3 还删除了 RSA 密钥交换、RC4、CBC、SHA-1 等历史包袱，只保留前向保密的 AEAD 套件。

### 2.2 DNS：递归/迭代解析、记录类型与 DNS over HTTPS

域名空间是倒置的树：**根 `.` → 顶级域 `.com`/`.cn` → 权威域 `example.com` → 子域 `www.example.com`**。

**递归查询 (Recursive)** 要求被询问者**给出最终答案**（或错误），客户端 → 本地/递归解析器发出的就是递归查询（置 `RD` 位）；**迭代查询 (Iterative)** 中被询问者**只给出下一步该问谁**（返回 referral：NS 记录 + glue 记录），解析器向根 / TLD / 权威服务器的查询均为迭代式。

```text
客户端 ──递归──> 本地解析器(如 223.5.5.5) ──迭代──> 根 "." ──> ".com" TLD ──> 权威服务器
                 │ 缓存命中则直接返回；未命中则逐级迭代并写入缓存（按 TTL）
                 └<── 根返回 .com 的 NS/glue ── TLD 返回 example.com 的 NS ── 权威返回 A 记录
客户端 <── 答案(带 TTL) ── 解析器
```

| 记录类型 | 含义 | 示例 |
|----------|------|------|
| A / AAAA | 域名 → IPv4 / IPv6 | `example.com. 300 IN A 93.184.216.34` |
| CNAME | 别名指向另一个域名（可成链） | `www.example.com. CNAME example.com.` |
| MX | 邮件交换（带优先级） | `example.com. MX 10 mail.example.com.` |
| TXT | 任意文本（SPF、域名验证） | `v=spf1 include:_spf...` |
| SRV | 服务定位：`_协议._传输.域名` → 目标主机 + 端口 + 权重 | `_sip._tcp.example.com. SRV 10 60 5060 sip.example.com.` |
| NS / SOA / PTR | 区域委派 / 区域起始授权与负缓存 TTL / 反向解析 | — |

**TTL 与缓存**：TTL 小 → 变更生效快但查询压力与延迟高；TTL 大 → 更快更省但切换 IP 需等旧 TTL 过期（大型切流前会先调小 TTL）。**负缓存**由 SOA 的 minimum 控制「不存在」结果的缓存时长。**DNS over HTTPS (DoH)** 与 **DoT** 把 DNS 报文封装进 TLS，防止路径上的窃听与篡改（传统 UDP 53 明文易被缓存投毒与劫持）；**DNSSEC** 则用 `RRSIG/DS` 签名链保证应答来源与完整性，二者互补但不重叠——DNSSEC 不提供机密性，DoH 不保证数据真实性。

### 2.3 邮件协议与 FTP 主动/被动模式

- **SMTP**（TCP 25 / 587 提交 / 465 隐式 TLS）：推模式，用于**发送**邮件，自客户端经 MTA 逐跳投递到收件域；用 `MAIL FROM`、`RCPT TO`、`DATA` 完成信封与正文传输，支持 AUTH 认证与 STARTTLS。
- **IMAP**（TCP 143/993）：拉模式且**在服务器上管理邮箱**——只在本地同步首部、按需下载正文与附件，支持多设备状态一致与服务器端文件夹/搜索；**POP3**（TCP 110/995）：拉模式三阶段（认证 → 事务 → 更新），默认把邮件下载到本地并从服务器删除，适合单设备。
- **FTP**（控制连接 TCP 21，数据连接临时端口）：**主动模式 (PORT)** 由客户端告知端口、**服务器主动连接**客户端数据端口，客户端在 NAT/防火墙后时常被拒；**被动模式 (PASV)** 由服务器开临时数据端口并在应答中告知、**客户端发起数据连接**，穿透防火墙友好，是当今默认。控制与数据两条连接分离是 FTP 的典型特征，也使其在 NAT 与代理场景格外复杂；替代品是单连接的 SFTP（基于 SSH）。

### 2.4 WebSocket 的握手与帧

WebSocket 在 HTTP/1.1 之上完成**协议升级**，之后变成独立的二进制帧协议（全双工）：

```text
GET /chat HTTP/1.1                         HTTP/1.1 101 Switching Protocols
Host: example.com                          Upgrade: websocket
Upgrade: websocket                         Connection: Upgrade
Connection: Upgrade                        Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==   ← base64(SHA-1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
Sec-WebSocket-Version: 13
```

**帧结构**：`FIN(1b) | RSV(3b) | Opcode(4b：1=text 2=binary 8=close 9=ping 10=pong) | MASK(1b) | PayloadLen(7/16/64b) | MaskingKey(0/4B) | Payload`。客户端发往服务器的帧**必须掩码**（防代理缓存投毒），`ping/pong` 用于保活与探测断线，`close` 帧携带状态码优雅关闭。**对比 SSE**：SSE 是服务器单向推送的普通 HTTP 长连接（`text/event-stream`），浏览器内建自动重连；需要双向高频交互（聊天、协同编辑、行情）时才选 WebSocket。

### 2.5 CDN 与反向代理

**反向代理**位于服务器侧：对客户端冒充源站，实际把请求转发到后端并缓存响应。职责包括 TLS 终止（卸载加密计算、统一证书管理）、静态资源缓存、负载均衡、Gzip/Brotli 压缩、限流与 WAF；须正确传递 `X-Forwarded-For` / `X-Forwarded-Proto` 并配置可信代理列表以防伪造。

**CDN** 把反向代理节点铺到全球边缘：DNS 解析按地理位置与健康状态返回最近边缘节点（或使用 Anycast 让同一 IP 落到最近 PoP），边缘缓存命中时直接从就近节点返回；未命中再回源。收益是**把 RTT 从跨洲的百毫秒压到十几毫秒**并吸收突发流量；代价是缓存失效（刷新）与动态内容回源策略的复杂性。缓存键通常包含 URL、`Vary` 指定的首部（如 `Accept-Encoding`）与查询串的排序规范化。

### 2.6 Socket API、阻塞模型与 TCP 粘包

```text
服务端: socket() → bind() → listen() → accept() ─┐
                                                 ├→ read()/write() 循环 → close()
客户端: socket() ────────────→ connect() ────────┘
```

| 调用 | 关键语义与状态迁移 |
|------|--------------------|
| `socket(AF_INET, SOCK_STREAM, 0)` | 创建 fd（TCP），此时无任何网络动作 |
| `bind(fd, addr)` | 绑定本地 IP:端口；`INADDR_ANY` 表示所有接口 |
| `listen(fd, backlog)` | `CLOSED → LISTEN`；内核维护 **SYN 队列**（未完成握手）与 **accept 队列**（已完成握手待取走），`backlog` 即 accept 队列上限 |
| `connect(fd, addr)` | 主动打开，**阻塞直到三次握手完成**（`SYN_SENT → ESTABLISHED`） |
| `accept(lfd, ...)` | 从 accept 队列**取出**一条已建立连接，返回**新 fd**；队列为空则阻塞 |
| `send/recv`（或 `read/write`） | TCP 是**字节流**：一次 `recv` 可能只拿到部分数据（短读），返回 0 表示对端关闭 (EOF)；发送缓冲区满则阻塞 |
| `close(fd)` | 发起四次挥手；主动关闭方进入 `TIME_WAIT`（2·MSL） |

> **易错点**：三次握手由**内核**在 `connect`/`listen` 期间完成，`accept` 只是「取队列」。因此即使应用层很忙，连接也已建立并排在 accept 队列中；队列满时新到达的 SYN 可能被丢弃（客户端超时重传）。

**粘包 (Sticky Packet)**：TCP 面向字节流、**不保留消息边界**，连续两次 `write` 可能被对端一次 `read` 读出，或一次 `write` 被拆成多次 `read`。解决方式：**固定长度**、**长度前缀（TLV 帧）**、**分隔符**（如 `\r\n`）或自描述协议（protobuf delimited）。长度前缀帧协议要求：先精确读 $4$ 字节长度 $L$，再循环读到恰好 $L$ 字节正文——这正是 §3 中 Python 客户端的 `recv_exact` 所做的事。

### 2.7 I/O 多路复用、非阻塞事件循环与 TIME_WAIT

| 机制 | 数据结构与复杂度 | 特点 |
|------|------------------|------|
| `select` | 位图 `fd_set`，每次全量拷贝并线性扫描 $O(n)$ | 有 `FD_SETSIZE`（通常 1024）上限 |
| `poll` | `pollfd` 数组，$O(n)$ | 无数量上限，但仍需每次全量扫描 |
| `epoll` | `epoll_ctl` 注册进内核红黑树 + 就绪链表，取事件 $O(1)$ | 无上限、无需重复拷贝；支持 **LT**（水平）与 **ET**（边缘）触发 |

**非阻塞 + 事件循环**：把每个 fd 设为 `O_NONBLOCK`（`fcntl(fd, F_SETFL, flags | O_NONBLOCK)`），则由单个线程执行 `epoll_wait → 处理就绪 fd → 回到 epoll_wait`。读操作不再阻塞，而是在无数据时返回 `EAGAIN/EWOULDBLOCK`——因此 **ET 模式必须配非阻塞 fd 并循环读到 `EAGAIN`**，否则既可能漏掉剩余数据，也可能在最后一次 `read` 上卡死整个循环。

- **TIME_WAIT 堆积**：高并发短连接下，**主动关闭方**在最后一个 ACK 后停留 2·MSL（Linux 固定 60 s），既保证 ACK 可重传，也让旧连接的迟到报文消亡；缓解手段是改用**长连接与连接池**、让客户端主动关闭，或在允许时启用 `tcp_tw_reuse`。
- **`SO_REUSEADDR`** 允许 `bind` 一个仍处于 `TIME_WAIT` 的本地地址/端口，使服务重启时不会因 "Address already in use" 失败；**`SO_REUSEPORT`**（Linux 3.9+）允许多个进程各自 `bind` 同一端口，由内核做连接分发，实现多核负载均衡与平滑重启。

---

## 3. 完整可运行代码实现 (Implementation)

下面给出基于 **`epoll` 的边缘触发回声服务器（C）** 与配套的**长度前缀帧客户端（Python）**。

```c
// epoll_echo_server.c — 编译: gcc -O2 -Wall epoll_echo_server.c -o epoll_echo_server
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/epoll.h>
#include <sys/socket.h>
#include <unistd.h>

#define PORT 9000
#define MAX_EVENTS 64
#define BUF_SIZE 4096

/* ET 模式必须配合非阻塞 fd：否则最后一次 read 会阻塞并卡死事件循环 */
static int set_nonblocking(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    return flags < 0 ? -1 : fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

int main(void) {
    int lfd = socket(AF_INET, SOCK_STREAM, 0);
    int yes = 1;
    setsockopt(lfd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes)); // 允许重用 TIME_WAIT 端口
    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET; addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(PORT);
    if (bind(lfd, (struct sockaddr *)&addr, sizeof(addr)) < 0) { perror("bind"); return 1; }
    /* 下面 listen 返回前三次握手由内核完成；accept 只是从完成队列取连接 */
    if (listen(lfd, 128) < 0) { perror("listen"); return 1; }     // CLOSED -> LISTEN
    if (set_nonblocking(lfd) < 0) { perror("fcntl"); return 1; }

    int epfd = epoll_create1(0);
    struct epoll_event ev = {0}, events[MAX_EVENTS];
    ev.events = EPOLLIN; ev.data.fd = lfd;                        // 监听套接字用 LT 即可
    epoll_ctl(epfd, EPOLL_CTL_ADD, lfd, &ev);
    printf("epoll echo server listening on :%d\n", PORT);

    while (1) {
        int n = epoll_wait(epfd, events, MAX_EVENTS, -1);
        if (n < 0) { if (errno == EINTR) continue; perror("epoll_wait"); break; }
        for (int i = 0; i < n; ++i) {
            int fd = events[i].data.fd;
            if (fd == lfd) {                                      // 新连接就绪
                struct sockaddr_in cli; socklen_t len = sizeof(cli);
                int cfd = accept(lfd, (struct sockaddr *)&cli, &len);  // 内核已完成握手
                if (cfd < 0) continue;                            // 队列已空：EAGAIN
                set_nonblocking(cfd);
                struct epoll_event cev = {0};
                cev.events = EPOLLIN | EPOLLET; cev.data.fd = cfd;  // 连接套接字用边缘触发
                epoll_ctl(epfd, EPOLL_CTL_ADD, cfd, &cev);
            } else {                                              // 已有连接可读
                char buf[BUF_SIZE];
                for (;;) {                                        // ET：必须循环读到 EAGAIN
                    ssize_t r = read(fd, buf, sizeof(buf));
                    if (r > 0) {
                        ssize_t off = 0;
                        while (off < r) {                         // 处理短写
                            ssize_t w = write(fd, buf + off, (size_t)(r - off));
                            if (w < 0) { if (errno == EINTR) continue; goto drop; }
                            off += w;
                        }
                    } else if (r == 0) {
                        goto drop;                                // 对端 close：EOF
                    } else if (errno == EINTR) {
                        continue;
                    } else {
                        if (errno != EAGAIN && errno != EWOULDBLOCK) perror("read");
                        break;                                    // 已读空，回到 epoll_wait
                    }
                }
                continue;
            drop:
                epoll_ctl(epfd, EPOLL_CTL_DEL, fd, NULL);
                close(fd);                                        // 主动关闭：可能进入 TIME_WAIT
            }
        }
    }
    close(lfd); close(epfd);
    return 0;
}
```

```python
#!/usr/bin/env python3
# echo_client.py —— 与 epoll_echo_server 对话：发送长度前缀帧并校验回显
import socket
import struct

HOST, PORT = "127.0.0.1", 9000

def recv_exact(sock: socket.socket, n: int) -> bytes:
    """按长度前缀精确读取 n 字节：TCP 是字节流，一次 recv 可能短读"""
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("peer closed")
        buf += chunk
    return buf

with socket.create_connection((HOST, PORT), timeout=5) as s:   # 触发三次握手
    for text in ("hello", "solknow"):
        payload = text.encode()
        s.sendall(struct.pack("!I", len(payload)) + payload)   # 长度前缀帧："!I" 为大端 4 字节
        (length,) = struct.unpack("!I", recv_exact(s, 4))      # 先读 4 字节长度
        body = recv_exact(s, length)                           # 再读恰好 length 字节正文
        print(f"echo({length}): {body.decode()}")
# 离开 with 块时 close()，触发四次挥手（主动关闭方进入 TIME_WAIT）
```

> **观察**：服务器用**一个线程**即可服务任意多连接，核心是「非阻塞 fd + ET 读到 `EAGAIN` + 循环处理短写」三件套；客户端则展示了为何必须有**长度前缀**——`recv` 只保证「有多少给多少」，应用层协议必须自己恢复消息边界。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：HTTP 缓存策略与 304 流程

**题目**：服务端对 `GET /app.9f3c2a.js` 返回 `Cache-Control: public, max-age=3600, immutable` 与 `ETag: "v3-9f2c"`。浏览器在 t=0 获取该资源。(1) t=1000 s 再次需要该资源，是否发请求？(2) t=4000 s 时需要该资源，会发什么请求、可能得到什么响应？(3) 若把响应改为 `Cache-Control: no-cache`，行为有何不同？

<details>
<summary>Check Solution</summary>

**(1)** $age = 1000 < L = 3600$，缓存**新鲜**，直接从本地缓存读取，**不发任何网络请求**；`immutable` 保证普通刷新也不会触发再验证。

**(2)** $age = 4000 \ge 3600$，缓存过期，浏览器发送**条件请求** `GET /app.9f3c2a.js`，并携带 `If-None-Match: "v3-9f2c"`；若文件未变，服务器回 **304 Not Modified**（无正文，仅首部），浏览器刷新新鲜期并继续用本地副本；若已变，则回 **200 OK** 与新内容及新 `ETag`。这就是「指纹资源 + 长缓存」的零冗余校验流程。

**(3)** `no-cache` 表示**可缓存但每次使用前必须再验证**：t=1000 s 时仍会发带 `If-None-Match` 的条件请求（多数情况下只换来一个 304，省掉正文但仍有 1 RTT）。因此对带内容指纹的文件应用 `immutable` 而非 `no-cache`。

</details>

### 例题 2：TLS 1.3 的 1-RTT 与 0-RTT 时间预算

**题目**：某首次请求测得：DNS 30 ms、TCP 握手 30 ms、TLS 1.3 完整握手 30 ms、TTFB 25 ms、下载 80 ms。(1) 求总耗时；(2) 若为 TLS 1.3 恢复连接（0-RTT），可省多少？(3) 换用 TLS 1.2 会多多少？(4) 三项最有效的优化及收益。

<details>
<summary>Check Solution</summary>

**(1)** 总耗时

$$T = T_{DNS} + T_{TCP} + T_{TLS} + T_{TTFB} + T_{download} = 30 + 30 + 30 + 25 + 80 = 195\ \text{ms}$$

其中建连前开销 DNS + TCP + TLS $= 90$ ms，占 46%，却不传输任何业务数据。

**(2)** **TLS 1.3 0-RTT**：复用缓存的会话票据，在首个报文即带应用数据，可省去 TLS 的 1 RTT（30 ms），总耗时降到 165 ms；代价是重放风险，因此只对幂等请求（GET）启用。**(3)** **TLS 1.2** 完整握手需 **2 RTT**（60 ms），总耗时 225 ms，比 TLS 1.3 多 30 ms；且若使用 RSA 密钥交换则**无前向保密**，已被 1.3 淘汰。

**(4)** ① **减少建连**（收益最大）：连接复用 / HTTP/2 多路复用使后续请求的 TCP+TLS 为 0，跨域资源用 `preconnect` 预热，恢复会话启用 0-RTT；② **压缩 DNS**：本地缓存、DoH 稳定解析器、减少唯一域名数；③ **缩短 TTFB 与下载**：CDN 就近接入（RTT 从 30 ms 降到 10 ms 量级）、服务端缓存、Brotli 压缩（200 KB → 60 KB 可把下载从 80 ms 降到约 24 ms）。

</details>

### 例题 3：`epoll` 的水平触发 (LT) 与边缘触发 (ET)

**题目**：解释 LT 与 ET 的语义差异；为什么 ET 必须配合非阻塞 fd 且要循环读写到 `EAGAIN`？对「10 万个并发长连接、少量活跃」与「所有连接同时有数据」两种负载分别如何选？

<details>
<summary>Check Solution</summary>

**语义差异**：**LT（水平触发，默认）**——只要 fd 处于可读/可写状态，`epoll_wait` **每次都会返回**它，应用读一部分就返回，下次仍会被通知，语义与 `select/poll` 一致；**ET（边缘触发，`EPOLLET`）**——仅在 fd 状态**发生变化**（不可读 → 可读）时通知**一次**，若这次没把内核缓冲区读完，剩余数据不会触发新通知（除非对端又发来数据）。

**为什么 ET 必须配非阻塞 + 读到 `EAGAIN`**：ET 要求「一次通知就把能读的全部读干净」，循环 `read` 到返回 `EAGAIN` 才退出：

```c
// fd 已设为 O_NONBLOCK，且以 EPOLLET 注册
for (;;) {
    ssize_t n = read(fd, buf, sizeof(buf));
    if (n > 0) continue;                                  // 处理数据后继续读
    if (n == 0) { close(fd); break; }                     // 对端关闭
    if (errno == EAGAIN || errno == EWOULDBLOCK) break;   // 读空，等下一次事件
    if (errno != EINTR) { perror("read"); break; }
}
```

若 fd 是阻塞的，循环读必然卡在最后一次 `read` 上，把整个事件循环堵死；若不读到 `EAGAIN`，剩余数据将永远等不到通知。所以「**ET + 非阻塞 + 读到 EAGAIN**」是绑定组合。**负载选型**：海量长连接、少数活跃（IM、推送）选 **ET**，每次事件都是真实变化，避免 LT 下重复通知放大；所有连接同时活跃或不想处理「读干净」逻辑则选 **LT**，更简单且不易漏事件。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：DNS 为什么主用 UDP，又为什么需要 TCP 与 DoH

**题目**：回答：(1) DNS 查询默认使用 UDP 53 的三点理由；(2) 响应超过 512 字节时会发生什么、如何缓解；(3) 区域传送 (AXFR) 为何必须用 TCP；(4) DNS over HTTPS 解决了什么问题、又没解决什么？

<details>
<summary>Check Solution</summary>

**(1)** ① 查询/应答是极小的单报文（通常 60~100 B），UDP 无握手，省掉 1 RTT，解析时延天然更低；② 解析器常同时向多个服务器**扇出**查询，UDP 无连接状态、开销极低；③ 查询本身**幂等**，丢包由客户端重传即可，TCP 的可靠性收益抵不过握手成本。**(2)** UDP 响应超 512 B 时服务器截断内容并置 **TC (Truncated)** 标志，客户端据此**改用 TCP 53 重查**；缓解手段是 **EDNS0** 扩展（`OPT` 伪记录声明更大载荷，常取 1232/4096 B），避免频繁回退 TCP。**(3)** 区域传送是主从服务器间同步**整份区数据**（可能上万条记录）的批量操作，必须完整、有序、不丢不重，还需 TCP 的流量控制；AXFR（全量）与 IXFR（增量）均走 TCP 53。**(4)** **DoH** 把 DNS 查询封装进 HTTPS（443），解决路径上的**窃听、篡改与中间人劫持**（传统 UDP 53 明文，易被投毒），并借用 HTTPS 的传输可靠性与端口穿透性；但它**不解决**解析结果本身的真实性问题（仍需 DNSSEC 签名验证），也未改变解析器（如 223.5.5.5）能看到你的全部查询历史这一事实。

</details>

### 练习 2：CORS 预检的判定与修复

**题目**：页面 `https://app.example.com` 用 `fetch` 请求 `https://api.example.com/items`：方法 `PUT`，首部包含 `Content-Type: application/json` 与 `Authorization: Bearer ...`。(1) 是否触发预检？触发条件是哪几项？(2) 预检成功后真正请求与响应还需哪些 CORS 头？(3) 若请求改为同源 `https://app.example.com/items`，行为如何？(4) 服务端把 `Access-Control-Allow-Origin` 设为 `*` 且需要携带 Cookie，会怎样？

<details>
<summary>Check Solution</summary>

**(1)** **触发预检**。简单请求要求方法为 GET/HEAD/POST 之一且首部属于安全集合；本例中 `PUT` 不属于简单方法，`Content-Type: application/json` 不是 `application/x-www-form-urlencoded` / `multipart/form-data` / `text/plain`，且 `Authorization` 是自定义首部——三项都触发预检。浏览器先发 `OPTIONS`，携带 `Origin`、`Access-Control-Request-Method: PUT`、`Access-Control-Request-Headers: content-type, authorization`。**(2)** 预检响应需含 `Access-Control-Allow-Origin: https://app.example.com`、`Access-Control-Allow-Methods` 包含 `PUT`、`Access-Control-Allow-Headers` 包含 `Content-Type, Authorization`（可选 `Access-Control-Max-Age` 缓存预检结果）；预检通过后浏览器才发真正的 `PUT`，而真正的响应同样必须带 `Access-Control-Allow-Origin`，否则浏览器仍不把结果交给脚本。**(3)** 同源请求**不触发 CORS 预检**——同源策略不适用，浏览器直接发送；此时安全边界由站点自身的 CSRF 防护（如 `SameSite` Cookie、CSRF Token）与服务端鉴权承担。**(4)** 携带凭证（`credentials: 'include'` / Cookie）时，`Access-Control-Allow-Origin: *` 是**非法组合**，浏览器会拒绝暴露响应；必须回显具体的 `Origin` 并同时给出 `Access-Control-Allow-Credentials: true`。另外 CORS 只是浏览器侧读取授权，攻击者可直接用脚本发包，因此服务端鉴权与 CSRF 防护仍然不可省略。

</details>

### 练习 3：TIME_WAIT 与 CLOSE_WAIT 堆积的处置

**题目**：某服务 `ss -tan state time-wait | wc -l` 得到 28000，`ss -tan state close-wait | wc -l` 得到 2100 且持续增长。解释两种状态的成因与处置；`SO_REUSEADDR` 与 `SO_REUSEPORT` 分别解决什么问题？

<details>
<summary>Check Solution</summary>

**TIME_WAIT 28000**：成因是**主动关闭方**在发出最后一个 ACK 后进入 `TIME_WAIT`，持续 $2\cdot MSL$（Linux 固定 60 s）；高并发短连接下每秒数百新连接就会稳定堆积上万条。这是**协议正常行为**（保证最后的 ACK 可重传、让旧连接迟到报文在网络中消亡，避免污染同一四元组的新连接）。处置：**改用长连接与连接池**（最根本）；让**客户端**主动关闭以把 TIME_WAIT 移出服务端；必要时 `tcp_tw_reuse` + 扩大 `ip_local_port_range` 缓解端口耗尽。**CLOSE_WAIT 2100 且增长**：成因是**被动关闭方**收到对端 FIN 并回 ACK 后进入 `CLOSE_WAIT`，**等待本地应用调用 `close()`**；数字只增不减 ⇒ **代码泄漏**：某路径忘记 `close(fd)`（典型如异常分支、`accept` 后报错直接 `continue`）。处置：排查 fd 生命周期（RAII / `try-with-resources`）、设置读超时与空闲超时、用 `ss -tanp` 定位持有者；这不是调内核参数能解决的。**两个选项**：`SO_REUSEADDR` 允许 `bind` 仍处于 `TIME_WAIT` 的本地地址/端口，使服务**重启时不会因 "Address already in use" 失败**；`SO_REUSEPORT`（Linux 3.9+）允许多个进程/线程**各自 socket + bind 同一 IP:端口**，由内核按哈希分发连接，用于多进程共享 80 端口与平滑重启（新旧进程同时监听、旧进程优雅退出）。

</details>
