---
title: 计算机网络 (Computer Networks)
description: 从 OSI/TCP-IP 分层模型、链路层、网络层路由到传输层与应用层协议的系统化导览
---

# 计算机网络：从分层模型到协议栈

> **教材化导言**：计算机网络研究「如何让两台素不相识的机器可靠地交换信息」。其核心方法论是**分层 (Layering)**：把从物理信号到网页渲染的复杂问题，拆解为职责单一、接口清晰的若干层，每层只依赖下层提供的服务、只向上层暴露契约。理解网络的关键，是理解**封装与分用**这条贯穿全栈的主线，以及每层为上层「抵消」了哪些下层的不可靠性。前置知识：字节序、位运算与基本概率统计。

<KnowledgeCard type="info" title="体系化标准">

本模块以 **《计算机网络：自顶向下方法》**、**Stanford CS144** 与 **RFC 系列** 为标准参照，强调「协议即状态机」的工程观：任何协议的报文格式、状态转移与超时规则都可以被精确描述与形式化验算。学习目标是从「一次 HTTP 请求的完整生命周期」出发，逐层向下剥离封装，直至比特流。

</KnowledgeCard>

---

## 核心维度 (Core Dimensions)

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Network class="solknow-icon" /> 维度 I：物理层与链路层</h3>
    <p>建立 OSI 七层与 TCP/IP 四层的对照直觉，掌握从比特到帧的完整链路：信号编码、信道容量与介质访问控制。</p>
    <ul>
      <li><a href="./physical-layer">物理层 (Physical Layer)</a></li>
      <li><a href="./data-link-layer">数据链路层</a></li>
      <li>OSI 七层 vs TCP/IP 四层</li>
      <li>封装 (Encapsulation) 与分用 (Demultiplexing)</li>
      <li>奈奎斯特准则与香农容量、编码与调制</li>
      <li>成帧、CRC 差错检测、CSMA/CD 与以太网交换机</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Compass class="solknow-icon" /> 维度 II：网络层与路由</h3>
    <p>以 IPv4 编址与 CIDR 为基础，理解分组如何被逐跳转发并最终抵达目的地。</p>
    <ul>
      <li><a href="./network-layer">网络层</a></li>
      <li>IPv4 编址、子网掩码与 CIDR</li>
      <li>ARP / ICMP / NAT</li>
      <li>路由算法：RIP / OSPF / BGP</li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Waypoints class="solknow-icon" /> 维度 III：传输层与可靠传输</h3>
    <p>在不可靠的 IP 之上构造进程到进程的可靠字节流，并实现拥塞控制。</p>
    <ul>
      <li><a href="./transport-layer">传输层 (Transport Layer)</a></li>
      <li>端口、多路复用/分用、UDP 与 TCP</li>
      <li>三次握手、滑动窗口与拥塞控制</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Globe class="solknow-icon" /> 维度 IV：应用层与 Socket</h3>
    <p>从域名解析到安全传输，理解用户可见的网络服务如何被协议编排出来。</p>
    <ul>
      <li><a href="./application-layer">应用层与 Socket</a></li>
      <li>DNS 域名解析</li>
      <li>HTTP / HTTPS 与 TLS 握手</li>
      <li>SMTP / FTP 与 Socket 编程接口</li>
    </ul>
  </div>
</div>

---

## 分层模型对照 (Layering)

| OSI 七层 | TCP/IP 四层 | 典型协议 | 关键职责 |
|----------|-------------|----------|----------|
| 应用层 / 表示层 / 会话层 | 应用层 | HTTP、DNS、SMTP | 为用户进程提供网络服务 |
| 传输层 | 传输层 | TCP、UDP | 进程到进程的端到端通信 |
| 网络层 | 网际层 | IP、ICMP、ARP | 主机到主机的分组转发 |
| 数据链路层 / 物理层 | 网络接口层 | Ethernet、Wi-Fi | 相邻节点间的成帧与比特传输 |

