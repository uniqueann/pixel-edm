# P9 SendGrid 接入交付清单

更新日期：2026-12-16。状态：SendGrid 完整对接与加固（对标 Resend PR #117～#120 验收标准）实施中；SendGrid 注册表仍保持 **`enabled=false`**，待隔离环境人工端到端验收通过后再开放。  
前提：DirectMail 与 Resend 生产可用；`amazon_ses` 仍保持 `enabled=false`；本轮严禁修改云端共享 Supabase（`gnrhyahjegvcicektebh`）、Vercel 或生产数据。

契约与运维说明见：
- [docs/sendgrid-p9-0-contract.md](docs/sendgrid-p9-0-contract.md)
- [docs/sendgrid-esp.md](docs/sendgrid-esp.md)

## 已确定的决策

- [x] 第三家 ESP 选定 SendGrid；与 P8 相同「多通道 + 单主通道 + 在途冻结」，不做自动切换。
- [x] 凭据：单 API Key（`SG.` 前缀）存入现有 AES-GCM 信封（`accessKeySecret`）；UI 单字段「API Key」。
- [x] 发送：Mail Send v3；匹配键 **`X-Message-Id` / `sg_message_id`（剥离 `.filter`/`.recvd` 后缀）** + `custom_args`（`edm_test` / `edm_task`），无 EnvId；禁用 SendGrid `subscription_tracking`。
- [x] 回执：Edge Function `edm-sendgrid-events`（独立可测 `handler.ts`）；channel `token_digest` + 标准 WebCrypto ECDSA P-256 + SHA-256 验签；强制通过管理员签名 `delivered` 回执后通道才变为 `verified`。
- [x] 行为追踪：支持打开与点击追踪（需 HTML 正文）；退订链接加 `clicktracking="off"`；未开启追踪时显式下发 `open_tracking.enable=false` 与 `click_tracking.enable=false`。
- [x] 退订：继续 RFC 8058 自建链路；`group_resubscribe` 不解除工作区抑制；`Maximum credits exceeded` 触发的 `dropped` 暂停活动而不写入收件人抑制。
- [x] 上线前注册表 `enabled=false`；不修改任何历史迁移文件。

## P9-0～P9-3 既有基线（2026-09-19）

- [x] `provider_config` 形状（`api_host`: `global` | `eu`，`event_webhook_public_key`）与注册表默认值（`10`/秒、`100000`/日、`UTC`、`sender_alias_max_length=64`）。
- [x] 初始迁移：`20260919101800_p9_sendgrid_provider_registry.sql`、`20260919153000_p9_sendgrid_webhook_public_key.sql`（已应用至共享库且保持 `enabled=false`）。
- [x] 初始适配器、初版 `edm-sendgrid-events` 与基础通道表单已合入。

## P9-4 完整落地与加固清单（2026-12-16，对照 Resend 上线标准）

### 数据库增量迁移（`20261216090000_sendgrid_esp_hardening.sql`）

- [x] 扩展 `edm_private.delivery_webhook_tokens`：`sendgrid_test_id`、`sendgrid_recipient_hash`、`sendgrid_verified_at`。
- [x] 修复 `save_delivery_channel`、`list_delivery_channels`、`get_delivery_channel`、`guard_active_campaign_delivery_channel`、`set_campaign_delivery_paused`、`worker_claim_delivery_batch` 对 `api_host` 缺失读取/比对与 `webhook` 回执验证字段输出。
- [x] 修复 `worker_complete_delivery_task` 支持 `sendgrid` `retry_after_seconds` 退避。
- [x] 新增 `invalidate_sendgrid_webhook` / `invalidate_sendgrid_identity` 触发器、`sendgrid_ready` 门控、`verify_sendgrid_run`、`check_sendgrid_event`（含 `SENDGRID_CREDITS_EXCEEDED` 自动暂停）、`edm.save_sendgrid_webhook_public_key` 与 `edm.sendgrid_webhook_config` RPC。
- [x] 更新 `prepare_delivery_test`、`worker_claim_delivery_test`、`worker_complete_delivery_test`、`webhook_ingest_delivery_event` 强制 SendGrid 测试回执闭环。
- [x] 更新 `src/lib/supabase/database.types.ts` 注册新增 RPC。

### SendGrid 适配器与 `edm-sendgrid-events`

