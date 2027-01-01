// 让 TypeScript 认识 .vue 单文件组件（仅用于编辑器类型提示，不参与 VitePress 构建）
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent;
  export default component;
}
