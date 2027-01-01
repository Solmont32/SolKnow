---
title: 进程间通信 (Inter-Process Communication)
description: 管道、信号、消息队列、共享内存、信号量与 UNIX 域套接字的分类学、机制量化、拷贝次数对比与完整 C 实现
---

# 进程间通信：隔离与共享的七种桥梁

> **教材化导言**：fork 与 exec 给了进程彼此隔离的地址空间——隔离换来了故障防护与安全边界，也意味着进程之间再也不能像线程那样直接读写共享变量，一切数据交换与事件通知都必须经由操作系统提供的**显式通道**。本页主线分四层：先说明隔离为何使 IPC 成为必需，并对七种原语（管道、FIFO、信号、消息队列、共享内存、信号量、UNIX 域套接字）做分类学总表；再逐个拆解内核机制与量化开销，落到「传输 1 GiB 时各原语的拷贝次数与吞吐量级」的选型对比；最后配套完整 C 实现与例题。学习目标有三：其一，能说出每种原语的生命周期、命名方式、数据形态与内建同步语义；其二，能对一次 IPC 传输拆解拷贝次数、系统调用次数与唤醒次数并做数量级估算；其三，能针对给定场景（字节流 / 消息 / 大块数据 / 事件通知）选出合适原语并配套正确的同步手段。前置知识：[进程与线程](/docs/cs/os/processes-threads)中的 fork/exec 与上下文切换、[同步与死锁](/docs/cs/os/synchronization)中的互斥与信号量。

<KnowledgeCard type="info" title="核心定义：IPC 的分类学">

**进程间通信 (Inter-Process Communication, IPC)** 是操作系统为**互相隔离的进程**提供的、经内核仲裁的数据交换与事件通知机制。可沿三个正交维度分类：按**数据形态**分——**字节流**（管道、FIFO、UNIX 流式套接字：无边界、有序、可靠）、**消息**（System V/POSIX 消息队列：有边界、可带优先级）、**共享内存**（同一批物理页映射进各进程：零拷贝、形态任意）；按**命名**分——**匿名**（管道，只能经 fork 继承）与**命名**（FIFO 的路径名、消息队列与共享内存的 key/名字，无亲缘关系的进程也能定位）；按**同步语义**分——**内建阻塞**（管道与套接字：写满阻塞、读空阻塞，流控做进内核）与**需外部同步**（共享内存：内核不仲裁读写，必须自备信号量或互斥锁）。

**不变量一（隔离-通信权衡）**：原语越接近共享内存，数据拷贝越少、吞吐越高，但同步责任越重——管道把流控做进内核，共享内存把互斥完全留给程序员，消息队列用消息边界换回一部分便利性。

**不变量二（阻塞语义）**：管道与流式套接字在「缓冲区满时写」与「缓冲区空时读」两个方向上都阻塞——阻塞不是缺陷，而是**内建流控 (flow control)** 的来源；当读端全部关闭，写端的 write 不再阻塞而是触发 SIGPIPE / EPIPE，这条边界是流控的终点。

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 从 fork 的地址空间隔离说起——为什么需要显式 IPC 通道

`fork()` 之后，父子页表先指向同一批物理页并标记只读（写时复制 COW，细节见[内存管理](/docs/cs/os/memory-management)）；任一方写入即触发缺页，内核复制该页，此后两个地址空间彻底独立。`exec()` 更是直接销毁旧映像。于是进程与线程形成根本对照：线程直接读写共享变量、配语言层同步即可（对照表见[进程与线程](/docs/cs/os/processes-threads)）；进程之间必须经内核中转或显式共享映射，换来的是故障隔离。隔离的代价是**协作的数据必须显式搬运**，进程对协作的需求可归为五类，正好对应七种原语：

| 需求 | 例子 | 首选原语 |
|------|------|----------|
| 数据传输（字节流） | shell 的 `cmd1 | cmd2` | 管道 / FIFO / UNIX 域套接字 |
| 数据传输（消息） | 任务队列、优先级投递 | 消息队列 |
| 大块数据共享 | 数据库缓冲池、模型权重 | 共享内存 |
| 事件通知 | 子进程退出、超时 | 信号 |
| 资源传递 / 互斥协调 | 传递已打开的 fd；有界缓冲 | SCM_RIGHTS / 信号量 |

关键的结构性事实：**除共享内存外，所有原语都至少拷贝两次数据**——发送方用户缓冲区 → 内核缓冲区 → 接收方用户缓冲区。第 2.6 节的全部量化都建立在这条路径上。

### 1.2 七种原语的分类学总表

