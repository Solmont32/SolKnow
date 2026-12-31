---
title: 编译、链接与工具链 (Build & Toolchain)
description: 从预处理到链接的四阶段、符号与 ABI、CMake 与调试/性能分析工具
---

# 编译、链接与工具链：从源码到可执行文件的四阶段

> **教材化导言**：写完 `.cpp` 只是第一步——代码要经过**预处理 → 编译 → 汇编 → 链接**才成为可执行文件；「头文件怎么写」「链接错误怎么查」「为什么换编译器就崩」「如何用 gdb / ASan 定位越界」全部取决于对这四个阶段的精确理解。本页把工具链拆成可验证的机制：每阶段产出什么、符号如何命名、静态库与共享库如何被解析、ABI 为何影响二进制兼容，最后落到 CMake 与调试/剖析工具。前置知识：C++ 基础语法、[现代 C++ 特性](./modern-cpp)。

<KnowledgeCard type="info" title="核心定义">

**翻译单元 (Translation Unit, TU)**：一个 `.cpp` 连同它递归包含的所有头文件，经预处理展开后的结果。

**目标文件 (object file)**：汇编后的产物，含机器码、**符号表**与**重定位表**；地址与外部符号未定，尚不能运行。

**ABI**：二进制接口——名字修饰、调用约定、结构体布局、异常处理模型、标准库二进制格式的集合。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Mechanisms & Proofs)

### 1.1 四个阶段与产物

| 阶段 | 驱动 | 产物（关键标志） | 典型命令 | 失败信息特征 |
| --- | --- | --- | --- | --- |
| 预处理 | `cpp` | 展开后的 TU（`-E`，`.ii`/`.i`） | `g++ -E main.cpp -o main.ii` | 找不到头文件、宏错误 |
| 编译 | `cc1plus` | 汇编文本（`-S`，`.s`） | `g++ -S main.ii -o main.s` | `expected ';'`、`no matching function` |
| 汇编 | `as` | 可重定位目标文件（`-c`，`.o`） | `g++ -c main.s -o main.o` | 极少（仅手写汇编） |
| 链接 | `ld`（经 `collect2`） | 可执行文件 / `.a` / `.so`（`-o`） | `g++ main.o -o main` | `undefined reference`、`multiple definition` |

日常的 `g++ main.cpp -o main` 只是让驱动**连续执行这四个阶段**；加 `-save-temps` 可保留中间产物以便观察。预处理只做文本级替换（`#include` 展开、宏替换、条件编译），任何「语法错误」都不可能出现在这一步。

### 1.2 头文件与包含：`"..."` vs `<...>`

- **搜索顺序**（不是语义差异）：`#include "x.h"` 先在包含者所在目录找，再按 `-I` 与系统目录；`#include <x>` 只查 `-I` 与系统目录。默认搜索路径可用 `g++ -v -E -x c++ /dev/null` 查看。
- **include guard**：`#ifndef FOO_H` / `#define FOO_H` / … / `#endif`，防止同一 TU 重复展开；**`#pragma once`** 非标准但三大编译器均支持，按文件去重，更快且不受宏名冲突影响。
- **前置声明**：只用指针/引用时写 `struct Foo;` 即可，避免 `#include`、打破循环依赖、缩短编译时间；需要完整类型（`sizeof`、访问成员）才必须包含定义。

<KnowledgeCard type="theorem" title="定理 1.1（单一定义规则 ODR）">

① 程序中每个**非 inline 函数、非 inline 变量**只能有一个定义，违反表现为链接错误 `multiple definition of ...`；② 类、模板、inline 函数、enum 可在多个 TU 中各有定义，但所有定义必须**逐 token 相同**且处于同一命名空间，违反属于未定义行为（多为静默的 ODR 违规）。

</KnowledgeCard>

**两种关键字的链接含义**：

- **`inline`**：函数获得**弱符号 / COMDAT** 属性，多个 TU 各有一份定义时链接器合并并任选其一——这是「头文件里能定义函数」的机制基础（模板与类内定义天然是 inline）。`inline` 只表示「允许重复定义」，不保证内联。
- **`static`（文件作用域）**：函数/全局变量获得**内部链接**，每个 TU 一份独立副本。头文件里写 `static` 函数虽不报重定义，但会在每个 TU 生成代码副本（膨胀），现代做法用 `inline` 或匿名命名空间。类内 `static` 成员是另一回事：C++17 起可用 `inline static` 在头文件中就地定义。

