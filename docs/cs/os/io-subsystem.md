---
title: I/O 管理与设备驱动 (I/O Subsystem)
description: 从中断、DMA、驱动模型与缓冲层次，到磁盘调度、SSD、零拷贝、io_uring 与 iostat 观测的教材化解析
---

# I/O 管理与设备驱动：从中断、DMA 到零拷贝与 io_uring

> **教材化导言**：I/O 子系统是操作系统中「与真实世界打交道」的部分：CPU 与内存以纳秒计，磁盘、网卡、串口却以毫秒甚至秒计，速度差跨越五六个数量级。操作系统用三层手段弥合这道鸿沟——**中断与 DMA** 把等待从 CPU 卸载给硬件，**驱动与设备无关层**把五花八门的设备统一成 `open/read/write/ioctl`，**缓冲、缓存与调度**用软件吸收速度与粒度差异。学习目标：① 能对比轮询、中断、DMA 的 CPU 参与度并推导中断开销；② 能划分中断上半部/下半部，说出字符/块/网络设备与 `file_operations` 调用链；③ 能对 FCFS/SSTF/SCAN/LOOK/C-SCAN 手算寻道总距离，用「寻道 + 旋转 + 传输」模型估算 IOPS；④ 能解释零拷贝各方案的拷贝次数与 `io_uring` 的 SQ/CQ 环。前置知识：[操作系统原理](/docs/cs/os/index)中的特权级与系统调用、[进程与线程](/docs/cs/os/processes-threads)中的阻塞与唤醒、[内存管理](/docs/cs/os/memory-management)与[文件系统原理](/docs/cs/os/file-systems)中的页缓存。

<KnowledgeCard type="info" title="核心定义">

**设备控制器 (Device Controller)**：CPU 与设备之间的硬件接口，含**数据寄存器**、**状态寄存器**（busy/ready/error）与**控制寄存器**；驱动程序本质上是「按协议读写这些寄存器，并处理随之而来的中断」的内核例程。

**中断 (Interrupt)**：设备异步通知 CPU 的机制——CPU 在每条指令结束时采样中断线，经**中断向量表/IDT** 跳到中断服务例程 (ISR)。**DMA (Direct Memory Access)**：设备控制器直接与内存交换整块数据，CPU 只配置地址/计数/方向，完成后由一次中断收尾。

**两个不变量**：**职责分离不变量**——越靠近硬件越「设备相关」，越靠近用户越「设备无关」；`read()` 对终端、磁盘、socket 都成立，靠的是 VFS 的统一接口。**缓冲必要性不变量**——跨越速度差（CPU 与设备）或粒度差（字节流与数据块）的传输，必须有缓冲/缓存中介，否则 CPU 只能空等，或设备频繁打扰 CPU。

```text
用户进程 read(fd, buf, n) ──trap──► VFS/设备无关层（命名、权限、页缓存、缓冲、块适配）
  └─► 驱动 file_operations（填 DMA 描述符、写控制寄存器）→ 设备控制器 DMA 读写内存
       └─► 中断控制器/向量表 → 上半部 ISR（清中断、启动下半部）
            └─► 下半部（softirq / tasklet / workqueue / 线程化 IRQ）→ 拷贝数据、唤醒进程
```

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 设备控制器与寄存器

CPU 访问设备寄存器有两条路：**端口映射 I/O (PMIO)** 用独立端口空间与 `in/out` 指令（x86 传统方式）；**内存映射 I/O (MMIO)** 把寄存器映射进物理地址空间，用 load/store 访问，必须配合 `volatile` 与 `readl()/writel()` 保证宽度与顺序（ARM/RISC-V 主流）。三类寄存器分工明确：数据寄存器传送数据；状态寄存器报告 busy/ready/error（轮询读的就是它）；控制寄存器接收命令（启动、方向、中断使能）。设备控制器内部通常带本地缓冲区（网卡 FIFO、磁盘缓存），用来适配总线与外设的速率差。

### 1.2 轮询 vs 中断 vs DMA：CPU 参与度对比

| 方式 | 数据通路 | CPU 参与度 | 优点 | 缺点 |
|------|----------|-----------|------|------|
| 轮询 / PIO | CPU 反复读状态寄存器，再逐字 load/store | 等待期 100% 忙等，传输期逐字搬运 | 实现简单、延迟可预测、无中断开销 | 慢设备上浪费 CPU；只在超高速设备上短轮询可降延迟（NVMe 轮询、DPDK） |
| 中断驱动 | 就绪后中断，CPU 在 ISR 中逐字搬运 | 等待期可调度其他进程；每字/每块一次中断 | CPU 利用率高 | 高速设备引发中断风暴；每次中断有保存现场开销 |
| **DMA** | 设备控制器直接读写内存 | 仅配置 DMA + 一次完成中断 | 大块传输几乎不占 CPU | 需 DMA 硬件、IOMMU/缓存一致性处理、占用总线周期 |

**DMA 传输步骤**：