| 原语 | 生命周期 | 命名 / 寻址 | 数据形态 | 同步语义 | 性能量级 |
|------|----------|------------|----------|----------|----------|
| 匿名管道 pipe | 随 fd（进程退出即消失） | 无名，只能 fork 继承 | 字节流，无边界 | 内建阻塞流控 | GB/s |
| FIFO（命名管道） | 名字持久于文件系统，数据不持久 | 文件系统路径名 | 字节流 | 内建阻塞 + open 阶段握手 | GB/s |
| 信号 | 即时事件，标准信号不排队 | 按 pid（或进程组） | 极有限（sigqueue 的 sigval） | 异步打断，无数据通道 | 事件级，纳秒触发 |
| System V / POSIX 消息队列 | 内核持久，显式删除或随重启消失 | SysV key / POSIX 名字 | 有边界消息 + 优先级 | 收发阻塞可配，可非阻塞 | 数百 MB/s |
| 共享内存 | 显式创建 / 删除 | SysV key / POSIX 名字 / 匿名映射 | 任意 | **无内建同步**，须配信号量 | memcpy 级（10+ GB/s） |
| 信号量 | 内核持久 | SysV key / POSIX 名字 | 不传数据，只传同步 | 计数 + 阻塞唤醒 | 同步级 |
| UNIX 域套接字 | 随 socket fd | 路径名（或 Linux 抽象名字） | 流 / 数据报 | 内建阻塞流控 | GB/s |

读表的三个要点：① 信号与信号量**不搬运数据**，前者通知事件、后者传递「许可」；② 「内核持久」指名字与缓冲在进程退出后仍存在（重启即失），与磁盘持久无关；③ 越往下（越接近共享内存），拷贝越少、同步责任越重——正是核心定义里的不变量一。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 管道与 FIFO：内核环形缓冲区与流控

- **管道语义**：`pipe(fds)` 返回一对 fd——`fds[1]` 写、`fds[0]` 读，数据单向流动，两条管道才能拼出双工；内核实现是一圈**按页组织的环形缓冲区**。
- **容量与流控**：Linux 默认 64 KiB（16 页 × 4 KiB），可用 `fcntl(fd, F_SETPIPE_SZ, n)` 调整；写满则 write 阻塞（或 `O_NONBLOCK` 时返回 `EAGAIN`）——流控让快生产者被内核强制降速到消费者速率。
- **原子写保证**：`PIPE_BUF = 4096`。不超过 `PIPE_BUF` 的写是**原子的**——多个写者交错写入也不会被撕裂；超过则可能被拆成多段、与其他写者交错（本页 3.1 例程每次只写一小串，天然满足）。
- **EOF 语义**：`read` 返回 0 当且仅当**所有写端 fd 已关闭**——这也是「用不到的 fd 必须关」的原因（见 3.1 的 close 注释）。FIFO 的差异只在命名与握手：`mkfifo` 创建文件系统名字，无亲缘进程都能 `open`，且默认 flag 下 open 本身会阻塞等待对端（详见练习 2）；`splice` 则可在管道间或管道与套接字间只搬运**页引用**而不拷贝数据，是 `sendfile` 与 nginx 管道优化的基础。

### 2.2 信号：异步打断语义与处理器约束

信号是**控制流级别的通知**，不是数据通道：内核在**返回用户态的必经之路上**检查 pending 位图，若有未屏蔽信号，就把用户栈改造成「返回到处理器函数」的样子执行。因此信号处理**打断的是任意一条指令流**，这正是它一切约束的根源。

| 信号 | 编号 (x86-64) | 默认动作 | 可捕获 / 忽略 | 典型来源 |
|------|------|----------|--------------|----------|
| SIGINT | 2 | 终止 | 可 | 终端 Ctrl-C |
| SIGKILL | 9 | 终止 | **不可**（不可捕获、不可阻塞） | `kill -9` |
| SIGPIPE | 13 | 终止 | 可 | 向无读者的管道写 |
| SIGTERM | 15 | 终止 | 可 | `kill` 默认 |

三条必须内化的语义：

1. **不排队**：标准信号只有「有 / 无」一个位，同类信号在处理前重复到达会被合并，计数不可靠——需要排队与计数时用 POSIX 实时信号（`SIGRTMIN..SIGRTMAX`，可 `sigqueue` 携带一个 sigval）。另注意同步信号（SIGSEGV/SIGFPE，由本进程指令触发、可精确归因）与异步信号（SIGTERM/SIGCHLD，与执行流无关）的区分。
2. **async-signal-safe 约束**：处理器里只能调用该安全清单内的函数（完整清单见 `man 7 signal-safety`，实践守则见 3.3）。

