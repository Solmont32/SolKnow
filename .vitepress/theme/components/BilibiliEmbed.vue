<script setup lang="ts">
import { computed } from 'vue';
import { Youtube } from 'lucide-vue-next';
import { useReveal } from '../composables/useReveal';

const props = withDefaults(
  defineProps<{
    bvid?: string;
    aid?: string;
    page?: number;
    t?: number;
    highQuality?: boolean;
    caption?: string;
  }>(),
  {
    bvid: undefined,
    aid: undefined,
    page: 1,
    t: 0,
    highQuality: true,
    caption: undefined,
  },
);

const src = computed(() => {
  const params = new URLSearchParams();
  if (props.bvid) params.set('bvid', props.bvid);
  if (props.aid) params.set('aid', props.aid);
  params.set('page', String(props.page));
  if (props.t > 0) params.set('t', String(props.t));
  if (props.highQuality) params.set('high_quality', '1');
  // 禁用自动播放以保证阅读体验
  params.set('autoplay', '0');
  return `https://player.bilibili.com/player.html?${params.toString()}`;
});

const { el, revealed } = useReveal();
</script>

<template>
  <div
    ref="el"
    class="bilibili-embed"
    :class="{ 'is-revealed': revealed }"
  >
    <div class="bilibili-embed__inner">
      <iframe
        :src="src"
        scrolling="no"
        frameborder="0"
        allowfullscreen
        loading="lazy"
        title="Bilibili Video Player"
      />
    </div>
    <div v-if="caption" class="bilibili-embed__caption">
      <Youtube :size="14" class="bilibili-embed__caption-icon" />
      <span>{{ caption }}</span>
    </div>
  </div>
</template>

<style scoped>
.bilibili-embed {
  margin: 2.5rem 0;
  opacity: 0;
  transform: scale(0.95);
  transition:
    opacity 0.5s ease-out,
    transform 0.5s ease-out;
}

.bilibili-embed.is-revealed {
  opacity: 1;
  transform: scale(1);
}

.bilibili-embed__inner {
  position: relative;
  width: 100%;
  padding-top: 56.25%;
  border-radius: 20px;
  overflow: hidden;
  background-color: var(--vp-c-bg-soft);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
  border: 1px solid var(--vp-c-divider);
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.dark .bilibili-embed__inner {
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
}

.bilibili-embed__inner:hover {
  transform: translateY(-4px);
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.15);
}

.bilibili-embed__inner iframe {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  border: 0;
}

.bilibili-embed__caption {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--vp-c-text-2);
  font-size: 0.85rem;
  font-style: italic;
}

.bilibili-embed__caption-icon {
  color: #ef4444;
}
</style>