1. 驱动准备缓冲区（DMA 映射、刷新 cache），把内存地址、字节数、方向写入 DMA 控制器寄存器；
2. CPU 向设备控制器写「启动」命令后转去运行其他任务，发起进程阻塞睡眠；
3. 设备控制器发起总线请求（仲裁/DMA-ACK），数据在设备与内存间直接搬运，每传一个字地址自增、计数递减（**周期窃取**会短暂占用总线）；
4. 计数归零后设备拉高中断线；CPU 进入 ISR 读状态寄存器确认成功，再唤醒等待队列（现代设备用总线主控 DMA + 分散/聚集描述符一次搬运多个不连续内存块，进一步摊薄开销）。

### 1.3 中断处理流程：上半部与下半部

```text
设备断言 IRQ → 中断控制器（PIC/APIC、MSI-X）按优先级选出向量号 → CPU 查 IDT → 跳 ISR
  ├─ 硬件保存现场（CS:RIP、RFLAGS），内核保存其余寄存器，本核中断被屏蔽
  ├─ 上半部 (hardirq)：读状态、清中断源、取少量数据、raise 下半部（不可睡眠/阻塞）
  └─► 返回前运行下半部（softirq/tasklet 原子上下文，或 workqueue/线程化 IRQ 可睡眠）→ 加工数据、唤醒进程
```

| 维度 | 上半部 (top half) | 下半部 (bottom half) |
|------|-------------------|----------------------|
| 执行上下文 | 中断上下文，本核中断被屏蔽 | softirq：中断返回途中或 `ksoftirqd`；workqueue/线程化 IRQ：进程上下文 |
| 能否睡眠 | 不能 | workqueue 与线程化 IRQ 可以；softirq/tasklet 不能 |
| 典型工作与时长 | 读状态、清中断、启动 NAPI 轮询、调度下半部；须极短（微秒级），否则丢中断、增延迟 | 数据加工、唤醒等待队列、推进协议、错误恢复；可较长 |

**中断风暴与对策**：中断率过高时 CPU 疲于 ISR，用户进程被饿死。常用手段：**中断合并**（网卡聚合多包再中断，`ethtool -C`）、**NAPI**（首包中断触发后关中断轮询收包直到空闲）、**MSI-X 多队列 + RSS** 分散到多核、用 `/proc/irq/N/smp_affinity` 把 IRQ 绑到专门核（与业务核隔离）。观测接口：`/proc/interrupts`（每 CPU 中断计数，若某设备计数全压在一个核上说明亲和性有问题）与 `/proc/softirqs`。

### 1.4 驱动程序模型：设备分类与 file_operations

- **字符设备**：字节流、顺序访问，`read/write/ioctl`，无块对齐要求，如终端 `/dev/tty`、串口、`/dev/null`。
- **块设备**：定长块、随机访问，走请求队列 + 调度器，供文件系统与页缓存使用，如 `/dev/sda`、`/dev/nvme0n1`。
- **网络设备**：报文/帧，无设备节点，经 `net_device` 与 `sk_buff` 收发、支持 NAPI，如 `eth0`、`ens33`。

**主、次设备号**：`major` 标识驱动，`minor` 标识该驱动下的实例（`ls -l /dev/sda` 可见 `8, 0`）；驱动用 `alloc_chrdev_region`/`register_chrdev_region` 申请设备号，`cdev_init`/`cdev_add` 注册，再由 `udev` 或 `mknod` 创建设备节点。**调用链**：`read(fd, buf, n)` → 系统调用入口 → `vfs_read` → 由 inode 取 `file->f_op` → 驱动的 `.read`（现代内核内部转 `read_iter`）→ 操作硬件 → `copy_to_user`。`file_operations` 是驱动的「方法表」：`.owner`（模块引用计数，打开期间禁止卸载）、`.open/.release`、`.read/.write`、`.unlocked_ioctl`、`.mmap`、`.poll`、`.llseek`；`ioctl` 命令号用 `_IO/_IOR/_IOW/_IOWR` 编码（方向 + 魔数 + 序号 + 参数大小），未知命令必须返回 `-ENOTTY`，否则 `isatty()` 等探测会误判。**为什么必须 `copy_to_user`/`copy_from_user`**：内核不能直接解引用用户指针——指针可能非法（应返回 `-EFAULT` 而非让内核崩溃）、目标页可能缺页或被换出（需要睡眠，不能在自旋锁或中断上下文调用）、SMAP 硬件禁止内核直接访问用户内存；二者返回未拷贝的字节数，非 0 即出错。**设备描述与枚举**：ARM 用**设备树 (Device Tree)**，`.dts` 编译为 `.dtb`，节点 `compatible = "vendor,device"` 与驱动 `of_match_table` 匹配后调用 `probe()`；x86 用 **ACPI**，DSDT/SSDT 以 `_HID`/`_CRS` 描述设备与资源；platform、PCI、USB、I2C 等总线构成统一的总线-设备-驱动模型。

