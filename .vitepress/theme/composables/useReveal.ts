import { onMounted, onUnmounted, ref } from 'vue';

/**
 * 滚动进入视口时触发一次性的淡入上移动画。
 * 对应原 Docusaurus 版本 framer-motion 的 whileInView 行为。
 */
export function useReveal() {
  const el = ref<HTMLElement | null>(null);
  const revealed = ref(false);
  let observer: IntersectionObserver | undefined;

  onMounted(() => {
    if (!el.value || typeof IntersectionObserver === 'undefined') {
      revealed.value = true;
      return;
    }
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          revealed.value = true;
          observer?.disconnect();
        }
      },
      { rootMargin: '0px 0px -60px 0px' },
    );
    observer.observe(el.value);
  });

  onUnmounted(() => observer?.disconnect());

  return { el, revealed };
}
