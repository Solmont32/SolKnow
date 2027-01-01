---
title: 云计算与虚拟化 (Cloud & Virtualization)
description: 从 Hypervisor 与硬件辅助虚拟化，到容器命名空间、镜像分层与 Kubernetes 编排的资源抽象导览
---

# 云计算与虚拟化：资源抽象的三次跃迁

> **教材化导言**：云计算并不是凭空出现的新学科，它是操作系统「虚拟化 CPU、内存与外设」的思想在**机器粒度**上的放大：Hypervisor 让一台物理机跑出多台「假」机器，容器让同一个内核跑出多个「假」操作系统，而 Kubernetes 让一整个集群跑出一台「假」单机。理解本模块的关键，是沿着 **虚拟化原语 → 隔离与资源控制 → 编排与调度** 这条主线，始终追问两件事：这一步「用什么机制模拟了什么资源」，以及「为此付出了多少开销」。前置知识：操作系统中的特权级与模式切换、虚拟内存与页表、进程与系统调用、以及计算机网络的分层与路由基础。

<KnowledgeCard type="info" title="体系化标准">

本模块以 **Popek–Goldberg 可虚拟化定理 (1974)**、**OSTEP 虚拟化章节**、**Intel SDM Vol.3 第 23/25/28 章（VMX、VMCS、EPT）**、**OCI Image / Runtime Specification** 与 **Kubernetes 官方概念文档** 为参照，强调「机制 + 代价」的工程观：任何虚拟化能力都可以被拆解为**特权切换点 (trap / VM Exit)**、**地址翻译层 (GVA → GPA → HPA)** 与**调度策略 (谁在何时拿到哪颗核)** 三要素。学习目标是能对一次线上性能问题给出定量归因——这是一次 VM Exit 过多？一次 EPT 缺页风暴？还是镜像层数过多导致的冷启动？

</KnowledgeCard>

---

## 核心维度 (Core Dimensions)

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Box class="solknow-icon" /> 维度 I：虚拟化原理</h3>
    <p>还原 Hypervisor 如何用陷入-模拟、硬件辅助（VT-x / EPT）与 virtio 把一台物理机切分成多台虚拟机，并量化每一次切分的开销。</p>
    <ul>
      <li><a href="./virtualization">虚拟化原理 (Virtualization)</a></li>
      <li>Popek–Goldberg 三条件与特权级环</li>
      <li>Type 1 / Type 2 Hypervisor 与半虚拟化</li>
      <li>CPU、内存、I/O 三类资源的虚拟化路径</li>
      <li>namespaces / cgroups 与 VM 的隔离对比</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><Layers class="solknow-icon" /> 维度 II：容器与编排</h3>
    <p>理解 OCI 镜像分层、runc 运行时与 Kubernetes 控制器如何拼出一套「声明式」的算力交付体系。</p>
    <ul>
      <li><a href="./containers-and-orchestration">容器与编排 (Containers &amp; Orchestration)</a></li>
      <li>OCI 镜像、Dockerfile 与构建缓存</li>
      <li>runc / containerd / dockerd 与 CRI</li>
      <li>Pod、Deployment、Service、Ingress</li>
      <li>调度、探针、HPA 与滚动更新</li>
    </ul>
  </div>
</div>

<div class="solknow-grid">
  <div class="solknow-col">
    <h3><Shapes class="solknow-icon" /> 维度 III：云服务模型</h3>
    <p>从「租一台机器」到「租一次函数调用」：抽象层级每升高一层，用户让渡的控制权与承担的责任就少一分。</p>
    <ul>
      <li><a href="./service-models-and-deployment">云服务模型与部署实践 (Service Models &amp; Deployment)</a></li>
      <li>IaaS：虚拟机、块存储与虚拟网络</li>
      <li>PaaS：以应用运行时与中间件为交付边界</li>
      <li>SaaS / FaaS：从租资源到租调用</li>
      <li>责任共担模型 (Shared Responsibility)</li>
      <li>部署管线、发布策略与部署成功跟踪</li>
    </ul>
  </div>
  <div class="solknow-col">
    <h3><GitMerge class="solknow-icon" /> 维度 IV：与操作系统、分布式板块的衔接</h3>
    <p>虚拟化是操作系统机制的直接继承者；而控制平面本身就是分布式系统的一个实例。</p>
    <ul>
      <li><a href="../os/index">操作系统原理</a>：特权级、页表与中断是虚拟化的地基</li>
      <li><a href="../os/memory-management">内存管理</a>：EPT 与影子页表本质是「页表的页表」</li>
      <li><a href="../os/file-systems">文件系统原理</a>：OverlayFS 与镜像分层依赖目录抽象</li>
      <li>分布式板块：副本、共识与故障模型支撑控制平面的高可用</li>
    </ul>
  </div>
