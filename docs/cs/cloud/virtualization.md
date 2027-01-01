---
title: 虚拟化原理 (Virtualization)
description: 从 Popek–Goldberg 条件、陷入-模拟与硬件辅助（VT-x/EPT）到 namespaces、cgroups 与容器隔离的机制教材
---

# 虚拟化原理：从陷入-模拟到硬件辅助与命名空间隔离

> **教材化导言**：把一台物理机切分成多台虚拟机，与操作系统把一个 CPU 切分成多个进程，是同一思想在**机器粒度**上的放大：通过特权切换与地址翻译，把共享的物理资源包装成互不可见的独占视图。本主题沿三条线索展开——**CPU 的可拦截性**（敏感指令、陷入-模拟、VMCS）、**内存的两层翻译**（影子页表 vs EPT、气球与 KSM）、**I/O 与容器的轻量虚拟化**（virtio/SR-IOV、namespaces/cgroups/OverlayFS）。前置知识：特权级与系统调用、虚拟内存与多级页表、中断与 DMA。

<KnowledgeCard type="info" title="核心定义">

**虚拟机监控器 (Virtual Machine Monitor, VMM)**：又称 Hypervisor，位于硬件与 Guest 操作系统之间的系统软件，向上提供若干台「足够等价」的虚拟机，向下负责全部资源的分派与保护；它与 OS 的差别在于：其上是**另一个 Ring 0 的内核**，而非只能发系统调用的应用。

**Popek–Goldberg 三条件（1974）**：VMM 需同时满足

1. **等价性 / 保真性 (Equivalence)**：Guest 程序行为与在等价物理机上一致（除时间与少量可度量差异）；
2. **资源控制 / 安全性 (Safety)**：VMM 对全部物理资源拥有完全控制权，Guest 无法访问未分配给它的资源；
3. **效率 (Efficiency)**：绝大多数 Guest 指令由硬件**直接执行**，VMM 只在必要时介入。

**可虚拟化定理**：在「陷入-模拟」架构下，一个 ISA 能被高效虚拟化，**当且仅当敏感指令集合 ⊆ 特权指令集合**。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Foundations)

### 1.1 敏感指令与特权级环

x86 提供 Ring 0–3。在**降权 (de-privileging)** 方案中，VMM 占据 Ring 0 而 Guest 内核被降到低特权级，于是必须区分：

- **特权指令 (Privileged)**：在非 Ring 0 执行必然触发异常（`cli`、`sti`、`mov cr3`、`in`/`out`、`hlt`）。
- **敏感指令 (Sensitive)**：行为取决于特权级，或读取/修改特权硬件状态，分为**控制敏感**（如 `sidt`、`sgdt`）与**行为敏感**（语义随特权级变化）。

经典 x86 的致命缺陷是存在「**静默失败**」的敏感指令——不陷入，却做了错事：

| 指令 | 在低特权级的行为 | 后果 |
|------|------------------|------|
| `popf` | 修改 IF 中断标志时**静默忽略**，不产生异常 | Guest 关中断失效，语义不等价 |
| `sidt` / `sgdt` | 正常返回 **VMM 的** IDT/GDT 基址 | 泄露 VMM 状态 |
| `smsw` | 返回真实机器状态而非 Guest 状态 | 语义偏差 |
| `cli` / `sti` | 触发 #GP（可陷入） | 可被 VMM 捕获并模拟 |

由于 `popf`、`sidt` 等**不属于特权指令**，「敏感 ⊆ 特权」不成立，**经典 x86 不满足可虚拟化条件**——这正是三条补丁路线的起点。

### 1.2 三条技术路线：翻译、半虚拟化与硬件辅助

| 路线 | 核心思想 | 代表系统 | 代价 |
|------|----------|----------|------|
| 解释执行 | VMM 逐条模拟 Guest 指令 | Bochs | 慢 10~100 倍，仅用于仿真 |
| **二进制翻译 (BT)** | 运行时扫描基本块，把敏感指令改写为对 VMM 的调用 | 早期 VMware | 翻译缓存占用、自修改代码需重译 |
| **半虚拟化 (PV)** | 修改 Guest 内核，用 **hypercall** 主动请求特权操作，用事件通道代替物理中断 | Xen PV、KVM virtio | 需改 Guest 内核，闭源 OS 难适配 |
| **硬件辅助** | CPU 新增 root/non-root 双模式与 VMCS，敏感指令在 non-root 下**自动** VM Exit | KVM (VT-x/AMD-V)、ESXi、Hyper-V | 依赖硬件，VM Exit 有开销 |

