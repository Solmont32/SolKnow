---
title: 容器与编排 (Containers & Orchestration)
description: 从 OCI 镜像分层、Dockerfile 缓存、运行时栈与容器网络存储，到 Kubernetes 调度、探针、HPA 与滚动更新的教材化解析
---

# 容器与编排：从 OCI 镜像分层到 Kubernetes 声明式调谐

> **教材化导言**：容器不是「小的虚拟机」，而是被 namespaces、cgroups 与 seccomp 约束起来的普通进程；编排系统也不是「批量执行 docker run 的脚本」，而是一组把**期望状态**不断收敛到**实际状态**的控制循环。本页沿三条线索展开：**镜像与运行时**（OCI 规范、UnionFS 分层、`dockerd → containerd → runc`）、**集群对象与调度**（Pod、Deployment、Service、调度框架、QoS）、**运行期治理**（探针、HPA、滚动更新、服务网格）。学习目标：① 能推导镜像分层与构建缓存的失效边界；② 能画出 Pod 创建与 Service 转发的完整链路；③ 能定量完成容量估算、HPA 副本数与滚动更新边界计算。前置知识：[虚拟化原理](/docs/cs/cloud/virtualization)中的 namespaces/cgroups 与 OverlayFS，[操作系统原理](/docs/cs/os/index)中的进程与文件系统，以及[一致性与共识](/docs/cs/distributed/consistency-and-consensus)中关于副本与一致性的基本概念。

<KnowledgeCard type="info" title="核心定义">

**容器 (Container)**：一个（或一组）被**命名空间**限制了视图、被 **cgroups** 限制了资源、被 **seccomp／能力集**削减了系统调用面的进程，外加一层可写根文件系统与若干只读镜像层。

**镜像 (Image)**：按 **OCI Image Specification** 打包的内容寻址产物，由三部分组成：**Manifest**（指向 config 描述符与一组 layer 描述符，含 `mediaType`/`digest`/`size`）、**Config**（`Env`、`Cmd`、`Entrypoint`、`User`、`rootfs.diff_ids`、构建 `history`）、**Layers**（每个层是一个通常经 gzip/zstd 压缩的 tar 归档，以 `sha256` 命名）。

**两个不变量**：

- **内容寻址不变量**：`digest = sha256(内容)`，同一 digest 对应的字节严格不可变。`diffID` 是**未压缩** tar 的哈希，`digest` 是**压缩后** blob 的哈希，二者描述同一层但数值不同。
- **写时复制不变量**：镜像层全部**只读**；容器启动后的任何写操作都落入最上层**可写层**，不存在对下层内容的就地修改。

```text
构建期：Dockerfile / buildx             运行期：kubelet ─CRI─► containerd ─► shim ─► runc
   │ 产出                                              （OCI Runtime Spec: config.json + rootfs）
   ▼
Manifest ─┬─► config.json（Env / Cmd / User / diff_ids / history）
          └─► layers[]：sha256:a base（可共享）/ sha256:b 依赖 / sha256:c 应用
runc：clone(CLONE_NEW*) → cgroup → seccomp → pivot_root → execve（容器内 PID 1）
```

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 镜像分层、UnionFS 与写时复制

镜像分层把「不常变的内容」与「常变的内容」解耦，同时换来**分发去重**与**构建缓存**两项收益：基础层（发行版 rootfs、CA 证书）几乎不变、所有镜像共享；依赖层（语言运行时、`node_modules`）随依赖清单变化；应用层（业务代码）体积小、变化最频繁。

**OverlayFS 叠加方式**：运行时把各镜像层按顺序作为 `lowerdir`（多个只读目录，越靠后越「新」），再建空的 `upperdir`（可写层）与 `workdir`，合并挂载为 `merged` 视图：

```text
merged 视图：/app/server ← 应用层(只读)   /usr/lib/libfoo.so ← 依赖层(只读)
             /etc/config.yml ← 首次写入：整文件 copy-up 到 upperdir 再改
             .wh.deleted.txt ← whiteout 白障：屏蔽下层同名文件，实现删除语义
```

**写时复制 (Copy-on-Write)** 规则：读命中下层直接读；写下层已有文件时先把该文件**整文件复制**到 `upperdir` 再修改（**copy-up**）；删除下层文件则写入 whiteout 标记。推论：① 改写 2 GB 文件中的 1 个字节也要付出整文件 copy-up 的写放大，数据库类负载必须把数据目录放到 volume；② 可写层随容器生命周期消亡，`docker commit` 不是可复现的构建方式；③ 层数越多，`lowerdir` 参数越长、查找越深，冷启动越慢——理想是「依赖合并一层 + 应用一层」。

### 1.2 Dockerfile 指令、层缓存与最佳实践

`RUN`、`COPY`、`ADD` 产生新文件层；`FROM`、`WORKDIR`、`ENV`、`ARG`、`EXPOSE`、`USER`、`ENTRYPOINT`、`CMD`、`LABEL` 只修改镜像 config 元数据，但同样参与缓存键。**缓存失效规则**：

