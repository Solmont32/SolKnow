---
title: Shell 脚本编程 (Shell Scripting)
description: POSIX Shell 的求值模型、变量展开、控制流与健壮脚本工程约定
---

# Shell 脚本编程：POSIX 求值模型与健壮脚本工程

> **教材化导言**：Shell 脚本不是"把命令堆在一起"，而是**一个以字符串为值、以进程为函数调用的解释器**。理解它的求值管线（分词 → 展开 → 重定向 → 执行）与退出码协议，才能写出没有引号事故、没有静默失败、可幂等重跑的脚本。本页先建立求值模型与命题，再覆盖变量展开族、控制流、函数、数组、`trap` 与 `getopts`，最后落到日志统计、备份与 CSV 汇总三类真实脚本。前置知识：[Linux 基础命令](/docs/cs/linux/basic-commands) 的重定向与管道、[进程与作业控制](/docs/cs/linux/process-management) 中的 `fork`/`exec` 与退出码。

<KnowledgeCard type="info" title="核心定义：求值管线与退出码协议">

POSIX Shell 对一行命令按确定的顺序求值：

$$
\text{词法切分} \to \text{展开 (花括号/波浪/参数/命令替换/算术)} \to \text{再次分词} \to \text{路径名展开} \to \text{重定向} \to \text{执行}
$$

不变量：① **只有未被引号保护的展开结果**才会经历词法级的单词分割（按 `IFS`）与路径名展开；② 每条命令都有一个退出码：`0` 表示成功，非 0 表示失败，管道的退出码默认取**最后一个**命令；③ 重定向在命令执行**之前**完成。

</KnowledgeCard>

---

## 1. 求值模型、引号语义与退出码

### 1.1 展开顺序与引号的作用

完整展开链（bash 遵循 POSIX 的顺序）：花括号展开 `{a,b}` → 波浪号展开 `~` → 参数与变量展开 `$v`/`${v}` → 命令替换 `$(cmd)` → 算术展开 `$(( ))` → **单词分割**（按 `IFS`）→ 路径名展开（glob）→ 引号移除 → 重定向设定 → 执行。

**命题 1（引号的必要性）**：若变量的值可能含空白、通配符或以 `-` 开头，则未经引号的展开与加引号的展开**语义不同**，必须写 `"$var"` 并配合 `--` 分隔选项。

*证明（构造反例）*：设 $f=\texttt{"a b.txt"}$，执行 `rm $f` 时展开结果在单词分割阶段被切成 `a` 与 `b.txt` 两个词，`rm` 实际去删两个不存在的文件；而 `rm -- "$f"` 只产生一个词。再设 $f=\texttt{"*.log"}$，未加引号时会先做 glob 展开，可能误删一批文件；设 $f=\texttt{"-rf /"}$，未加引号时会被当作选项注入（`--` 可阻断）。三类事故同源：**未加引号的展开参与了词法切分**。

另有反方向的坑：`for x in "$@"` 是唯一能保留原始参数边界的写法，`for x in $*` 会按 `IFS` 重新拆分（或将所有参数拼成一个词，取决于是否加引号）。

### 1.2 退出码约定

| 退出码 | 含义 | 说明 |
| :--- | :--- | :--- |
| `0` | 成功 | 唯一的成功值 |
| `1`~`125` | 命令自定义失败码 | 脚本自己约定：`2` 常表示用法错误 |
| `126` / `127` | 找到但不可执行 / 命令未找到 | 分别对应无 `x` 权限（或格式错误）与 `PATH` 里没有它 |
| `128+N` | 被信号 `N` 终止 | 例如 `130 = 128+2`，即 `Ctrl-C`（`SIGINT`） |
| `$?` | 上一条命令的退出码 | 任一命令执行后立即被覆盖，须马上保存 |
| `PIPESTATUS` | bash 数组，保存管道中**每条**命令的退出码 | `${PIPESTATUS[0]}` 取上游，`${PIPESTATUS[1]}` 取下游 |

### 1.3 `set -euo pipefail` 的精确语义