### 1.3 Type 1 vs Type 2 Hypervisor

| 维度 | Type 1（裸金属 / 原生） | Type 2（托管 / 宿主型） |
|------|--------------------------|--------------------------|
| 部署位置 | 直接运行在硬件上 | 作为应用运行在宿主 OS 之上 |
| 代表产品 | VMware ESXi、KVM（内核模块）、Hyper-V、Xen | VMware Workstation、VirtualBox、QEMU |
| 设备访问 | 直接驱动硬件 | 经宿主 OS 驱动栈转发 |
| 性能开销 | 接近原生，VM Exit 路径短 | 多一层宿主调度与拷贝，开销更高 |
| 典型用途 | 数据中心、公有云多租户 | 桌面开发、测试、演示 |

> **辨析**：KVM 以 Linux 内核模块形态直接使用硬件扩展，故常归为 Type 1；但它复用 Linux 的驱动与调度器，也被称为「混合型」。

### 1.4 硬件辅助虚拟化：VMX 架构

Intel VT-x 引入**正交于特权级**的两种处理器模式：**VMX root**（Hypervisor 运行，VMM 自身的 Ring 0）与 **VMX non-root**（Guest 运行，Guest 内核仍处于 non-root 的 Ring 0，因此大部分特权指令**无需降权**即可原生执行）。两者之间的切换由 **VMCS** 控制：

| VMCS 区域 | 内容 |
|-----------|------|
| Guest-state area | Guest 的 RIP/RSP/CR0/CR3/RFLAGS 等，用于保存与恢复现场 |
| Host-state area | VM Exit 后恢复的 VMM 现场 |
| VM-execution controls | 哪些操作导致 VM Exit（CR3 写、`hlt`、I/O、外部中断…） |
| VM-exit / VM-entry controls | 进入退出时的 MSR 加载与事件注入 |
| VM-exit information | 退出原因 (exit reason) 与限定信息 |

典型切换：VMM 执行 `VMLAUNCH`/`VMRESUME` → **VM Entry** 加载 Guest 现场 → Guest 全速原生执行 → 触发**敏感事件**（敏感指令、EPT violation、外部中断）→ 硬件保存 Guest、加载 Host 现场 → VMM 按 exit reason 分派处理 → 再 `VMRESUME`。AMD-V 的等价物是 **VMCB**，其嵌套页表称 **NPT**（对应 Intel 的 **EPT**）。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 CPU 虚拟化的开销来源

虚拟机并不「慢在译码」，而是慢在**切换**。理想化的时间模型：

$$T_{vm} = T_{native} + N_{exit}\cdot c_{exit} + N_{ept}\cdot c_{ept} + T_{tlb}$$