1. 缓存键 = 指令字符串（`ARG` 替换为实际值后）+ 父层 ID；`RUN` 的命令字符串一变即失效。
2. `COPY`/`ADD` 的缓存键还包含源文件**内容与元数据**哈希，被复制文件改动一个字节（或权限），该层及其后所有层全部失效。
3. 因此顺序原则是**变化频率越低越靠前**：先复制依赖清单并安装依赖，再复制经常变动的源码。

| 最佳实践 | 理由 |
|----------|------|
| 多阶段构建（`FROM builder AS build` → `COPY --from=build`） | 最终镜像只保留运行时产物，剥离编译器与源码，减小体积与攻击面 |
| `.dockerignore` 排除 `.git`、`node_modules`、`dist` | 缩小 build context，避免无关文件变化打穿 `COPY . .` 的缓存 |
| 最小基础镜像（distroless、`alpine`、`scratch`），并固定版本或 digest | 少一个包少一批 CVE，拉取更快；避免 `latest` 漂移 |
| `USER 10001:10001` + `COPY --chown=10001:10001` | 容器内 root 被逃逸利用代价极大；`--chown` 省掉额外的 `RUN chown` 层 |
| `ENTRYPOINT ["/app/server"]`（exec 形式） | shell 形式会让 PID 1 变成 shell，收不到 `SIGTERM`，优雅停机失效；需要时用 `tini`/`--init` 回收僵尸 |
| 同一 `RUN` 内 `apt-get update && apt-get install && rm -rf /var/lib/apt/lists/*`；构建缓存用 `RUN --mount=type=cache` | 分开写会在中间层残留索引；缓存挂载不进入最终层，重复构建免于重新下载 |

**可重现构建 (Reproducible Build)**：相同 Dockerfile、相同上下文与相同构建器应产出**相同的镜像 digest**。要点：所有输入外置且可锁定（基础镜像 digest、包 lock 文件）、清理时间戳类噪声（`SOURCE_DATE_EPOCH`）、绝不把密钥写入 `ARG`/`ENV`（用 `--secret` 挂载构建期密钥）、用 BuildKit 的 provenance 与 SBOM 记录构建来源。

### 1.3 容器运行时栈：dockerd → containerd → runc

| 组件 | 关键职责 |
|------|----------|
| `dockerd` | Docker API、镜像构建与缓存、网络/卷管理、内置 DNS；容器与镜像生命周期委托给 containerd |
| `containerd` | 镜像拉取/推送、内容存储、快照器（overlayfs/native）、CNI 调用、**CRI 插件** |
| `containerd-shim-runc-v2` | 每容器一个垫片：托管 stdio 与退出状态、回收僵尸、containerd 重启后容器仍存活 |
| `runc` | 按 **OCI Runtime Spec** 读取 bundle，`clone` 创建命名空间、配 cgroup、`pivot_root`、装 seccomp，`execve` 后退出 |

**OCI Runtime Spec** 规定标准 bundle：`config.json`（process、root、mounts、linux.namespaces、resources、seccomp）+ rootfs；生命周期 `create → start → kill → delete`（另有 `state`）。runc、crun、runsc、kata 只要实现该接口即可互换。**CRI (Container Runtime Interface)** 是 kubelet 与运行时之间的 gRPC 契约：`RuntimeService`（`RunPodSandbox`、`CreateContainer`、`StartContainer`、`StopContainer`、`UpdateContainerResources`、`Status`）与 `ImageService`（`PullImage`、`ListImages`）。其中 `PodSandbox` 对应 **pause 容器**：它持有 Pod 的 network/UTS/IPC 命名空间，业务容器加入其中以共享网络栈。`dockershim` 已被移除，节点排障用 `crictl` 而非 `docker`。

### 1.4 容器网络：从 veth 到 kube-proxy

**单机 bridge 模式（Docker 默认）**：容器各有独立 network namespace；宿主上创建一对 **veth pair**（虚拟网线），一端在容器内作 `eth0`，另一端挂到网桥 `docker0`；出网在宿主做 **MASQUERADE (SNAT)**；发布端口 `-p 8080:80` 靠 **iptables DNAT**：包在 `nat` 表 `PREROUTING` 被送入 `DOCKER` 链，DNAT 成 `容器IP:80`，回程由 conntrack 反向转换。

| 网络模式 | 隔离性 | 性能 | 用途 |
|----------|--------|------|------|
| `bridge` | 独立 netns + NAT | veth/NAT 开销 | 单机默认 |
| `host` | 共享宿主 netns，直接占端口 | 接近原生 | 高性能或需绑宿主端口的组件 |
| `none` | 只有 `lo` | — | 完全离线、自带网络逻辑 |
| `overlay` (VXLAN) | 跨主机二层互通，UDP 4789 封装 | 封装开销，受 MTU 约束 | 跨节点 Pod 网络 |

