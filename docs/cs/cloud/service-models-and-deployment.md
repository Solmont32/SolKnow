---
title: 云服务模型与部署实践 (Service Models & Deployment)
description: 从 IaaS、PaaS、FaaS 的责任边界与控制面/数据面划分，到部署管线、发布策略与部署成功跟踪的教材化解析
---

# 云服务模型与部署实践：从责任边界到部署成功跟踪

> **教材化导言**：选择一朵云，本质上是选择一份**责任分割合同**：IaaS 把操作系统以下交给供应商、以上留给你；PaaS 把运行时也收走，只留应用与数据给你；FaaS 连常驻进程都不留，你只交付「一次调用」。抽象层级每升一层，你让渡的控制权与承担的运维责任就少一分，而**可移植性**与**密度弹性**的取舍就多一分。本页沿三条线索展开：**服务模型与责任共担**（控制面/数据面、共享责任模型、计费粒度）、**部署管线与发布策略**（构建 → 制品 → 环境 → 流量切换：滚动、蓝绿、金丝雀）、**部署成功跟踪**（健康检查、三大可观测支柱、SLO 与错误预算）。学习目标：① 能为给定业务选择服务模型并陈述理由；② 能推导一次部署从提交到「确认成功」的完整判定链；③ 能用错误预算定量决策「发布还是不发布」。前置知识：[虚拟化原理](/docs/cs/cloud/virtualization)中的资源抽象、[容器与编排](/docs/cs/cloud/containers-and-orchestration)中的镜像与滚动更新、[软件工程](/docs/cs/software-engineering/devops-and-cicd)中的 CI/CD 概念。

<KnowledgeCard type="info" title="核心定义">

**服务模型 (Service Model)**：云计算供应商按抽象层级划分的交付边界。**IaaS**（Compute / Storage / Network）交付虚拟化的机器；**PaaS**（App Engine / Cloud Run 类）交付应用运行时；**CaaS**（容器服务）交付容器编排面；**FaaS / Serverless** 交付函数调用；**SaaS** 交付完整业务功能。

**部署 (Deployment)**：把一份**不可变的制品**（镜像、二进制、函数包）推进到某个**环境**（测试/预发/生产），并把**流量**切换到新版本的全过程。

**部署成功跟踪 (Deployment Success Tracking)**：用**机器可判定的信号**回答「新版本是否真的在正确地服务流量」——包括健康探针、指标对比、日志无异常聚类、以及 SLO 未被击穿这四层证据链。

```text
服务模型谱系（控制权从大到小）：
本地物理机 → IaaS → CaaS → PaaS → FaaS → SaaS
             │                                      │
        你管理：OS、运行时、中间件、应用          你只管理：配置与数据
共享不变量：责任边界必须显式写清；层级越高，供应商锁定 (Vendor Lock-in) 风险越大
```

**两个不变量**：

- **责任共担不变量**：数据的归属与合规责任**永远在租户侧**，无论模型层级多高。
- **不可变制品不变量**：生产环境的每一次变更都应来自一份可追溯、可回滚的制品，而不是一次就地修改。

</KnowledgeCard>

---

## 1. 定义与架构推导 (Foundations)

### 1.1 控制面与数据面：云的一切 API 都长这两只手

任何云服务都可以拆成两个平面：

| 平面 | 回答的问题 | 典型形态 | 故障影响 |
|------|------------|----------|----------|
| **控制面 (Control Plane)** | 「应该有多少、长什么样」 | 供应商控制台、`gcloud`/`aws`/`az` CLI、声明式 API（Deployment、VM 模板） | 无法创建/扩缩新资源，但已运行资源通常继续存活 |
| **数据面 (Data Plane)** | 「请求如何被真正处理」 | 虚拟机实例、负载均衡转发、数据库读写路径、网络包转发 | 直接影响线上流量与用户体验 |