### 1.3 符号：修饰名、`extern "C"` 与强弱符号

C++ 支持重载与命名空间，符号名必须编码参数类型，即 **name mangling**：

```bash
$ g++ -c twosum.cpp -o twosum.o && nm twosum.o | grep two_sum
0000000000000000 T _Z7two_sumRKSt6vectorIiSaIiEEi     # 参数类型被编进符号名
$ nm -C twosum.o | grep two_sum                      # -C 直接反修饰（c++filt 亦可）
0000000000000000 T two_sum(std::vector<int, std::allocator<int> > const&, int)
```

`extern "C"` 关闭名字修饰，使 C++ 与 C 库互链：

```cpp
#ifdef __cplusplus
extern "C" {
#endif
int c_add(int a, int b);      // 符号名就是 c_add，而不是 _Z5c_addii
#ifdef __cplusplus
}
#endif
```

**强/弱符号规则**：普通函数与已初始化全局变量为**强符号**；`inline` 函数、模板实例化、`__attribute__((weak))` 为**弱符号**。链接器规则：多个强符号同名 → `multiple definition`；强 + 弱 → 取强；弱 + 弱 → 任选其一。这解释了「头文件里忘了 `inline` 的普通函数会报错，模板函数却不会」。

**模板实例化与编译器隐式生成**：模板在**使用点**隐式实例化（同一组实参在每个 TU 各生成一份，靠弱符号 / COMDAT 合并），故模板定义必须对使用者可见；也可用显式实例化 `template class std::vector<MyType>;` 强制在一处生成，压缩重复实例化并缩短编译。编译器还会隐式生成默认构造、析构、拷贝 / 移动操作、`operator=` 以及 vtable 与 typeinfo——它们同样是弱符号，这正是「类内定义的成员函数放头文件不报重定义」的原因。

<KnowledgeCard type="warning" title="undefined reference 的六类成因">

`undefined reference to 'X'` 是链接期「只有未定义引用、找不到定义」的统一报错，逐条排查：① **忘了把实现加入构建**（新增 `.cpp` 没写进 `add_executable` 或命令行）；② **静态库顺序错误**（`.a` 单遍从左到右扫描，被依赖的库要放后面）；③ **C/C++ 混编漏 `extern "C"`**（C 侧是 `c_add`，C++ 侧找 `_Z5c_addii`）；④ **模板 / inline 定义没放头文件**（模板需在使用处可见，或在 `.cpp` 显式实例化）；⑤ **声明与定义签名不一致**（漏 `const`、引用 `&`）；⑥ **漏链接系统库**（`-pthread`、`-lm` 等）。

</KnowledgeCard>

### 1.4 静态库与共享库

```bash
g++ -c math.cpp -o math.o && ar rcs libmath.a math.o              # 静态库：归档 + 符号索引
g++ -fPIC -c math.cpp -o math.pic.o && g++ -shared -o libmath.so math.pic.o   # 共享库
g++ main.o -L. -lmath -Wl,-rpath,'$ORIGIN' -o app                 # -L 目录，-l 名字，rpath 固化搜索路径
```

**`-fPIC` 的必要性**：共享库会被加载到任意基址，代码不能写死绝对地址，须通过 GOT/PLT 间接寻址；因此用非 PIC 的 `.o` 生成 `.so` 常报 `recompile with -fPIC`。

**运行期查找 `.so` 的顺序**：`DT_RPATH` → 环境变量 `LD_LIBRARY_PATH` → `DT_RUNPATH`（由 `-Wl,-rpath` 写入）→ `/etc/ld.so.cache`（`ldconfig` 生成，配置在 `/etc/ld.so.conf.d/*.conf`）→ 默认目录 `/lib`、`/usr/lib`。

| 维度 | 静态链接 (`.a`) | 动态链接 (`.so`) |
| --- | --- | --- |
| 可执行文件体积 | 大（代码被拷入） | 小（只留依赖记录） |
| 启动 / 调用开销 | 无加载与重定位开销 | 有加载与 PLT 间接调用开销 |
| 部署 | 自包含 | 依赖环境中 `.so` 存在且版本匹配 |
| 升级 | 需重新链接 | 替换 `.so` 即可（须保持 ABI 兼容） |
| 内存 | 每进程一份 | 同一 `.so` 代码段可跨进程共享 |
| 主要风险 | 符号冲突 / 重复定义 | ABI 漂移导致 `undefined symbol` 或崩溃 |

