---
title: DevOps 与持续交付 (DevOps & CI/CD)
description: 从三条路径与 DORA 四项指标出发，讲透流水线阶段设计、GitHub Actions 语法、可重现构建、12-Factor 与 IaC、数据库迁移、可观测性与 SLO/错误预算、发布策略与安全左移，并给出可直接运行的工作流与可观测性示例
---

# DevOps 与持续交付：以快速流动与快速反馈交付价值

> **教材化导言**：DevOps 不是「开发兼运维」，而是一套让**变更**更快、更小、更频繁且更可靠的工程体系。本节在「知识体系」中位于 [测试与质量保证](/docs/cs/software-engineering/testing-and-quality) 与 [软件架构模式](/docs/cs/software-engineering/architecture-patterns) 之后：测试提供验证手段，架构决定可部署形态，而 DevOps 负责把这些能力固化为**流水线、环境、可观测性与发布策略**。学习目标：能计算 DORA 四项指标与错误预算/燃烧率；能设计一条带门禁的 CI/CD 流水线并读懂 GitHub Actions 语法；能解释可重现构建、12-Factor、IaC 与 expand-contract 迁移；能设计告警与发布策略。前置知识：Git 工作流、Linux 命令行、HTTP 与数据库基本概念。

<KnowledgeCard type="info" title="核心定义">

**DevOps 三条路径（The Three Ways）**：**流 (Flow)**——加速「开发 → 交付」的价值流动（小批量、限制 WIP、减少交接）；**反馈 (Feedback)**——把生产信号尽快送回上游（测试左移、遥测、告警、契约测试）；**持续学习 (Continual Learning)**——无指责复盘、实验文化与知识共享。

**DORA 四项指标（量化公式）**：设统计窗口 $T$ 内总部署次数 $D$：

$$\text{部署频率} = \frac{D}{T}, \qquad \text{变更前置时间} = \operatorname{median}(t_{\text{deploy}} - t_{\text{commit}})$$

$$\text{变更失败率} = \frac{\text{导致故障/回滚的部署数}}{D}, \qquad \text{恢复时间} = \operatorname{median}(t_{\text{recovered}} - t_{\text{detected}})$$

经验基准（2019 年度报告口径）：精英团队大致为「按需部署（每日多次）、前置时间 < 1 小时、变更失败率 0–15%、恢复时间 < 1 小时」；各年度阈值略有调整，应横向对比自身趋势而非追求绝对值。

**CI vs CD**：**CI（持续集成）** 是频繁合入主干 + 自动构建 + 自动测试，保证主干永远可发布；**持续交付 (Continuous Delivery)** 是每次通过流水线的制品都**随时可发布**，但上线与否由人决定；**持续部署 (Continuous Deployment)** 则把发布决策也自动化，每次通过即上生产。

**制品流动不变量**：**build once, deploy many**——同一份不可变制品（以内容摘要 `sha256` 标识）按引用在环境间**提升 (promote)**，禁止每个环境重新构建。

</KnowledgeCard>

---

## 1. 原理与形式化定义

### 1.1 为什么小批量更快：流动的量化

设一次变更的大小为 $b$、在制品数量为 $W$，按 Little 定律，交付周期 $T = W/\lambda$（$\lambda$ 为吞吐）。大批量带来的问题可量化：① 合并冲突概率随并行分支数与批次大小近似二次增长；② 缺陷定位成本随批次线性甚至超线性增长；③ 部署风险随一次变更包含的变更数上升——因而**降低批量、减少同时在途的变更**同时改善前置时间与变更失败率。

反馈时间同样关键：一次流水线的墙钟时间由**关键路径**决定

$$T_{\text{pipeline}} = \max_{p \in \text{paths}} \sum_{i \in p} t_i$$

因此加速的手段是**缩短最长路径**（并行测试分片、缓存依赖、按影响面选测），而不是给所有阶段一起加机器。

### 1.2 CI 流水线的阶段设计与门禁