| 选项 | 语义 | 关键边界 |
| :--- | :--- | :--- |
| `-e` (errexit) | 命令非 0 退出时立即结束脚本 | 处于 `if`/`while`/`until` 条件、`&&` 与 &#124;&#124; 的左操作数、`!` 取反、`local x=$(...)` 声明语句中时**不会**触发——这是变量赋值的退出码被命令掩盖的经典陷阱 |
| `-u` (nounset) | 展开未定义变量时报错退出 | 合法地用 `${var:-default}` 兜底，或 `"${1:-}"` 读取可选参数 |
| `-o pipefail` | 管道退出码取**最右侧非 0** 者 | 无 pipefail 时 `false` 经管道接 `true` 会返回 0，上游失败被吞掉 |

调试时用 `set -x`（打印展开后的命令）与 `set -E`（让 `ERR` trap 在函数与子 shell 中继承）；生产脚本模板固定为 `#!/usr/bin/env bash` + `set -euo pipefail` + `IFS=$'\n\t'`。

---

## 2. 变量、条件、控制流与脚本机制

### 2.1 变量赋值与参数展开族

赋值规则：`name=value` 的等号**两侧不能有空格**（有空格即被当作命令执行）；变量名须匹配 `[A-Za-z_][A-Za-z0-9_]*`；赋值右侧不做单词分割与 glob 展开（因此 `x=$y` 不需要引号，但 `x="$y"` 仍是好习惯）；`export` 使变量进入子进程环境，`readonly`/`declare -r` 禁止改写，`declare -i` 声明整型，`declare -a`/`-A` 声明索引/关联数组。

| 展开式 | 语义 | 示例结果（`v` 未定义） |
| :--- | :--- | :--- |
| `${v:-default}` | `v` 空或未定义时取默认值，**不赋值** | `default` |
| `${v:=default}` | 同上，且把默认值**赋给** `v` | `default`（并使 `v=default`） |
| `${v:?msg}` | `v` 未定义则报错退出并打印 `msg` | 报错退出 |
| `${v%pat}` / `${v%%pat}` | 去掉**最短** / **最长**匹配的后缀 | 用于 `x=${f%.jpeg}` |
| `${v#pat}` / `${v##pat}` | 去掉最短 / 最长匹配的**前缀** | 用于取扩展名、basename |
| `${v/pat/repl}` / `${v//pat/repl}` | 替换首个 / 全部匹配 | — |
| `${v:off:len}` | 取子串 | 同时适用于 `"${arr[@]:1:2}"` |

### 2.2 算术与条件表达式

- `$((expr))`：算术**展开**，用于取值，如 `n=$((n + 1))`、`echo $((16#ff))`（=255）。
- `((expr))`：算术**命令**，退出码由结果是否为 0 决定，可直接作条件：`if (( n > 10 )); then ...; fi`；`let 'n+=1'` 与之等价但可接多个表达式。三者都只支持整数，浮点请用 `awk` 或 `bc`。

| 写法 | 本质 | 单词分割与 glob | 逻辑运算与正则 |
| :--- | :--- | :--- | :--- |
| `[ ... ]` | **命令**（`test` 的同义形式） | 会发生，必须加引号 | 用 `-a`/`-o`，正则无原生支持 |
| `[[ ... ]]` | bash **关键字** | 不发生，天然安全 | 支持 `&&`、&#124;&#124;、`!`，`==` 为 glob 模式匹配，`=~` 为 POSIX ERE 正则 |
| `(( ... ))` | 算术关键字 | 不适用 | 支持 `>`、`<`、`>=`、`%` 等算术比较 |

`[[ $f == *.log ]]` 是模式匹配而非字符串相等（`*.log` 不加引号）；要按字面量比较请 `[[ $f == "*.log" ]]`。

### 2.3 控制流

