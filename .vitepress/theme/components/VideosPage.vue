<script setup lang="ts">
import { withBase } from 'vitepress';
import { ChevronRight, FileText, PlayCircle, Search, Video } from 'lucide-vue-next';
import BilibiliEmbed from './BilibiliEmbed.vue';
import { useReveal } from '../composables/useReveal';

type VideoItem = {
  title: string;
  description?: string;
  docPath: string;
  bvid: string;
  page?: number;
  category?: string;
};

const videos: VideoItem[] = [
  {
    title: 'map / set 常用技巧与坑点',
    description: '深度解析 STL 关联容器的底层逻辑与 O(logN) 操作的实战应用。',
    docPath: '/docs/ds/stl/map-set',
    bvid: 'BV1iRf2BMEV3',
    page: 1,
    category: '数据结构',
  },
  {
    title: '数据结构体系导览',
    description: '从线性结构到高级树形结构，建立完整的知识地图与学习顺序。',
    docPath: '/docs/ds/index',
    bvid: 'BV1pE41197be',
    page: 1,
    category: '数据结构',
  },
  {
    title: 'SolKnow 导学：如何高效使用本库',
    description: '从导航体系、全局搜索到图文视频配合的学习方法总览。',
    docPath: '/docs/intro',
    bvid: 'BV1u34y1i7Zp',
    page: 1,
    category: '导学',
  },
];

const { el, revealed } = useReveal();
</script>

<template>
  <div class="videos-page">
    <header class="hero">
      <div class="hero-glow" />
      <div class="inner">
        <div class="hero-tag">
          <Video :size="20" />
          <span>Video Lectures</span>
        </div>
        <h1 class="hero-title">视频讲解中心</h1>
        <p class="hero-subtitle">
          沉浸式<b>图文并茂</b>的学习体验。每一个复杂的知识点，都有对应的视听讲解。<br />
          整合 B 站优质视频资源，打造结构化的数字学习库。
        </p>
      </div>
    </header>

    <main ref="el" class="video-main" :class="{ 'is-revealed': revealed }">
      <div class="video-grid">
        <div v-for="item in videos" :key="item.title" class="video-col">
          <div class="video-card">
            <div class="video-card-head">
              <span class="badge">{{ item.category }}</span>
              <div class="video-meta">
                <PlayCircle :size="14" /> 视频解析
              </div>
            </div>

            <h3>{{ item.title }}</h3>
            <p class="video-desc">{{ item.description }}</p>

            <BilibiliEmbed :bvid="item.bvid" :page="item.page ?? 1" />

            <div class="video-actions">
              <a class="vp-button" :href="withBase(item.docPath)">
                <FileText :size="18" /> 查阅知识点
              </a>
              <a
                class="vp-button alt"
                :href="`https://www.bilibili.com/video/${item.bvid}`"
                target="_blank"
                rel="noreferrer"
              >
                <ChevronRight :size="18" />
              </a>
            </div>
          </div>
        </div>
      </div>

      <div v-if="videos.length === 0" class="video-empty">
        <Search :size="48" />
        <p>更多视频正在录制中，敬请期待...</p>
      </div>
    </main>
  </div>
</template>

<style scoped>
.inner {
  max-width: 1152px;
  margin: 0 auto;
  padding: 0 24px;
}

/* Hero */
.hero {
  position: relative;
  overflow: hidden;
  padding: 6rem 0 4rem;
  background: var(--vp-c-bg);
  border-bottom: 1px solid var(--vp-c-divider);
}

.hero-glow {
  position: absolute;
  top: -20%;
  left: 50%;
  width: 60%;
  height: 140%;
  transform: translateX(-50%);
  background: radial-gradient(
    circle at center,
    rgba(37, 99, 235, 0.08) 0%,
    rgba(37, 99, 235, 0.03) 40%,
    transparent 70%
  );
  filter: blur(80px);
  pointer-events: none;
}

.hero-tag {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 1rem;
  font-weight: 800;
  color: var(--vp-c-brand-1);
}
.hero-tag span {
  font-size: 0.9rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.hero-title {
  position: relative;
  margin: 0 0 1.5rem;
  font-size: 3.5rem;
  line-height: 1.15;
  font-weight: 900;
  letter-spacing: -0.02em;
  background: linear-gradient(135deg, var(--vp-c-brand-1) 0%, #0ea5e9 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

.hero-subtitle {
  position: relative;
  max-width: 800px;
  margin: 0 0 2rem;
  font-size: 1.25rem;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

/* Video grid */
.video-main {
  max-width: 1152px;
  margin: 0 auto;
  padding: 4rem 24px;
  opacity: 0;
  transform: translateY(24px);
  transition:
    opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}
.video-main.is-revealed {
  opacity: 1;
  transform: none;
}

.video-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 2rem;
}

.video-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 2rem;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 24px;
  transition:
    transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
    box-shadow 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.video-card:hover {
  transform: translateY(-8px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.12);
}

.video-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 1.5rem;
}

.badge {
  padding: 6px 12px;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  border-radius: 8px;
}

.video-meta {
  display: flex;
  gap: 4px;
  align-items: center;
  font-size: 0.85rem;
  color: var(--vp-c-text-3);
}

.video-card h3 {
  margin: 0 0 1rem;
  font-size: 1.5rem;
  line-height: 1.35;
  font-weight: 800;
  border: none;
}

.video-desc {
  margin: 0 0 1.5rem;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.video-actions {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}

.vp-button {
  display: inline-flex;
  flex: 1;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 10px 20px;
  font-weight: 700;
  color: var(--vp-c-white);
  background: var(--vp-c-brand-1);
  border-radius: 12px;
  transition: transform 0.2s;
}
.vp-button.alt {
  flex: 0 0 auto;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
}
.vp-button:hover {
  text-decoration: none;
  transform: translateY(-2px);
}

.video-empty {
  padding: 4rem 0;
  text-align: center;
  opacity: 0.5;
}
.video-empty p {
  margin-top: 1rem;
}

@media (max-width: 996px) {
  .hero {
    padding: 4rem 0 3rem;
  }
  .hero-title {
    font-size: 2.6rem;
  }
}
</style>