| 阶段 | 作用 | 典型门禁 | 失败时 |
| :--- | :--- | :--- | :--- |
| 提交触发 | push / PR / tag 触发 | 分支保护 | — |
| Lint / 格式 / 类型检查 | 秒级发现低级错误 | 0 warning | 阻断 |
| 构建 | 编译/打包 | 可编译 | 阻断 |
| 测试分层（单元→集成→E2E） | 快速反馈递增 | 单测全绿、覆盖率不下降 | 阻断 |
| 安全扫描（SAST/SCA/密钥） | 安全左移 | 无高危漏洞 | 阻断/告警 |
| 打包与制品仓库 | 生成不可变制品 | 摘要签名 | 阻断 |
| 环境提升（dev → staging → prod） | 按引用推进 | 每个环境单独门禁 | 回滚 |
| 渐进式发布（金丝雀/蓝绿/开关） | 控制爆炸半径 | SLI 达标 | 自动中止并回滚 |

**设计要点**：越靠前的阶段越快越便宜（fail fast）；同一阶段的独立任务用**矩阵并行**；`needs` 表达依赖；`if` 表达条件（只在 `main` 上构建与部署）；PR 只跑「验证」不跑「发布」；**提测门禁**要求「lint + 单测 + 关键集成测试 + 无高危漏洞」全绿才允许合并。

### 1.3 可重现构建与缓存失效规则

**可重现构建 (reproducible build)** 指同一源码在任意时间、任意机器上产出**逐字节一致**的制品。手段：锁定依赖（`package-lock.json` + `npm ci`）、固定工具链版本（`.nvmrc`）、固定基础镜像 digest、固定构建路径与去掉时间戳（`SOURCE_DATE_EPOCH`）、避免构建时联网解析版本。

**缓存键的设计准则**：键必须包含「会改变缓存内容的一切输入」的哈希：

```text
key: ${{ runner.os }}-npm-${{ hashFiles('**/package-lock.json') }}
restore-keys: ${{ runner.os }}-npm-
```

语义：lockfile 一变，键就变 → 缓存失效并重建；`restore-keys` 只用于「部分恢复」加速首次重建。缓存是**不可变**的（命中后不会更新内容），因此把可变内容放进缓存会导致陈旧，绝不能缓存密钥与构建产物（产物用 artifact 传递）。

### 1.4 环境与配置管理：12-Factor App

配置必须与代码分离、随环境注入。**12-Factor**：① 基准代码（一份仓库多环境部署）；② 依赖显式声明与隔离；③ 配置存于环境变量；④ 后端服务当作附加资源（可替换的 URL）；⑤ 构建与运行严格分离；⑥ 无状态进程；⑦ 通过端口绑定暴露服务；⑧ 通过进程模型横向扩展；⑨ 快速启动、优雅终止（可随时被杀）；⑩ 开发/预发/生产尽可能一致；⑪ 日志作为事件流输出到 stdout，不自行管理文件；⑫ 管理任务作为一次性进程运行。

**配置分层**：默认值 < 配置文件 < 环境变量 < 命令行参数；**secrets** 不入库、不进镜像、不打印日志，使用密钥管理（Vault / SOPS / 云 KMS / CI secrets），优先用 **OIDC 短时令牌**替代长期云密钥，并定期轮换。**配置漂移 (drift)** 指环境实际状态与声明不一致，由 IaC 与定期 `plan` 检出。

### 1.5 基础设施即代码 (IaC) 与不可变基础设施

| 维度 | 命令式 (imperative) | 声明式 (declarative) |
| :--- | :--- | :--- |
| 描述 | 「怎么做」：脚本步骤 | 「最终要什么」：期望状态 |
| 幂等性 | 需自行保证 | 由工具保证（重复执行结果相同） |
| 典型工具 | Shell 脚本、Ansible 任务 | Terraform、Kubernetes YAML、CloudFormation |

**Terraform 的 plan/apply 循环**：`plan` 读取**状态文件 (state)** 与真实基础设施，计算差异（drift）；`apply` 把差异推进到期望状态。状态文件包含资源映射与敏感信息，必须放远端后端（加锁、版本化），禁止提交到 Git。**Ansible** 无代理（SSH）、以幂等模块描述配置，适合既有主机的配置管理。**不可变基础设施**进一步主张：主机/镜像一经产出就不再修改，变更 = 构建新镜像并替换，禁止 SSH 上去手工修补——这使回滚退化为「切回上一个镜像」，并消除配置漂移。

