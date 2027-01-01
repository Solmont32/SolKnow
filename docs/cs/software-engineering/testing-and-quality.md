---
title: 测试与质量保证 (Testing & Quality)
description: 从 Dijkstra 论断、测试层次、黑盒与白盒设计，到变异测试、属性测试、测试替身与质量度量的系统化教程
---

# 测试与质量保证：用可证伪的断言逼近正确性

> **教材化导言**：测试不是「编码后的收尾工作」，而是贯穿需求、设计、编码与运维的**质量工程**。本节在「知识体系」中承接 [设计原则与 SOLID](/docs/cs/software-engineering/design-principles)：可测试性本质上是内聚与解耦的函数；同时为 [软件架构模式](/docs/cs/software-engineering/architecture-patterns) 与 [DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd) 提供「快速反馈」的机制内核。学习目标：区分测试层次并解释金字塔的量化依据；按黑盒/白盒方法系统化设计用例；阐明覆盖率的数学局限并用变异测试、属性测试补足；识别并治理不稳定测试。前置知识：Python/C++ 基础、控制流与布尔逻辑、函数与模块概念。

<KnowledgeCard type="info" title="核心定义">

**测试用例 (Test Case)** 是三元组 $t = (x, o, \mathcal{O})$：输入与前置状态 $x$、操作序列 $o$、判定输出是否正确（或是否抛出约定异常）的**测试判据 (oracle)** $\mathcal{O}$。

**正确性**：设规格 $f: X \to Y$，实现 $P: X \to Y$，$P$ 对 $x$ 正确当且仅当 $P(x)=f(x)$。测试套件 $T \subseteq X$ 能给出的全部结论只是

$$P \equiv_T f \iff \forall x \in T,\ P(x) = f(x)$$

由于 $T$ **有限**而输入域 $X$ 通常远大于 $T$（甚至无限），故 $P \equiv_T f \not\Rightarrow P \equiv f$——这就是 Dijkstra 论断的数学形式。

**质量保证 (QA)** 不等于测试：QA 是流程、评审、静态分析、动态测试与运维反馈的**整体活动**，测试只是其中成本最高的动态验证手段。

</KnowledgeCard>

---

## 1. 原理与形式化定义

### 1.1 测试的目的与 Dijkstra 论断

Dijkstra（1970）：**「程序测试可以证明错误的存在，但永远不能证明错误的不存在。」** 这是对测试**逻辑地位**的刻画：测试是**反驳 (falsification)** 活动，而非归纳证明。测试的目的有四：① **发现缺陷**，揭示 $P(x)\neq f(x)$ 的输入；② **建立回归安全网**，降低修改的边际风险；③ **驱动设计**，难以测试往往是耦合与副作用失控的信号；④ **固化规格**，用例是可执行规格，比文档更不易腐化。

### 1.2 判据与「测试能做什么」

测试强度完全由 **oracle（判据）** 决定：没有断言、或只断言 `result is not None` 的测试，即使覆盖率 100% 也几乎不构成证据。理论上「任意程序对任意规格的正确性」不可判定（可归约停机问题），实践中的三条出路：**动态验证**（在有限样例上检查 $P(x)=f(x)$）、**静态验证**（类型系统、契约断言、形式化验证，在符号层证明 $\forall x$）、**混合手段**（在不变量上放断言，并用覆盖率与变异分数评估测试集可信度）。

### 1.3 测试层次与测试金字塔

| 层次 | 对象 | 依赖 | 速度 | 典型缺陷 | 占比 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 单元 (Unit) | 单函数/单类 | 替身隔离 | 毫秒 | 逻辑、边界错误 | 最多 (~70%) |
| 集成 (Integration) | 模块 + 真实依赖 | DB/网络 | 秒 | 接口不匹配、序列化、事务 | 中 (~20%) |
| 端到端 (E2E) | 全栈/UI | 完整部署 | 分钟 | 流程断裂、配置错误 | 少 (~10%) |
| 验收 (Acceptance) | 业务场景 | 按需 | 慢 | 需求理解偏差 | 按需 |
| 回归 (Regression) | 既有用例全集 | 全部 | 累计 | 改动引入的退化 | 自动守护 |

