# SendGrid 发信通道

> 状态：2026-12-16 完整对接与加固（注册表仍保持 `enabled=false`，待隔离环境端到端验收后开放）。

## 开放条件

迁移默认维持 `sendgrid.enabled = false`。注册表开关对所有工作区生效，真实账号验收须使用隔离环境。首次开放前核对共享 `content-up` 项目（`gnrhyahjegvcicektebh`）及迁移差异，只发布本次 EDM 迁移，保留 `aigc`、共享 Auth 与其他项目的历史设置。

上线顺序：**先部署兼容加固后 RPC 的 Next.js 应用 → 再应用增量迁移 `20261216090000_sendgrid_esp_hardening.sql` → 再部署三个 Edge Functions（`edm-delivery-test`、`edm-delivery-worker`、`edm-sendgrid-events`，其中 `edm-sendgrid-events` 关闭平台 JWT 校验 `verify_jwt=false`）**。升级时核对服务端与函数的 `EDM_CREDENTIAL_KEYRING` 一致，保留旧密钥以读取现有密文。

| 函数 | 用途 |
| --- | --- |
| `edm-delivery-test` | 仅向已验证的当前管理员邮箱发测试邮件，携带 `custom_args.edm_test` |
| `edm-delivery-worker` | 领取正式任务，按单收件人调用 Mail Send v3，携带 `custom_args.edm_task` |
| `edm-sendgrid-events` | 接收 SendGrid Signed Event Webhook POST，以通道令牌 + ECDSA P-256 公钥验签，关闭平台 JWT 校验 |

## 管理员配置

1. 在 SendGrid 完成 **Domain Authentication**（建议使用专用子域名如 `send.example.com` 并开启 Automated Security；若开启打开/点击追踪，建议同步完成 Link Branding 以提升进箱率）。注意：若同一主域已接入 DirectMail，务必使用独立子域名避免 SPF/DKIM/CNAME 记录冲突。
2. 创建具备 **Mail Send** 最小权限（Restricted Access → Mail Send: Full Access）的 API Key（以 `SG.` 开头）。在设置页添加 SendGrid，选择数据中心（全球 `api.sendgrid.com` 或欧盟 `api.eu.sendgrid.com`），填写发件人名称（最多 64 个字符）、发件域名、发件地址（域名须与所填域名一致）、选填回复地址与 API Key 后保存配置。
3. 展开「投递回执配置」，生成令牌并复制完整 HTTPS 地址（含 `channel_id` 与一次性显示的 `token` 参数）。不要将含令牌地址粘贴到工单、聊天或日志；代理与访问日志应遮蔽查询参数。
4. 在 SendGrid 控制台 **Settings → Mail Settings → Event Webhook** 中新建或编辑 Endpoint，填入完整 HTTPS 地址：
   - **必选投递事件**：`Delivered`、`Bounced`、`Dropped`、`Spam Report`、`Unsubscribe`、`Group Unsubscribe`（可勾选 `Group Resubscribe` 用于审计记录，系统会忽略它且不会解除工作区抑制）；
   - **行为追踪事件**（若需开启打开/点击统计）：勾选 `Open`、`Click`；
   - 开启 **Signed Event Webhook**，将 SendGrid 生成的 **Verification Key**（ECDSA P-256 SPKI 公钥，支持单行 Base64 或 PEM）粘贴到设置页「验签公钥」并保存（或在新建/编辑弹窗「回执验证信息」中填写）。
5. 发送测试邮件（仅发往当前管理员的已验证邮箱）。SendGrid 返回 `202` 与 `X-Message-Id` 后，页面提示「已受理，等待投递回执」；只有收到与当前通道、配置版本、`edm_test` 标识、`sg_message_id` 基础段及收件地址匹配的签名 `delivered` 回执，通道才会变为「已验证」并开放设为主通道与正式发送。
6. 需要更换凭据、发件身份、数据中心、回执地址或验签公钥时，先暂停正在发送的活动。令牌轮换后立即更新 SendGrid Event Webhook 地址并重新测试。断开通道会删除发信 API Key 密文但保留历史回执接收能力；停用 Webhook 会同时清除通道保存的验签公钥。