### 1.6 数据库变更与迁移：向前兼容与 expand-contract

应用可以回滚，**已执行的 DDL 通常不可回滚**。因此数据库演进必须满足**向前兼容**：新 schema + 旧代码可用，旧 schema + 新代码也可用。标准三阶段是 **expand-contract（并行变更）**：

1. **Expand**：只做**加法**（新增可空列/新表/新索引），向后兼容；
2. **Migrate**：新旧两条路径**双写**，分批回填历史数据（限速、可重入、可断点续跑），双读比对上报差异；
3. **Contract**：确认所有实例已切换且无差异后，停止写旧列，最后在**另一次发布**中删除旧列。

铁律：**破坏性变更必须分两次发布**（先发兼容代码，再改 schema）；长事务与整表锁会阻塞线上，应使用在线 DDL（如 `pt-online-schema-change` / `gh-ost`）或分批限速；回滚策略对 schema 而言是**前滚修复**而非逆向 DDL。

---

## 2. 机制、方法、代价与度量

### 2.1 GitHub Actions 关键语法与安全边界

- `on`：触发器（`push` 分支/标签过滤、`pull_request`、`schedule`）；PR 触发与发布触发应分开。
- `jobs` + `needs`：作业依赖图；`if:` 做条件（`github.ref == 'refs/heads/main'`、`startsWith(github.ref, 'refs/tags/v')`）。
- `steps` + `uses/run`：步骤序列；`uses` 引用官方或第三方 action，**生产环境应固定到 commit SHA**（tag 可被移动，存在供应链攻击风险）。
- `strategy.matrix`：笛卡尔积并行；`fail-fast: false` 保证看到全部失败组合；总耗时约等于最慢分片。
- `actions/cache`：见 §1.3；`actions/upload-artifact` / `download-artifact`：制品在 job 间传递（artifact 保留期受 `retention-days` 限制）。
- `permissions`：**默认最小权限**（`contents: read`），部署 job 单独提升（如 `id-token: write` 走云 OIDC），而不是给整个工作流写权限。
- `secrets` + `environment`：环境级密钥与**保护规则**（人工审批、限定分支/标签），生产部署必须经由受保护环境。
- `concurrency`：同一分组内只保留最新一次运行，`cancel-in-progress` 取消过期运行，避免并发部署互相踩踏与浪费算力。
- `env` / `outputs` / `GITHUB_TOKEN`：令牌权限由 `permissions` 限定，绝不 `echo` 密钥（日志须掩码）。

### 2.2 可观测性三支柱与 SLI / SLO / SLA

**三支柱**：**Metrics**（时序数值，低基数标签，用于聚合与告警）、**Logs**（离散事件，高基数文本/JSON，用于定位）、**Traces**（跨服务请求链路，W3C `traceparent` 传递上下文，用于延迟归因）。常用分析框架：**黄金四信号**（Google SRE：延迟、流量、错误、饱和度）、**RED**（Rate/Errors/Duration，面向服务）、**USE**（Utilization/Saturation/Errors，面向资源）。

**SLI/SLO/SLA 体系**：

$$\text{SLI} = \frac{\text{好事件数}}{\text{有效事件总数}}, \qquad \text{错误预算 } EB = (1 - \text{SLO}) \times N_{\text{valid}}$$

- **SLI**（服务水平指标）：可直接测量的比率，如「HTTP 200 且延迟 ≤ 300ms 的请求占比」；
- **SLO**（目标）：内部承诺的目标值，如 30 天滚动 99.9%（允许不可用 43.2 分钟）；
- **SLA**（协议）：对外合同，通常**比 SLO 宽松**并带违约罚则。
- **燃烧率 (burn rate)**：预算消耗速度相对于「刚好在窗口内耗尽」的倍数：

$$\text{BR} = \frac{1 - \text{SLI}_{\text{obs}}}{1 - \text{SLO}}$$