**sigaction 对 signal 的优势**：`signal()` 的语义历史上各 Unix 分歧（处理器是否被自动重置、被打断的慢系统调用是否自动重启），而 `sigaction()` 把两件事显式化——`sa_mask` 指定处理期间额外屏蔽哪些信号、`sa_flags` 明确 `SA_RESTART` / `SA_NOCLDWAIT` 等行为；可移植代码一律用 sigaction。

### 2.3 System V / POSIX 消息队列：边界与优先级

与管道的本质差异是**保留消息边界**并支持**优先级**：

- **System V**：`msgget(key)` / `msgsnd` / `msgrcv`。每条消息带正整数 `mtype`，接收方可按类型挑选；单条默认上限 `msgmax = 8 KiB`，单队列默认容量 `msgmnb = 16 KiB`。
- **POSIX**：`mq_open("/name")` / `mq_send` / `mq_receive`。消息带 `unsigned prio`，队列按优先级出队（高先出、同级 FIFO）；可用 `mq_notify` 注册「空队列来消息」时的通知（信号或回调线程）。

与管道逐项对比：管道是无边界字节流（接收方要自己做协议分帧），消息队列天然保边界、可按类型/优先级挑选、可用 `mq_getattr` 查询深度而无需读走数据；代价是每条消息带元数据、默认单条上限小（8 KiB），传大块数据远不如管道与共享内存。消息队列的阻塞 / 非阻塞（`O_NONBLOCK` / `IPC_NOWAIT`）与管道一致。

### 2.4 共享内存：零拷贝路径与同步责任

三条 API 路线殊途同归——把同一批物理页映射进多个进程的页表：**System V**（`shmget(key, size, IPC_CREAT)` + `shmat`，最古老、`ipcs -m` 可见但 key 数字不直观）；**POSIX**（`shm_open("/name")` + `mmap(MAP_SHARED)`，对象落在 tmpfs `/dev/shm`，像文件一样 ftruncate / unlink）；**匿名映射**（`mmap(MAP_SHARED | MAP_ANONYMOUS)` + fork，只限亲缘进程、最简单——第 3.2 节用的是 POSIX 路线）。

- **零拷贝路径**：建立共享只需为每个进程写入若干 PTE（指向同一物理页），之后双方读写就是普通 `load/store`，**不再经过内核**。
- **Cache / TLB 一致性**：物理内存的缓存一致性由硬件协议（MESI）自动保证，软件无需刷新；两个进程用**不同虚拟地址**映射同一物理页，各自 TLB 项互不干扰，不存在 shootdown。要警惕的是**伪共享 (False Sharing)**——两个进程各自「独占」的变量若落进同一 64 B 缓存行，该行会在核间反复弹跳、吞掉并行度（对齐到缓存行即可消除）。
- **必须配套同步**：内核完全不仲裁对共享页的读写——没有信号量 / 互斥锁，两个进程的写必然互相踩踏（竞态条件与生产者-消费者的正确写法见[同步与死锁](/docs/cs/os/synchronization)；跨进程版实现见本页 3.2）。

### 2.5 UNIX 域套接字：为什么比 TCP 环回快

`socket(AF_UNIX, SOCK_STREAM)` 是本机进程间的套接字：API 与网络套接字完全同构（bind / listen / accept / connect），地址是文件系统路径名（Linux 另支持 `\0` 开头的抽象名字，不落盘）。**比 `127.0.0.1` 环回 TCP 快**的结构原因：环回 TCP 仍要走完整协议栈——构造 IP/TCP 头、计算与校验校验和、维护序号与重传计时器、执行拥塞控制；而 UNIX 域套接字的数据只在一个内核缓冲区到另一个之间复制，**没有任何协议处理**——本机通信的「可靠、有序、不丢」由内核直接保证，协议栈的全部工作都是纯开销。

**SCM_RIGHTS 传递 fd**：`sendmsg` / `recvmsg` 的辅助数据 (cmsg) 可以把一个进程已打开的 fd 送进另一个进程——内核在接收方的 fd 表里**重新分配一个编号并指向同一 file 描述**（本质是受控的 dup）。两个经典用途：把监听 socket 交给 worker 进程（平滑重启不丢连接）、把一个已连接的 socket 本身经另一个连接传递（连接迁移）。**流 vs 数据报**：`SOCK_STREAM` 无边界，`SOCK_DGRAM` 保留消息边界且不保证送达顺序以外语义（本机一般可靠）。

### 2.6 传输 1 GiB 数据：各原语的拷贝次数与吞吐量级

设任务：进程 A 把 1 GiB 数据交给进程 B。以 64 KiB 为分块，逐原语拆解（ syscall 固定开销按 $10^{2}$ ns 量级计）：