- [x] `request.ts`：`custom_args` 注入 `edm_test` / `edm_task`、显式开关 `tracking_settings`（含 `enable_text: false` 与关闭 `subscription_tracking`）、CRLF/UUID 严格校验。
- [x] `error.ts` & `adapter.ts`：修复 `Error.message` 分类 Bug，识别 `SENDGRID_CREDITS_EXCEEDED`、`SENDGRID_SENDER_NOT_VERIFIED`、`Retry-After` / `X-RateLimit-Reset`、网络与缺失 `X-Message-Id` 归类 `unknown`，`redirect: "error"`。
- [x] `webhook.ts`：改用零外部依赖 WebCrypto ECDSA P-256（DER→IEEE P1363）+ ±300s 窗口验签，支持 PEM 与单行 Base64 SPKI。
- [x] `event.ts`：剥离 `sg_message_id` 后缀匹配 `X-Message-Id`、校验 `edm_test`/`edm_task` 归属、精准分级 `bounce` 与 `dropped`、忽略未知事件类型。
- [x] `edm-sendgrid-events/handler.ts` & `index.ts`：拆分可测 `handler.ts`，使用 `sendgrid_webhook_config`，修复 400/401/409/413/500/503 错误映射与逐条事件 `payload_sha256` 去重。

### 设置页 UI、帮助中心与文档/营销同步

- [x] `api-key.ts` / `model.ts` / `actions.ts` / `errors.ts` / `delivery-provider-error.ts`：校验 `SG.` 前缀与 P-256 公钥格式、新增 `saveSendGridWebhookPublicKey` Action 与中文错误映射。
- [x] `channel-detail.tsx` / `channel-form-dialog.tsx` / `channel-settings.tsx` / `messages/{zh-CN,en}/channels.json`：一键复制含 `token=` URL、事件清单指引、行内公钥保存、测试待回执刷新收敛、主通道未验证门控与 `/help#help-sendgrid-setup` 链接。
- [x] `docs-data.ts` / `seo.ts` / `marketing.json` / `compare-data.ts`：新增中英文 `sendgrid-setup` 完整接入指南（保留 `sendgrid-future` 锚点并保持全站「SendGrid 即将开放」口径不变）。

### 单测与 E2E 验收

- [x] `tests/sendgrid-provider.test.mjs`、`tests/sendgrid-events-handler.test.mjs`、`tests/p9-4-sendgrid-acceptance.test.mjs`、`tests/channels-api-key.test.mjs`、`tests/delivery-provider-error.test.mjs`、`tests/docs-and-seo-p1.test.mjs`。
- [x] `tests/auth-fixture.mjs`、`tests/e2e/channel-setup.spec.ts`、`tests/e2e/i18n-en.spec.ts`、`tests/e2e/marketing.spec.ts`。
- [x] 本地运行 `npm run ci:push` 与 `npm run test:e2e` 全部通过（提交前执行最终全量复验）。

## 云端上线与开放步骤（需主人确认执行）

- [ ] **第 1 步（发布代码，保持 `enabled=false`）**：合并 PR 后先部署最新 Next.js 应用；在共享项目 `gnrhyahjegvcicektebh` 仅应用新增迁移 `20261216090000_sendgrid_esp_hardening.sql`（不得改写 `aigc`、共享 Auth 或历史迁移）；部署 Edge Functions `edm-delivery-test`、`edm-delivery-worker`、`edm-sendgrid-events`（确认 `verify_jwt=false`）并核对 `EDM_CREDENTIAL_KEYRING` / `EDM_UNSUBSCRIBE_KEYRING` / `EDM_PUBLIC_SITE_URL`。
- [ ] **第 2 步（隔离环境人工实测）**：在隔离工作区临时启用 `sendgrid`，完成 Domain Authentication → Restricted `SG.` Key → Signed Event Webhook → 管理员测试信与回执解锁 → 开启/关闭追踪小活动 → `delivered`/`bounce`/`spamreport`/`unsubscribe`/跨应用隔离/公开退订验证，记录脱敏日志到 `supabase/verification.md`。
- [ ] **第 3 步（正式开放与官网切流）**：人工验收通过后，再执行 `update edm.delivery_providers set enabled=true where provider='sendgrid'`，并另开 PR 更新首页/定价/对比/帮助中心为「SendGrid 已正式开放」文案。

## 风险与外部依赖

- Event Webhook 须公网 HTTPS；预览/生产 URL 与 `channel_id`、`token` 固定，且 SendGrid 控制台目前为账号级单一 Event Webhook URL，同一 SendGrid 账号混用其他系统时由 `custom_args.edm_test/edm_task` 自动隔离不写入工作区。
- 与 DirectMail 共用发件域时，SendGrid Domain Authentication DNS 须使用独立子域名以避免 CNAME/TXT/SPF 冲突。
- 开启行为追踪时需留意 SendGrid 链接重写对退订链接的影响：工作区已自动为退订链接添加 `clicktracking="off"` 并禁用 `subscription_tracking`。

## 验证命令

```sh
npm run format:check
npm run ci:push
npm run test:e2e
```
