---
title: 进程与作业控制 (Process & Job Control)
description: 从 fork/exec 语义、进程状态机到信号与作业控制的系统化 Linux 进程模型
---

# 进程与作业控制：从 fork/exec 语义到信号与作业控制的系统化模型

> **教材化导言**：若说"一切皆文件"是 Linux 的静态骨架，**进程**就是它的动态心脏。本页把进程拆成三部分——地址空间、执行上下文与内核对象，沿"状态机 → fork/exec → 信号 → 作业控制"的顺序推导，落到 `ps`/`strace`/`/proc` 的实战排障。前置知识：[Linux 基础命令](/docs/cs/linux/basic-commands) 的重定向与管道、[Linux 权限管理](/docs/cs/linux/permissions) 的 uid/gid 判定，以及 C 语言的指针与结构体。

<KnowledgeCard type="info" title="核心定义：进程三要素与不变量">

**进程 (process)** 是内核用 `task_struct` 描述的执行实体，恒等于三部分之和：

$$
\text{Process} \;=\; \underbrace{\text{地址空间 (mm)}}_{\text{代码/数据/堆/栈}} \;+\; \underbrace{\text{执行上下文 (thread)}}_{\text{PC/寄存器/栈指针}} \;+\; \underbrace{\text{内核对象 (files, cred, sighand)}}_{\text{资源与权限}}
$$

不变量：① 除 PID 1（`systemd`）外每个进程都有唯一父进程，进程关系是以 PID 1 为根的树；② PID 存活期间唯一，回收后可复用；③ 进程退出后**必须**由父进程（或 `init`）`wait` 回收，否则内核保留其 `task_struct` 形成僵尸。

</KnowledgeCard>

---

## 1. 进程的表示、状态机与 wait 回收

### 1.1 task_struct 关键字段

内核中每个进程对应一个 `struct task_struct`（`include/linux/sched.h`）。与排障最相关的字段：

| 字段 | 语义 | 用户态观测入口 |
| :--- | :--- | :--- |
| `pid` / `tgid` | 内核线程 ID / 线程组 ID（用户看到的 PID） | `/proc/<pid>/status` |
| `real_parent` / `parent` | 亲生父进程 / 当前父进程（被收养后二者不同） | `PPid` 字段 |
| `state` | 状态位掩码（R/S/D/T/Z） | `ps` 的 `STAT` 列 |
| `mm` | 地址空间描述符（内核线程为 `NULL`） | `/proc/<pid>/maps` |
| `files` | 文件描述符表指针 | `/proc/<pid>/fd/` |
| `cred` | 凭证：uid/gid 与能力集 (capabilities) | `/proc/<pid>/status` |

### 1.2 进程状态机

Linux 内部用位掩码表示状态，`ps` 只展示其中五个关键字母：

| 状态 | 内核常量 | 含义 | 典型触发 |
| :--- | :--- | :--- | :--- |
| `R` | `TASK_RUNNING` | 就绪或在 CPU 上运行 | 时间片内执行、刚被唤醒 |
| `S` | `TASK_INTERRUPTIBLE` | 可中断睡眠 | `read` 等数据、`sleep`、`wait` 等子进程 |
| `D` | `TASK_UNINTERRUPTIBLE` | 不可中断睡眠 | 等待磁盘/NFS I/O 完成 |
| `T` | `TASK_STOPPED` / `TASK_TRACED` | 被信号停止 / 被调试器跟踪 | `SIGSTOP`、`SIGTSTP`、`ptrace` |
| `Z` | `EXIT_ZOMBIE` | 已退出、尚未被父进程回收 | 子进程 `_exit` 后父进程未 `wait` |

状态迁移图（`ps` 的 `STAT` 列即此机的投影）：

```text
fork() ──▶ R ──调度/时间片耗尽──▶ S ──事件完成被唤醒──▶ R
            ├─ 等 I/O ──▶ D ──I/O 完成──▶ R      ├─ SIGSTOP/SIGTSTP ──▶ T ──SIGCONT──▶ R
            └─ do_exit() ──▶ Z ──父进程 wait() 成功──▶ task_struct 彻底释放
关键性质：D 态不响应任何信号(含 SIGKILL)；Z 态不占 CPU、不占用户态内存页，仅余 task_struct 与 PID。
```