### 1.5 I/O 软件层次与各自职责

| 层次 | 抽象职责 |
|------|----------|
| 系统调用接口 | `open/close/read/write/ioctl/mmap`，校验参数与权限并陷入内核（用户态 stdio 缓冲在此之下合并请求） |
| 与设备无关的 OS 层 (VFS、通用块层) | 命名与目录、访问控制、设备分配；缓冲与缓存；字节流 ↔ 块大小适配；错误汇总与重试；请求合并与调度 |
| 设备驱动 | 把抽象请求翻译为设备命令：寄存器编程、DMA 描述符、超时重试、电源管理；向上提供 `file_operations` 等方法表 |
| 中断处理程序 | 响应设备事件、清中断、启动下半部、唤醒等待队列（与驱动紧密配合，常被视为驱动的一部分） |
| 硬件（控制器 + 设备） | 真正执行物理 I/O |

### 1.6 缓冲、缓存与 SPOOLing

- **缓冲 (buffer)** 的四项作用：① **速度匹配**（CPU 与慢速外设之间）；② **粒度适配**（设备按块/帧传输，应用按字节读写）；③ **降低中断频率**（攒满缓冲区才中断一次）；④ **平滑突发**（生产与消费速率瞬时不平衡）。**缓冲 vs 缓存**：缓冲存放「在途数据」，缓存保存「数据的副本」以便复用；Linux 的**页缓存**同时承担两种角色。
- **三类经典结构**：**单缓冲**每块耗时 $\max(C, T) + M$（$T$：设备到内核缓冲区，$M$：内核缓冲区到用户区，$C$：计算）；**双缓冲**为 $\max(T,\, C+M)$，下一块传输与上一块处理重叠；**循环缓冲 (circular buffer)** 用 `head/tail` 指针的环形队列平滑突发，可配合 DMA 环形描述符批量提交。
- **SPOOLing (Simultaneous Peripheral Operations On-Line)**：把独占设备虚拟为共享设备。以打印为例，应用把输出写入磁盘上的 spool 目录（输出井），由后台 spooling 进程按队列依次送打印机（输入井则相反）；它用磁盘换并发，代价是额外延迟与磁盘空间。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 磁盘性能模型：寻道、旋转与传输

$$T_{access} = T_{seek} + T_{rotation} + T_{transfer},\qquad T_{rotation} = \frac{1}{2}\cdot\frac{60}{rpm}\ \text{s} = \frac{30000}{rpm}\ \text{ms},\qquad T_{transfer} = \frac{\text{bytes}}{\text{rate}}$$

一次访问由三段组成（平均旋转延迟取半周）：7200 rpm 时 $T_{rotation} \approx 4.17\,\text{ms}$。随机 4 KiB 读（平均寻道 9 ms、150 MB/s）约 $13.2\,\text{ms}$，于是 $\text{IOPS} = 1/T_{access} \approx 75.8$，吞吐 $= \text{IOPS}\times\text{块大小} \approx 303\,\text{KiB/s}$。随机 I/O 受机械延迟支配；顺序大块读时寻道与旋转被摊薄到近乎为零，吞吐趋近接口/盘片速率（150 MB/s）。机械盘上并发队列对随机读提升有限（磁头物理串行），SSD 才把队列深度真正转化为吞吐。

### 2.2 块设备调度算法

| 算法 | 策略 | 优点 | 缺点 |
|------|------|------|------|
| FCFS | 按请求到达顺序 | 公平、实现最简单 | 磁头来回摆动，寻道总量大 |
| SSTF | 每次服务离当前磁头最近的请求 | 寻道总距离大幅下降 | 远端请求可能**饥饿** |
| SCAN（电梯） | 单向扫到磁盘端点再反向扫 | 吞吐好、无饥饿 | 两端与中间柱面等待时间不均匀 |
| C-SCAN | 扫到端点后直接回到起点，不服务回程 | 各柱面等待时间更均匀 | 回程空跑，总寻道更长 |
| LOOK / C-LOOK | 到最远（最近）请求即折返，不到端点 | 比 SCAN/C-SCAN 少空跑 | 需维护有序请求集合（红黑树） |

Linux 现行调度器：`mq-deadline`（读优先 + 截止时间防写饥饿）、`BFQ`（按权重公平分配带宽）、`kyber`；NVMe 无寻道开销，通常用 `none` 直接下发到设备内部并行队列。机械盘上一切算法的本质都是**把随机访问变成局部有序访问**。

### 2.3 SSD 特性：FTL、写放大与磨损均衡

