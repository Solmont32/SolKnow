---
title: 标准库与工程化 (Stdlib & Engineering)
description: 核心标准库模块、虚拟环境与依赖管理、日志、异常规范与测试
---

# 标准库与工程化：从模块速查到可交付项目

> **教材化导言**：Python 的「 batteries included」不是口号，而是生产力来源：路径、日期、JSON、CSV、日志、命令行、测试、性能剖析全部在标准库内。但**会用 API 与会做工程是两件事**——后者要求理解导入机制、虚拟环境隔离原理、日志的层次结构、异常的精确执行顺序，以及如何用测试与剖析把代码收口。本页以「原理 → 速查 → 完整示例 → 例题 → 练习」的方式组织，前置知识：[基础与容器](./basics)与[函数与模块化](./functions-modules)。

<KnowledgeCard type="info" title="核心定义">

**标准库 (standard library)**：随解释器分发的模块集合，无需安装即可 `import`，稳定性受 PEP 与向后兼容政策保护。

**虚拟环境 (virtual environment)**：一个目录，内含独立解释器入口与 `site-packages`；其本质是让 `sys.prefix` 指向该目录，从而切换第三方包的搜索路径。

</KnowledgeCard>

---

## 1. 定义与形式化推导 (Definitions & Mechanics)

### 1.1 导入机制与 `sys.path` 解析顺序

执行 `import foo` 时，解释器按固定顺序工作：

1. 查 `sys.modules` 缓存——已导入的模块直接返回（因此**模块只执行一次**）；
2. 依次在内置模块表中查找，再沿 `sys.path`（脚本所在目录、`PYTHONPATH`、标准库目录、`site-packages`）用 finder/loader 查找，命中后编译为字节码缓存到 `__pycache__/*.pyc`。

由此推出三条工程规则：① 模块导入有副作用（顶层代码会执行一次）时必须是幂等的；② 同名模块遮蔽（shadowing）很危险——本地 `logging.py` 会覆盖标准库；③ 包就是含 `__init__.py` 的目录，`__init__.py` 在导入包时执行一次，应当**保持轻薄**（只导出公共 API）。

### 1.2 虚拟环境为什么能隔离

创建：`python -m venv .venv`。激活脚本只做两件事——把 `.venv/Scripts`（或 `bin`）放进 `PATH`，并设置 `VIRTUAL_ENV`；真正起作用的是**解释器自身**：它读取同目录的 `pyvenv.cfg`，把 `sys.prefix` 指向 `.venv`，于是 `site.getsitepackages()` 返回 `.venv/Lib/site-packages`。

<KnowledgeCard type="theorem" title="命题 1.1（虚拟环境隔离性）">

设项目 $A$、$B$ 各自使用独立虚拟环境，则 $A$ 的 `sys.prefix` 指向 $A$ 的环境目录，第三方包的搜索路径仅包含 $A$ 的 `site-packages`（与系统目录只读共享标准库）。因此 $A$ 执行 `pip install` 写入 $A$ 的环境目录，不会改变 $B$ 的可见模块集合；若两者依赖同一包的冲突版本，也不会互相破坏。

</KnowledgeCard>

注意：**激活不是必需的**。用 `.venv\Scripts\python -m pip install ...` 或 `.venv\Scripts\python -m pytest` 直接调用该环境的解释器，隔离同样成立——这也是 CI 脚本里更可靠的写法（不依赖 shell 状态）。
### 1.3 依赖管理：`venv` / `pip` / `pyproject.toml`

- **`pip` + `requirements.txt`**：`pip install -r requirements.txt` 安装；`pip freeze > requirements.txt` 导出**精确版本集合**（锁定的最小形式）。
- **`pyproject.toml`（PEP 518/517 + PEP 621）**：现代包的标准声明文件——`[build-system]` 声明构建后端（如 `hatchling`、`setuptools`），`[project]` 声明名称、版本、依赖与入口点；`pip install .` 与 `pip install -e .`（可编辑安装）都以它为准。
- **版本约束运算符**：`==1.2.3`（精确）、`~=1.2`（兼容，等价 `>=1.2,<2.0`）、`>=1.2,<2.0`（区间）。**应用项目应生成锁文件**固定间接依赖，**库项目应写宽松区间**避免与用户环境冲突。
- **工具生态一句话**：`pipx` 把 CLI 工具装进各自的隔离环境并暴露可执行文件；`uv` 是用 Rust 重写的极快解析/安装工具，兼容 `pip` 接口与 `pyproject.toml`。