同样的库用 CMake 描述，同一份源码可同时产出两种形态：

```cmake
add_library(math_static STATIC math.cpp)                 # → libmath.a
add_library(math_shared SHARED math.cpp)                 # → libmath.so / .dll（CMake 自动补 -fPIC）
target_include_directories(math_static PUBLIC include)   # PUBLIC：使用者自动继承 include 路径
add_executable(app main.cpp)
target_link_libraries(app PRIVATE math_static)           # 静态链接：库代码被拷入 app
```

### 1.5 ABI 与二进制兼容

**结构体布局三规则**：① 成员按声明顺序排列，编译器在成员间插入 padding 使每个成员落在其对齐边界；② 结构体对齐等于最大成员的对齐（可用 `alignas` / `#pragma pack` 修改）；③ 总大小向对齐取整。

```cpp
struct A { char c; int i; double d; };   // c(1)+pad(3)+i(4)+d(8)              = 16
struct B { char c; double d; int i; };   // c(1)+pad(7)+d(8)+i(4)+pad(4)      = 24
struct C { double d; int i; char c; };   // 按大小降序：d(8)+i(4)+c(1)+pad(3) = 16
```

按大小降序排列可消除大部分 padding，但**成员顺序变化会破坏 ABI**——已发布的结构体不要重排，可用 `offsetof` 与 `static_assert(sizeof(T) == ...)` 在编译期守护。

**ABI 的组成**：名字修饰规则、参数传递与调用约定、类/结构体布局（含 vtable 布局）、异常处理模型、标准库二进制格式。`-std=c++17` 与 `-std=c++20` 通常不改 ABI，但**库版本会**：libstdc++ 的 `_GLIBCXX_USE_CXX11_ABI` 决定 `std::string` 的符号是 `std::__cxx11::basic_string` 还是 `std::basic_string`；不同工具链或不同 ABI 构建的 `.so` 混链，就会出现成片的 `undefined reference to std::__cxx11::...`。**结论**：整条链路（编译器、标准库、所有三方 `.so`）统一版本，并在 CI 中固定。

### 1.6 编译选项：优化、警告与消毒器

| 选项 | 作用 | 场景 |
| --- | --- | --- |
| `-O0` / `-O1` / `-O2` / `-O3` | 优化等级逐级增强（内联、循环、向量化） | `-O2` 为常用发布级别 |
| `-Os` / `-Og` | 优化体积 / 保留调试体验的优化 | 嵌入式、兼顾调试 |
| `-g`（`-g3` 含宏） | 生成 DWARF 调试信息 | 所有需要 gdb / profiler 的构建 |
| `-Wall -Wextra -Wpedantic -Werror` | 打开常用警告并把警告当错误 | 建议从第一天开启 |
| `-fsanitize=address,undefined` | ASan + UBSan：越界、UAF、泄漏、未定义行为 | 每次提交的测试构建 |
| `-fno-omit-frame-pointer` | 保留帧指针 | 改善 ASan / profiler 的栈回溯 |
| `-DNDEBUG` | 关闭 `assert`（`Release` 默认加） | 发布构建 |
| `-D_GLIBCXX_DEBUG` | libstdc++ 调试模式：越界下标、非法 / 失效迭代器在容器操作处即报错 | 调试期定位「迭代器越界」 |
| `-flto` | 链接期优化，可跨 TU 内联 | 追求极致性能时实测 |

<KnowledgeCard type="tip" title="Debug 与 Release 的差异要可预期">

调试构建用 `-g -O0 -fsanitize=address,undefined`；发布构建用 `-O2 -DNDEBUG`。**不要用 `assert` 做参数校验或副作用**——它在 `NDEBUG` 下连同表达式一起被移除。

</KnowledgeCard>

### 1.7 CMake：最小可用模板与 out-of-source 构建

