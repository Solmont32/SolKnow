---
title: 传输层 (Transport Layer)
description: 从端口复用、TCP 状态机、可靠传输到拥塞控制算法的系统化教材
---

# 传输层：从端到端可靠传输到拥塞控制

> **教材化导言**：网络层（IP）只提供「尽力而为（best-effort）」的主机到主机交付，而传输层负责把它升华为**进程到进程**的通信。本主题研究两个协议：极简的 **UDP** 与极其精巧的 **TCP**。理解 TCP 的关键，是理解它如何在「不可靠信道」上用**序号、确认、超时重传与滑动窗口**构造可靠字节流，又如何用**拥塞控制**在公平性与吞吐之间取得工程平衡。前置知识：IP 编址、Socket 接口与概率/统计初步。

<KnowledgeCard type="info" title="核心定义（多路复用与分用）">

传输层通过 **端口号 (Port)** 在单台主机上区分不同进程，实现 **多路复用 (Multiplexing)**（多个进程共用一个 IP 层）与 **分用 (Demultiplexing)**（把到达的数据段交给正确的套接字）。

**TCP 套接字由四元组唯一标识**：`(源IP, 源端口, 目的IP, 目的端口)`。**UDP 套接字由二元组标识**：`(目的IP, 目的端口)`。这一差异决定了二者对「同一端口并发连接」的处理能力。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 UDP：极简报文

UDP 首部固定 8 字节：源端口(16) | 目的端口(16) | 长度(16) | 校验和(16)，后接数据。UDP 保留消息边界（面向报文），不保证送达、不保证顺序、无拥塞控制、无连接状态。其**校验和**覆盖「伪首部 + UDP 首部 + 数据」，按 16 位反码和计算。

**适用场景**：DNS、DHCP、视频/音频流、实时游戏——这些场景**宁可丢包也不愿等待**，且应用层可容忍或自行处理丢失。

### 1.2 TCP 报文段结构

TCP 首部固定 20 字节（含选项可更长）：

| 字段 | 宽度 | 作用 |
|------|------|------|
| 源/目的端口 | 各 16 位 | 进程寻址 |
| 序号 (Seq) | 32 位 | 本段首字节在字节流中的位置 |
| 确认号 (Ack) | 32 位 | 期望收到的下一字节序号（累积确认） |
| 数据偏移 | 4 位 | 首部长度（以 4 字节为单位） |
| 标志位 | 6 位 | URG/ACK/PSH/RST/SYN/FIN |
| 窗口 (Window) | 16 位 | 接收方剩余缓冲（流量控制） |
| 校验和 | 16 位 | 全段完整性 |
| 紧急指针 | 16 位 | URG 数据边界 |
| 选项 | 变长 | MSS、窗口扩大、SACK、时间戳 |

**MSS（最大段长度）** 指单个 TCP 段能携带的最大数据字节数，通常取 `min(MTU - 40, 接收方通告值)`，以太网下常为 1460 字节。

### 1.3 连接建立：三次握手状态机

```
CLOSED ──(主动打开)──► SYN_SENT ──收 SYN+ACK──► ESTABLISHED
CLOSED ──(被动打开)──► LISTEN ──收 SYN──► SYN_RCVD ──收 ACK──► ESTABLISHED
```

三次握手 `SYN(x) → SYN(y)+ACK(x+1) → ACK(y+1)` 的目的有三：**同步双方初始序号**、**确认双方收发能力**、**防止历史重复连接**污染新连接。

### 1.4 连接释放：四次挥手

由于 TCP 全双工，每个方向需独立关闭，故需要四次：`FIN → ACK → FIN → ACK`。主动关闭方在发送最后一个 ACK 后进入 **TIME_WAIT**，持续 **2·MSL**。

**为什么需要 TIME_WAIT？**
1. 保证最后一个 ACK 若丢失，对方重发的 FIN 仍能被响应。
2. 让旧连接的迟到报文在网络中「消亡」，避免污染使用同一四元组的新连接。

### 1.5 可靠数据传输：RTO 与 Karn 算法

超时重传的间隔 $RTO$ 必须自适应于网络时延。标准做法（Jacobson/Karels）：

$$EstimatedRTT = (1-\alpha)\cdot EstimatedRTT + \alpha\cdot SampleRTT \quad (\alpha = 0.125)$$
$$DevRTT = (1-\beta)\cdot DevRTT + \beta\cdot |SampleRTT - EstimatedRTT| \quad (\beta = 0.25)$$
$$RTO = EstimatedRTT + 4\cdot DevRTT$$

**Karn 算法**：重传的报文段**不能**用于计算 $SampleRTT$（否则无法区分 ACK 对应原始还是重传），只能在无重传的段上采样；若发生重传，则把 $RTO$ 按指数退避加倍。

---

## 2. 机制、量化分析与复杂度 (Mechanisms & Metrics)

### 2.1 滑动窗口与流量控制

接收方通过报文段的 `Window` 字段通告剩余缓冲，发送方据此限制**未确认数据量**不超过 `min(cwnd, rwnd)`，实现 **流量控制 (Flow Control)**，避免淹没慢速接收方。