**告警设计**：**症状告警优于原因告警**——告警应基于「用户是否受影响」（错误率、延迟、SLO 燃烧率），而非「CPU 高」（可能无用户影响，构成告警疲劳）。推荐**多窗口多燃烧率**：短窗口高阈值（14.4× / 1 小时 → 立即呼叫），中窗口（6× / 6 小时 → 工单），长窗口（1× / 3 天 → 排期修复），每条告警配 Runbook 与责任等级。

### 2.3 日志规范与成本

**结构化日志**：一行一条 JSON，固定字段 `ts`、`level`、`service`、`trace_id`、`request_id`、`message`，错误附 `error.kind/stack`；级别语义化（DEBUG 诊断、INFO 关键业务事件、WARN 可自愈异常、ERROR 需人工介入、FATAL 不可恢复）。**采样**减少成本（普通成功请求按比例采样，错误全量保留；或尾部采样按 trace 决策）；**脱敏**（PII/令牌需掩码或哈希）。成本模型：存储量 ≈ 请求数 × 每请求日志条数 × 平均长度 × 保留天数，因此要高基数字段进日志而**不要**把高基数标签放进指标（指标基数爆炸会让监控存储失控）。

### 2.4 发布策略、回滚与渐进式交付

| 策略 | 机制 | 回滚速度 | 代价 |
| :--- | :--- | :--- | :--- |
| 滚动发布 (Rolling) | 分批替换实例 | 中（需回滚新一轮） | 低，要求新旧版本兼容 |
| 蓝绿 (Blue-Green) | 两套完整环境切流量 | 瞬时（切回旧环境） | 双倍资源 |
| 金丝雀 (Canary) | 按比例放量并与旧版本对比 SLI | 快（摘掉金丝雀） | 需流量治理与指标对比 |
| 功能开关 (Feature Flag) | 代码已部署，按开关/用户放量 | 瞬时（关开关） | 开关技术债与清理成本 |

核心原则：**部署 (deploy) 与发布 (release) 解耦**——代码合入并部署不等于对用户可见；**回滚演练**要定期做（未被演练过的回滚等于不存在）；schema 变更只能前滚（见 §1.6）。**混沌工程**为发布建立信心：定义稳态假设（以业务 SLI 度量）→ 模拟真实故障（延迟、超时、实例下线、依赖不可用）→ 控制**爆炸半径**（先在 staging / GameDay，再生产按小比例实例）→ 设中止开关 → 持续自动化并复盘。

### 2.5 安全左移与软件供应链

威胁在流水线内被发现的成本最低，因此把安全检查**左移**到 PR 阶段：

- **SAST**（静态扫描，如 Semgrep / CodeQL）：在 PR 上扫描注入、硬编码凭证、反模式；
- **SCA / 依赖扫描**（Dependabot、Trivy、`npm audit`）：识别已知 CVE 的第三方包；
- **密钥扫描**（gitleaks）：阻断意外提交的令牌与私钥；
- **DAST**（如 OWASP ZAP）：对 staging 环境做动态扫描；
- **镜像扫描 + SBOM**（SPDX / CycloneDX 清单）+ **制品签名**（Sigstore/cosign）+ **SLSA 等级**：确保「制品来源可追溯、内容不可篡改」；
- **CI 本身的最小权限**：`permissions` 只读、固定 action 到 SHA、OIDC 短时凭证、保护分支与受保护环境。教训案例：2025 年 `tj-actions/changed-files` 事件中攻击者通过移动标签把恶意代码注入大量工作流——**引用 SHA 而非 tag** 是直接缓解手段。

---

## 3. 可运行实现

### 3.1 完整 GitHub Actions 工作流（缓存 + 矩阵 + 构建 + 制品 + 条件部署）