这条切分直接继承自[容器与编排](/docs/cs/cloud/containers-and-orchestration)中的调谐循环：控制面是「期望状态」的收敛器，数据面是「实际状态」的执行器。**工程推论**：① 控制面故障时，不要慌着重建——存量资源大多按最后状态继续运行（Kubernetes 的声明式 API 挂了，Pod 照常跑）；② 评估云服务可靠性时，必须**分别**问两个平面的可用性数字，而不是只看供应商宣称的那个。

### 1.2 五级服务模型的交付边界

| 模型 | 供应商交付到 | 你负责 | 典型制品 | 计费粒度 | 弹性速度 |
|------|--------------|--------|----------|----------|----------|
| **IaaS** | 虚拟机、块存储、虚拟网络 | OS 补丁、运行时、中间件、应用 | VM 镜像 / cloud-init 脚本 | vCPU·GB·秒/时 | 分钟级（实例启动） |
| **CaaS** | 容器编排面（Kubernetes 托管服务） | 镜像、工作负载声明、节点运维策略 | OCI 镜像 + YAML | 节点时长 + Pod 资源 | 秒级（Pod 调度） |
| **PaaS** | 应用运行时与中间件 | 应用代码 + 配置 | 应用包 / 镜像 | 实例时长 | 秒级（实例扩缩） |
| **FaaS** | 函数调用与事件路由 | 函数 + 事件绑定 | 函数包 | 调用次数 × GB·秒 | 毫秒级（按需拉起） |
| **SaaS** | 全部技术栈 | 仅配置与数据 | 无 | 席位 / 订阅 | 供应商代管 |

**选择逻辑**：不是「越新越好」，而是三问——① 团队有没有能力运维这一层（OS 加固、补丁、容量规划）？② 负载是常驻还是突发（常驻用 IaaS/PaaS 单价更低，突发用 FaaS 省闲置成本）？③ 未来要不要多云迁移（层级越高，锁定越深，[分布式系统](/docs/cs/distributed/index)的供应商抽象越难做）？

### 1.3 责任共担模型：安全与合规的合同语言

**Shared Responsibility Model** 把技术栈按「谁控制」切两半：IaaS 下供应商负责**云本身的安全**（物理、虚拟化、hypervisor），你负责**云内的安全**（OS、补丁、防火墙、应用）；PaaS 把 OS 与运行时也划给供应商，你的责任收缩到代码、依赖与数据权限；FaaS 后你只剩「函数代码与 IAM 授权」；但**数据安全、加密义务、访问审计、合规责任（GDPR/等保）在所有层级都不可转嫁**。

```text
责任分界线（越往右，你的责任越少）：
        物理化    虚拟化    OS    运行时   中间件   应用    数据
IaaS  [供应商] | [租户 ────────────────────────────────►]
PaaS  [供应商 ──────────] | [租户 ──────────────────►]
FaaS  [供应商 ───────────────────────] | [租户 ─────►]
数据  [────────── 任何层级下均为租户全责 ──────────►]
```

**工程推论**：层级升高的收益是「打补丁、修 CVE、容量规划」这类工作被摊薄；代价是你必须信任供应商的隔离边界（回顾[虚拟化原理](/docs/cs/cloud/virtualization)：容器边界弱于 VM 边界，多租户 FaaS 平台共享更彻底）。

### 1.4 部署管线：从提交到生产的六段流水线

一条**可追溯、可回滚**的部署管线，无论用 GitHub Actions、GitLab CI 还是供应商托管服务（Cloud Build、CodePipeline），骨架都一致：

```text
提交 ─► ①构建 ─► ②测试 ─► ③制品签名入库 ─► ④部署到预发 ─► ⑤门禁校验 ─► ⑥生产发布 ─► ⑦跟踪确认
        编译/打包  单测+集成  镜像推送 registry   同构环境    健康检查/SLO    策略化切流    观测信号收敛
```