</div>

---

## 三次跃迁：资源抽象演进史 (Three Leaps)

| 阶段 | 抽象单位 | 隔离边界 | 代表技术 | 启动粒度 |
|------|----------|----------|----------|----------|
| 进程虚拟化 | 进程 | 同一内核、同一地址空间 | 时间片调度、虚拟内存 | 毫秒级 |
| 机器虚拟化 | 虚拟机 (VM) | Hypervisor + 独立 Guest 内核 | KVM、ESXi、Hyper-V | 秒级 |
| 容器化 | 容器 / 镜像 | namespaces + cgroups + seccomp | Docker、containerd | 百毫秒级 |
| 集群编排 | Pod / Service | 控制平面 + 节点代理 | Kubernetes、Nomad | 声明式、秒~分钟 |

**规律**：抽象粒度越粗，隔离越硬、开销越大；抽象粒度越细，密度越高、共享越多。所谓「云原生架构」，本质上是在**密度**与**隔离**之间按业务等级做出组合选择。

---

## 各维度深度导读 (Dimension Deep Dive)

<KnowledgeCard type="success" title="维度 I：虚拟化的本质是「把敏感操作变成可拦截的事件」">

经典 x86 并不「可虚拟化」：`popf`、`sidt` 等指令在低特权级下要么直接陷入、要么**静默失败**。于是历史给出了三条路线——**二进制翻译**（早期 VMware 动态改写代码）、**半虚拟化**（Xen 修改 Guest 内核主动发 hypercall）、**硬件辅助**（Intel VT-x / AMD-V 提供 VMCS / VMCB 与 root/non-root 双模式）。理解这一点，就能理解为什么 VM Exit 是虚拟机性能的头号杀手。完整推导见 **[虚拟化原理](./virtualization)** 专页。

</KnowledgeCard>

<KnowledgeCard type="tip" title="维度 II：容器不是「小虚拟机」，而是「被约束的进程」">

容器共享宿主机内核：它用 **namespaces** 让进程看不见别人的 PID、网卡与挂载点，用 **cgroups** 把 CPU、内存、IO 的用量关进笼子，用 **seccomp-bpf** 削减系统调用面，用 **OverlayFS** 把只读镜像层与可写层叠加成一致的文件视图。镜像由 **内容寻址 (content-addressable) 的层**构成，因此可以共享与去重；也正因共享内核，容器的隔离边界比 VM 薄。完整推导见 **[容器与编排](./containers-and-orchestration)** 专页。

</KnowledgeCard>

<KnowledgeCard type="warning" title="维度 III：云服务模型的分界线是「谁负责什么」">

选择 IaaS / PaaS / SaaS 并非技术先进性问题，而是**责任边界**问题：IaaS 下你要自己打内核补丁、配置扩缩容；PaaS 下你交出了操作系统与运行时，换来免运维；FaaS 下你连常驻进程都没有，只按请求付费。抽象层级越高，**弹性与密度**越强，**可定制性与可移植性**越弱。发布环节同理：滚动、蓝绿、金丝雀只是**风险暴露面**的三种定价方式，而「部署成功」必须由健康探针、指标对比、日志聚类与 SLO 预算四层证据链**程序化判定**。完整推导见 **[云服务模型与部署实践](./service-models-and-deployment)** 专页。

</KnowledgeCard>

<KnowledgeCard type="info" title="维度 IV：控制平面是分布式系统的应用实例">