Kubernetes 网络模型要求每个 Pod 有集群内唯一 IP、Pod 间可直通无需 NAT，由 CNI 插件实现（Flannel 用 VXLAN/host-gw，Calico 用 BGP/IPIP，Cilium 用 eBPF）。**Service 的转发链**中，ClusterIP 是**虚拟 IP**，没有任何网卡承载它，全靠节点上的 `kube-proxy` 写数据面规则完成 VIP → Pod IP 的转换：

```text
应用 → DNS 解析 my-svc.my-ns.svc.cluster.local → ClusterIP:80
   ▼ (进入节点协议栈 PREROUTING)
KUBE-SERVICES ─► KUBE-SVC-XXXX（每个 endpoint 一条概率规则）
                   ├─ 1/N ─► KUBE-SEP-A ─► DNAT 10.244.1.5:8080
                   └─ 1/N ─► KUBE-SEP-B ─► DNAT 10.244.2.7:8080
   ▼ conntrack 记住映射；EndpointSlice 变化时 kube-proxy 重写整组规则
```

- **iptables 模式**规则数随 Service/Endpoint 线性增长、更新需整体替换，大集群同步慢；**IPVS** 用哈希表且支持 `rr/wrr/lc` 等调度算法；**nftables** 是新默认；**eBPF (Cilium)** 可绕过 kube-proxy 在 socket 层做负载均衡。
- **Service 类型**：`ClusterIP`、`NodePort`、`LoadBalancer`、`ExternalName`；**Headless**（`clusterIP: None`）不做 VIP，DNS 直接返回 Pod IP 列表，是 StatefulSet 稳定标识的基础。**Ingress** 则是 L7 HTTP 路由规则（`host` + `path` → Service），由 ingress-controller（Nginx、Envoy Gateway、Traefik）实现并通常在此终止 TLS，流量不经过 ClusterIP 的 VIP 转换。

### 1.5 容器存储：volume 类型与 PV/PVC/StorageClass

| 存储方式 | 生命周期 | 说明 |
|----------|----------|------|
| `emptyDir` | Pod 级 | 容器重启保留、Pod 删除销毁；`medium: Memory` 时为 tmpfs（计入内存 limit） |
| `hostPath` | 节点级 | 挂宿主目录；Pod 漂移后数据不可见，生产慎用 |
| volume / bind mount | 宿主级 | Docker named volume 位于 `/var/lib/docker/volumes`；bind 直接映射宿主路径 |
| `tmpfs` | 内存 | 不落盘，适合临时缓存与密钥文件 |
| ConfigMap / Secret volume | Pod 级 | 以文件注入配置，kubelet 定期同步更新 |

**PV / PVC / StorageClass** 把「存储供给」与「消费」分离：**PV** 是集群级资源（容量、访问模式 `RWO/ROX/RWX/RWOP`、回收策略 `Retain/Delete`、`storageClassName`）；**PVC** 是命名空间级申请单，与 PV 一对一绑定，Pod 通过 `volumes` 引用；**StorageClass** 声明动态供给的 CSI `provisioner`、参数与 `volumeBindingMode`（`Immediate` 立即建卷；`WaitForFirstConsumer` 等 Pod 调度后再在对应可用区/节点建卷，避免拓扑不匹配导致 Pending）。**CSI** 是存储驱动的标准 gRPC 接口，把 provisioner/attacher 与 node 插件从主仓解耦。**StatefulSet** 用 `volumeClaimTemplates` 为每副本生成独立 PVC（`<模板名>-<Pod名>`），删除 STS 默认保留 PVC。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 Kubernetes 对象模型与调谐循环

| 对象 | 语义要点 |
|------|----------|
| **Pod** | 最小调度单元：容器共享网络/UTS/IPC 命名空间（由 pause 容器持有）与 volume，端口共享；资源不可原地修改（需重建） |
| **Deployment / ReplicaSet** | Deployment 声明 `replicas` + `strategy` 并拥有 ReplicaSet；ReplicaSet 按标签选择器把实际 Pod 数维持到目标值，通常不直接操作 |
| **StatefulSet** | 稳定网络标识 `<pod>.<headless-svc>`、按序启停、每副本独立 PVC |
| **DaemonSet** | 每节点恰好一个：CNI、日志采集、节点监控 |
| **Job / CronJob** | 批处理：`completions`、`parallelism`、`backoffLimit`；CronJob 的 `concurrencyPolicy` 取 `Allow/Forbid/Replace` |
| **Service / Ingress** | Service 做 L4 负载均衡与发现；Ingress 做 L7 HTTP 路由 |
| **ConfigMap / Secret** | 配置外置；Secret 默认仅 base64 编码，需 etcd 静态加密 + RBAC 才安全 |
| **Namespace** | 逻辑隔离与 `ResourceQuota`/`LimitRange` 边界；**不提供网络隔离**（需 NetworkPolicy） |

Kubernetes 的一切遵循**声明式收敛**：用户只写期望状态（`spec`），控制器把观测到的实际状态（`status`）推向期望：

```text
        Watch / List（Informer：本地缓存 + DeltaFIFO）
APIServer ────────────────────────────────────► Controller
   ▲                                              ▼ WorkQueue（去重 + 限速）→ reconcile(key)
   │                       比较 spec 与 status/子对象 → Create/Update/Delete
   └──── 写回 API（resourceVersion 乐观并发）◄──┘  失败 requeue 退避，成功等下次 Watch
```

