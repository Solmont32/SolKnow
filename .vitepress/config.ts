import { defineConfig } from 'vitepress';
import { sidebar } from './sidebar';

export default defineConfig({
  lang: 'zh-CN',
  title: 'SolKnow（知岛）',
  description: '计算机与数学交叉领域的集成式零基础学习系统',
  base: '/SolKnow/',

  // 站点栏目在仓库根目录下，因此 markdown 直接保留在 docs/ 与 blog/，
  // 这样 /docs/xxx 与 /blog/xxx 路由与迁移前的 Docusaurus 站点保持一致。
  srcExclude: [
    'ADVICES.md',
    'Auto_Run.md',
    'AUTOMATION_LOG.md',
    'ERROR_LOG.md',
    'GEMINI.md',
    'Model_Change.md',
    'OPTIMIZATION_REPORT.md',
    'PROJECT_ANALYSIS.md',
    'PROJECT_STRUCTURE.md',
    'README.md',
    'TASKS.md',
    'src/**',
  ],

  // 与迁移前 Docusaurus 的 onBrokenLinks: 'warn' 行为保持一致
  ignoreDeadLinks: true,

  lastUpdated: true,

  head: [
    ['link', { rel: 'icon', href: '/SolKnow/img/favicon.ico' }],
    ['meta', { name: 'theme-color', content: '#2563eb' }],
  ],

  markdown: {
    math: true,
    container: {
      tipLabel: '提示',
      warningLabel: '警告',
      dangerLabel: '危险',
      infoLabel: '信息',
      detailsLabel: '详细信息',
    },
  },

  themeConfig: {
    logo: '/img/logo.svg',

    nav: [
      {
        text: '知识库',
        items: [
          { text: '算法竞赛', link: '/docs/intro' },
          { text: '系统数学', link: '/docs/academic-math/index' },
          { text: '计算机科学', link: '/docs/cs/index' },
          { text: '人工智能', link: '/docs/ai/index' },
          { text: '信息安全', link: '/docs/infosec/index' },
          { text: '量化交易', link: '/docs/quant/index' },
          { text: '金融', link: '/docs/finance/index' },
        ],
      },
      { text: '资源导航', link: '/docs/resources/index' },
      { text: '博客', link: '/blog/' },
      { text: '视频', link: '/videos' },
    ],

    sidebar,

    outline: { level: [2, 3], label: '本页目录' },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档',
          },
          modal: {
            noResultsText: '无法找到相关结果',
            resetButtonTitle: '清除查询条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },

    socialLinks: [{ icon: 'github', link: 'https://github.com/Solmont32/SolKnow' }],

    editLink: {
      pattern: 'https://github.com/Solmont32/SolKnow/edit/main/:path',
      text: '在 GitHub 上编辑此页',
    },

    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: { text: '最后更新于' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',

    footer: {
      message: '致力于让每一个复杂的知识点都变得 <b>清晰、直观、易懂</b>。',
      copyright: `Copyright © ${new Date().getFullYear()} SolKnow（知岛）. Built with VitePress & Passion.`,
    },
  },
});
