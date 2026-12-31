<script setup lang="ts">
import { ref } from 'vue';
import { ChevronDown, ChevronRight, Terminal } from 'lucide-vue-next';

const props = withDefaults(
  defineProps<{
    title?: string;
    language?: string;
    defaultOpen?: boolean;
  }>(),
  {
    title: '查看代码实现',
    language: 'cpp',
    defaultOpen: false,
  },
);

const isOpen = ref(props.defaultOpen);
</script>

<template>
  <div class="code-collapse">
    <button class="code-collapse__head" type="button" @click="isOpen = !isOpen">
      <span class="code-collapse__left">
        <component :is="isOpen ? ChevronDown : ChevronRight" :size="18" class="code-collapse__chevron" />
        <span class="code-collapse__title">
          <Terminal :size="16" class="code-collapse__icon" />
          <span>{{ title }}</span>
        </span>
      </span>
      <span class="code-collapse__lang">{{ language }}</span>
    </button>

    <div class="code-collapse__body" :class="{ 'is-open': isOpen }">
      <div class="code-collapse__body-inner">
        <div class="code-collapse__content">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.code-collapse {
  margin: 1.5rem 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  background-color: var(--vp-c-bg);
  box-shadow:
    0 4px 6px -1px rgba(0, 0, 0, 0.1),
    0 2px 4px -1px rgba(0, 0, 0, 0.06);
}

.code-collapse__head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  background-color: var(--vp-c-bg-soft);
  border: none;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.code-collapse__head:hover {
  background-color: var(--vp-c-bg-alt);
}

.code-collapse__left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.code-collapse__chevron {
  color: var(--vp-c-brand-1);
  flex-shrink: 0;
}

.code-collapse__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 0.9rem;
  color: var(--vp-c-text-1);
}

.code-collapse__icon {
  color: var(--vp-c-brand-1);
}

.code-collapse__lang {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--vp-c-text-3);
  text-transform: uppercase;
  background-color: var(--vp-c-bg-alt);
  padding: 2px 8px;
  border-radius: 4px;
}

.code-collapse__body {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 0.3s ease-in-out,
    opacity 0.3s ease-in-out;
}

.code-collapse__body.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.code-collapse__body-inner {
  overflow: hidden;
}

.code-collapse__content {
  padding: 0.5rem;
}

.code-collapse__content :deep(div[class*='language-']) {
  margin: 0;
}
</style>