**调谐循环三性质**：① **level-triggered**——每次对比当前状态而非依赖事件序列，丢事件也能自愈；② **幂等**——同一 `reconcile` 执行多次结果一致；③ **状态分离**——控制器只写 `status` 与子对象。对象间用 `ownerReferences` 级联回收，用 `finalizers` 在删除前清理；CRD + 自定义控制器即 Operator。控制平面状态存于 `etcd`，其高可用依赖 Raft 共识，这正是编排系统与[一致性与共识](/docs/cs/distributed/consistency-and-consensus)的衔接点。

### 2.2 调度流程：过滤 → 打分 → 绑定

kube-scheduler 监听 `spec.nodeName` 为空的 Pod，为其执行一个调度周期：

```text
待调度 Pod
 └─► Filter（预选过滤）── 排除不满足硬约束的节点
       └─► PostFilter ── 无可行节点时可尝试抢占低优先级 Pod
             └─► Score（优选打分）── 插件加权打分后选出最高分节点
                   └─► Reserve / Permit ──► Bind ── 写 Binding，kubelet Watch 到后启动
```

| 类别 | 关键插件与规则 |
|------|----------------|
| 过滤（硬约束） | `NodeResourcesFit`：Pod 的 `requests` 之和 ≤ 节点 `allocatable`（**只看 requests**）；`TaintsTolerations`；`NodeAffinity`；`PodTopologySpread`；`InterPodAffinity`；`VolumeBinding` |
| 打分（软偏好） | `NodeResourcesFit` 的 `LeastAllocated`（倾向分散）或 `MostAllocated`（倾向装箱）；`BalancedAllocation`；`ImageLocality`（节点已有镜像加分）；`InterPodAffinity`；`TopologySpread` |
| 典型 Pending 事件 | `0/5 nodes are available: 3 Insufficient cpu, 2 node(s) had untolerated taint {dedicated=gpu: NoSchedule}`、`unbound immediate PersistentVolumeClaims`、`exceeded quota` |

**亲和与反亲和**：`nodeSelector` 做键值等值匹配；`nodeAffinity` 支持 `In/NotIn/Exists/Gt/Lt` 与硬性/软性两种；`podAffinity`/`podAntiAffinity` 用 `topologyKey` 定义拓扑域（`kubernetes.io/hostname` 为节点域，`topology.kubernetes.io/zone` 为可用区域），例如反亲和实现「每节点最多一个副本」。**污点与容忍**：节点污点效果有 `NoSchedule`（不调度新 Pod）、`PreferNoSchedule`（尽量不调度）、`NoExecute`（不匹配容忍的已运行 Pod 被驱逐）；Pod 容忍的 `operator` 为 `Equal`/`Exists`，`tolerationSeconds` 决定 `NoExecute` 下可逗留时间。**抢占 (Preemption)**：高 `priority` Pod 无法调度时，调度器模拟驱逐某节点上的低优先级 Pod 腾出空间（尽量选牺牲最少、对 PDB 影响最小的节点）；抢占尽力而为，不保证成功。

**QoS 类别与资源约束**：

| QoS 类别 | 判定条件 | OOM 优先级 | 后果 |
|----------|----------|-----------|------|
| `Guaranteed` | 所有容器 CPU 与内存都设了 requests 且等于 limits | 最低（最后被杀） | 资源有保障，适合核心服务 |
| `Burstable` | 至少一个容器设了 requests/limits，但不满足 Guaranteed | 中等 | 最常见，超用时可被驱逐 |
| `BestEffort` | 都不设 requests 与 limits | 最高（最先被杀） | 无保障，仅适合可重试任务 |

CPU 是**可压缩资源**：超过 limit 只被 CFS 限流（`cpu.max`，表现为 `nr_throttled` 增长与延迟尖刺）；内存是**不可压缩资源**：超过 limit 直接被内核 OOM Killer 杀掉容器，Pod 显示 `OOMKilled`、退出码 `137`。`requests` 决定调度与 HPA 利用率的分母，`limits` 决定运行期上限。

### 2.3 探针语义差异

| 探针 | 回答的问题 | 失败后果 | 要点 |
|------|------------|----------|------|
| `startupProbe` | 应用是否**启动完成** | 超过 `failureThreshold × periodSeconds` 仍未成功 → 重启容器 | 成功前 liveness/readiness 不生效，保护慢启动 |
| `livenessProbe` | 进程是否**活着**（卡死/死锁） | 达阈值 → kubelet **重启容器** | 用轻量本地自检；**不要**检查外部依赖，否则下游抖动引发全体重启风暴 |
| `readinessProbe` | 是否能**接收流量** | 从 EndpointSlice 摘除（`Ready=False`），**不重启** | 可检查依赖与预热；恢复后自动重新接流 |