**命题 1（僵尸不占 CPU 与用户内存）**：`Z` 态进程永不被调度，其地址空间与 fd 表已释放。
*证明要点*：`do_exit()` 依次调用 `exit_mm()`（释放地址空间）、`exit_files()`（关闭 fd）、`exit_sighand()`（释放信号处理表），把 `state` 置为 `EXIT_ZOMBIE` 并向父进程发 `SIGCHLD`，最后 `schedule()` 让出 CPU；调度器只从 `TASK_RUNNING` 集合取进程，故 `Z` 态永不被运行，残留的 `task_struct`、PID 与退出统计必须等父进程 `wait()` 读取后才销毁。

**命题 2（D 态不可被杀死）**：处于 `TASK_UNINTERRUPTIBLE` 的进程不响应任何信号，包括 `SIGKILL`。
*证明要点*：信号只在"返回用户态"或"从睡眠中被唤醒"两个检查点被处理（`signal_pending()`）；D 态的唤醒源只有 I/O 完成，因此 `SIGKILL` 只能挂起为待处理位而无法进入终止路径。这解释了 `kill -9` 无效、只能等 I/O 超时或重启的现象。

**命题 3（孤儿收养）**：父进程先退出时，内核把其所有子进程的 `parent` 重指向 PID 1（或祖先链上最近的 `PR_SET_CHILD_SUBREAPER` 进程），由收养者负责 `wait`。

<KnowledgeCard type="warning" title="僵尸 vs 孤儿">

- **僵尸 (Zombie)**：子进程**先**退、父进程**未** `wait`，占 PID 与内核内存，`ps` 见 `STAT=Z`。
- **孤儿 (Orphan)**：父进程**先**退、子进程仍在跑，被 PID 1 收养，退出后由 PID 1 回收，**不会**变僵尸。
- 容器里若 PID 1 是不调用 `wait` 的业务进程，子孙僵尸无人回收；须用 `--init`（tini/dumb-init）或让主进程注册 `SIGCHLD` 处理器。

</KnowledgeCard>

### 1.3 `waitpid` 回收原理

```c
#include <sys/wait.h>
pid_t pid = waitpid(-1, &status, WNOHANG);     /* -1 = 任意子进程；WNOHANG 无退出则立即返回 0 */
if (pid > 0 && WIFEXITED(status))   printf("exit code = %d\n", WEXITSTATUS(status));
if (pid > 0 && WIFSIGNALED(status)) printf("killed by signal %d\n", WTERMSIG(status));
```

---

## 2. fork/exec 机制、信号与开销分析

### 2.1 fork 的语义与写时复制 (COW)

`fork()` 生成的子进程与调用者几乎完全相同：复制 `task_struct`、复制页表（而非物理页）、复制 fd 表与凭证。返回值有严格的三分支约定：

```c
pid_t pid = fork();
if (pid < 0)  { perror("fork"); exit(1); }   /* 失败：返回 -1，errno 为 EAGAIN/ENOMEM */
if (pid == 0) { /* 子进程：返回 0，此后拥有独立地址空间 */ }
else          { /* 父进程：返回 >0，即子进程 PID */ }
```

**命题 4（COW 的透明性）**：`fork` 之后父子对任一地址的写入互不可见，代价只是"被写到的那一页"。*证明要点*：`copy_mm()` 复制页表项并把可写 VMA 的页表项清为**只读**；任一方写入时触发缺页异常，`do_wp_page()` 识别 COW 页后分配新物理页、拷贝内容、恢复写权限。用户态语义与"立即完整复制"完全一致，而物理页只在真正被写时才复制。故 `fork` 时间复杂度为 $O(P)$（$P$ 为页表项数），与占用的物理内存 $M$ 无关——这正是 shell 频繁 `fork` 仍可接受的原因。