```cmake
cmake_minimum_required(VERSION 3.16)
project(twosum LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)          # 关闭 GNU 扩展，保证可移植

add_executable(twosum src/main.cpp src/twosum.cpp)   # 两个 TU 一起链接
target_include_directories(twosum PRIVATE include)   # 让 #include "twosum.hpp" 生效
target_compile_options(twosum PRIVATE -Wall -Wextra -Wpedantic)
# target_link_libraries(twosum PRIVATE some_lib)     # 有依赖库时添加
```

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release   # 配置：-S 源码目录，-B 构建目录
cmake --build build -j && ./build/twosum         # 构建并运行
```

**为什么坚持 out-of-source**：产物全部落在 `build/`，源码目录保持干净，且同一份源码可并存 `build-debug/`、`build-release/`、`build-asan/` 多个配置互不干扰。**为什么用 `target_*`**：现代 CMake 以 target 为中心，`PRIVATE` 依赖只影响本 target、`PUBLIC` 才向使用者传递，避免全局 `include_directories` 带来的污染。

**依赖查找与传播**：`find_package(Threads REQUIRED)` 后 `target_link_libraries(app PRIVATE Threads::Threads)`；`IMPORTED` 目标自带 `INTERFACE_INCLUDE_DIRECTORIES`，`PUBLIC` 会把它继续传给「使用者的使用者」，`PRIVATE` 只自己用。**生成器表达式**按配置期条件生成选项，如 `target_compile_options(app PRIVATE $<$<CXX_COMPILER_ID:GNU,Clang>:-Wall -Wextra>)`、`target_compile_definitions(app PRIVATE $<$<CONFIG:Debug>:DEBUG_BUILD>)`——一份 `CMakeLists.txt` 即可区分 Debug/Release 与 GCC/Clang/MSVC。

**增量构建与 `ccache`**：Make/Ninja 按「目标依赖的源文件 + 头文件 + 编译选项」的时间戳与哈希决定是否重编：改一个 `.cpp` 只重编一个 TU，改一个被广泛包含的头文件会触发大面积重编（这正是前置声明与 PCH 预编译头的价值）。`ccache` 在编译器外包一层，以「预处理后文本 + 选项 + 编译器版本」为键缓存目标文件，切换分支或 `rm -rf build` 后仍可秒级命中；CMake 侧用 `-DCMAKE_CXX_COMPILER_LAUNCHER=ccache` 启用。减少编译工作量（增量构建）与缩短单次编译（ccache）是两条独立的优化轴。

### 1.8 调试与性能分析工具

**gdb 常用命令**：

| 命令 | 含义 |
| --- | --- |
| `run`（`r`） | 运行（可带参数） |
| `break func` / `break file:line`（`b`） | 设断点 |
| `bt` | 打印调用栈（崩溃后第一时间看它） |
| `print expr`（`p`） / `watch expr` | 求值打印 / 观察点（表达式被写入时暂停） |
| `next`（`n`） / `step`（`s`） | 单步跳过函数 / 进入函数 |
| `info locals` / `frame n` | 查看当前帧局部变量 / 切换到栈帧 n |
| `continue`（`c`） / `finish` | 继续运行 / 运行到当前函数返回 |

**core dump**：崩溃时把内存镜像写入 core 文件，事后 `gdb ./prog core` 再 `bt` 定位崩溃点；Linux 需先 `ulimit -c unlimited`（落盘位置由 `/proc/sys/kernel/core_pattern` 决定）。它保存的是**崩溃瞬间的完整现场**，比日志可靠得多。

**valgrind 与 perf 一句话**：`valgrind --leak-check=full ./prog`（memcheck）无需重编译即可发现未初始化读取、越界与泄漏，代价是 10~30 倍减速；`--tool=helgrind` 查数据竞争；`valgrind --tool=callgrind ./prog && callgrind_annotate callgrind.out.*` 按**指令数**记录调用图与逐行开销（配 `kcachegrind` 可视化）；`perf record -g ./prog && perf report` 采样得到 CPU 热点，配合 `perf script | flamegraph.pl` 生成火焰图。

| 工具 | 用途 |
| --- | --- |
| `nm -C prog` | 列符号表：`T` 已定义代码、`D/B` 数据、`U` 未定义引用 |
| `ldd prog` | 列共享库依赖与**实际解析路径**（验证 rpath / `LD_LIBRARY_PATH`） |
| `objdump -d prog` | 反汇编；`-h` 看段、`-t` 看符号表 |
| `readelf -h/-S/-s/-d prog` | 查看 ELF 头、段表、符号表、动态段（`DT_NEEDED`、`RUNPATH`） |

### 1.9 跨平台构建要点

- **编译器差异**：MSVC 用 `/O2 /W4 /std:c++17` 而非 `-O2`，CMake 可用 `$<$<CXX_COMPILER_ID:MSVC>:...>` 统一；`__attribute__((...))` 等 GNU 扩展须用 `#if defined(__GNUC__)` 保护。
- **动态库导出**：`.so` 默认导出全部符号（可用 `-fvisibility=hidden` 收紧），`.dll` 则必须显式导出——`__declspec(dllexport/dllimport)` 或 CMake 的 `WINDOWS_EXPORT_ALL_SYMBOLS`；头文件里通常用 `MYLIB_API` 宏按平台切换。
- **类型与布局**：`sizeof(long)`、`char` 是否有符号、`wchar_t` 宽度因平台而异——统一用 `<cstdint>` 的固定宽度类型，并用 `static_assert(sizeof(T) == ...)` 守护布局假设。
- **路径与脚本**：CMake 内一律用 `/` 分隔路径，构建脚本不依赖特定 shell；CI 至少覆盖 Linux / macOS / Windows 三套工具链（或用交叉编译矩阵）。