| 开销项 | 典型量级 | 常见诱因 |
|--------|----------|----------|
| VM Exit + Entry | 约 1000~4000 周期（亚微秒~微秒级） | 端口 I/O、`cpuid`、`hlt`、CR 写、MSR 访问 |
| EPT 缺页 (#NPF / EPT violation) | 约 1~10 μs | 首次触碰内存、ballooning、迁移之后 |
| TLB 刷新 / shootdown | 随核数增大 | CR3 写、内存热插拔、大页被拆分 |
| 中断虚拟化 | 微秒级 | 缺 vAPIC / posted interrupt 时每次中断都要 VM Exit |
| vCPU 过度提交 | 毫秒级（调度等待） | 超卖比过高、就绪队列过长 |

**第一原则是减少 VM Exit 的频次**：virtio 批量化、`cpuid` 缓存、posted interrupts、vhost 卸载存在的全部理由都在于此。

### 2.2 内存虚拟化：影子页表 vs EPT/NPT

Guest 页表把 **GVA** 映射到 **GPA**，而真实要访问的是 **HPA**；VMM 必须补上 $\text{GPA}\to\text{HPA}$ 这一段。

**方案 A：影子页表 (Shadow Page Table)**——VMM 为 Guest 维护一份「GVA → HPA」影子页表直接装入 CR3。同步方式是：把 Guest 页表所在物理页设为**只读**，Guest 写页表触发故障 → VM Exit → VMM 组合「Guest 页表 × 影子页表」重新同步。缺点是同步逻辑复杂、Guest 切 CR3 时可能整体失效、TLB 刷新频繁。

**方案 B：EPT / NPT（两层地址翻译）**——硬件自动完成两次翻译，VMM 只维护 EPT，**完全无需感知 Guest 页表**（Guest 随意写页表不会 Exit）。代价是页表遍历变长。设 Guest 页表 4 级、EPT 4 级且各级均未命中缓存，最坏访存次数为

$$N_{walk} = L_g (L_e + 1) + (L_e + 1) = 4\times 5 + 5 = 25$$

其中每个 Guest 页表项本身是 GPA，需要 4 次 EPT 查表加 1 次读取；最终数据地址同样需要一次 EPT 翻译。无 EPT 时 4 级页表仅需 $5$ 次访存，**最坏放大 5 倍**；实际系统靠 page-walk cache 与 TLB 缓存中间结果，平均开销远低于最坏值。

**EPT 缺页的代价**：Guest 访问尚未建立 EPT 映射的 GPA → **EPT violation** → VM Exit → VMM 分配 HPA、必要时清零、写 EPT 项、失效 TLB → VM Entry。一次缺页包含锁、页分配器与 shootdown，常在**数微秒**量级，是「首次触碰、刚开机、内存被回收后」性能抖动的根源。

### 2.3 内存超额分配：气球驱动、KSM 与快照

VMM 可以给出超出物理内存的配置总和（**overcommit**），靠三个机制兑现：

- **气球驱动 (Ballooning)**：Guest 内运行半虚拟化驱动，`inflate` 时在 Guest 内分配页并向 VMM 报告「这批 GPA 我不要了」，VMM 回收对应 HPA；`deflate` 则归还。它由 VMM 主动掌控，比 Guest 自己的 swap 更「懂全局」：

$$M_{free} = M_{phys} - \sum_i \left( M_{configured}^{i} - B_i \right)$$

其中 $B_i$ 为第 $i$ 台 VM 当前气球大小。风险：放气需要时间，回收不及时会让宿主机进入 swap，引发全体时延恶化。

- **KSM (Kernel Same-page Merging)**：扫描匿名页，把**内容完全相同**的页合并为一份只读物理页（写时复制），容器场景下大量相等的全零页与镜像页因此省内存。代价是比对消耗 CPU、写入触发 COW 拷贝、页共享带来侧信道风险。
- **快照 (Snapshot)**：磁盘用写时复制保留旧块、内存镜像落盘，恢复时回滚——这是「时间维度」的虚拟化。

### 2.4 在线迁移：迭代预拷贝 (Pre-copy Migration)

朴素的 stop-and-copy 停机时间长达「内存 ÷ 带宽」。**迭代预拷贝**把它压到常数级：第 0 轮全量拷贝 $D_0 = M$；第 $i$ 轮只拷上一轮期间被写脏的页，Guest 继续运行；当剩余脏页低于阈值时暂停 Guest，拷贝最后一小批 $D_n$ 与 CPU 状态后在新宿主恢复。

设带宽 $R$、脏页产生率 $\lambda$、第 $i$ 轮耗时 $T_i = D_i/R$，则

$$D_{i+1} = \lambda T_i = \frac{\lambda}{R} D_i \;\Longrightarrow\; D_n = D_0\left(\frac{\lambda}{R}\right)^{n},\qquad T_{down} \approx \frac{D_n}{R} + T_{state}$$

**收敛条件**：$\lambda < R$。若写入速率超过带宽（$\lambda \ge R$），脏页越拷越多、永不收敛——这正是生产环境迁移前必须先限流降载的定量原因。若负载无法降载，可改用 **post-copy**：先迁 CPU 状态并立即切换，内存页按需通过 EPT 缺页从源主机拉取，停机时间极短但依赖源主机存活与网络稳定。

### 2.5 I/O 虚拟化：从设备模拟到硬件直通

| 方案 | 数据路径 | 性能 / 隔离 | 迁移友好度 |
|------|----------|-------------|-----------|
| 全模拟 (QEMU emulated) | Guest → VM Exit → QEMU 用户态模拟 → 宿主驱动 | 兼容最好，每次 I/O 都 Exit，最差 | 最好 |
| **virtio（准虚拟化）** | Guest 填充 virtqueue → 通知宿主后端 | 批量提交、大幅减少 Exit | 好 |
| vhost-net / vhost-user | 内核线程或独立进程处理后端，绕过 QEMU | 少一次拷贝与上下文切换 | 好（vhost-user） |
| **SR-IOV / 设备直通** | Guest 驱动直接操作 VF 硬件队列 | 接近线速、硬件级隔离 | 差（设备状态难迁移） |

**virtio 的核心数据结构**是 **virtqueue**：由描述符表、可用环 (available ring) 与已用环 (used ring) 组成的环形缓冲区。Guest 批量写入描述符后写寄存器通知宿主，宿主处理完写入 used ring 并注入中断——$k$ 次 I/O 的 VM Exit 从 $k$ 次降到 1~2 次。

### 2.6 容器隔离：namespaces、cgroups 与沙箱

容器 = **被内核约束的普通进程**，由四类机制拼成：

| 机制 | 回答的问题 | 关键对象 |
|------|-----------|----------|
| namespaces | 「**看得见**什么？」 | pid、mnt、net、uts、ipc、user、cgroup、time |
| cgroups | 「**能用多少**？」 | cpu、memory、pids、io、cpuset |
| seccomp / capabilities | 「**能做什么**？」 | 系统调用白名单、能力位 |
| OverlayFS | 「**看到哪个文件系统**？」 | lowerdir / upperdir / merged |

**namespaces 一览**：

| namespace | 隔离内容 | 创建标志 |
|-----------|----------|----------|
| PID | 进程号空间（容器内 PID 1） | `CLONE_NEWPID` |
| Mount (mnt) | 挂载点视图 | `CLONE_NEWNS` |
| Network (net) | 网卡、协议栈、端口、iptables | `CLONE_NEWNET` |
| UTS | 主机名与域名 | `CLONE_NEWUTS` |
| IPC | System V IPC 与 POSIX 消息队列 | `CLONE_NEWIPC` |
| User | UID/GID 映射（容器 root ≠ 宿主 root） | `CLONE_NEWUSER` |
| Cgroup | cgroup 根目录视图 | `CLONE_NEWCGROUP` |
| Time | CLOCK_MONOTONIC / BOOTTIME 偏移 | `CLONE_NEWTIME` |

**cgroup v1 与 v2 对比**：

| 维度 | cgroup v1 | cgroup v2（统一层级） |
|------|-----------|----------------------|
| 层级 | 每个控制器一棵独立树 | 单一树，所有控制器共用 |
| 接口 | 各控制器风格各异 | 统一键值接口 `cpu.max`、`memory.max` |
| 内存 | `memory.limit_in_bytes` | `memory.max`（硬）/ `memory.high`（软）/ `memory.low` |
| 粒度 | 进程级 | 支持线程级 (threaded) 子域 |

cgroup v2 关键语义：`cpu.max` 为「配额 周期」两数（μs，周期默认 100000）；`memory.max` 超限触发 OOM Killer，`memory.high` 超限只被限速回收；`pids.max` 限制进程总数以防 fork 炸弹。

**seccomp-bpf 与根文件系统**：

- **seccomp-bpf**：为进程安装 BPF 过滤器，按「系统调用号 + 参数」返回 `ALLOW` / `KILL` / `ERRNO`。Docker 默认 profile 借此禁用 `mount`、`ptrace`、`reboot` 等危险调用。
- **chroot vs pivot_root**：`chroot` 只改 root 目录、不改工作目录与挂载点，**可被逃逸**（保留 fd、`..` 越级）；`pivot_root` 把新根挂到旧根并整体切换，再 `umount2(MNT_DETACH)` 摘除旧根，是运行时标准做法。

**OverlayFS 分层原理**：只读镜像层构成 `lowerdir`（可多层叠加），写入落 `upperdir`，合并视图为 `merged`。**读**时优先 upperdir、未命中则逐层向下；**写**触发 **copy-up**（整文件复制到 upper 再改，故修改大文件代价高）；**删除**在 upper 生成 whiteout（字符设备 `0/0`）遮蔽下层，目录用 opaque 标记。多容器共享同一组只读层，页缓存因此复用，镜像分发只需拉取缺失层。

---

## 3. 代码实现与配置 (Simulation)

### 3.1 用 `clone()` 创建最小命名空间容器

```c
#define _GNU_SOURCE
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

/* 编译：gcc -O2 -Wall ns_demo.c -o ns_demo
 * 运行：sudo ./ns_demo /bin/sh   （需 CAP_SYS_ADMIN；子进程是新 PID 空间的 PID 1） */
#define STACK_SIZE (1 << 20)
static char child_stack[STACK_SIZE];

static int child_main(void *arg) {
    char **argv = (char **)arg;

    sethostname("mini-container", 14);        /* UTS ns：只改本命名空间主机名 */
    mkdir("/proc", 0555);                     /* 新 PID ns 需重新挂载 procfs */
    if (mount("proc", "/proc", "proc", 0, NULL) != 0) perror("mount /proc");

    execvp(argv[0], argv);                    /* 替换为容器内程序 */
    perror("execvp");
    _exit(127);
}

int main(int argc, char **argv) {
    if (argc < 2) { fprintf(stderr, "usage: %s <prog> [args...]\n", argv[0]); return 1; }

    /* clone 与 fork 的差别在于 flags：一次同时隔离 UTS、挂载与 PID */
    int flags = CLONE_NEWUTS | CLONE_NEWNS | CLONE_NEWPID | SIGCHLD;
    pid_t pid = clone(child_main, child_stack + STACK_SIZE, flags, &argv[1]);
    if (pid < 0) { perror("clone"); return 1; }

    int status = 0;
    waitpid(pid, &status, 0);                 /* PID 1 退出 -> 该命名空间被销毁 */
    return WIFEXITED(status) ? WEXITSTATUS(status) : 1;
}
```

> **rootless 变体**：先用 `unshare(CLONE_NEWUSER | CLONE_NEWPID)` 建立 user namespace，再往 `/proc/self/setgroups` 写 `deny`、往 `uid_map` 写 `0 1000 1`（内部 UID 0 → 宿主 UID 1000），普通用户即可扮演容器内 root——这正是 rootless 容器的原理。

### 3.2 命令行：用 `unshare` 手工搭容器视图

```bash
# -r: user namespace + 把当前用户映射为内部 root
# -p: 新 PID namespace   -f: fork，使 bash 成为该空间的 PID 1
# -m: 新 mount namespace  --mount-proc: 自动重挂 /proc（否则 ps 仍见宿主进程）
unshare -rpf --mount-proc bash

# ---- 进入后验证 ----
id                 # uid=0(root)，但宿主机上仍是普通用户
echo $$            # 1（新 PID 命名空间中的 PID 1）
hostname mini      # 只影响自身 UTS 命名空间
ps -ef             # 只看得到本命名空间内的进程
ls -l /proc/self/ns/   # 查看本进程所属的各命名空间 fd
```

### 3.3 cgroup v2：限制 CPU / 内存 / 进程数

```bash
# 在 cgroup v2 统一层级下创建叶子 cgroup（需要 root）
CG=/sys/fs/cgroup/demo
mkdir -p "$CG"
# 确保父层（根 cgroup 不受 no-internal-process 约束）已启用控制器
echo "+cpu +memory +pids" > /sys/fs/cgroup/cgroup.subtree_control

echo "50000 100000" > "$CG/cpu.max"        # 每 100ms 最多 50ms => 等效 0.5 核
echo $((512*1024*1024)) > "$CG/memory.max" # 硬上限 512MiB，超出触发 OOM
echo $((400*1024*1024)) > "$CG/memory.high" # 软上限 400MiB，超出后被限速回收
echo 64 > "$CG/pids.max"                   # 进程数上限，防 fork 炸弹
echo $$ > "$CG/cgroup.procs"               # 只允许把进程加入叶子节点

cat "$CG/cpu.stat"          # nr_throttled / throttled_usec：被限流的次数与时长
cat "$CG/memory.current"    # 当前内存用量
cat "$CG/memory.events"     # max / oom 触发计数
```

### 3.4 挂载一个 OverlayFS，观察分层与 copy-up

```bash
mkdir -p lower upper work merged
echo "from lower" > lower/a.txt

# lowerdir 只读、upperdir 可写、workdir 供原子操作使用、merged 是合并视图
sudo mount -t overlay overlay \
  -o lowerdir="$PWD/lower",upperdir="$PWD/upper",workdir="$PWD/work" "$PWD/merged"

cat merged/a.txt                   # from lower（读穿透到下层）
echo "modified" >> merged/a.txt    # 触发 copy-up：整文件复制到 upper 后修改
cat lower/a.txt                    # 仍是 from lower（下层不变）
rm merged/a.txt                    # 在 upper 生成 whiteout（字符设备 0/0）遮蔽下层
ls -l upper/                       # 可见 c--------- 的 0/0 项
```

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：EPT 缺页对有效算力的吞噬

**题目**：某单 vCPU 虚拟机运行随机访存密集型负载，监控显示每秒发生 $2\times10^{5}$ 次 EPT violation，每次处理（VM Exit → 分配并映射 HPA → VM Entry）平均耗时 $3\,\mu\text{s}$，在该 vCPU 上串行执行。求缺页处理占用的 CPU 时间比例，并给出至少两条优化方向。

<details>
<summary>Check Solution</summary>

**解析**：

$$T_{npf} = 2\times10^{5}\times 3\times10^{-6}\,\text{s} = 0.6\,\text{s/s}$$

即**吞掉约 60% 的单核时间**，Guest 有效算力只剩约 40%（尚未计入 TLB shootdown 与锁竞争）。

**优化方向**：① 使用 2 MiB / 1 GiB **大页**，减少被映射的 GPA 页数与页表层数；② 内存**预分配与预热**（`prealloc`、启动后先触碰工作集）；③ 减少宿主侧内存回收，避免 ballooning 回收后重新建 EPT 映射导致的反复缺页；④ 改善程序局部性，从根上减少首次触碰。

</details>

### 例题 2：CPU 超卖率与安全利用率上限

**题目**：宿主机有 32 物理核（开超线程后 64 逻辑核），其上创建 20 台各 8 vCPU 的虚拟机。求超卖率；忽略超线程增益时，稳态下每台 VM 的平均 CPU 利用率不应超过多少？若某时刻平均利用率飙升到 80%，会发生什么？

<details>
<summary>Check Solution</summary>

**解析**：

总 vCPU $= 20\times 8 = 160$，**超卖率** $= 160/32 = 5.0$（相对逻辑核为 $2.5$）。

稳态安全条件是总需求不超过物理并行能力：

$$\sum_i u_i\cdot vCPU_i \le P \;\Longrightarrow\; 160u \le 32 \;\Longrightarrow\; u \le 20\%$$

即**平均利用率上限约 20%**（计入超线程约 20~30% 的吞吐增益可放宽到 25% 左右）。

若平均利用率升到 80%，等效需求 $160\times0.8 = 128$ 物理核，是实际 32 核的 4 倍：vCPU 在宿主运行队列中长时间等待，Guest 内 `%st`（steal time）暴涨、调度延迟抖动、租户侧 P99 恶化。因此「超卖 5 倍」只适用于低负载型业务；CPU 密集型业务的安全超卖比应接近 1:1~2:1。

</details>

### 例题 3：在线迁移的迭代预拷贝

**题目**：某 VM 需迁移已用内存 $M = 8\,\text{GiB}$，有效带宽 $R = 100\,\text{MB/s}$，迁移期间脏页产生率 $\lambda = 200\,\text{MB/s}$。（1）能否收敛？（2）若限流使 $\lambda$ 降到 $50\,\text{MB/s}$，求收敛轮数、总迁移时间与停机时间（忽略 CPU 状态传输）。

<details>
<summary>Check Solution</summary>

**解析**：

（1）收敛条件为 $\lambda < R$。此处 $200 > 100$，每轮新脏页多于本轮拷走量，脏页只增不减，**不收敛**，迁移会重试直至超时，必须先限流降载。

（2）$\lambda = 50$、$R = 100$ 时，$D_{i+1} = \frac{\lambda}{R}D_i = 0.5D_i$，$D_0 = 8192\,\text{MB}$，故 $D_i = 8192/2^{i}$：$8192, 4096, 2048, \dots$，每轮耗时 $T_i = D_i/R$ 依次为 $81.92, 40.96, 20.48, \dots$ 秒。要使 $D_n \le 32\,\text{MB}$ 需 $2^n \ge 256$，即 $n = 8$ 轮。

总传输量 $\approx 8192\times(1+\tfrac12+\cdots+\tfrac1{256}) \approx 16352\,\text{MB} \approx 16\,\text{GiB}$，总时间 $\approx 163.5\,\text{s} \approx 2.7\,\text{min}$。最后停机拷贝剩余 32 MB：

$$T_{down} \approx \frac{32}{100} = 0.32\,\text{s}$$

**结论**：停机时间被压到亚秒级，代价是**传输量翻倍**；一般地总传输量为 $M/(1-\lambda/R)$，$\lambda/R$ 越接近 1，迁移窗口越长——这就是「先看脏页率，再谈迁移窗口」的原因。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：可虚拟化条件的判定

**题目**：`mov cr3, eax` 在用户态执行触发异常；`popf` 在用户态执行时静默忽略对中断标志位的修改。判断二者是否属于敏感指令，说明经典 x86 为何不满足 Popek–Goldberg 定理，以及 Intel VT-x 如何在不做二进制翻译的前提下解决该问题。

<details>
<summary>Check Solution</summary>

**解析**：

- `mov cr3, eax` 既是**特权指令**（用户态必异常）也是**敏感指令**（改变地址翻译根），满足「敏感 ⊆ 特权」。
- `popf` 在用户态**不陷入却被静默忽略**，是**行为敏感**但**非特权**的指令，破坏了「敏感 ⊆ 特权」：Guest 内核执行 `popf` 关中断会失败而不自知。

**VT-x 的解法**：它不为敏感指令逐条打补丁，而是引入与特权级正交的 **VMX non-root** 模式。Guest 内核运行在 non-root 的 Ring 0，`mov cr3`、`cli` 等指令在 non-root 下按 VM-execution controls 决定是否 VM Exit；`popf` 这类行为敏感指令在 non-root 下具备正确语义或被配置为触发 Exit。于是所有 Guest 特权操作都能被 VMM 精确拦截，无需运行时翻译 Guest 代码。

</details>

### 练习 2：`cpu.max` 与 CPU 限流

**题目**：某容器设置 `cpu.max = "25000 100000"`，容器内 4 个线程持续忙循环（无阻塞、无睡眠）。（1）该容器最多获得多少 CPU 算力？（2）一个 100 ms 周期内，线程大约多久后被限流？（3）若业务 P99 延迟对限流敏感，应如何调整？

<details>
<summary>Check Solution</summary>

**解析**：

（1）配额 25 ms / 周期 100 ms $= 0.25$ 核。

（2）4 个线程同时满载需要 4 核，而配额是 25 ms·核。按最理想并行消耗，约在

$$t \approx \frac{25\,\text{ms}\cdot\text{核}}{4\,\text{核}} \approx 6.25\,\text{ms}$$

后配额耗尽，**剩余约 93.75 ms 全部被 throttle**（线程等待下一周期）；若串行消耗则约 25 ms 后耗尽。

（3）对被限流敏感的业务：① 提高 `cpu.max`，或改用 `cpu.weight`（按竞争比例分配而非硬封顶）；② 降低容器内并发线程数，避免无意义地互相争抢配额；③ 监控 `cpu.stat` 中 `nr_throttled` 与 `throttled_usec`，持续大于 0 即说明配额过紧。

</details>

### 练习 3：内存超分与气球回收

**题目**：宿主机物理内存 256 GiB，运行 20 台各配置 16 GiB 的虚拟机（未启用内存节省机制）。（1）求内存超分比；（2）启用气球驱动后每台常驻 8 GiB，求宿主机空闲内存；（3）若某台 VM 需要放气 6 GiB，是否仍安全？分析风险。

<details>
<summary>Check Solution</summary>

**解析**：

（1）配置总量 $20\times16 = 320$ GiB，超分比 $= 320/256 = 1.25$。若 20 台同时用满必然换页甚至 OOM。

（2）常驻 $20\times8 = 160$ GiB，空闲 $= 256-160 = 96$ GiB。

（3）放气 6 GiB 后空闲降为 $96-6=90$ GiB，**单次事件安全**。但要看**最坏情况**：20 台同时从 8 GiB 涨到 14 GiB，总需求 $280\,\text{GiB} > 256\,\text{GiB}$，宿主机必须靠 swap 或 KSM 支撑，最先出现的是宿主 swap 抖动，表现为所有 VM 时延同时恶化。

**结论**：气球把「一次性预留 320 GiB」变成「按需动态兑现」，但超分比 1.25 意味着**所有 VM 不能同时接近配置上限**。运维应设置气球下限、开启 KSM、监控宿主机水位并预设驱逐策略。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- 页表与缺页的原始机制，见[操作系统原理：内存管理](/docs/cs/os/memory-management)；
- 隔离与调度对象再放大一层，见[容器与编排](/docs/cs/cloud/containers-and-orchestration)；
- 虚拟设备的模型与中断、DMA 一脉相承，可对照[I/O 管理与设备驱动](/docs/cs/os/io-subsystem)一起读。