| 机制 | 页表 | 父子执行顺序 | 典型用途 / 备注 |
| :--- | :--- | :--- | :--- |
| `fork` | 复制（COW） | 不确定 | 通用进程创建，POSIX 标准接口 |
| `vfork` | 不复制，**共享**地址空间 | 子进程先跑，父进程挂起至子进程 `exec`/`_exit` | 仅适合立即 `exec`；共享栈易出错，已被 `posix_spawn` 取代 |
| `posix_spawn` | 由实现决定 | 见实现 | 库层封装 fork+exec，可用 `file_actions` 在 exec 前重定向 fd |

### 2.2 exec 家族与 `execve` 约定

`exec` 不创建新进程，而是用新程序镜像替换当前进程的代码段、数据段、堆与栈；PID、PPID、fd 表与进程组保持不变。

| 函数 | 参数传递 | 搜索 `PATH` | 自定义 envp |
| :--- | :--- | :--- | :--- |
| `execl` / `execv` | 列表 / 数组 | 否 | 否（继承 `environ`） |
| `execlp` / `execvp` | 列表 / 数组 | 是 | 否 |
| `execle` / `execvpe` | 列表 / 数组 | 否 / 是 | 是 |
| `execve` | 数组 | 否 | 是 |

**只有 `execve` 是系统调用**，其余均为 glibc 包装。参数约定：`argv` 与 `envp` 都是 NULL 结尾的字符指针数组；`argv[0]` 惯例为程序名（可被伪造，**不可用于安全判断**）；环境变量形如 `KEY=VALUE`；两者总字节数受 `ARG_MAX` 限制（超限报 `E2BIG`，这也是 `xargs` 必须分批的原因）。

**fd 继承规则**：除置有 `FD_CLOEXEC` 的 fd 外，其余 fd 在 `exec` 后原样保留，所以打开文件应写成 `open(path, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644)`，对已有 fd 用 `fcntl(fd, F_SETFD, FD_CLOEXEC)` 补设。

**信号状态**：被捕获 (caught) 的处理函数在 `exec` 后重置为 `SIG_DFL`；被忽略 (`SIG_IGN`) 的信号保持忽略；信号屏蔽字保持不变。

<KnowledgeCard type="warning" title="漏设 O_CLOEXEC 的真实事故">

父进程打开的日志 fd 若被子进程继承，则 `rm` 日志后空间不释放（目录项已删、引用计数不为 0，`lsof +L1` 可查）——这正是 [Linux 文件系统](/docs/cs/linux/file-system) 中 `df` 与 `du` 不一致的典型成因。

</KnowledgeCard>

### 2.3 `/proc` 可观测项

| 路径 | 内容 | 典型用途 |
| :--- | :--- | :--- |
| `/proc/<pid>/status` | `State`/`PPid`/`VmRSS`/`Threads`/`SigCgt` 等字段 | 判断状态、内存、信号 |
| `/proc/<pid>/cmdline` | `\0` 分隔的原始启动参数 | 进程改写 `argv` 后仍可还原 |
| `/proc/<pid>/maps` | 虚拟内存区域 (VMA) 映射表 | 查共享库、堆栈、匿名映射 |
| `/proc/<pid>/fd/` | 指向实际打开文件的符号链接 | 查 fd 泄漏、已删除但仍打开的文件 |
| `/proc/<pid>/environ` | `\0` 分隔的环境变量 | 排查环境变量引起的启动差异 |

常用观测：`tr '\0' ' ' < /proc/1/cmdline`、`ls -l /proc/$$/fd`、`grep -E 'State|PPid|VmRSS' /proc/<pid>/status`。

### 2.4 信号：语义、屏蔽与 `sigaction`

Linux 信号分 **1~31 号标准信号**（不可排队，同种信号在待处理位图中合并）与 **32~64 号实时信号**（可排队、按序投递）。三条铁律：

- `SIGKILL`(9) 与 `SIGSTOP`(19) **不可捕获、不可阻塞、不可忽略**，由内核直接执行。
- `SIGTERM`(15) 是"请求优雅退出"，可捕获后清理临时文件、提交事务；`SIGKILL` 不给任何清理机会。
- 处理函数**异步**执行，只允许调用*异步信号安全*函数（`write`、`_exit` 等），**禁止** `printf`/`malloc`（内部持锁，重入死锁）。