| 原语 | 每字节拷贝次数 | syscall 次数（写 + 读） | 一次性 / 额外成本 | 吞吐量级 (x86-64 Linux) |
|------|------|------|------|------|
| 管道 | 2（user → 管道页 → user） | $2^{14} + 2^{14} = 32768$ | 满时睡眠 / 唤醒切换 | 2 ~ 5 GB/s |
| 管道 + splice | 0 ~ 1（页引用搬家） | 同上量级 | 只适用于管道↔管道 / 管道↔socket | 接近内存带宽 |
| UNIX 流套接字 | 2 | 32768 | 无协议栈开销 | 2 ~ 5 GB/s |
| 消息队列（SysV） | 2 + 每条元数据 | 每条 ≤ 8 KiB → 块数 ×8 | 上限与队列配额 | 数百 MB/s |
| 共享内存 | **0**（读方按需访问） | 1 次 `shm_open` + mmap（各进程一次） | 须配信号量；伪共享风险 | ≈ memcpy，10+ GB/s |

三个结论：① **拷贝次数主导吞吐**——共享内存是唯一零拷贝原语，大数据传输的赢家；② syscall 次数 = 块数 × 2，**块越大分摊越好**，但超过管道容量（64 KiB）单次 write 可能被拆段；③ 信号与信号量不搬运数据（只传事件与许可），量级是纳秒到微秒，不在同一维度上参与吞吐对比。

### 2.7 epoll 与 IPC 的组合：事件驱动的进程模型

真实系统的进程往往**同时等待多个 IPC 端点**：若干条管道、若干个套接字。select / poll 每次调用都要把整个 fd 集合拷进内核再线性扫描（$O(n)$ 每次）；epoll 把注册与等待拆开——`epoll_ctl` 一次注册，内核在事件发生时把 fd 挂入**就绪链表**，`epoll_wait` 只返回就绪者（$O(\text{就绪数})$，机制细节见[I/O 管理与设备驱动](/docs/cs/os/io-subsystem)）。与 IPC 的组合要点：管道读端、FIFO、UNIX 域套接字都能 `EPOLLIN` / `EPOLLOUT` 注册；**对端关闭**表现为 `EPOLLHUP` / `EPOLLRDHUP`（read 侧收到 0 字节 EOF，写侧则是 2.6 的 SIGPIPE/EPIPE，两边要分别处理）。由此得到经典模型：**主进程 accept / 解析，worker 进程经 UNIX 域套接字收任务，主进程用 epoll 同时监听新连接与 worker 的回包**——nginx 的多进程架构即此骨架（事件循环在网络侧的展开见[计算机网络总览](/docs/cs/network/index)与[应用层](/docs/cs/network/application-layer)）。

---

## 3. 代码实现 (Implementation)

### 3.1 pipe + fork 的父子通信（close 语义与 SIGPIPE）

```c
/* pingpong.c —— 两条单工管道拼出父子双工通信
 * 编译：cc -O2 -Wall pingpong.c -o pingpong && ./pingpong
 */
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>
static void write_all(int fd, const char *msg) {
    const char *p = msg;
    size_t left = strlen(msg) + 1;             /* 连同结尾 '\0' 一起发 */
    while (left > 0) {
        ssize_t n = write(fd, p, left);
        if (n < 0) {
            if (errno == EINTR) continue;      /* 被信号打断：重写即可 */
            perror("write");                   /* 对端已关且忽略 SIGPIPE 时得到 EPIPE */
            exit(1);
        }
        p += n; left -= (size_t)n;            /* 部分写：管道可能半途写满 */
    }
}
int main(void) {
    int ptoc[2], ctop[2];                       /* ptoc：父→子；ctop：子→父 */
    if (pipe(ptoc) < 0 || pipe(ctop) < 0) { perror("pipe"); return 1; }
    signal(SIGPIPE, SIG_IGN);                   /* 写无读者的管道不再被默认动作杀死，改由 write 返回 -1/EPIPE 报告 */
    pid_t pid = fork();
    if (pid == 0) {                             /* ---- 子进程 ---- */
        close(ptoc[1]);                         /* 用不到的写端必须关：否则父进程关掉自己的写端后，read 也永远等不到 EOF */
        close(ctop[0]);                         /* 同理关闭用不到的读端 */
        char buf[64];
        ssize_t n = read(ptoc[0], buf, sizeof buf);  /* 阻塞直到父进程写入 */
        if (n <= 0) _exit(1);
        printf("child  received: %s\n", buf);
        write_all(ctop[1], "pong from child");
        close(ptoc[0]); close(ctop[1]);         /* 全部端口关闭，父进程 read 得到 EOF */
        _exit(0);
    }
    /* ---- 父进程 ---- */
    close(ptoc[0]); close(ctop[1]);             /* 各自只留一读一写 */
    write_all(ptoc[1], "ping from parent");
    char buf[64];
    ssize_t n = read(ctop[0], buf, sizeof buf); /* 等子进程应答 */
    if (n > 0) printf("parent received: %s\n", buf);
    close(ptoc[1]);                             /* 关闭最后一个写端：对端 read 将返回 0 */
    int status = 0;
    waitpid(pid, &status, 0);                   /* 回收子进程，避免僵尸 */
    printf("child exit=%d\n", WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    return 0;
}
```

