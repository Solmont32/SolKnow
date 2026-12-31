<script setup lang="ts">
import { withBase } from 'vitepress';
import { onMounted, ref } from 'vue';
import {
  ArrowRight,
  Brain,
  ChevronRight,
  Code2,
  Compass,
  ExternalLink,
  GraduationCap,
  Infinity as InfinityIcon,
  Landmark,
  Monitor,
  ShieldCheck,
  TrendingUp,
  Youtube,
} from 'lucide-vue-next';
import { useReveal } from '../composables/useReveal';

const features = [
  {
    title: '算法竞赛知识库',
    Icon: Code2,
    description:
      '涵盖基础算法、数据结构、图论、动态规划等核心考点，包含详细的 C++ 代码模板与原理解析。',
    link: '/docs/intro',
    linkText: '查阅算法笔记',
    color: '#3b82f6',
  },
  {
    title: '系统化数学知识',
    Icon: InfinityIcon,
    description: '从 K-12 基础教育到大学数学分析、高等代数与离散数学，建立坚实的数学底座。',
    link: '/docs/academic-math/index',
    linkText: '探索数学世界',
    color: '#8b5cf6',
  },
  {
    title: '计算机科学知识库',
    Icon: Monitor,
    description:
      '从 Linux 操作系统、计算机网络到 C/C++ 与 Python 语言特性，构建完整的底层思维体系。',
    link: '/docs/cs/index',
    linkText: '深入底层原理',
    color: '#f59e0b',
  },
  {
    title: '人工智能知识库',
    Icon: Brain,
    description: '探索机器学习、深度学习与自然语言处理的前沿技术，构建通往智能时代的知识阶梯。',
    link: '/docs/ai/index',
    linkText: '开启智能之旅',
    color: '#06b6d4',
  },
  {
    title: '信息安全知识库',
    Icon: ShieldCheck,
    description: '涵盖 Web 安全、现代密码学与二进制攻防，培养严谨的安全思维与实战技能。',
    link: '/docs/infosec/index',
    linkText: '筑牢安全防线',
    color: '#6366f1',
  },
  {
    title: '量化交易知识库',
    Icon: TrendingUp,
    description: '从策略开发、回测系统到风险管理，涵盖股票、期货与加密货币的全栈量化投资体系。',
    link: '/docs/quant/index',
    linkText: '探索量化世界',
    color: '#22c55e',
  },
  {
    title: '金融知识库',
    Icon: Landmark,
    description: '涵盖公司金融、投资学、资产定价与财务报表分析，构建系统的金融理论框架。',
    link: '/docs/finance/index',
    linkText: '掌握金融原理',
    color: '#eab308',
  },
  {
    title: '视频讲解整合',
    Icon: Youtube,
    description:
      '觉得文字难以理解？每篇核心笔记均支持嵌入 B 站视频讲解，实现图文与视听的双重输入。',
    link: '/videos',
    linkText: '观看视频课程',
    color: '#ef4444',
  },
  {
    title: '资源导航与工具',
    Icon: Compass,
    description: '收录全球顶尖的算法竞赛平台、在线数学可视化工具及推荐书籍，让学习快人一步。',
    link: '/docs/resources/index',
    linkText: '发现优质资源',
    color: '#10b981',
  },
];

const roadmaps = [
  {
    title: '初学者路线 (Getting Started)',
    items: ['C++ 语法基础', '二分与排序', '简单 DP', '基础几何'],
    color: '#3b82f6',
  },
  {
    title: '进阶选拔 (Advanced)',
    items: ['树状数组与线段树', '最短路算法', '组合数学', '矩阵加速'],
    color: '#8b5cf6',
  },
  {
    title: '竞赛巅峰 (Expert)',
    items: ['网络流', '后缀自动机', '博弈论', '多项式全家桶'],
    color: '#ec4899',
  },
];

const { el, revealed } = useReveal();

// 在客户端挂载后再读取年份，避免服务端预渲染与客户端水合结果不一致
const year = ref('');
onMounted(() => {
  year.value = String(new Date().getFullYear());
});
</script>