```yaml
name: ci-cd
on:
  push:
    branches: [main]
    tags: ['v*']
  pull_request:
permissions:
  contents: read                      # 全局最小权限，部署 job 内按需提升
concurrency:                          # 同一 ref 只保留最新一次运行
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  lint:                               # ① 秒级门禁：快速失败
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4     # 生产建议固定到 commit SHA
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: npm }
      - run: npm ci                   # 依据 lockfile 精确安装，保证可重现
      - run: npm run lint
  test:                               # ② 测试矩阵：2 个 Node 版本 × 2 个分片
    needs: lint
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false                # 一个组合失败也跑完其他组合
      matrix:
        node: ['20', '22']
        shard: [1, 2]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}
          cache: npm
      - run: npm ci
      - uses: actions/cache@v4        # 缓存键含 lockfile 哈希 → 依赖变化即失效
        with:
          path: node_modules/.cache
          key: ${{ runner.os }}-vitest-${{ hashFiles('package-lock.json') }}-${{ matrix.node }}
          restore-keys: ${{ runner.os }}-vitest-
      - run: npm test -- --shard=${{ matrix.shard }}/2 --reporter=junit --outputFile=junit-${{ matrix.node }}-${{ matrix.shard }}.xml
      - uses: actions/upload-artifact@v4
        if: always()                  # 失败也上传报告，便于定位
        with:
          name: test-report-${{ matrix.node }}-${{ matrix.shard }}
          path: junit-*.xml
  build:                              # ③ 构建 + 物料清单 + 制品上传（仅 push）
    needs: test
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: npm }
      - run: npm ci && npm run build
      - run: npx --yes @cyclonedx/cyclonedx-npm --output-file sbom.json   # SBOM
      - uses: actions/upload-artifact@v4
        with:
          name: dist-${{ github.sha }}        # 同一制品按 SHA 引用，跨环境提升
          path: |
            dist/
            sbom.json
          retention-days: 14
  deploy-staging:                     # ④ 仅 main 分支部署到预发
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment:
      name: staging
      url: https://staging.example.com
    steps:
      - uses: actions/download-artifact@v4
        with: { name: dist-${{ github.sha }}, path: dist }
      - run: ./scripts/deploy.sh staging dist
        env:
          DEPLOY_TOKEN: ${{ secrets.STAGING_DEPLOY_TOKEN }}   # 密钥用 secrets，禁止打印
  deploy-prod:                        # ⑤ 仅 tag 触发；受保护环境需人工审批
    needs: build
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      id-token: write                 # 用 OIDC 换取云短时凭证，替代长期密钥
    steps:
      - uses: actions/download-artifact@v4
        with: { name: dist-${{ github.sha }}, path: dist }
      - run: ./scripts/deploy.sh production dist --canary 10   # 先放量 10%，观察 SLI
```

### 3.2 最小可观测性示例：结构化日志 + Prometheus 指标 + SLO 计算

```python
# observability.py —— 仅用标准库：JSON 日志 + Prometheus 文本格式 + SLO 计算
import json, logging, math, time
from http.server import BaseHTTPRequestHandler, HTTPServer
# ① 结构化日志：一行一条 JSON，固定字段便于检索与聚合
class JsonFormatter(logging.Formatter):
    def format(self, record):
        payload = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z", time.localtime(record.created)),
            "level": record.levelname, "logger": record.name, "msg": record.getMessage(),
        }
        payload.update(getattr(record, "fields", {}))     # trace_id / request_id 等
        return json.dumps(payload, ensure_ascii=False)
logger = logging.getLogger("orders")
handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logger.addHandler(handler)
logger.setLevel(logging.INFO)

# ② Prometheus 指标：计数器 + 累积直方图（标签保持低基数）
REQUESTS: dict[tuple[str, int], int] = {}
BUCKETS = [0.05, 0.1, 0.2, 0.5, 1.0, math.inf]
LATENCY = {b: 0 for b in BUCKETS}
def observe(route: str, status: int, seconds: float) -> None:
    REQUESTS[(route, status)] = REQUESTS.get((route, status), 0) + 1
    for b in BUCKETS:                                    # 累积桶：<= b 的请求数
        if seconds <= b:
            LATENCY[b] += 1

def render_metrics() -> str:
    out = ["# TYPE http_requests_total counter"]
    for (route, status), n in REQUESTS.items():
        out.append(f'http_requests_total{{route="{route}",status="{status}"}} {n}')
    out.append("# TYPE http_request_duration_seconds histogram")
    for b, n in LATENCY.items():
        le = "+Inf" if b == math.inf else str(b)
        out.append(f'http_request_duration_seconds_bucket{{le="{le}"}} {n}')
    return "\n".join(out) + "\n"
class MetricsHandler(BaseHTTPRequestHandler):
    def do_GET(self):                                    # 暴露 /metrics 供 Prometheus 抓取
        body = render_metrics().encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; version=0.0.4")
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args):                        # 避免访问日志刷屏
        return
# ③ SLO 计算：SLI = 好事件 / 有效事件；错误预算与燃烧率
def sli(good: int, valid: int) -> float:
    return good / valid if valid else 1.0

def error_budget_minutes(slo_target: float, window_days: int = 30) -> float:
    return (1.0 - slo_target) * window_days * 24 * 60   # 99.9% → 43.2 分钟

def burn_rate(observed_sli: float, slo_target: float) -> float:
    """1.0 表示按当前错误率刚好在窗口内耗尽预算；10.0 表示 10 倍速耗尽"""
    return (1.0 - observed_sli) / (1.0 - slo_target)

if __name__ == "__main__":
    for i in range(1000):                                # 模拟 1% 错误率
        observe("/orders", 500 if i % 100 == 0 else 200, 0.02 + (i % 7) * 0.01)
    logger.info("order created", extra={"fields": {"request_id": "req-1", "user_id": "u1"}})
    print("budget(min):", round(error_budget_minutes(0.999), 1))   # 43.2
    print("burn rate:", burn_rate(0.99, 0.999))                    # 10.0
```

