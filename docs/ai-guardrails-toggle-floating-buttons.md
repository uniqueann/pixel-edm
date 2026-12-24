# Pixel EDM × Gemini Decision 2 智能检测与优化方案 V2.0

**文档路径** `docs/ai-guardrails-toggle-floating-buttons.md`  
**版本** V2.0 · 产品与工程落地评审稿  
**评审日期** 2026-12-22  
**适用项目** pixel-edm  
**当前阶段** 方案已定稿，首期 P0–P4 工程落地已完成（详见文末实施记录）  
**费用约束** 严格零新增费用，仅允许符合条件的 Google AI Studio 免费档

## 相对 V1.0 的五项关键变化

1. **产品入口改为设置开关 + 页面浮动按钮。** AI 检测和 AI 优化独立控制，默认全部关闭。
2. **取消自动 AI 调用。** 编辑、预览、保存、确认名单、正式发送和 Worker 投递均不自动调用模型，只有用户主动点击才执行。
3. **明确区分检测与优化。** Decision 2 负责判断和评分，第一版 AI 优化提供具体修改建议，暂不生成改写后的完整文案。
4. **AI 功能与发送链路解耦。** 保留现有权限、发送确认、数据库校验及收件人抑制机制，AI 结果不新增强制发送门槛。
5. **采用工作区级配置与保守隐私策略。** 管理员控制开关，具备权限的成员按需使用，真实客户信息和未经审核的私有文案禁止外发。

---

# 1. 产品定位与目标

## 1.1 产品定位

将 Pixel EDM 的 AI 能力设计为用户自主选择的邮件创作与质量检查助手。

主要提供两项功能。

| 功能 | 用户希望解决的问题 | 第一版能力 |
|---|---|---|
| AI 检测 | 这封邮件有没有明显风险？ | 合规、反垃圾、品牌一致性检查 |
| AI 优化 | 这封邮件可以怎样改得更好？ | 基于检测结果和评分，提供具体修改建议 |

用户在工作区设置中开启需要的能力后，进入对应业务页面即可看到浮动按钮。

只有在主动点击按钮后才执行相应检查。

### 核心使用流程

```text
设置
  │
  └── AI 助手
       ├── AI 检测    默认关闭
       └── AI 优化    默认关闭

                 ↓ 用户主动开启

邮件模板 / 活动预览
  │
  └── 页面浮动按钮
       ├── AI 检测
       └── AI 优化

                 ↓ 用户主动点击

本地规则检查 + 隐私策略判断
  │
  ├── 允许外发 → Gemini Decision 2 免费档
  └── 禁止外发 → 仅提供本地检查结果

                 ↓

显示检测报告 / 优化建议
  │
  └── 用户自行决定是否修改内容
```

## 1.2 产品硬性原则

| 编号 | 约束 |
|---|---|
| P01 | 所有工作区默认关闭 AI 检测与 AI 优化 |
| P02 | 页面只展示已经开启且当前角色有权使用的能力 |
| P03 | 只有明确的用户点击操作可以启动 AI 请求 |
| P04 | 关闭开关时，现有业务页面保持原有布局和交互 |
| P05 | 关闭开关时，不新增 AI 查询、请求、预加载和后台任务 |
| P06 | AI 不自动修改主题、正文、变量及发送配置 |
| P07 | AI 不自动确认名单，不执行任何发信操作 |
| P08 | AI 服务失败不影响原有模板保存和邮件发送 |
| P09 | 不允许用户配置付费模型或自动升级费用 |
| P10 | 默认禁止向外部模型发送个人信息和未公开业务内容 |

唯一必要的界面变化是设置页增加 AI 功能入口，用户需要通过该入口开启或关闭能力。

---

# 2. 技术选型与费用决策

## 2.1 Gemini Decision 2 的能力边界

根据上一轮已经核实的 Google 官方资料，Gemini Decision 2 属于非生成式决策模型。

| 能力 | 支持情况 |
|---|---|
| 判断主题是否误导 | 支持 |
| 判断正文是否包含垃圾邮件特征 | 支持 |
| 判断品牌语气是否一致 | 支持 |
| 分类邮件业务用途 | 支持 |
| 根据评分标准打分 | 支持 |
| 同时执行多个判断问题 | 支持 |
| 直接生成新的邮件主题 | 不支持 |
| 直接改写完整邮件正文 | 不支持 |
| 输出自由文本解释 | 不支持 |
| 根据当前文案续写内容 | 不支持 |

因此，V2.0 必须清楚定义「AI 优化」的实际交付内容。