```c
#include <signal.h>
#include <unistd.h>
static volatile sig_atomic_t got_term = 0;
static void on_term(int sig) { got_term = sig; }   /* 只做赋值：异步信号安全 */
int install(void) {
    struct sigaction sa = {0};
    sa.sa_handler = on_term;
    sigemptyset(&sa.sa_mask);          /* 处理期间不额外屏蔽其他信号 */
    sa.sa_flags = SA_RESTART;          /* 自动重启被中断的慢系统调用 */
    return sigaction(SIGTERM, &sa, NULL);   /* 多个信号可共用处理器，用 sig 区分 */
}
```

屏蔽信号用 `sigprocmask(SIG_BLOCK, &set, NULL)`：被屏蔽的信号投递后停留在 pending 位，直到解除屏蔽才处理。把异步信号转为同步事件的两种标准做法：**self-pipe**（处理器只 `write` 一字节，主循环 `poll` 读取）或 Linux 专有的 `signalfd`。

### 2.5 开销与复杂度小结

| 操作 | 时间复杂度 | 主要开销来源 |
| :--- | :--- | :--- |
| `fork` | $O(P)$ | 复制页表项 $P$、`task_struct` 与 fd 表；物理页 0 拷贝 |
| `exec` | $O(1)$ 起，按需分页 | 解析 ELF、销毁旧 mm；段内容由缺页异常懒加载 |
| 上下文切换 | $O(1)$ + TLB 影响 | 保存/恢复寄存器、切换地址空间（PCID 减轻 TLB 刷新） |
| 信号投递 | $O(1)$ | 位图置位 + 唤醒检查 |

结论：**循环中大量 fork/exec 是昂贵的**（每次几百微秒到毫秒）。Shell 脚本"逐行调用外部命令"的性能灾难正源于此，见 [Shell 脚本编程](/docs/cs/linux/shell-scripting) 的复杂度分析。

---

## 3. 命令与代码实现

### 3.1 观测与操控命令表

| 命令 | 作用 | 关键选项 / 判读要点 |
| :--- | :--- | :--- |
| `ps aux` / `ps -ef --forest` | 全量进程 / 进程树 | `STAT`、`%CPU`、`RSS`；`--forest` 展示父子关系 |
| `ps -eo pid,ppid,stat,wchan:24,cmd` | 自定义列 | `wchan` 是睡眠时阻塞的内核函数，定位 D 态利器 |
| `top` / `htop` | 实时排序 | `top -H -p <pid>` 看线程，`top -o %MEM` 按内存排 |
| `pgrep -a -u alice` / `pkill -f 'pat'` | 按条件查 PID / 杀进程 | `-a` 打印命令行，`-f` 匹配完整命令行 |
| `kill -l` / `kill -0 <pid>` | 列出信号 / 仅探测存在性 | `kill -0` 不发信号，只做权限与存在性检查 |
| `nice -n 10 cmd` / `renice -n -5 -p pid` | 调整优先级（-20~19） | 普通用户只能调大 nice 值（降优先级） |
| `strace -f -tt -p <pid>` | 跟踪系统调用 | 定位阻塞点、`EINTR`、`EACCES` |
| `lsof -p <pid>` / `lsof -i :8080` | 列出打开的文件 / 端口 | 加 `+L1` 查已删除仍打开的文件 |
| `timeout 10s cmd` | 限时执行 | 超时返回 124，脚本防挂死常用 |

### 3.2 C 实现：`fork` + `pipe` 父子通信