**测试金字塔**（Mike Cohn）：底层多、顶层少。理由可量化——设 $n$ 条测试、单条耗时 $t$，反馈延迟 $T \approx nt$；越靠顶层 $t$ 大两个数量级，越依赖环境、越易不稳定。反之「顶层多、底层少」的**冰淇淋甜筒反模式**（以手工与 UI 测试为主）必然导致反馈慢、维护贵、失败难定位、开发者绕过门禁合入。**CI 中的测试分层策略**：PR 阶段只跑 lint + 单元测试（秒级反馈），合并到主干后跑集成/契约测试，发布前跑冒烟与少量端到端；并把「lint 通过 + 单测全绿 + 无高危漏洞」设为**提测与合并门禁**（详见 [DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd)）。

```text
        /\        端到端 / UI：关键用户旅程，数量少、慢且脆
       /----\     集成 / 契约：模块边界与外部依赖
    /--------\    单元测试：毫秒级、可并行、覆盖分支与边界
```

**回归测试**守护既有行为：每修复一个缺陷都应补一条**最小复现用例**并永久留在回归集 $R$ 中。评价测试套件看三个维度：**缺陷检出能力**（变异分数，§2.3）、**执行成本**（CI 时长与 flaky 率，§2.9）、**可维护成本**（重构时因「实现变了」而非「行为变了」失败的测试比例）。补充：Kent C. Dodds 的「测试奖杯」主张集成测试权重可高于单元测试，适合「胶水少、组合多」的前端代码，但不否定金字塔原则——**越慢越脆的测试越应该少**。

---

## 2. 设计方法、机制、代价与度量

### 2.1 黑盒设计：从输入域到用例表

黑盒方法只看规格，目标是用有限用例覆盖无限输入域中的「等价行为」。

| 方法 | 要点 |
| :--- | :--- |
| 等价类划分 | 把输入域划分为假设**触发相同处理路径**的类；每个有效类取 1 例，每个无效类**单独**取 1 例（避免相互屏蔽） |
| 边界值分析 | 缺陷高发于区间边缘：对 $[a,b]$ 取 $\{a-1,a,a+1,b-1,b,b+1\}$；对长度 $n$ 取 $0,1,n-1,n,n+1$（捕获 off-by-one） |
| 判定表 | $k$ 个布尔条件有 $2^k$ 行，合并无关项压缩；适用于折扣、税费、权限等规则密集场景 |
| 状态迁移 | 迁移函数 $\delta: S\times E \to S$；覆盖每个状态、每条合法迁移与每个非法迁移（应被拒绝） |
| 因果图 | 把输入条件（因）与输出结果（果）的与/或/非关系画成布尔图再转判定表；现代多以判定表 + 状态迁移替代 |

### 2.2 白盒设计：控制流覆盖的层级

以控制流图 $G=(N,E)$ 为基础（与 [设计原则与 SOLID](/docs/cs/software-engineering/design-principles) 的圈复杂度同源）。设可执行语句数 $S$、判定点数 $D$：