---

## 2. 诊断速查：从错误信息回到机制

| 错误信息 | 机制 | 修复 |
| --- | --- | --- |
| `undefined reference to 'foo(int)'` | 有声明无定义，或定义未参与链接 | 把实现源文件加入 target；`nm -C` 确认符号是否出现 |
| `undefined reference to 'std::__cxx11::...'` | 标准库 ABI 不一致 | 统一编译器与 `_GLIBCXX_USE_CXX11_ABI` |
| `multiple definition of 'foo(int)'` | 头文件里定义了非 inline 函数/全局变量，被多个 TU 包含 | 改 `inline` 或移入 `.cpp`（include guard 只能防同一 TU） |
| `undefined reference` 而库明明已 `-l` | 静态库顺序错误（依赖者在前） | 调整 `-l` 顺序，或用 `--start-group ... --end-group` |
| 运行时 `cannot open shared object file` | 找不到 `.so` | `ldd` 确认；设 `LD_LIBRARY_PATH`、写 `-Wl,-rpath` 或 `ldconfig` |
| `recompile with -fPIC` | 非 PIC 目标文件用于共享库 | 编译加 `-fPIC` |

---

## 3. 代码实现 (Implementation)

最小但完整的 **TwoSum** 工程：头文件声明 + 独立实现源文件 + 入口 + CMake 构建（`include/twosum.hpp`、`src/twosum.cpp`、`src/main.cpp`、`CMakeLists.txt`）。

```cpp
// include/twosum.hpp
#pragma once                         // 防止同一 TU 重复展开
#include <utility>
#include <vector>

// 返回满足 nums[i] + nums[j] == target 的两个下标；题设保证恰有一组解
std::pair<int, int> two_sum(const std::vector<int>& nums, int target);
```

```cpp
// src/twosum.cpp —— 单独编译为一个目标文件，声明与定义分离
#include "twosum.hpp"
#include <unordered_map>

std::pair<int, int> two_sum(const std::vector<int>& nums, int target) {
    std::unordered_map<int, int> seen;              // 值 -> 下标；O(n) 时间、O(n) 空间
    for (int i = 0; i < static_cast<int>(nums.size()); ++i) {
        auto it = seen.find(target - nums[i]);
        if (it != seen.end()) return {it->second, i};   // 找到配对
        seen.emplace(nums[i], i);
    }
    return {-1, -1};
}
```

