<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lightbulb,
  Sigma,
  Terminal,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-vue-next';
import { useReveal } from '../composables/useReveal';

type CardType =
  | 'info'
  | 'warning'
  | 'success'
  | 'tip'
  | 'code'
  | 'contest'
  | 'danger'
  | 'error'
  | 'theorem'
  | 'formula'
  | 'complexity'
  | 'algorithm';

const config = {
  info: {
    icon: Info,
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.05)',
    border: 'rgba(59, 130, 246, 0.2)',
    label: '说明 (INFO)',
  },
  warning: {
    icon: AlertTriangle,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.05)',
    border: 'rgba(245, 158, 11, 0.2)',
    label: '注意 (CAUTION)',
  },
  success: {
    icon: CheckCircle2,
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.05)',
    border: 'rgba(16, 185, 129, 0.2)',
    label: '结论 (CONCLUSION)',
  },
  tip: {
    icon: Lightbulb,
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.05)',
    border: 'rgba(139, 92, 246, 0.2)',
    label: '技巧 (TIP)',
  },
  code: {
    icon: Terminal,
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.05)',
    border: 'rgba(100, 116, 139, 0.2)',
    label: '实现 (IMPLEMENTATION)',
  },
  contest: {
    icon: Trophy,
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.05)',
    border: 'rgba(236, 72, 153, 0.2)',
    label: '竞赛 (CONTEST)',
  },
  danger: {
    icon: AlertOctagon,
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.05)',
    border: 'rgba(239, 68, 68, 0.2)',
    label: '危险 (DANGER)',
  },
  error: {
    icon: XCircle,
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.05)',
    border: 'rgba(239, 68, 68, 0.2)',
    label: '错误 (ERROR)',
  },
  theorem: {
    icon: BookOpen,
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.05)',
    border: 'rgba(139, 92, 246, 0.2)',
    label: '定理 (THEOREM)',
  },
  formula: {
    icon: Sigma,
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.05)',
    border: 'rgba(6, 182, 212, 0.2)',
    label: '公式 (FORMULA)',
  },
  complexity: {
    icon: Activity,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.05)',
    border: 'rgba(245, 158, 11, 0.2)',
    label: '复杂度分析 (COMPLEXITY)',
  },
  algorithm: {
    icon: Zap,
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.05)',
    border: 'rgba(59, 130, 246, 0.2)',
    label: '算法流程 (ALGORITHM)',
  },
} satisfies Record<CardType, unknown>;

const props = withDefaults(
  defineProps<{
    type?: CardType;
    title?: string;
    collapsible?: boolean;
    defaultOpen?: boolean;
  }>(),
  {
    type: 'info',
    title: undefined,
    collapsible: false,
    defaultOpen: true,
  },
);

/** 文档中出现的未知 type 一律回退到 info，避免渲染中断 */
const cfg = computed(() => config[props.type as CardType] ?? config.info);
const isOpen = ref(props.defaultOpen);
const { el, revealed } = useReveal();
</script>

<template>
  <div
    ref="el"
    class="knowledge-card"
    :class="{ 'is-revealed': revealed, 'is-collapsible': collapsible }"
    :style="{
      '--kc-color': cfg.color,
      '--kc-bg': cfg.bg,
      '--kc-border': cfg.border,
    }"
    @click="collapsible && (isOpen = !isOpen)"
  >
    <span class="knowledge-card__bar" />

    <div class="knowledge-card__head" :class="{ 'is-collapsed': collapsible && !isOpen }">
      <span class="knowledge-card__title">
        <component :is="cfg.icon" :size="20" />
        <span>{{ title || cfg.label }}</span>
      </span>
      <component
        v-if="collapsible"
        :is="isOpen ? ChevronUp : ChevronDown"
        :size="20"
        class="knowledge-card__chevron"
      />
    </div>

    <div v-if="!collapsible" class="knowledge-card__content">
      <slot />
    </div>
    <div v-else class="knowledge-card__collapse" :class="{ 'is-open': isOpen }">
      <div class="knowledge-card__collapse-inner">
        <div class="knowledge-card__content">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.knowledge-card {
  position: relative;
  margin: 1.5rem 0;
  padding: 1.25rem 1.5rem;
  border-radius: 16px;
  overflow: hidden;
  background-color: var(--kc-bg);
  border: 1px solid var(--kc-border);
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.5s ease-out,
    transform 0.5s ease-out,
    box-shadow 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.knowledge-card.is-revealed {
  opacity: 1;
  transform: translateY(0);
}

.knowledge-card.is-collapsible {
  cursor: pointer;
}

.knowledge-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
}

.dark .knowledge-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.knowledge-card__bar {
  position: absolute;
  top: 0;
  left: 0;
  width: 4px;
  height: 100%;
  background-color: var(--kc-color);
}

.knowledge-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
  transition: margin 0.3s ease;
}

.knowledge-card__head.is-collapsed {
  margin-bottom: 0;
}

.knowledge-card__title {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--kc-color);
  font-weight: 800;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.knowledge-card__chevron {
  color: var(--kc-color);
  display: flex;
}

.knowledge-card__content {
  color: var(--vp-c-text-1);
  font-size: 0.95rem;
  line-height: 1.7;
}

.knowledge-card__content :deep(> :first-child) {
  margin-top: 0;
}

.knowledge-card__content :deep(> :last-child) {
  margin-bottom: 0;
}

.knowledge-card__collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 0.3s ease-in-out,
    opacity 0.3s ease-in-out;
}

.knowledge-card__collapse.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.knowledge-card__collapse-inner {
  overflow: hidden;
}
</style>
