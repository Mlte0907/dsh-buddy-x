# dsh-buddy-x (BuddyX)

自研 DeepSeek Harness（DSH）WorkBuddy & WorkBuddy AI 双域监控与直连供应商插件，原生适配 DSH `0.3.x / 0.4.x`。

## 特性

- **双独立模型供应商（严格防串号）**：
  - **`WorkBuddy`（国内版 `workbuddy`）**：内置 21 个最新主力模型，自动合并本机 `~/.workbuddy/product-snapshots/` 快照。
  - **`WorkBuddy AI`（国际版 `workbuddy-ai`）**：内置 34 个主力模型（GPT-6/5.6、Gemini-4/3.8、Grok-4.7、Qwen4-Max、Kimi-K3.2-Flash 等），登录国际版账号后自动在线拉取 `/v3/config` 热更新。
- **官方积分消耗倍率与去重命名**：模型名自动附带 `· x0.xx` 倍率并区分免费 / 付费 / SG 版本（如 `Hy4 flash (免费) · x0.00`、`DeepSeek-V4.1-Flash (免费) · x0.00`、`Kimi-K3.2-Flash (免费) · x0.00`）。
- **完整多模态识图（含 `read_image` 工具返回图片）**：适配 DSH `0.3.x` `maxImageBytes` 协议，支持 `role: 'tool'` / `tool-result` 图片块透传与 `~/.dsh/attachments/v1/objects` 本地只读兜底。
- **完整渠道校验对齐与 Refresh 单飞锁**：补齐官方会话/设备/归属头消除 `400 / 11128`；支持按账号分桶的 Refresh Singleflight，防止并发刷新触发 `12153` 吊销。
- **多账号总池与智能选号**：支持「轮询 / 余量优先 / 单账号」切换、自动跳过失效与 429/11140 冷却账号、账号改名、删除、图形化双域登录（无需安装国际版 App）。
- **直连消耗账本与趋势图**：自动记录今日已消耗积分与近 12h 消耗趋势柱状图（设置面板 + 输入框悬浮窗均可见）。
- **每日自动签到 & 手动立即签到**：国内版与国际版（5.12.5+）均可签到，逐账号状态汇总，定时器托管于 `ctx.effect()` 热重载安全清理。
- **Capability-first 兼容自检**：按实际宿主 API 能力探测，不再硬编码 DSH 版本白名单误报红灯。
- **干净的客户端 UI**：CSS Modules 局部隔离，绝不劫持宿主原生模型选择器样式。
- **平滑只读迁移**：默认配置目录 `~/.config/dsh-buddy-x/`，首次启动自动从 `~/.config/dsh-workbuddy-credits/` 只读导入现有账号与偏好。

## 安装

```bash
dsh plugin add dsh-buddy-x
```

或从 GitHub / GitLab 安装：

```bash
dsh plugin add github:Mlte0907/dsh-buddy-x
```

## 命令行登录

```bash
# 国内版
node lib/cli/login.js 账号备注名

# 国际版
node lib/cli/login.js --global 账号备注名
```

## 开发与验证

```bash
npm install --cache /tmp/npm-cache-buddy-x --no-bin-links --legacy-peer-deps
npm run verify
```

## License

MIT