```cpp
// src/main.cpp
#include "twosum.hpp"
#include <cassert>
#include <iostream>

int main() {
    auto [i, j] = two_sum({2, 7, 11, 15}, 9);       // C++17 结构化绑定
    assert(i == 0 && j == 1);                       // NDEBUG 下会被移除
    std::cout << "matched indices: " << i << ", " << j << '\n';
    return 0;
}
```

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j && ./build/twosum   # CMake 链路
g++ -std=c++17 -O2 -Wall -Wextra -Iinclude src/main.cpp src/twosum.cpp -o twosum            # 手写链路
```

---

## 4. 教材化例题与解析

### 例题 1：解释一个 `undefined reference` 的成因与修复

**题目**：工程有 `main.cpp`（调用 `two_sum`）、`twosum.cpp`（定义 `two_sum`）、静态库 `libutil.a`（含 `log_msg`，它又调用 `util_time`）与 `libtime.a`（定义 `util_time`）。命令 `g++ -std=c++17 main.cpp -L. -ltime -lutil -o app` 报错，指出全部原因并修复。

<details>
<summary>Check Solution</summary>

两层原因：

1. **`twosum.cpp` 未参与链接**：`main.cpp` 只有 `two_sum` 的声明，链接器找不到定义 → `undefined reference to two_sum(...)`。修复：把 `twosum.cpp` 加进命令行（或 `add_executable`）。
2. **静态库顺序错误**：GNU ld 对 `.a` 做**从左到右单遍扫描**——扫描 `-ltime` 时还没有对 `util_time` 的未定义引用，`libtime.a` 被整体跳过；扫描 `-lutil` 时拉入 `log_msg`，它新引入的 `util_time` 却再无机会回到 `libtime.a` 解析。修复：**依赖者放前面**，改为 `-lutil -ltime`。

```bash
g++ -std=c++17 -O2 -Wall -Wextra -Iinclude main.cpp twosum.cpp -L. -lutil -ltime -o app
nm -C main.o | grep ' U '          # 查看仍未被定义的符号
nm -C libutil.a | grep log_msg     # 确认库内是否真的有该符号
```

**记忆要点**：`.o`/`.cpp` 总是全部参与链接，不受顺序影响；受限的是 `.a` 这类「按需抽取成员」的归档库，因此「用到谁就把谁写在后面」。

</details>

### 例题 2：用 ASan 定位越界读写

**题目**：指出下面程序的问题，并写出编译命令与期望的 ASan 报告关键行。

```cpp
#include <iostream>
int main() {
    int* a = new int[4]{1, 2, 3, 4};
    std::cout << a[4] << '\n';      // 问题在这里
    delete[] a;
}
```

<details>
<summary>Check Solution</summary>

**问题**：`a` 只有 4 个元素（下标 0~3），`a[4]` 是**堆缓冲区越界读**，属未定义行为。编译与运行：

```bash
g++ -std=c++17 -g -O0 -fsanitize=address,undefined -fno-omit-frame-pointer asan.cpp -o asan
./asan
```

**期望报告（关键行）**：

```text
ERROR: AddressSanitizer: heap-buffer-overflow ... READ of size 4 at ...
    #0 ... in main asan.cpp:4
0x... is located 0 bytes to the right of 16-byte region allocated by thread T0 here:
    #0 ... in operator new[](unsigned long)
    #1 ... in main asan.cpp:3
