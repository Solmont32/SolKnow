import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import BilibiliEmbed from './components/BilibiliEmbed.vue';
import CodeCollapse from './components/CodeCollapse.vue';
import ComplexityAnalysis from './components/ComplexityAnalysis.vue';
import EpsilonDeltaVisualizer from './components/EpsilonDeltaVisualizer.vue';
import KnowledgeCard from './components/KnowledgeCard.vue';
import HomePage from './components/HomePage.vue';
import VideosPage from './components/VideosPage.vue';
import { icons } from './components/icons';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // 文档中直接使用 <KnowledgeCard /> 等标签，无需在每个文件里写 import
    app.component('KnowledgeCard', KnowledgeCard);
    app.component('CodeCollapse', CodeCollapse);
    app.component('ComplexityAnalysis', ComplexityAnalysis);
    app.component('BilibiliEmbed', BilibiliEmbed);
    app.component('EpsilonDeltaVisualizer', EpsilonDeltaVisualizer);
    app.component('HomePage', HomePage);
    app.component('VideosPage', VideosPage);

    // 正文内联使用的 lucide 图标（原 Docusaurus 由各文件 import 提供）
    for (const [name, component] of Object.entries(icons)) {
      app.component(name, component);
    }
  },
} satisfies Theme;