### 3.2 POSIX 共享内存 + 信号量：有界缓冲生产者-消费者

```c
/* shm_bounded.c —— 跨进程生产者-消费者：环形队列放在共享内存里
 * 编译：cc -O2 -Wall shm_bounded.c -o shm_bounded -lrt && ./shm_bounded
 * （glibc >= 2.34 的系统可省略 -lrt）
 */
#include <fcntl.h>
#include <semaphore.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>
#define SLOTS 8        /* 环形队列槽数 */
#define ITEMS 4096     /* 待生产的数据总量 */
typedef struct {
    sem_t mutex;           /* 互斥：保护 head/tail 与槽位（pshared=1） */
    sem_t empty;           /* 同步：空槽数，初值 SLOTS */
    sem_t full;            /* 同步：已填槽数，初值 0 */
    long buf[SLOTS];      /* 环形队列本体：就在共享页里，读写零拷贝 */
    unsigned head, tail;   /* 生产 / 消费游标 */
} shm_t;
int main(void) {
    shm_unlink("/bounded");          /* 清掉上次运行的残留（ENOENT 可忽略） */
    int fd = shm_open("/bounded", O_CREAT | O_EXCL | O_RDWR, 0600);
    if (fd < 0) { perror("shm_open"); return 1; }
    if (ftruncate(fd, sizeof(shm_t)) != 0) { perror("ftruncate"); return 1; }
    shm_t *sh = mmap(NULL, sizeof(shm_t), PROT_READ | PROT_WRITE,
                     MAP_SHARED, fd, 0);      /* MAP_SHARED：写入对另一进程立即可见 */
    if (sh == MAP_FAILED) { perror("mmap"); return 1; }
    sem_init(&sh->mutex, 1, 1);          /* 信号量本体也放共享内存里；pshared=1 声明跨进程可用 */
    sem_init(&sh->empty, 1, SLOTS);
    sem_init(&sh->full, 1, 0); sh->head = sh->tail = 0;
    pid_t pid = fork();
    if (pid == 0) {                          /* ---- 子进程 = 消费者 ---- */
        for (long i = 0; i < ITEMS; i++) {
            sem_wait(&sh->full);             /* ① 先等数据：空则在此睡眠 */
            sem_wait(&sh->mutex);            /* ② 再进临界区 */
            long item = sh->buf[sh->tail];
            sh->tail = (sh->tail + 1) % SLOTS;
            sem_post(&sh->mutex);            /* ③ 尽早离开临界区 */
            sem_post(&sh->empty);            /* ④ 通知生产者腾出了空槽 */
            if (item != i) _exit(1);          /* 顺序即正确性：乱序即失败 */
        }
        _exit(0);
    }
    for (long i = 0; i < ITEMS; i++) {      /* ---- 父进程 = 生产者 ---- */
        sem_wait(&sh->empty);               /* 先等空槽：满则睡眠 */
        sem_wait(&sh->mutex);
        sh->buf[sh->head] = i;              /* 直接写共享页：零拷贝 */
        sh->head = (sh->head + 1) % SLOTS;
        sem_post(&sh->mutex);
        sem_post(&sh->full);                /* 通知消费者有新数据 */
    }
    int status = 0; waitpid(pid, &status, 0);
    printf("produced & consumed %d items, exit=%d\n",
           ITEMS, WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    sem_destroy(&sh->mutex); sem_destroy(&sh->empty); sem_destroy(&sh->full);
    munmap(sh, sizeof(shm_t));
    shm_unlink("/bounded");                  /* 名字若不清理，会留在 /dev/shm */
    return WIFEXITED(status) && WEXITSTATUS(status) == 0 ? 0 : 1;
}
```

> **P 操作次序是生死线**：同步信号量（`empty`/`full`）必须在互斥信号量（`mutex`）之前申请，否则满缓冲时生产者会「抱着互斥锁睡觉」，消费者进不了临界区腾空槽——死锁。推演见[同步与死锁](/docs/cs/os/synchronization)。

### 3.3 信号处理器安全清单