```bash
python -m venv .venv              # 创建环境
.venv\Scripts\activate            # 激活（Linux/macOS: source .venv/bin/activate）
pip install -e .[dev] && pip freeze > requirements.lock   # 可编辑安装 + 锁定版本
```

### 1.4 `logging` 的结构：Logger / Handler / Formatter

- **Logger**：按名字组成**树状层次**（`app.db` 的父 logger 是 `app`）。日志记录先判断是否达到该 logger 的**有效级别**（自身级别，或未设置时向父级继承），再交给它的 Handler；传播 (`propagate`) 默认开启，记录会继续上传给父 logger，故**只在根 logger 配置一次 Handler**，否则会重复输出。
- **Handler**：决定「写到哪」（`StreamHandler` 到 stderr、`FileHandler` 到文件、`RotatingFileHandler` 按大小滚动），并有自己的级别做二次过滤。
- **Formatter**：决定「长什么样」，`%(asctime)s %(levelname)s %(name)s: %(message)s` 是通用格式；用 `log.info("x=%s", x)` 惰性格式化，避免日志被过滤时仍付出字符串拼接成本。

**生产代码为什么不用 `print`**：① 没有级别，无法在不改代码的前提下开关调试信息；② 无法切换输出目的地（stderr / 文件 / 日志收集系统）；③ 没有时间戳、模块名、线程信息；④ 写到 stdout 会**污染 CLI 的数据输出**（`stdout` 应只留给结果，诊断信息走 `stderr`）；⑤ 无法按模块粒度控制详细程度。调试期临时 print 可以，交付前必须换成 `logging`。

### 1.5 异常规范：执行顺序、异常链与 EAFP

<KnowledgeCard type="theorem" title="命题 1.2（`try/except/else/finally` 执行顺序）">

设 `try` 块体为 $B$、异常处理器为 $E$、`else` 块为 $L$、`finally` 块为 $F$：

| 情形 | 执行序列 |
| --- | --- |
| $B$ 正常结束 | $B \to L \to F$ |
| $B$ 抛出且被 $E$ 捕获 | $B \to E \to F$（$L$ 跳过） |
| $B$ 抛出未被捕获 | $B \to F$，随后异常继续向外传播 |
| $B/E/L$ 中有 `return` | 先执行 $F$，再真正返回 |
| $F$ 中有 `return` | **覆盖**此前的返回值与异常（反模式，禁止） |

</KnowledgeCard>

- **`else` 的用途**：把「只有没出错才执行」的代码与 `try` 分开，既缩小 `try` 的保护范围，也避免误捕获 `else` 里抛出的异常。
- **异常链与自定义层次**：`raise NewError("...") from exc` 显式设置 `__cause__`，形成可追溯的因果链（不写 `from` 时隐式保留 `__context__`，`from None` 表示有意切断）。**不要用裸 `except:`** 吞掉一切（会连 `KeyboardInterrupt`/`SystemExit` 一并吞下），至少写 `except Exception`。为库定义 `class DataError(Exception)` 再派生 `class ParseError(DataError)`，让调用方按粒度捕获，同时尊重内建语义（参数错误用 `ValueError`，类型不符用 `TypeError`）。**EAFP vs LBYL**：EAFP（*Easier to Ask Forgiveness than Permission*）是「先做，出错再处理」，LBYL（*Look Before You Leap*）是「先检查再操作」。Python 惯用 EAFP（`try: d[k] except KeyError`）：① 省去重复查找；② 避免检查与使用之间的竞态窗口（TOCTOU）；③ 对自定义 `__getitem__`/属性语义更一致。但「不存在」是常见分支时应用 `dict.get` / `defaultdict` / `hasattr`。