---

## 4. 教材化例题与解析

### 例题 1：SLO、错误预算与燃烧率

**题目**：订单服务 SLO 为 30 天滚动窗口 99.9%。上月共 1,000,000 次有效请求，其中 1,500 次失败。① 允许的失败次数是多少？② 实际消耗了多少错误预算？③ 若最近 1 小时观测 SLI = 99%，燃烧率是多少，按此速度多久耗尽 30 天预算？

<details>
<summary>Check Solution</summary>

① 错误预算 $EB = (1 - 0.999) \times 10^6 = 1000$ 次失败（等价于 30 天中允许 43.2 分钟不可用）。

② 实际消耗 $= 1500 / 1000 = 150\%$，已**超支**（实际 SLI = $1 - 1500/10^6 = 99.85\% < 99.9\%$）。此时按错误预算策略应**冻结功能发布**、优先投入可靠性修复，直到预算回补。

③ $\text{BR} = \dfrac{1 - 0.99}{1 - 0.999} = \dfrac{0.01}{0.001} = 10$。以 10 倍速燃烧，30 天预算在 $30/10 = 3$ 天内耗尽。按多窗口告警：1 小时窗口 10× 未到 14.4× 的「立即呼叫」阈值，但若持续到 6 小时窗口则远超 6×，应触发工单级告警并进入发布降级流程。

</details>

### 例题 2：推断 GitHub Actions 的行为

**题目**：某工作流：`on: [push, pull_request]`；`concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`；`test` 作业 `matrix: { node: ['20','22'], shard: [1,2] }` 且 `fail-fast: true`；`deploy` 作业 `needs: [test, build]`、`if: github.event_name == 'push' && github.ref == 'refs/heads/main'`；全局 `permissions: { contents: read }`。问：① 一次 PR 会跑几个 test 作业？② 同一 PR 连续推送 3 次会怎样？③ 推送 tag `v1.2.0` 会部署吗？④ 为什么用 `npm ci` 而非 `npm install`？⑤ deploy 作业若需写云资源，权限上要注意什么？

<details>
<summary>Check Solution</summary>

① PR 也匹配 `on` 的 `pull_request`，故 `test` 的矩阵组合数为 $2 \times 2 = 4$ 个作业（lint 未列出则不计）。

② 三次推送的 `concurrency.group` 都等于 `ci-refs/...`（同一 PR 引用），`cancel-in-progress: true` 会**取消前两次仍在运行的流水线**，只保留最新一次——节省算力并避免旧结果覆盖新结论（代价：丢失中间结果，评审时以最新运行为准）。