```bash
# if / elif / else —— 条件可以是任意命令，退出码 0 为真
if [[ -r "$f" ]] && grep -q 'ERROR' "$f"; then echo "有错误"
elif [[ ! -e "$f" ]]; then echo "文件不存在" >&2; fi

# case —— 支持 glob 模式与 | 分支；;; 结束一个分支
case "$1" in
    start|up)  echo "start" ;;
    stop|down) echo "stop" ;;
    *)         echo "usage: $0 {start|stop}" >&2; exit 2 ;;
esac

# for 的三种形态
for f in ./*.log; do printf '%s\n' "$f"; done      # 列表（glob）
for ((i = 0; i < 3; i++)); do echo "$i"; done      # C 风格
for arg in "$@"; do echo "arg=$arg"; done          # 保留参数边界

# while read —— 逐行读文件的标准写法（用重定向，而非 cat file | while ...）
while IFS= read -r line; do printf 'line=%s\n' "$line"; done < "$file"
```

要点：`while read` 必须用 `IFS= read -r`（`-r` 禁止反斜杠转义、`IFS=` 保留行首尾空白）；**用重定向而非管道**，因为管道右侧运行在子 shell 中，循环里赋值的变量在循环结束后会丢失。`until` 与 `while` 条件相反；`select name in a b c` 生成编号菜单，适合交互脚本。

### 2.4 函数、数组、`trap`、`shift`、`getopts`

- **函数**：返回值只能通过**退出码**（`return N`）与**标准输出**传递，不能用 `return 字符串`。
  ```bash
  log() { printf '[%s] %s\n' "$(date +%F' '%T)" "$*" >&2; }
  die() { log "ERROR: $*"; exit 1; }
  sum() { local a=$1 b=$2; echo $((a + b)); }   # local 限定作用域；用 stdout 回传结果
  ```
  传参用 `"$@"` 展开可保留每个参数的边界；`local` 必须写在赋值语句**之前**（`local x; x=$(cmd)`），否则 `set -e` 捕获不到 `cmd` 的失败。
- **数组**：`arr=(a b "c d")`；遍历 `for x in "${arr[@]}"`；长度 `${#arr[@]}`；关联数组 `declare -A map; map[k]=v`。
- **`IFS`**：字段分隔符，默认 ` \t\n`。临时修改要局部化：`IFS=, read -r a b c`，切勿全局改写后忘记恢复。
- **`trap`**：捕获信号或 `EXIT` 做清理。保存退出码的标准写法是 `trap 'rc=$?; cleanup; exit $rc' EXIT`，否则 `cleanup` 会覆盖 `$?`。
- **`mktemp`**：`tmp=$(mktemp -d)` 生成不可预测的临时目录，避免 `/tmp` 下的竞态与符号链接攻击。
- **`getopts` 与 `shift`**：`while getopts ":s:d:k:nh" opt; do case "$opt" in ...` —— 前导 `:` 让缺参报 `:` 而非 `?`；参数值取 `$OPTARG`，索引在 `$OPTIND`；解析后用 `shift $((OPTIND - 1))` 丢弃选项，剩下的才是位置参数。`getopts` 只支持短选项，长选项需 `getopt -o` 或手写解析。

### 2.5 复杂度：为什么"循环里调外部命令"很慢

每次调用外部命令（`sed`、`grep`、`cut`…）都要 `fork` + `exec`，成本约几百微秒到毫秒，见 [进程与作业控制](/docs/cs/linux/process-management) 的开销分析。因此：

$$
T_{\text{循环调外部命令}}(n) \approx n \times (t_{\text{fork+exec}} + t_{\text{处理}}) \;=\; O(n)\text{ 次进程创建}, \quad T_{\text{单进程流式工具}}(n) = O(n)\text{ 次内存操作}
$$

对 10 万行日志逐行调用 `sed` 需要数十秒，而等价的 `awk`/`sed` 单进程扫描只需几十毫秒——差距来自**进程创建次数**，不是算法复杂度。工程准则：**聚合、过滤、求和交给 `awk`/`sed`/`grep` 一次成型；Shell 只负责编排与流程控制。**

---

## 3. 文本处理三剑客与三类真实脚本