### 1.6 项目结构与入口

```text
myproj/
├── pyproject.toml
├── src/myproj/
│   ├── __init__.py        # 导出公共 API，保持轻薄
│   ├── __main__.py        # 支持 python -m myproj
│   └── cli.py
└── tests/test_cli.py
```

`src/` 布局强迫测试针对「已安装的包」而不是「当前目录的源码」，能暴露打包配置错误。`if __name__ == "__main__":` 的意义：模块被 `import` 时 `__name__` 是模块名、被直接运行（或 `-m`）时是 `"__main__"`，因此把入口逻辑放在该守卫下，模块**既可导入又可执行**；`__main__.py` 则让整个包能作为程序运行。

### 1.7 打包与发布：sdist、wheel 与入口点

- **sdist（源码分发，`.tar.gz`）**：只含源码与构建脚本，安装时需在用户机器上重新构建；**wheel（`.whl`）**：预构建分发包，含已编译扩展与 `.dist-info` 元数据，安装即解压，**快且可复现**。`python -m build` 同时产出两者，`twine upload dist/*` 上传到 PyPI。
- **`__init__.py`**：标记目录为包并在导入包时执行一次，应只做**公共 API 导出**（`__all__`），重逻辑放子模块，避免「导入即昂贵」。
- **console_scripts 入口**：`pyproject.toml` 的 `[project.scripts]` 声明 `myproj = "myproj.cli:main"`，安装后生成同名可执行文件，其内容等价于「导入 `myproj.cli` 并调用 `main()`」；因此 `main()` 应**返回退出码**而不是直接 `sys.exit`，便于测试与复用。

---

## 2. 标准库速查与工程规范

### 2.1 常用标准库模块速查表

| 模块 | 核心 API | 典型用途 |
| --- | --- | --- |
| `os` / `os.path` | `os.environ`、`os.getcwd`、`os.walk` | 环境变量、旧式路径操作 |
| `pathlib` | `Path`、`/` 运算符、`read_text`、`rglob`、`glob` | 现代面向对象路径处理 |
| `sys` | `sys.argv`、`sys.path`、`sys.exit`、`sys.stderr` | 解释器交互与退出码 |
| `shutil` | `copy2`、`copytree`、`move`、`rmtree`、`disk_usage` | 高层文件操作 |
| `glob` | `glob.glob`、`iglob` | 通配符匹配（新代码优先 `Path.glob`） |
| `datetime` | `datetime`、`date`、`timedelta`、`timezone`、`strptime` | 时间计算与格式化（优先带时区的对象） |
| `json` | `loads`/`dumps`、`load`/`dump` | 结构化数据序列化 |
| `csv` | `csv.reader`、`csv.DictReader`、`csv.writer` | 表格数据读写 |
| `collections` | `deque`、`Counter`、`defaultdict`、`namedtuple`、`ChainMap` | 专用容器 |
| `itertools` | `chain`、`islice`、`groupby`、`product`、`count`、`starmap` | 流式组合与惰性迭代 |
| `functools` | `lru_cache`、`partial`、`wraps`、`reduce`、`cached_property` | 函数组合与缓存 |
| `logging` | `getLogger`、`basicConfig`、`dictConfig` | 分级日志 |
| `argparse` | `ArgumentParser`、`add_argument`、`subparsers` | 命令行解析 |
| `subprocess` | `run`、`Popen`、`check_output` | 调用外部进程（默认避免 `shell=True`） |
| `re` | `search`、`findall`、`sub`、`compile`、命名组 | 正则匹配（先 `compile` 复用） |
| `unittest` / `pytest` | `assertEqual` / `assert`、`fixture` | 测试框架（见 2.3） |
| `typing` | `list[int]`、`Optional`、`Protocol`、`Literal` | 静态类型标注（配合 mypy/pyright） |
| `dataclasses` | `@dataclass`、`field(default_factory=...)` | 数据载体类，自动生成 `__init__/__repr__/__eq__` |
| `contextlib` | `contextmanager`、`suppress`、`redirect_stdout`、`closing` | 简化上下文管理器 |