③ **不会**：`deploy` 的 `if` 要求 `github.event_name == 'push'` 且 `github.ref == 'refs/heads/main'`；tag push 的 ref 是 `refs/tags/v1.2.0`，条件为假，作业被跳过（注意：`needs` 的作业若被跳过，下游默认也会跳过，因此若希望 tag 也能部署，应把 `deploy` 的 `needs` 指向 `build` 并单独写 tag 条件——生产环境还应加受保护环境审批）。

④ `npm ci` 严格依据 `package-lock.json` 安装：不写入 lockfile、lockfile 与 `package.json` 不一致时直接失败，因而**可重现**；`npm install` 可能解析到更新的版本并改写 lockfile，导致「同一提交在不同时间构建出不同依赖」。

⑤ 最小权限下 `contents: read` 不够写云资源：应在 deploy 作业上单独声明所需权限（如 `id-token: write` 走 OIDC 换取云短时凭证），或使用受保护环境的 secrets；不要让整个工作流拥有写权限，也不要把长期云密钥放进仓库或全局 secrets。同时 `fail-fast: true` 意味一个 shard 失败会取消其余组合——想看到全部失败详情时改为 `false`。

</details>

### 例题 3：零停机的 expand-contract 迁移

**题目**：`users` 表需把 `name`（全名）拆为 `first_name` 与 `last_name`；要求发布期间零停机，且任意时刻都能回滚到上一版应用代码。请给出三阶段迁移方案与每阶段的兼容性要求。

<details>
<summary>Check Solution</summary>

**阶段一 Expand（只加不减）**：新增可空列 `first_name`、`last_name`（不设 NOT NULL、不加会锁表的约束）。发布应用 v2：**写双份**（写 `name` 的同时解析写入两新列），**读**优先新列、为空时回退 `name`。旧代码 v1 只读写 `name`，仍完全可用 → 满足「旧代码 + 新 schema」。此时回滚到 v1 安全。

**阶段二 Migrate（回填与校验）**：后台任务分批回填历史行（每批数百行、带限速与 sleep、可重入、记录断点）；开启**双读比对**（比较「解析新列」与「旧列解析结果」），把不一致计数上报为指标，直到差异为 0。全程保持双写。此阶段仍可安全回滚到 v1。

**阶段三 Contract（收缩，另一次发布）**：确认所有实例为 v2、回填完成、双读差异为 0 后，v2 改为**只读写新列**并部署；观察若干天无异常后，再单独发布一次 DDL **删除 `name` 列**。注意：删除列之后无法通过回滚代码恢复数据 → 必须在删除前完成备份与确认；schema 的「回滚」实际是**前滚修复**。

**通用规则**：任何 schema 变更都要满足「旧代码 + 新 schema」「新代码 + 旧 schema」双向兼容；破坏性变更拆成两次发布；避免长事务与整表锁（在线 DDL / 分批）；为迁移任务配置超时、可观测与中止开关。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：可重现构建与缓存键设计

**题目**：Node 20 项目，使用 `package-lock.json` 与 Docker 镜像构建。① 给出 npm 缓存键设计与失效规则；② 列出三条使构建可重现的措施；③ 指出「`runs-on: ubuntu-latest` + `npm install` + `uses: some/action@v3`」的三个隐患。

<details>
<summary>Check Solution</summary>

① 缓存键：`key: ${{ runner.os }}-npm-${{ hashFiles('**/package-lock.json') }}`，`restore-keys: ${{ runner.os }}-npm-`。失效规则：键是内容哈希的纯函数，lockfile 变更 → 键变化 → 未命中并重建；`restore-keys` 只做前缀回退以加速首次重建。因缓存命中后**不可更新**，不能把会被就地修改的目录放进缓存；密钥与构建产物也不应缓存——产物用 `upload-artifact` 并按 `github.sha` 引用。

② 可重现措施：使用 `npm ci` 严格按 lockfile 安装；固定 Node 版本（`.nvmrc` 或 `node-version: '20'`）；Docker 基础镜像按 digest 固定（如 `node:20@sha256:…`）；设置 `SOURCE_DATE_EPOCH` 并统一构建路径，消除产物中的时间戳与路径差异；固定所有 action 到 commit SHA。