| 段落 | 产出 | 失败行为 |
|------|------|----------|
| ① 构建 | 不可变制品（镜像/函数包），带 digest 与构建元数据 | 管线终止，不产出制品 |
| ② 测试 | 质量门禁：单测覆盖率、集成测试、安全扫描 | 终止并反馈提交者 |
| ③ 制品入库 | Registry 中带签名的版本；环境差「只差配置」 | 终止 |
| ④ 预发部署 | 与生产**同构**的环境（等比缩容而非异构） | 阻断生产发布 |
| ⑤ 门禁校验 | 健康探针通过、冒烟测试通过、关键指标无回退 | 自动阻断或人工审批拦截 |
| ⑥ 生产发布 | 按[发布策略](#22-发布策略)切换流量 | 按策略自动/人工回滚 |
| ⑦ 跟踪确认 | 观测信号收敛：错误率、延迟、饱和度 | 触发回滚决策 |

**不变量**：环境之间**唯一不同的只能是配置**（环境变量、密钥、域名）；代码或镜像若按环境重新构建，制品的可追溯性即被破坏——这正是[容器与编排](/docs/cs/cloud/containers-and-orchestration)中「内容寻址不变量」在交付流程上的延伸：同一 digest 的字节严格不可变。

---

## 2. 机制、开销与量化分析 (Mechanisms & Metrics)

### 2.1 发布策略：流量切换的三种拓扑

| 策略 | 机制 | 资源开销 | 回滚速度 | 适用 |
|------|------|----------|----------|------|
| **滚动更新 (Rolling)** | 逐批替换实例，`maxSurge`/`maxUnavailable` 控制节奏 | 临时多出 1 批副本 | 中（再滚回去） | 常规迭代 |
| **蓝绿 (Blue-Green)** | 新旧两套全量环境并存，LB 一次切换 | **双倍**生产资源 | **最快**（切回旧池） | 需秒级回滚、数据库难回滚时 |
| **金丝雀 (Canary)** | 先切 1%~5% 流量到新版本，观察后逐步放大 | 少量额外实例 | 快（摘掉金丝雀） | 高风险变更、需要统计置信 |

**金丝雀的统计本质**：它是一次**假设检验**——原假设「新版本的关键指标不劣于旧版本」。观察期内对比错误率 $p_{old}$ 与 $p_{new}$：

$$
z = \frac{p_{new} - p_{old}}{\sqrt{\tfrac{p_{old}(1-p_{old})}{n_{new}} + \tfrac{p_{old}(1-p_{old})}{n_{old}}}}
$$

$|z| > 1.96$（95% 置信）即判定显著劣化、触发回滚；样本量 $n$ 不足时结论不可信——**金丝雀流量太小、观察太短，等于没做**。实践中先回答「这次发布最坏会坏什么」，再决定金丝雀比例与时长（罕见错误需更长时间积累样本）。

### 2.2 发布策略与部署判定的关系

三种策略改变的是**风险暴露面**，但「成功」的判定标准完全一致：**新版本在承载真实流量的每个实例上，健康探针通过、关键指标不回退、日志无新异常聚类**。策略只是把这一判定**分批执行**（滚动：逐批判定；蓝绿：全量一次判定后留旧环境待命；金丝雀：按流量比例分级判定）。推论：没有健康判定机制的「发布」，只是「启动」——进程活着不等于服务正确。

### 2.3 部署成功跟踪的四层证据链

<KnowledgeCard type="success" title="部署成功的四层判定（由浅入深）">

1. **进程层**：健康探针通过——`liveness`（进程活着）、`readiness`（可接流量），见[容器与编排](/docs/cs/cloud/containers-and-orchestration)的探针语义；
2. **功能层**：冒烟测试与关键路径回归通过——核心 API 返回结构正确；
3. **指标层**：黄金信号无回退——延迟 (Latency)、流量 (Traffic)、错误 (Errors)、饱和度 (Saturation) 与基线对比；
4. **预算层**：SLO 未被击穿——错误预算剩余量仍在允许范围内，本次发布的「风险配额」未被耗尽。

**判定自动化**：四层全部程序化后才叫「跟踪」，否则只是「观望」。任何一层失败都应触发既定的回滚路径，而不是开会讨论。

</KnowledgeCard>

**三大可观测支柱**各回答一类问题：

| 支柱 | 回答的问题 | 典型形态 | 部署跟踪中的用法 |
|------|------------|----------|------------------|
| **指标 (Metrics)** | 现在整体如何？ | 时序数字（QPS、P99、错误率） | 新旧版本对比曲线 |
| **日志 (Logs)** | 具体哪个请求出了什么事？ | 带上下文的事件流 | 按**版本标签**过滤聚类，找出新版本独有的错误签名 |
| **追踪 (Traces)** | 一次请求经过了哪些环节、各花多久？ | 跨服务 span 树 | 对比新旧版本的调用拓扑与分段耗时 |

**版本标签不变量**：所有三支柱的数据都必须携带**版本标识**（image digest / release tag），否则「对比新旧版本」无从谈起——这是部署跟踪的前提条件，应在指标维度、日志字段、trace 属性中强制注入。

### 2.4 SLO 与错误预算：发布的定量闸门

定义 SLI（如「成功响应且 P99 < 300 ms 的请求占比」）、SLO（如 SLI ≥ 99.9%）、错误预算（Error Budget）：

$$
\text{错误预算} = 1 - \text{SLO} = 0.1\% \quad\Rightarrow\quad 30\text{ 天窗口} \times 0.1\% \approx 43.2\text{ 分钟}
$$

错误预算是**变革的配额**：发布、实验、重构都消耗预算。预算充裕 → 放行更多发布与风险尝试；预算耗尽 → 冻结发布，只允许可靠性修复。这把「要不要发布」从会议争论变成**算术问题**：

| 状态 | 规则 |
|------|------|
| 预算剩余 > 50% | 正常发布节奏，可承担金丝雀实验 |
| 0 < 剩余 < 50% | 收紧：提高金丝雀比例门槛、缩短观察间隔 |
| 预算耗尽 | 冻结功能发布；仅放行经评审的可靠性修复 |

**MTBF / MTTR 的再平衡**：SRE 的经验结论是，可用性的提升更依赖**缩短恢复时间**而非**延长无故障时间**——自动化回滚 + 全量健康判定通常把 MTTR 从小时压到分钟，其对可用性数字的贡献远大于「少发几次故障」。（可用性与两者关系见[应用层](/docs/cs/network/application-layer)中关于服务端 SLA 的讨论。）

### 2.5 回滚设计：部署的反向预案

回滚不是「出了事再说」，而是发布计划的一部分：

1. **触发条件前置**：写明哪些信号（错误率阈值、P99 阈值、探针失败率）触发自动回滚；
2. **数据兼容约束**：数据库 schema 变更必须**先向后兼容、后分两步迁移**（扩列 → 双写 → 切读 → 删旧列），否则代码可回滚而数据不可回滚，蓝绿将失效；
3. **制品常驻**：上一个已知良好版本 (last known good) 的制品保留在 Registry 且随时可部署；
4. **演练**：回滚路径必须被演练过——没测过的回滚等于不存在。

---

## 3. 代码实现与配置 (Implementation)

### 3.1 最小部署管线（GitHub Actions 示例）

```yaml
# .github/workflows/deploy-app.yml：构建 → 测试 → 推镜像 → 部署 → 跟踪
name: deploy-app
on:
  push:
    branches: [main]
jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci && npm test          # ② 质量门禁：测试失败则终止
      - name: Build & push image         # ① + ③ 不可变制品：以 git SHA 为 tag
        run: |
          echo "${{ secrets.REGISTRY_TOKEN }}" | docker login ghcr.io -u ${{ github.actor }} --password-stdin
          IMAGE=ghcr.io/${{ github.repository }}/web:${{ github.sha }}
          docker build -t "$IMAGE" .
          docker push "$IMAGE"
      - name: Deploy with digest pin      # ⑥ 生产发布固定 digest，避免 tag 漂移
        run: kubectl set image deploy/web web=ghcr.io/${{ github.repository }}/web@sha256:${{ steps.img.outputs.digest }}
      - name: Await rollout               # ⑦ 跟踪第一步：等待健康判定收敛
        run: kubectl rollout status deploy/web --timeout=300s
      - name: Post-deploy check           # ⑦ 跟踪第二步：对比黄金信号
        run: ./scripts/check-metrics.sh --baseline prev --window 10m
```

### 3.2 部署成功跟踪脚本（指标对比 + 版本日志聚类）

```bash
#!/usr/bin/env bash
# check-metrics.sh：部署后 N 分钟内对比新旧版本黄金信号，失败即非零退出（供管线判定）
set -euo pipefail
WINDOW="${2:-10m}"
# 1) 指标层：PromQL 按 image digest 分组对比错误率
curl -s "http://prometheus:9090/api/v1/query" --data-urlencode \
  "query=sum(rate(http_requests_total{status=~\"5..\",image=\"$NEW\"}[$WINDOW]))
        / sum(rate(http_requests_total{image=\"$NEW\"}[$WINDOW]))" \
  | jq -e '.data.result[0].value[1] | tonumber < 0.01' || { echo "ERROR RATE REGRESSION"; exit 1; }
# 2) 指标层：P99 延迟不劣于基线 10%
curl -s "http://prometheus:9090/api/v1/query" --data-urlencode \
  "query=histogram_quantile(0.99, sum(rate(http_request_duration_seconds_bucket{image=\"$NEW\"}[$WINDOW])) by (le))" \
  | jq -e '.data.result[0].value[1] | tonumber < 0.33' || { echo "LATENCY REGRESSION"; exit 1; }
# 3) 日志层：新版本独有的错误签名出现即失败
kubectl logs -l app=web --since=$WINDOW | grep -iE "panic|fatal|unhandled" \
  && { echo "NEW ERROR SIGNATURE"; exit 1; } || true
echo "DEPLOYMENT VERIFIED: metrics clean, no new error signatures"
```

### 3.3 FaaS 部署与健康配置（以函数为例）

```yaml
# serverless 部署清单要点：版本别名 + 健康判定 + 流量分级
deploy:
  function: process-order
  source: dist/process-order.zip        # 不可变制品（zip 带 hash）
  runtime: nodejs20
  entry: handler.main
  healthCheck:                           # FaaS 没有常驻探针，用调用成功率代替
    type: invocation-success-rate
    window: 5m
    threshold: 0.995
trafficShift:                            # 金丝雀：10% → 50% → 100%，每级观察
  - { alias: prod, percent: 10, observeMinutes: 10 }
  - { alias: prod, percent: 50, observeMinutes: 10 }
  - { alias: prod, percent: 100 }
rollback:                                # 回滚 = 别名指回上一个版本，秒级完成
  strategy: alias-repoint
  target: previous-stable
```

---

## 4. 教材化例题与解析 (Worked Examples)

### 例题 1：服务模型选择与成本结构

**题目**：某团队的服务平时 2 个实例即可，每周促销日流量暴涨 40 倍持续 4 小时，促销日仅占全年 2% 时间。（1）用 IaaS 常驻扩容 40 倍的年均资源利用率大约多少？（2）改用 FaaS，冷启动带来的额外延迟如何权衡？（3）给出一个混合方案并说明部署跟踪要点。

<details>
<summary>Check Solution</summary>

**解析**：

（1）促销需求占总时间的 2%，若按峰值 80 实例常备，平均利用率约 $2/80 \times 98\% + 80/80 \times 2\% \approx 4.5\%$——95% 以上的资源在闲置计费。

（2）FaaS 按调用付费，闲置成本归零；代价是**冷启动**：未预热实例首次调用需拉起运行时（几十 ms 到数秒不等，取决于运行时与包体积）。缓解手段：预热 (provisioned concurrency)、减小包体积、避免 VPC 附加延迟。促销场景「能容忍数百 ms 额外延迟」通常可接受。

（3）混合方案：常驻基线用 PaaS/CaaS 保 2 实例（无冷启动、单价低），峰值用 FaaS 或 HPA 扩容承接突发。**部署跟踪要点**：两种形态的版本必须一致（同一制品）；跟踪信号要按形态分别收集——常驻部分看探针与 P99，突发部分看调用成功率与冷启动占比，金丝雀须同时覆盖两条流量路径。

</details>

### 例题 2：金丝雀样本量与观察窗口计算

**题目**：旧版本错误率 $p_{old} = 0.5\%$，服务 QPS 2000。金丝雀切 5% 流量，要求以 95% 置信检出「新版本错误率翻倍（1.0%）」。（1）至少需要多少金丝雀样本？（2）按当前流量要观察多久？（3）若要求检出的是「翻 10 倍（5%）」呢？

<details>
<summary>Check Solution</summary>

**解析**：

（1）检测容量用双比例检验近似，最小样本量约为：

$$
n \approx \frac{(1.96 + 0.84)^2 \cdot [p_1(1-p_1) + p_2(1-p_2)]}{(p_2 - p_1)^2} = \frac{7.84 \times [0.005 \times 0.995 + 0.01 \times 0.99]}{0.005^2} \approx 4.7 \times 10^3
$$

即约 4700 次金丝雀请求才能把「翻倍」这种相对幅度与噪声区分开。

（2）金丝雀分得 $2000 \times 5\% = 100$ QPS，$4700/100 = 47$ 秒——低错误率下样本积累很快。但注意：错误率越低、要检出的差异越小，样本需求按差异平方的倒数增长；若 $p_{old} = 0.05\%$，同样检出翻倍需要约 4.7 万样本，观察窗口按比例拉长。

（3）检出 5% vs 0.5%：$n \approx \frac{7.84 \times [0.005 \times 0.995 + 0.05 \times 0.95]}{0.045^2} \approx 217$——差异越大越易检出，两百多次调用即可。**工程结论**：先问「最坏会坏成什么样」，再定金丝雀窗口；笼统的「观察 10 分钟」在低错误率服务上可能毫无统计效力。

</details>

### 例题 3：错误预算与发布决策

**题目**：某服务 SLO 为 99.9%（30 天滚动窗口）。本月已发生两次 20 分钟的全区域故障，另有一次 25 分钟的部分用户受影响（影响 10% 流量）。（1）已消耗多少错误预算？（2）按预算规则，本月还能否进行一次高风险重构发布？（3）若把 SLO 调到 99.5%，政策如何变化？说明代价。

<details>
<summary>Check Solution</summary>

**解析**：

（1）总预算 $30 \times 24 \times 60 \times 0.1\% = 43.2$ 分钟（全量等价）。消耗 = 全区域 $2 \times 20 = 40$ 分钟 + 部分 $25 \times 10\% = 2.5$ 分钟 ≈ **42.5 分钟**，剩余约 0.7 分钟——预算基本耗尽。

（2）不能。预算耗尽 → 冻结高风险发布，只放行可靠性修复。强行发布意味着可靠性承诺被打破：SLO 的意义正在于让「这次发布值不值得」有**事先约定的定量答案**，避免临场博弈。

（3）SLO 降到 99.5% 后预算变为 $43200 \times 0.5\% = 216$ 分钟，本月仍有约 173 分钟余量，发布政策宽松得多。**代价**：① SLO 是对用户的承诺，放宽即降低承诺水准，用户可能流失；② 若有基于 SLO 的合同 (SLA) 赔付条款，风险敞口上升；③ 团队文化可能因预算永远用不完而失去「可靠性纪律」。正确路径不是放宽 SLO 掩盖问题，而是用[MTTR 缩短](#24-slo-与错误预算发布的定量闸门)与混沌演练把预算消耗率降下来。

</details>

---

## 5. 练习库 (Exercises)

### 练习 1：责任边界的红线

**题目**：以下四项在 IaaS / PaaS / FaaS 三种模型下分别由谁负责？① 给 Linux 内核打安全补丁；② 给应用依赖（如 Log4j）升级修复 CVE；③ 数据库磁盘的物理销毁与合规销毁证明；④ 函数运行时（Node.js 大版本）的升级。哪一项在任何模型下都不可转嫁？

<details>
<summary>Check Solution</summary>

**解析**：

① IaaS 租户负责（OS 层）、PaaS/FaaS 供应商负责；② 全部模型租户负责——依赖打进你的制品，CVE 随制品走（供应链扫描应在管线 ② 段拦截）；③ 供应商执行物理操作，但**合规与数据生命周期责任始终在租户**——销毁策略、密钥托管、审计举证义务不可转嫁；④ IaaS/PaaS 租户选择与维护，FaaS 供应商负责。

**不可转嫁项**：③。这正是「责任共担不变量」：数据与其合规责任永远跟着租户。

</details>

### 练习 2：管线设计与反模式诊断

**题目**：某团队的管线为：开发机本地 `docker build` → 手动 `docker push` 带 `latest` tag → SSH 到生产机 `docker pull && docker restart` → 看一眼日志没有 panic 即宣布成功。指出至少四处违反本文不变量的做法，并给出对应改造。

<details>
<summary>Check Solution</summary>

**解析**：

1. **制品不可变被破坏**：`latest` 标签可被覆盖、无法追溯。改为以 git SHA / digest 固定，部署时引用 `@sha256:...`。
2. **管线不在 CI 上**：本地构建不可复现、无法证明测试跑过。改为 CI 触发构建 + 测试门禁（管线 ①② 段）。
3. **就地变更而非声明式发布**：SSH + `docker restart` 绕过声明式收敛，无批次、无探针判定、无回滚预案。改为声明式工作负载 + 滚动/金丝雀策略。
4. **「成功」判定不完整**：看日志无 panic ≠ 四层证据链。补齐：readiness 探针收敛（`rollout status`）、黄金信号对比（错误率/P99 vs 基线）、按版本标签聚类日志、SLO 预算检查。
5. **无回滚设计**：没有 last-known-good 制品常驻与触发条件。补上回滚触发阈值与演练。

</details>

### 练习 3：蓝绿与滚动更新的容量账

**题目**：生产环境 12 个实例承载满额流量，节点池余量只够再跑 4 个实例。（1）蓝绿部署是否可行？（2）若强制执行蓝绿，两种缓解方案各有什么代价？（3）改用滚动更新（`maxSurge: 2, maxUnavailable: 1`），发布过程中可用容量下限是多少？

<details>
<summary>Check Solution</summary>

**解析**：

（1）不可行。蓝绿需要另一套 12 实例的全量环境，而余量只有 4——新「绿」环境最多承载 $4/12 \approx 33\%$ 流量，无法一次性全量切换。

（2）方案 A：缩蓝到 6、建绿 6（各半）——切换瞬间容量各只有一半，蓝侧若需回滚且绿侧有故障，全站容量不足 100%，风险叠加；方案 B：先扩容节点池再蓝绿——代价是资源与时间（节点拉起 + 预热），且发布结束后要缩回，操作链更长。

（3）滚动更新：任一时刻最多缺 1 个（`maxUnavailable: 1`），可用下限 $12 - 1 = 11$ 个（约 91.7% 容量），同时最多 14 个存在（余量 4 > `maxSurge` 2，可行）。**结论**：资源受限时滚动更新用「分批 + 时刻缺一」换取可行性，蓝绿用双倍资源换取秒级回滚——没有免费午餐，只有风险与成本的重新定价。

</details>

---

## 6. 延伸与衔接 (Further Connections)

- 镜像、探针与滚动更新的机制细节见[容器与编排](/docs/cs/cloud/containers-and-orchestration)；本页的发布策略是其 `maxSurge`/`maxUnavailable` 与 readiness 语义在交付流程上的延续。
- 资源抽象与隔离边界的底座见[虚拟化原理](/docs/cs/cloud/virtualization)；责任共担模型正是「隔离边界决定信任边界」的合同化表达。
- CI/CD 的工程方法学与分支协作见[DevOps 与持续交付](/docs/cs/software-engineering/devops-and-cicd)与[Git 协作流](/docs/cs/software-engineering/git-workflow)；测试门禁的构建见[测试与质量保证](/docs/cs/software-engineering/testing-and-quality)。
- 金丝雀的流量分发依赖负载均衡与七层路由，见[应用层与 Socket 编程](/docs/cs/network/application-layer)；多可用区部署的副本与一致性前提见[一致性与共识](/docs/cs/distributed/consistency-and-consensus)。