### 2.2 为什么用 `pathlib.Path` 替代字符串拼接

- **拼路径**：`Path(a) / b` 运算符重载，自动使用当前平台分隔符；字符串拼接要反复调用 `os.path.join` 且易漏分隔符或写死 `/`、`\`。
- **取分量**：`.parent` / `.name` / `.suffix` / `.stem` 一步到位，不必多次调用 `os.path.split`、`splitext`。
- **递归查找与读写**：`Path.rglob("*.py")` 直接产出 `Path` 对象；`.read_text(encoding="utf-8")` 省去手工 `open`。`Path` 是**惰性**对象——构造与 `/` 运算不访问文件系统，只有 `exists()`、`stat()`、`is_file()` 等查询才触及磁盘。养成「函数参数与返回值一律用 `Path`」的习惯，可消灭绝大多数因字符串路径引发的 bug（尤其 Windows 反斜杠转义问题）。

### 2.3 测试：`unittest` 与 `pytest` 对比

| 维度 | `unittest` | `pytest` |
| --- | --- | --- |
| 断言风格 | `self.assertEqual(a, b)` 等专用方法 | 裸 `assert a == b`（失败时重写断言表达式并给出差异） |
| 用例组织 | 继承 `TestCase` | 普通函数 `test_*` |
| 夹具 (fixture) | `setUp/tearDown`、`setUpClass`，隐式、作用域固定 | `@pytest.fixture`，**依赖注入 + 可组合 + 作用域（function/module/session）可选** |
| 参数化 | `subTest` 较繁琐 | `@pytest.mark.parametrize` |

**`unittest.mock` 范式**：单元测试不应触碰网络、时钟、文件系统等真实依赖。`with patch("myproj.cli.Path.stat") as m:`（或装饰器 `@patch(...)`）在作用域内临时替换目标；**关键是 patch「被查找处的名字」**——模块里写了 `from datetime import datetime`，就要 patch `myproj.mod.datetime` 而非 `datetime.datetime`。`m.return_value` 指定返回值、`m.side_effect` 指定异常或副作用序列、`m.assert_called_once_with(...)` 断言交互；pytest 的 `monkeypatch` / `tmp_path` fixture 是更轻量的替代。

**覆盖率**：用 `coverage.py`（`pytest --cov=myproj`）统计被执行的行，目标不是 100% 而是「分支与边界有覆盖」。**`doctest`** 一句话：把文档字符串里的交互示例（`>>>`）当作测试执行，适合让注释与行为同步演化。

### 2.4 性能剖析：先度量，再优化

- **`timeit`**：测量小段代码耗时，最小化启动噪声（`timeit.timeit("sum(range(100))", number=10000)`），适合比较两种写法的常数因子。
- **`cProfile`**：函数级剖析，输出 `ncalls`、`tottime`（函数自身耗时）、`cumtime`（含被调用者）与 `percall`；`python -m cProfile -s tottime script.py` 按自身耗时排序即可定位**热点函数**。**火焰图**一句话：把 `cProfile` 或 `py-spy` 的采样数据渲染为宽度正比于耗时的嵌套矩形，一眼看出时间花在哪条调用链上。
- **`line_profiler`（第三方）**：用 `@profile` 装饰目标函数、`kernprof -l -v script.py` 运行，把粒度细化到**逐行耗时**，用于确认热点函数里具体是哪一行（`cProfile` 只能定位到函数级）。
- **常见优化手段**：① 把全局查找绑定为局部变量（`append = out.append` 走 `LOAD_FAST`）；② 避免在循环内做属性查找（`self.x` 每次都要 `LOAD_ATTR`）；③ 把循环压给 C 实现的内置函数（`sum(map(f, xs))`、`any`、`all`、`"".join(parts)` 而非 `+`）；④ 用 `set`/`dict` 把成员判断从 $O(n)$ 降到 $O(1)$；⑤ 记忆化（`functools.lru_cache`）消除重复计算；⑥ 别在循环里反复构造相同结构。
- **常见性能反模式**：循环内用 `+` 拼接大字符串（应 `"".join(parts)`）、循环内反复 `len()` 与属性查找、用 `x in big_list` 做线性成员判断（应 `set` / `dict`）、无界缓存（`lru_cache(maxsize=None)` 装饰实例方法会让实例无法回收）、在循环里重复 `re.compile`、以及读写文本不写 `encoding="utf-8"` 引发的平台相关乱码。

### 2.5 代码质量工具链：格式化 / 静态检查 / 类型检查

- **`black`**：无条件格式化，消除一切风格争论（`black --check .` 供 CI 把关）；**`ruff`**：Rust 实现的 linter 兼格式化器（取代 flake8 / isort / pyupgrade），`ruff check . --fix` 与 `ruff format .` 已是主流工作流。
- **`mypy` / `pyright`**：基于 `typing` 标注的静态类型检查，`mypy --strict src` 可由严到宽分模块推行；标注不改变运行时行为、无强制开销，是「渐进式类型」的抓手——从公共函数签名补起最划算。CI 一行收口：`ruff check && mypy src && pytest`。

---

## 3. 代码实现 (Implementation)

下面的单文件工具综合了本节的主线：`argparse` 解析参数、`logging` 分级输出、`pathlib` 递归遍历、`OSError` 处理与 `__main__` 入口守卫。

```python
"""dirsize：递归统计目录大小并按扩展名汇总文件数。"""
import argparse
import logging
import sys
from collections import Counter
from pathlib import Path