```c
/* sigsafe.c —— 处理器内只做 async-signal-safe 的事
 * 编译：cc -O2 -Wall sigsafe.c -o sigsafe
 */
#include <signal.h>
#include <stdio.h>
#include <unistd.h>
static volatile sig_atomic_t stop = 0;  /* 处理器与主循环间唯一可靠的共享变量 */
static void on_term(int signo) {
    (void)signo;
    stop = 1;                           /* 对 sig_atomic_t 的赋值在实践中原子 */
    write(STDOUT_FILENO, "stop flag set\n", 14);   /* write 在安全清单内 */
    /* 反例（别做）：printf 持有 stdio 内部锁；若打断点也在 printf 中，死锁 */
}

int main(void) {
    struct sigaction sa;                /* 用 sigaction 而非 signal：语义显式可控 */
    sa.sa_handler = on_term;
    sigemptyset(&sa.sa_mask);           /* 处理期间默认只屏蔽本信号 */
    sa.sa_flags = 0;                    /* 不设 SA_RESTART：慢调用被打断返回 EINTR */
    if (sigaction(SIGTERM, &sa, NULL) != 0) { perror("sigaction"); return 1; }
    while (!stop) pause();              /* 睡眠等信号，不忙等 */
    write(STDOUT_FILENO, "graceful bye\n", 12);
    return 0;
}
```

```bash
# 观察可捕获信号与不可捕获信号的差异
./sigsafe & sleep 0.2       # 后台启动，等它进入 pause()
kill -TERM $!; wait $!       # SIGTERM：处理器置标志，进程优雅退出
# 对照：SIGKILL 不可捕获不可忽略——处理器不会执行，进程当场消失（137 = 128 + 9）
./sigsafe & sleep 0.2; kill -KILL $!; wait $!; echo "exit=$?"
```

安全清单速查（节选，完整版 `man 7 signal-safety`）：

| 允许（async-signal-safe） | 禁止 | 禁止的原因 |
|------|------|------|
| `write` / `read` / `close` 等直接系统调用 | `printf` / `fprintf` 一族 | stdio 内部全局锁，重入即死锁 |
| `_exit` | `malloc` / `free` | 堆分配器的锁可能正被持有 |
| `sigaction` / `kill` / `signal` | `syslog` | 内部同样持锁 |
| 对 `volatile sig_atomic_t` 赋值 | 读写复杂数据结构 | 打断点可能处于结构的中间态 |

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：管道容量与吞吐估算

**题目**：Linux 管道默认容量 64 KiB，`PIPE_BUF = 4096`。进程 A 向管道写入 1 GiB 数据，每次 `write` 一块 64 KiB，进程 B 每次 `read` 64 KiB。设一次系统调用固定开销 $0.1\,\mu s$，内存拷贝带宽 $10\,\text{GB/s}$，忽略唤醒与调度。求：(1) 总系统调用次数；(2) 单块的拷贝时间与调用开销；(3) 吞吐量上界；(4) 若把块大小降到 4 KiB 会发生什么变化？

<details>
<summary>Check Solution</summary>

**解析**：

(1) 块数 $= 2^{30} / 2^{16} = 2^{14} = 16384$，写 + 读共 $2 \times 16384 = \mathbf{32768}$ 次系统调用。

(2) 单块拷贝时间 $= 65536\,\text{B} / 10^{10}\,\text{B/s} \approx 6.55\,\mu s$；数据要拷两次（user → 管道页 → user），计 $13.1\,\mu s$；两次调用开销 $0.2\,\mu s$。

(3) 每块总时间 $\approx 13.3\,\mu s$，吞吐上界

$$T_{\max} = \frac{64\,\text{KiB}}{13.3\,\mu s} \approx 4.9\,\text{GB/s}$$

实际中读写分属两个进程时，缓冲写满 / 读空瞬间还要加上睡眠与唤醒的上下文切换（每次 $\mu s$ 量级），实测通常落在 2 ~ 5 GB/s 区间。

(4) 4 KiB 块：调用次数 ×16（$2^{18}$ 次）；syscall 开销与拷贝同量级（$0.2\,\mu s$ vs 拷贝 $0.82\,\mu s$），固定开销占比从约 $1.5\%$ 升到约 $20\%$，吞吐降到约 4 GB/s。但换来一个性质：$4\,\text{KiB} \le PIPE\_BUF$，**单次写原子**——多个写者并发写同一管道也不会撕裂。

</details>

### 例题 2：读端全部退出时写端的行为

**题目**：父进程 `pipe` 后 `fork`，子进程立刻 `close` 两个 fd 并 `exit`；父进程继续 `write`。问：(1) 父进程下一次 `write` 的两种结局；(2) 为什么默认设计成「发信号」而不是返回错误码；(3) 健壮代码应该怎么写？