## 与 Resend 的核心差异对照

| 维度 | Resend | SendGrid |
| --- | --- | --- |
| 数据中心 / API Host | 单一全局端点（`api.resend.com`），无区域选择 | 支持 `global`（`api.sendgrid.com`）与 `eu`（`api.eu.sendgrid.com`），写入 `provider_config.api_host` |
| API Key 格式 | 必须 `re_` 开头 | 必须 `SG.` 开头，需 Mail Send 权限 |
| 发送成功响应 | HTTP 200 JSON `{ id }` | HTTP 202 空体 + 响应头 `X-Message-Id`（必须存在，否则记为 `unknown` 待核对） |
| 报文归属与追踪 | `tags: [{ name, value }]`；不支持打开/点击追踪，不发 HTML | `custom_args: { edm_test / edm_task }`；支持打开/点击追踪（需 HTML 正文，退订链接加 `clicktracking="off"`，显式关闭 `subscription_tracking`；未开追踪时显式关闭 `open_tracking` 与 `click_tracking`） |
| 消息 ID 匹配 | `email_id` 与发送 `id` 完全一致 | Webhook `sg_message_id` 带 `.filter...` / `.recvd...` 后缀，入库前剥离后缀匹配 `X-Message-Id` |
| 回执验签机制 | Svix HMAC-SHA256 密文（`whsec_`），存加密列 `resend_secret` | Signed Event Webhook ECDSA P-256 + SHA-256（DER 签名转 IEEE P1363，±300s 窗口），使用公开 SPKI 公钥 `event_webhook_public_key` |
| 回执批量结构 | 单事件 JSON 对象 | JSON 数组，逐条提取事件、独立哈希去重、自动忽略未知事件类型及无 `edm_test/edm_task` 的同账号其他应用事件 |
| 默认本地限速 | 2 封/秒、100 封/日（`Asia/Shanghai`） | 10 封/秒、100000 封/日（`UTC`），并与工作区套餐配额取较小值 |
| 退订事实来源 | 禁用外部订阅，自建 RFC 8058 + 页脚 | 禁用 ASM 同步（`subscription_tracking.enable=false`），自建 RFC 8058 + 页脚；`group_resubscribe` 记为 `ignored` |

## 发送与异常