- **无寻道、无旋转**：延迟几十微秒，靠**多通道 + 多 die + 高队列深度**把并发转化为吞吐；随机读性能相对 HDD 是质变。**物理约束**：按**页编程**（读写单位常见 4~16 KiB）、按**擦除块擦除**（数百 KiB 到数 MiB）、**先擦后写**；原地更新一个已写页意味着「读整块 → 改页 → 擦除 → 写回」。
- **FTL (Flash Translation Layer)**：维护主机 LBA → 物理 PBA 的映射表，并负责**垃圾回收 (GC)**：把擦除块中仍有效的页搬到新块，再整块擦除。
- **写放大**：$WA = \dfrac{\text{实际写入闪存字节}}{\text{主机写入字节}} = \dfrac{\text{用户数据} + \text{GC 搬迁}}{\text{用户数据}}$。随机小写、盘快满、无 TRIM 都会抬高 WA；WA 越大稳态写带宽越低、寿命越短，**预留空间 (over-provisioning)** 与 TRIM 是主要缓解手段。**磨损均衡 (Wear Leveling)**：动态均衡优先写擦写次数少的块，静态均衡定期搬移冷数据；寿命常用 TBW 或 DWPD 标注，近似 $\text{可写主机总量} \approx \dfrac{\text{容量}\times \text{P/E 次数}}{WA}$。

### 2.4 零拷贝：read+write、mmap、sendfile 与 splice

$$\text{磁盘} \xrightarrow{\text{DMA}} \text{页缓存} \xrightarrow{\text{CPU 拷贝}} \text{用户缓冲区} \xrightarrow{\text{CPU 拷贝}} \text{socket 缓冲区} \xrightarrow{\text{DMA}} \text{网卡}$$

| 方案 | 上下文切换 | 拷贝次数 | CPU 拷贝 | 说明 |
|------|-----------|----------|----------|------|
| `read + write` | 4 次（2 次系统调用） | 4（2 DMA + 2 CPU） | 2 次 | 通用，用户态可加工数据 |
| `mmap + write` | 4 次（mmap + write） | 3（2 DMA + 1 CPU） | 1 次 | 页缓存映射进用户地址空间，省去内核→用户一次拷贝；有映射/缺页与信号处理成本 |
| `sendfile` | 2 次 | 2（2 DMA，需网卡 scatter-gather） | 0 次 | 数据不经用户态；不能加工内容，支持 file→socket 与 file→file |
| `splice` | 2 次 | 2（DMA） | 0 次 | 以管道为中介搬运**页引用**，可在任意两个 fd 间零拷贝，不依赖网卡 SG |

### 2.5 异步 I/O：Linux AIO 与 io_uring

先分清三种模型：**阻塞** read 在数据未就绪时让进程睡眠；**非阻塞 + `epoll`** 先返回 `EAGAIN`，就绪后再读，仍是同步拷贝；**异步 I/O** 提交后立即返回，完成时由事件通知，期间可继续提交请求。Linux 原生 AIO（`io_submit`/`io_getevents`）主要对 `O_DIRECT` 的块设备/文件有意义，不少场景会退化为同步，也不覆盖网络；glibc 的 POSIX AIO 只是用户态线程模拟。**io_uring**（Linux 5.1+）用两个共享内存环形队列解耦提交与完成：

```text
用户态 ──► SQ ring：填 SQE（opcode/fd/buf/len）并更新 sq_tail；io_uring_enter 陷入或 SQPOLL 轮询（免陷入）
内核 io_uring：内核线程/工作队列执行请求，完成后把 CQE（res/flags）写入 CQ ring
用户态 ◄── 读 CQE 并更新 cq_head：一次 enter 可批量提交与收割
```

关键设计：① **批量提交与收割**，一次系统调用处理多个请求，摊薄切换成本；② **`IORING_SETUP_SQPOLL`** 轮询提交队列，近零陷入；③ **`io_uring_register`** 预注册文件与缓冲区，免去每个请求的临时引用与映射；④ 统一覆盖文件、网络、超时、`openat` 等操作（`IORING_OP_*`）；⑤ 支持链式请求与固定缓冲区。它把「异步 + 批处理」变成了通用接口。

### 2.6 O_DIRECT 与页缓存

- **缓冲 I/O（默认，走页缓存）**：文件 ↔ 页缓存 ↔ 用户缓冲，读可命中内存；优点是命中快、预读、写合并、多进程一致视图，缺点是占内存且顺序扫描大文件会挤掉热点页。
- **`O_DIRECT`（绕过页缓存）**：直接 DMA 到用户缓冲区，偏移与长度须按块对齐（常见 512 B/4 KiB）；优点是避免双重缓存与额外 CPU 拷贝、缓存策略由应用掌控（数据库自管 buffer pool），缺点是每次都是真实设备访问、对齐严格、与页缓存混用需谨慎（`fsync` + 失效页缓存）。

默认写回模式下 `write()` 只把数据拷贝进页缓存并置脏，由回写线程按 `dirty_ratio`、`dirty_expire_centisecs` 等参数择机刷盘，`fsync()`/`O_SYNC` 才保证落盘。页缓存因此同时是缓冲与缓存：把随机小写合并成顺序大写，是文件系统性能的关键。

### 2.7 性能观测：iostat、blktrace 与 fio