③ 三个隐患：`ubuntu-latest` 是**漂移标签**，runner 镜像升级会改变构建环境；`npm install` 可能解析到与 lockfile 不同的版本并改写它，破坏可重现性；`action@v3` 是**可变引用**，维护者可移动标签（供应链攻击面），应改为 `action@<full-sha>` 并配合依赖审计。

</details>

### 练习 2：多窗口燃烧率告警阈值推导

**题目**：SLO 为 99.9%（30 天窗口）。① 推导「1 小时窗口内燃烧掉 2% 预算」对应的燃烧率；② 若 6 小时内燃烧 5% 预算、3 天内燃烧 10% 预算，对应的燃烧率分别是多少？③ 说明为什么不能只用 3 天窗口告警，也不能只用 1 小时窗口告警。

<details>
<summary>Check Solution</summary>

预算消耗比例 $=$ 燃烧率 $\times$ 窗口占 SLO 窗口的比例。以 30 天 $= 720$ 小时计：

① 1 小时占比 $= \frac{1}{720}$，故 $\text{BR} = \frac{2\%}{1/720} = 14.4$。

② 6 小时占比 $= \frac{6}{720} = \frac{1}{120}$，$\text{BR} = \frac{5\%}{1/120} = 6$；3 天占比 $= \frac{3}{30} = 10\%$，$\text{BR} = \frac{10\%}{10\%} = 1$。

③ 只用 3 天窗口（1×）：短时段的大量错误在长窗口里被平均掉，告警在数天后才触发，用户已长时间受损——**漏报**。只用 1 小时窗口（14.4×）：超过 14.4 倍的短时尖峰才报警，而「2×～5× 的持续缓慢恶化」永远不会触发，同时偶发抖动可能频繁误报——**既不敏感于慢燃烧，又易误报**。

正确做法：**多窗口、多燃烧率**组合——快速窗口（1h，14.4×）→ 立即呼叫值班；中速（6h，6×）→ 建工单并暂停发布；慢速（3d，1×）→ 排期治理。这也是「症状告警优于原因告警」的落地：燃烧率直接度量用户受影响的程度。

</details>

### 练习 3：发布策略选型与混沌实验设计

**题目**：支付服务将上线新版风控规则（① 逻辑改动且可配置开关；② 数据库新增列；③ 高峰期不能接受双倍资源）。请为三项分别选择发布策略并给回滚方案，再设计一个混沌实验（含稳态指标、实验注入与爆炸半径）。

<details>
<summary>Check Solution</summary>

① **Feature Flag**：代码先合入并部署但开关默认关闭（实现 deploy ≠ release），按租户或流量比例渐进放量（1% → 10% → 100%），比较新旧版本的拒绝率/误拒率与延迟；出现异常直接关闭开关即「回滚」，无需重新部署；到期清理 flag 以避免技术债。

② **expand-contract**：先加可空列并双写/双读（expand），回填并校验差异为 0（migrate），再在下一次发布删旧结构（contract）。schema 变更不依赖代码回滚，靠向前兼容设计与前滚修复。

③ **金丝雀发布**（而非蓝绿）：按 1% → 5% → 25% → 100% 放量，自动比较新版本的错误率与 P99，超阈值自动中止并回滚；蓝绿需要双倍资源，与「高峰期不能接受双倍资源」冲突，若必须用蓝绿则安排在非高峰窗口。

**混沌实验**：稳态假设——「支付成功率 ≥ 99.9%、P99 ≤ 300ms、风控降级率为 0」；实验注入——对风控依赖注入「+200ms 延迟 / 20% 超时」（staging 先做，GameDay 复盘）；生产阶段仅对 1% 流量的实例注入（**爆炸半径**可控）、设 10 分钟自动终止开关、要求值班在场；判据——若成功率或 P99 突破稳态阈值即中止并回滚，若熔断/降级未生效则记为缺陷（验证了「降级路径无人走过」这一风险）。原则：先定义稳态、模拟真实事件、从非生产到生产、限制爆炸半径、持续自动化运行。

</details>