探针由**节点上的 kubelet** 发起，支持 `httpGet`（2xx/3xx 成功）、`tcpSocket`、`exec`（退出码 0）、`grpc`；节拍参数为 `initialDelaySeconds`、`periodSeconds`、`timeoutSeconds`、`failureThreshold`、`successThreshold`（liveness 必须为 1）。直接后果：liveness 过紧 + 启动慢 = 无限 `CrashLoopBackOff`（重启退避从 10s 指数增长到 5min 上限）；readiness 硬依赖同一外部服务时，依赖故障会演变为「全量摘流」，因此应对依赖做降级判定而非硬失败。

### 2.4 HPA：副本数公式与冷却窗口

HPA 控制器默认每 15s 对每个指标计算一次：

$$\text{desiredReplicas} = \left\lceil \text{currentReplicas} \times \frac{\text{currentMetricValue}}{\text{desiredMetricValue}} \right\rceil$$

CPU 利用率指标的分母是 **requests**：$\text{utilization} = \text{average usage} / \text{average requests}$，未设置 requests 的 Pod 无法用 CPU 利用率扩缩容。**容差 (tolerance)** 默认 0.1：比值落在 $[0.9, 1.1]$ 内不动作，避免指标噪声抖动。**稳定窗口与策略**：`behavior.scaleDown.stabilizationWindowSeconds` 默认 300s，缩容时取窗口内所有建议值的**最大值**，防止短暂回落造成反复抖动；`scaleUp` 窗口默认 0s；`policies` 限制周期性变更幅度（如每 15s 至多 `Percent: 100`，或每 60s 至多 `Pods: 4`）。HPA 只读指标并改 `scale` 子资源，**不修改** requests；缩容到 0 需 KEDA 等扩展。

### 2.5 滚动更新：maxSurge 与 maxUnavailable

Deployment 默认 `RollingUpdate`：`maxSurge`（默认 25%，**向上取整**）是相对期望副本 $R$ 允许多出的 Pod → 同时存在上限 $R + \lceil 0.25R \rceil$；`maxUnavailable`（默认 25%，**向下取整**）是允许不可用的 Pod → 可用下限 $R - \lfloor 0.25R \rfloor$；两者不能同时为 0，也可写绝对值（如 `maxSurge: 1, maxUnavailable: 0` 先扩后缩、零容量损失）。过程为：创建新 ReplicaSet → 按 `maxSurge` 扩新 RS → 新 Pod 通过 **readiness** 才算可用 → 按 `maxUnavailable` 缩旧 RS → 循环至旧 RS 归零，因此 readiness 实际是滚动更新的「节流阀」。辅助字段：`minReadySeconds`、`progressDeadlineSeconds`（默认 600s，超时只标记 `ProgressDeadlineExceeded`，**不自动回滚**）、`revisionHistoryLimit`（默认保留 10 个旧 RS）。`kubectl rollout status / history / undo --to-revision=N` 中，回滚本质是把旧 RS 扩回、新 RS 缩回，同样走滚动过程；`Recreate` 策略则先删旧再建新，有停机窗口。**辨析**：PDB 约束的是**自愿驱逐**（drain、维护、抢占），并不阻止 Deployment 的滚动更新。

### 2.6 Helm、Kustomize 与服务网格概览

- **Helm**：Chart（`Chart.yaml`、`values.yaml`、`templates/`）+ Release（一次安装实例，保存 revision 历史，`helm rollback` 可回退任意版本）；模板用 `.Values.*`、`.Release.Name` 等字段替换参数并支持 `pre-install`/`pre-upgrade` 等 hook。代价：Go 模板逻辑复杂、渲染后 diff 难读、发布状态存于集群 Secret。
- **Kustomize**：无模板的覆盖层——`kustomization.yaml` 声明 `resources`、`namespace`、`namePrefix`、`images`、`configMapGenerator` 与 `patches`，从同一 base 派生 dev/prod overlay，已内建为 `kubectl apply -k`；表达能力有限。

**服务网格 (Service Mesh)** 把 mTLS、重试、超时、熔断、灰度、遥测从业务代码下沉到基础设施：**sidecar 注入**——命名空间打标后，`MutatingAdmissionWebhook` 在 Pod 创建时注入 init 容器与代理（如 Envoy），init 容器写入 iptables/eBPF 规则把出入站流量劫持到代理；**mTLS**——控制面（Istiod）为每个工作负载签发带 SPIFFE 身份（`spiffe://cluster.local/ns/<ns>/sa/<sa>`）的证书并自动轮转，代理间双向校验；**流量治理**——虚拟服务/目标规则声明超时、重试、熔断、权重金丝雀、故障注入与镜像流量。代价是每个 Pod 多一个 sidecar（常见 50~100 MiB 内存、每跳毫秒级延迟、加密 CPU 开销）；ambient 模式把 L4 能力下沉到节点级 `ztunnel` 以降低开销。

### 2.7 分层排障路径