| 工具 | 观测对象 | 关键指标与判读 |
|------|----------|----------------|
| `iostat -xz 1` | 每块设备 | `r_await/w_await`：从排队到完成的平均延迟（含排队），ms；`%util`：设备忙时间占比，对可并行的 SSD 会**高估**饱和度；`aqu-sz`：平均队列深度；`rkB/s,wkB/s` |
| `blktrace`/`blkparse` | 块层事件 | Q（入队）→ D（下发驱动）→ C（完成）时间线，区分延迟耗在排队、调度还是设备 |
| `fio` | 可控压测 | `--rw=randread --bs=4k --iodepth=32 --direct=1 --ioengine=io_uring`，看 IOPS、带宽与 clat 分位 |

判读原则（并可用 `vmstat 1` 观察 `si/so` 换页与 `bi/bo` 块 I/O）：`await` 远高于设备原生延迟且 `%util` 接近 100% → 设备队列饱和；`await` 高但 `%util` 低 → 可能是文件系统/锁、`O_DIRECT` 对齐或 IOMMU 问题；`si/so` 非零时，大部分 I/O 延迟其实来自换页。

---

## 3. 代码实现与模拟 (Implementation)

### 3.1 字符设备 `file_operations` 骨架（内核模块）

```c
/* sk_chrdev.c —— 字符设备骨架：file_operations + copy_to/from_user + ioctl */
#include <linux/module.h>
#include <linux/fs.h>
#include <linux/cdev.h>
#include <linux/uaccess.h>
#define DEV_NAME "solknow_demo"
#define BUF_SIZE 1024
#define SK_IOC_MAGIC 'k'
#define SK_IOC_GET_LEN _IOR(SK_IOC_MAGIC, 1, int)   /* 方向:内核→用户 + 魔数 + 序号 + 参数大小 */
#define SK_IOC_RESET   _IO(SK_IOC_MAGIC, 2)
static char kbuf[BUF_SIZE];
static size_t klen;                  /* 有效字节数；读写均以 kbuf 容量为界 */
static dev_t devno;                  /* major 标识驱动，minor 标识实例 */
static struct cdev sk_cdev;
static ssize_t sk_read(struct file *f, char __user *ubuf, size_t count, loff_t *off)
{
    size_t n;
    if (*off >= (loff_t)klen) return 0;                       /* EOF */
    n = min(count, klen - (size_t)*off);
    /* 用户指针可能非法(-EFAULT)、可能缺页睡眠：必须 copy_to_user，不可在自旋锁/中断上下文调用 */
    if (copy_to_user(ubuf, kbuf + *off, n)) return -EFAULT;
    *off += n;
    return (ssize_t)n;
}
static ssize_t sk_write(struct file *f, const char __user *ubuf, size_t count, loff_t *off)
{
    size_t n;
    if (*off >= (loff_t)sizeof(kbuf)) return -ENOSPC;
    n = min(count, sizeof(kbuf) - (size_t)*off);
    if (copy_from_user(kbuf + *off, ubuf, n)) return -EFAULT;
    *off += n;
    if ((size_t)*off > klen) klen = (size_t)*off;
    return (ssize_t)n;
}
static long sk_ioctl(struct file *f, unsigned int cmd, unsigned long arg)
{
    int len;
    switch (cmd) {
    case SK_IOC_GET_LEN: len = (int)klen;
        return copy_to_user((int __user *)arg, &len, sizeof(len)) ? -EFAULT : 0;
    case SK_IOC_RESET: klen = 0; return 0;
    default: return -ENOTTY;         /* 未知命令必须返回 -ENOTTY，否则 isatty() 等探测误判 */
    }
}
static const struct file_operations sk_fops = {
    .owner = THIS_MODULE,            /* 打开期间禁止卸载模块 */
    .read = sk_read,                 /* 现代内核内部转调 read_iter */
    .write = sk_write,
    .unlocked_ioctl = sk_ioctl,
};
/* 注册：alloc_chrdev_region → cdev_init/cdev_add 绑定 sk_fops → udev/mknod 建节点；卸载逆序 cdev_del + unregister_chrdev_region */
```

### 3.2 `sendfile` 与 `read/write` 的文件拷贝对比