```
已确认 | 已发送未确认 | 可发送未发送 | 不可发送
------+--------------+--------------+---------
      |<---- 发送窗口 (≤ rwnd) ---->|
```

### 2.2 拥塞控制：四次方会战

发送窗口实际由**拥塞窗口 `cwnd`** 与 `rwnd` 共同决定。经典算法：

- **慢启动 (Slow Start)**：`cwnd` 从 1 MSS 开始，**每收到一个 ACK 翻倍**（指数增长），直到达到 `ssthresh`。
- **拥塞避免 (Congestion Avoidance)**：每 RTT 线性加 1 MSS（AIMD 中的 additive increase）。
- **快重传 (Fast Retransmit)**：收到 **3 个重复 ACK** 立即重传，不等超时。
- **快恢复 (Fast Recovery)**：`ssthresh = cwnd/2`，`cwnd = ssthresh + 3`，随后进入拥塞避免。

当发生超时，`ssthresh` 减半、`cwnd` 重置为 1，回到慢启动——即 multiplicative decrease。

### 2.3 Reno vs CUBIC vs BBR

| 算法 | 核心思想 | 优点 | 缺点 |
|------|----------|------|------|
| TCP Reno | 丢包即降窗 (AIMD) | 简单、公平 | 高带宽长时延 (BDP 大) 下难以填满管道 |
| TCP CUBIC（Linux 默认） | 用三次函数重构窗口增长，与 RTT 解耦 | 高 BDP 下吞吐好 | 仍以丢包为拥塞信号 |
| BBR (Google) | 直接建模瓶颈带宽与最小 RTT | 高丢包链路上表现优异 | 对竞争流公平性曾有争议 |

**带宽时延积 (BDP)** $= \text{带宽} \times RTT$ 决定了「填满管道」所需的在途数据量，是理解长肥网络 (Long Fat Network) 性能的根本指标。

### 2.4 TIME_WAIT 与粘包

- **TIME_WAIT 堆积**：高并发短连接服务器会积累大量处于 `TIME_WAIT` 的套接字。可用 `SO_REUSEADDR`、连接池（长连接）缓解。
- **粘包 (Sticky Packet)**：TCP 面向**字节流**，不保留消息边界，应用层连续两次 `write` 可能被对端一次 `read` 读出。解决方式：**固定长度**、**长度前缀**（TLV）、**分隔符**（如 `\r\n`）或自描述协议（如 protobuf 的 delimited 格式）。

---

## 3. 代码实现或模拟 (Simulation)

下面用 C 实现一个 **UDP 回显服务器**，并演示 RTO 的自适应估算（TCP 可靠传输的核心）。

```c
// udp_echo_server.c —— 编译: gcc udp_echo_server.c -o server
#include <stdio.h>
#include <string.h>
#include <arpa/inet.h>
#include <unistd.h>

int main(void) {
    int sock = socket(AF_INET, SOCK_DGRAM, 0); // UDP
    if (sock < 0) { perror("socket"); return 1; }

    struct sockaddr_in addr = {0};
    addr.sin_family      = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port        = htons(9000);        // 网络字节序

    if (bind(sock, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        perror("bind"); return 1;
    }
    printf("UDP echo server listening on :9000\n");

    char buf[1024];
    struct sockaddr_in client;
    socklen_t len = sizeof(client);
    for (;;) {
        ssize_t n = recvfrom(sock, buf, sizeof(buf), 0,
                             (struct sockaddr *)&client, &len);
        if (n < 0) continue;
        buf[n] = '\0';
        printf("recv from %s:%d -> %s\n",
               inet_ntoa(client.sin_addr), ntohs(client.sin_port), buf);
        sendto(sock, buf, n, 0,                 // 原样回显
               (struct sockaddr *)&client, len);
    }
    close(sock);
    return 0;
}
```

RTO 自适应估算（可直接嵌入 TCP 实现）：

```c
#include <math.h>

typedef struct { double srtt, rttvar, rto; int has_sample; } RTOEstimator;

void rto_init(RTOEstimator *e) {
    e->srtt = e->rttvar = 0.0;
    e->rto  = 1.0;      // 初始建议 1s
    e->has_sample = 0;
}

// 仅在「未发生重传」的段上调用，遵循 Karn 算法
void rto_update(RTOEstimator *e, double sample_ms) {
    if (!e->has_sample) {                     // 首个样本
        e->srtt   = sample_ms;
        e->rttvar = sample_ms / 2.0;
        e->has_sample = 1;
    } else {
        double err = fabs(sample_ms - e->srtt);
        e->srtt   = 0.875 * e->srtt   + 0.125 * sample_ms; // (1-α)
        e->rttvar = 0.75  * e->rttvar + 0.25  * err;       // (1-β)
    }
    e->rto = e->srtt + 4.0 * e->rttvar;       // 加 $4\cdot DevRTT$ 余量
    if (e->rto < 1.0) e->rto = 1.0;           // 下限保护
}

// 超时重传：指数退避，但不更新 SRTT（Karn 算法）
void rto_backoff(RTOEstimator *e) { e->rto *= 2.0; }
```