```c
/* pipe_demo.c — 父写子读；管道是单向字节流，两端各自关闭不用的一端 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>
int main(void) {
    int fd[2];
    if (pipe(fd) == -1) { perror("pipe"); return 1; }  /* fd[0] 读端，fd[1] 写端 */
    pid_t pid = fork();                                /* 子进程继承 fd[0] 与 fd[1] */
    if (pid < 0) { perror("fork"); return 1; }
    if (pid == 0) {                    /* 子进程：只保留读端 */
        close(fd[1]);                  /* 不关闭写端，read 永远等不到 EOF */
        char buf[64] = {0};
        ssize_t n = read(fd[0], buf, sizeof(buf) - 1);
        if (n > 0) printf("[child %d] got: %s", getpid(), buf);
        close(fd[0]);
        _exit(0);                      /* _exit 避免刷新从父进程复制来的 stdio 缓冲 */
    }
    close(fd[0]);                      /* 父进程：只保留写端 */
    const char *msg = "hello from parent\n";
    if (write(fd[1], msg, strlen(msg)) < 0) perror("write");
    close(fd[1]);                      /* 关闭写端 -> 子进程 read 返回 0 (EOF) */
    int st = 0;
    if (waitpid(pid, &st, 0) == -1) { perror("waitpid"); return 1; }  /* 回收，杜绝僵尸 */
    printf("[parent %d] child %d exited, code=%d\n", getpid(), pid, WEXITSTATUS(st));
    return 0;
}
```

```bash
gcc -Wall -Wextra -O2 -o pipe_demo pipe_demo.c && ./pipe_demo
# [child 20431] got: hello from parent
```

要点：**两端都必须关闭自己不用的一端**，否则 EOF 永不成立，读取端永久阻塞在 `S` 态。

### 3.3 Bash：作业控制、进程组与会话

```bash
#!/usr/bin/env bash
# jobctl_demo.sh — 作业号 vs PID、停止/恢复、wait 回收
set -euo pipefail
sleep 300 &                                  # & 让命令作为后台作业运行
pid=$!                                       # $! = 最近一个后台进程的 PID
jobs -l                                      # [1]+ 20431 Running  sleep 300 &   —— [1] 是作业号
ps -o pid,pgid,sid,stat,cmd -p "$pid"        # 进程组 PGID、会话 SID、状态
kill -STOP "$pid"                            # SIGSTOP -> T；随后 kill -CONT 回到 R/S
kill -TERM "$pid"                            # 优雅终止 -> 变 Z 直到被 wait 回收
set +e; wait "$pid"; echo "wait exit code = $?"   # wait 返回作业退出码；被信号杀死时为 128+信号号
```

| 概念 | 由谁分配 | 作用 |
| :--- | :--- | :--- |
| 作业号 (job id, `%1`) | 交互式 shell 内部 | `fg %1`、`bg %1`、`jobs` 的操作句柄；PID 则是 `kill(2)` 的默认对象 |
| 进程组 (PGID) | `setpgid(2)`，shell 为每条管道建一组 | 终端 `Ctrl-C` 向**整个前台进程组**发 `SIGINT` |
| 会话 (SID) | `setsid(2)` | 一个会话绑定一个控制终端；终端关闭或会话首进程退出时向前台组发 `SIGHUP` |

**脱离终端的三种手段**：`nohup cmd &` 把 `SIGHUP` 置 `SIG_IGN`（该属性随 `exec` 保留，stdout 落 `nohup.out`）；`setsid cmd` 新建会话、脱离控制终端；`disown -h %1` 从作业表摘除并停止转发 `SIGHUP`。三者都不解决"谁回收退出码"，长驻服务应交由 `systemd` 托管。

### 3.4 进程间通信 (IPC) 概览

| 机制 | 接口 | 需亲缘关系 | 语义 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| 匿名管道 | `pipe(2)` | 是（靠继承 fd） | 单向字节流 | shell 管道、父子传数据 |
| 命名管道 FIFO | `mkfifo(3)` | 否 | 同上，靠路径名会合 | 无关进程的简单流 |
| 共享内存 | `shm_open` + `mmap` / `shmget` | 否 | 零拷贝，需自备同步 | 大数据量低延迟 |
| Unix 域套接字 | `socket(AF_UNIX, ...)` | 否 | 全双工，可传 fd 与凭证 | 本机服务（Docker、systemd） |
| 信号量 | `sem_open` / `sem_init` / `semget` | 否 | 计数器，P/V 原语 | 保护共享内存 |

---

## 4. 教材化例题与解析

### 例题 1：为什么 `kill -9` 之后出现了僵尸进程

