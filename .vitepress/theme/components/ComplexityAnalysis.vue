<script setup lang="ts">
import { computed, ref } from 'vue';
import { TrendingUp } from 'lucide-vue-next';

const complexities = [
  { label: 'O(1)', color: '#10b981', fn: () => 1, desc: '常数级' },
  { label: 'O(log n)', color: '#3b82f6', fn: (n: number) => Math.log2(n), desc: '对数级' },
  { label: 'O(n)', color: '#8b5cf6', fn: (n: number) => n, desc: '线性级' },
  {
    label: 'O(n log n)',
    color: '#f59e0b',
    fn: (n: number) => n * Math.log2(n),
    desc: '线性对数级',
  },
  { label: 'O(n²)', color: '#ef4444', fn: (n: number) => n * n, desc: '平方级' },
];

const width = 400;
const height = 300;
const padding = 40;

const n = ref(10);

/** 限制 y 轴最大值以便观察 */
function safeYScale(val: number) {
  const y = height - padding - (val / (n.value * n.value * 1.2)) * (height - 2 * padding);
  return Math.max(padding, y);
}

const gridLines = [0, 25, 50, 75, 100].map((tick) => height - padding - (tick / 100) * (height - 2 * padding));

const curves = computed(() =>
  complexities.map((comp) => {
    let path = '';
    for (let i = 1; i <= n.value; i++) {
      const x = padding + (i / n.value) * (width - 2 * padding);
      const y = safeYScale(comp.fn(i));
      path += (i === 1 ? 'M' : 'L') + ` ${x} ${y}`;
    }
    return { ...comp, path, value: Math.round(comp.fn(n.value)) };
  }),
);
</script>

<template>
  <div class="complexity-analysis">
    <div class="complexity-analysis__head">
      <span class="complexity-analysis__badge">
        <TrendingUp :size="24" />
      </span>
      <div>
        <h3 class="complexity-analysis__title">算法复杂度比较</h3>
        <p class="complexity-analysis__subtitle">
          观察输入规模 $n$ 增加时，不同复杂度的增长趋势
        </p>
      </div>
    </div>

    <div class="complexity-analysis__grid">
      <div class="complexity-analysis__chart">
        <svg :width="'100%'" :height="height" :viewBox="`0 0 ${width} ${height}`">
          <line
            v-for="(y, idx) in gridLines"
            :key="idx"
            :x1="padding"
            :y1="y"
            :x2="width - padding"
            :y2="y"
            stroke="var(--vp-c-divider)"
            stroke-dasharray="2"
          />
          <path
            v-for="comp in curves"
            :key="comp.label"
            :d="comp.path"
            fill="none"
            :stroke="comp.color"
            stroke-width="3"
            stroke-linecap="round"
          />
          <line
            :x1="padding"
            :y1="height - padding"
            :x2="width - padding"
            :y2="height - padding"
            stroke="var(--vp-c-text-3)"
            stroke-width="2"
          />
          <line
            :x1="padding"
            :y1="height - padding"
            :x2="padding"
            :y2="padding"
            stroke="var(--vp-c-text-3)"
            stroke-width="2"
          />
        </svg>
      </div>

      <div class="complexity-analysis__panel">
        <div class="complexity-analysis__slider">
          <div class="complexity-analysis__slider-head">
            <span>规模 $n$:</span>
            <span class="complexity-analysis__slider-value">{{ n }}</span>
          </div>
          <input v-model.number="n" type="range" min="5" max="100" />
        </div>

        <div class="complexity-analysis__legend">
          <div
            v-for="comp in curves"
            :key="comp.label"
            class="complexity-analysis__legend-item"
            :style="{ borderLeftColor: comp.color }"
          >
            <div>
              <div class="complexity-analysis__legend-label">{{ comp.label }}</div>
              <div class="complexity-analysis__legend-desc">{{ comp.desc }}</div>
            </div>
            <div class="complexity-analysis__legend-value" :style="{ color: comp.color }">
              {{ comp.value }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.complexity-analysis {
  margin: 2rem 0;
  padding: 2rem;
  border-radius: 24px;
  background-color: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
}

.dark .complexity-analysis {
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.complexity-analysis__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 2rem;
}

.complexity-analysis__badge {
  display: flex;
  padding: 10px;
  border-radius: 12px;
  background: rgba(245, 158, 11, 0.1);
  color: #f59e0b;
}

.complexity-analysis__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  border: none;
  padding: 0;
}

.complexity-analysis__subtitle {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.6;
}

.complexity-analysis__grid {
  display: grid;
  grid-template-columns: 1fr 250px;
  gap: 2rem;
}

@media (max-width: 768px) {
  .complexity-analysis__grid {
    grid-template-columns: 1fr;
  }
}

.complexity-analysis__chart {
  background: var(--vp-c-bg-soft);
  border-radius: 20px;
  padding: 15px;
  border: 1px solid var(--vp-c-divider);
}

.complexity-analysis__panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.complexity-analysis__slider {
  margin-bottom: 1rem;
}

.complexity-analysis__slider-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 0.9rem;
  font-weight: 700;
}

.complexity-analysis__slider-value {
  font-weight: 800;
  color: var(--vp-c-brand-1);
}

.complexity-analysis__slider input {
  width: 100%;
}

.complexity-analysis__legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.complexity-analysis__legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border-left: 4px solid transparent;
}

.complexity-analysis__legend-label {
  font-size: 0.85rem;
  font-weight: 700;
}

.complexity-analysis__legend-desc {
  font-size: 0.7rem;
  opacity: 0.6;
}

.complexity-analysis__legend-value {
  margin-left: auto;
  font-size: 0.8rem;
  font-weight: 800;
}
</style>