### 3.1 三剑客的分工

| 工具 | 定位 | 必备用法 |
| :--- | :--- | :--- |
| `grep -E` | 按行匹配（ERE） | `grep -c` 计数、`-v` 反选、`-o` 只取匹配、`-r` 递归、`-l` 只列文件 |
| `sed` | 流式行编辑 | `s/pat/repl/g` 替换、`-n` + `p` 打印指定行、`d` 删除、`-i` 原地修改（建议先不带 `-i` 预演） |
| `awk` | 按**字段**处理与汇总 | `-F,` 指定分隔符；`$1`、`$NF`、`NF`、`NR`、`FS`/`OFS`；`BEGIN`/`END`；关联数组计数；`printf` 格式化 |

**何时换 Python**：需要 JSON/YAML 解析、HTTP 请求、复杂数据结构、浮点精度、异常处理、并发或单元测试时，`awk`/`sed` 会迅速变成不可维护的加密文本——此时应直接写 Python；但"按行过滤 → 计数 → 排序"这类管道任务，`awk` 仍是启动最快、依赖最少的选择。

### 3.2 脚本一：统计访问日志的 TopN 客户端 IP

```bash
#!/usr/bin/env bash
# top_ips.sh — 用法: ./top_ips.sh [日志路径] [N]
set -euo pipefail
log="${1:-/var/log/nginx/access.log}"; topn="${2:-10}"
[[ -r "$log" ]] || { echo "日志不可读: $log" >&2; exit 1; }
[[ "$topn" =~ ^[0-9]+$ ]] || { echo "N 必须是整数" >&2; exit 1; }
awk '{print $1}' "$log" | sort | uniq -c | sort -k1,1nr | head -n "$topn" \
  | awk '{ printf "%-6s %s\n", $1, $2 }'
```

整条流水线是**函数复合**：取首字段 → 排序聚集相同项 → 计数 → 按计数降序 → 截断 → 格式化输出。`sort -k1,1nr` 只按第 1 列数值逆序（避免"按整行字典序"的误用）；也可以用单条 `awk` 聚合 + `END` 排序来避免 `sort` 的 $O(n\log n)$ 外部排序，但可读性下降。

### 3.3 脚本二：用 `awk` 汇总按列求和的 CSV

```bash
#!/usr/bin/env bash
# sum_csv.sh — 用法: ./sum_csv.sh sales.csv；CSV 形如「日期,产品,金额」，按产品分组求和
set -euo pipefail
file="${1:?用法: sum_csv.sh <csv>}"
awk -F, '
NR == 1 { next }                                  # 跳过表头
{ sum[$2] += $3; total += $3 }                    # 以第 2 列分组累加第 3 列
END {
    printf "%-12s %12s %8s\n", "产品", "金额", "占比"
    for (p in sum) printf "%-12s %12.2f %7.2f%%\n", p, sum[p], (total ? sum[p] * 100 / total : 0)
}
' "$file" | (read -r h; echo "$h"; sort -k2,2nr)
```

要点：`-F,` 指定字段分隔符；`NR == 1 { next }` 跳过表头；关联数组 `sum[$2]` 以产品名为键；`END` 块做最终输出；外层管道用 `sort -k2,2nr` 按金额列排序并保留表头。涉及浮点运算与格式化时应交给 `awk`（Shell 的 `$(( ))` 只有整数）。

### 3.4 脚本三：带 `getopts` 的健壮脚本骨架