> **观察**：当网络抖动增大时 $DevRTT$ 上升，$RTO$ 随之变大，从而避免**伪重传**；网络平稳后 $RTO$ 收敛到接近 $SRTT$，重传响应变快。

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：三次握手的序号分析

**题目**：客户端初始序号 `seq=x`，服务器初始序号 `seq=y`。写出三次握手中每个报文段的 `seq` 与 `ack` 字段。

<details>
<summary>Check Solution</summary>

**解析**：

1. 客户端 → 服务器：`SYN, seq=x`（SYN 消耗 1 个序号）。
2. 服务器 → 客户端：`SYN+ACK, seq=y, ack=x+1`。
3. 客户端 → 服务器：`ACK, seq=x+1, ack=y+1`。

**要点**：SYN 与 FIN 各占用 1 个序号，因此确认号要 `+1`；这正是「序号空间」与「数据字节」统一处理的体现。

</details>

### 例题 2：拥塞窗口的演进

**题目**：设初始 `cwnd=1 MSS`、`ssthresh=16 MSS`。在无丢包情况下，写出前若干 RTT 的 `cwnd`；若在第 5 个 RTT 发生超时，`ssthresh` 与 `cwnd` 如何变化？

<details>
<summary>Check Solution</summary>

**解析**：

- 慢启动阶段：`cwnd` 依次为 1, 2, 4, 8, 16，在 RTT=5 处达到 `ssthresh=16`。
- 之后进入拥塞避免：每 RTT 加 1，即 17, 18, 19, ...
- 若在 `cwnd=16` 时超时：`ssthresh = 16/2 = 8`，`cwnd` 重置为 1，重新慢启动。

**结论**：AIMD 的锯齿形正是「加性增、乘性减」的直接体现，它在利用率与公平性之间达成折中。

</details>

### 例题 3：RTO 计算

**题目**：给定 `EstimatedRTT = 100 ms`、`DevRTT = 10 ms`，当新的 `SampleRTT = 120 ms` 时，用 Jacobson 公式重算 `EstimatedRTT`、`DevRTT` 与 `RTO`。

<details>
<summary>Check Solution</summary>

**解析**：

$$EstimatedRTT = 0.875 \times 100 + 0.125 \times 120 = 87.5 + 15 = 102.5\ \text{ms}$$

$$DevRTT = 0.75 \times 10 + 0.25 \times |120 - 100| = 7.5 + 5 = 12.5\ \text{ms}$$

$$RTO = 102.5 + 4 \times 12.5 = 152.5\ \text{ms}$$

**结论**：采样偏离均值越大，$DevRTT$ 越大，$RTO$ 越保守，从而降低伪重传概率。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：TIME_WAIT 的数量估算

**题目**：某短连接服务器每秒建立 1000 个连接，`2·MSL = 60 s`。稳定状态下处于 `TIME_WAIT` 的套接字大约有多少？如何缓解？

<details>
<summary>Check Solution</summary>

**解析**：

- 主动关闭方（通常是服务器，因先发 FIN）每个连接进入 `TIME_WAIT` 持续 60 s。
- 稳定状态数 $\approx 1000 \times 60 = 60000$ 个套接字。
- **缓解手段**：改用长连接/连接池（最重要）；让客户端主动关闭（`TIME_WAIT` 转移到客户端）；谨慎调整内核参数（如 `tcp_tw_reuse`）；避免在高并发下用短连接。

</details>

### 练习 2：UDP 与 TCP 的选型

**题目**：为一个「实时多人在线对战游戏」和一个「在线银行转账」系统各选择传输层协议，并说明理由。

<details>
<summary>Check Solution</summary>

**解析**：

- **实时对战游戏 → UDP**：游戏状态位置每帧更新，迟到/重传的旧帧无价值（新帧即将覆盖），TCP 的队头阻塞与重传会带来不可接受的延迟。应用层自行处理丢包插值与状态同步。
- **在线银行 → TCP（配合 TLS）**：转账要求**绝不丢失、绝不重复、严格有序**，可接受一定延迟。TCP 的可靠有序与 TLS 的加密认证共同保证数据完整与机密。

</details>

### 练习 3：粘包处理

**题目**：某应用需通过 TCP 发送一批长度不等、最大 4 KB 的消息。设计一种可靠的消息帧格式以消除粘包/拆包歧义，并给出解码伪代码。

<details>
<summary>Check Solution</summary>

**解析**：

采用 **长度前缀 (Length-Prefixed) 帧**：每个帧 = `[4 字节大端长度 L][L 字节负载]`。

解码伪代码：

```text
buffer = 空字节流
loop:
    从 socket 读入 chunk，追加到 buffer
    while buffer.length >= 4:
        L = 大端解析(buffer[0..4])
        若 buffer.length < 4 + L: 跳出内层循环   # 半包，等待更多数据
        消息 = buffer[4 .. 4+L]
        交给上层处理
        buffer = buffer[4+L ..]                 # 移除已处理帧
```

**要点**：长度字段必须用固定宽度大端；需处理「一次读到多个帧」「一个帧跨多次读」两种粘包/拆包情况。

</details>
