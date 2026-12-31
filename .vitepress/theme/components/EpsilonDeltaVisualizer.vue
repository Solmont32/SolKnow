<script setup lang="ts">
import { computed, ref } from 'vue';
import { Activity, Zap } from 'lucide-vue-next';
import { useReveal } from '../composables/useReveal';

/**
 * 交互式 ε-δ 定义演示：f(x) = x²，目标点 x₀ = 2，L = 4
 */
const x0 = 2;
const L = 4;

const width = 400;
const height = 300;
const padding = 40;

const epsilon = ref(0.5);

/** 计算对应的 δ（取最小值以保证落在范围内） */
const delta = computed(() => {
  const leftX = Math.sqrt(Math.max(0, L - epsilon.value));
  const rightX = Math.sqrt(L + epsilon.value);
  return Math.min(x0 - leftX, rightX - x0);
});

const xScale = (x: number) => padding + (x / 4) * (width - 2 * padding);
const yScale = (y: number) => height - padding - (y / 8) * (height - 2 * padding);

const curvePath = (() => {
  let path = `M ${xScale(0)} ${yScale(0)}`;
  for (let x = 0.1; x <= 3.5; x += 0.1) {
    path += ` L ${xScale(x)} ${yScale(x * x)}`;
  }
  return path;
})();

const { el, revealed } = useReveal();
</script>

<template>
  <div ref="el" class="epsilon-delta" :class="{ 'is-revealed': revealed }">
    <div class="epsilon-delta__head">
      <span class="epsilon-delta__badge">
        <Activity :size="24" />
      </span>
      <div>
        <h3 class="epsilon-delta__title">交互式 $\epsilon-\delta$ 实验室</h3>
        <p class="epsilon-delta__subtitle">
          可视化理解极限的严密定义：$\forall \epsilon &gt; 0, \exists \delta &gt; 0 \dots$
        </p>
      </div>
    </div>

    <div class="epsilon-delta__grid">
      <div class="epsilon-delta__chart">
        <svg :width="'100%'" :height="height" :viewBox="`0 0 ${width} ${height}`">
          <line
            :x1="padding"
            :y1="height - padding"
            :x2="width - 10"
            :y2="height - padding"
            stroke="var(--vp-c-text-3)"
            stroke-width="1.5"
          />
          <line
            :x1="padding"
            :y1="height - padding"
            :x2="padding"
            :y2="10"
            stroke="var(--vp-c-text-3)"
            stroke-width="1.5"
          />

          <!-- ε 区域（Y 轴） -->
          <rect
            :y="yScale(L + epsilon)"
            :height="yScale(L - epsilon) - yScale(L + epsilon)"
            :x="padding"
            :width="width - 2 * padding"
            fill="rgba(59, 130, 246, 0.15)"
          />
          <line
            :y1="yScale(L + epsilon)"
            :y2="yScale(L + epsilon)"
            :x1="padding - 5"
            :x2="width - padding"
            stroke="#3b82f6"
            stroke-dasharray="4"
            stroke-width="2"
          />
          <line
            :y1="yScale(L - epsilon)"
            :y2="yScale(L - epsilon)"
            :x1="padding - 5"
            :x2="width - padding"
            stroke="#3b82f6"
            stroke-dasharray="4"
            stroke-width="2"
          />

          <!-- δ 区域（X 轴） -->
          <rect
            :x="xScale(x0 - delta)"
            :width="xScale(x0 + delta) - xScale(x0 - delta)"
            :y="10"
            :height="height - 2 * padding"
            fill="rgba(139, 92, 246, 0.15)"
          />
          <line
            :x1="xScale(x0 - delta)"
            :x2="xScale(x0 - delta)"
            :y1="height - padding + 5"
            :y2="10"
            stroke="#8b5cf6"
            stroke-dasharray="4"
            stroke-width="2"
          />
          <line
            :x1="xScale(x0 + delta)"
            :x2="xScale(x0 + delta)"
            :y1="height - padding + 5"
            :y2="10"
            stroke="#8b5cf6"
            stroke-dasharray="4"
            stroke-width="2"
          />

          <!-- 函数曲线 -->
          <path :d="curvePath" fill="none" stroke="var(--vp-c-brand-1)" stroke-width="3" />

          <!-- 目标点 -->
          <circle :cx="xScale(x0)" :cy="yScale(L)" r="5" fill="#ef4444" />

          <text
            :x="padding - 35"
            :y="yScale(L)"
            fill="var(--vp-c-text-2)"
            font-size="12"
            font-weight="700"
            dominant-baseline="middle"
          >
            L=4
          </text>
          <text
            :x="xScale(x0)"
            :y="height - padding + 25"
            fill="var(--vp-c-text-2)"
            font-size="12"
            font-weight="700"
            text-anchor="middle"
          >
            x₀=2
          </text>
        </svg>
      </div>

      <div class="epsilon-delta__panel">
        <div class="epsilon-delta__slider-box">
          <div class="epsilon-delta__row">
            <span style="color: #3b82f6">误差阈值 ε (Epsilon)</span>
            <span class="epsilon-delta__mono" style="color: #3b82f6">{{ epsilon.toFixed(3) }}</span>
          </div>
          <input v-model.number="epsilon" type="range" min="0.05" max="1.5" step="0.01" />
        </div>

        <div class="epsilon-delta__delta-box">
          <div class="epsilon-delta__row">
            <span style="color: #8b5cf6">控制精度 δ (Delta)</span>
            <span class="epsilon-delta__mono" style="color: #8b5cf6">{{ delta.toFixed(3) }}</span>
          </div>
          <div class="epsilon-delta__delta-text">
            当误差范围为 {{ epsilon.toFixed(2) }} 时，<br />
            只需保证 $|x - 2| &lt; {{ delta.toFixed(3) }}$
          </div>
        </div>

        <div class="epsilon-delta__guide">
          <div class="epsilon-delta__guide-title">
            <Zap :size="16" />
            <span>交互指南</span>
          </div>
          <p>
            拖动滑块减小 ε，观察左侧紫色区域（δ）如何自动收缩。这直观展示了“δ 随 ε 而变”的本质。
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.epsilon-delta {
  margin: 2.5rem 0;
  padding: 2rem;
  border-radius: 24px;
  background-color: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
  color: var(--vp-c-text-1);
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.5s ease-out,
    transform 0.5s ease-out;
}