```bash
#!/usr/bin/env bash
# backup.sh — 用法: backup.sh -s <源目录> -d <目标目录> [-k 保留份数] [-n 预演] [-h]
set -euo pipefail
IFS=$'\n\t'
log() { printf '[%s] %s\n' "$(date +%F' '%T)" "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }
src="" dst="" keep=7 dry=0
while getopts ":s:d:k:nh" opt; do
  case "$opt" in
    s) src="$OPTARG" ;;
    d) dst="$OPTARG" ;;
    k) keep="$OPTARG" ;;
    n) dry=1 ;;
    h) printf '用法: %s -s <src> -d <dst> [-k keep] [-n] [-h]\n' "${0##*/}"; exit 0 ;;
    :) die "选项 -$OPTARG 需要参数" ;;
    \?) die "未知选项 -$OPTARG (用 -h 查看用法)" ;;
  esac
done
shift $((OPTIND - 1))                     # 丢弃已解析选项，余下为位置参数
[[ -n "$src" && -n "$dst" ]] || die "必须同时指定 -s 与 -d"
[[ -d "$src" ]] || die "源目录不存在: $src"
[[ "$keep" =~ ^[0-9]+$ ]] || die "-k 必须是正整数"
mkdir -p "$dst"
tmp=$(mktemp -d)                          # 先写临时目录再原子移动，保证目标是完整文件
trap 'rm -rf "$tmp"' EXIT                 # 任何退出路径都清理
trap 'rc=$?; log "失败 (rc=$rc)，清理临时目录"; rm -rf "$tmp"; exit $rc' ERR
stamp=$(date +%Y%m%d-%H%M%S); archive="$dst/backup-$stamp.tar.gz"
cmd=(tar -czf "$tmp/archive.tar.gz" -C "$(dirname "$src")" "$(basename "$src")")
if (( dry )); then log "dry-run: ${cmd[*]}"; exit 0; fi
log "开始打包 $src"
"${cmd[@]}"                               # 用数组展开传参，天然兼容带空格的路径
mv "$tmp/archive.tar.gz" "$archive"
# 只保留最近 $keep 份（幂等：重复执行结果一致）
ls -1t "$dst"/backup-*.tar.gz | tail -n +$((keep + 1)) | while IFS= read -r old; do
  log "清理过期备份 $old"; rm -f -- "$old"
done
log "完成: $archive"
```

工程约定小结：`#!/usr/bin/env bash` 保证可移植；`set -euo pipefail` 让错误不静默；`IFS=$'\n\t'` 避免以空格为分隔符；日志函数写 `>&2`（不污染 stdout 数据流）；`trap` 负责清理与退出码保留；数组传参避免二次分词；脚本**幂等**（重复执行结果一致）。最后用 `shellcheck backup.sh` 静态检查，`SC2086`（未加引号）与 `SC2155`（`local x=$(...)`）是最高频的两条告警。

---

## 4. 教材化例题与解析

### 例题 1：批量重命名脚本

**题目**：把目录下所有 `*.jpeg` 改名为 `*.jpg`。要求安全处理文件名中的空格、避免覆盖同名文件、无匹配时不报错、重复执行结果一致。

<details>
<summary>Check Solution</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob                      # 无匹配时 glob 展开为空，而不是保留字面量 '*.jpeg'