| 症状 | 常见根因 | 第一手命令 |
|------|----------|------------|
| `Pending` | 资源不足、污点不容忍、亲和冲突、PVC 未绑定、超出 ResourceQuota | `kubectl describe pod` 看 Events；`kubectl describe node` 看 Allocated resources |
| `ImagePullBackOff` | 镜像名/tag 错、缺 `imagePullSecrets`、节点无外网 | `kubectl describe pod`；节点上 `crictl pull <image>` 验证 |
| `CrashLoopBackOff` | 启动即崩溃、配置错误（ConfigMap/Secret 缺失）、liveness 过紧 | `kubectl logs --previous`；`describe pod` 看 Last State 退出码 |
| `OOMKilled` (exit 137) | 超过 memory limit 或节点内存压力 | `kubectl top pod`，调整 requests/limits |

---

## 3. 代码实现与配置 (Implementation)

### 3.1 多阶段构建的 Dockerfile（含注释）

```text
# Dockerfile：阶段一 builder —— 只负责编译，不进入最终运行镜像
FROM python:3.12-slim AS builder
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /build
COPY requirements.txt .        # 依赖清单不变 → 这一层永远命中缓存
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --prefix=/install -r requirements.txt
# 阶段二：runtime —— 最小运行环境，只带走依赖与产物
FROM python:3.12-slim AS runtime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
# 固定 UID/GID 的非 root 用户，避免容器内以 root 运行
RUN groupadd -g 10001 app && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin app
COPY --from=builder /install /usr/local
COPY --chown=10001:10001 app/ /app/
WORKDIR /app
USER 10001:10001
EXPOSE 8080
# exec 形式：python 成为 PID 1，能直接收到 SIGTERM 做优雅停机
ENTRYPOINT ["python", "-u", "server.py"]
```

### 3.2 完整可用的 Deployment + Service + Ingress + ConfigMap

```yaml
apiVersion: v1
kind: ConfigMap
metadata: { name: web-config, namespace: demo }
data: { APP_ENV: production, LOG_LEVEL: info }
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: web, namespace: demo }
spec:
  replicas: 4
  revisionHistoryLimit: 10
  strategy: { type: RollingUpdate, rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }  # 先扩后缩，零容量损失
  selector: { matchLabels: { app: web } }
  template:
    metadata: { labels: { app: web } }
    spec:
      securityContext: { runAsNonRoot: true, runAsUser: 10001, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: web
          image: registry.example.com/demo/web:1.4.2
          ports: [{ containerPort: 8080 }]
          envFrom: [{ configMapRef: { name: web-config } }]
          resources:
            requests: { cpu: "250m", memory: "256Mi" }  # 调度与 HPA 的计算依据
            limits: { cpu: "500m", memory: "512Mi" }    # CPU 超限被限流，内存超限被 OOM
          # startup 成功前不执行 liveness/readiness；2s × 30 = 最长容忍 60s 启动
          startupProbe: { httpGet: { path: /healthz, port: 8080 }, periodSeconds: 2, failureThreshold: 30 }
          # readiness 决定是否接流、是否计入滚动更新可用副本
          readinessProbe: { httpGet: { path: /readyz, port: 8080 }, periodSeconds: 5, failureThreshold: 3 }
          # liveness 仅判断进程是否卡死，连续失败达阈值则重启容器
          livenessProbe: { httpGet: { path: /healthz, port: 8080 }, periodSeconds: 10, failureThreshold: 3 }
---
apiVersion: v1
kind: Service
metadata: { name: web, namespace: demo }
spec:
  type: ClusterIP
  selector: { app: web }
  ports: [{ name: http, port: 80, targetPort: 8080 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: web, namespace: demo }
spec:
  ingressClassName: nginx
  tls: [{ hosts: ["demo.example.com"], secretName: demo-tls }]
  rules:
    - host: demo.example.com
      http:
        paths:
          - { path: /, pathType: Prefix, backend: { service: { name: web, port: { number: 80 } } } }
```

### 3.3 诊断用 shell 片段

```bash
# 1) 调度失败：看 Events 而不是只看 STATUS
kubectl -n demo describe pod web-7c9d8f6b5-x2k4l | sed -n '/Events:/,$p'
kubectl -n demo get events --sort-by=.lastTimestamp | tail -n 20
# 2) 崩溃循环：上一个已退出容器的日志与退出码
kubectl -n demo logs web-7c9d8f6b5-x2k4l --previous --tail=100
# 3) 节点侧运行时（无需 docker）：直接问 containerd
crictl --runtime-endpoint unix:///run/containerd/containerd.sock logs <container-id> --tail=50
# 4) 网络诊断：在节点网络命名空间起临时容器，检查 veth / netns / NAT
docker run --rm -it --network host nicolaka/netshoot bash
ip netns list && ip link show type veth && iptables -t nat -L KUBE-SERVICES -n -v
# 5) 进入容器或容器命名空间排查
kubectl -n demo exec -it web-7c9d8f6b5-x2k4l -- sh
nsenter -t <容器 init 进程 PID> -n -m -p -i ip addr
```

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：镜像分层、缓存失效与分发量