```

**读法**：`READ of size 4` 是读 4 字节；`0 bytes to the right of 16-byte region` 说明越界位置正好紧贴 16 字节（`4 × 4`）分配区的右侧；`asan.cpp:4` 是**使用点**、`asan.cpp:3` 是**分配点**，两者对照即可定位根因。`-g` 提供行号、`-fno-omit-frame-pointer` 保证栈回溯完整。

**修复**：边界改为 `i < 4`；或改用 `std::vector<int>` 配 `at()`、`std::array` 配范围 `for`，让越界在类型或运行期显式暴露。

</details>

### 例题 3：`extern "C"` 与 C/C++ 混编

**题目**：`cu.c` 用 gcc 编译为 `cu.o`，其中定义 `int c_add(int, int);`。C++ 程序 `main.cpp` 只写了同名声明并调用，链接报 `undefined reference to c_add(int, int)`。解释原因并修复。

<details>
<summary>Check Solution</summary>

**原因**：C++ 编译器对声明按 C++ 规则做了名字修饰，`main.o` 需要 `_Z5c_addii`；而 `cu.o` 由 C 编译器生成，符号就是 `c_add`。用 `nm` 可直接看到差异：

```bash
nm cu.o | grep c_add        # 0000000000000000 T c_add
nm main.o | grep c_add      #                  U _Z5c_addii
```

**修复**：在 C++ 侧用 `extern "C"` 禁止修饰；规范做法是让 C 头文件自带兼容开关：

```c
/* cu.h */
#ifdef __cplusplus
extern "C" {
#endif
int c_add(int a, int b);
#ifdef __cplusplus
}
#endif
```

```bash
gcc -c cu.c -o cu.o && g++ -std=c++17 main.cpp cu.o -o app && ./app
```

对称地，C 代码调用 C++ 函数时也必须为被调函数提供 `extern "C"` 入口（内部实现仍可写 C++）。注意 `extern "C"` 只关闭名字修饰，不改变参数传递与语义，因此**不能用于重载函数**（重载依赖修饰名区分）。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：写出四阶段命令与产物分析

**题目**：给定 `hello.cpp`，写出只预处理、只编译为汇编、只汇编为目标文件的命令与后缀，并解释 `hello.o` 为何不能直接运行。

<details>
<summary>Check Solution</summary>

```bash
g++ -E hello.cpp -o hello.ii     # 预处理：展开头文件与宏，仍是 C++ 文本
g++ -S hello.ii  -o hello.s      # 编译：语义分析 + 优化 + 代码生成，输出汇编文本
g++ -c hello.s   -o hello.o      # 汇编：生成可重定位目标文件（ELF）
```

`hello.o` 不能运行：① 它是**可重定位**文件，段内地址仍是相对偏移，需链接器重定位并分配最终虚拟地址；② 对 `std::cout`、`__cxa_atexit` 等外部符号只有**未定义引用**；③ 缺少入口与启动代码（`_start`、crt 启动序列调用 `main`）。链接阶段的 `g++ hello.o -o hello` 完成符号解析与重定位，并由启动代码接管后才进入 `main`。

</details>

### 练习 2：结构体布局与 `sizeof` 推导

**题目**：设 `char` 对齐 1、`int` 对齐 4、`double` 对齐 8，求 `sizeof`：`struct A { char c; int i; double d; };`、`struct B { char c; double d; int i; };`、`struct C { double d; int i; char c; };`，并给出 `#pragma pack(1)` 下 `A` 的大小。

<details>
<summary>Check Solution</summary>

- `A`：`c`(1) + pad(3) + `i`(4) + `d`(8) = **16**。
- `B`：`c`(1) + pad(7) + `d`(8) + `i`(4) + 尾部 pad(4) = **24**（尾部 padding 保证总大小是最大对齐 8 的倍数，使数组元素 `B[1]` 仍对齐）。
- `C`：`d`(8) + `i`(4) + `c`(1) + pad(3) = **16**。
- `#pragma pack(1)`：取消对齐约束，`A` = 1 + 4 + 8 = **13**（代价是成员可能跨缓存行，且非对齐访问在部分架构上降速甚至触发异常）。

**启示**：按大小降序排列可把 `B` 从 24 压到 16 字节；但成员顺序变化会破坏 ABI，已发布结构体应冻结布局并用 `static_assert(sizeof(T) == 16)` 守护。

</details>

### 练习 3：运行时找不到共享库的排查

**题目**：`./app` 报 `error while loading shared libraries: libfoo.so: cannot open shared object file`。给出诊断命令、三条修复路径，以及如何在构建期固化搜索路径。

<details>
<summary>Check Solution</summary>

**诊断**：`ldd ./app` 会显示 `libfoo.so => not found`；`readelf -d ./app | grep -E 'RPATH|RUNPATH|NEEDED'` 可看它只有 `NEEDED` 而无搜索路径。

**修复路径**（从临时到固化）：① 临时：`LD_LIBRARY_PATH=/path/to/lib ./app`；② 系统级：把库目录写入 `/etc/ld.so.conf.d/foo.conf` 后执行 `ldconfig` 重建 `/etc/ld.so.cache`；③ 构建期固化：链接时加 `-Wl,-rpath,'$ORIGIN/../lib'`（`$ORIGIN` 为可执行文件所在目录，便于随包分发），ELF 中体现为 `DT_RUNPATH`，`ldd` 随即能找到。

**注意**：还要保证 `.so` 主版本号一致（如 `libfoo.so.1`），否则会因 `required version GLIBCXX_3.4.xx not found` 等 ABI 问题失败——动态链接把「版本匹配」的责任从构建期转移到了部署期，这正是 1.4 节取舍的核心。

</details>