Kubernetes 的 etcd 是 Raft 共识的典型实现，控制器把「期望状态」与「实际状态」的差量收敛成控制循环（reconcile loop）——这与你熟悉的事务、一致性、故障模型完全同构。因此本板块天然向下衔接[操作系统原理](../os/index)，向分布式方向延伸出共识、调度与容错的话题。

</KnowledgeCard>

---

## 核心命题与不变量 (Core Propositions)

1. **可虚拟化不变量**：敏感指令集合必须被子集化于可陷入指令；否则必须靠翻译或半虚拟化「补丁」。
2. **隔离边界不变量**：虚拟机共享的是硬件；容器共享的是内核。共享层级决定了攻击面的大小与开销的量级。
3. **地址翻译不变量**：Guest 始终只见 GVA；GPA → HPA 的映射只由 Hypervisor 掌控，这是内存安全隔离的根基。
4. **声明式收敛不变量**：编排系统的状态由「期望状态 + 控制器循环」定义，而不是由一次性命令定义。
5. **资源可计提不变量**：凡是参与调度与计费的资源（CPU、内存、连接数），都必须有可观测的 requests / limits 约束。

---

## 常见认知误区 (Common Pitfalls)

| 误区 | 真相 |
|------|------|
| 「容器就是轻量的虚拟机」 | 容器共享内核，隔离依赖命名空间与安全策略，边界弱于 VM |
| 「虚拟机性能损失主要在 CPU 指令」 | 现实瓶颈常是 VM Exit 频次、EPT 缺页与虚拟 I/O 路径 |
| 「CPU 超卖越多，集群越省钱」 | 超卖引发就绪延迟上升（steal time / throttling），P99 恶化可能得不偿失 |
| 「镜像层数越少构建越快」 | 影响冷启动的是**层总量**与拉取并行度，影响构建的是**层缓存命中** |
| 「配置了 limits 就不会 OOM」 | limits 是硬上限，超过 memory limit 会被内核 OOM Killer 直接杀进程 |

---

## 自测清单 (Self-Check)

- [ ] 能否完整陈述 Popek–Goldberg 三条件，并解释为何经典 x86 不满足它们？
- [ ] 影子页表与 EPT 的差异是什么？为什么 EPT 缺页会触发 VM Exit？
- [ ] 在线迁移的迭代预拷贝何时收敛？停机时间由什么决定？
- [ ] namespaces 与 cgroups 各负责「看得见」还是「用多少」？
- [ ] 容器镜像的 digest 是如何计算出来的？为什么分层能加速分发？
- [ ] 一个 Deployment 发布后 Pod 处于 `Pending`，你会按什么顺序排查？
- [ ] IaaS / PaaS / FaaS 下「给内核打补丁」「升级依赖 CVE」分别归谁负责？哪项责任任何模型下都不可转嫁？
- [ ] 滚动、蓝绿、金丝雀各用什么换回滚速度？金丝雀的样本量由什么决定？
- [ ] 「部署成功」的四层证据链是什么？为什么进程活着不等于部署成功？

---

## 关键机制速览 (Mechanism Cheat Sheet)

### 虚拟机 vs 容器对比

| 维度 | 虚拟机 (VM) | 容器 (Container) |
|------|-------------|------------------|
| 隔离对象 | 硬件资源 | 内核之上的进程视图 |
| 内核 | 每个 Guest 独立内核 | 共享宿主机内核 |
| 启动时间 | 秒级（10 s 量级） | 百毫秒级 |
| 镜像大小 | GB 量级 | 十~百 MB 量级 |
| 密度（单机） | 数十台 | 数百~上千个 |
| 隔离级别 | 硬件辅助、强 | 命名空间 + 策略，较弱 |
| 安全边界 | 强，适合多租户 | 需配合 seccomp、非 root、运行时沙箱 |

### 云服务模型职责边界