.epsilon-delta.is-revealed {
  opacity: 1;
  transform: translateY(0);
}

.dark .epsilon-delta {
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.epsilon-delta__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 2rem;
}

.epsilon-delta__badge {
  display: flex;
  padding: 10px;
  border-radius: 12px;
  background: rgba(37, 99, 235, 0.1);
  color: var(--vp-c-brand-1);
}

.epsilon-delta__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  border: none;
  padding: 0;
}

.epsilon-delta__subtitle {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.6;
}

.epsilon-delta__grid {
  display: grid;
  grid-template-columns: 1fr 300px;
  gap: 2rem;
}

@media (max-width: 768px) {
  .epsilon-delta__grid {
    grid-template-columns: 1fr;
  }
}

.epsilon-delta__chart {
  background: var(--vp-c-bg-soft);
  border-radius: 20px;
  padding: 15px;
  position: relative;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
}

.epsilon-delta__panel {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.epsilon-delta__slider-box {
  background: rgba(59, 130, 246, 0.05);
  padding: 1.25rem;
  border-radius: 16px;
  border: 1px solid rgba(59, 130, 246, 0.1);
}

.epsilon-delta__delta-box {
  background: rgba(139, 92, 246, 0.05);
  padding: 1.25rem;
  border-radius: 16px;
  border: 1px solid rgba(139, 92, 246, 0.1);
}

.epsilon-delta__row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
  font-weight: 700;
}

.epsilon-delta__mono {
  font-family: monospace;
  font-weight: 800;
}

.epsilon-delta__slider-box input {
  width: 100%;
  cursor: pointer;
}

.epsilon-delta__delta-text {
  font-size: 0.8rem;
  opacity: 0.8;
  line-height: 1.5;
}

.epsilon-delta__guide {
  padding: 1.25rem;
  border-radius: 16px;
  border: 1px dashed var(--vp-c-divider);
  font-size: 0.85rem;
  background-color: var(--vp-c-bg-soft);
}

.epsilon-delta__guide-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 0.6rem;
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

.epsilon-delta__guide p {
  margin: 0;
  opacity: 0.7;
  line-height: 1.6;
}
</style>