**封装 (Encapsulation)**：数据自上而下逐层加上首部——应用数据 → `TCP 段` → `IP 分组` → `以太网帧` → 比特流。接收方逆序解封装并**分用**到正确的上层协议与进程。

---

## 各维度深度导读 (Dimension Deep Dive)

<KnowledgeCard type="tip" title="维度 I：链路层只服务「一跳」">

链路层的职责范围**仅限相邻两个节点之间**。它负责把网络层交来的分组切成**帧 (Frame)**，加上前导码与 CRC 校验；在共享介质上用 **CSMA/CD**（以太网）或 **CSMA/CA**（Wi-Fi）协调谁先发言。**交换机 (Switch)** 工作在链路层，依据 MAC 地址表转发帧，把冲突域切分成更多小域。

</KnowledgeCard>

<KnowledgeCard type="success" title="维度 II：网络层负责「全局寻址与选路」">

网络层用 **逻辑地址（IP）** 而非物理地址标识主机，使分组能够跨越任意多个异构网络。**子网掩码** 与 **CIDR** 定义了「同一网段」的判定规则；**ARP** 把 IP 解析为 MAC；**NAT** 让私有地址共享一个公网地址。路由分为 **自治系统内部（RIP、OSPF）** 与 **系统之间（BGP）** 两个层次。

</KnowledgeCard>

<KnowledgeCard type="warning" title="维度 III：传输层是「不可靠之上的可靠」">

IP 只保证「尽力而为」：可能丢失、乱序、重复、损坏。传输层（尤其是 TCP）用**序号、累积确认、超时重传与滑动窗口**把这些不确定性抵消掉，向上提供可靠的、有序的字节流。这一维度的完整推导见 **[传输层](./transport-layer)** 专页。

</KnowledgeCard>

<KnowledgeCard type="info" title="维度 IV：应用层是「协议的编排艺术」">

应用层直接面向用户需求。**DNS** 完成名字到地址的映射；**HTTP** 定义了无状态的请求/响应语义；**TLS** 在其下注入机密性与完整性；**SMTP/FTP** 承担邮件与文件传输。所有应用层协议最终都通过操作系统的 **Socket 接口** 与传输层交互。

</KnowledgeCard>

---

## 核心协议速览 (Protocol Cheat Sheet)

| 层次 | 协议 | 传输方式 | 端口 | 一句话职责 |
|------|------|----------|------|-----------|
| 应用 | HTTP | TCP | 80 | 超文本请求/响应 |
| 应用 | HTTPS | TCP | 443 | HTTP over TLS |
| 应用 | DNS | UDP/TCP | 53 | 域名 ↔ IP 解析 |
| 应用 | SMTP | TCP | 25 | 邮件发送 |
| 传输 | TCP | — | — | 可靠、有序、拥塞控制 |
| 传输 | UDP | — | — | 无连接、低开销 |
| 网络 | IP | — | — | 分组寻址与转发 |
| 网络 | ICMP | — | — | 差错与控制报文（ping） |
| 网络 | ARP | — | — | IP → MAC 解析 |

---

## 常用诊断命令 (Diagnostics)

```bash
ip addr show              # 查看本机接口与 IP 地址
ip route                  # 查看路由表
ping -c 4 example.com     # 用 ICMP 测试连通性与往返延迟
traceroute example.com    # 逐跳查看路径
dig example.com           # 查询 DNS 记录
ss -tunlp                 # 查看监听中的 TCP/UDP 端口
curl -v https://example.com   # 观察 HTTP 与 TLS 握手细节
```

> **工程习惯**：遇到「网络不通」，按 **物理连接 → 链路 → IP 连通 → 端口可达 → 应用响应** 的顺序自底向上排查，避免盲目猜测。

---

## 一次 HTTP 请求的生命周期 (Life of a Request)

从在浏览器输入 `https://example.com` 到看到页面，至少经历以下阶段；每一阶段都对应一个可独立定位的知识点：