<details>
<summary>Check Solution</summary>

**解析**：

(1) 子进程退出使它继承的读端 fd 引用计数归零，管道**无读者**。父进程 `write` 时内核投递 SIGPIPE：默认动作下进程直接终止，退出码 141（$128 + 13$）；若 SIGPIPE 被忽略或阻塞，`write` 返回 $-1$、`errno = EPIPE`。两者必居其一，不会阻塞。

(2) 这是个务实的默认：`yes | head -1` 这类管道中后端读完即退，若 `write` 只返回错误码，前端会不知疲倦地写满缓冲再被唤醒、再失败；默认终止让「消费者死了，生产者自动收工」。需要精细控制时再忽略信号、改走错误码路径。

(3) `signal(SIGPIPE, SIG_IGN)`（或 sigaction 等价配置）+ 检查每次 `write` 返回值，`EPIPE` 即判定消费者已死并停止生产；对称地，想让对端 `read` 得到 EOF（返回 0），自己这边就必须**关闭全部写端 fd**——close 的语义与错误处理是同一枚硬币的两面（见 3.1 的注释）。

</details>

### 例题 3：共享内存 vs 管道传 4 KiB 消息的延迟构成分解

**题目**：传送一条 4 KiB 消息。设系统调用 $0.1\,\mu s$、拷贝带宽 $10\,\text{GB/s}$（4 KiB 拷贝约 $0.41\,\mu s$）、一次「睡眠-唤醒」上下文切换 $2\,\mu s$、一次信号量操作 $0.1\,\mu s$。分解两条路径的延迟并对比。

<details>
<summary>Check Solution</summary>

**解析**：

**管道路径**：写端 `write`（调用 $0.1$ + 拷贝 $0.41$）→ 消费者睡眠后被唤醒（$2$）→ 读端 `read`（调用 $0.1$ + 拷贝 $0.41$），合计 $T_{pipe} = 2\,c_{copy} + 2\,c_{sys} + c_{wake} \approx 3.0\,\mu s$。

**共享内存路径**：生产者直接 `memcpy` 进共享页（$0.41$）→ `sem_post`（$0.1$）→ 消费者 `sem_wait`（$0.1$）→ 唤醒切换（$2$），合计 $T_{shm} = c_{copy} + 2\,c_{sem} + c_{wake} \approx 2.6\,\mu s$。

**结论**：小消息下两者只差一次拷贝（约 $0.4\,\mu s$），**唤醒切换才是大头**——所以共享内存的小消息优势有限，真正的分水岭在消息变大时：拷贝项线性增长，传 64 KiB 时管道的拷贝项是 $13\,\mu s$ 而共享内存只有 $6.5\,\mu s$，传 1 GiB 时（见 2.6 表）差距达到数量级。选型口诀：**小而频繁的事件用信号 / 套接字，大块数据用共享内存，介于两者之间用管道**。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：僵尸进程与 SIGCHLD 回收

**题目**：某服务器的父进程 fork 出大量短命子进程但不调用 `wait`，`ps` 中出现成片的 `<defunct>`。(1) 解释成因与代价；(2) 给出 SIGCHLD 处理器中 `waitpid` 循环的写法，并解释为什么必须循环；(3) 什么情况下可以干脆 `SIG_IGN`？

<details>
<summary>Check Solution</summary>

**解析**：

(1) 子进程 `exit` 后内核只保留最小 PCB（pid、退出码、记账）等父进程 `wait`；父进程不回收即成**僵尸**。僵尸不占地址空间，但占 pid 与内核内存——高 churn 的服务器上足以耗尽 pid 空间（成因同[进程与线程](/docs/cs/os/processes-threads)的生命周期一节）。

(2)

```c
static void on_sigchld(int sig) {
    (void)sig; int saved = errno;              /* 处理器可能打断主流程中的库调用 */
    while (waitpid(-1, NULL, WNOHANG) > 0) {}  /* 循环：SIGCHLD 不排队，多个子进程同时退出只送达一次 */
    errno = saved;
}
```

必须循环的原因：**标准信号不排队**——多个子进程在同一小段时间内退出，内核只投递一次 SIGCHLD（pending 是一个位）；只 wait 一次会漏掉其余僵尸。`WNOHANG` 使 `waitpid` 非阻塞轮询：返回正数是回收到的 pid，`0` 是「没有已退出的」，`-1`/`ECHILD` 表示全部收完。另外主流程中被打断的慢系统调用会返回 `EINTR`，要么设 `SA_RESTART` 要么手动重试。