| 模型 | 用户负责 | 供应商负责 | 计费粒度 |
|------|----------|------------|----------|
| IaaS | 系统、运行时、应用、数据 | 物理机、虚拟化、网络 | 资源时长 |
| PaaS | 应用代码与数据 | 运行时、中间件、扩缩容 | 实例时长 |
| Serverless / FaaS | 函数与事件绑定 | 伸缩、并发、基础设施 | 调用次数 × 时长 |
| SaaS | 仅配置与数据 | 全部技术栈 | 席位 / 订阅 |

### 一次容器启动的关键路径

```text
docker run -> dockerd/containerd 解析 OCI 镜像
   └─► 拉取缺失的 layer（按 digest 校验、并行下载）
        └─► 挂载 OverlayFS（lowerdir=只读层, upperdir=可写层）
             └─► runc 调用 clone(CLONE_NEW*) 创建命名空间
                  └─► 设置 cgroup v2 限额、seccomp 过滤器
                       └─► pivot_root 切换根文件系统 -> execve 应用
```

---

## 观察工具箱 (Observability)

```bash
lsns                         # 列出当前可见的所有命名空间
ls -l /proc/self/ns/         # 查看某进程的命名空间 fd（pid/mnt/net/uts/ipc/user/cgroup）
cat /sys/fs/cgroup/cgroup.controllers   # 查看 cgroup v2 可用的控制器
systemd-cgtop                # 按 cgroup 观察 CPU/内存占用
dmesg | grep -i -E 'kvm|vmx|svm'        # 检查硬件虚拟化是否启用
lscpu | grep -i virtualization          # 查看虚拟化能力与当前是否为 Guest
docker image inspect <img> --format '{{.RootFS.Layers}}'   # 查看镜像分层
kubectl get pods -o wide -w  # 观察 Pod 调度与状态迁移
kubectl describe pod <name>  # 查看事件、探针失败原因与调度信息
```

> **工程习惯**：排障时先判断问题属于「调度层（是否 Placement 失败）」「运行时层（镜像拉取、容器创建）」还是「应用层（探针、资源限制）」，三层对应完全不同的命令与指标。

---

## 学习路径 (Learning Path)

1. **虚拟化原理**：先建立「特权级 → 敏感指令 → 陷入-模拟 → 硬件辅助」的推导链，再用 EPT 与 virtio 理解内存与 I/O 虚拟化，最后用 namespaces / cgroups 认识容器隔离的机制底座。
2. **容器与编排**：从 OCI 镜像与 Dockerfile 入手，理解分层缓存与写时复制；再沿 runc → containerd → kubelet 的运行时栈上行；最后进入 Kubernetes 的对象模型、调度器与自动扩缩。
3. **云服务模型与部署实践**：沿「责任共担 → 服务模型选型 → 部署管线 → 发布策略 → 部署成功跟踪」主线，把前两步的机制知识落到「一次可追溯、可回滚、可判定成功的发布」上。
4. **实践对齐**：在本地用 `unshare` 与 cgroup v2 手工搭建一个「最小容器」，再对照 `docker run` 与 `kubectl apply` 观察每一步究竟发生了什么。
5. **回环巩固**：回到[操作系统原理](../os/index)复习页表、中断与文件系统，会发现自己对「内核」的理解被这套技术彻底刷新。

<div class="solknow-center">
  <a class="VPButton big brand" href="./virtualization">开始学习</a>
</div>

---

## 推荐教材 (References)

| 方向 | 经典教材 / 课程 / 规范 |
|------|------------------------|
| 虚拟化总论 | OSTEP《虚拟化》章节、MIT 6.S081 与《深入理解计算机系统》(CSAPP) |
| 硬件辅助虚拟化 | Intel SDM Vol.3 第 23/25/28 章、AMD APM Vol.2 第 15 章 |
| 系统虚拟化 | 《系统虚拟化：原理与实现》、KVM/QEMU 源码阅读 |
| 容器原理 | 《Container Security》、Linux `namespaces(7)` / `cgroups(7)` 手册 |
| 云原生编排 | 《Kubernetes 权威指南》、《Kubernetes 源码剖析》、官方文档 Concepts 部分 |
| 部署与 SRE | 《SRE：Google 运维解密》、《Accelerate》、DORA 状态报告 |
| 实践工具 | Docker、containerd、k3s、kind、kubectx/kubens |