**题目**：`ps -eo pid,ppid,stat,cmd` 显示大量 `STAT=Z` 的进程，`PPid` 都指向进程 A，`kill -9` 清理无效。解释原因并给出定位与修复。

<details>
<summary>Check Solution</summary>

**根因**：僵尸已死，`SIGKILL` 对它无意义，它只是在等父进程 A 调用 `wait` 回收。A 不收，通常是未注册 `SIGCHLD` 处理器，或写成 `if (wait(...) > 0)` 导致漏收（多个子进程同时退出时一次 `wait` 只能收一个）。

```bash
ps -eo pid,ppid,stat,cmd | awk '$3 ~ /^Z/'                                      # 列出所有僵尸
ps -eo pid,ppid,stat | awk '$3 ~ /^Z/ {c[$2]++} END {for (p in c) print p, c[p]}'  # 按父进程聚合
ps -o pid,cmd -p <PPID>                                                        # 锁定元凶
```

**修复**：① 治本——父进程实现 `while (waitpid(-1, &st, WNOHANG) > 0) {}` 并处理 `SIGCHLD`，遇 `EINTR` 重试；② 应急——重启父进程 A，其退出后内核把僵尸的 `parent` 重指向 PID 1（命题 3），由 `init` 立即回收；③ 容器——用 `docker run --init`（tini）作 PID 1。**无效做法**：`kill -9` 僵尸（已死）、杀无关进程。

</details>

### 例题 2：定位"端口被占用"的 PID

**题目**：启动服务报 `bind: address already in use`（8080 端口）。给出完整排查流程与每步原理。

<details>
<summary>Check Solution</summary>

```bash
ss -tulnp | grep ':8080'                  # 1. 找监听者：-t tcp -u udp -l 仅监听 -n 数字 -p 进程
ss -tan state time-wait | grep ':8080'    #    无 LISTEN 时，查是否被 TIME-WAIT 套接字占住
sudo lsof -iTCP:8080 -sTCP:LISTEN         # 2. 交叉验证（看他人进程需 root）；或 sudo fuser -n tcp 8080
ps -o pid,ppid,user,stat,cmd -p <PID>     # 3. 确认不是关键进程
kill -TERM <PID>; sleep 2; ss -tlnp | grep ':8080'   #    先礼后兵，确认释放
kill -KILL <PID>                          #    仍占用才 -9
```

**边界情况**：`ss` 显示空闲却仍报占用 → 占用者在**另一个网络命名空间**（容器、`ip netns`），需进入其命名空间排查；或服务未设 `SO_REUSEADDR` 而被 `TIME-WAIT` 挡住。`ss -p` 不显示进程名 → 无权限读他人 `/proc/<pid>/fd`，加 `sudo`。本质是**三元组冲突**：同一协议、同一 `(ip, port)` 只能有一个 `LISTEN` 套接字（`SO_REUSEPORT` 例外）。

</details>

### 例题 3：fd 继承与 `O_CLOEXEC` 导致的"文件删了空间不还"

**题目**：主进程打开 `app.log` 后 `fork`+`exec` 出长期运行的子进程。运维 `rm app.log` 后发现 `df` 不降、`du` 也看不到它。写出最小复现与修复。

<details>
<summary>Check Solution</summary>

```c
/* fd_leak.c — 漏设 O_CLOEXEC，fd 被 exec 出的子进程继承 */
#include <fcntl.h>
#include <unistd.h>
int main(void) {
    int fd = open("app.log", O_WRONLY | O_CREAT | O_APPEND, 0644);  /* 缺 O_CLOEXEC */
    if (fd < 0) return 1;
    if (fork() == 0) {
        execl("/bin/sleep", "sleep", "3600", (char *)NULL);  /* 子进程持有 fd=3 */
        _exit(127);
    }
    pause();
}
```