```c
/* copy.c —— read/write 与 sendfile 拷贝对比：gcc -O2 -o copy copy.c
 * 用法：./copy rw|sf <src> <dst>；用 strace -c 对比两者系统调用次数 */
#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/sendfile.h>
#include <unistd.h>
#define BUF_SIZE (1 << 16)
static void die(const char *m) { perror(m); exit(EXIT_FAILURE); }
/* read + write：4 次拷贝（2 DMA + 2 CPU 拷贝）、4 次上下文切换 */
static void copy_rw(int in, int out)
{
    static char buf[BUF_SIZE];
    ssize_t n;
    while ((n = read(in, buf, sizeof(buf))) > 0) {
        if (write(out, buf, (size_t)n) != n) die("write");
    }
    if (n < 0) die("read");
}
/* sendfile：2 次 DMA 拷贝、2 次上下文切换，数据不经用户态 */
static void copy_sf(int in, int out)
{
    off_t off = 0;
    for (;;) {
        ssize_t n = sendfile(out, in, &off, 1 << 20);
        if (n < 0) die("sendfile");
        if (n == 0) break;           /* 读到 EOF */
    }
}
int main(int argc, char **argv)
{
    if (argc != 4) { fprintf(stderr, "usage: %s rw|sf <src> <dst>\n", argv[0]); return 1; }
    int in = open(argv[2], O_RDONLY), out = open(argv[3], O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (in < 0 || out < 0) die("open");
    if (argv[1][0] == 'r') copy_rw(in, out); else copy_sf(in, out);
    return close(in) | close(out);
}
```

### 3.3 磁道调度模拟：FCFS / SSTF / SCAN / LOOK / C-SCAN / C-LOOK

```c
/* disk_sched.c —— 磁头调度模拟：柱面 0..199，磁头初始 53，初始方向朝大柱面号
 * gcc -O2 -o disk_sched disk_sched.c && ./disk_sched */
#include <stdio.h>
#include <stdlib.h>
#include <limits.h>
#define DISK_SIZE 200
static int req[] = {98, 183, 37, 122, 14, 124, 65, 67}, n = sizeof(req) / sizeof(req[0]);
static int cmp(const void *a, const void *b)
{
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}
/* FCFS：按到达顺序服务 */
static int fcfs(int head)
{
    int total = 0, cur = head;
    for (int i = 0; i < n; i++) { total += abs(req[i] - cur); cur = req[i]; }
    return total;
}
/* SSTF：每步贪心选择离磁头最近的未服务请求 */
static int sstf(int head)
{
    int done[8] = {0}, total = 0, cur = head;
    for (int k = 0; k < n; k++) {
        int best = -1, bestd = INT_MAX;
        for (int i = 0; i < n; i++) {
            if (done[i]) continue;
            int d = abs(req[i] - cur);
            if (d < bestd) { bestd = d; best = i; }
        }
        done[best] = 1; total += bestd; cur = req[best];
    }
    return total;
}
/* 向大柱面号扫描：look=1 到最远请求即折返；circular=1 为 C-SCAN/C-LOOK（只向上服务） */
static int sweep_up(int head, int look, int circular)
{
    int s[8], total = 0, cur = head, split = 0;
    for (int i = 0; i < n; i++) s[i] = req[i];
    qsort(s, n, sizeof(int), cmp);
    while (split < n && s[split] < head) split++;      /* s[0..split-1] < head <= s[split..] */
    for (int i = split; i < n; i++) { total += s[i] - cur; cur = s[i]; }   /* 上行段 */
    if (split == 0) return look ? total : total + (DISK_SIZE - 1 - cur);
    if (circular) {
        if (look) { total += cur - s[0]; cur = s[0]; for (int i = 1; i < split; i++) { total += s[i] - cur; cur = s[i]; } }
        else { total += (DISK_SIZE - 1 - cur) + (DISK_SIZE - 1); cur = 0; for (int i = 0; i < split; i++) { total += s[i] - cur; cur = s[i]; } }
    } else {
        if (!look) { total += (DISK_SIZE - 1 - cur); cur = DISK_SIZE - 1; }
        for (int i = split - 1; i >= 0; i--) { total += cur - s[i]; cur = s[i]; }
    }
    return total;
}
int main(void)
{
    int head = 53;
    printf("head=%d, queue:", head);
    for (int i = 0; i < n; i++) printf(" %d", req[i]);
    printf("\nFCFS=%d\nSSTF=%d\nSCAN=%d\nLOOK=%d\nC-SCAN=%d\nC-LOOK=%d\n",
           fcfs(head), sstf(head), sweep_up(head, 0, 0), sweep_up(head, 1, 0),
           sweep_up(head, 0, 1), sweep_up(head, 1, 1));
    return 0;
}
```

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：五种磁盘调度算法的寻道距离对照

**题目**：柱面范围 0~199，磁头初始在 53 并朝大柱面号移动，请求队列为 `98, 183, 37, 122, 14, 124, 65, 67`。求 FCFS、SSTF、SCAN、LOOK、C-SCAN、C-LOOK 的寻道总距离，并指出 SSTF 的隐患。

<details>
<summary>Check Solution</summary>