<template>
  <div class="home-page">
    <header class="hero">
      <div class="hero-glow" />
      <div class="inner">
        <h1 class="hero-title">SolKnow（知岛）</h1>
        <p class="hero-subtitle">
          计算机与数学交叉领域的 <b>集成式零基础学习系统</b>。<br />
          致力于极致的现代审美与工业级规范，构建从零开始的硬核知识大厦。
        </p>
        <div class="hero-buttons">
          <a class="vp-button big" :href="withBase('/docs/intro')">
            开始学习 <ChevronRight :size="18" />
          </a>
          <a class="vp-button big alt" :href="withBase('/blog/')">
            阅读博客 <ExternalLink :size="18" />
          </a>
        </div>
      </div>
    </header>

    <section ref="el" class="features" :class="{ 'is-revealed': revealed }">
      <div class="inner">
        <h2 class="section-title">核心模块</h2>
        <div class="feature-grid">
          <div
            v-for="f in features"
            :key="f.title"
            class="feature-card"
            :style="{ '--accent': f.color }"
          >
            <div class="feature-icon" :style="{ '--accent': f.color }">
              <component :is="f.Icon" :size="32" />
            </div>
            <h3 class="feature-title">{{ f.title }}</h3>
            <p class="feature-desc">{{ f.description }}</p>
            <a class="feature-link" :href="withBase(f.link)" :style="{ color: f.color }">
              {{ f.linkText }} <ArrowRight :size="16" />
            </a>
          </div>
        </div>

        <div class="roadmap-section">
          <h2 class="section-title">推荐学习路径</h2>
          <div class="roadmap-grid">
            <div
              v-for="r in roadmaps"
              :key="r.title"
              class="roadmap-card"
              :style="{ '--accent-color': r.color }"
            >
              <div class="roadmap-header">
                <GraduationCap :size="24" :style="{ color: r.color }" />
                <h4 :style="{ color: r.color }">{{ r.title }}</h4>
              </div>
              <ul>
                <li v-for="item in r.items" :key="item">{{ item }}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>

    <footer class="home-footer">
      <p>致力于让每一个复杂的知识点都变得 <b>清晰、直观、易懂</b>。</p>
      <div class="footer-brand">SolKnow &copy; {{ year }}</div>
    </footer>
  </div>
</template>

<style scoped>
.home-page {
  --accent: var(--vp-c-brand-1);
}

.inner {
  max-width: 1152px;
  margin: 0 auto;
  padding: 0 24px;
}

/* Hero */
.hero {
  position: relative;
  overflow: hidden;
  padding: 8rem 0 6rem;
  text-align: center;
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
  animation: pulse-glow 10s ease-in-out infinite;
}

@keyframes pulse-glow {
  0%,
  100% {
    opacity: 0.5;
    transform: translateX(-50%) scale(1);
  }
  50% {
    opacity: 0.8;
    transform: translateX(-50%) scale(1.1);
  }
}

.hero-title {
  position: relative;
  margin: 0 0 1.5rem;
  font-size: 4.5rem;
  line-height: 1.1;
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
  margin: 0 auto 3.5rem;
  font-size: 1.5rem;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.hero-buttons {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  align-items: center;
  justify-content: center;
}

.vp-button {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  padding: 12px 28px;
  font-weight: 700;
  color: var(--vp-c-white);
  background: var(--vp-c-brand-1);
  border-radius: 12px;
  transition: transform 0.2s;
}
.vp-button:hover {
  transform: translateY(-2px);
}
.vp-button.alt {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

/* Features */
.features {
  padding: 6rem 0;
  background: var(--vp-c-bg);
}

.section-title {
  margin: 0 0 4rem;
  font-size: 2.8rem;
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.01em;
  text-align: center;
  border: none;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-bottom: 6rem;
}

.feature-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 2.5rem;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 24px;
  transition:
    transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
    box-shadow 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.feature-card:hover {
  transform: translateY(-8px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.12);
}

.feature-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 2rem;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border-radius: 16px;
}

.feature-title {
  margin: 0 0 1rem;
  font-size: 1.5rem;
  line-height: 1.35;
  font-weight: 800;
  border: none;
}

.feature-desc {
  flex-grow: 1;
  margin: 0 0 2rem;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.feature-link {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 0.95rem;
  font-weight: 700;
  transition: gap 0.2s;
}
.feature-link:hover {
  gap: 10px;
  text-decoration: none;
}

/* Roadmaps */
.roadmap-section {
  padding: 4rem 2rem;
  background: rgba(37, 99, 235, 0.03);
  border: 1px solid rgba(37, 99, 235, 0.1);
  border-radius: 32px;
}

.roadmap-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 2rem;
}

.roadmap-card {
  padding: 2rem;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 24px;
  transition: border-color 0.3s;
}
.roadmap-card:hover {
  border-color: var(--accent-color);
}

.roadmap-header {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 1.5rem;
}
.roadmap-header h4 {
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.3;
  font-weight: 800;
  border: none;
}

.roadmap-card ul {
  padding: 0;
  margin: 0;
  list-style: none;
}
.roadmap-card li {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 0;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--vp-c-text-2);
}
.roadmap-card li::before {
  width: 6px;
  height: 6px;
  content: '';
  background-color: var(--accent-color);
  border-radius: 50%;
  opacity: 0.6;
}

/* Footer */
.home-footer {
  padding: 5rem 24px;
  text-align: center;
  background: var(--vp-c-bg-alt);
  border-top: 1px solid var(--vp-c-divider);
}
.footer-brand {
  margin-top: 1.5rem;
  font-size: 0.9rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  opacity: 0.5;
}

/* Reveal animation */
.features {
  opacity: 0;
  transform: translateY(24px);
  transition:
    opacity 0.8s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.8s cubic-bezier(0.22, 1, 0.36, 1);
}
.features.is-revealed {
  opacity: 1;
  transform: none;
}

@media (max-width: 996px) {
  .hero {
    padding: 5rem 0 4rem;
  }
  .hero-title {
    font-size: 3rem;
  }
  .hero-subtitle {
    font-size: 1.2rem;
  }
  .roadmap-section {
    padding: 2rem 1.25rem;
  }
}
</style>