for f in ./*.jpeg; do
    target="${f%.jpeg}.jpg"            # ${f%.jpeg} = 去掉最短后缀 .jpeg
    [[ -e "$target" ]] && { echo "跳过(已存在): $target" >&2; continue; }
    mv -n -- "$f" "$target"            # -n 不覆盖，-- 阻断以 - 开头的文件名被当作选项
    printf '%s -> %s\n' "$f" "$target"
done
```

要点：

- **`"$f"` 必须加引号**：文件名含空格时 `mv $f ...` 会被拆成多个词（命题 1）；`--` 阻断 `-` 开头被当作选项；`shopt -s nullglob` 或 `[[ -e "$f" ]] || continue` 守卫解决"目录里没有 `*.jpeg` 时 glob 保留字面量"的问题。
- `${f%.jpeg}` 只去掉**后缀**，比 `sed`/`cut` 更安全（不会误伤路径中出现的 `.jpeg`）。
- **幂等**：改名后不再有 `*.jpeg`，重跑时循环体不执行；文件名可能含换行等极端字符时，改用 NUL 分隔：`find . -maxdepth 1 -name '*.jpeg' -print0 | while IFS= read -r -d '' f; do ...; done`。

</details>

### 例题 2：为什么脚本"静默失败"了

**题目**：脚本已写 `set -euo pipefail`，但某次 `grep` 没匹配到内容时脚本仍继续执行并输出了空结果。请分析下面三处写法的问题与修复。

```bash
local hit=$(grep -c 'ERROR' "$log")          # ①
grep 'ERROR' "$log" | tail -n 5              # ② 下游成功即整体成功
count=$(grep -c 'ERROR' "$log")              # ③ grep 无匹配时返回 1
```

<details>
<summary>Check Solution</summary>

**① `local hit=$(...)` 掩盖退出码**：`local` 本身是一条命令且返回 0，`$( )` 的失败不会触发 `set -e`。
**② 管道被最右端命令掩盖**：默认管道退出码取最后一个命令，`tail` 成功即返回 0；设了 `pipefail` 后整体会失败，但"上游失败仍输出"的问题仍在。
**③ `grep -c` 无匹配时退出码为 1**（不是 0，也不是错误），在 `set -e` 下脚本会直接退出，这往往不是期望行为。

修复写法：

```bash
local hit; hit=$(grep -c 'ERROR' "$log")                  # ① 声明与赋值拆成两句
if ! grep 'ERROR' "$log" | tail -n 5; then ...; fi        # ② 放进 if 条件，set -e 不触发
count=$(grep -c 'ERROR' "$log" || true)                   # ③ 显式允许"无匹配"
```

**结论**：`set -e` 只是"默认严格"，不是"总是严格"；处在**条件上下文**或**声明语句**中的命令，失败都会被吞。可靠做法是：需要判错的命令不要藏在 `local`/`export`/`declare` 里，需要允许失败的显式写 `|| true` 或放进 `if`。

</details>

### 例题 3：用 `trap` + `mktemp` 写一个"必清理、保退出码"的模板

**题目**：写一个脚本模板：创建临时目录，在中途失败时也能清理，并把真正的退出码返回给调用者。解释 `trap 'cmd' EXIT` 与 `trap 'cmd' ERR` 的差异。

<details>
<summary>Check Solution</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail
log() { printf '[%s] %s\n' "$(date +%F' '%T)" "$*" >&2; }
tmp=$(mktemp -d)
cleanup() { rm -rf -- "$tmp"; }
trap 'rc=$?; cleanup; exit $rc' EXIT               # 任何退出路径都清理，并还原原始退出码
trap 'log "ERROR: 第 $LINENO 行失败 (rc=$?)"' ERR    # 只打日志，不替代 EXIT 的清理
log "临时目录: $tmp"
cp ./data.csv "$tmp/" || { log "复制失败"; exit 3; }
wc -l < "$tmp/data.csv" >/dev/null
```

- `EXIT`（等价 `0`）在进程退出时**总**触发，适合资源清理；处理器里的 `$?` 就是退出码，必须 `rc=$?` 先存起来再 `exit $rc`，否则脚本会以 `cleanup` 的返回值（通常是 0）结束——这是"脚本明明失败却返回 0"的常见来源。
- `ERR` 在任一命令失败时触发（受 `set -e` 的例外规则约束），适合**记录上下文**（行号 `$LINENO`），但不覆盖所有退出路径（`exit 3` 不会触发 ERR，只触发 EXIT）。
- **为何用 `mktemp -d`**：固定名字（如 `/tmp/backup`）存在竞态与符号链接攻击面；`mktemp` 生成的路径带随机后缀且权限为 `700`，并配合 `set -u` 防止变量为空时误删。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：`for f in $(ls)` 有什么问题

**题目**：解释为什么 `for f in $(ls)` 是反模式，并给出三种正确遍历文件的方式。

<details>
<summary>Check Solution</summary>

**问题**：① `$(ls)` 的输出按 `IFS` 再切分，含空格/换行的文件名被拆成多个迭代项（命题 1）；② 输出含 `*` 等字符时会被再次做路径名展开，某些字符组合还会被当作选项传入命令；③ `ls` 默认不列出 `.` 开头文件造成漏处理，且它本身是一次额外的 `fork`+`exec`（见 2.5）。

**正确写法**：

```bash
for f in ./*.log; do printf '%s\n' "$f"; done               # ① 直接 glob（配 shopt -s nullglob 或 [[ -e $f ]] 守卫）
find . -maxdepth 1 -name '*.log' -exec printf '%s\n' {} +   # ② find -exec
find . -maxdepth 1 -name '*.log' -print0 | while IFS= read -r -d '' f; do printf '%s\n' "$f"; done   # ③ NUL 分隔
```

</details>

### 练习 2：`getopts` 与 `shift` 的配合

**题目**：写出一个脚本片段：接受 `-v`（详细模式）、`-o <file>`（输出文件）、`-r <n>`（重试次数），把剩余位置参数作为待处理文件列表。要求未知选项与缺少参数都能给出明确错误。

<details>
<summary>Check Solution</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail
verbose=0 out="" retries=3
while getopts ":vo:r:" opt; do
  case "$opt" in
    v) verbose=1 ;;
    o) out="$OPTARG" ;;
    r) retries="$OPTARG" ;;
    :) echo "错误: -$OPTARG 需要参数" >&2; exit 2 ;;
    \?) echo "错误: 未知选项 -$OPTARG" >&2; exit 2 ;;
  esac
done
shift $((OPTIND - 1))                  # 关键：丢弃已解析的选项，剩余位置参数才是文件列表
[[ "$retries" =~ ^[0-9]+$ ]] || { echo "错误: -r 必须是正整数" >&2; exit 2; }
(( $# > 0 )) || { echo "错误: 至少需要一个文件" >&2; exit 2; }
(( verbose )) && set -x                # 详细模式用 set -x 追踪
for f in "$@"; do                      # "$@" 保留每个参数边界
  printf '处理 %s (retries=%s, out=%s)\n' "$f" "$retries" "${out:-stdout}"
done
```

要点：选项串**前导 `:`** 开启静默模式，缺参时 `opt` 为 `:`, 由我们自己的分支处理；`$OPTIND` 是下一个待处理参数的索引，`shift $((OPTIND - 1))` 之后 `$@` 只剩位置参数；`-r` 的值必须校验（`set -u` 只管"是否定义"，不管"是否合法"）。

</details>

### 练习 3：写一个幂等的"等待服务就绪"函数

**题目**：写 `wait_for_port <host> <port> <timeout>`：轮询直到端口可连接或超时，成功返回 0、超时返回 1。要求不依赖固定 `sleep 1` 的粗糙等待，且可安全放入 `set -e` 脚本。

<details>
<summary>Check Solution</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail
wait_for_port() {
  local host="${1:?host}" port="${2:?port}" timeout="${3:-30}"
  local deadline=$(( SECONDS + timeout ))          # SECONDS 是 bash 内置的已运行秒数
  while :; do
    if nc -z -w 1 "$host" "$port" 2>/dev/null; then     # nc -z 只探测连接；在 if 中失败不触发 set -e
      printf '服务就绪: %s:%s\n' "$host" "$port"; return 0
    fi
    (( SECONDS >= deadline )) && { printf '等待 %s:%s 超时 (%ss)\n' "$host" "$port" "$timeout" >&2; return 1; }
    sleep 0.2                                       # 退避轮询：既快又不空转 CPU
  done
}
wait_for_port 127.0.0.1 8080 15 || exit 1
```

要点：① 用 `( ... )` 与 `$(( ))` 而非 `[ ... ]` 做数值比较；② `nc -z` 放在 `if` 条件中，失败不会触发 `set -e`；③ 用 `SECONDS`/`deadline` 做**超时上限**，比"循环 N 次 `sleep 1`"更精确；④ `sleep 0.2` 的退避轮询兼顾响应速度与 CPU 占用；⑤ 若不便用 `nc`，等价的 bash 原生探测是 `(exec 3<>/dev/tcp/$host/$port) 2>/dev/null`，或调用 `ss -ltn | grep -q ":$port "`。

</details>