log = logging.getLogger(__name__)          # 模块级 logger，名字即模块名


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="递归统计目录大小")
    p.add_argument("root", type=Path, help="要统计的目录")
    p.add_argument("-t", "--top", type=int, default=5, help="展示前 N 个扩展名")
    p.add_argument("-v", "--verbose", action="count", default=0, help="提高日志级别")
    return p.parse_args(argv)

def configure_logging(verbosity: int) -> None:
    # 0 → WARNING(30)，1 → INFO(20)，2 及以上 → DEBUG(10)；Handler 默认写 stderr
    level = logging.WARNING - 10 * min(verbosity, 2)
    logging.basicConfig(level=level,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")

def walk(root: Path) -> tuple[int, Counter[str]]:
    """返回 (总字节数, 按后缀统计的文件数)；跳过符号链接与不可读条目。"""
    total = 0
    by_suffix: Counter[str] = Counter()
    for entry in root.rglob("*"):          # Path 对象流转，无需字符串拼接
        if entry.is_symlink() or not entry.is_file():
            continue
        try:
            total += entry.stat().st_size
        except OSError as exc:             # 权限不足、遍历期间被删除等
            log.warning("跳过 %s: %s", entry, exc)
            continue
        by_suffix[entry.suffix or "<无后缀>"] += 1
        log.debug("累计 %s -> %d bytes", entry, total)
    return total, by_suffix

def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    configure_logging(args.verbose)
    if not args.root.is_dir():
        log.error("不是目录: %s", args.root)
        return 2                           # 非 0 退出码表示失败
    total, by_suffix = walk(args.root)
    print(f"总大小: {total / 1024:.1f} KiB")   # 结果数据走 stdout，与日志分离
    for suffix, count in by_suffix.most_common(args.top):
        print(f"  {suffix:<8} {count}")
    return 0

if __name__ == "__main__":                 # 既可 import 也可 `python -m pkg` 运行
    sys.exit(main())
```

运行 `python dirsize.py . -vv -t 3`：`-vv` 把日志级别调到 DEBUG，诊断信息（带时间戳与前缀）写 stderr，而统计结果只写 stdout，两者可通过重定向分离。

---

## 4. 教材化例题与解析

### 例题 1：带异常的 CSV 解析并用 pytest 测试

**题目**：实现 `parse_scores(text)`，输入 CSV 文本（列：`name,score`），返回 `{name: int}`；对空行跳过、对分数非法抛出带行号的 `ValueError`。随后写 pytest 测试。

<details>
<summary>Check Solution</summary>

```python
# scores.py
import csv
import io

def parse_scores(text: str) -> dict[str, int]:
    out: dict[str, int] = {}
    reader = csv.DictReader(io.StringIO(text))      # 用 io.StringIO 把字符串当文件
    for lineno, row in enumerate(reader, start=2):  # 第 1 行是表头
        name = (row.get("name") or "").strip()
        raw = (row.get("score") or "").strip()
        if not name and not raw:                    # 空行：跳过
            continue
        try:
            out[name] = int(raw)
        except ValueError as exc:
            raise ValueError(f"第 {lineno} 行非法: {raw!r}") from exc   # 保留异常链
    return out

# ---- tests/test_scores.py（pytest 会收集 test_* 函数并注入断言重写）----
import pytest
from scores import parse_scores

def test_basic():
    assert parse_scores("name,score\nalice,90\nbob,85\n") == {"alice": 90, "bob": 85}
    assert parse_scores("name,score\nalice,90\n,\n") == {"alice": 90}   # 空行被跳过

def test_invalid_score_reports_line():
    with pytest.raises(ValueError, match="第 3 行"):
        parse_scores("name,score\nalice,90\nbob,abc\n")
```

要点：① 用 `io.StringIO` 让 `csv` 模块直接处理字符串，测试无需临时文件；② `raise ... from exc` 保留原始 `ValueError` 作为 `__cause__`，排查时能看到真正的失败点；③ 用 `pytest.raises(..., match=...)` 同时断言异常类型与消息；④ 错误信息中带上行号，是「可诊断性」的关键。

</details>

### 例题 2：`try/except/else/finally` 执行顺序预测

**题目**：写出下面函数打印的序列，并说明如果把 `finally` 改成 `return -1` 会发生什么。

```python
def f(x):
    try:
        print("try", x)
        if x == 1:
            raise ValueError("boom")
        return 10 // x
    except ValueError:
        print("except")
        return -2
    else:
        print("else")
    finally:
        print("finally")
```

<details>
<summary>Check Solution</summary>

- `f(2)`：`try 2` → 未抛异常、`return 10 // 2` 计算完成后先执行 `finally` → `else` **不执行**（`else` 仅在 `try` **正常走到末尾**时执行，而 `return` 提前结束了 `try` 块）→ 输出 `try 2`、`finally`，返回 5。
- `f(1)`：`try 1` → 抛 `ValueError` → `except` → `finally` → 返回 `-2`，依次输出 `try 1`、`except`、`finally`。
- `f(0)`：`try 0` → `ZeroDivisionError` 不被 `except ValueError` 捕获 → 执行 `finally` → 异常向外传播，输出 `try 0`、`finally`。

**若 `finally` 中写 `return -1`**：`finally` 的 `return` 会**覆盖**`try`/`except` 的返回值（`f(2)` 返回 `-1`），甚至会**吞掉正在传播的异常**（`f(0)` 不再抛 `ZeroDivisionError` 而返回 `-1`）。这是明确的代码坏味道，应在 `finally` 中只做清理（关闭文件、释放锁、恢复状态），绝不 `return` 或 `raise`。

</details>

### 例题 3：用 `collections` + `itertools` + `functools` 做日志聚合

**题目**：给定形如 `2027-01-01T10:03:12 ERROR disk full` 的日志行列表，统计每个小时的日志总数与顶级错误信息 Top-3。

<details>
<summary>Check Solution</summary>

```python
from collections import Counter, defaultdict
from itertools import islice

def hourly_stats(lines: list[str]):
    hours = Counter()                       # 小时 → 条数
    errors = Counter()                      # 错误信息 → 次数
    buckets: defaultdict[str, list[str]] = defaultdict(list)   # 级别 → 日志行
    for line in lines:
        ts, level, msg = line.split(" ", 2) # 只切两刀，msg 保留原样
        hours[ts[:13]] += 1                 # "2027-01-01T10"
        buckets[level].append(line)         # 缺省自动建列表，无需判空
        if level == "ERROR":
            errors[msg.strip()] += 1
    top3 = list(errors.most_common(3))      # Top-3 错误信息
    sample = list(islice(buckets["ERROR"], 2))   # 惰性切片：只取前 2 条
    return dict(hours), top3, sample

lines = ["2027-01-01T10:03:12 ERROR disk full", "2027-01-01T10:04:00 INFO ok"]
print(hourly_stats(lines)[0])               # {'2027-01-01T10': 2}
```

要点：① `Counter` 直接把计数写成 `c[x] += 1`，`most_common(k)` 即 Top-K；② `defaultdict(list)` 省去「键不存在就新建列表」的分支；③ `split(" ", 2)` 明确最多切 2 次，防止消息体里的空格破坏解析；④ `itertools.islice` 做惰性切片，不把整个流物化到内存。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：搭建可安装的项目骨架

**题目**：写出一个最小可安装项目的目录结构，以及 `pyproject.toml` 的关键字段，并说明 `pip install -e .` 与直接 `python src/myproj/cli.py` 的区别。

<details>
<summary>Check Solution</summary>

结构见 1.6 节：`pyproject.toml` + `src/myproj/{__init__.py, __main__.py, cli.py}` + `tests/test_cli.py`。

```text
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
[project]
name = "myproj"
version = "0.1.0"
requires-python = ">=3.10"
dependencies = ["requests>=2.31,<3"]
[project.optional-dependencies]
dev = ["pytest>=8", "coverage>=7"]
[project.scripts]
myproj = "myproj.cli:main"
```

区别：`pip install -e .` 把包以「可编辑（指向源码目录的链接）」方式注册进当前虚拟环境的 `site-packages`，此后任何目录都能 `import myproj`，`myproj` 命令可用，测试也针对「已安装的包」；直接运行 `python src/myproj/cli.py` 会把 `src/myproj` 加入 `sys.path`，`import myproj` 会失败或指向错误位置（**这正是 `src/` 布局要暴露的问题**），且不能验证打包配置。

</details>

### 练习 2：`functools.lru_cache` 的用法与陷阱

**题目**：用 `lru_cache` 加速斐波那契，并解释为什么它不能缓存「接收 `list`/`dict` 参数的函数」，以及如何解决。

<details>
<summary>Check Solution</summary>

```python
from functools import lru_cache

@lru_cache(maxsize=None)                 # 纯函数、参数可哈希 → 可用缓存
def fib(n: int) -> int:
    return n if n < 2 else fib(n - 1) + fib(n - 2)

assert fib(80) == 23416728348467685      # 无缓存时递归次数是天文数字

@lru_cache(maxsize=None)
def total(xs: list[int]) -> int:         # 运行时报 TypeError: unhashable type
    return sum(xs)
```

**原因**：`lru_cache` 以参数元组作为字典键，需要 **hashable**；`list`/`dict`/`set` 不可哈希。**解决**：把参数转为 `tuple` / `frozenset`，或改为接收不可变视图；也可让缓存函数只接收「标识符」（如 `total(key)` 内部查表）。此外注意：缓存键包含全部参数，`maxsize` 过大会占内存；对实例方法使用 `lru_cache` 会因 `self` 进入键而导致实例无法回收（内存泄漏），应改用 `cached_property` 或手工字典。

</details>

### 练习 3：用剖析工具定位并消除热点

**题目**：下面的函数对列表求平方和，但存在两处典型的 Python 层低效。指出它们，并用 `sum(map(...))` 改写。

```python
def sum_sq(nums):
    total = 0
    for i in range(len(nums)):
        total += nums[i] ** 2
    return total
```

<details>
<summary>Check Solution</summary>

**低效点**：① `for i in range(len(nums))` + `nums[i]` 每次迭代都做下标索引与 `len` 调用；② 整个计算留在 Python 字节码层循环，无法利用 C 层 `sum` 的优化。

**改写**：`return sum(map(lambda x: x * x, nums))`——`map`/`sum` 都在 C 层迭代（等价写法 `sum(x * x for x in nums)`）。

**度量方法**：用 `timeit` 比较两种写法（对 $10^6$ 级列表改进后通常快 2~4 倍）；用 `python -m cProfile -s tottime` 确认热点确实在 `sum_sq` 而非调用方。原则：**先用 `cProfile` 确认热点，再用 `timeit` 验证收益**，不要凭直觉优化冷代码。

</details>