(3) 显式 `signal(SIGCHLD, SIG_IGN)`（或 `sa_flags = SA_NOCLDWAIT`）后，Linux 会自动回收子进程不产生僵尸——适合「fork 出去就再不管」的场景；需要拿到退出码做簿记时仍须自己 wait。

</details>

### 练习 2：FIFO 的 open 阻塞语义

**题目**：进程 A 执行 `open(fifo, O_RDONLY)`，进程 B 随后执行 `open(fifo, O_WRONLY)`。分别讨论：(1) B 尚未 open 时 A 的状态；(2) 两个 open 何时返回；(3) 若 A 用 `O_RDONLY | O_NONBLOCK`；(4) 若 B 用 `O_WRONLY | O_NONBLOCK` 且当时无读者。

<details>
<summary>Check Solution</summary>

**解析**：

(1) A 阻塞在 **open 内部**（尚未走到 read）——FIFO 的默认握手：读端 open 等待一个写端出现，写端 open 等待一个读端出现。shell 里 `cat fifo` 挂住不动就是这一幕。

(2) 双方互相等待，两个 open 在同一次内核握手里**同时**返回（A 与 B 各自被唤醒）。

(3) `O_RDONLY | O_NONBLOCK` 的 open **立即成功**——非阻塞读端无需等写端。之后的 `read` 仍遵循常规语义：无数据且无写者返回 0（EOF）、无数据但有写者则阻塞（或仍带 `O_NONBLOCK` 时返回 `EAGAIN`）。

(4) `O_WRONLY | O_NONBLOCK` 在**无读者**时 open 直接失败、`errno = ENXIO`——写端被强制等读端，与 (3) 不对称：防止一个「无消费者」的写端独自成功。对照：匿名管道没有 open 阶段（fd 由 fork 直接继承），因此不存在这层握手——这正是「匿名只能亲缘、命名换取开放」的代价面。

</details>

### 练习 3：多线程下信号为何更复杂；信号量与互斥锁在本页的分工

**题目**：(1) 多线程进程收到 SIGTERM，处理器在哪个线程执行？带来什么风险？(2) 为什么多线程会放大 3.3 的安全清单问题？(3) 本页共享内存为何配**信号量**，而[同步与死锁](/docs/cs/os/synchronization)页配的是互斥锁？

<details>
<summary>Check Solution</summary>

**解析**：

(1) 信号按**进程**投递，内核在「当前未屏蔽该信号的线程」中**任选一个**执行处理器——结果不确定：处理器可能落在任意线程的用户栈上；若该线程恰好持有某个锁，处理器里再碰同一把锁就死锁。标准对策：所有线程都用 `pthread_sigmask` 屏蔽信号，专门起一个线程 `sigwait()` 集中同步地取走并处理——把异步打断降维成同步事件。

(2) 单线程下处理器只可能打断「自己进程」的库调用；多线程下处理器可能打断**任意**正在 `printf` / `malloc` 的线程，锁持有者被打断的概率随线程数线性上升——3.3 清单的违反成本被放大了。

(3) 分工在于**语义与生存域**：本页要跨进程（共享内存的两个隶属方），需要内核仲裁的计数对象——`sem_open` 命名信号量或 `sem_init(pshared=1)` 进程共享信号量，天然表达「empty/full 资源计数 + 睡眠唤醒」；互斥锁只表达互斥，虽也有 `PTHREAD_PROCESS_SHARED` 属性，却覆盖不了生产者-消费者的计数语义。同进程的线程共享同一地址空间，锁即可胜任，所以[同步与死锁](/docs/cs/os/synchronization)页以互斥锁为主角；两页共同的底层设施都是内核的 futex——无竞争时纯用户态快路径，有竞争才陷入内核睡眠。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- fork / exec / 僵尸回收与上下文切换开销见[进程与线程](/docs/cs/os/processes-threads)；本页共享内存配套的信号量、生产者-消费者与死锁推演见[同步与死锁](/docs/cs/os/synchronization)；COW、页表与 tmpfs 的映射机制见[内存管理](/docs/cs/os/memory-management)。
- 阻塞唤醒如何影响调度器就绪队列见[CPU 调度](/docs/cs/os/cpu-scheduling)；epoll / io_uring 的就绪通知机制与缓冲层次见[I/O 管理与设备驱动](/docs/cs/os/io-subsystem)。
- 从本机字节流走向跨主机的可靠传输，见[计算机网络总览](/docs/cs/network/index)与[应用层](/docs/cs/network/application-layer)；把 IPC 抽象成远程调用的 marshaling、存根与语义权衡见[RPC 与通信](/docs/cs/distributed/rpc-and-communication)。