- **FCFS**：53→98→183→37→122→14→124→65→67，$45+85+146+85+108+110+59+2 = \mathbf{640}$。
- **SSTF**：53→65→67→37→14→98→122→124→183，$12+2+30+23+84+24+2+59 = \mathbf{236}$。
- **SCAN**（上扫到 199 再折返）：上行 $146$，折返后 $199-37=162$、$37-14=23$，合计 $\mathbf{331}$。
- **LOOK**（到最远请求 183 即折返）：上行 $130$，折返 $183-37=146$、$37-14=23$，合计 $\mathbf{299}$。
- **C-SCAN**（扫到 199 回到 0，回程不服务）：$146 + 199 + (0\to14\to37=37) = \mathbf{382}$。
- **C-LOOK**（到 183 后直接跳最低请求 14）：$130 + (183-14) + (37-14) = \mathbf{322}$。
- **SSTF 隐患**：每次只选最近请求，若新请求不断出现在磁头附近，远端柱面（如 183）可能长期得不到服务而**饥饿**；SCAN/LOOK 用单调扫描保证有界等待。结果与 3.3 节程序输出一致（640 / 236 / 331 / 299 / 382 / 322）；LOOK 比 SCAN 少的 32，正是走向端点 199 与 0 附近的无用空跑。

</details>

### 例题 2：磁盘性能模型与 IOPS 估算

**题目**：某 7200 rpm 机械盘，平均寻道时间 9 ms，持续传输率 150 MB/s。求：（1）随机读一个 4 KiB 块的平均访问时间与 IOPS；（2）随机 4 KiB 读的吞吐；（3）顺序读完 1 GiB 与随机 4 KiB 读完 1 GiB 各需多久？

<details>
<summary>Check Solution</summary>

（1）$T_{rotation} = 30000/7200 \approx 4.167\,\text{ms}$，$T_{transfer} = 4096/(150\times10^6)\,\text{s} \approx 0.027\,\text{ms}$，故 $T_{access} = 9 + 4.167 + 0.027 \approx 13.19\,\text{ms}$，$\text{IOPS} = 1/0.01319 \approx \mathbf{75.8}$。
（2）吞吐 $= 75.8 \times 4\,\text{KiB} \approx 303\,\text{KiB/s} \approx \mathbf{0.30\,\text{MB/s}}$。随机小 I/O 的 99% 时间花在寻道与旋转，传输仅占约 0.2%。
（3）1 GiB $= 262144$ 个 4 KiB 块。随机读完需 $262144 \times 0.01319\,\text{s} \approx 3458\,\text{s} \approx \mathbf{57.6\,\text{min}}$；顺序读时寻道与旋转被摊薄，吞吐趋近 150 MB/s，耗时 $\approx 1073741824/150\times10^6 \approx \mathbf{7.2\,\text{s}}$。二者相差约 480 倍——这正是「顺序 I/O 远快于随机 I/O」的定量表达，也是日志结构、LSM 树与预读存在的理由。

</details>

### 例题 3：缓冲如何降低中断频率与 CPU 开销

**题目**：串口以 115200 baud、8N1（每字节 10 bit）传输，每次中断完整处理耗时 $5\,\mu\text{s}$。（1）逐字节中断时的中断率与 CPU 占用率？（2）带 16 字节 FIFO、阈值 8 字节中断时呢？（3）改用 DMA 每次搬运 4 KiB 块呢？

<details>
<summary>Check Solution</summary>

（1）字节速率 $= 115200/10 = 11520\,\text{B/s}$，逐字节中断率 $11520\,\text{次/s}$，CPU 时间 $= 11520 \times 5\,\mu\text{s} = 57.6\,\text{ms/s}$，占单核 **5.76%**。
（2）每 8 字节中断一次：中断率 $= 1440\,\text{次/s}$，CPU 时间 $= 7.2\,\text{ms/s}$，占单核 **0.72%**，降为原来的 $1/8$——缓冲把 N 次中断合并为一次，中断开销近似按 $1/N$ 缩小，这就是「降低中断频率」的定量含义。
（3）DMA 以 4 KiB 为单位：中断率 $= 11520/4096 \approx 2.8\,\text{次/s}$，中断开销可忽略；CPU 只在块完成时处理一次数据（仍可能有 DMA 缓冲区到页缓存的拷贝）。代价是需要 DMA 控制器与内存缓冲区，首字节延迟也从「立即中断」变成「等攒满一块」——**缓冲总是在中断开销与延迟之间做权衡**。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：中断上下半部划分与中断风暴处置

**题目**：10 GbE 网卡满负载下每秒收到约 147 万个小包（64 B 线速）。若每包触发一次硬中断、ISR 耗时 $2\,\mu\text{s}$，会占满几个 CPU 核？上半部应做与不应做哪些事？如何用 NAPI 与中断亲和性降开销？`/proc/interrupts` 显示网卡中断全集中在 CPU 0，如何排查调整？

<details>
<summary>Check Solution</summary>