`rm app.log` 后目录项消失（`du` 遍历不到），但打开引用计数 > 0（`df` 仍计入）。**修复**：打开时加 `O_CLOEXEC`，或对已有 fd 执行 `fcntl(fd, F_SETFD, FD_CLOEXEC)`。**排查**：`lsof +L1` 列出所有"已删除但仍打开"的文件，`lsof -p <PID> | grep deleted` 精确定位。**结语**：`exec` 后 fd 默认保留是 POSIX 的取舍（便于 exec 前用 `dup2` 重定向），代价是每个非故意继承的 fd 都要显式打上 `FD_CLOEXEC`。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：`fork` 循环的输出计数与 COW 验证

**题目**：(1) 下面程序打印多少行 `x`？(2) 已知 `v = 1`，`fork` 后子进程把 `v` 改为 `2`，父进程随后读到多少？说明机制。

```c
for (int i = 0; i < 3; i++) fork();
printf("x\n");
```

<details>
<summary>Check Solution</summary>

**(1) 8 行。** 每次 `fork` 使活动进程数翻倍：$1 \to 2 \to 4 \to 8$，`fork` 之后的代码由父子各自继续执行，故第 4 行被执行 8 次；一般地循环 $n$ 次得 $2^n$ 行。注意：若 `printf` 在循环体内且输出被重定向（全缓冲），未刷新的缓冲会随 `fork` 被复制，输出**多于** $2^n$ 个字符——这是"`fork` 前 `fflush(NULL)`"这一习惯的来源。

**(2) 父进程读到 `1`。** 由命题 4（COW 透明性）：子进程写 `v` 触发缺页异常，内核为其分配新物理页、拷贝内容并恢复写权限；父进程页表仍指向原物理页，故看到旧值。

</details>

### 练习 2：`nohup`、`setsid`、`disown` 的语义辨析

**题目**：SSH 会话中运行 `python3 train.py`，网络断开后任务被杀。说明原因，并给出三种避免方式及其副作用。

<details>
<summary>Check Solution</summary>

**原因**：SSH 断开 → 伪终端关闭 → 内核向该会话前台进程组发送 `SIGHUP`，进程未忽略则按默认动作终止。

1. `nohup python3 train.py > train.log 2>&1 &`：`SIGHUP` 置 `SIG_IGN`（随 `exec` 保留），输出默认写 `nohup.out`。副作用：仍属原会话，终端作业控制照旧作用于它。
2. `setsid python3 train.py </dev/null >train.log 2>&1 &`：新建会话脱离控制终端，不再有"终端挂断"事件。副作用：成为会话首进程，失去 job control（`Ctrl-C` 无法再作用于它）。
3. `disown -h %1`：把已有后台作业从作业表摘除并停止转发 `SIGHUP`。副作用：shell 不再等待它，退出码无法回收。

**工程建议**：交互式临时任务用 `tmux`，长期服务由 `systemd` 托管（`systemctl enable --now`）。

</details>

### 练习 3：用 `SIGCHLD` + `waitpid(WNOHANG)` 实现可靠回收

**题目**：写出回收器：任意多个子进程退出都能收、不因 `EINTR` 漏收、处理器内不做不安全操作。解释为何必须用 `while` 而非 `if`。

<details>
<summary>Check Solution</summary>

```c
static void on_sigchld(int sig) {
    (void)sig;
    int saved = errno;                 /* 打断主流程时 errno 会被改写，必须保存恢复 */
    int st;
    while (waitpid(-1, &st, WNOHANG) > 0) {   /* 一次 SIGCHLD 可能对应多个僵尸 */
        /* 只做最小工作；日志走 self-pipe 交给主循环 */
    }
    errno = saved;
}
/* 注册：sa_flags = SA_RESTART | SA_NOCLDSTOP; sigaction(SIGCHLD, &sa, NULL); */
```

**为何用 `while`**：标准信号不可排队，多个子进程短时间退出时内核只置一次待处理位，处理器可能只被调用一次却积压多个僵尸；`WNOHANG` 让 `waitpid` 在无人可收时立即返回 0，循环因此能一次收干。
**为何不在处理器里 `printf`**：`printf` 内部持 stdio 锁并可能调用 `malloc`，非异步信号安全；若处理器打断了正在 `malloc` 的主流程会死锁。要输出日志，用 self-pipe 或 `signalfd` 把事件交给主循环。

</details>