参考资料：[Gemini Decision 2 官方模型说明](https://aistudio.google.com/docs/models/gemini-decision-2)、[Decisions API 开发指南](https://aistudio.google.com/docs/decisions-api)。

## 2.2 AI 优化的三条技术路线

| 评估项 | 路线 A：Decision 2 + 建议规则 | 路线 B：生成式 Gemini | 路线 C：两类模型组合 |
|---|---|---|---|
| 风险判断 | 支持 | 支持 | 支持 |
| 标准评分 | 强 | 支持 | 强 |
| 提供具体修改方向 | 支持 | 支持 | 支持 |
| 直接改写文案 | 不支持 | 支持 | 支持 |
| 生成多个主题候选 | 不支持 | 支持 | 支持 |
| 免费档可行性 | 上轮已核实 | 需核实具体模型 | 需分别核实 |
| 返回内容可控性 | 高 | 中 | 中 |
| 隐私风险 | 相对可控 | 较高 | 较高 |
| 实施复杂度 | 低 | 中 | 高 |
| V2.0 推荐程度 | **首选** | 后续评估 | 后续评估 |

## 2.3 推荐路线

**V2.0 使用 Gemini Decision 2 + 本地建议规则，同时提供 AI 检测和 AI 优化两个入口。**

AI 检测关注发现问题。

AI 优化关注如何解决问题。

两者可以使用相同的模型评估结果，通过不同的规则映射和展示方式满足不同产品需求。

### 示例

原始主题：

> FINAL WARNING!!! YOUR ORDER WILL BE CANCELLED!!!

假设 Decision 2 返回以下判断结果：

| 检查项 | 模拟结果 |
|---|---:|
| 误导性主题风险 | 96% |
| 恐吓式紧迫感 | 93% |
| 主要内容类型 | 营销推广 |
| 品牌语气一致性 | 2/5 |

AI 检测展示：

> **高风险：主题可能误导收件人**
>
> 邮件主题使用了订单取消警告，但正文主要介绍促销活动。
>
> **建议关注：主题包含大量连续大写字母和感叹号。**

AI 优化展示：

> **建议 1 · 优先修改邮件主题**
>
> 删除订单取消警告，直接说明促销内容，避免让用户误以为订单出现异常。
>
> **建议 2 · 降低促销压迫感**
>
> 减少连续感叹号和全大写表达，保留真实有效的优惠期限。
>
> **建议 3 · 明确用户收益**
>
> 在主题前半段说明优惠幅度或活动内容。

以上建议由预定义规则匹配模型返回的风险类型和评分产生。

第一版按钮可以命名为「AI 优化」，面板标题使用「AI 优化建议」，并在设置中说明当前能力范围。

## 2.4 生成式 Gemini 免费档评估

如果未来产品要求支持以下能力，就必须引入生成式模型：

- 一键优化主题。
- 一键改写正文。
- 生成多个标题候选。
- 调整英文营销语气。
- 针对不同市场改写文案。
- 生成 A/B 测试版本。

技术上可以评估 Google AI Studio 中提供免费调用额度的轻量生成式 Gemini 模型，例如当时仍处于免费档的 Flash 或 Flash-Lite 系列。

本轮明确禁止调用外部 API，因此没有重新联网核实具体生成式模型在 2026-12-22 的可用型号、免费额度和结算要求。不能将任一生成式模型直接认定为已经满足严格零费用条件。

未来引入前，需要逐项核实：

| 条件 | 准入要求 |
|---|---|
| 模型状态 | 官方继续提供且支持目标地区 |
| 输入费用 | 免费档为零 |
| 输出费用 | 免费档为零 |
| 额度 | RPM、TPM、RPD 满足实际业务 |
| 银行卡 | 不要求绑定 |
| 充值 | 不要求预付 |
| 结算账户 | 不需要启用付费结算 |
| 隐私政策 | 符合拟上传的邮件内容范围 |
| 模型切换 | 不允许自动切到付费模型 |
| 输出处理 | 用户预览并确认后才允许应用 |

后续核实入口：

- [Gemini Developer API 官方价格](https://aistudio.google.com/docs/pricing)
- [官方速率限制](https://aistudio.google.com/docs/rate-limits)
- [官方结算说明](https://aistudio.google.com/docs/billing)
- [Gemini API 数据使用条款](https://aistudio.google.com/docs/terms)

**产品决策建议：V2.0 先交付优化建议，将生成式改写列为 V2.1 独立评审项。**

---

# 3. 当前仓库调研结论

## 3.1 仓库基线

本轮已先读取仓库 `AGENTS.md`，并完成只读源码核对。

| 项目 | 结果 |
|---|---|
| 仓库 | `/Users/ningning/vibecoding/pixel-edm` |
| 当前分支 | `feat/sendgrid-esp-integration` |
| 当前提交 | `55a9243` |
| 最近一次提交 | 完整落地 SendGrid 发信通道接入与签名回执闭环 |
| 既有已跟踪修改 | `next-env.d.ts` |
| 最新数据库迁移 | `20261216090000_sendgrid_esp_hardening.sql` |
| 国际化 | `next-intl`，中文与英文 |
| 数据库 | Supabase PostgreSQL |
| 单测和数据库测试 | Node Test + PGlite |
| E2E | Playwright |

没有修改现有工作区内容。

## 3.2 设置页现有结构

涉及文件：

```text
src/app/(app)/(office)/settings/page.tsx
src/features/settings/anchors.ts
src/components/settings-section-nav.tsx
src/components/settings-form.tsx
src/app/actions.ts
src/lib/workspace.ts
src/lib/validation.ts
```

当前主要设置区域包括：

```text
设置
├── 店铺信息
│   └── 成员个人署名
├── 发信通道
├── 套餐与账单
└── 外观与语言
```

店铺信息通过 `SettingsForm` 修改，使用 `saveWorkspace()` 保存。

现有表单主要管理：

- `workspaces.name`
- `workspaces.mailing_address`

当前 `saveWorkspace()` 会执行管理员身份检查，并通过 `workspaceSettings` 校验店铺信息和实体地址。

**不建议把 AI 开关直接并入现有店铺信息表单。**

否则用户仅想打开或关闭 AI 功能时，可能因为店铺地址尚未填写而无法保存。

## 3.3 工作区上下文读取

已核对：

```text
src/lib/workspace.ts
```

当前 `getContext()` 使用 React `cache`，并行读取：

```text
edm.workspaces
edm.workspace_members
```

其中工作区使用现有的：

```ts
db.from("workspaces").select("*")
```

这为实现关闭状态零额外请求提供了直接基础。

只需要将必要开关字段放入现有工作区记录，模板页、活动页和设置页就能通过原有工作区上下文获得状态。

无需新增：

- 页面初始化时的 AI 配置接口。
- 独立的前端配置轮询。
- 每次打开模板时的开关查询。
- 每次活动预览时的 AI 服务查询。

页面仍需确保不把包含完整配置的工作区记录直接传递给无关客户端组件。

## 3.4 现有角色模型

仓库基础迁移和当前业务代码确认了三个工作区角色。

```text
admin
editor
viewer
```

数据库通过 `edm_private.workspace_role()` 检查角色，并要求成员和工作区成员关系均处于有效状态。

现有模板、活动页面主要使用：

```ts
const canEdit = context.role !== "viewer";
const canSend = context.role === "admin";
```

此外现有套餐规则对部分 Editor 写入能力存在成员数量上限限制，新增 AI 功能不能绕过这些约束。

---

# 4. 设置页产品设计

## 4.1 开关设计

推荐使用两个完全独立的工作区级开关。

| 开关 | 默认值 | 控制内容 |
|---|---|---|
| AI 检测 | 关闭 | 显示检测按钮，允许手动执行检测 |
| AI 优化 | 关闭 | 显示优化按钮，允许手动获取优化建议 |

不要求先开启 AI 检测才能开启 AI 优化。

虽然两个能力可以共用底层评分逻辑，但用户可以只选择自己需要的功能。

### 四种组合

| AI 检测 | AI 优化 | 业务页面显示 |
|---|---|---|
| 关闭 | 关闭 | 不显示任何 AI 按钮 |
| 开启 | 关闭 | 仅显示 AI 检测 |
| 关闭 | 开启 | 仅显示 AI 优化 |
| 开启 | 开启 | 显示两个独立操作 |

AI 优化开启、检测关闭时，优化接口可以执行其自身需要的内部评估，但不会额外展示检测入口，也不能借此请求被关闭的独立检测功能。

## 4.2 设置区域位置

建议新增独立区域：

```text
设置
├── 店铺信息
├── 发信通道
├── AI 助手        ← 新增
├── 套餐与账单
└── 外观与语言
```

建议新增锚点：

```text
/settings#settings-ai
```

调整：

```text
src/features/settings/anchors.ts
src/components/settings-section-nav.tsx
src/app/(app)/(office)/settings/page.tsx
```

新增独立组件：

```text
src/features/settings/ai-settings.tsx
```

## 4.3 设置页交互示意

```text
┌────────────────────────────────────────────────┐
│ AI 助手                                        │
│                                                │
│ 开启后，可在邮件模板和活动预览中手动使用。      │
│ 系统不会自动分析或修改邮件。                    │
│                                                │
│ AI 检测                              [ 关闭 ]  │
│ 检查邮件合规、垃圾邮件风险及品牌一致性。        │
│                                                │
│ ────────────────────────────────────────────── │
│                                                │
│ AI 优化                              [ 关闭 ]  │
│ 根据评分提供主题、正文和品牌表达的修改建议。    │
│ 当前版本不自动生成或替换文案。                  │
│                                                │
│ ────────────────────────────────────────────── │
│                                                │
│ 数据与隐私                                     │
│ 默认在本地检查。只有合成样本或经审核的公开      │
│ 模板才允许提交 Google AI 服务。                 │
│                                                │
│ 费用                                           │
│ 仅使用免费额度，耗尽后自动停止 AI 请求。        │
│                                                │
│                                    [保存设置]  │
└────────────────────────────────────────────────┘
```

项目已有交互风格和基础组件应优先复用。

建议两个开关修改后通过独立的保存按钮统一提交，防止误触产生未经确认的数据策略变化。

首次开启任一功能时，展示简短说明：

- 可以在哪些页面使用。
- 操作必须由成员手动触发。
- 免费服务可能使用提交内容改进产品。
- 私有业务内容默认留在本地。
- 开启功能不会自动调用模型。

如果服务端尚未完成免费档配置，设置页需明确提示「云端 AI 暂不可用，当前仅提供本地检查」，不能将未配置状态伪装成模型已经可用。

## 4.4 工作区与用户权限

建议采用工作区级开关。

原因包括：

- 营销邮件属于工作区业务资产。
- 外部模型的数据使用范围需要统一控制。
- 同一工作区可能有多个编辑人员。
- 额度属于共享项目资源。
- 现有店铺和发信通道设置同样由管理员管理。

### 权限矩阵

| 能力 | Admin | Editor | Viewer |
|---|:---:|:---:|:---:|
| 查看 AI 设置状态 | ✓ | ✓ | ✓ |
| 开启或关闭 AI 检测 | ✓ | — | — |
| 开启或关闭 AI 优化 | ✓ | — | — |
| 审核公开模板外发范围 | ✓ | — | — |
| 使用模板 AI 检测 | ✓ | ✓ | — |
| 使用模板 AI 优化 | ✓ | ✓ | — |
| 使用活动 AI 检测 | ✓ | ✓ | — |
| 使用活动 AI 优化 | ✓ | ✓ | — |
| 查看自己当前操作的结果 | ✓ | ✓ | — |
| 修改已有模板 | 按原权限 | 按原权限 | — |
| 查看 AI 操作审计 | 按原套餐权限 | — | — |
| 确认并锁定名单 | 按原权限 | 按原权限 | — |
| 正式发送活动 | ✓ | — | — |

Editor 的使用能力继续遵循现有成员状态和适用的套餐限制。

Viewer 即使可以查看模板预览，也不会看到 AI 浮动按钮。

设置页对 Editor 和 Viewer 提供只读状态及「仅管理员可以修改」说明。

后续如需要成员自行隐藏按钮，可以增加个人偏好，但个人偏好不能覆盖工作区禁用状态。

---

# 5. 浮动按钮设计

## 5.1 页面落点

根据仓库实际结构，模板编辑、模板预览和活动预览均通过现有页面中的 Dialog 实现。

应将浮动按钮放在对应 Dialog 内部，以避免遮挡页面或与不同弹窗发生层级冲突。

| 页面或区域 | AI 检测 | AI 优化 | 说明 |
|---|:---:|:---:|---|
| 模板列表 | — | — | 尚未选择具体内容 |
| 新建模板编辑弹窗 | ✓ | ✓ | 针对当前未保存草稿 |
| 编辑模板弹窗 | ✓ | ✓ | 针对当前编辑内容 |
| 模板编辑内嵌预览 | ✓ | ✓ | 与编辑器共享同一组按钮 |
| 独立模板预览弹窗 | ✓ | ✓ | 只读结果 |
| 活动列表 | — | — | 避免列表出现大量按钮 |
| 创建活动表单 | — | — | 第一版集中于预览 |
| 编辑活动表单 | — | — | 第一版集中于预览 |
| 草稿活动预览弹窗 | ✓ | ✓ | 检查模板与活动上下文 |
| 确认并锁定名单弹窗 | — | — | 保持原有确认流程 |
| 正式发送确认弹窗 | — | — | 保持原有发送确认 |
| 已发送活动投递详情 | — | — | 不对历史结果重复调用 |
| 发信通道设置 | — | — | 非邮件创作页面 |

如果未来增加独立的已确认活动内容详情页，可以评估只读的 AI 检测入口。当前源码中的活动详情主要用于投递任务和统计，因此不建议在 V2.0 加入。

## 5.2 模板编辑页

现有文件：

```text
src/features/templates/templates.tsx
src/features/templates/template-preview.tsx
src/features/templates/templates.module.css
```

已确认模板编辑器具有以下结构：

- 模板名称。
- 模板类别。
- 邮件主题。
- 邮件正文。
- 变量插入按钮。
- 内嵌邮件预览。
- 独立保存区域。
- 未保存修改确认机制。

新增效果：

```text
┌────────────────── 编辑邮件模板 ──────────────────┐
│                                                  │
│ 邮件主题                                         │
│ [ Summer sale — save 20%                       ] │
│                                                  │
│ 邮件正文                                         │
│ ┌──────────────────────────────────────────────┐ │
│ │                                              │ │
│ │ Hi {{name}},                                 │ │
│ │                                              │ │
│ │ Enjoy our summer promotion ...               │ │
│ │                                              │ │
│ └──────────────────────────────────────────────┘ │
│                                                  │
│                                [ ✦ AI 检测 ]     │
│                                [ ✧ AI 优化 ]     │
│                                                  │
├──────────────────────────────────────────────────┤
│ 尚未保存                        [取消] [保存模板] │
└──────────────────────────────────────────────────┘
```

建议使用当前编辑状态中的 `subject`、`body`、`category` 进行本地分析。

新建或尚未保存的真实草稿默认禁止云端外发。

如果内容与已审核公开模板版本完全一致，才允许按公开模板策略调用 Google。

## 5.3 模板独立预览

在现有 `TemplatePreview` 外层的预览 Dialog 中展示按钮。

预览场景：

- 允许检测和查看优化建议。
- 不直接修改模板。
- 提供「返回编辑」和「复制建议」操作。
- 预览中的手工填写变量不能作为云端安全样本。

编辑器与内嵌预览同时存在时只显示一组按钮，避免重复操作。

## 5.4 活动预览

现有文件：

```text
src/features/campaigns/campaigns.tsx
```

当前 `loadPreview()` 通过 `getCampaignPreview()` 读取可发送人数、排除情况及前三封真实邮件样本。

浮动按钮建议放在预览弹窗的可滚动区域右下角，位于底部操作区上方。

```text
┌─────────────────── 活动预览 ────────────────────┐
│                                                 │
│ 目标客户          可发送          已排除         │
│   1,250            1,180             70          │
│                                                 │
│ 第 1 封邮件预览                                  │
│ ┌─────────────────────────────────────────────┐ │
│ │                                             │ │
│ │ 邮件主题、正文及合规页脚                    │ │
│ │                                             │ │
│ └─────────────────────────────────────────────┘ │
│                                                 │
│                              [ ✦ AI 检测 ]      │
│                              [ ✧ AI 优化 ]      │
│                                                 │
├─────────────────────────────────────────────────┤
│ [重新计算]                   [确认并锁定名单]    │
└─────────────────────────────────────────────────┘
```

本地可以检查活动变量、邮件内容和预览汇总数据。

云端请求禁止携带前三封真实收件人样本。

当模型只分析了模板结构或合成变量样本时，结果面板必须标明实际检查范围。

## 5.5 浮动按钮的交互规范

### 桌面端

- 使用带图标和文字的浮动胶囊按钮。
- 两个功能同时开启时垂直排列。
- 与容器右侧保持约 16–24px 间距。
- 位于保存、确认等操作栏上方。
- 不覆盖正文输入光标和滚动区域。
- 不在 AppShell 全局固定显示。

### 移动端

- 可以折叠为一个「AI 助手」浮动入口。
- 展开时只展示当前启用的功能。
- 仅展开菜单不能发起模型请求。
- 选择「AI 检测」或「AI 优化」后才启动检查。
- 避开键盘、固定底栏和系统安全区域。
- 触控目标建议不小于 44×44px。

### 可访问性

- 原生按钮使用 `type="button"`。
- 提供可朗读的名称。
- 支持键盘聚焦及 Enter、Space 操作。
- 面板关闭后焦点返回浮动按钮。
- 加载和错误状态提供 `aria-live` 提示。
- 保留现有 Dialog 的焦点管理及未保存退出逻辑。

---

# 6. AI 检测与优化结果面板

## 6.1 检测面板

```text
┌──────────────────────────────┐
│ ✦ AI 检测                ×   │
│                              │
│ 本次检查范围                 │
│ 本地规则 + 公开模板语义分析  │
│                              │
│ 合规检查             通过    │
│ 反垃圾检查           需关注  │
│ 品牌一致性           需优化  │
│                              │
│ ──────────────────────────── │
│                              │
│ ⚠ 邮件主题可能误导用户       │
│ 主题表达订单异常，但正文以   │
│ 促销活动为主。               │
│                              │
│ [查看主题]                   │
│                              │
│ ⚠ 发件人与品牌名称不一致     │
│ [查看相关设置]               │
│                              │
│ ──────────────────────────── │
│                              │
│ [重新检测]           [关闭]  │
└──────────────────────────────┘
```

检测结果按优先级排列：

1. 已存在的确定性错误。
2. 高风险 AI 提示。
3. 本地风险提醒。
4. 一般优化建议。
5. 已通过项目。
6. 未检查项目。

不建议第一版展示单一的「邮件合规率 98%」，避免出现用户将模型概率理解为法律合规保证的情况。

## 6.2 优化建议面板

```text
┌──────────────────────────────┐
│ ✧ AI 优化建议            ×   │
│                              │
│ 建议优先优化 3 项            │
│                              │
│ 01 主题准确性                │
│ 避免使用订单告警式标题，     │
│ 在主题前半段说明优惠内容。   │
│                              │
│ [定位主题] [复制建议]        │
│                              │
│ 02 行动引导                  │
│ 减少多个不同的行动入口，     │
│ 保留主要购买目标。           │
│                              │
│ [定位正文] [复制建议]        │
│                              │
│ 03 品牌语气                  │
│ 减少全大写和连续感叹号。     │
│                              │
│ [复制全部建议]               │
└──────────────────────────────┘
```

第一版支持：

- 查看建议。
- 定位主题。
- 定位正文。
- 复制单条建议。
- 复制全部建议。
- 返回编辑。
- 手动重新评估。

第一版不提供无实际生成结果的「一键替换」按钮。

## 6.3 后续生成式优化应用流程

如果 V2.1 通过免费档和隐私评审，建议采用以下流程：

```text
用户点击 AI 优化
        ↓
展示原始文案和候选文案
        ↓
用户查看差异
        ↓
选择应用主题 / 应用正文 / 全部应用
        ↓
用户明确确认
        ↓
回填至现有编辑器的未保存状态
        ↓
用户自行点击保存
```

必须满足：

- 不自动保存。
- 不自动发送。
- 不自动更改活动名单。
- 不覆盖用户请求期间新输入的内容。
- 保留模板变量。
- 应用前校验未知变量及变量语法。
- 已确认活动仍按原有复制活动流程处理。
- 用户可以撤销尚未保存的回填内容。

## 6.4 状态设计

| 状态 | 用户提示 | 产品行为 |
|---|---|---|
| 关闭 | 不展示 | 不调用 |
| 空内容 | 请先填写邮件主题或正文 | 不调用 |
| 检查中 | 正在检查邮件内容 | 当前操作防重复点击 |
| 优化中 | 正在整理优化建议 | 当前操作防重复点击 |
| 完成 | 已完成本次检查 | 展示结果 |
| 本地检查 | 本次仅使用本地规则 | 展示检查范围 |
| 隐私跳过 | 当前内容包含受保护信息，未提交云端 | 展示本地结果 |
| 未配置 | 云端 AI 暂不可用 | 展示本地结果 |
| 免费额度耗尽 | 今日免费额度已用完 | 不切换付费服务 |
| 请求过于频繁 | 请稍后手动重试 | 不自动重试 |
| 超时 | 本次 AI 检查超时 | 保留本地结果 |
| 模型异常 | 暂时无法完成云端检查 | 提供手动重试 |
| 结果已失效 | 内容已改变，请重新检查 | 不自动发起调用 |
| 工作区切换 | 当前工作区已变化 | 清空结果并取消请求 |
| 开关已关闭 | 此功能已被管理员关闭 | 隐藏对应入口 |

任何请求异常都不能锁住模板保存按钮、活动确认按钮或发送按钮。

---

# 7. 检查规则体系

V2.0 保留 V1.0 中有效的合规、反垃圾和品牌检查规则，并调整执行方式。

**既有规则按当前系统逻辑继续执行，新增辅助检查由用户手动触发。**

## 7.1 风险等级

| 等级 | 定义 | 处理方式 |
|---|---|---|
| 确定性错误 | 软件明确识别的格式、权限或业务错误 | 沿用原有阻断机制 |
| 高风险 | AI 或启发式规则发现显著疑点 | 提醒管理员核对 |
| 一般提醒 | 存在潜在问题 | 用户自行判断 |
| 优化建议 | 可改善的文案质量 | 用户自行修改 |
| 通过 | 当前检查未发现风险 | 无附加操作 |
| 未检查 | 无法完成或被隐私策略跳过 | 明确展示原因 |

V2.0 不新增 AI 风险确认数据库门禁。

管理员阅读风险后，仍可通过现有完整活动名称确认流程继续发送，无须额外勾选新的 AI 风险协议。

需要新增的确定性强制校验应作为单独的发送安全改进评审，避免本次 AI 功能改变现有发送行为。

---

## 7.2 合规检查清单

| 编号 | 检查项 | 数据来源 | 执行位置 |
|---|---|---|---|
| C01 | 主发信通道已验证 | `delivery_channels.status` | 复用现有检查 |
| C02 | 发信凭据已配置 | `credential_configured` | 复用现有检查 |
| C03 | From 地址有效 | `sender_address` | 本地 |
| C04 | Reply-To 地址有效 | `reply_to_address` | 本地 |
| C05 | 页脚实体地址存在 | `mailing_address` | 复用现有检查 |
| C06 | 地址不是明显占位内容 | `mailingAddressProblemCode` | 本地 |
| C07 | 退订页脚组装 | Worker 渲染机制 | 现有流程与测试 |
| C08 | 一键退订邮件头 | `unsubscribeHeaders()` | 现有流程与测试 |
| C09 | 收件人订阅状态 | `subscription_status` | 现有数据库规则 |
| C10 | 投诉、硬退及退订抑制 | `suppressions` | 现有数据库规则 |
| C11 | 同意证据完整性 | `consent_source/note/at` | 手动汇总检查 |
| C12 | 模板变量有效 | `validateTemplateText()` | 复用 |
| C13 | 主题无异常控制字符 | 模板及渲染结果 | 本地 |
| C14 | 主题准确表达邮件目的 | 合规允许分析的内容 | Decision 2 |

### 现有合规能力的注意事项

仓库已经存在：

```text
src/lib/mailing-address.ts
src/lib/sender-name.ts
src/components/email-outbound-preview.tsx
src/features/campaigns/send-readiness.ts
supabase/functions/_shared/unsubscribe-token.ts
```

地址质量判断应直接复用已有规则。

目前发送前检查和数据库的部分逻辑只要求地址非空，AI 面板可以额外提醒存量占位地址风险，本期不改变既有发送事务。

### 退订链接检查

当前 Worker 对每个发送任务动态签名并生成退订 URL。

模板正文没有手写退订链接属于合理现象。

面板应展示：

> 系统将在正式发送时自动添加退订链接和联系地址。

不能仅依据模板正文缺少退订文字判定邮件违规。

### 同意与抑制检查

已有数据库负责判断：

- 是否订阅。
- 是否归档。
- 是否进入抑制名单。
- 发送领取任务时是否仍符合资格。

对于同意证据缺失，初期只读汇总展示数量。

不得自动修改联系人订阅状态，也不能将联系人名单交给 Google 判断。

---

## 7.3 反垃圾邮件规则

| 编号 | 检查维度 | 技术方式 | 建议等级 |
|---|---|---|---|
| S01 | 主题过长 | 本地长度规则 | 建议 |
| S02 | 英文大写比例异常 | 本地规则 | 提醒 |
| S03 | 连续感叹号 | 本地规则 | 提醒 |
| S04 | Emoji 堆叠 | 本地规则 | 建议 |
| S05 | 高频重复营销词 | 本地规则 | 提醒 |
| S06 | 链接与正文比例异常 | 本地规则 | 提醒 |
| S07 | 短链接或异常域名 | 本地解析 | 高风险 |
| S08 | 伪装回复或转发 | 本地 + Decision 2 | 高风险 |
| S09 | 主题与正文不符 | Decision 2 | 高风险 |
| S10 | 虚假订单或安全警告 | Decision 2 | 高风险 |
| S11 | 恐吓和过度紧迫感 | Decision 2 | 高风险 |
| S12 | 夸张或难以证实的承诺 | Decision 2 | 提醒 |
| S13 | 优惠条件前后矛盾 | 本地 + Decision 2 | 提醒 |
| S14 | 索取敏感信息 | 本地 + Decision 2 | 高风险 |
| S15 | 主要行动引导不明确 | Decision 2 | 建议 |

初始可以采用以下启发式指标：

- 英文主题超过 70 个字符时提醒显示截断风险。
- 连续出现三个以上感叹号时提醒。
- 主题中英文字母占比较高且大写比例明显异常时提醒。
- 短正文包含大量不同域名时提醒。

这些数值属于可调整的产品初始参数，不代表邮箱服务商的正式规则。

不应把单个促销词直接判为垃圾邮件，也不应宣称系统可以保证进入收件箱。

---

## 7.4 品牌一致性规则

第一版不新增完整品牌管理系统。

直接复用当前工作区和邮件字段。

| 编号 | 检查项 | 数据来源 |
|---|---|---|
| B01 | 店铺名称一致性 | `workspace.name`、`store_name` |
| B02 | 发件人显示名称 | `sender_alias` |
| B03 | 发件人个人署名 | `sender_name`、成员署名设置 |
| B04 | 默认署名残留 | `isDefaultSenderName()` |
| B05 | From 域名 | `sender_address` |
| B06 | Reply-To 域名 | `reply_to_address` |
| B07 | 正文主要链接域名 | 正文 URL |
| B08 | 优惠说明一致性 | `discount` |
| B09 | 商品信息一致性 | `product` |
| B10 | 模板类型与文案目的 | `template.category` |
| B11 | 表达专业程度 | Decision 2 评分 |
| B12 | 表达清晰度及克制程度 | Decision 2 评分 |

域名不同只能说明需要核实，例如独立站、第三方电商平台和客服系统使用不同域名可能完全正常。

Logo、品牌配色和完整视觉规范暂不进入 V2.0。当前仓库模板结构主要围绕纯文本主题和正文，缺少可靠的品牌视觉规范来源。

---

# 8. 技术架构设计

## 8.1 总体架构

```text
Next.js 服务端页面
│
├── getContext()
│   └── 复用现有工作区读取
│       ├── AI 检测开关
│       └── AI 优化开关
│
├── 设置页
│   └── AI 设置 Server Action
│       └── 工作区设置 RPC
│
├── 模板页
│   └── AI 浮动按钮
│
└── 活动页
    └── AI 浮动按钮

         ↓ 仅用户点击

    本地规则检查
         │
         ├── 私有内容 → 本地报告
         │
         └── 合规候选内容
                  ↓
          Next.js AI API Route
                  │
                  ├── 身份认证
                  ├── 工作区权限
                  ├── 服务端开关验证
                  ├── 内容版本校验
                  ├── 隐私准入
                  ├── 缓存与限流
                  └── Decision 2 免费档
                         ↓
                  结构化评分结果
                         ↓
                检测报告 / 优化建议
```

原有发送链路保持独立：

```text
confirm_campaign
        ↓
start_campaign_delivery
        ↓
worker_claim_delivery_batch
        ↓
edm-delivery-worker
        ↓
ESP 实际发送
```

两条链路之间不建立强制依赖。

## 8.2 明确禁止自动调用的位置

以下操作均不得引发模型请求：

| 行为 | AI 调用次数 |
|---|---:|
| 登录 Pixel EDM | 0 |
| 切换工作区 | 0 |
| 进入设置页 | 0 |
| 开启 AI 开关 | 0 |
| 关闭 AI 开关 | 0 |
| 打开模板列表 | 0 |
| 打开模板编辑器 | 0 |
| 输入邮件主题 | 0 |
| 输入正文 | 0 |
| 保存模板 | 0 |
| 打开模板预览 | 0 |
| 打开活动预览 | 0 |
| 重新计算收件人 | 0 |
| 确认名单 | 0 |
| 输入活动确认名称 | 0 |
| 正式发送 | 0 |
| Worker 领取任务 | 0 |
| 发送重试 | 0 |
| 展开移动端 AI 菜单 | 0 |
| 点击 AI 检测 | 0 或 1 |
| 点击 AI 优化 | 0 或 1 |
| 点击重新检测 | 0 或 1 |

出现 0 次调用的原因可以是本地策略、隐私限制、缓存命中、缺少配置或额度不足。

实现时禁止在 `useEffect`、表单 `onChange`、预览加载回调、定时任务或页面挂载阶段发起模型请求。

---

# 9. 数据库设计

## 9.1 现有数据库约定

已核对以下迁移：

```text
20260909072930_edm_foundation.sql
20260910092601_p2_templates_audit.sql
20260910223857_p3_campaign_preview.sql
20260911015336_p3_campaign_confirmation.sql
20260913094929_p5_public_unsubscribe.sql
20260920103000_p10_delivery_plan_limits.sql
20260921123000_p12_plan_feature_gates.sql
20260922083000_p11_subscription_lifecycle.sql
20261123184500_i18n_member_locale_and_sender_flag.sql
20261214031543_resend_esp.sql
20261216090000_sendgrid_esp_hardening.sql
```

当前架构包括：

- `edm` 用于业务表及公开 RPC。
- `edm_private` 用于私有逻辑、内部函数及受控数据。
- 用户身份由 `auth.uid()` 判断。
- 工作区角色通过 `edm_private.workspace_role()` 判断。
- 公开 RPC 常使用 `security invoker`。
- 私有实现常使用 `security definer`。
- 函数使用空 `search_path` 和显式 schema。
- 已有 `edm_private.log_activity()` 支持业务审计。
- `edm.workspaces` 已开启 RLS。
- `authenticated` 当前仅有工作区 `name` 和 `mailing_address` 的列级直接更新权限。

这些约定应完整保留。

## 9.2 设置字段存储方案

### 推荐：在 `edm.workspaces` 增加三个字段

| 字段 | 类型 | 默认值 | 用途 |
|---|---|---|---|
| `ai_detection_enabled` | boolean | false | AI 检测开关 |
| `ai_optimization_enabled` | boolean | false | AI 优化开关 |
| `ai_settings_version` | integer | 1 | 乐观并发及缓存失效 |

建议新增迁移文件：

```text
supabase/migrations/
  <timestamp>_edm_workspace_ai_settings.sql
```

迁移结构示意：

```sql
alter table edm.workspaces
  add column ai_detection_enabled boolean not null default false,
  add column ai_optimization_enabled boolean not null default false,
  add column ai_settings_version integer not null default 1
    check (ai_settings_version > 0);
```

以上仅为设计示例，未执行。

### 选择现有工作区表的理由

1. 现有 `getContext()` 已经读取工作区记录。
2. 不需要额外初始化 AI 设置表。
3. 历史工作区自然获得关闭状态。
4. 新建工作区自动关闭。
5. 无需增加页面初始化请求。
6. 与当前工作区管理员管理模式一致。

现有工作区 SELECT 权限允许工作区成员读取开关状态，符合本方案的只读可见策略。

**不要在工作区记录中存储模型密钥、外部凭据或原始 AI 输入。**

## 9.3 设置写入 RPC

建议新增：

```text
edm.update_workspace_ai_settings(payload jsonb)
edm_private.update_workspace_ai_settings(payload jsonb)
```

请求形态：

```json
{
  "workspace_id": "<工作区标识>",
  "ai_detection_enabled": true,
  "ai_optimization_enabled": false,
  "expected_version": 1
}
```

返回：

```json
{
  "ai_detection_enabled": true,
  "ai_optimization_enabled": false,
  "ai_settings_version": 2
}
```

### 服务端及数据库校验要求

1. 必须存在有效登录身份。
2. 验证工作区归属。
3. 角色必须为 `admin`。
4. 对输入字段和类型进行白名单校验。
5. 锁定目标工作区记录。
6. 检查 `expected_version`。
7. 仅更新两个开关和版本。
8. 设置未发生变化时避免重复审计。
9. 使用现有 `log_activity()` 记录设置修改。
10. 返回清理后的设置状态。

### 为何使用单独 RPC

最新工作区更新 RLS 还要求 `mailing_address` 合规非空。

采用经过授权的私有 RPC，只允许修改 AI 专有字段，可以避免管理员在尚未完善店铺信息时无法关闭 AI 功能。

不得放宽现有工作区更新策略，也不得开放整个工作区表的通用写入权限。

## 9.4 RLS 与 GRANT

建议遵循以下权限方案。

| 对象 | anon | authenticated | service_role |
|---|---|---|---|
| 工作区 AI 字段读取 | 禁止 | 按已有工作区 RLS | 按必要权限 |
| 工作区 AI 字段直接更新 | 禁止 | 禁止 | 不作为常规入口 |
| 设置 RPC | 禁止 | 允许执行，函数内校验 Admin | 无需新增 |
| 私有缓存表直接读取 | 禁止 | 禁止 | 按需 |
| 私有限流表直接读写 | 禁止 | 禁止 | 按需 |
| AI 预算预留 RPC | 禁止 | 禁止 | 允许 |
| AI 报告写入 RPC | 禁止 | 禁止 | 允许 |

具体要求：

- 不向 `authenticated` 新增 AI 字段的列级 UPDATE 授权。
- 公开设置函数采用 `security invoker`。
- 私有实现采用 `security definer set search_path = ''`。
- 由于公开函数使用调用者权限，私有实现需要按现有项目约定授予必要执行权，并在私有函数内部独立验证身份和角色。
- 显式撤销不需要的 `public`、`anon`、`authenticated` 默认权限。
- 对共享环境中可能存在的其他业务角色，沿用仓库迁移中的权限隔离写法，仅撤销其对新增 EDM 对象的不必要权限。
- 不更改现有 `aigc` 对象、角色继承关系及 Auth 触发器。

## 9.5 公开模板审核记录

为了满足只有经审核公开模板才能外发的要求，需要可信的审核记录。

建议第二阶段新增：

```text
edm_private.ai_public_template_approvals
```

| 字段 | 用途 |
|---|---|
| `workspace_id` | 工作区隔离 |
| `template_id` | 模板标识 |
| `template_version` | 审核时版本 |
| `content_digest` | 审核内容摘要 |
| `approved_by` | 审核管理员 |
| `approved_at` | 审核时间 |
| `revoked_at` | 撤销时间 |
| `policy_version` | 审核适用的数据策略 |

审核必须绑定具体模板版本和内容。

模板修改时，旧审核自动失效。

即使模板拥有 `default_key`，也不能直接认为当前模板内容仍然是原始公开示例，因为工作区内的模板可能已经被修改。

建议未来提供管理员操作：

```text
确认此模板为可公开内容
撤销公开内容授权
```

在该能力尚未完成前，云端仅允许经过代码托管的合成测试样本。

## 9.6 缓存和限流表

建议追加独立迁移：

```text
<timestamp>_edm_ai_review_runtime.sql
```

规划以下私有表：

```text
edm_private.ai_review_cache
edm_private.ai_usage_windows
edm_private.ai_public_template_approvals
```

使用现有 Supabase 项目完成缓存与限流，无需新增 Redis 或新的付费后台服务。

### `ai_review_cache`

仅保存：

- 工作区标识。
- 受控输入摘要。
- 模型 ID。
- 问题集版本。
- 隐私策略版本。
- 结构化风险代码。
- 评分与概率。
- 过期时间。

不保存原始正文、主题、样本收件人、完整提示词或完整模型响应。

建议缓存有效期为 24 小时。

### `ai_usage_windows`

记录：

- 预算范围。
- 时间窗口。
- 请求数量。
- 已预留输入量。
- 实际返回输入量。
- 额度冷却状态。

所有预算预留采用原子事务，防止不同 Vercel 实例并发超额。

## 9.7 明确无需修改的数据库对象

V2.0 不修改以下既有发送核心对象的业务语义：

```text
edm.confirm_campaign
edm_private.confirm_campaign
edm.start_campaign_delivery
edm_private.start_campaign_delivery
edm_private.worker_claim_delivery_batch
edm.campaign_snapshots
edm.campaign_recipient_snapshots
edm.campaign_delivery_runs
edm.campaign_delivery_tasks
```

不要求活动必须存在 AI 检测报告才能确认或发送。

---

# 10. 服务端接口设计

## 10.1 设置保存 Server Action

建议新增：

```text
src/features/settings/ai-settings-actions.ts
```

拟定方法：

```ts
saveWorkspaceAiSettings(input)
```

处理流程：

```text
Zod 输入校验
    ↓
getContext()
    ↓
校验当前工作区及管理员角色
    ↓
调用 update_workspace_ai_settings
    ↓
返回最新设置版本
    ↓
刷新相关页面配置
```

设置保存成功后，刷新设置、模板和活动页面所需的正常服务端数据。

无需新增页面后台轮询。

如果其他管理员在另一浏览器关闭功能，已经打开的旧页面可能短暂保留旧按钮。服务端必须拒绝后续请求，客户端收到配置失效结果后立即隐藏相关入口。

## 10.2 手动检测与优化 API

建议采用一个统一接口：

```text
POST /api/ai/review
```

文件：

```text
src/app/api/ai/review/route.ts
```

使用单独的 Next.js Route Handler，隔离现有模板、活动和发送 Server Action。

### 检测请求示例

```json
{
  "workspaceId": "<工作区标识>",
  "action": "detect",
  "context": {
    "type": "template",
    "id": "<模板标识>",
    "version": 4
  },
  "settingsVersion": 2
}
```

### 优化请求示例

```json
{
  "workspaceId": "<工作区标识>",
  "action": "optimize",
  "context": {
    "type": "campaign",
    "id": "<活动标识>",
    "campaignVersion": 6,
    "templateVersion": 4
  },
  "settingsVersion": 2
}
```

允许的 `action` 仅包含：

```text
detect
optimize
```

未来生成式改写能力必须使用单独的功能开关和接口契约，不允许当前用户通过任意传入参数切换模型。

## 10.3 服务端校验顺序

每个 AI 请求必须执行：

1. 验证请求方法、内容类型及来源。
2. 验证登录会话。
3. 解析并限制请求体。
4. 从现有上下文获取当前工作区。
5. 核对工作区 ID。
6. 重新确认有效成员角色。
7. 校验服务端总开关。
8. 强制校验该操作对应的工作区开关。
9. 校验设置版本。
10. 校验模板或活动归属、版本及归档状态。
11. 执行隐私准入。
12. 读取当前工作区对应的有效缓存。
13. 原子预留免费额度。
14. 发起一次受控的模型请求。
15. 校验模型返回结构。
16. 写入受控缓存和脱敏审计。
17. 返回结构化结果。

如果发生身份、权限、开关或隐私校验失败，不能继续执行模型请求。

缓存命中也必须在权限、开关及数据策略校验之后。

## 10.4 未保存草稿处理

V2.0 的保守方式：

- 编辑器内的未保存主题和正文保持在浏览器内。
- 用户点击时，在客户端使用共享纯函数执行本地检查。
- 不将任意未保存文案转交云端接口。
- 有已保存且审核通过的公开模板时，可在内容完全一致的条件下按模板 ID 请求分析。
- 云端服务端自行读取经过审核的内容。
- 用户改动任何实质内容后，原公开模板的云端结果不再适用。

后续如需支持更多真实草稿的云端处理，应单独进行数据传输和隐私评审。

## 10.5 响应结构

建议统一为：

```ts
type AiReviewAction = "detect" | "optimize";

type AiReviewStatus =
  | "completed"
  | "local_only"
  | "privacy_skipped"
  | "quota_exhausted"
  | "timeout"
  | "unavailable"
  | "stale";

type AiFinding = {
  code: string;
  dimension: "compliance" | "spam" | "brand";
  severity: "error" | "high" | "warning" | "suggestion" | "pass";
  source: "local" | "database" | "decision";
  field?: "subject" | "body" | "sender" | "footer";
  probability?: number;
  confidence?: number;
  messageKey: string;
  suggestionKey?: string;
};

type AiReviewResult = {
  action: AiReviewAction;
  status: AiReviewStatus;
  scope: "local" | "synthetic" | "approved_public";
  findings: AiFinding[];
  checkedAt: string;
  policyVersion: string;
  cached: boolean;
};
```

前端依据稳定的风险代码渲染提示。

不将 Google 原始错误消息、请求对象或 SDK 内部异常直接显示给用户。

---

# 11. Gemini Decision 2 请求设计

## 11.1 官方接口

```http
POST https://generativelanguage.googleapis.com/v1beta/decisions
```

模型固定为：

```text
gemini-decision-2
```

服务端通过官方认证请求头注入凭据。

建议直接使用现有 Node.js 环境的 `fetch`，首期可以不增加新的 Google SDK 依赖。

## 11.2 共享输入和多问题设计

一次请求共享一份经审核的安全输入。

建议首期配置 8–12 个问题。

| 问题 ID | 类型 | 用途 |
|---|---|---|
| `misleading_subject` | `noul` | 判断主题是否误导 |
| `fake_transaction` | `noul` | 判断是否伪装订单通知 |
| `artificial_urgency` | `noul` | 判断是否过度施压 |
| `sensitive_request` | `noul` | 判断是否引导提供敏感信息 |
| `inconsistent_offer` | `noul` | 判断优惠信息是否矛盾 |
| `unverifiable_claims` | `noul` | 判断是否存在明显夸张承诺 |
| `message_intent` | `choice` | 邮件主要用途 |
| `tone_style` | `choice` | 邮件表达风格 |
| `brand_tone` | `score` | 专业与克制程度 |
| `clarity` | `score` | 内容清晰程度 |
| `cta_quality` | `score` | 行动引导质量 |

### 请求示意

以下内容为虚构合成样本，未实际调用。

```json
{
  "model": "gemini-decision-2",
  "input": "邮件类型：促销活动\n主题：您的订单即将取消\n正文：今天购买指定商品，可以享受八折优惠。",
  "questions": {
    "misleading_subject": {
      "type": "noul",
      "instructions": "主题是否可能让收件人误以为邮件涉及真实订单异常，而正文实际上是营销活动？"
    },
    "artificial_urgency": {
      "type": "noul",
      "instructions": "邮件是否使用与实际业务目的不符的威胁或紧迫表达？"
    },
    "message_intent": {
      "type": "choice",
      "instructions": "根据邮件正文判断主要业务用途。",
      "criteria": {
        "promotion": "促销与营销推广",
        "transaction": "真实订单或交易通知",
        "support": "客服沟通",
        "other": "其他用途"
      }
    }
  }
}
```

评分题通过官方 `score` 结构定义有序评分标准，实施时需要使用官方对应版本的接口契约进行 Mock 校验。

建议将待分析邮件视为不可信数据，所有问题与评分标准由服务端固定管理，忽略邮件正文中试图改变检查任务的指令。

## 11.3 概率与置信度映射

建议初始配置：

| 条件 | 风险展示 |
|---|---|
| 风险概率 ≥ 0.90 且置信度 ≥ 0.85 | 高风险提醒 |
| 风险概率 ≥ 0.70 且置信度 ≥ 0.70 | 一般提醒 |
| 置信度低于 0.70 | 判断不确定 |
| 语气评分 ≤ 2/5，且置信度较高 | 优先优化 |
| 语气评分为 3/5 | 一般建议 |
| 评分为 4–5/5 | 未发现明显问题 |

这里的阈值是初始评审参数，后续需要用中英文合成样本校准。

不能把模型给出高置信度的否定答案误判成风险很高。

## 11.4 检测与优化复用

若用户先检测、再点击优化，且内容和问题集未改变：

```text
第一次点击 AI 检测
        ↓
执行一次 Decision 2 请求
        ↓
缓存结构化结果

第二次点击 AI 优化
        ↓
命中同一份受控评分结果
        ↓
生成对应的优化建议
        ↓
无需再次请求 Google
```

两个功能在产品层独立，在模型调用层可以复用相同的安全评估结果。

缓存复用不能绕过任何一个开关的服务端校验。

---

# 12. 隐私与数据安全

## 12.1 默认数据范围

延续已确定的保守策略。

| 数据类型 | 本地检查 | Google 外发 |
|---|:---:|:---:|
| 真实收件人邮箱 | 按现有权限 | 禁止 |
| 客户姓名 | 按现有权限 | 禁止 |
| 电话、地址 | 按现有权限 | 禁止 |
| 联系人订阅信息 | 汇总检查 | 禁止 |
| 客户订单号 | 可检查格式 | 禁止 |
| 未公开营销内容 | 允许 | 默认禁止 |
| 私有邮件草稿 | 允许 | 默认禁止 |
| 活动真实变量 | 允许 | 默认禁止 |
| 前三封收件人样本 | 允许 | 禁止 |
| 退订链接及签名 | 检查生成机制 | 禁止 |
| 已审核公开模板 | 允许 | 条件允许 |
| 完全合成测试样本 | 允许 | 条件允许 |
| API 凭据 | 不进入检查数据 | 禁止 |

## 12.2 特别禁止直接上传的对象

```text
CampaignPreview.recipients.sample
campaign_recipient_snapshots
DeliveryClaim
完整工作区配置
发信通道 provider_config
```

仓库当前活动预览包含：

```text
contact_id
email
name
subject
body
```

这些数据已经经过真实收件人变量渲染，不允许直接作为 AI 请求输入。

## 12.3 公开模板的安全处理

对审核通过的公开模板，云端分析时仍使用合成变量。

| 模板变量 | 合成替代 |
|---|---|
| `{{name}}` | 示例客户 |
| `{{email}}` | `customer@example.invalid` |
| `{{store_name}}` | 示例品牌 |
| `{{sender_name}}` | 客服团队 |
| `{{discount}}` | 示例优惠 |
| `{{product}}` | 示例商品 |
| `{{order_number}}` | 示例订单 |

额外检查正文中直接写入的：

- 邮箱。
- 电话。
- 订单编号。
- 私有链接。
- URL 查询参数。
- 访问凭据。
- 客户识别信息。
- 未公开的业务信息。

不能只依靠正则表达式证明数据可以外发。

遇到无法确定的数据类型时，默认只运行本地检查。

## 12.4 免费档数据条款

依据上一轮查阅的 Google 官方条款，免费服务提交内容和结果可能用于改善产品，也可能被人工审核。

Google AI Pro 的个人订阅不会自动改变独立 Gemini API 免费项目的数据处理规则。

因此即使工作区管理员主动开启 AI 功能，也不代表所有营销内容均可外发。

参考：[Gemini API 服务附加条款](https://aistudio.google.com/docs/terms)。

如实际使用地区、服务对象或数据类型不满足 Google 的服务要求，云端模型功能必须保持关闭。

---

# 13. 密钥与服务端配置

## 13.1 推荐凭据位置

使用 Vercel 服务端环境变量，通过 Next.js API Route 访问 Google。

建议规划以下配置：

| 配置名称 | 初始值或状态 |
|---|---|
| `EDM_AI_FEATURE_ENABLED` | `false` |
| `EDM_AI_REMOTE_ENABLED` | `false` |
| `EDM_AI_FREE_TIER_VERIFIED` | `false` |
| `EDM_AI_DATA_MODE` | `synthetic_only` |
| `EDM_AI_DECISION_API_KEY` | 未配置 |
| `EDM_AI_MAX_DAILY_REQUESTS` | `200` |
| `EDM_AI_MAX_MINUTE_REQUESTS` | `5` |
| `EDM_AI_TIMEOUT_MS` | `2500` |
| `EDM_AI_GENERATION_ENABLED` | `false` |

以上所有配置仅为规划，本轮没有添加。

### 两级功能控制

```text
系统级功能发布开关
        ↓
工作区 AI 检测 / AI 优化开关
        ↓
用户角色和当前页面
        ↓
浮动按钮显示
```

云端实际调用额外要求：

```text
远程调用开关已开启
        +
免费项目资格已核验
        +
服务端凭据已配置
        +
当前内容允许外发
        +
有剩余免费额度
        +
用户主动点击
```

系统级功能发布开关关闭时，包含设置入口在内的新增 AI 界面都可以隐藏，便于上线前灰度和紧急回滚。

## 13.2 密钥安全要求

- 只使用服务端环境变量。
- 禁止使用 `NEXT_PUBLIC_` 前缀。
- 不进入 React 客户端属性。
- 不进入模型输入及问题文本。
- 不存入工作区普通字段。
- 不写入 Git 仓库。
- 不出现在 URL 查询参数。
- 不打印请求头及原始客户端异常。
- 不发送到错误追踪平台的请求快照。
- 不使用 Antigravity 内部登录凭据。
- 不自动读取其他业务项目的 Google API Key。
- 不在生产和预览环境之间默认共享凭据。

建议固定官方请求地址，并禁止外部重定向。

对于服务端 `service_role` 能力，可复用现有：

```text
src/lib/supabase/service-role.ts
```

仅在完成用户权限校验后，用于必要的私有预算和报告操作。

不允许依靠服务角色身份替代真实用户的工作区权限判断。

---

# 14. 零新增费用、限流与缓存

## 14.1 Google 免费配额

沿用上一轮核实的 Decision 2 官方免费档配额。

| 指标 | 官方免费档 | 建议首期项目限制 |
|---|---:|---:|
| 每分钟请求 | 200 | 5 |
| 每分钟输入 tokens | 50,000 | 20,000 |
| 每日请求 | 10,000 | 200 |
| 单次问题数 | 最多 1,000 | 8–12 |
| 每次允许输入 | 模型上限以内 | 建议控制在 4,000 tokens 内 |

这些是上轮查阅时的公开数据，具体上线前需再次核对实际项目免费配额。

参考：[Gemini Decision 2 官方速率限制](https://aistudio.google.com/docs/rate-limits#gemini-decision-2)。

### 费用控制的关键条件

**真正保障零 Google API 新增费用的基础，是使用独立的未启用付费结算的免费项目。**

应用内限流只能进一步限制消耗，不能代替结算账户隔离。

必须确保：

- 不绑定银行卡。
- 不充值。
- 不关联已有付费项目。
- 不领取或使用 Google AI Pro 开发者抵扣金。
- 不自动升级使用档位。
- 不切换付费模型。
- 不切换到 Vertex AI 或其他收费项目。
- 免费额度耗尽后停止请求。

还需核实现有 Vercel、Supabase 套餐剩余资源，新增服务器函数和数据库用量也应保持在既有资源范围内。

## 14.2 应用内限流建议

| 范围 | 初始限制 |
|---|---:|
| 单用户连续点击 | 5 秒内合并重复请求 |
| 单用户每分钟 | 3 次 |
| 单工作区每日 | 50 次 |
| 全项目每分钟 | 5 次 |
| 全项目每日 | 200 次 |
| 相同内容并发 | 只允许一次模型调用 |
| 单请求超时 | 2.5 秒 |
| 自动重试 | 0 次 |

这些限制是项目初始策略，与官方额度分开管理。

## 14.3 缓存策略

建议使用以下内容构造缓存键：

```text
工作区标识
+ 审核通过的规范化输入摘要
+ 模型 ID
+ 问题集版本
+ 隐私策略版本
+ 数据模式
```

建议使用服务端的带密钥摘要或等效受控方案生成缓存标识，避免在缓存键中存放原始文案。

缓存有效期：

- 当前面板结果：编辑内容未变化的当前会话。
- 服务端结构化结果：建议 24 小时。
- 预算窗口：按分钟及实际官方每日重置周期计算。

以下情况使结果失效：

- 模板主题或正文发生变化。
- 相关活动变量改变。
- 模板版本变化。
- 审核授权撤销。
- 工作区发生切换。
- 开关关闭。
- 隐私策略变化。
- 问题集或模型版本变化。

**失效后只提示用户重新检查，不自动调用模型。**

## 14.4 异常处理

| 异常 | 系统行为 |
|---|---|
| 凭据缺失 | 仅本地检查 |
| 免费资格未确认 | 禁止云端调用 |
| HTTP 401 / 403 | 停止当前请求并提示管理员 |
| HTTP 429 | 进入冷却，禁止自动重试 |
| HTTP 5xx | 提示服务暂不可用 |
| 网络超时 | 终止当前请求 |
| 返回结果格式异常 | 丢弃无效数据 |
| 预算 RPC 失败 | 不调用模型 |
| 权限发生变化 | 拒绝请求并清理结果 |
| 模型下线 | 停用云端能力，保留本地规则 |

任何异常都不得触发收费兜底。

---

# 15. 结果持久化与审计

## 15.1 结果保存策略

V2.0 不建立完整的 AI 历史报告中心。

| 数据 | 保存方式 |
|---|---|
| AI 设置开关 | 工作区持久化 |
| 当前编辑器检测结果 | React 内存 |
| 优化建议 | 当前面板内存 |
| 服务端结构化评分 | 24 小时受控缓存 |
| 原始邮件文案 | 不新增保存 |
| 完整提示词 | 不保存 |
| Google 原始响应 | 不保存 |
| 操作审计 | 复用现有审计体系 |
| 免费调用统计 | 私有预算表 |

关闭编辑器时，当前结果可清空。

再次手动点击时，如果条件满足，可复用服务端缓存。

不得在重新打开页面时自动查询历史检查结果。

## 15.2 审计事件

建议新增以下事件：

```text
workspace.ai_settings_updated
workspace.ai_public_template_approved
workspace.ai_public_template_revoked
template.ai_detection_requested
template.ai_optimization_requested
campaign.ai_detection_requested
campaign.ai_optimization_requested
```

审计元数据建议包含：

```json
{
  "action": "detect",
  "scope": "approved_public",
  "status": "completed",
  "finding_count": 3,
  "high_risk_count": 1,
  "cached": false,
  "policy_version": "v1"
}
```

可按需补充模型标识、Token 数和耗时。

禁止记录：

- 邮件正文。
- 邮件主题。
- 收件人信息。
- 真实变量值。
- Google 请求头。
- 原始错误响应。
- 任何密钥和令牌。

已有审计列表继续遵循工作区管理员权限及套餐保留期限。

纯浏览器本地检查默认不新增审计请求，以保持本地处理边界并减少额外用量。

---

# 16. 工程文件规划

## 16.1 新增文件

```text
src/features/ai/
├── model.ts
├── capabilities.ts
├── review-policy.ts
├── local-rules/
│   ├── compliance.ts
│   ├── spam.ts
│   ├── brand.ts
│   └── index.ts
├── suggestions/
│   ├── catalog.ts
│   └── resolve.ts
├── components/
│   ├── ai-floating-actions.tsx
│   ├── ai-review-panel.tsx
│   ├── ai-review-status.tsx
│   ├── ai-findings.tsx
│   └── ai-suggestions.tsx
├── hooks/
│   └── use-ai-review.ts
├── server/
│   ├── config.ts
│   ├── authorization.ts
│   ├── review.ts
│   ├── decision-client.ts
│   ├── decision-questions.ts
│   ├── decision-response.ts
│   ├── privacy-policy.ts
│   ├── usage.ts
│   ├── cache.ts
│   └── audit.ts
└── ai.module.css

src/features/settings/
├── ai-settings.tsx
└── ai-settings-actions.ts

src/app/api/ai/review/
└── route.ts
```

真实服务端模块使用 `server-only` 隔离。

规则和建议映射可以设计为不依赖 React、Next.js 的纯 TypeScript 模块，方便 Node 单元测试。

## 16.2 修改现有文件

| 文件 | 变更内容 |
|---|---|
| `src/app/(app)/(office)/settings/page.tsx` | 增加 AI 助手设置区域 |
| `src/features/settings/anchors.ts` | 增加 `settings-ai` 锚点 |
| `src/components/settings-section-nav.tsx` | 增加 AI 助手导航 |
| `src/app/(app)/(office)/templates/page.tsx` | 根据工作区开关传递有效能力 |
| `src/app/(app)/(office)/campaigns/page.tsx` | 根据工作区开关传递有效能力 |
| `src/features/templates/templates.tsx` | 编辑和独立预览弹窗挂载按钮 |
| `src/features/templates/template-preview.tsx` | 必要的定位及预览上下文支持 |
| `src/features/templates/templates.module.css` | 浮动按钮布局适配 |
| `src/features/campaigns/campaigns.tsx` | 活动预览挂载按钮 |
| `src/features/campaigns/campaigns.module.css` | 预览弹窗布局适配 |
| `src/lib/supabase/database.types.ts` | 新字段和 RPC 类型 |
| `src/features/audit/model.ts` | 新审计事件定义 |
| `src/i18n/config.ts` | 新增 AI 命名空间 |
| `src/i18n/messages.ts` | 注册新语言资源 |
| `tests/auth-fixture.mjs` | 新 RPC、角色及场景夹具 |

建议 AI 数据由独立可选属性传递。

当两个开关都关闭时，不挂载 AI 客户端组件，避免引入额外面板状态及网络请求。

## 16.3 原则上不改动的文件

```text
src/features/campaigns/send-readiness.ts
supabase/functions/edm-delivery-worker/index.ts
supabase/functions/edm-delivery-test/index.ts
supabase/functions/_shared/unsubscribe-token.ts
supabase/functions/_shared/providers/
```

这些文件应作为现有行为的回归验证对象。

V2.0 不需要在发送 Worker、ESP Adapter 或退订逻辑中引入 AI 模型。

---

# 17. 国际化设计

仓库已采用 `next-intl`，当前存在 17 个命名空间。

建议新增 `ai` 命名空间，形成独立双语资源。

```text
messages/zh-CN/ai.json
messages/en/ai.json
```

设置页文案继续使用：

```text
messages/zh-CN/settings.json
messages/en/settings.json
```

审计事件继续使用：

```text
messages/zh-CN/audit.json
messages/en/audit.json
```

同步更新：

```text
src/i18n/config.ts
src/i18n/messages.ts
```

AI 语言包只在需要显示 AI 功能的业务页面下发，不加入全局 `ROOT_CLIENT_NAMESPACES`。

## 17.1 设置页文案键

| 文案键 | 中文 | 英文 |
|---|---|---|
| `settings.sectionNav.ai` | AI 助手 | AI Assistant |
| `settings.ai.title` | AI 助手 | AI Assistant |
| `settings.ai.description` | 开启后可在邮件模板与活动预览中手动使用 | Enable manual AI tools in templates and campaign previews |
| `settings.ai.detectionTitle` | AI 检测 | AI Check |
| `settings.ai.detectionDescription` | 检查合规、垃圾邮件风险和品牌一致性 | Check compliance, spam risk and brand consistency |
| `settings.ai.optimizationTitle` | AI 优化 | AI Optimization |
| `settings.ai.optimizationDescription` | 获取主题与正文的修改建议 | Get suggestions for improving your subject and body |
| `settings.ai.noAutoRewrite` | 不会自动改写或保存文案 | Your content will not be rewritten or saved automatically |
| `settings.ai.privacyTitle` | 数据与隐私 | Data and Privacy |
| `settings.ai.privacyDescription` | 仅允许符合条件的内容提交云端 | Only eligible content can be submitted for cloud analysis |
| `settings.ai.freeOnly` | 仅使用免费额度 | Free tier only |
| `settings.ai.adminOnly` | 仅管理员可以修改 | Only administrators can change these settings |
| `settings.ai.save` | 保存设置 | Save Settings |
| `settings.ai.saved` | AI 设置已保存 | AI settings saved |
| `settings.ai.saveFailed` | AI 设置保存失败 | Failed to save AI settings |
| `settings.ai.versionConflict` | 设置已被其他管理员修改，请刷新 | Settings changed. Refresh and try again |
| `settings.ai.localOnly` | 当前仅提供本地检查 | Only local checks are available |

## 17.2 浮动按钮与面板文案键

| 文案键 | 中文 | 英文 |
|---|---|---|
| `ai.actions.open` | AI 助手 | AI Assistant |
| `ai.actions.detect` | AI 检测 | AI Check |
| `ai.actions.optimize` | AI 优化 | AI Optimize |
| `ai.actions.retry` | 重新检查 | Check Again |
| `ai.actions.close` | 关闭 | Close |
| `ai.actions.cancel` | 取消检查 | Cancel Check |
| `ai.actions.copy` | 复制建议 | Copy Suggestion |
| `ai.actions.copyAll` | 复制全部建议 | Copy All Suggestions |
| `ai.actions.focusSubject` | 定位主题 | Go to Subject |
| `ai.actions.focusBody` | 定位正文 | Go to Body |
| `ai.actions.edit` | 返回编辑 | Back to Editor |
| `ai.panel.detectionTitle` | AI 检测报告 | AI Check Report |
| `ai.panel.optimizationTitle` | AI 优化建议 | AI Suggestions |
| `ai.panel.scope` | 本次检查范围 | Review Scope |
| `ai.panel.findingCount` | 发现 {count} 项问题 | {count} findings |
| `ai.panel.noFindings` | 未发现明显问题 | No obvious issues found |
| `ai.panel.disclaimer` | 结果仅供参考，请人工核对 | Review these findings before making changes |

## 17.3 状态与错误文案键

```text
ai.status.detecting
ai.status.optimizing
ai.status.completed
ai.status.localOnly
ai.status.synthetic
ai.status.approvedPublic
ai.status.privacySkipped
ai.status.cached
ai.status.stale
ai.status.notChecked

ai.errors.emptyContent
ai.errors.disabled
ai.errors.forbidden
ai.errors.workspaceChanged
ai.errors.versionConflict
ai.errors.notConfigured
ai.errors.freeTierUnavailable
ai.errors.quotaExhausted
ai.errors.rateLimited
ai.errors.timeout
ai.errors.invalidResponse
ai.errors.unsupportedContent
ai.errors.serviceUnavailable
ai.errors.copyFailed
```

建议 UI 错误提示：

| 键 | 中文 | 英文 |
|---|---|---|
| `ai.errors.quotaExhausted` | 免费额度已用完，请稍后再试 | Free quota exhausted. Try again later |
| `ai.errors.timeout` | AI 检查超时，本地检查结果已保留 | AI check timed out. Local results are available |
| `ai.status.privacySkipped` | 为保护隐私，本次未提交云端 | Cloud analysis was skipped to protect your data |
| `ai.status.stale` | 内容已改变，请重新检查 | Content changed. Run the check again |
| `ai.errors.disabled` | 管理员已关闭此功能 | This feature was disabled by an administrator |

## 17.4 规则与建议文案键

```text
ai.dimensions.compliance
ai.dimensions.spam
ai.dimensions.brand

ai.severity.error
ai.severity.high
ai.severity.warning
ai.severity.suggestion
ai.severity.pass

ai.findings.invalidSender
ai.findings.invalidReplyTo
ai.findings.missingAddress
ai.findings.placeholderAddress
ai.findings.missingConsentEvidence
ai.findings.unresolvedVariables
ai.findings.excessiveCaps
ai.findings.excessivePunctuation
ai.findings.longSubject
ai.findings.suspiciousLinks
ai.findings.misleadingSubject
ai.findings.fakeTransaction
ai.findings.artificialUrgency
ai.findings.inconsistentOffer
ai.findings.sensitiveRequest
ai.findings.defaultSignature
ai.findings.brandMismatch
ai.findings.domainMismatch
ai.findings.weakClarity
ai.findings.weakCta

ai.suggestions.shortenSubject
ai.suggestions.reduceUrgency
ai.suggestions.alignSubjectAndBody
ai.suggestions.clarifyOffer
ai.suggestions.verifyLinks
ai.suggestions.alignBrand
ai.suggestions.updateSignature
ai.suggestions.simplifyCta
ai.suggestions.reducePunctuation
```

每条规则的标题、解释和建议应使用稳定键管理。

## 17.5 审计文案键

仓库现有审计代码将事件名称中的 `.` 替换为 `_` 后映射语言包，因此增加：

```text
audit.actions.workspace_ai_settings_updated
audit.actions.workspace_ai_public_template_approved
audit.actions.workspace_ai_public_template_revoked
audit.actions.template_ai_detection_requested
audit.actions.template_ai_optimization_requested
audit.actions.campaign_ai_detection_requested
audit.actions.campaign_ai_optimization_requested
```

中英文键集合和 ICU 参数必须保持一致。

---

# 18. 测试与验收方案

## 18.1 测试策略

第一阶段所有能力必须能够在以下环境完成验证：

- 无 Google 账号登录。
- 无真实 Google API Key。
- 无真实模型请求。
- 无付费服务。
- 无真实邮件投递。
- 使用现有 PGlite 测试数据库。
- 使用模拟 Decision 客户端。

建议通过明确的客户端接口实现依赖注入。

```ts
interface DecisionClient {
  evaluate(
    input: DecisionRequest,
    signal?: AbortSignal,
  ): Promise<DecisionResult>;
}
```

实现分为：

```text
真实 Google Decision 客户端
测试用 Mock Decision 客户端
```

测试客户端只能在专用测试环境启用，不能由普通请求参数或浏览器开关切换。

生成式客户端可以先保留接口设计，V2.0 不需要实现真实生成式调用。

## 18.2 单元测试

建议新增：

```text
tests/ai-capabilities.test.mjs
tests/ai-local-rules.test.mjs
tests/ai-privacy-policy.test.mjs
tests/ai-suggestions.test.mjs
tests/ai-decision-client.test.mjs
tests/ai-review-policy.test.mjs
tests/ai-usage.test.mjs
```

关键测试：

| 场景 | 验收要求 |
|---|---|
| 两个开关关闭 | 返回空能力集合 |
| 单独检测开启 | 仅允许检测 |
| 单独优化开启 | 仅允许优化 |
| Viewer | 不允许使用 |
| 非当前工作区 | 拒绝 |
| 未审核模板 | 不允许外发 |
| 邮箱混入 | 阻止云端提交 |
| 真实客户样本混入 | 阻止云端提交 |
| 正常营销文案 | 不因单一关键词判定高风险 |
| 主题与正文矛盾 | 输出相应风险代码 |
| 高置信度否定 | 不误判为高风险 |
| 返回概率越界 | 结果无效 |
| 模型返回字段缺失 | 安全降级 |
| 超时、429、5xx | 不自动重试 |
| 关闭 AI 时存在缓存 | 不返回缓存 |
| 相同内容重复点击 | 请求合并 |
| 未配置密钥 | 不产生外部请求 |

还要对模型请求体执行白名单断言，确保没有任何真实收件人字段进入请求。

## 18.3 PGlite 集成测试

仓库已有：

```text
tests/database-helper.mjs
```

该测试工具会按文件名顺序加载 Supabase 迁移，适合验证新增设置和权限逻辑。

建议新增：

```text
tests/workspace-ai-settings.test.mjs
tests/ai-workspace-permissions.test.mjs
tests/ai-template-approvals.test.mjs
tests/ai-review-runtime.test.mjs
```

### 核心数据库验收矩阵

| 用例 | 预期 |
|---|---|
| 新建工作区 | 两个开关均为 false |
| 既有工作区升级 | 两个开关均为 false |
| Admin 保存设置 | 成功 |
| Editor 保存设置 | 拒绝 |
| Viewer 保存设置 | 拒绝 |
| 匿名角色保存 | 拒绝 |
| 已移除成员保存 | 拒绝 |
| 被禁用成员保存 | 拒绝 |
| 跨工作区修改 | 拒绝 |
| 直接 UPDATE AI 字段 | authenticated 无权限 |
| 空地址工作区关闭 AI | 允许 |
| 两个管理员并发保存 | 旧版本请求被拒绝 |
| 模板内容变化 | 公开审核失效 |
| 普通成员伪造审核 | 拒绝 |
| 并发预留额度 | 不超过预算 |
| 非 EDM 角色 | 无新增访问权限 |
| AI 开关关闭 | 原发送流程保持有效 |

新增迁移还应验证没有改变原工作区 `name` 和 `mailing_address` 的更新权限。

## 18.4 `tests/auth-fixture.mjs` 注册要求

本轮已检查该文件。

当前测试夹具：

- 使用 PGlite 处理模拟数据库请求。
- RPC 采用显式白名单注册。
- `workspaces` 等查询通过本地表读取。
- 工作区 PATCH 白名单目前仅包含 `name` 和 `mailing_address`。

需要将实际新增的用户级 RPC 加入允许列表，例如：

```text
update_workspace_ai_settings
get_ai_review_context
approve_ai_public_template
revoke_ai_public_template_approval
```

不应直接把两个 AI 字段加入现有工作区 PATCH 白名单，否则测试可能掩盖列级权限问题。

服务角色专用 RPC 应走独立的可信测试路径：

```text
reserve_ai_review_usage
complete_ai_review
```

需要明确模拟服务端身份，不能放入所有普通测试用户均可执行的 RPC 白名单。

还应增加专用测试场景：

- 默认关闭工作区。
- 仅开启检测工作区。
- 仅开启优化工作区。
- 同时开启两项功能的工作区。
- Admin、Editor、Viewer 用户。
- 已审核与未审核模板。
- 模拟额度耗尽及服务超时。

## 18.5 Playwright E2E

建议新增：

```text
tests/e2e/ai-settings.spec.ts
tests/e2e/ai-template-review.spec.ts
tests/e2e/ai-campaign-review.spec.ts
tests/e2e/ai-review-failures.spec.ts
```

### E2E-01：默认关闭

1. 管理员登录测试工作区。
2. 打开模板列表。
3. 打开模板编辑器。
4. 打开独立模板预览。
5. 打开活动预览。
6. 确认不出现 AI 按钮。
7. 确认没有 `/api/ai/review` 请求。
8. 确认 Mock Decision 调用次数为 0。

### E2E-02：只开启 AI 检测

1. 进入设置。
2. 开启检测。
3. 保存设置。
4. 确认模型调用次数仍为 0。
5. 打开模板编辑器。
6. 仅显示 AI 检测按钮。
7. 修改主题和正文。
8. 确认模型调用次数仍为 0。
9. 用户点击 AI 检测。
10. 对合规测试样本验证 Mock 调用一次。
11. 展示检测报告。

### E2E-03：只开启 AI 优化

1. 关闭检测。
2. 开启优化。
3. 打开模板。
4. 仅显示 AI 优化。
5. 点击获取建议。
6. 验证主题和正文完全未改变。
7. 点击复制建议。
8. 验证模板仍未保存。

### E2E-04：活动发送流程无回归

1. 创建模拟营销活动。
2. 查看前三封预览。
3. 验证打开预览没有模型调用。
4. 使用 AI 检测。
5. Mock 返回高风险结果。
6. 关闭检测面板。
7. 仍可按原规则确认名单。
8. 管理员仍须输入完整活动名称。
9. 提交后检查模型调用次数没有增加。
10. 所有投递使用已有模拟测试机制。

### E2E-05：权限与绕过

- Viewer 看不到按钮。
- Editor 不能修改设置。
- 直接访问关闭的 API 返回拒绝。
- 伪造工作区 ID 无效。
- 已关闭功能的旧页面无法继续发起请求。
- 禁止向接口传入任意模型名称或任意邮件正文。
- 切换工作区后不显示前一个工作区的结果。

### E2E-06：异常与隐私

- 未审核的真实草稿只执行本地规则。
- 模型超时不会中断保存。
- 免费额度耗尽不切换付费服务。
- 关闭 AI 后不读取历史缓存。
- 模型请求过程中修改草稿，旧结果不会覆盖新内容。
- 离开弹窗后不展示迟到的报告。
- 请求体不含收件人姓名、邮箱和真实退订信息。

### E2E-07：移动端和国际化

- 桌面和移动端按钮不遮挡保存区域。
- 可通过键盘操作。
- 面板在小屏幕可滚动。
- 切换中英文后文案完整。
- 长英文不会破坏弹窗布局。
- 按钮不会影响现有移动端底栏。

## 18.6 如何保证测试期间零外部调用

需要同时验证两层计数：

| 验证层级 | 方法 |
|---|---|
| 浏览器到应用服务端 | Playwright 监听 `/api/ai/review` |
| 应用服务端到 Google | 注入 Mock DecisionClient 并记录调用次数 |

仅使用 Playwright 拦截浏览器请求，无法证明 Next.js 服务端没有直接调用外部模型。

因此 Mock 客户端必须在服务端生效，并对测试环境未预期的外部请求采取失败处理。

## 18.7 必须保留的既有测试

```text
tests/send-readiness.test.mjs
tests/campaign-previews.test.mjs
tests/campaign-confirmations.test.mjs
tests/campaign-delivery.test.mjs
tests/delivery-plan-limits.test.mjs
tests/public-unsubscribe.test.mjs
tests/unsubscribe-token.test.mjs
tests/templates-audit.test.mjs
tests/i18n-messages.test.mjs

tests/e2e/campaigns.spec.ts
tests/e2e/templates-editor.spec.ts
tests/e2e/templates-audit.spec.ts
tests/e2e/i18n-en.spec.ts

tests/responsive/settings.spec.ts
tests/responsive/campaigns.spec.ts
```

现有测试夹具的默认工作区应始终保持 AI 关闭，避免现有页面快照、按钮数量和选择器发生无关变化。

### 仓库工程验证

按 `AGENTS.md`，未来实施后必须完成：

```bash
npm run ci:push
npm run ci:verify
npm run test:e2e:responsive
```

其中 `ci:verify` 覆盖：

```text
lint
→ typecheck
→ format:check
→ test
→ build
→ Playwright E2E
```

本轮未运行这些命令。

---

# 19. 分阶段实施计划

## P0：产品与接口契约

**无需 Google Key。**

交付：

- 两个开关的产品定义。
- 权限矩阵。
- 浮动按钮页面分布。
- 检测与优化结果结构。
- 风险代码表。
- 数据外发准入策略。
- 功能开关和验收标准。

验收：

- 产品明确优化建议与生成式改写的区别。
- AI 与发送流程完全解耦。
- 明确所有免费约束。

## P1：工作区设置与权限

**无需 Google Key。**

实施：

- 新增工作区字段。
- 增量数据库迁移。
- 设置保存 RPC。
- 工作区管理员设置界面。
- 双语文案。
- 审计事件。
- PGlite 权限测试。
- 夹具 RPC 注册。

验收：

- 所有工作区默认关闭。
- Admin 可以独立保存两个开关。
- Editor 和 Viewer 无法修改。
- 不引入额外配置加载请求。
- 不影响现有店铺设置保存。

## P2：浮动按钮与本地规则

**无需 Google Key。**

实施：

- 模板编辑与预览浮动按钮。
- 活动预览浮动按钮。
- 本地合规规则。
- 本地反垃圾规则。
- 品牌一致性规则。
- 检测面板。
- 优化建议面板。
- 移动端适配。

验收：

- 四种开关组合正确。
- 点击前无模型调用。
- AI 关闭时业务页面无变化。
- 用户文案不会被自动修改。
- 原有活动确认和发送路径不变。

## P3：Decision 2 模拟集成

**无需 Google Key。**

实施：

- Next.js AI Review API。
- 认证和工作区校验。
- 服务端开关校验。
- Mock Decision 客户端。
- 概率、置信度和评分映射。
- 隐私过滤和版本校验。
- 缓存、限流和故障降级。

验收：

- 使用模拟数据完成全部功能验证。
- 外部 Google 请求数量为 0。
- 阻止任意 API 转发。
- 不能超越工作区授权。

## P4：完整工程验收

**无需 Google Key。**

实施：

- PGlite 集成测试。
- Playwright 功能测试。
- 移动端响应式测试。
- 双语消息一致性。
- 关闭状态的请求数量与界面对比。
- 发送链路回归。
- 完整 CI。

验收：

- 无现有测试回归。
- 所有新增功能可在无凭据环境运行。
- Mock 调用计数符合预期。
- 产品负责人可以完整体验检测和优化建议交互。

## P5：真实 Google 免费档验证

**需要后续单独授权和人工配置。**

实施前提：

1. 确认实际使用地区符合官方要求。
2. 确认独立项目属于免费档。
3. 不绑定银行卡。
4. 不启用付费结算。
5. 不使用订阅抵扣金。
6. 后续由授权人员配置服务器凭据。
7. 首轮真实请求只使用合成样本。

验收：

- 模型可以正常访问。
- `noul`、`choice`、`score` 均按预期返回。
- 实际 Token 使用量符合限制。
- Google API 新增费用为 0。
- 无真实客户数据外发。
- 免费额度耗尽后正常停止。

## P6：受控开放

- 首先仅对指定内部工作区发布。
- 系统级开关保持可随时关闭。
- 工作区管理员自行开启功能。
- 仅允许合成样本或经审查公开模板。
- 收集误判、建议质量、调用量和使用体验。
- 验收通过后逐步开放更多工作区。

## P7：生成式优化独立评审

在 V2.0 稳定后再评估：

- 生成式 Gemini 免费档具体模型。
- 免费额度及地区资格。
- 无绑卡、无充值条件。
- 数据处理边界。
- 原文与候选文案对比。
- 用户确认回填。
- 模板变量一致性。
- 输出安全及生成质量。

未满足零费用条件时，不进入真实生成式调用阶段。

---

# 20. 最终验收标准

| 验收维度 | 指标 |
|---|---|
| 默认开关 | 100% 关闭 |
| 关闭状态新增 AI 请求 | 0 |
| 关闭状态新增 AI 业务按钮 | 0 |
| 未主动点击时模型调用 | 0 |
| 保存模板引发模型调用 | 0 |
| 活动预览引发模型调用 | 0 |
| 正式发送引发模型调用 | 0 |
| Worker 引发模型调用 | 0 |
| 未授权角色调用成功 | 0 |
| 跨工作区数据访问 | 0 |
| 未经审核真实内容外发 | 0 |
| API Key 进入前端、日志或仓库 | 0 |
| 自动修改邮件文案 | 0 |
| AI 导致原发送流程阻断 | 0 |
| Google API 新增实际费用 | $0 |
| 其他基础设施新增费用 | $0 |
| 相同内容重复模型调用 | 缓存有效期内原则上 0 |
| 本地规则执行 P95 | 目标小于 100ms |
| 云端模型请求超时 | 2.5 秒 |
| 已有核心 CI 回归 | 0 |
| 中英文新增键一致性 | 100% |

性能和质量指标属于拟定验收目标，尚未完成实际测量。

---

# 21. 发布与回滚策略

## 发布顺序

1. 部署默认关闭且兼容现有字段缺失状态的应用逻辑。
2. 应用仅新增字段及 RPC 的增量迁移。
3. 验证旧版页面仍可正常工作。
4. 部署 AI 设置与业务组件。
5. 启用指定测试环境的产品功能。
6. 完成无 Key、Mock 和本地规则验证。
7. 单独完成免费档凭据及真实模型验证。
8. 对指定工作区灰度开放。

## 回滚方式

| 问题 | 回滚措施 |
|---|---|
| Google 模型异常 | 关闭远程调用 |
| 免费资格不确定 | 禁用远程请求 |
| 内容隐私问题 | 撤销公开模板审核并关闭云端 |
| UI 存在问题 | 关闭系统级 AI 功能发布开关 |
| 单工作区不需要 | 管理员关闭对应开关 |
| 模型误判率过高 | 保留本地检查，暂停模型评分 |

无需删除已创建的发送任务、重建数据库或回退 ESP 发送逻辑。

---

# 22. 后续仍需人工配置与产品决策

本轮原有三个待确认问题已经采用保守默认值，不阻碍详细设计及后续无 Key 阶段实施。

| 事项 | V2.0 采用的默认方案 |
|---|---|
| 数据范围 | 本地优先，仅允许合成样本和经审核公开模板外发 |
| 高风险处理 | AI 只提示，沿用管理员现有发送确认 |
| 品牌规范 | 复用现有店铺名、发件人、署名及域名 |
| AI 开关 | 工作区级，检测与优化独立控制 |
| AI 优化 | 先提供具体修改建议 |
| AI 触发方式 | 页面浮动按钮，用户主动点击 |

后续真正需要人工介入的事项只剩以下三项。

### 1. Google 免费档凭据配置

进入真实调用阶段前，确认符合条件的免费项目，并在授权后配置服务端凭据。

现阶段无需操作。

### 2. 可公开模板的审核范围

建议首期只允许合成测试样本。

如需要用于真实业务，再由管理员明确哪些模板已经公开、允许提交外部服务进行分析。

### 3. 是否在未来增加生成式改写

建议作为 V2.1 独立需求。

如果产品负责人认为「AI 优化」必须直接返回新的主题和正文，则需要重新核实生成式模型的免费条件，再决定是否开放该功能。

---

# 23. 最终评审建议

建议批准 V2.0 的以下产品与工程范围：

| 功能 | 建议决策 |
|---|---|
| 工作区 AI 设置 | 纳入 V2.0 |
| AI 检测独立开关 | 纳入 V2.0 |
| AI 优化独立开关 | 纳入 V2.0 |
| 模板页浮动按钮 | 纳入 V2.0 |
| 活动预览浮动按钮 | 纳入 V2.0 |
| 手动合规与反垃圾检查 | 纳入 V2.0 |
| 品牌一致性检查 | 纳入 V2.0 |
| Decision 2 语义评分 | 纳入 V2.0，免费资格验证后启用 |
| 基于评分的优化建议 | 纳入 V2.0 |
| 生成式主题及正文改写 | 暂定 V2.1 |
| 自动发信前 AI 审核 | 不纳入 |
| AI 强制发送门禁 | 不纳入 |
| 自动修改邮件 | 不纳入 |
| 付费模型及付费兜底 | 不纳入 |

**推荐先完成 P0–P4。** 这些阶段无需 Google Key，即可在现有 Pixel EDM 项目中完整验证设置开关、角色权限、浮动按钮、检测报告、优化建议、隐私保护和发送流程兼容性。

真实 Gemini Decision 2 调用放在产品交互及工程验收完成之后单独开启。

---

**本轮执行声明**

已完成仓库 `AGENTS.md`、工作区设置、权限模型、RLS 与 GRANT、数据库迁移、模板及活动页面、国际化资源、测试夹具和工程验证要求的只读核对。

未修改任何文件或配置，未执行数据库迁移，未运行测试或构建，未登录 Google，未申请或使用任何 Key，未调用任何外部 API，未提交或推送代码。

本方案引用的 Google 产品资料沿用上一轮官方调研结果。生成式 Gemini 的当前免费型号、实际免费项目资格、生产环境数据库状态及基础设施剩余额度尚未验证，因此未将其作为已经满足的上线条件。

---

# 附：首期落地实现记录（2026-12-22）

> 上文 V2.0 为方案设计稿；本节记录本轮在 pixel-edm 仓库实际落地的范围、与后续阶段的边界以及验证结果。未落实部分仍以正文设计为准，留待后续阶段。

## A1. 实际交付范围

- 分支：`feat/ai-tools-toggle-floating-actions`（基于最新 `origin/main` `ce03360`）。
- 已落地 P0–P3 的无密钥部分及 P4 的自动化验证：
  - 工作区级 AI 助手双开关（默认关闭、管理员可修改、版本并发控制、独立于店铺地址校验）。
  - 设置页「AI 助手」区域（`/settings#settings-ai`）与独立保存按钮。
  - 模板编辑弹窗、独立模板预览弹窗、活动预览弹窗内的浮动按钮。
  - 本地合规 / 反垃圾 / 品牌一致性规则、基于结果的优化建议。
  - `/api/ai/review` 独立路由：服务端校验登录、工作区与角色、开关、设置版本、模板/活动版本；只接收标识与版本，不接收任意文案。
  - 模板未保存草稿与已改动内容完全在浏览器本地执行规则，不发送任何网络请求。
  - Gemini Decision 2 客户端（11 个固定问题、概率/置信度阈值、隐私策略、默认关闭、可注入 mock、失败安全降级）。
  - 中英文 `ai` 命名空间、设置与审计文案。
  - 单元测试、PGlite 权限/版本测试、E2E。

## A2. 实际文件清单

### 数据库

- `supabase/migrations/20261222001000_ai_settings.sql`
  - `edm.workspaces` 新增 `ai_detection_enabled`、`ai_optimization_enabled`、`ai_settings_version`（默认 `false/false/1`）。
  - 新增 `edm.update_workspace_ai_settings(jsonb)` 公开包装与 `edm_private` 私有实现：白名单字段、管理员校验、乐观版本校验、无变化不递增版本/不重复审计、`workspace.ai_settings_updated` 审计。
  - `revoke/grant` 遵循仓库约定，并撤销 `aigc_api` 权限；未改动 `confirm_campaign`、`start_campaign_delivery`、发送 Worker 等任何发送链路对象。
- `src/lib/supabase/database.types.ts`（经 `npm run db:types` 重新生成）。
- `scripts/generate-types.mjs` 登记新 RPC。

### 服务端

- `src/features/settings/ai-settings-actions.ts`：`saveWorkspaceAiSettings` Server Action，仅管理员、版本冲突可识别。
- `src/app/api/ai/review/route.ts` + `src/features/ai/review-service.ts`：`POST /api/ai/review`，固定返回结构化结果或错误码；请求体仅 `workspaceId / action / context(标识与版本) / settingsVersion`。
- `src/features/ai/model.ts`：统一结果、状态、错误类型。
- `src/features/ai/rules.ts`：纯函数本地规则、优化建议、`buildLocalReview`，不依赖 Next.js/数据库/网络。
- `src/features/ai/decision-client.ts`：策略与 Decision 2 mock 客户端；环境变量均为服务端配置，密钥不出现在响应、URL 或日志。

### 界面

- `src/app/(app)/(office)/settings/page.tsx`、`src/components/settings-section-nav.tsx`、`src/features/settings/anchors.ts`：设置页 AI 助手区域与锚点。
- `src/features/settings/ai-settings.tsx`：双开关、保存按钮、云端可用状态、隐私与费用说明。
- `src/features/ai/ai-floating-actions.tsx`、`src/features/ai/ai.module.css`：浮动入口与结果面板（范围/状态、检测报告、优化建议、复制单条/全部、重新检查、定位主题/正文、焦点回归、移动端适配）。
- `src/app/(app)/(office)/templates/page.tsx`、`src/features/templates/templates.tsx`：模板编辑与独立预览接入；草稿与已改动内容仅在浏览器本地检查。
- `src/app/(app)/(office)/campaigns/page.tsx`、`src/features/campaigns/campaigns.tsx`：活动预览接入；活动内容由服务端按 ID 读取。

### 文案与测试

- `messages/zh-CN/ai.json`、`messages/en/ai.json`，`src/i18n/config.ts`、`src/i18n/messages.ts`（新增第 18 个命名空间 `ai`）。
- `messages/{zh-CN,en}/settings.json`、`messages/{zh-CN,en}/audit.json`、`src/features/audit/model.ts`。
- `tests/ai-local-rules.test.mjs`、`tests/ai-decision-client.test.mjs`、`tests/ai-settings.test.mjs`。
- `tests/e2e/ai-assistant.spec.ts`、`tests/auth-fixture.mjs`（AI 专用测试账号与工作区、`templates` 表只读代理、新 RPC 白名单）。

## A3. 环境变量（默认关闭，仅在服务端配置）

> **更新提示（2026-12-24）**：外部调用已迁移至 Vercel AI Gateway，且路线 2 已新增 `real_allowed` 模式与工作区限流；下表仅保留为首期历史记录。最新生效的环境变量表与数据外发策略请见文末「附：2026-12-24 迁移到 Vercel AI Gateway（B4）」与「附：2026-12-24 路线 2 — 允许真实模板/活动文案脱敏外发（C4）」。

| 变量 | 默认 | 说明 |
|---|---|---|
| `EDM_AI_REMOTE_ENABLED` | 未设置（关闭） | 外部 Decision 2 调用总开关 |
| `EDM_AI_FREE_TIER_VERIFIED` | 未设置（关闭） | 人工核验可用额度/费用约束后的声明 |
| `EDM_AI_DECISION_API_KEY` | 已废弃移除 | 已替换为 `AI_GATEWAY_API_KEY` 或 Vercel OIDC（见 B4） |
| `EDM_AI_DATA_MODE` | `synthetic_only` | `local_only` / `synthetic_only` / `reviewed_public` |
| `EDM_AI_TIMEOUT_MS` | `2500` | 外部请求超时（500–10000） |

当前版本的模板/活动请求均按 `real` 内容处理；因此即使配置了上述变量，真实文案仍会按隐私策略跳过外发（`privacy_skipped`），只返回本地检查结果。这与正文 9.5 的保守要求一致：在“经审核公开模板”审核记录与合成样本测试入口完成前，云端仅允许代码托管的合成测试样本（已通过 mock 单元测试验证）。

## A4. 尚未实施 / 仍需人工处理

1. **Google 免费档凭据**：不申请、不登录、不绑卡、不充值；未来需人工完成免费项目资格核验后配置服务端环境变量。
2. **公开模板审核能力**：`edm_private.ai_public_template_approvals`、管理员审批/撤销界面与 RPC、合成样本测试入口尚未实现；实现后 UI 路径才会真正触发外部 Decision 2。
3. **缓存、限流与用量表**：`ai_review_cache`、`ai_usage_windows` 及原子预算预留尚未建表；当前依赖人工点击、超时与开关控制。
4. **请求级审计**：仅记录设置变更 `workspace.ai_settings_updated`；`template.ai_detection_requested` 等请求级事件待与缓存/限流一起补齐。
5. **生成式改写（V2.1）**：不纳入本期；如产品要求一键改写，需重新核验免费生成式模型条件与隐私条款。

## A5. 验证

- `npm test`：含新增 `ai-local-rules`、`ai-decision-client`、`ai-settings` 测试。
- `npx playwright test tests/e2e/ai-assistant.spec.ts`：覆盖默认关闭、开关保存、本地草稿零请求、已保存模板/活动预览按需请求、内容不被改写、查看者只读与无浮动按钮。
- 运行 `npm run ci:push` 与 `npm run ci:verify` 作为最终工程门槛（结果见汇报；若后续修改代码请重新执行）。

---

# 附：2026-12-24 迁移到 Vercel AI Gateway

> 本节记录将 Gemini Decision 2 外部调用从直连 Google 迁移到 Vercel AI Gateway（Decision Model v4 契约）的改动范围、契约核实依据、鉴权选型与上线前人工步骤。V2.0 正文与首期附录保留历史背景，最新环境变量与调用契约以本节为准。

## B1. 变更范围与文件清单

- 分支：`feat/ai-gateway`（基于 `origin/main` `a8896ed`，PR #122 已合并）。
- 新增依赖：`package.json` / `package-lock.json` 新增轻量官方包 `@vercel/oidc`（`^6.0.8`），不引入重型 `ai` 或 `@ai-sdk/gateway`。
- 代码与测试：
  - `src/features/ai/decision-client.ts`：端点、模型 ID、请求头、请求体、响应解析与鉴权全面迁移至 Vercel AI Gateway v4 契约。
  - `tests/ai-decision-client.test.mjs`：改为 Gateway v4 请求/响应 mock，补齐 API Key / OIDC 路径、优先级、小数评分换算、`refusal`、错误降级与 ICU 文案校验。
- 配置、文案与文档：
  - `.env.example`：移除 `EDM_AI_DECISION_API_KEY`，改为 `AI_GATEWAY_API_KEY`（注释占位）并说明 Vercel OIDC。
  - `messages/zh-CN/settings.json`、`messages/en/settings.json`：更新 `ai.privacyNote`、`ai.feeNote` 为经 Vercel AI Gateway 调用 Gemini Decision 2 与可用额度说明。
  - `messages/zh-CN/ai.json`、`messages/en/ai.json`：更新 `status.quota_exhausted` 表述。
  - `docs/ai-guardrails-toggle-floating-buttons.md`：更新 A3 提示并新增本节附录。

## B2. Gateway 调用契约与核实依据

### 核实依据（四重交叉核对）

1. **公开模型目录**（`GET https://ai-gateway.vercel.sh/v1/models` 实测）：返回 `id: "google/gemini-decision-2"`（`owned_by: "google"`，`name: "Gemini Decision 2"`，`type: "evaluation"`，`supported_specifications: ["v4"]`，`context_window: 262144`，`max_tokens: 0`，`no_training: "all"`，`zdr: "some"`，`regions: ["eu", "us"]`，`pricing: { input: "0.0000001", output: "0" }`，即 $0.10 / 1M input tokens、无 output token 计费）。
2. **`pixel-aigc` SDK 源码核对**（`@ai-sdk/gateway@4.0.116`、`@ai-sdk/provider@4.0.29`、`ai@7.0.143`、`server/ai-gateway-auth.ts`、`server/email-provider.ts`）：确认 `GatewayDecisionModel.getUrl()` 为 `${baseURL}/decision-model`（默认 `baseURL` 为 `https://ai-gateway.vercel.sh/v4/ai`），协议头为 `ai-gateway-protocol-version: 0.0.1`、`ai-decision-model-specification-version: 4`、`ai-model-id`、`ai-gateway-auth-method` 与 `Authorization: Bearer <token>`，请求体为 `{ stateParts, questions }`，响应体为 `{ answers, model?, rounding?, usage?, warnings?, providerMetadata? }`。
3. **无密钥线上只读探测**（零鉴权、零计费）：
   - 不带协议头 `POST https://ai-gateway.vercel.sh/v4/ai/decision-model` 返回 HTTP 400 `Unsupported gateway protocol version`（`x-matched-path: /v4/ai/decision-model`）；
   - 带协议头 + 空 body `{}` 返回 HTTP 400 校验缺失 `questions` record；
   - 带协议头 + 合法 `{ stateParts, questions }`（含 `boolean` / `choice` / `score` 三题型）但无 `Authorization` 返回 HTTP 401 `{"error":{"message":"Missing Authorization header","type":"authentication_error"}}`。
4. **官方文档与定价口径**：Vercel AI Gateway 以 $0.10 / 1M input tokens 透传 Google Gemini Decision 2 价格（无平台加价），并支持受资格限制的月度免费额度；具体额度与是否需要绑卡以人工在 Vercel 控制台核验为准。

### 最终请求与响应契约

- 端点（`AI_ENDPOINT`）：`https://ai-gateway.vercel.sh/v4/ai/decision-model`
- 模型（`AI_DEFAULT_MODEL`）：`google/gemini-decision-2`
- 请求头：
  - `content-type: application/json`
  - `Authorization: Bearer <token>`（token 绝不写入 URL、返回值、日志或错误信息）
  - `ai-gateway-protocol-version: 0.0.1`
  - `ai-decision-model-specification-version: 4`
  - `ai-model-id: google/gemini-decision-2`
  - `ai-gateway-auth-method: api-key | oidc`
- 请求体：`{ stateParts: [{ type: "text", text: "<脱敏文本>" }], questions: DECISION_QUESTIONS }`
  - 6 个 `boolean`（原 `noul` 改名，键名与中文 `instructions` 不变）；
  - 2 个 `choice`（`criteria` 为选项名到描述的 map）；
  - 3 个 `score`（`criteria` 改为从 0 开始索引的 5 元素有序数组，`0..4` 对应业务 1–5 分制）。
- 响应体与解析规则：
  - 仅接受顶层非数组对象 `payload.answers`（不兼容旧直连 `results` / `output.results`）；只读取 11 个固定问题 ID，不信任任何自由文本。
  - `refusal`、缺失、非对象/数组或 `answer.type` 不匹配一律计入 `missing`（上层返回 `partial`，`mapDecisionStatus` 仍映射为 `completed`）。
  - `boolean`：读取 `probability`（`P(true)`，范围 `[0, 1]`）；因 Gateway v4 不返回独立 `confidence` 字段，沿用缺省 `1` 的阈值口径（`>= 0.9` 为 `review`，`>= 0.7` 为 `suggestion`）。
  - `choice`：读取 `choice`（需为 `criteria` 自有键）；若返回 `probabilities` 对象，则以 `probabilities[choice]` 作为置信度（`< 0.7` 忽略，非法值计入 `missing`）；未返回时缺省置信度 `1`。
  - `score`：读取 `score`（范围 `[0, 4]`）；因 5 档评分概率常分散在相邻档位且 `answer.score` 本身即为概率加权期望均值，**不用**最大单档概率做 `< 0.7` 丢弃。换算为业务 1–5 分制：`fivePointScore = Math.round((rawScore + 1) * 10) / 10`（保留最多 1 位小数），再按 `bucket = Math.round(fivePointScore)` 映射至既有阈值（`<= 2` 即 `< 2.5` 为 `review`、`=== 3` 即 `[2.5, 3.5)` 为 `suggestion`、`>= 4` 无告警），`params.score` 传入 `fivePointScore`。

## B3. 鉴权选型与取舍

- **保持纯 `fetch` + 可注入钩子**：沿用原有 `fetchImpl`、`env` 注入模式，新增可选 `getOidcToken` 测试钩子；不引入重型 `ai` / `@ai-sdk/gateway` 依赖，减少打包体积与供应链变更面。
- **引入轻量 `@vercel/oidc`**：与 `pixel-aigc/server/ai-gateway-auth.ts` 一致，使 Vercel 生产运行时可通过 `getVercelOidcToken()` 自动读取请求上下文 `x-vercel-oidc-token`、`VERCEL_OIDC_TOKEN_FILE` 与 `VERCEL_OIDC_TOKEN`（仅在服务端 `decision-client.ts` 中使用，不影响前端包）。
- **优先级与测试隔离**：`AI_GATEWAY_API_KEY` 优先于 OIDC；传入自定义 `env` 且未注入 `getOidcToken` 时，仅读取 `env.VERCEL_OIDC_TOKEN`，绝不访问宿主机 `process.env` 或 `~/.vercel` 磁盘文件。
- **同步配置脱敏**：`resolveAiRuntimeConfig` 保持同步供设置页调用，移除明文 `apiKey` 字段，改为返回 `authMode: "api-key" | "oidc" | "none"`；只要具备 `AI_GATEWAY_API_KEY` 或 `VERCEL_OIDC_TOKEN` / `VERCEL_OIDC_TOKEN_FILE` / `VERCEL === "1"` 即判定鉴权已配置，但仍受 `EDM_AI_REMOTE_ENABLED` 与 `EDM_AI_FREE_TIER_VERIFIED` 双重门控。

## B4. 环境变量表（历史快照，路线 2 最新表见 C4）

> **更新提示（2026-12-24）**：路线 2 新增了 `EDM_AI_DATA_MODE=real_allowed` 以及 `EDM_AI_DAILY_LIMIT_PER_WORKSPACE` / `EDM_AI_COOLDOWN_MS`，最新生效的环境变量与外发策略请以文末「附：2026-12-24 路线 2 — 允许真实模板/活动文案脱敏外发（C4）」为准。

| 变量 | 默认 | 说明 |
|---|---|---|
| `EDM_AI_REMOTE_ENABLED` | 未设置（关闭） | 外部语义检查总开关；为 `true` 才可能发起远程调用（即使 `VERCEL=1` 默认仍关闭） |
| `EDM_AI_FREE_TIER_VERIFIED` | 未设置（关闭） | 人工核验 Vercel AI Gateway 可用额度/费用约束后的声明 |
| `EDM_AI_DATA_MODE` | `synthetic_only` | `local_only` / `synthetic_only` / `reviewed_public` |
| `EDM_AI_TIMEOUT_MS` | `2500` | 外部请求超时，夹逼在 500–10000 ms |
| `AI_GATEWAY_API_KEY` | 未设置 | 可选；Vercel AI Gateway 服务端 API Key（优先级高于 OIDC），禁止 `NEXT_PUBLIC_` 前缀 |
| `VERCEL_OIDC_TOKEN` / `VERCEL_OIDC_TOKEN_FILE` / `VERCEL` | 平台注入 | Vercel 部署启用 OIDC 时自动可用；当 `AI_GATEWAY_API_KEY` 未设置时走 `oidc` 鉴权 |

已删除变量：`EDM_AI_DECISION_API_KEY`（原直连 Google 密钥，代码不再读取）。

## B5. 未改变的开关、隐私与降级语义

- `EDM_AI_REMOTE_ENABLED` 默认关闭、`EDM_AI_FREE_TIER_VERIFIED` 门控、三档隐私策略（`local_only` / `synthetic_only` / `reviewed_public`）、脱敏替换规则（`sanitizeForDecision`）与固定 11 题集合均未改变。
- `429 -> quota_exhausted`，其他非 2xx（含 401/402/5xx）/ 非法 JSON / 无效响应容器 / 网络异常 -> `error`（对外 `unavailable`），超时 -> `timeout`，`partial -> completed`，`mapDecisionStatus` 映射不变。
- `src/features/ai/review-service.ts` 仍将真实模板/活动内容按 `sampleKind: "real"` 处理，因此当前 UI 路径仍会按隐私策略跳过外发（`privacy_skipped`），仅做本地检查。

## B6. 上线前人工步骤、验证与当前状态

### 上线前仍需人工完成

1. 在 Vercel 控制台确认项目 AI Gateway 可用额度、计费上限与是否启用 OIDC，或创建受控的 `AI_GATEWAY_API_KEY` 并仅配置在服务端环境变量中。
2. 如需开启受控外发测试，人工核验费用约束后在服务端配置 `EDM_AI_REMOTE_ENABLED=true`、`EDM_AI_FREE_TIER_VERIFIED=true`，并按需要设置 `EDM_AI_DATA_MODE`（建议先保持 `synthetic_only`）与 `EDM_AI_TIMEOUT_MS`。
3. 补齐“经审核公开模板”审批记录与合成样本测试入口后，UI 路径才会真正触发外部 Gateway 调用。

### 验证与交付状态

- 仅使用 mock fetch / 注入 env 与 OIDC 钩子验证，未发起任何真实付费推理调用。
- 本次变更仅向 `main` 提交 PR：**未合并、未部署、未修改 Vercel 生产环境变量/凭据、未修改生产数据库**。
- `npm run ci:push` / `npm run ci:verify` 的实际运行结果见对应 PR 描述与汇报。

---

# 附：2026-12-24 路线 2 — 允许真实模板/活动文案脱敏外发

> **重要说明**：文档正文与附录 A、B 中关于「真实文案不外发 / 仅允许 Google 免费档 / `sampleKind = real` 在全部模式下均返回 `privacy_skipped`」等表述均为历史阶段方案。按 2026-12-24 产品负责人拍板（路线 2），最新行为、隐私边界、环境变量与上线步骤均以本附录为准。

## C1. 变更范围与文件清单

- 分支：`feat/ai-real-content-mode`（基于 `origin/main` `eafa60b`，PR #123 已合并）。
- 决策策略与模型类型：
  - `src/features/ai/model.ts`：`AiReviewScope` 新增 `"real"`。
  - `src/features/ai/decision-client.ts`：`AiDataMode` 新增显式值 `"real_allowed"`（默认值与未知值回落仍保持 `"synthetic_only"`）；`externalCallPolicy` 在 `real_allowed` 下放行 `synthetic / starter / real`，原三档语义不变；`scopeForSampleKind("real")` 返回 `"real"`（仅在外部调用成功返回 `completed / partial` 时使用，提前返回仍为 `"local"`）；新增 `EDM_AI_DAILY_LIMIT_PER_WORKSPACE` 与 `EDM_AI_COOLDOWN_MS` 解析与夹逼；新增纯编排函数 `reserveAndRequestDecisionReview`（先门控与策略判断，再原子配额预留，失败 fail-closed）。
- 数据库原子限流与服务端：
  - `supabase/migrations/20261224120000_ai_review_quota.sql`：新增私有表 `edm_private.ai_usage_windows`（主键 `(workspace_id, window_start)`，UTC 日窗口，启用 RLS 并对 `authenticated` 加防御性拒绝策略，撤销 `public / anon / authenticated / aigc_api` 权限）与 `edm.reserve_ai_review_request(jsonb)` 公开包装 RPC（校验 `auth.uid()` 为活跃 `admin / editor`，使用事务级顾问锁与行锁原子检查冷却和每日上限，SQL 内夹逼 `daily_limit` 1–1000、`cooldown_ms` 0–60000）。
  - `scripts/generate-types.mjs` 与 `src/lib/supabase/database.types.ts`：登记并重新生成类型。
  - `src/features/ai/review-service.ts`：调用 `reserveAndRequestDecisionReview`，仅在服务端已就绪且 `EDM_AI_DATA_MODE=real_allowed` 时调用 `edm.reserve_ai_review_request` 预留额度；拒绝（日上限/冷却）映射为 `quota_exhausted`，RPC 异常或迁移缺失 fail-closed 映射为 `unavailable`，不影响本地规则、保存与发信。
- 设置页提醒、开关提示与开启前确认：
  - `src/features/settings/ai-settings.tsx`、`src/features/ai/ai.module.css`：卡片顶部始终展示醒目提醒块（`data-testid="ai-remote-content-notice"`）；每个开关下方增加简短外发提示；当管理员把任一开关从关改为开并点击保存时，弹出 `ConfirmDialog` 确认（说明外发服务、脱敏边界与少量 Gateway 用量费用，取消则保留草稿不保存；仅关闭开关无需确认）。
- 双语文案与法务文案：
  - `messages/{zh-CN,en}/settings.json`：改写 `ai.privacyNote`、`ai.feeNote`、`ai.remoteReadyNote`（保留 `ai.remoteUnavailable`），新增提醒块、开关外发提示及开启确认弹窗文案。
  - `messages/{zh-CN,en}/ai.json`：新增 `scope.real`（中文「当前文案（已脱敏）」、英文「Current copy (sanitized)」），更新 `status.quota_exhausted` 以覆盖工作区日上限与冷却。
  - `src/features/legal/legal-content.ts`：隐私政策第 4 节与服务条款第 7 节（中英文）补充 Vercel AI Gateway 与 Google Gemini Decision 2 的按需使用与脱敏边界说明。
- 配置与测试：
  - `.env.example`：补充 `EDM_AI_DATA_MODE` 四档说明（默认仍 `synthetic_only`）以及 `EDM_AI_DAILY_LIMIT_PER_WORKSPACE=50`、`EDM_AI_COOLDOWN_MS=2000`。
  - `tests/ai-decision-client.test.mjs`、`tests/ai-quota.test.mjs`、`tests/ai-messages.test.mjs`、`tests/legal-content.test.mjs`、`tests/auth-fixture.mjs`、`tests/e2e/ai-assistant.spec.ts`。

## C2. 隐私与脱敏边界

- **会外发的内容**：仅当服务端已启用 `real_allowed` 且工作区管理员开启对应开关后，由 `admin / editor` 手动点击「AI 检测」或「AI 优化」时，已保存的模板或活动文案（邮件主题、正文与模板分类）会经 Vercel AI Gateway 发送至 Google Gemini Decision 2 做语义检查。
- **发送前脱敏规则**（`sanitizeForDecision`）：将 `{{变量}}` 替换为固定合成占位值（如 `示例客户`、`示例品牌`、`示例内容`），并遮蔽邮箱地址（替换为 `customer@example.invalid`）与长数字串（替换为 `0000000`）。
- **不会被遮蔽的内容**：正文中直接写出的店铺名、商品名称、价格、优惠条件、网址链接等不会被遮蔽；请勿在模板正文中直接填写客户个人信息或敏感信息。
- **绝不外发的内容**：收件人名单、客户记录、退订链接、前三封真实收件人预览样本以及未保存的编辑器草稿均不会发送到外部 AI 服务；关闭开关后即停止外发。

## C3. 数据库原子限流与 fail-closed 设计

- 按工作区 + UTC 日窗口记录 `request_count` 与 `last_request_at`，通过 `pg_advisory_xact_lock` + `FOR UPDATE` 避免多实例（Vercel Serverless）下的并发穿透与首行竞争。
- 同时命中日上限与冷却时优先返回 `daily_limit`；被拒绝时不递增计数、不刷新 `last_request_at`。
- `review-service.ts` 在配置未就绪或 `externalCallPolicy("real", dataMode) !== "allowed"` 时不调用 RPC；RPC 返回 `allowed: false`（`daily_limit` / `cooldown`）时映射为 `quota_exhausted`；RPC 报错、抛错或迁移未应用时 fail-closed 返回 `unavailable`，绝不外发，且本地规则检查、模板保存与邮件发送完全不受影响。

## C4. 最新环境变量表（生效口径）

| 变量 | 默认值 | 允许/夹逼范围 | 说明 |
|---|---|---|---|
| `EDM_AI_REMOTE_ENABLED` | 未设置（关闭） | `true` / 其他 | 外部语义检查总开关；仅 `true` 才可能发起远程调用 |
| `EDM_AI_FREE_TIER_VERIFIED` | 未设置（关闭） | `true` / 其他 | 人工核验 Vercel AI Gateway 可用额度/费用约束后的声明 |
| `EDM_AI_DATA_MODE` | `synthetic_only` | `local_only` / `synthetic_only` / `reviewed_public` / `real_allowed` | 数据外发模式；未知值回落 `synthetic_only`。仅 `real_allowed` 允许已保存模板/活动文案脱敏后外发 |
| `EDM_AI_TIMEOUT_MS` | `2500` | `500–10000` ms | 外部请求超时 |
| `EDM_AI_DAILY_LIMIT_PER_WORKSPACE` | `50` | `1–1000` | 每工作区每 UTC 日最大外部语义检查次数（服务端与 SQL 双重夹逼） |
| `EDM_AI_COOLDOWN_MS` | `2000` | `0–60000` ms | 每工作区连续两次外部语义检查最小间隔（服务端与 SQL 双重夹逼） |
| `AI_GATEWAY_API_KEY` | 未设置 | 服务端密钥 | 可选；优先级高于 Vercel OIDC，禁止 `NEXT_PUBLIC_` 前缀 |
| `VERCEL_OIDC_TOKEN` / `VERCEL_OIDC_TOKEN_FILE` / `VERCEL` | 平台注入 | — | 未设 `AI_GATEWAY_API_KEY` 时在 Vercel 环境自动使用 OIDC |

## C5. 迁移与上线步骤（需人工执行）

1. 在生产 Supabase 数据库执行增量迁移 `supabase/migrations/20261224120000_ai_review_quota.sql`（仅涉及 `edm_private.ai_usage_windows` 与 `edm.reserve_ai_review_request`，不改动 `aigc` 或其他共享对象）。
2. 在 Vercel 生产环境变量中核对 `EDM_AI_REMOTE_ENABLED=true`、`EDM_AI_FREE_TIER_VERIFIED=true`（以及 OIDC 或 `AI_GATEWAY_API_KEY`），按需设置 `EDM_AI_DAILY_LIMIT_PER_WORKSPACE`（默认 `50`）与 `EDM_AI_COOLDOWN_MS`（默认 `2000`）。
3. 显式将 Vercel 生产环境变量 `EDM_AI_DATA_MODE` 设为 `real_allowed`，然后重新部署生产环境。
4. 注意：即使生产环境变量已设 `real_allowed`，各工作区的 AI 检测/AI 优化开关默认仍为关闭，需管理员在设置页阅读提醒并弹窗确认开启后才会触发外发。

## C6. 回滚方式

- **立即停止所有真实文案外发**：将 Vercel 环境变量 `EDM_AI_DATA_MODE` 改回 `synthetic_only` 并重新部署（或直接关闭 `EDM_AI_REMOTE_ENABLED=false`）。
- **单工作区停止外发**：工作区管理员在 `/settings#settings-ai` 关闭 AI 检测与 AI 优化开关（无需弹窗确认）。
- 无需删除限流表或回滚任何发送链路对象。

## C7. 验证与交付声明

- 本次所有验证均在本地使用 mock fetch、PGlite 与 Playwright 完成，**未发起任何真实付费推理调用**。
- 本次变更仅向 `main` 提交 OPEN PR：**未合并、未部署、未修改 Vercel 生产环境变量或凭据、未执行生产数据库迁移**。
- `npm run ci:verify` 与设置页响应式检查的实际结果见对应 PR 描述与汇报。