**题目**：某镜像各层压缩后体积为 base 120 MB、系统依赖 80 MB、应用依赖 60 MB、业务代码 15 MB。（1）若 Dockerfile 先 `COPY . .` 再 `RUN pip install`，每次改业务代码会重建哪些层？（2）改为先 `COPY requirements.txt .` + `RUN pip install` 再 `COPY app/ ./app`，单构建器连续构建 20 次（依赖不变、代码每次改），节省多少构建与推送量？（3）30 个节点冷拉该镜像，分层是否减少总分发量？

<details>
<summary>Check Solution</summary>

**解析**：

（1）`COPY . .` 的缓存键含业务代码，代码一变该层失效，后续 `RUN pip install` 产生的应用依赖层也**级联失效**，每次重建 60 + 15 = 75 MB（还需重新下载依赖）。

（2）依赖层命中缓存，每次只重建 15 MB：20 次共 $20 \times 15 = 300\,\text{MB}$（另加首次 60 MB），对比（1）的 $20 \times 75 = 1500\,\text{MB}$，节省 1200 MB 的层生成与推送量。

（3）单镜像冷拉总字节不变：$30 \times (120+80+60+15) = 8250\,\text{MB} \approx 8.06\,\text{GiB}$。分层收益体现在：① registry 侧存储去重——若集群其他镜像复用 base/系统依赖层，节点已缓存则增量只需拉 75 MB；② 可按层并行下载，失败只重拉单层；③ 构建缓存命中。**「分层让 N 个节点少拉 N 倍」是错误直觉**——同一镜像每节点仍需完整内容。

</details>

### 例题 2：集群可调度容量与 Pod 密度估算

**题目**：3 节点，每节点 8 vCPU / 32 GiB，系统保留后 `allocatable = 7.5 vCPU / 30 GiB`。每节点有一个 DaemonSet（requests 0.25 vCPU / 512 MiB）。业务 Pod requests 500m / 1 GiB，limits 1 vCPU / 2 GiB。（1）最多调度多少业务 Pod？受哪种资源限制？（2）若内存 request 降为 512 MiB，密度如何变化？（3）若 HPA 扩到上限之外会怎样？

<details>
<summary>Check Solution</summary>

**解析**：

（1）每节点扣除 DaemonSet：CPU $7.5-0.25=7.25$ vCPU，内存 $30-0.5=29.5\,\text{GiB}$。CPU 约束 $\lfloor 7.25/0.5 \rfloor = 14$；内存约束 $\lfloor 29.5/1 \rfloor = 29$。取较小者 → **每节点 14 个，集群 42 个**，受 **CPU requests** 限制。此时 limits 之和 $14\times1=14$ vCPU 远超 8 核物理容量，属于超卖：负载高峰时 Pod 会被 CFS 限流、P99 恶化。

（2）内存约束变为 $\lfloor 29.5/0.5 \rfloor = 59 \ge 14$，CPU 仍为 14，密度不变——**瓶颈没动，降内存 requests 没有调度收益**。

（3）多余 Pod 进入 `Pending`，Events 出现 `0/3 nodes are available: 3 Insufficient cpu`（只看 requests）。应提升单 Pod CPU 效率（降低请求或提高并发密度）、扩容节点；降低 limits 不产生调度容量。

</details>

### 例题 3：HPA 副本数计算与稳定窗口

**题目**：Deployment `minReplicas: 2`、`maxReplicas: 12`，HPA 目标 CPU 利用率 60%，容差默认 0.1。（1）当前 4 副本、平均利用率 90%，求期望副本数；（2）扩到 6 副本后利用率 63%，是否继续扩？（3）负载回落，控制器在 5 分钟窗口内依次给出缩容建议 4、5、6，最终缩到几个？

<details>
<summary>Check Solution</summary>

**解析**：

（1）$\text{desiredReplicas} = \left\lceil 4 \times \frac{90}{60} \right\rceil = \lceil 6 \rceil = 6$。比值 $1.5 > 1+0.1=1.1$，超出容差带，扩到 **6**。

（2）比值 $63/60 = 1.05 \in [0.9, 1.1]$，在容差带内，**不动作**（保持 6）。若无容差会算出 $\lceil 6\times1.05\rceil = 7$，因 3% 抖动反复加副本。

（3）`scaleDown.stabilizationWindowSeconds` 默认 300s，取窗口内**最大**建议值 → 最终为 **6**（本轮不缩），待「6」也滑出窗口后才继续下探，防止负载短暂回落导致缩了又扩。结果同时受 `minReplicas: 2` 下限保护。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：Dockerfile 缓存优化与可重现性

**题目**：指出下面 Dockerfile 的三个问题（缓存、体积、安全）并给出修正后的关键指令：`FROM node:latest` → `WORKDIR /app` → `COPY . .` → `RUN npm install` → `RUN npm run build` → `EXPOSE 3000` → `CMD npm start`。

<details>
<summary>Check Solution</summary>

**解析**：