中断开销 $= 1.47\times10^6 \times 2\,\mu\text{s} = 2.94\,\text{s/s}$，需约 **3 个 CPU 核**全部用于进中断，用户态被饿死。
**上半部**：读状态确认中断来源、清中断源（否则中断线保持有效形成风暴）、记录统计、启动 NAPI 轮询或调度下半部后立即返回。**不能**睡眠、获取可能睡眠的锁、长时间拷贝或跑协议栈、`copy_to_user`（可能缺页）。
**NAPI**：首包触发一次硬中断 → ISR 关闭该队列中断并挂入 NAPI 轮询列表（softirq 下半部）→ 轮询批量收包直到空或达预算 → 重新开中断，把「每包一次中断」变成「每批一次中断」，中断率降到每秒数千次。再用多队列 **RSS** 把流哈希到不同队列、MSI-X 为每队列分配独立向量，并以 `/proc/irq/N/smp_affinity` 绑到不同核实现水平扩展；需要睡眠的长任务改用 workqueue 或线程化 IRQ（`request_threaded_irq`）。
**`/proc/interrupts` 排查**：① `ethtool -l eth0`、`ethtool -x eth0` 确认多队列与 RSS 是否启用；② 检查 `/proc/irq/<IRQ>/smp_affinity` 与 `irqbalance`，手动把掩码分散到各核或启用 RPS/RFS；③ 避免把 IRQ 绑到与业务线程相同的核，减少 cache 与调度干扰。

</details>

### 练习 2：SSD 写放大与寿命估算

**题目**：480 GB SSD 的闪存 P/E 次数为 3000，实测写放大 $WA = 3$，业务每天写入 100 GB。（1）估算主机可写总量 TBW 与寿命年数；（2）若 TRIM 与预留空间使 $WA$ 降到 1.5，寿命变为多少？（3）为什么随机小写比例越高 $WA$ 越大？

<details>
<summary>Check Solution</summary>

（1）闪存侧总写入量 $= 480\,\text{GB}\times3000 = 1440\,\text{TB}$，主机侧 $\text{TBW} = 1440/WA = 1440/3 = \mathbf{480\,TB}$。每天 0.1 TB → $480/0.1 = 4800$ 天，约 **13.2 年**。
（2）$WA = 1.5$ 时 $\text{TBW} = 1440/1.5 = \mathbf{960\,TB}$，寿命约 **26.3 年**。写放大减半则寿命翻倍——减少 GC 搬迁与留足预留空间比单纯堆容量更有效。
（3）SSD 按页写、按块擦。随机 4 KiB 写会打散到许多擦除块，使每块内「有效页与无效页混杂」，GC 必须先搬有效页再整块擦除，额外写入随杂散程度上升；顺序大写可整块写满、整块作废，GC 搬迁最少。盘越满空闲块越少，GC 越频繁，$WA$ 进一步恶化；TRIM 提前标记无效页、over-provisioning 提供空闲池都能缓解。

</details>

### 练习 3：零拷贝的拷贝量与切换次数

**题目**：将 8 GiB 文件经 10 GbE（线速 1.25 GB/s）发送，每次系统调用处理 64 KiB。（1）`read + write` 共多少次系统调用与上下文切换？CPU 拷贝多少字节？（2）`sendfile` 呢？（3）若单核 `memcpy` 有效带宽 10 GB/s，两种方式的 CPU 拷贝时间各是多少、占满线速发送时间的比例是多少？

<details>
<summary>Check Solution</summary>

块数 $= 8\,\text{GiB}/64\,\text{KiB} = 131072$。

（1）`read + write` 每块两次系统调用 → $2\times131072 = \mathbf{262144}$ 次系统调用；按零拷贝文献的计数（每次系统调用一对进出）为每块 4 次上下文切换，共 **524288 次**；CPU 拷贝 $= 8\,\text{GiB}\times2 = \mathbf{16\,GiB}$（页缓存→用户缓冲、用户缓冲→socket 缓冲）。
（2）`sendfile` 每块一次系统调用 → **131072 次**系统调用、每块 2 次上下文切换（共 262144 次）；数据由页缓存经 DMA 直达网卡（scatter-gather），CPU 拷贝为 **0** 字节（若网卡不支持 SG 仍需 1 次拷贝，主流万兆网卡均支持）。
（3）`read + write` 的 CPU 拷贝时间 $= 16\,\text{GiB}/10\,\text{GB/s} \approx 1.72\,\text{s}$，`sendfile` 为 0；线速发送 8 GiB 需 $8\,\text{GiB}/1.25\,\text{GB/s} \approx 6.87\,\text{s}$，故 `read + write` 的纯拷贝就吃掉约 $1.72/6.87 \approx \mathbf{25\%}$ 的单核时间。这正是 Nginx、Kafka、CDN 等高吞吐代理普遍使用 `sendfile`/`splice` 的原因。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- 中断、特权级与阻塞唤醒的通用机制见[操作系统原理](/docs/cs/os/index)；块设备之上如何组织文件与日志见[文件系统原理](/docs/cs/os/file-systems)；页缓存与缺页处理见[内存管理](/docs/cs/os/memory-management)；虚拟化中的 virtio、vhost 与 SR-IOV 复用本页的 DMA 与中断模型，见[虚拟化原理](/docs/cs/cloud/virtualization)；容器 I/O 路径与存储卷见[容器与编排](/docs/cs/cloud/containers-and-orchestration)。