$$\text{语句覆盖率} = \frac{\#\text{已执行语句}}{S}, \qquad \text{分支覆盖率} = \frac{\#\text{已取真/假分支}}{2D}$$

| 准则 | 要求 | 强度关系 |
| :--- | :--- | :--- |
| 语句覆盖 (SC) | 每条可执行语句至少执行一次 | 最弱 |
| 分支/判定覆盖 (DC) | 每个判定的真、假分支各执行一次 | DC ⊇ SC |
| 条件覆盖 (CC) | 每个原子条件取真、假各一次 | 与 DC 互不蕴含 |
| 判定-条件覆盖 | 同时满足 DC 与 CC | 强于二者，但不保证独立性 |
| MC/DC | 每个条件都能**独立**影响判定结果，且满足 DC | 强于判定-条件覆盖；航空 DO-178B Level A 标准 |
| 路径覆盖 | 每条可行路径至少执行一次 | 最强最贵，循环使路径数无界 |

**MC/DC 的形式化**：对判定 $D$ 中条件 $c_i$，需存在成对用例 $t_1,t_2$，使除 $c_i$ 外其余条件取值完全相同、$c_i(t_1)\neq c_i(t_2)$ 且 $D(t_1)\neq D(t_2)$，含 $n$ 个条件的判定至少需 $n+1$ 条用例（相对 $2^n$ 真值表的关键经济性）。**DC 与 CC 互不蕴含**（判定 `if (A && B)`）：用例 $(T,T)$ 与 $(F,T)$ 覆盖真假分支但 $B$ 恒真（DC ✓、CC ✗）；用例 $(T,F)$ 与 $(F,T)$ 使各条件取过真假但判定恒假（CC ✓、DC ✗）。

### 2.3 覆盖率的局限与变异测试

**三重局限**：① 覆盖 ≠ 正确——`int max(int a,int b){return a;}` 无分支，任何测试都 100% 语句覆盖，却对 $a<b$ 错误；② 覆盖 ≠ 断言——只执行不检查照样 100%；③ 规格遗漏——对忘记实现的需求完全无感。

**变异测试 (Mutation Testing)** 的流程：① 施加变异算子生成变异体（`+`→`-`、`<`→`<=`、`&&`→`||`、常量 `0`→`1`、返回值替换、语句删除）；② 运行测试套件，失败即被**杀死 (killed)**，全绿则**存活 (survived)**，超时按杀死计；③ 统计变异分数：

$$\text{Mutation Score} = \frac{\#\text{Killed} + \#\text{Timeout}}{\#\text{Total Mutants} - \#\text{Equivalent Mutants}} \times 100\%$$

**等价变异体**指与原程序语义相同、原理上不可杀死的变异体（判定等价不可判定，实践中靠人工/启发式剔除）。代价为 $O(\#\text{mutants} \times |T|)$ 次运行，工程上用增量变异、只变异变更行、只跑受影响测试来降本。

<KnowledgeCard type="complexity" title="广度 vs 深度">

未覆盖代码的变异体必然存活，故变异分数不会显著高于分支覆盖率；但分支覆盖率 $= 100\%$ 时变异分数可低至 20%——说明断言太弱。**覆盖率衡量测试广度，变异分数衡量判据深度**，二者互补。

</KnowledgeCard>

### 2.4 测试替身：stub / spy / mock / fake 与依赖注入

| 替身 | 语义 | 验证方式 | 典型用途 |
| :--- | :--- | :--- | :--- |
| Stub | 返回预置答案 | **状态验证**：断言被测对象输出 | 让时间/网络「给定响应」（Dummy 仅占位、从不被使用） |
| Spy | Stub + 记录调用 | 断言调用记录（次数、参数） | 关心是否调用但不要严格期望 |
| Mock | 预置**期望**，不符即失败 | **交互验证** | 验证副作用（发邮件、写审计日志） |
| Fake | 有真实但简化行为的可用实现 | 状态验证 | 内存仓库、假时钟、内存队列 |

**与依赖注入的关系**：替身可注入的前提是依赖可替换，即依赖倒置 + 构造器注入；若代码在函数内 `new MySQLRepo()` 或直接调 `time.time()`，便无法注入替身——这正是**可测性设计**要解决的问题。另一条铁律是「不对你不拥有的东西打 mock」：对第三方 SDK 打 mock 会把第三方行为假设写死，第三方一变则测试全绿而线上全红。

### 2.5 断言、夹具、参数化与数据驱动

- **AAA 结构**：Arrange（夹具）→ Act（被测行为）→ Assert（断言），一条测试只验证一个行为；**夹具 (Fixture)** 负责环境准备与清理，必须**隔离**（可乱序、可并行、不依赖残留状态），共享夹具是 flaky 头号来源。
- **参数化测试**：把「输入—期望」表格直接映射为多条用例，失败报告精确到某行数据，避免复制粘贴。
- **数据驱动 / 黄金文件**：用例数据外置为 CSV/YAML/JSON；把序列化输出与黄金文件比较，适用于编译器、渲染器与协议编解码。
- **断言选择**：断言可观察行为而非内部状态；浮点用容差 `pytest.approx`；异常断言同时校验类型与消息模式。

### 2.6 TDD 循环与可测性设计

**TDD（红—绿—重构）**：① **红**：为新行为写一条必然失败的测试（先从调用方视角定义接口与契约）；② **绿**：用最小实现通过（可以丑陋，禁止提前泛化）；③ **重构**：在绿灯护栏下消除重复、改善结构，不新增行为。TDD 的收益不是「测试多」，而是**把需求切成可独立验证的最小切片**，并让设计朝「可注入、低耦合、纯函数优先」演化；边界是探索性原型、UI 布局与性能调优（应做基准测试）。**可测性设计**（Michael Feathers 的可插入点 *seam*）：纯函数优先（输出仅由输入决定）；副作用边界（I/O、时间、随机、网络隔离到薄层）；注入不确定性（`Clock` 接口、随机种子、UUID 生成器、文件系统）；消灭单例与静态可变状态；返回结果而非就地修改。

### 2.7 属性测试、收缩与模糊测试

**属性测试 (PBT)**（QuickCheck 提出）不写样例，而写**对所有输入成立的属性**，由框架随机生成大量输入寻找反例，常见属性有四类：**往返恒等**（`decode(encode(x)) == x`）、**不变量**（`sort(xs)` 长度与元素多重集不变）、**参考实现对照**（与朴素慢速实现比对）、**变形关系**（`sort(xs) == sort(sort(xs))`）。找到反例 $x$ 后的**收缩 (Shrinking)** 沿「比 $x$ 更小」的偏序自动搜索（删除片段、归约常量、缩小长度），直到无法再缩小，使报告出的是最小可读反例（如 `[0,0]` 而非 40 个随机元素）。

**模糊测试 (Fuzzing)** 与 PBT 共享「随机生成 + 自动判定」，但面向安全与健壮性、以覆盖反馈驱动：**AFL 思路**——插桩记录边覆盖，维护语料库，对种子做字节级变异（位翻转、算术增减、字典拼接、裁剪），用 forkserver 摊薄启动开销，覆盖新路径的输入回写语料；**libFuzzer 思路**——进程内循环，基于 SanitizerCoverage 引导进化，配合 ASan/UBSan 把越界与未定义行为视为崩溃。判据差异：fuzzing 的 oracle 通常只是「不崩溃、不触发 Sanitizer、不违反断言」，PBT 的 oracle 是显式属性。

### 2.8 契约测试与消费者驱动契约 (Pact)

微服务与前后端之间，端到端测试昂贵且脆弱；契约测试只验证「消费者对提供者接口的期望」这一薄层：① 消费者在单测中用 mock 服务端录制交互，生成契约文件（Pact JSON）；② 提供者回放契约，向真实服务发请求并比对响应；③ 契约代理 (Broker) 管理版本并做部署前 can-i-deploy 检查。要点：契约是**消费者实际使用的子集**，而非提供者全量回归；消费者不应断言无关字段，以免锁死提供者的实现自由度。

### 2.9 性能、压力、冒烟与不稳定测试

| 类型 | 目的 | 关键指标 |
| :--- | :--- | :--- |
| 负载测试 (Load) | 预期峰值下的行为 | 吞吐 RPS、延迟分位数 P95/P99、错误率 |
| 压力测试 (Stress) | 超出容量直至失效 | 饱和点、降级行为、恢复能力 |
| 浸泡 / 尖峰 | 长时间稳态；瞬时流量突增 | 内存/句柄泄漏、GC 抖动；扩容延迟、丢弃策略 |
| 冒烟 / 健全性 | 构建后最短关键路径、局部改动快速验证 | 通过/失败（门禁第一道） |

量化依据：**Little 定律** $L = \lambda W$（稳态下平均在途数 = 吞吐 × 平均驻留时间）。吞吐到达上限 $\lambda_{\max}$ 后继续加压，只会让 $W$ 与 P99 陡增。

**不稳定测试 (Flaky Test)** 指同一代码、同一环境重复运行结果不一致，主要根因与治理：

| 根因 | 典型表现 | 治理 |
| :--- | :--- | :--- |
| 时间 | `sleep(100)`、时区、跨午夜/夏令时 | 注入假时钟；轮询等条件而非固定睡眠 |
| 并发与异步 | 竞态、未 await、调度差异 | 显式同步、确定性调度、限制并发 |
| 随机与顺序 | 未固定 seed、随机端口/UUID、依赖哈希迭代顺序 | 固定种子、系统分配端口、容差比较、显式排序 |
| 共享状态 | 顺序依赖、全局单例、DB 残留 | 每测试独立数据、事务回滚、乱序自检 |
| 外部依赖 | 第三方抖动、网络超时 | 替身/fake、超时与重试上限、契约测试 |

治理原则：**先隔离 (quarantine) 后修复**——打标签移出主干必过集，持续统计 flaky 率（目标 $<1\%$），并**禁止用「自动重试直到通过」掩盖问题**（重试把真实缺陷变成偶发）。

### 2.10 质量度量体系

| 度量 | 定义 | 误用风险 |
| :--- | :--- | :--- |
| 缺陷逃逸率 / 缺陷密度 | 发布后缺陷数 / 缺陷总数；缺陷数 / KLOC | 线上反馈不全时偏差大；易被人为压低 |
| MTBF / 可用性 | 累计运行时间 / 故障次数；$\dfrac{\text{MTBF}}{\text{MTBF}+\text{MTTR}}$ | 长尾故障被平均抹平；与 SLO 混淆 |
| 圈复杂度 / 重复率 | $M = E - N + 2P$；重复代码行占比 | 高复杂度不等于必然出缺陷；合理重复被机械重构 |
| 可维护性指数 MI | $171 - 5.2\ln V - 0.23M - 16.2\ln L$ | 跨语言不可比 |
| 覆盖率 / 变异分数 | 见 §2.2–2.3 | 成为 KPI 后被刷 |

> **古德哈特定律**：「当一个度量变成目标，它就不再是一个好度量。」把覆盖率设为硬 KPI 的典型后果是出现大量**无断言、只跑代码**的测试。正确用法：覆盖率作诊断信号（指出从未执行的代码），测试有效性由变异分数、缺陷逃逸率与评审质量判定。

---

## 3. 可运行实现（Python / C++）

### 3.1 被测对象：纯函数 + 注入时钟 + 副作用边界

```python
# pricing.py —— 可测性设计：纯函数 + 注入时钟 + 副作用边界
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

class Clock(Protocol):                      # 端口：时间来源，生产/测试可替换
    def now(self) -> datetime: ...

@dataclass(frozen=True)                     # 值对象：不可变，便于断言与比较
class Coupon:
    code: str
    expires_at: datetime
    rate: float                             # 折扣比例，合法区间 [0, 1]

def discounted_price(base: int, coupon: Coupon | None) -> int:
    """纯函数：不读全局状态、不取当前时间，返回值仅由参数决定。"""
    if base < 0: raise ValueError("base must be >= 0")
    if coupon is None: return base
    if not 0.0 <= coupon.rate <= 1.0: raise ValueError("rate out of range")
    return int(round(base * (1.0 - coupon.rate)))

class PriceService:                          # 用例层：不确定性由构造器注入
    def __init__(self, clock: Clock, metrics=None) -> None:
        self._clock, self._metrics = clock, metrics
    def final_price(self, base: int, coupon: Coupon | None) -> int:
        if coupon is not None and self._clock.now() > coupon.expires_at:
            if self._metrics is not None:    # 副作用显式隔离到可注入端口
                self._metrics.incr("coupon_expired_total")
            raise ValueError("coupon expired")
        return discounted_price(base, coupon)
```

### 3.2 pytest：参数化 + 假时钟 + mock 交互断言

```python
# test_pricing.py —— pip install pytest；运行：pytest -q
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock
import pytest
from pricing import Coupon, PriceService, discounted_price

FIXED = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)

class FakeClock:                              # Fake：有真实语义的轻量替身
    def __init__(self, now): self._now = now
    def now(self): return self._now

# ① 参数化：把「等价类 + 边界值」表直接翻译为用例
@pytest.mark.parametrize("base, rate, expected", [
    (100, 0.0, 100),    # 等价类：无折扣
    (100, 0.25, 75),    # 等价类：常规折扣
    (100, 1.0, 0),      # 边界：全免
    (0, 0.5, 0),        # 边界：零元订单
    (1, 0.0, 1),        # 边界：最小非零金额
])
def test_discounted_price_table(base, rate, expected):
    assert discounted_price(base, Coupon("X", FIXED, rate)) == expected

# ② 时间边界：注入假时钟后，「过期」测试无需真的等待
@pytest.mark.parametrize("delta, valid", [
    (timedelta(seconds=-1), True),   # 未到期
    (timedelta(0), True),            # 恰好到期：> 才判定过期
    (timedelta(seconds=1), False),   # 已过期
])
def test_coupon_expiry_boundary(delta, valid):
    svc = PriceService(FakeClock(FIXED + delta))
    coupon = Coupon("X", FIXED, 0.5)
    if valid: assert svc.final_price(100, coupon) == 50
    else:
        with pytest.raises(ValueError, match="expired"):
            svc.final_price(100, coupon)

# ③ Mock：只验证「是否上报了过期指标」这一交互
def test_expired_coupon_emits_metric():
    metrics = MagicMock()
    svc = PriceService(FakeClock(FIXED + timedelta(days=1)), metrics=metrics)
    with pytest.raises(ValueError, match="expired"):
        svc.final_price(100, Coupon("X", FIXED, 0.5))
    metrics.incr.assert_called_once_with("coupon_expired_total")
```

### 3.3 属性测试与收缩（hypothesis 风格 + 手写 shrinker）

```python
# property_testing.py —— pip install hypothesis
from hypothesis import given, strategies as st

def rle_encode(xs):
    out = []
    for x in xs:
        if out and out[-1][0] == x: out[-1] = (x, out[-1][1] + 1)
        else: out.append((x, 1))
    return out

def rle_decode(pairs):
    return [x for x, n in pairs for _ in range(n)]

# 属性 1：往返恒等（round-trip）
@given(st.lists(st.integers(0, 255), max_size=64))
def test_rle_roundtrip(xs):
    assert rle_decode(rle_encode(xs)) == xs

# 属性 2：不变量——压缩结果永不膨胀
@given(st.lists(st.integers(0, 255), max_size=64))
def test_rle_never_expands(xs):
    assert len(rle_encode(xs)) <= len(xs)

# —— 手写收缩器：演示 shrinking 的偏序搜索思路 ——
def shrink_candidates(xs):
    for i in range(len(xs)): yield xs[:i] + xs[i + 1:]      # 候选 1：删一个元素
    for i in range(len(xs)):                                 # 候选 2：把元素归约为 0
        if xs[i] != 0: yield xs[:i] + [0] + xs[i + 1:]

def minimize(prop, failing):                 # 用法：minimize(prop, [3, 1, 4, 1, 5])
    """prop 通过返回 True；迭代收缩到最小失败输入。"""
    best, improved = failing, True
    while improved:                          # 不动点迭代直到无法再缩小
        improved = False
        for cand in shrink_candidates(best):
            if not prop(cand):               # 候选仍然失败 → 接受更小的它
                best, improved = cand, True
                break
    return best
```

### 3.4 C++：Catch2 / gtest 风格断言

```cpp
// stack_test.cpp —— Catch2 风格：REQUIRE 失败即终止当前用例
#include <catch2/catch_test_macros.hpp>
#include <stdexcept>
#include <vector>

class Stack {
public:
    void push(int v) { data_.push_back(v); }
    int pop() {                                    // 契约：空栈弹出抛异常
        if (data_.empty()) throw std::underflow_error("empty stack");
        int v = data_.back(); data_.pop_back(); return v;
    }
    std::size_t size() const { return data_.size(); }
private:
    std::vector<int> data_;
};

TEST_CASE("Stack 满足 LIFO 与容量契约", "[stack]") {
    Stack s;
    REQUIRE(s.size() == 0);                        // 边界：空栈
    s.push(1); s.push(2); s.push(3);
    REQUIRE(s.size() == 3);
    REQUIRE(s.pop() == 3); REQUIRE(s.pop() == 2); REQUIRE(s.pop() == 1);  // 后进先出
    REQUIRE(s.size() == 0);
    REQUIRE_THROWS_AS(s.pop(), std::underflow_error);   // 非法操作必须抛异常
}
// gtest 等价写法：TEST_P(BoundCase, RejectsNegative) 中用
// EXPECT_THROW(discounted_price(GetParam(), nullptr), std::invalid_argument)，
// 再以 INSTANTIATE_TEST_SUITE_P(Edges, BoundCase, ::testing::Values(-1, -100, INT_MIN)) 参数化。
```

---

## 4. 教材化例题与解析

### 例题 1：等价类划分与边界值分析

**题目**：`grade(score)` 把百分制整数映射为等级：$[90,100]\to A$、$[80,89]\to B$、$[70,79]\to C$、$[60,69]\to D$、$[0,59]\to F$，越界或非整数抛 `ValueError`。给出等价类划分与最小边界用例集。

<details>
<summary>Check Solution</summary>

**有效等价类**（5 个）：$A,B,C,D,F$ 五个区间；**无效等价类**（3 个）：负数、$>100$、非整数/非数值类型。**边界值**（端点及邻点去重）：$\{-1, 0, 59, 60, 69, 70, 79, 80, 89, 90, 100, 101\}$，共 12 个整数用例 + 1 个类型错误用例（如 `"90"`）；其中 $-1$ 与 $101$ 属无效类（应抛异常）。要点：无效类**逐类单独测**；每个区间边界成对包含「上一区间末值」与「本区间首值」，才能捕获 `<` 与 `<=` 写反的缺陷。

</details>

### 例题 2：判定覆盖 vs MC/DC

**题目**：对判定 `if ((A || B) && C) { ... }`，分别求满足分支覆盖与 MC/DC 的最少用例数并给出用例。

<details>
<summary>Check Solution</summary>

**分支覆盖**只需判定取真、取假各一次 → **2 条**：$(A,B,C)=(1,0,1)$ 取真、$(0,0,0)$ 取假。

**MC/DC**：3 个条件至少 $n+1=4$ 条，逐一验证独立性：$A$ 固定 $B{=}0,C{=}1$，$(A{=}1\to1,\ A{=}0\to0)$；$B$ 固定 $A{=}0,C{=}1$，$(B{=}1\to1,\ B{=}0\to0)$；$C$ 固定 $A{=}1,B{=}0$，$(C{=}1\to1,\ C{=}0\to0)$——三者均独立翻转判定。去重后最小用例集 $\{(1,0,1),(0,1,1),(0,0,1),(1,0,0)\}$，恰好 4 条，同时满足条件覆盖与判定覆盖。注意只满足条件覆盖可能取 $(1,0,0)$ 与 $(0,1,0)$（判定恒假），故 MC/DC 必须**同时**包含判定覆盖与独立性。

</details>

### 例题 3：变异分数与覆盖率局限

**题目**：某模块生成 20 个变异体，测试杀死 15 个、超时 2 个、存活 3 个；评审确认其中 1 个存活者为等价变异体。求变异分数；若分支覆盖率从 70% 提到 100% 后存活变异体仍为 3 个，说明什么？

<details>
<summary>Check Solution</summary>

剔除等价变异体后有效总数 $= 20-1 = 19$，故 $\text{Mutation Score} = \frac{15+2}{20-1} = \frac{17}{19} \approx 89.5\%$。

覆盖率升到 100% 而存活数不变，说明这些变异体位于**已执行但未被断言检查**的语句上——测试的**判据强度**不足（例如只断言返回值非空）。这是「100% 覆盖 ≠ 正确」的直接证据：应针对这些变异点补断言或引入属性测试，而不是继续堆覆盖率。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：白盒覆盖用例设计

**题目**：对下述函数给出 (a) 语句覆盖所需用例数，(b) 分支覆盖的最少用例，(c) 一组满足条件覆盖但**不**满足判定覆盖的用例。

```python
def classify(a: int, b: int) -> str:
    if a > 0 and b > 0:          # 判定 D1
        if a == b:               # 判定 D2
            return "square"
        return "rect"
    return "invalid"
```

<details>
<summary>Check Solution</summary>

(a) **语句覆盖需 3 条**（两条无法覆盖 `return "rect"`）：`(1,1)`→square、`(2,1)`→rect、`(0,0)`→invalid。 (b) **分支覆盖同样 3 条**：D1 真/假与 D2 真/假各一次 → `(1,1)`（D1=T,D2=T）、`(2,1)`（D1=T,D2=F）、`(0,0)`（D1=F）。 (c) 取 `(1,-1)` 与 `(-1,1)`：原子条件 `a>0`、`b>0` 各自取过真/假，但 D1 恒为假、未覆盖真分支 → 满足 CC、不满足 DC。可见 CC 与 DC 互不蕴含，实践中至少要求 DC。

</details>

### 练习 2：选择正确的测试替身

**题目**：为三个场景选替身并说明理由：① 业务逻辑依赖「当前时间」判断促销是否开始；② 下单用例需落库但不想启真实数据库；③ 注册成功后必须调用 `EmailSender.send()`，需验证是否发送。

<details>
<summary>Check Solution</summary>

① **Stub / Fake（时钟）**：用返回固定 `datetime` 的 `FakeClock` 把不确定性变为可复现输入，断言**状态**（输出价格）而非时钟怎样被调用。② **Fake（内存仓库）**：实现同一 `OrderRepository` 接口、以字典存储；相对 mock 保留了「存了能取出来」的真实语义，可发现「保存时字段丢失」类缺陷，且属**状态验证**，不绑定实现细节。③ **Mock（或 Spy）**：目的是**交互验证**——确认 `EmailSender.send(to=..., template=...)` 被调用一次且参数正确；Mock 在期望未满足时直接失败，Spy 记录调用后由测试自行断言。规律：验证「输出/状态」用 stub/fake，验证「副作用是否发生」用 mock/spy。

</details>

### 练习 3：治理不稳定测试与设计属性

**题目**：(a) 一条测试以约 5% 概率在 CI 失败：`await asyncio.sleep(0.2); assert cache.get("k") == 42`，而 `cache` 由后台任务异步填充，指出根因与修复方向。(b) 为 `encode`/`decode` 写一条 round-trip 属性与一条不变量，并解释 shrinking 为何让失败报告更可用。

<details>
<summary>Check Solution</summary>

(a) **根因**：固定 `sleep(0.2)` 假定后台任务必在 200ms 内完成，属「时间假设 + 异步竞态」混合的 flaky 来源，高负载 CI 机器上偶尔超时。修复：① 改**条件轮询**（等待 `cache.ready` 事件或 `asyncio.wait_for(event.wait(), timeout=…)`）而非固定睡眠；② 注入可显式驱动的执行器，先跑完填充再断言；③ 用 `asyncio.wait_for` 给出明确超时与可读错误；④ 临时隔离并统计 flaky 率，禁止用自动重试掩盖。

(b) 属性示例：对任意由 `st.text(max_size=100)` 生成的字符串 $s$，断言往返恒等 `decode(encode(s)) == s` 与不变量 `len(encode(s)) <= 2 * len(s) + 1`（编码不膨胀）。

**shrink 的价值**：随机测试可能给出 87 字符、含罕见 Unicode 的复杂反例，人工难定位；shrink 沿「删片段 / 缩小字符 / 归约到 0」的偏序迭代，把反例收敛到最小失败输入（如单个 `\x00`），使根因一目了然。其前提是失败性质对「缩小」单调，否则会停在局部极小值。

</details>
