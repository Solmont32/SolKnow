---
title: 基础算法原语 (Basic Algorithmic Primitives)
---


# 基础算法原语 (Basic Algorithmic Primitives)

基础算法是计算机科学的“砖石”。它们不涉及复杂的数据结构维护，而是侧重于对**数据性质（如单调性、贡献独立性、分治性）**的极致挖掘。本章节旨在建立系统化的算法逻辑推导能力。

---

## 核心知识板块

<div class="solknow-grid solknow-gap-4">
  <div class="solknow-card solknow-border solknow-border-blue solknow-p-4 solknow-round solknow-shadow solknow-shadow-hover solknow-transition">
    <h3 class="solknow-flex solknow-items-center solknow-gap-2 solknow-blue">
      <Target size="20" /> 二分与三分 (Search)
    </h3>
    <p class="solknow-text-sm solknow-muted">利用单调性与凸性实现决策空间的对数级压缩。包含整数/实数二分及函数极值寻找。</p>
    <a href="./binary-search" class="solknow-text-xs solknow-strong solknow-blue solknow-hover-underline">进入学习 →</a>
  </div>

  <div class="solknow-card solknow-border solknow-border-purple solknow-p-4 solknow-round solknow-shadow solknow-shadow-hover solknow-transition">
    <h3 class="solknow-flex solknow-items-center solknow-gap-2 solknow-purple">
      <Zap size="20" /> 贪心与双指针 (Greedy)
    </h3>
    <p class="solknow-text-sm solknow-muted">局部最优推导全局最优。利用单调性优化暴力枚举，实现线性时间复杂度的飞跃。</p>
    <a href="./greedy" class="solknow-text-xs solknow-strong solknow-purple solknow-hover-underline">进入学习 →</a>
  </div>

  <div class="solknow-card solknow-border solknow-border-amber solknow-p-4 solknow-round solknow-shadow solknow-shadow-hover solknow-transition">
    <h3 class="solknow-flex solknow-items-center solknow-gap-2 solknow-amber">
      <Layers size="20" /> 前缀和与差分 (Prefix & Diff)
    </h3>
    <p class="solknow-text-sm solknow-muted">离散数学中的“积分”与“求导”。通过预处理实现区间查询与修改的 $O(1)$ 均衡。</p>
    <a href="./prefix-sum" class="solknow-text-xs solknow-strong solknow-amber solknow-hover-underline">进入学习 →</a>
  </div>

  <div class="solknow-card solknow-border solknow-border-red solknow-p-4 solknow-round solknow-shadow solknow-shadow-hover solknow-transition">
    <h3 class="solknow-flex solknow-items-center solknow-gap-2 solknow-red">
      <GitBranch size="20" /> 分治思想 (Divide & Conquer)
    </h3>
    <p class="solknow-text-sm solknow-muted">将大问题化归为结构相同的子问题。归并、快速排序及主定理的深度应用。</p>
    <a href="./divide-and-conquer" class="solknow-text-xs solknow-strong solknow-red solknow-hover-underline">进入学习 →</a>
  </div>
</div>

---

## 教材化学习路径

1.  **逻辑基石**：理解 [复杂度分析](./complexity) 与 [I/O 优化](./io)，建立时空权衡意识。
2.  **空间换时间**：通过 [离散化](./discretization) 与 [排序](./sorting) 将杂乱的数据转化为有序结构。
3.  **算子化思考**：掌握 [前缀和与差分](./prefix-sum) 这一对线性算子，处理区间贡献。
4.  **决策优化**：学习 [二分/三分](./binary-search) 与 [双指针](./two-pointers)，在有序空间中快速定位。
5.  **全局最优推导**：通过 [贪心](./greedy) 证明局部策略的正确性。

---

## 编者按 (Editor's Note)

> “算法不仅仅是代码，它是对问题结构的深刻洞察。”
>
> 在本章的学习中，请务必关注**系统化证明（如单调性、最优子结构）**与**时空收敛分析**。每一个看似简单的原语，在组合应用时都能爆发巨大的威力。

<div class="solknow-mt-8 solknow-p-4 solknow-bg-gray-soft solknow-round solknow-border solknow-dashed solknow-border-gray">
  <p class="solknow-text-xs solknow-muted solknow-mb-0 solknow-italic solknow-center">
    本板块由 SolKnow 团队维护，更新于 2026-03-14。对标工业级算法竞赛教材规范。
  </p>
</div>