- **受众与内容**：工作区保留名单、授权、活动快照和退订。发送使用 [Mail Send v3 API](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send)，每次请求仅含单个收件人，保留实体地址页脚与 RFC 8058 `List-Unsubscribe` / `List-Unsubscribe-Post` 邮件头。开启行为追踪时发送带 `clicktracking="off"` 退订链接的 HTML 正文与纯文本正文；未开追踪时仅发送纯文本并显式关闭 SendGrid 的 `open_tracking` / `click_tracking` / `subscription_tracking`，避免被账号全局设置覆盖。
- **限速与配额**：正式任务默认本地限速 10 封/秒、100000 封/日（UTC 00:00 重置），与工作区套餐上限取较小值，按工作区套餐时区核对日配额。收到 HTTP 429 时解析 `Retry-After` 与 `X-RateLimit-Reset`，与指数退避（30s / 2m / 10m）取较大值重试；收到 `401/403`（含 `Maximum credits exceeded`、`verified Sender Identity` 或无效 Key）及 `400/413/422` 配置错误会立即暂停活动；`5xx` 归类为 `temporary` 重试；网络超时、`202` 缺失 `X-Message-Id` 归类为 `unknown` 进入人工核对，绝不盲目重发。
- **回执验签与隔离**：仅处理通过 `token_digest` + WebCrypto ECDSA P-256 签名验证且带有本通道 `custom_args.edm_test` 或 `custom_args.edm_task` 的事件。若 SendGrid 回执先于 `worker_complete_delivery_test` / `worker_complete_delivery_task` 写入到达（任务仍处于 `processing`），返回 HTTP 503 触发 [SendGrid Event Webhook 重试](https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/getting-started-event-webhook#sendgrid-retry-policy)。同一 SendGrid 账号下其他应用发出的事件（无 `edm_test`/`edm_task`）或未知事件类型会被安全忽略，绝不污染工作区抑制名单。
- **退信分级与抑制**：仅明确硬退信（`Invalid Address` / `Hard Bounce` / 5.1.x / 550 等无效邮箱、`dropped` 中的退信或无效原因）、`spamreport` 投诉以及 `unsubscribe` / `group_unsubscribe` 进入工作区全局抑制名单；`Maximum credits exceeded` 触发的 `dropped` 记录为 `SENDGRID_CREDITS_EXCEEDED` 并自动暂停对应进行中活动，**不会**误把收件人写入永久抑制；临时软退（`4xx`、`expired`、临时阻断 `blocked`、`Content`/`Reputation`/`Technical` 等）仅记录 `soft_bounce` 与投递失败状态；`group_resubscribe` 固定映射为 `ignored`。

## 验收与回退

1. **自动化验证基线**（CI 必过）：
   - `tests/sendgrid-provider.test.mjs`：Mail Send v3 请求体、`tracking_settings`、错误分类与限速头解析、WebCrypto ECDSA（PEM / Base64 SPKI / DER→P1363 / 与 `starkbank-ecdsa` 交叉验证）、`sg_message_id` 归一化、事件映射与退信/dropped 分级；
   - `tests/sendgrid-events-handler.test.mjs`：基于 PGlite 验证 `edm-sendgrid-events` HTTP 状态分层（405/400/413/401/409/503/500）、测试回执解锁 `verified`、不同批重投幂等去重；
   - `tests/p9-4-sendgrid-acceptance.test.mjs`：PGlite 端到端闭环（门控、`enabled=false`、`429 Retry-After`、`delivered/open/click/soft_bounce/hard_bounce/dropped/credits_exceeded/group_resubscribe`、跨通道/跨工作区/跨应用隔离、变更配置与停用 Webhook 失效）；
   - `tests/e2e/channel-setup.spec.ts`：设置页 SendGrid 添加、格式校验、带令牌 URL 生成、公钥保存、测试待回执收敛、回执解锁、开启追踪、移动端布局与停用清理。
2. **云端隔离环境人工验收**（开放 `enabled=true` 前必做）：
   - 在独立测试工作区临时开启 `sendgrid.enabled=true`，完成 Domain Authentication 与 Restricted API Key 配置；
   - 核对未配置 Webhook 令牌/公钥时「发送测试邮件」禁用；配置并发送测试邮件后，确认仅在收到真实签名 `delivered` 回执前处于待回执、收到后变为「已验证」；
   - 使用测试收件地址发送小规模测试活动（同时验证关闭追踪与开启追踪两种模式），核对 `delivered` / `open` / `click` / `bounce` / `spamreport` / `unsubscribe` 状态与抑制名单、退订页脚及 `clicktracking="off"`；
   - 检查同账号发送一封非 Pixel EDM 的普通邮件，确认其 Webhook 事件被忽略且不写入工作区抑制；
   - 轮换令牌、更改数据中心/API Key/公钥、停用 Webhook，逐一核对旧回执不能解锁发送；记录脱敏验收结果并更新 `supabase/verification.md`。
3. **生产开放与回退**：
   - 确认人工验收全部通过后，另行提交 SQL 将 `edm.delivery_providers` 中 `sendgrid` 的 `enabled` 置为 `true`，随后在独立 PR 更新官网首页/定价/对比/帮助页的「已开放」状态；
   - 若开放后出现异常，立即执行 `update edm.delivery_providers set enabled=false where provider='sendgrid'` 并暂停相关活动；保留 `edm-sendgrid-events` 与历史记录以继续接收在途邮件回执。