1. **缓存**：`COPY . .` 在 `npm install` 之前，任何源码改动都让依赖层失效。改为先 `COPY package.json package-lock.json ./` 再 `RUN npm ci`，最后 `COPY . .`；用 `.dockerignore` 排除 `node_modules`、`.git`、`dist`，既避免缓存被无关文件打穿，也避免宿主 `node_modules`（平台相关的原生模块）被复制进镜像。
2. **体积与可重现**：`node:latest` 不可重现且含完整工具链。改为多阶段：builder 阶段 `npm ci && npm run build`；runtime 阶段 `FROM node:20-slim@sha256:<digest>`，仅 `COPY --from=builder --chown=10001:10001 /app/dist ./dist` 并安装生产依赖（`npm ci --omit=dev`），锁文件固定依赖版本。
3. **安全与信号**：默认 root 运行，应 `USER 10001:10001`；`CMD npm start` 是 shell 形式，PID 1 是 shell 而非 node，`SIGTERM` 可能无法传给应用，应改为 `ENTRYPOINT ["node", "dist/server.js"]`；可配合只读根文件系统与 tmpfs。

</details>

### 练习 2：探针语义与故障归因

**题目**：服务 A 启动需 45s 加载模型，期间 `/healthz` 返回 500，上线后约每 30s 重启一次，事件为 `Liveness probe failed: HTTP probe failed with statuscode: 500`。服务 B 的 readiness 检查数据库连通性，数据库抖动 20s 后全体 Pod 被摘流导致 503。请分别诊断并给出修复方案。

<details>
<summary>Check Solution</summary>

**解析**：

服务 A：只配了 `livenessProbe`（`periodSeconds: 10`、`failureThreshold: 3` 即 30s 内失败 3 次重启），启动需 45s，于是永远在启动期被杀 → `CrashLoopBackOff`。修复：增加 `startupProbe`（如 `httpGet /healthz`、`periodSeconds: 2`、`failureThreshold: 30`，容忍 60s），启动成功前 liveness/readiness 不生效；liveness 端点改为不依赖初始化状态的轻量检查。

服务 B：readiness 把外部依赖当硬条件，依赖抖动导致全量摘流，请求到达不了应用即返回 503。修复：① readiness 只反映自身是否可服务（进程、模型、本地缓存），依赖故障降级为请求级熔断/降级；② 若必须检查依赖，加入缓存判定或冷却期避免瞬时抖动摘流；③ readiness 成功后 kubelet 会更新 `Ready` 条件，EndpointSlice 随之恢复流量，若未恢复需检查 `successThreshold`/`timeoutSeconds`。

辨析：readiness 失败**不会**重启容器；liveness 失败**不会**直接摘除 Endpoint（只有重启导致的未就绪才间接影响）。

</details>

### 练习 3：滚动更新边界与调度失败排查

**题目**：（1）Deployment 期望 10 副本，`maxSurge: 25%`、`maxUnavailable: 25%`，求滚动更新期间同时存在的 Pod 上限与可用下限；默认值下分别是多少？（2）某 Pod 长期 `Pending`，`describe` 显示 `0/4 nodes are available: 2 Insufficient memory, 2 node(s) had untolerated taint {dedicated: NoSchedule}`，但 `kubectl top node` 显示内存仅用 40%，解释矛盾并给出两种解决思路。

<details>
<summary>Check Solution</summary>

**解析**：

（1）`maxSurge` 向上取整：$\lceil 10 \times 0.25 \rceil = 3$ → 上限 $10+3=13$；`maxUnavailable` 向下取整：$\lfloor 10\times0.25 \rfloor = 2$ → 可用下限 $10-2=8$。这两个百分比就是默认值，故默认同样为 13 与 8。要零容量损失可显式设 `maxSurge: 1, maxUnavailable: 0`；要省资源可设 `maxSurge: 0, maxUnavailable: 1`（过程中容量下降）。

（2）矛盾根源：调度依据的是节点 `allocatable` 与 Pod **requests** 的静态账本，不看 `kubectl top` 的实时用量——实时只用了 40%，其余可能已被其他 Pod 的 requests 预留占满，或内存碎片放不下该 Pod 的 requests；另 2 个节点带 `dedicated: NoSchedule` 污点，Pod 未声明容忍被直接过滤。解决：① 资源侧——合理调低 Pod requests、清理/缩容低效负载释放预留，或扩容节点；② 污点侧——若有权使用专用节点，为 Pod 增加容忍（`key: dedicated`、`operator: Equal`、`effect: NoSchedule`），或改用 nodeSelector/nodeAffinity 定向；用 `kubectl describe node` 的 `Allocated resources` 核对账本。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- 容器隔离的底层机制（namespaces、cgroups、OverlayFS）见[虚拟化原理](/docs/cs/cloud/virtualization)；控制平面依赖的 Raft 共识与 etcd 高可用见[一致性与共识](/docs/cs/distributed/consistency-and-consensus)；镜像分层的文件系统基础见[文件系统原理](/docs/cs/os/file-systems)，主机协议栈见[操作系统原理](/docs/cs/os/index)。
- 容器 I/O 路径中的缓冲、DMA 与零拷贝，可对照[I/O 管理与设备驱动](/docs/cs/os/io-subsystem)一起阅读。
