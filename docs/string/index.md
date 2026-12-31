---
title: 字符串算法 (String Algorithms)
---


# 字符串算法：从匹配到结构

字符串是计算机科学中最基本的数据类型之一。在算法竞赛与工程应用中，高效处理字符串的匹配、回文性质、子串分布以及复杂结构提取是核心能力。本章节将从最基础的模式匹配出发，逐步深入到自动机理论、周期性边界分析与后缀结构。

## 核心知识板块

<div class="solknow-grid solknow-gap-4 solknow-mt-6">
  <div class="solknow-card solknow-border solknow-border-blue solknow-p-4 solknow-round solknow-bg-blue-soft">
    <div class="solknow-flex solknow-items-center solknow-gap-2 solknow-mb solknow-blue solknow-strong">
      <Zap size="20" />
      <span>单模式匹配与周期理论</span>
    </div>
    <p class="solknow-text-sm solknow-muted">从 $O(nm)$ 的暴力匹配到 $O(n)$ 的 KMP 算法，深入理解前缀函数、势能分析以及 **Weak Periodicity Lemma**。</p>
    <div class="solknow-mt">
      <a href="/docs/string/kmp" class="solknow-blue solknow-hover-underline solknow-text-sm solknow-medium">进入 KMP 专题 →</a>
    </div>
  </div>

  <div class="solknow-card solknow-border solknow-border-purple solknow-p-4 solknow-round solknow-bg-purple-soft">
    <div class="solknow-flex solknow-items-center solknow-gap-2 solknow-mb solknow-purple solknow-strong">
      <Repeat size="20" />
      <span>回文性质分析</span>
    </div>
    <p class="solknow-text-sm solknow-muted">利用回文串的对称性，Manacher 算法可以在线性时间内提取所有最长回文子串，掌握回文半径与对称中心的关系。</p>
    <div class="solknow-mt">
      <a href="/docs/string/manacher" class="solknow-purple solknow-hover-underline solknow-text-sm solknow-medium">进入 Manacher 专题 →</a>
    </div>
  </div>

  <div class="solknow-card solknow-border solknow-border-amber solknow-p-4 solknow-round solknow-bg-amber-soft">
    <div class="solknow-flex solknow-items-center solknow-gap-2 solknow-mb solknow-amber solknow-strong">
      <Hash size="20" />
      <span>哈希与随机化分析</span>
    </div>
    <p class="solknow-text-sm solknow-muted">字符串哈希是 $O(1)$ 判定子串相等的利器，理解生日悖论下的碰撞概率评估与双哈希防御策略。</p>
    <div class="solknow-mt">
      <a href="/docs/string/hashing" class="solknow-amber solknow-hover-underline solknow-text-sm solknow-medium">进入哈希专题 →</a>
    </div>
  </div>

  <div class="solknow-card solknow-border solknow-border-red solknow-p-4 solknow-round solknow-bg-red-soft">
    <div class="solknow-flex solknow-items-center solknow-gap-2 solknow-mb solknow-red solknow-strong">
      <GitBranch size="20" />
      <span>多模式匹配自动机</span>
    </div>
    <p class="solknow-text-sm solknow-muted">AC 自动机将 Trie 树与 KMP 思想结合，构建出处理多模式匹配的高效 DFA，掌握 Fail 树拓扑优化。</p>
    <div class="solknow-mt">
      <a href="/docs/string/ac-automaton" class="solknow-red solknow-hover-underline solknow-text-sm solknow-medium">进入 AC 自动机专题 →</a>
    </div>
  </div>
</div>

<div class="solknow-mt-8 solknow-card solknow-border solknow-border-emerald solknow-p-6 solknow-round solknow-bg-emerald-soft">
  <div class="solknow-flex solknow-items-center solknow-gap-2 solknow-mb-4 solknow-emerald solknow-strong solknow-text-lg">
    <Layers size="24" />
    <span>后缀结构：子串性质的终极武器</span>
  </div>
  <p class="solknow-muted solknow-leading solknow-mb-4">
    后缀自动机 (SAM) 与后缀数组 (SA) 是处理字符串子串性质的巅峰。它们能够在线性或线性对数时间内完成子串统计、最长公共子串、不同子串个数等复杂任务，深度掌握 **Endpos 等价类** 与 **Parent Tree** 理论。
  </p>
  <a href="/docs/string/suffix-structure" class="solknow-inline-flex solknow-items-center solknow-justify-center solknow-px-4 solknow-py-2 solknow-bg-emerald-solid solknow-text-white solknow-round solknow-transition">
    探索后缀结构
  </a>
</div>

---

## 理论深度与边界分析

本板块不仅关注算法实现，更强调其背后的数学逻辑：

- **状态转移一致性**：形式化证明自动机在输入字符后的状态唯一性与正确性。
- **复杂度势能证明**：利用势函数分析保证算法在最坏情况下的均摊线性时间。
- **周期性边界**：探讨 Fine-Wilf 定理在字符串重叠部分的应用，分析 Border 与 Period 的对偶性。

