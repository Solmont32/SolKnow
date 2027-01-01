---
name: solknow-deploy-verify
description: SolKnow 内容修改后的发布与部署验证流程。修改内容后执行 gcp 提交推送，然后通过 QQ 邮箱查看 GitHub 部署结果邮件判断成败。Use when the user asks to publish, deploy, push changes, or verify deployment status of SolKnow. Do NOT run local npm build to validate.
---

# SolKnow 部署验证流程

本仓库推送到 `main` 即自动触发 GitHub Actions 构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`）。**验证部署成败的唯一方式是 QQ 邮箱通知，不要在本地跑 npm 构建。**

## 流程（严格按序执行）

### 1. 修改内容

按需求修改 `docs/`、`.vitepress/` 等文件。新增文档时同步更新：

- `.vitepress/sidebar.ts`（对应分组加 `{ text, link }` 条目）
- 对应板块 `index.md` 导览页
- `README.md` / `PROJECT_STRUCTURE.md` 中的篇数统计

若改动过 `package.json` 依赖，必须先确认 `package-lock.json` 已同步（历史上两次部署失败均因 lock 文件未同步，`npm ci` 在 CI 直接报 EUSAGE）。

### 2. gcp（git commit & push）

```bash
git add -A
git commit -m "<type>(<scope>): <描述>"   # 约定式提交，中文描述
git push origin main
```

### 3. 查看 QQ 邮箱验证部署结果

- GitHub **只在部署失败时**向 QQ 邮箱（wjh.yun@qq.com）发送邮件，标题形如：
  `[Solmont32/SolKnow] Run failed: Deploy to GitHub Pages - main (<commit 短哈希>)`
- 推送后等待约 **5 分钟**（CI 正常耗时 3~5 分钟），再用浏览器打开 QQ 邮箱收件箱检查
- **5 分钟内没有收到失败邮件 → 部署成功**，无需其他验证
- 收到失败邮件 → 打开邮件可看到失败的 job 与耗时；需要详细日志时用：

```bash
gh run list --repo Solmont32/SolKnow --limit 5        # 找到失败的 run id
gh run view <run-id> --repo Solmont32/SolKnow --log-failed
```

## 禁止事项

- **禁止本地 `npm run build` / `npm run dev` 验证改动**：本机 Windows 构建环境存在问题（`.temp/plugin-vue_export-helper` 模块缺失，稳定复现），本地构建失败不代表代码有问题；CI 构建成功是唯一标准。
- 不要因为本地构建失败而阻塞提交——按邮箱流程验证即可。

## 已知失败模式速查

| 邮件中的失败特征 | 根因 | 修复 |
|---|---|---|
| build 秒级失败（16~26s） | `npm ci` EUSAGE：package.json 与 lock 文件不同步 | 本地重新生成 lock 文件后再提交 |
| build 数分钟失败 | Markdown 死链 / 未注册组件或图标 | 按失败日志定位文件修复 |
| deploy job 失败 | Pages 配置或权限问题 | 查看 workflow 日志 |