1. **DNS 解析**：`example.com` → IP。先查本地缓存与 `/etc/hosts`，再向递归解析器发起查询，可能经历根 → 顶级域 → 权威服务器的迭代过程。
2. **TCP 三次握手**：与目标 IP、443 端口建立连接（详见[传输层](./transport-layer)）。
3. **TLS 握手**：协商密码套件、验证服务器证书、生成会话密钥（机密性 + 完整性 + 身份认证）。
4. **HTTP 请求/响应**：发送 `GET /`，服务器返回状态码与资源；可能触发重定向与缓存校验。
5. **渲染**：浏览器解析 HTML，按需并发请求 CSS/JS/图片，构建 DOM 与渲染树。

每一层都可用「抓包 + 计时」定位延迟来源：DNS 慢？握手慢？首字节慢？还是资源下载慢？

---

## 核心命题与不变量 (Core Propositions)

1. **分层不变量**：每一层只使用下层提供的服务，不得跨层依赖下层的实现细节。
2. **端到端原则 (End-to-End Argument)**：可靠性、加密等关键功能应尽量放在通信两端实现，而非依赖网络中间设备。
3. **封装完备性**：接收方必须能仅凭首部信息完成正确分用，这是协议可扩展性的前提。
4. **尽力而为 (Best-Effort)**：IP 不承诺送达、不承诺顺序、不承诺不重复——所有“可靠”都由上层协议额外构建。
5. **拥塞的自适应**：发送速率必须由网络反馈（丢包/时延）动态调节，否则将引发拥塞崩溃 (Congestion Collapse)。

---

## 常见认知误区 (Common Pitfalls)

| 误区 | 真相 |
|------|------|
| 「有了 IP 地址就能通信」 | 还需 MAC 解析、路由可达、端口开放、防火墙放行 |
| 「MAC 地址全球唯一所以能直接寻址」 | MAC 只在同一链路层网段内有效，跨网段必须依赖 IP 路由 |
| 「HTTPS 就是 HTTP 加了加密」 | 它还提供服务器身份认证与消息完整性校验，三者缺一不可 |
| 「UDP 不可靠所以没用」 | DNS、实时音视频、QUIC 底层都基于 UDP 并自行构建可靠性 |
| 「抓包看到的内容就是明文」 | HTTPS/QUIC 的载荷加密，抓包只见密文与元数据 |

---

## 自测清单 (Self-Check)

- [ ] 能否画出一条数据从应用到网卡的完整封装路径，并标注每层的首部？
- [ ] 给定带宽与信噪比，能否用奈奎斯特与香农公式求信道极限速率并说明哪个约束生效？
- [ ] 给定 `192.168.1.130/26`，能否算出网络地址、广播地址与可用主机范围？
- [ ] ARP 的作用是什么？它跨越路由器工作吗？
- [ ] TCP 三次握手为什么不能是两次？TIME_WAIT 存在的意义是什么？
- [ ] 慢启动与拥塞避免在曲线形状上有何本质区别？
- [ ] TLS 握手如何同时实现机密性、完整性与身份认证？

---

## 学习范式 (Pedagogy)

1. **抓包实证**：用 Wireshark/tcpdump 观察真实流量，把抽象的报文结构落到字节上。
2. **自顶向下**：先理解应用层协议的行为，再逐层追问其依赖的传输与网络机制。
3. **状态机思维**：把每个协议视为一组状态与转移（如 TCP 的十一种状态），拒绝凭记忆背诵。
4. **量化分析**：用 RTT、带宽时延积、吞吐率等指标解释与预测网络行为。

<div class="solknow-center">
  <a class="VPButton big brand" href="./transport-layer">开始学习</a>
</div>

---

## 推荐教材 (References)

| 方向 | 经典教材 / 课程 |
|------|-----------------|
| 综合 | 《计算机网络：自顶向下方法》、CS144 |
| 系统实现 | 《UNIX 网络编程》(UNP)、《TCP/IP 详解》(卷 1) |
| 深入内核 | 《Linux 高性能网络编程》 |
| 标准文档 | RFC 791 (IP)、RFC 793 (TCP)、RFC 5681 (拥塞控制) |
| 实践工具 | Wireshark、tcpdump、netcat、iperf3 |
