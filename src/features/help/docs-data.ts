/** 帮助中心与公开文档单源双语结构化数据（纯 TypeScript，不依赖 Next.js 或路径别名，供服务端、客户端与 Node 单测共用）。 */

export const HELP_SECTION_IDS = [
  "overview",
  "roles",
  "onboarding",
  "directmail-setup",
  "directmail-channel",
  "resend-setup",
  "sendgrid-setup",
  "contacts",
  "campaigns",
  "go-live",
  "sendgrid-future",
  "ses-future",
] as const;

export type HelpSectionId = (typeof HELP_SECTION_IDS)[number];

export type HelpLocale = "zh-CN" | "en";

export type HelpDocCategory =
  "getting-started" | "channels" | "operations" | "roadmap";

export type HelpTargetRole = "all" | "adminEditor" | "adminOnly";

export type HelpIconName =
  | "sparkles"
  | "shield"
  | "rocket"
  | "mail"
  | "users"
  | "send"
  | "check-circle"
  | "clock";

export type LocalizedHelpSection = {
  id: HelpSectionId;
  slug: HelpSectionId;
  category: HelpDocCategory;
  icon: HelpIconName;
  targetRole: HelpTargetRole;
  targetRoleLabel: string;
  title: string;
  summary: string;
  readingMinutes: number;
  intro?: string;
  steps?: string[];
  bullets?: string[];
  note?: string;
  warning?: string;
  links?: { label: string; href: string }[];
  keywords: string[];
  relatedSlugs: HelpSectionId[];
};

export type DirectMailGuideStep = {
  number: string;
  title: string;
  place: string;
  description: string;
  actions: string[];
  done: string;
  reference?: { label: string; href: string };
  illustration?: {
    lightSrc: string;
    darkSrc: string;
    alt: string;
    caption: string;
    width: number;
    height: number;
  };
};

export type DirectMailDnsReferenceRow = {
  recordType: string;
  purpose: string;
  hostExample: string;
  valueSource: string;
  verificationRule: string;
};

export type LocalizedDirectMailGuide = {
  heading: string;
  lead: string;
  chips: string[];
  securityWarning: string;
  stage1Title: string;
  stage1Badge: string;
  stage2Title: string;
  stage2Badge: string;
  donePrefix: string;
  swipeHint: string;
  viewOriginalLabel: string;
  dnsTableTitle: string;
  dnsTableHeaders: {
    recordType: string;
    purpose: string;
    hostExample: string;
    valueSource: string;
    verificationRule: string;
  };
  dnsRows: DirectMailDnsReferenceRow[];
  requiredSteps: DirectMailGuideStep[];
  advancedSteps: DirectMailGuideStep[];
  acceptanceTitle: string;
  acceptanceSteps: string[];
  ctaPrimaryWorkspace: string;
  ctaPrimaryPublicSignedIn: string;
  ctaPrimaryPublicAnonymous: string;
  ctaEventsLinkLabel: string;
  ctaEventsHref: string;
};

const TARGET_ROLE_LABELS: Record<HelpLocale, Record<HelpTargetRole, string>> = {
  "zh-CN": {
    all: "全员通用",
    adminEditor: "管理员与运营",
    adminOnly: "仅管理员",
  },
  en: {
    all: "All roles",
    adminEditor: "Admin & Operator",
    adminOnly: "Admin only",
  },
};

const HELP_SECTIONS_ZH: readonly LocalizedHelpSection[] = [
  {
    id: "overview",
    slug: "overview",
    category: "getting-started",
    icon: "sparkles",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].all,
    title: "产品能做什么",
    summary:
      "了解卖家邮局的工作区模型、主发信通道锁定机制、退订隔离与发送前实体地址要求。",
    readingMinutes: 2,
    keywords: ["工作区", "订阅", "配额", "限制", "主通道", "套餐"],
    intro:
      "卖家邮局（EDM）以工作区为单位管理订阅客户、邮件模板和发信活动。正式邮件通过你自有的发信服务商账号发出；当前可使用阿里云邮件推送（DirectMail）与 Resend，更多发信通道（如 Amazon SES、SendGrid）即将支持。",
    bullets: [
      "每个工作区同时只有一个主发信通道；进行中的活动会锁定创建时的通道，切换主通道不影响已在发送中的任务。",
      "退订与防打扰名单以工作区为准；外部平台的重新订阅不会自动恢复本系统的订阅状态。",
      "单次活动收件人上限视套餐档位而定；须先填写工作区联系地址才能开始正式发送。",
    ],
    relatedSlugs: ["roles", "onboarding", "directmail-setup"],
  },
  {
    id: "roles",
    slug: "roles",
    category: "getting-started",
    icon: "shield",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].all,
    title: "角色与权限",
    summary:
      "区分管理员、运营与查看者在通道配置、名单管理、正式发送与操作日志中的权限边界。",
    readingMinutes: 2,
    keywords: ["管理员", "运营", "查看者", "席位", "权限", "邀请"],
    bullets: [
      "管理员：工作区设置、发信通道、行为追踪与 Webhook、团队成员与套餐、正式发送、操作记录（视套餐）。",
      "运营：客户与模板管理、活动草稿/预览/确认名单、导出 CSV；不可改工作区设置、发信通道、正式发送或查看操作记录。",
      "查看者：只读查看客户、模板、活动与投递统计；不可修改数据或设置，也不能开始正式发送或查看操作记录。",
    ],
    relatedSlugs: ["overview", "onboarding", "go-live"],
  },
  {
    id: "onboarding",
    slug: "onboarding",
    category: "getting-started",
    icon: "rocket",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminEditor,
    title: "首次使用（建议顺序）",
    summary:
      "按推荐顺序完成店铺实体地址、发信通道测试、授权客户导入、模板预览与活动快照锁定。",
    readingMinutes: 4,
    keywords: ["快速开始", "步骤", "流程", "初始化", "发信", "向导"],
    steps: [
      "登录后系统自动准备工作区。在总览查看准备清单与当前推荐操作，顺序可自由调整。",
      "管理员在设置中保存店铺信息和真实的邮件页脚实体地址，再连接主发信通道。保存配置不等于已验证；发送测试后应核对本次结果，结果未知时先核对，不要自动重试。",
      "管理员或运营在客户页导入或添加客户，并核对订阅授权。导入成功不等于已订阅，已订阅也不保证进入某场活动名单。",
      "在模板页选择预置模板或编辑自己的模板，预览核对后保存。已归档模板不能用于新活动。我的署名是建议项，不计入总览基础准备。",
      "到活动页新建草稿，再选择“预览”，核对邮件内容、变量与收件人，然后确认活动名单，锁定本次快照。创建草稿、编辑模板和浏览功能无需先完成全部准备。",
      "正式发送仍需管理员按原流程核对通道、发件身份、页脚地址、名单与额度，并输入活动名称确认。名单确认不等于正式发送；服务商接收不等于送达、进入收件箱或已读。",
    ],
    note: "总览状态来自当前工作区的业务数据；读取失败会显示待核对。收起后可从总览或此处重新查看；展开偏好只保存在当前浏览器，不会跨设备同步。查看者以只读进度为准，需要修改时联系管理员或运营。追踪、Webhook 与团队邀请按需要配置，不是首次创建草稿的前提。",
    links: [
      { label: "查看总览准备清单", href: "/dashboard#onboarding" },
      { label: "查看发信活动", href: "/campaigns?guide=campaigns" },
    ],
    relatedSlugs: ["directmail-setup", "contacts", "campaigns"],
  },
  {
    id: "directmail-setup",
    slug: "directmail-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminOnly,
    title: "图解开通 DirectMail",
    summary:
      "从阿里云邮件推送开通、DNS 域名校验、RAM 最小授权到 EventBridge 回执 Webhook 的完整图文步骤。",
    readingMinutes: 8,
    keywords: [
      "阿里云",
      "DNS",
      "域名",
      "SPF",
      "DKIM",
      "DMARC",
      "RAM",
      "AccessKey",
      "测试邮件",
      "Webhook",
      "EventBridge",
      "追踪",
    ],
    relatedSlugs: ["directmail-channel", "go-live", "onboarding"],
  },
  {
    id: "directmail-channel",
    slug: "directmail-channel",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminOnly,
    title: "DirectMail 通道注意事项",
    summary:
      "发件人名称 14 字符限制、测试邮件收件规则、标签名要求与 Webhook 密钥安全须知。",
    readingMinutes: 3,
    keywords: [
      "发件人名称",
      "14个字符",
      "标签",
      "令牌",
      "密钥安全",
      "暂停发送",
    ],
    bullets: [
      "发件地址须属于已验证的发件域名；发件人名称长度上限 14 个字符（DirectMail 平台限制）。",
      "测试邮件只发往当前管理员的已验证登录邮箱，用于确认密钥与区域配置无误。",
      "开启行为追踪前须在阿里云控制台创建 DirectMail 标签，并在本系统填写相同标签名。",
      "Webhook 令牌只显示一次；更换后须在 EventBridge 规则中同步更新。断开通道会删除已保存的密钥。",
      "进行中的正式发送不能更换发件身份；需先暂停发送再更换密钥并重新验证。",
    ],
    warning:
      "请勿在聊天或邮件中分享 `AccessKey`、`Webhook` 明文令牌或完整客户名单导出文件。",
    relatedSlugs: ["directmail-setup", "campaigns", "go-live"],
  },
  {
    id: "resend-setup",
    slug: "resend-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminOnly,
    title: "接入 Resend 发信通道",
    summary:
      "从 Resend 域名验证、发送专用 API Key、设置页连接，到 Signed Webhook 投递回执与测试邮件验证的完整步骤。",
    readingMinutes: 5,
    keywords: [
      "Resend",
      "API Key",
      "域名验证",
      "Webhook",
      "签名密钥",
      "测试邮件",
      "投递回执",
    ],
    intro:
      "Resend 通道使用你自己的工作区 Resend 账号与已验证发件域名。保存通道配置后还必须配置投递回执 Webhook，并在收到测试邮件的有效签名送达回执后，通道才会变为已验证并允许正式发送。",
    steps: [
      "在 Resend 控制台验证发件域名（建议使用专用子域名），按提示添加所需的 DNS 记录。首版暂不支持打开与点击追踪，请在 Resend 的域名设置中关闭该域名的追踪。",
      "在 Resend 创建仅有发送权限、限定到该域名的 API Key（以 `re_` 开头）。",
      "进入「设置 → 发信通道 → 添加 Resend」，填写发件人名称（最多 64 个字符）、发件地址（域名须与所填发件域名一致）、发件域名与选填的回复地址，并填入 API Key 后保存配置。Resend 无需选择服务区域。",
      "展开「投递回执配置」并生成令牌，复制完整 HTTPS 地址。该地址包含仅本次显示的令牌，请勿粘贴到工单、聊天或日志；轮换令牌后须立即更新 Resend 中的地址并重新测试。",
      "在 Resend 控制台的 Webhooks 中新建端点并填入完整地址，订阅 `email.delivered`、`email.bounced`、`email.complained`、`email.failed`、`email.suppressed`，再将端点的 Signing Secret（以 `whsec_` 开头）保存到设置页。",
      "点击「发送测试邮件」，测试只发往当前管理员的已验证邮箱。服务商受理后页面会提示等待投递回执；只有收到本次测试的有效签名 `email.delivered` 回执，通道才显示「已验证」，之后才能设为主通道并正式发送。",
    ],
    bullets: [
      "Resend 首版暂不支持打开与点击追踪；默认本地限速 2 封/秒、100 封/日（北京时间每日 00:00 重置），实际发送还受工作区套餐与 Resend 团队共享额度限制。",
      "更换 API Key、发件身份、回复地址或签名密钥前，请先暂停正在发送的活动；修改后需要重新发送测试并等待回执验证。",
      "断开通道会删除发信凭据，但不会自动停用回执 Webhook；停用 Webhook 会同时清除签名密文。",
    ],
    note: "首次连接时必须填写完整的新 API Key；更新配置时留空 API Key 表示保留已保存的凭据。只有管理员可以配置通道与签名密钥。",
    warning:
      "请勿在聊天、工单或日志中分享 API Key、Webhook 完整地址或 Signing Secret。",
    links: [{ label: "前往发信通道设置", href: "/settings#settings-channels" }],
    relatedSlugs: ["directmail-setup", "go-live", "overview"],
  },
  {
    id: "sendgrid-setup",
    slug: "sendgrid-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminOnly,
    title: "接入 SendGrid 发信通道",
    summary:
      "从 SendGrid Domain Authentication、Restricted API Key、数据中心选择，到 Signed Event Webhook 验签回执、打开/点击追踪与测试验证的完整步骤。",
    readingMinutes: 6,
    keywords: [
      "SendGrid",
      "API Key",
      "Domain Authentication",
      "Event Webhook",
      "Signed Event Webhook",
      "验签公钥",
      "追踪",
      "测试邮件",
      "投递回执",
    ],
    intro:
      "SendGrid 通道使用工作区自己的 SendGrid 账号与完成 Domain Authentication 的发件域名（目前处于开放前验收阶段，功能开放后即可按下列步骤启用）。保存通道配置后必须配置 Signed Event Webhook 与验签公钥，并在收到测试邮件的有效签名送达回执后，通道才会变为已验证并允许正式发送。",
    steps: [
      "在 SendGrid 控制台完成 Domain Authentication（建议使用专用子域名如 `send.example.com` 并开启 Automated Security）。若需要开启打开与点击追踪，建议同步配置 Link Branding；若同一根域名已接入 DirectMail，请使用独立子域名以免 DNS 记录冲突。",
      "在 SendGrid 创建 Restricted Access API Key，仅授予 Mail Send（Full Access）权限（以 `SG.` 开头）。",
      "进入「设置 → 发信通道 → 添加 SendGrid」，选择与账号匹配的数据中心（全球 `api.sendgrid.com` 或欧盟 `api.eu.sendgrid.com`），填写发件人名称（最多 64 个字符）、发件域名、发件地址（域名须与所填发件域名一致）与选填的回复地址，并填入 API Key 后保存配置。",
      "展开「投递回执配置」并生成令牌，复制完整 HTTPS 地址。该地址包含仅本次显示的令牌，请勿粘贴到工单、聊天或日志；轮换令牌后须立即更新 SendGrid 中的目标地址并重新测试。",
      "在 SendGrid 控制台 **Settings → Mail Settings → Event Webhook** 中新建或编辑端点并填入完整 HTTPS 地址，勾选 `Delivered`、`Bounced`、`Dropped`、`Spam Report`、`Unsubscribe`、`Group Unsubscribe`（若需统计打开与点击，请同时勾选 `Open`、`Click`），开启 **Signed Event Webhook** 后复制 Verification Key 并保存到设置页。",
      "点击「发送测试邮件」，测试只发往当前管理员的已验证邮箱。SendGrid 受理后页面会提示等待投递回执；只有收到本次测试的有效签名 `delivered` 回执，通道才显示「已验证」，之后才能设为主通道并正式发送。",
    ],
    bullets: [
      'SendGrid 支持按通道开关打开与点击追踪：开启后发送带 `clicktracking="off"` 退订链接的 HTML 正文，并显式关闭 `subscription_tracking`；未开启追踪时仅发纯文本并显式关闭请求级追踪，避免被账号默认设置覆盖。',
      "默认本地限速 10 封/秒、100,000 封/日（UTC 每日 00:00 重置），实际发送还受工作区套餐上限与 SendGrid 账号额度限制；触发 `Maximum credits exceeded` 时系统会自动暂停活动且不会把收件人误写入永久抑制名单。",
      "与其他系统共用同一 SendGrid 账号时，不携带卖家邮局发送标识的事件会被自动忽略，不会影响工作区客户订阅。",
      "更换 API Key、数据中心、发件身份、回复地址或验签公钥前，请先暂停正在发送的活动；修改后需要重新发送测试并等待回执验证。断开通道会删除发信 API Key，停用 Webhook 会同时清除保存的验签公钥。",
    ],
    note: "首次连接时必须填写完整的新 API Key（以 `SG.` 开头）；更新配置时留空 API Key 表示保留已保存的凭据。只有管理员可以配置通道与验签公钥。",
    warning:
      "请勿在聊天、工单或日志中分享 API Key、完整 Webhook 地址或客户名单导出文件。",
    links: [
      { label: "前往发信通道设置", href: "/settings#settings-channels" },
      { label: "关于 SendGrid（即将支持）", href: "/docs/sendgrid-future" },
    ],
    relatedSlugs: ["directmail-setup", "resend-setup", "go-live"],
  },
  {
    id: "contacts",
    slug: "contacts",
    category: "operations",
    icon: "users",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminEditor,
    title: "客户、订阅与退订",
    summary:
      "了解已订阅与未确认状态分流、CSV 导入授权留痕，以及一键退订后的工作区全局抑制规则。",
    readingMinutes: 3,
    keywords: ["名单导入", "订阅状态", "防打扰", "退订链接", "投诉", "归档"],
    bullets: [
      "仅「已订阅」且未退订的客户会进入活动受众；已归档的客户不会收到新活动邮件。",
      "导入名单时勾选同意会留下授权凭据；已退订或投诉的地址不会因再次导入而自动恢复订阅。",
      "公开退订页与邮件内退订链接由本系统签发；收件人确认退订后将自动加入防打扰名单。",
    ],
    relatedSlugs: ["campaigns", "onboarding", "go-live"],
  },
  {
    id: "campaigns",
    slug: "campaigns",
    category: "operations",
    icon: "send",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminEditor,
    title: "活动与正式发送",
    summary:
      "掌握活动名单快照锁定、正式发送二次确认、暂停与异常人工核对、硬退信抑制策略。",
    readingMinutes: 3,
    keywords: ["锁定名单", "正式发送", "暂停", "核对结果", "黑名单", "快照"],
    bullets: [
      "确认活动会锁定当时的模板与受众名单快照；之后模板或名单变动不会影响已确认的活动。",
      "开始正式发送须输入完整活动名称确认，使用当前主通道进行发送。",
      "发送过程中可随时暂停、继续或放弃剩余任务；结果未知的任务需管理员人工核对，不会自动重发。",
      "硬退信、投诉与退订会自动加入防打扰名单；普通临时投递失败不会计入长期黑名单。",
    ],
    relatedSlugs: ["contacts", "directmail-channel", "go-live"],
  },
  {
    id: "go-live",
    slug: "go-live",
    category: "operations",
    icon: "check-circle",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].adminOnly,
    title: "上线前核对清单（约 30 分钟）",
    summary:
      "大规模发信前由管理员逐项执行的 6 步验收流程：测试信、追踪回执、退订抑制与成员权限。",
    readingMinutes: 4,
    keywords: ["上线检查", "验收", "测试活动", "小名单", "权限确认"],
    intro: "在对外大规模使用前，建议由管理员在工作区内逐项核对完成上线准备。",
    steps: [
      "设置 → 确认联系地址已填写；主通道状态显示为「已验证」。",
      "设置 → 点击「发送测试邮件」→ 在管理员邮箱中收到测试邮件。",
      "（若已开追踪）设置 → 保存追踪设置 → 创建小规模测试活动（≤10 人）→ 管理员正式发送 → 活动统计中正常出现打开/点击回执。",
      "（若已配 Webhook）在发信端投递一封触发回执的邮件 → 确认活动任务状态与统计正常更新。",
      "使用邮件中的退订链接完成一次退订测试 → 确认该客户不再出现在新活动受众中。",
      "团队 → 邀请一名运营或查看者成员 → 确认其权限符合预期（无法修改通道或触发正式发送）。",
    ],
    relatedSlugs: ["directmail-setup", "campaigns", "roles"],
  },
  {
    id: "sendgrid-future",
    slug: "sendgrid-future",
    category: "roadmap",
    icon: "clock",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].all,
    title: "关于 SendGrid（即将支持）",
    summary: "了解 SendGrid 自有账号直连、域名认证与签名事件回执支持计划。",
    readingMinutes: 1,
    keywords: ["SendGrid", "通道适配", "后续规划"],
    bullets: [
      "SendGrid 发信通道适配器、Signed Event Webhook 验签与设置引导已内置在代码库中，待生产云资源验收通过后面向工作区开放。",
      "开放后支持使用自有的 SendGrid 账号、全球/欧盟数据中心与 Domain Authentication 发件域，并支持送达、打开与点击回执追踪。",
    ],
    links: [
      { label: "提前阅读 SendGrid 接入教程", href: "/docs/sendgrid-setup" },
    ],
    relatedSlugs: [
      "sendgrid-setup",
      "ses-future",
      "directmail-setup",
      "overview",
    ],
  },
  {
    id: "ses-future",
    slug: "ses-future",
    category: "roadmap",
    icon: "clock",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS["zh-CN"].all,
    title: "关于 Amazon SES（即将支持）",
    summary: "了解 Amazon SES 自有 AWS 账号直连、身份认证与 SNS 回执支持计划。",
    readingMinutes: 1,
    keywords: ["Amazon SES", "AWS", "SNS", "后续规划"],
    bullets: [
      "Amazon SES 发信通道适配正在进行中，将在后续版本开放创建通道。",
      "开放后支持通过自有 AWS 账号与 SES 发信身份发信，并支持 SNS 投递回执与行为追踪。",
    ],
    relatedSlugs: ["sendgrid-future", "directmail-setup", "overview"],
  },
];

const HELP_SECTIONS_EN: readonly LocalizedHelpSection[] = [
  {
    id: "overview",
    slug: "overview",
    category: "getting-started",
    icon: "sparkles",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS.en.all,
    title: "What Pixel EDM does",
    summary:
      "Understand workspace boundaries, primary channel locking, workspace-level suppression, and required physical mailing addresses.",
    readingMinutes: 2,
    keywords: [
      "workspace",
      "subscription",
      "quota",
      "limits",
      "primary channel",
      "plan",
      "SendGrid",
    ],
    intro:
      "Pixel EDM organizes subscribed contacts, email templates, and campaigns inside each workspace. Formal emails are sent through your own ESP account — Alibaba Cloud DirectMail and Resend are available now, with additional providers such as Amazon SES and SendGrid coming soon.",
    bullets: [
      "Each workspace has one primary sending channel at a time. In-progress campaigns lock the channel selected when created, so switching the primary channel never disrupts active deliveries.",
      "Unsubscribe and suppression lists apply at the workspace level. Re-subscribing on an external platform does not automatically restore subscription status here.",
      "Recipient limits per campaign depend on your workspace plan. A verified physical mailing address is required in Settings before formal sending can begin.",
    ],
    relatedSlugs: ["roles", "onboarding", "directmail-setup"],
  },
  {
    id: "roles",
    slug: "roles",
    category: "getting-started",
    icon: "shield",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS.en.all,
    title: "Roles & permissions",
    summary:
      "Compare what Admins, Operators, and Viewers can configure, edit, confirm, send, and audit.",
    readingMinutes: 2,
    keywords: ["admin", "operator", "viewer", "seats", "permissions", "invite"],
    bullets: [
      "Admin: workspace settings, delivery channels, tracking & webhooks, team & billing, formal sends, and activity logs (by plan).",
      "Operator: manage contacts and templates, draft/preview/confirm campaigns, export CSV; cannot edit settings/channels, send campaigns, or view logs.",
      "Viewer: read-only access to contacts, templates, campaigns, and delivery stats; cannot edit data/settings, send campaigns, or view logs.",
    ],
    relatedSlugs: ["overview", "onboarding", "go-live"],
  },
  {
    id: "onboarding",
    slug: "onboarding",
    category: "getting-started",
    icon: "rocket",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminEditor,
    title: "Getting started (recommended order)",
    summary:
      "Follow the recommended workflow from store address and test emails to consented contacts, templates, and snapshot locking.",
    readingMinutes: 4,
    keywords: [
      "quickstart",
      "steps",
      "workflow",
      "onboarding",
      "sending",
      "checklist",
    ],
    steps: [
      "Your workspace is prepared automatically after sign-in. Review the setup checklist and suggested next action on Overview — you can complete items in any order.",
      "An Admin saves store details and a real physical mailing address in Settings, then connects a primary sending channel. Saving credentials does not mean the channel is verified; send a test email and verify the delivery result rather than retrying blindly when a result is unknown.",
      "An Admin or Operator imports or adds contacts and reviews subscription consent. Successful import does not automatically mark a contact as subscribed, and subscribed contacts can still be excluded from specific campaigns if suppressed.",
      "Pick a starter template or create your own on Templates, preview the rendered output, and save. Archived templates cannot be used for new campaigns. Your sign-off name (`{{sender_name}}`) is recommended but optional for baseline readiness.",
      "Create a campaign draft under Campaigns, open Preview to inspect copy, variables, and eligible recipients, then confirm the audience to lock the snapshot. You can draft campaigns and edit templates before every setup item is finished.",
      "Formal sending requires an Admin to verify the channel, sender identity, physical footer address, locked list, and quota, then type the exact campaign name to confirm. Confirming an audience does not dispatch mail; provider acceptance does not guarantee inbox placement or reads.",
    ],
    note: "Overview status reflects live workspace records and shows a review state if data fails to load. Collapse or reopen the guide anytime; collapse state is stored per browser and does not sync across devices. Viewers see read-only progress and should contact an Admin or Operator for edits. Tracking, webhooks, and team invites are optional for drafting your first campaign.",
    links: [
      {
        label: "View setup checklist on Overview",
        href: "/dashboard#onboarding",
      },
      { label: "View campaigns", href: "/campaigns?guide=campaigns" },
    ],
    relatedSlugs: ["directmail-setup", "contacts", "campaigns"],
  },
  {
    id: "directmail-setup",
    slug: "directmail-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminOnly,
    title: "DirectMail setup walkthrough",
    summary:
      "Step-by-step illustrated guide covering DirectMail activation, DNS verification, least-privilege RAM keys, and EventBridge receipt webhooks.",
    readingMinutes: 8,
    keywords: [
      "Alibaba Cloud",
      "DirectMail",
      "DNS",
      "domain",
      "SPF",
      "DKIM",
      "DMARC",
      "RAM",
      "AccessKey",
      "test email",
      "Webhook",
      "EventBridge",
      "tracking",
    ],
    relatedSlugs: ["directmail-channel", "go-live", "onboarding"],
  },
  {
    id: "directmail-channel",
    slug: "directmail-channel",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminOnly,
    title: "DirectMail channel notes",
    summary:
      "Key platform rules for DirectMail: 14-character sender names, test email targets, tag matching, and credential security.",
    readingMinutes: 3,
    keywords: [
      "sender name",
      "14 characters",
      "tag",
      "token",
      "credential security",
      "pause sending",
    ],
    bullets: [
      "The sender address must belong to a verified sending domain; sender display names are capped at 14 characters by DirectMail.",
      "Test emails are sent strictly to the signed-in Admin's verified email address to confirm keys and region settings.",
      "Before enabling engagement tracking, create the DirectMail tag in Alibaba Cloud first and enter the exact matching tag name in Pixel EDM.",
      "Webhook tokens are displayed only once. Whenever you rotate a token, update the corresponding EventBridge target rule immediately. Disconnecting a channel deletes saved credentials.",
      "Sender identity cannot be changed while a formal send is active. Pause sending first before rotating credentials and re-verifying.",
    ],
    warning:
      "Never share `AccessKey` secrets, plaintext `Webhook` tokens, or full contact exports in chat or email.",
    relatedSlugs: ["directmail-setup", "campaigns", "go-live"],
  },
  {
    id: "resend-setup",
    slug: "resend-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminOnly,
    title: "Connect a Resend sending channel",
    summary:
      "Step-by-step setup covering Resend domain verification, a sending-only API key, channel configuration, signed webhook receipts, and test verification.",
    readingMinutes: 5,
    keywords: [
      "Resend",
      "API Key",
      "domain verification",
      "Webhook",
      "Signing Secret",
      "test email",
      "delivery receipt",
    ],
    intro:
      "The Resend channel uses your own Resend account and verified sending domain. After saving the channel, you must also configure delivery receipt webhooks and receive a validly signed delivery event for the test email before the channel becomes Verified and formal sending is allowed.",
    steps: [
      "Verify your sending domain in the Resend console (a dedicated subdomain is recommended) by adding the required DNS records. Open and click tracking are not supported in this version — turn off tracking for the domain in Resend.",
      "Create a Resend API key with sending access only, restricted to this domain (it starts with `re_`).",
      "Go to Settings → Sending channels → Add Resend. Enter the from name (up to 64 characters), sender address (its domain must match the sender domain), sender domain, optional reply-to address, and the API key, then save. Resend does not require a region.",
      "Expand Delivery receipt configuration, generate a token, and copy the full HTTPS URL. The token in this URL is shown only once — never paste it into tickets, chat, or logs. After rotating the token, update the URL in Resend immediately and re-run the test.",
      "In Resend Webhooks, create an endpoint with the full URL and subscribe to `email.delivered`, `email.bounced`, `email.complained`, `email.failed`, and `email.suppressed`. Then save the endpoint Signing Secret (starts with `whsec_`) in Pixel EDM.",
      "Click Send test email; tests are sent only to the current Admin's verified email. After the provider accepts the message, the page waits for a delivery receipt. The channel becomes Verified only after a validly signed `email.delivered` event for this test arrives; only then can it be set as primary and used for formal sending.",
    ],
    bullets: [
      "Open and click tracking are not supported for Resend in this version. Local limits default to 2 emails/second and 100 emails/day (resetting at 00:00 Beijing time), further bounded by your workspace plan and Resend team-wide limits.",
      "Pause active campaigns before changing the API key, sender identity, reply-to address, or signing secret. After any change, send a new test and wait for receipt verification.",
      "Disconnecting the channel deletes sending credentials but does not revoke receipt webhooks; disabling the webhook also clears the encrypted signing secret.",
    ],
    note: "A complete new API key is required on initial connection. When updating, leave the API key blank to keep the saved credential. Only workspace Admins can configure channels and signing secrets.",
    warning:
      "Never share API keys, full webhook URLs, or Signing Secrets in chat, tickets, or logs.",
    links: [
      {
        label: "Open sending channel settings",
        href: "/settings#settings-channels",
      },
    ],
    relatedSlugs: ["directmail-setup", "go-live", "overview"],
  },
  {
    id: "sendgrid-setup",
    slug: "sendgrid-setup",
    category: "channels",
    icon: "mail",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminOnly,
    title: "Connect a SendGrid sending channel",
    summary:
      "Step-by-step setup covering Domain Authentication, a Restricted Mail Send API key, data residency selection, Signed Event Webhook receipts, engagement tracking, and test verification.",
    readingMinutes: 6,
    keywords: [
      "SendGrid",
      "API Key",
      "Domain Authentication",
      "Event Webhook",
      "Signed Event Webhook",
      "Verification Key",
      "tracking",
      "test email",
      "delivery receipt",
    ],
    intro:
      "The SendGrid channel uses your own SendGrid account and Domain Authentication setup (currently awaiting production verification before rollout). After saving the channel, you must also configure Signed Event Webhook with a verification public key and receive a validly signed delivery event for the test email before the channel becomes Verified and formal sending is allowed.",
    steps: [
      "Complete Domain Authentication in the SendGrid console (a dedicated subdomain such as `send.example.com` with Automated Security is recommended). If you plan to use open and click tracking, configure Link Branding as well. Keep a separate subdomain if your root domain already uses DirectMail to avoid DNS conflicts.",
      "Create a Restricted Access SendGrid API key with Mail Send (Full Access) permission only (it starts with `SG.`).",
      "Go to Settings → Sending channels → Add SendGrid. Choose the matching data residency (Global `api.sendgrid.com` or EU `api.eu.sendgrid.com`), enter the from name (up to 64 characters), sender domain, sender address (its domain must match the sender domain), optional reply-to address, and the API key, then save.",
      "Expand Delivery receipt configuration, generate a token, and copy the full HTTPS URL. The token in this URL is shown only once — never paste it into tickets, chat, or logs. After rotating the token, update the URL in SendGrid immediately and re-run the test.",
      "In SendGrid under Settings → Mail Settings → Event Webhook, set the full HTTPS URL and subscribe to `Delivered`, `Bounced`, `Dropped`, `Spam Report`, `Unsubscribe`, and `Group Unsubscribe` (plus `Open` and `Click` if you want engagement tracking). Enable Signed Event Webhook and save the Verification Key in Pixel EDM.",
      "Click Send test email; tests go strictly to the current Admin's verified email. After SendGrid accepts the request, the page waits for a delivery receipt. The channel becomes Verified only after a validly signed `delivered` event for this test arrives; only then can it be set as primary and used for formal sending.",
    ],
    bullets: [
      'SendGrid supports per-channel open and click tracking: when enabled, Pixel EDM sends an HTML body with `clicktracking="off"` on the unsubscribe link and explicitly disables `subscription_tracking`; when disabled, plain-text only is sent with request-level open and click tracking explicitly turned off.',
      "Local limits default to 10 emails/second and 100,000 emails/day (resetting at 00:00 UTC), bounded by your workspace plan and SendGrid account limits. `Maximum credits exceeded` drops pause the campaign automatically without adding recipients to workspace suppression.",
      "Events from other apps sharing the same SendGrid account do not carry Pixel EDM `custom_args` identifiers and are safely ignored without altering contact subscriptions.",
      "Pause active campaigns before changing the API key, data residency, sender identity, reply-to address, or verification public key. After any change, send a new test and wait for receipt verification. Disconnecting removes sending credentials; disabling the webhook also clears the saved verification public key.",
    ],
    note: "A complete new API key starting with `SG.` is required on initial connection. When updating, leave the API key blank to keep the saved credential. Only workspace Admins can configure channels and verification public keys.",
    warning:
      "Never share API keys, full webhook URLs, or contact exports in chat, tickets, or logs.",
    links: [
      {
        label: "Open sending channel settings",
        href: "/settings#settings-channels",
      },
      {
        label: "About SendGrid (coming soon)",
        href: "/docs/sendgrid-future",
      },
    ],
    relatedSlugs: ["directmail-setup", "resend-setup", "go-live"],
  },
  {
    id: "contacts",
    slug: "contacts",
    category: "operations",
    icon: "users",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminEditor,
    title: "Contacts, consent & unsubscribes",
    summary:
      "How subscribed vs. unconfirmed contacts work, CSV consent records, and signed one-click unsubscribe suppression.",
    readingMinutes: 3,
    keywords: [
      "CSV import",
      "subscription status",
      "suppression",
      "unsubscribe link",
      "complaints",
      "archive",
    ],
    bullets: [
      "Only Subscribed, non-suppressed contacts enter campaign audiences. Archived contacts never receive new campaigns.",
      "Checking consent during CSV import records proof of permission. Contacts who previously unsubscribed or complained are never re-subscribed automatically by re-importing.",
      "Both the public unsubscribe page and email footer links are signed by Pixel EDM; confirming an unsubscribe adds the address to the workspace suppression list immediately.",
    ],
    relatedSlugs: ["campaigns", "onboarding", "go-live"],
  },
  {
    id: "campaigns",
    slug: "campaigns",
    category: "operations",
    icon: "send",
    targetRole: "adminEditor",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminEditor,
    title: "Campaigns & formal sending",
    summary:
      "Audience snapshot locking, explicit Admin dispatch confirmation, pausing/aborting, and permanent vs. transient bounce handling.",
    readingMinutes: 3,
    keywords: [
      "snapshot lock",
      "formal send",
      "pause",
      "needs review",
      "suppression list",
      "deliverability",
    ],
    bullets: [
      "Confirming a campaign locks the rendered template and eligible recipient snapshot at that moment. Later template or contact edits do not alter confirmed campaigns.",
      "Starting a formal send requires typing the exact campaign name and uses the workspace's active primary channel.",
      "Active sends can be paused, resumed, or aborted for remaining recipients anytime. Tasks marked with an unknown outcome require Admin review and are never retried automatically.",
      "Hard bounces, spam complaints, and unsubscribes are added to the suppression list automatically, whereas temporary delivery failures do not permanently block an address.",
    ],
    relatedSlugs: ["contacts", "directmail-channel", "go-live"],
  },
  {
    id: "go-live",
    slug: "go-live",
    category: "operations",
    icon: "check-circle",
    targetRole: "adminOnly",
    targetRoleLabel: TARGET_ROLE_LABELS.en.adminOnly,
    title: "Pre-launch checklist (~30 min)",
    summary:
      "Six quick verification checks an Admin should complete before scaling up production store campaigns.",
    readingMinutes: 4,
    keywords: [
      "launch check",
      "verification",
      "test campaign",
      "small list",
      "role check",
    ],
    intro:
      "Before sending to your full customer list, run through these six checks inside your workspace as an Admin.",
    steps: [
      "Settings → Confirm your store physical mailing address is saved and your primary channel status reads Verified.",
      "Settings → Click Send test email → Confirm the test message arrives in the Admin inbox.",
      "(If tracking is enabled) Settings → Save tracking settings → Run a small test campaign (≤10 recipients) → Confirm open/click receipts populate in campaign stats.",
      "(If webhooks are configured) Send a receipt-triggering email → Verify task delivery statuses and metrics update from Awaiting receipt.",
      "Complete one unsubscribe test via the email footer link → Confirm that address is excluded from new campaign audiences.",
      "Team → Invite an Operator or Viewer → Confirm permissions behave as expected (cannot modify channels or start formal sends).",
    ],
    relatedSlugs: ["directmail-setup", "campaigns", "roles"],
  },
  {
    id: "sendgrid-future",
    slug: "sendgrid-future",
    category: "roadmap",
    icon: "clock",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS.en.all,
    title: "About SendGrid (coming soon)",
    summary:
      "Roadmap overview for connecting your own SendGrid account, domain authentication, and signed event webhooks.",
    readingMinutes: 1,
    keywords: ["SendGrid", "provider adapter", "roadmap"],
    bullets: [
      "SendGrid channel adapters, Signed Event Webhook verification, and setup guides are built into the codebase and rolling out once production cloud verification is complete.",
      "Once enabled, connect your own SendGrid API key (Global or EU) with Domain Authentication and Signed Event Webhook verification for delivery, open, and click tracking.",
    ],
    links: [
      {
        label: "Preview the SendGrid setup guide",
        href: "/docs/sendgrid-setup",
      },
    ],
    relatedSlugs: [
      "sendgrid-setup",
      "ses-future",
      "directmail-setup",
      "overview",
    ],
  },
  {
    id: "ses-future",
    slug: "ses-future",
    category: "roadmap",
    icon: "clock",
    targetRole: "all",
    targetRoleLabel: TARGET_ROLE_LABELS.en.all,
    title: "About Amazon SES (coming soon)",
    summary:
      "Roadmap overview for connecting your own AWS account, SES verified identities, and Amazon SNS delivery receipts.",
    readingMinutes: 1,
    keywords: ["Amazon SES", "AWS", "SNS", "roadmap"],
    bullets: [
      "Amazon SES channel support is rolling out so workspaces can send directly via their own AWS accounts.",
      "Supports regional SES sender verification, Configuration Sets, and automatic Amazon SNS webhook receipt confirmation.",
    ],
    relatedSlugs: ["sendgrid-future", "directmail-setup", "overview"],
  },
];

const DIRECTMAIL_GUIDE_ZH: LocalizedDirectMailGuide = {
  heading: "阿里云 DirectMail 发信配置",
  lead: "按顺序完成阿里云账号、域名、密钥和站内测试；需要活动送达与行为统计时，再接入追踪与回执。",
  chips: [
    "开通服务",
    "验证域名",
    "创建地址",
    "RAM 密钥",
    "站内连接",
    "测试发送",
    "追踪与回执",
  ],
  securityWarning:
    "请使用你自己的阿里云账号和发件域名。图中的域名是示例，DNS 解析值须从你的阿里云控制台复制；`AccessKey` 和 `Webhook` 令牌只填入对应的安全配置框。",
  stage1Title: "第一段：开通并发出测试信",
  stage1Badge: "必做 · 步骤 01—06",
  stage2Title: "第二段：让活动统计有真实回执",
  stage2Badge: "按需配置 · 步骤 07—08",
  donePrefix: "完成标志：",
  swipeHint: "左右滑动查看完整图示",
  viewOriginalLabel: "看原图",
  dnsTableTitle: "DNS 记录参考（以阿里云控制台生成值为准）",
  dnsTableHeaders: {
    recordType: "记录类型",
    purpose: "用途",
    hostExample: "主机记录示例",
    valueSource: "记录值来源",
    verificationRule: "校验说明",
  },
  dnsRows: [
    {
      recordType: "TXT",
      purpose: "域名所有权",
      hostExample: "`send` 或控制台指定前缀",
      valueSource: "阿里云发信域名「配置」页",
      verificationRule: "严格一字不差复制验证串",
    },
    {
      recordType: "TXT",
      purpose: "SPF 授权发信",
      hostExample: "`send`（当前发信子域）",
      valueSource: "阿里云提供的 `v=spf1 ...`",
      verificationRule: "同一主机名仅保留一条 SPF 记录",
    },
    {
      recordType: "CNAME / TXT",
      purpose: "DKIM 签名校验",
      hostExample: "控制台生成的 DKIM 选择器主机",
      valueSource: "阿里云公钥或 CNAME 目标",
      verificationRule: "确保域名商未自动拼接多余根域名",
    },
    {
      recordType: "TXT",
      purpose: "DMARC 策略",
      hostExample: "`_dmarc.send`",
      valueSource: "`v=DMARC1; p=none; ...`",
      verificationRule: "建议至少配置监控策略以提升信誉",
    },
    {
      recordType: "MX",
      purpose: "退信与域名校验",
      hostExample: "`send`（当前发信子域）",
      valueSource: "阿里云控制台指定 MX 主机与优先级",
      verificationRule: "用子域名发信可避免与主域名企业邮箱冲突",
    },
  ],
  requiredSteps: [
    {
      number: "01",
      title: "开通邮件推送服务",
      place: "阿里云",
      description:
        "准备可管理 DNS 的自有域名，以及已完成阿里云账号认证的管理员。邮件推送需要单独开通；计费方式以阿里云当前页面为准。",
      actions: [
        "进入阿里云「邮件推送 DirectMail」产品页，申请开通服务。",
        "记下使用的区域；后续域名、发件地址、站内通道与 `EventBridge` 都要选同一区域。",
      ],
      done: "可以打开该区域的邮件推送控制台。",
      reference: {
        label: "阿里云：开通邮件推送",
        href: "https://help.aliyun.com/zh/direct-mail/purchase-procedure",
      },
    },
    {
      number: "02",
      title: "添加发件域名并验证 DNS",
      place: "阿里云 + 域名服务商",
      description:
        "建议使用自有子域名，例如 `send.example.com`；它只是示例，请换成你有权管理的域名。",
      actions: [
        "邮件推送控制台 → 发信域名 → 新建域名，打开该域名的「配置」页。",
        "在域名服务商的 DNS 页面，逐项填写控制台给出的所有权、`SPF`、`DKIM`、`DMARC`、`MX` 等记录。记录名和值以你的控制台为准，不要复制别人的解析值。",
        "等待 DNS 生效后，返回邮件推送控制台点击「验证」。",
      ],
      done: "发信域名显示「验证通过」；新域名所需记录均通过校验。",
      reference: {
        label: "阿里云：设置发信域名",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/how-to-configure-sending-domain-names",
      },
      illustration: {
        lightSrc: "/help/directmail-dns.svg",
        darkSrc: "/help/directmail-dns-dark.svg",
        alt: "发信子域名的 DNS 记录从阿里云控制台复制到域名服务商，并返回阿里云验证的流程示意图",
        caption:
          "域名验证示意。图中仅展示记录种类，实际主机名和值由阿里云控制台生成。",
        width: 960,
        height: 300,
      },
    },
    {
      number: "03",
      title: "创建发信地址",
      place: "阿里云",
      description:
        "在已验证域名下创建真正用来发信的地址，例如 `hello@send.example.com`。",
      actions: [
        "邮件推送控制台 → 发信地址 → 新建发信地址，选择刚验证的域名。",
        "如需接收客户回复，设置并验证回信地址；它可以与发信地址不同。",
        "新建后按阿里云提示等待地址可用，再进行站内测试。",
      ],
      done: "发信地址在该区域的控制台可见，且对应域名已验证。",
      reference: {
        label: "阿里云：设置发信地址",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/setup-sender-addresses",
      },
    },
    {
      number: "04",
      title: "创建专用 RAM 访问密钥",
      place: "阿里云 RAM",
      description:
        "为邮局单独创建可调用邮件发送 API 的 RAM 身份，并生成 `AccessKey ID` 与 `AccessKey Secret`。",
      actions: [
        "给该 RAM 身份授予发送所需权限；阿里云提供只允许 `dm:SingleSendMail` 的自定义策略示例。",
        "把新生成的 ID 与 Secret 暂存于安全位置，下一步在本站配置框中填写。Secret 后续不会在本站回显。",
      ],
      done: "拿到一对有效的 AccessKey，并确认它属于当前发信账号。",
      reference: {
        label: "阿里云：RAM 授权示例",
        href: "https://help.aliyun.com/zh/direct-mail/use-ram-users-to-perform-access-control-on-resources",
      },
    },
    {
      number: "05",
      title: "在卖家邮局连接通道",
      place: "本站 · 管理员",
      description:
        "进入「设置 → 发信通道 → 添加 阿里云邮件推送」。以下字段须与阿里云已验证的信息一致。",
      actions: [
        "区域：选择域名和发信地址所在区域；发件域名、发件地址：填你自己的值。",
        "发件人名称：最多 14 个字符；回复地址可选，填写时应是你能收信的地址。",
        "填入 RAM `AccessKey ID` 与 `Secret`，点击「安全保存配置」。先在「店铺信息」保存工作区联系地址。",
      ],
      done: "通道卡片出现，状态为「已配置，待验证」。",
    },
    {
      number: "06",
      title: "发送第一封测试邮件",
      place: "本站 · 管理员",
      description:
        "在通道卡片上点击「发送测试邮件」。本站会发往当前登录管理员自己的已验证邮箱。",
      actions: [
        "检查收件箱和垃圾邮件箱，确认发件地址、名称和回复地址符合预期。",
        "若失败，先核对区域、RAM 权限、发信地址状态，再看通道卡片的错误提示。",
      ],
      done: "收到真实测试信，通道显示「已验证」。",
    },
  ],
  advancedSteps: [
    {
      number: "07",
      title: "开启打开与点击追踪（可选）",
      place: "阿里云 + 本站",
      description:
        "先在阿里云「邮件标签」中新建标签，再在通道卡片的「打开与点击追踪」中启用并填入完全相同的标签名。",
      actions: [
        "标签须真实存在，且使用当前邮件推送账号与区域；本站只接受字母、数字和下划线。",
        "保存后仅影响未来正式活动；打开统计受邮箱客户端图片加载方式影响，点击统计需要邮件里有可访问的 `HTTP(S)` 链接。",
        "本站发送 HTML 追踪邮件，并把退订链接排除在点击统计之外。",
      ],
      done: "通道卡片显示「已开启 · 标签名」。",
      reference: {
        label: "阿里云：打开与点击追踪",
        href: "https://help.aliyun.com/zh/direct-mail/how-do-i-enable-the-data-tracking-feature",
      },
    },
    {
      number: "08",
      title: "接入投递回执 Webhook（推荐）",
      place: "本站 + EventBridge",
      description:
        "回执让活动区分「供应商已受理」和「收件服务器已送达」，也能同步退信、投诉与行为事件。",
      actions: [
        "本站通道卡片 → 投递回执 Webhook →「生成令牌」，立即复制 HTTPS 目标地址与只显示一次的令牌。",
        "阿里云邮件推送控制台开启「事件分发」；在同一区域的 EventBridge 云服务专用事件总线上创建规则。展开本站通道卡片的「EventBridge 事件规则」，按其中模式配置事件源 `acs.dm` 与七类事件。",
        "目标选 `HTTP/HTTPS`，URL 填本站复制的完整 HTTPS 地址，消息体选「完整事件」；展开高级选项，将令牌填入 `Token`（请求头 `x-eventbridge-signature-token`）。生产规则配置重试与 MNS 死信队列。",
        "保存后核对目标 URL 中的 `channel_id` 与当前通道一致。轮换令牌时也要同步修改规则的 `Token`。",
      ],
      done: "小流量正式发送后，通道显示最近回执，活动统计从「等待回执」更新为实际送达或失败。",
      reference: {
        label: "阿里云：邮件推送事件分发",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/set-up-eventbridge",
      },
      illustration: {
        lightSrc: "/help/directmail-receipts.svg",
        darkSrc: "/help/directmail-receipts-dark.svg",
        alt: "DirectMail 发送后由 EventBridge 将签名事件投递到当前通道的 Webhook，再更新活动统计的流程示意图",
        caption: "回执链路示意。每个工作区通道使用自己的目标地址与令牌。",
        width: 960,
        height: 300,
      },
    },
  ],
  acceptanceTitle: "最后：用小名单验收",
  acceptanceSteps: [
    "只添加已同意收信的 1—3 个自有测试地址，创建、预览并确认活动。",
    "管理员开始正式发送；先看到「已受理」，有回执后再核对「已送达」。",
    "已开启追踪时，用邮箱打开图片并点击正文的普通链接，查看打开与点击统计。",
    "用邮件页脚的退订链接完成一次确认，再检查该地址被排除于新活动受众。",
  ],
  ctaPrimaryWorkspace: "前往发信通道设置",
  ctaPrimaryPublicSignedIn: "前往发信通道设置",
  ctaPrimaryPublicAnonymous: "注册并配置 DirectMail",
  ctaEventsLinkLabel: "查看阿里云事件类型",
  ctaEventsHref:
    "https://help.aliyun.com/zh/eventbridge/user-guide/events-of-the-direct-mail-type",
};

const DIRECTMAIL_GUIDE_EN: LocalizedDirectMailGuide = {
  heading: "Alibaba Cloud DirectMail setup",
  lead: "Complete DirectMail activation, domain DNS verification, RAM credentials, and in-app test delivery in order — then enable open/click tracking and EventBridge receipts when ready.",
  chips: [
    "Enable DirectMail",
    "Verify DNS",
    "Sender address",
    "RAM keys",
    "Connect channel",
    "Send test",
    "Tracking & receipts",
  ],
  securityWarning:
    "Use your own Alibaba Cloud account and sending domain. Sample domains below are placeholders — always copy DNS values from your own DirectMail console, and enter `AccessKey` and `Webhook` tokens only inside the secure form fields.",
  stage1Title: "Part 1: Activate & send your first test email",
  stage1Badge: "Required · Steps 01–06",
  stage2Title: "Part 2: Live delivery receipts & engagement tracking",
  stage2Badge: "Optional / Recommended · Steps 07–08",
  donePrefix: "Done when: ",
  swipeHint: "Swipe horizontally to inspect full diagram",
  viewOriginalLabel: "Open full diagram",
  dnsTableTitle: "DNS record quick reference (copy exact values from console)",
  dnsTableHeaders: {
    recordType: "Type",
    purpose: "Purpose",
    hostExample: "Host example",
    valueSource: "Value source",
    verificationRule: "Notes",
  },
  dnsRows: [
    {
      recordType: "TXT",
      purpose: "Domain ownership",
      hostExample: "`send` or console-assigned host",
      valueSource: "DirectMail Domain Configuration page",
      verificationRule: "Copy the verification token verbatim",
    },
    {
      recordType: "TXT",
      purpose: "SPF authorization",
      hostExample: "`send` (sending subdomain)",
      valueSource: "Provided `v=spf1 ...` record",
      verificationRule: "Keep only one SPF TXT record on the same host",
    },
    {
      recordType: "CNAME / TXT",
      purpose: "DKIM signing",
      hostExample: "Console DKIM selector host",
      valueSource: "DirectMail public key or CNAME target",
      verificationRule:
        "Ensure your DNS host does not double-append the root domain",
    },
    {
      recordType: "TXT",
      purpose: "DMARC policy",
      hostExample: "`_dmarc.send`",
      valueSource: "`v=DMARC1; p=none; ...`",
      verificationRule: "Recommended even at `p=none` to build domain trust",
    },
    {
      recordType: "MX",
      purpose: "Bounce & verification",
      hostExample: "`send` (sending subdomain)",
      valueSource: "Console-specified MX host & priority",
      verificationRule:
        "Using a dedicated subdomain avoids conflicting with root-domain mail",
    },
  ],
  requiredSteps: [
    {
      number: "01",
      title: "Enable DirectMail service",
      place: "Alibaba Cloud",
      description:
        "Prepare a custom domain whose DNS you control and a verified Alibaba Cloud Admin account. DirectMail must be activated separately; billing follows Alibaba Cloud's console rates.",
      actions: [
        "Open the Alibaba Cloud DirectMail product console and enable the service.",
        "Note your selected region — your sending domain, sender address, Pixel EDM channel, and `EventBridge` bus must all use the exact same region.",
      ],
      done: "You can open the DirectMail console in your target region.",
      reference: {
        label: "Alibaba Cloud Docs: Purchase & enable",
        href: "https://help.aliyun.com/zh/direct-mail/purchase-procedure",
      },
    },
    {
      number: "02",
      title: "Add a sending domain & verify DNS",
      place: "Alibaba Cloud + DNS Host",
      description:
        "Use a dedicated subdomain such as `send.example.com` (placeholder — replace with a domain you own).",
      actions: [
        "Go to DirectMail Console → Sending Domains → New Domain, then open its Configure screen.",
        "In your DNS provider, add every ownership, `SPF`, `DKIM`, `DMARC`, and `MX` record listed by DirectMail. Always copy hostnames and values directly from your console.",
        "Once DNS propagates, return to the DirectMail console and click Verify.",
      ],
      done: "Your sending domain shows Verified with all DNS checks passing.",
      reference: {
        label: "Alibaba Cloud Docs: Sending domains",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/how-to-configure-sending-domain-names",
      },
      illustration: {
        lightSrc: "/help/directmail-dns-en.svg",
        darkSrc: "/help/directmail-dns-en-dark.svg",
        alt: "Flow diagram showing DNS records copied from Alibaba Cloud DirectMail to your DNS provider and verified back in the DirectMail console",
        caption:
          "Domain verification flow. Record types are illustrative — use the exact hosts and values generated in your console.",
        width: 960,
        height: 300,
      },
    },
    {
      number: "03",
      title: "Create a sender address",
      place: "Alibaba Cloud",
      description:
        "Create the outbound address under your verified domain, such as `hello@send.example.com`.",
      actions: [
        "Go to DirectMail Console → Sender Addresses → Create Sender Address and pick your verified domain.",
        "Set up and verify a reply-to address if customers should reply to a separate inbox.",
        "Wait until Alibaba Cloud marks the address ready before running in-app test sends.",
      ],
      done: "The sender address appears active in that region's console.",
      reference: {
        label: "Alibaba Cloud Docs: Sender addresses",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/setup-sender-addresses",
      },
    },
    {
      number: "04",
      title: "Create dedicated RAM access keys",
      place: "Alibaba Cloud RAM",
      description:
        "Create a dedicated RAM user for Pixel EDM with API send permissions and generate an `AccessKey ID` and `AccessKey Secret`.",
      actions: [
        "Grant least-privilege permissions for sending; Alibaba Cloud provides custom policy examples allowing only `dm:SingleSendMail`.",
        "Store the newly generated ID and Secret temporarily so you can paste them in the next step — the Secret is never displayed again in Pixel EDM after saving.",
      ],
      done: "You have an active AccessKey pair belonging to your DirectMail account.",
      reference: {
        label: "Alibaba Cloud Docs: RAM access control",
        href: "https://help.aliyun.com/zh/direct-mail/use-ram-users-to-perform-access-control-on-resources",
      },
    },
    {
      number: "05",
      title: "Connect the channel in Pixel EDM",
      place: "Pixel EDM · Admin",
      description:
        "Open Settings → Sending channels → Add Alibaba Cloud DirectMail. Every field must match your verified Alibaba Cloud setup.",
      actions: [
        "Region: select the exact region where your domain and sender address live, then fill in your verified sender domain and address.",
        "From name: up to 14 characters. Reply-to is optional; if entered, ensure it receives mail.",
        "Enter your RAM `AccessKey ID` and `AccessKey Secret` and click Save configuration safely. Also make sure your physical address is saved under Store details.",
      ],
      done: "The channel card appears with status Configured, awaiting verification.",
    },
    {
      number: "06",
      title: "Send your first test email",
      place: "Pixel EDM · Admin",
      description:
        "Click Send test email on the channel card. Pixel EDM sends a live message to the signed-in Admin's verified email address.",
      actions: [
        "Check both inbox and spam folders to verify the From address, display name, and reply-to header.",
        "If delivery fails, verify region matching, RAM permissions, and sender status, then inspect the channel card error details.",
      ],
      done: "You receive the test email and the channel card reads Verified.",
    },
  ],
  advancedSteps: [
    {
      number: "07",
      title: "Enable open & click tracking (optional)",
      place: "Alibaba Cloud + Pixel EDM",
      description:
        "Create an Email Tag in Alibaba Cloud DirectMail first, then enable Open & click tracking on your Pixel EDM channel card with the exact same tag name.",
      actions: [
        "The tag must already exist in the same DirectMail account and region. Pixel EDM accepts letters, digits, and underscores only.",
        "Changes apply to future formal campaigns only. Open tracking depends on email client image loading, and click tracking requires valid `HTTP(S)` links.",
        "Pixel EDM dispatches HTML-wrapped messages when tracking is enabled while excluding unsubscribe links from click tracking.",
      ],
      done: "The channel card displays Tracking enabled along with your tag name.",
      reference: {
        label: "Alibaba Cloud Docs: Data tracking",
        href: "https://help.aliyun.com/zh/direct-mail/how-do-i-enable-the-data-tracking-feature",
      },
    },
    {
      number: "08",
      title: "Connect EventBridge delivery receipts (recommended)",
      place: "Pixel EDM + EventBridge",
      description:
        "Receipts distinguish provider acceptance from actual recipient-server delivery and sync bounces, complaints, opens, and clicks.",
      actions: [
        "On your Pixel EDM channel card, open Delivery receipt webhook → Generate token and copy both the HTTPS target URL and one-time token.",
        "Enable Event Distribution in DirectMail, then create a rule on the EventBridge cloud-service bus in the same region using the event source `acs.dm` and the seven event types shown in EventBridge event rules.",
        "Choose `HTTP/HTTPS` as target, paste the full HTTPS URL, select Full Event for payload, and paste the token into `Token` (`x-eventbridge-signature-token` header). Configure retries and an MNS dead-letter queue for production.",
        "Confirm the `channel_id` inside the target URL matches your active channel. Whenever you rotate the webhook token, update the EventBridge rule `Token` too.",
      ],
      done: "After sending a small campaign, recent receipts appear on the channel card and stats advance from Awaiting receipt to Delivered or failed states.",
      reference: {
        label: "Alibaba Cloud Docs: EventBridge setup",
        href: "https://help.aliyun.com/zh/direct-mail/user-guide/set-up-eventbridge",
      },
      illustration: {
        lightSrc: "/help/directmail-receipts-en.svg",
        darkSrc: "/help/directmail-receipts-en-dark.svg",
        alt: "Flow diagram showing DirectMail events routed through Alibaba Cloud EventBridge with a signed token to the Pixel EDM channel webhook to update campaign analytics",
        caption:
          "Delivery receipt pipeline. Each workspace channel uses its own target URL and signing token.",
        width: 960,
        height: 300,
      },
    },
  ],
  acceptanceTitle: "Final check: verify with a small test list",
  acceptanceSteps: [
    "Add 1–3 consented internal test addresses, create a draft campaign, preview it, and lock the audience.",
    "Run a formal send as Admin — confirm tasks start as Accepted and progress to Delivered once receipts arrive.",
    "If tracking is enabled, load images and click a regular link in the test email to confirm open/click metrics update.",
    "Complete an unsubscribe flow using the email footer link and verify that contact is excluded from new campaigns.",
  ],
  ctaPrimaryWorkspace: "Go to channel settings",
  ctaPrimaryPublicSignedIn: "Go to channel settings",
  ctaPrimaryPublicAnonymous: "Sign up & configure DirectMail",
  ctaEventsLinkLabel: "View DirectMail EventBridge event types",
  ctaEventsHref:
    "https://help.aliyun.com/zh/eventbridge/user-guide/events-of-the-direct-mail-type",
};

export function isHelpSectionId(slug: string): slug is HelpSectionId {
  return (HELP_SECTION_IDS as readonly string[]).includes(slug);
}

export function getHelpSections(locale: HelpLocale): LocalizedHelpSection[] {
  const source = locale === "en" ? HELP_SECTIONS_EN : HELP_SECTIONS_ZH;
  return source.map((section) => ({
    ...section,
    steps: section.steps ? [...section.steps] : undefined,
    bullets: section.bullets ? [...section.bullets] : undefined,
    links: section.links
      ? section.links.map((link) => ({ ...link }))
      : undefined,
    keywords: [...section.keywords],
    relatedSlugs: [...section.relatedSlugs],
  }));
}

export function getHelpSectionBySlug(
  slug: string,
  locale: HelpLocale,
): LocalizedHelpSection | null {
  if (!isHelpSectionId(slug)) return null;
  const sections = getHelpSections(locale);
  return sections.find((section) => section.slug === slug) ?? null;
}

export function getAdjacentHelpSections(
  slug: HelpSectionId,
  locale: HelpLocale,
): { prev: LocalizedHelpSection | null; next: LocalizedHelpSection | null } {
  const sections = getHelpSections(locale);
  const index = sections.findIndex((section) => section.slug === slug);
  if (index === -1) return { prev: null, next: null };
  return {
    prev: index > 0 ? sections[index - 1] : null,
    next: index < sections.length - 1 ? sections[index + 1] : null,
  };
}

export function getDirectMailGuide(
  locale: HelpLocale,
): LocalizedDirectMailGuide {
  return locale === "en" ? DIRECTMAIL_GUIDE_EN : DIRECTMAIL_GUIDE_ZH;
}

/** 剥离行内等宽反引号标记，便于纯文本 Meta 描述、JSON-LD 与站内搜索使用。 */
export function stripInlineCodeTicks(text: string): string {
  return text.replace(/`([^`]+)`/g, "$1");
}

function directMailSearchBlob(locale: HelpLocale): string {
  const guide = getDirectMailGuide(locale);
  const parts = [
    guide.heading,
    guide.lead,
    guide.securityWarning,
    ...guide.chips,
    ...guide.acceptanceSteps,
    ...guide.requiredSteps.flatMap((step) => [
      step.title,
      step.place,
      step.description,
      ...step.actions,
      step.done,
    ]),
    ...guide.advancedSteps.flatMap((step) => [
      step.title,
      step.place,
      step.description,
      ...step.actions,
      step.done,
    ]),
  ];
  return stripInlineCodeTicks(parts.join(" ")).toLowerCase();
}

export function searchHelpSections(
  sections: readonly LocalizedHelpSection[],
  query: string,
  locale: HelpLocale,
): LocalizedHelpSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...sections];

  const dmBlob = directMailSearchBlob(locale);

  return sections.filter((section) => {
    const fields: string[] = [
      section.title,
      section.summary,
      section.targetRoleLabel,
      ...section.keywords,
    ];
    if (section.intro) fields.push(section.intro);
    if (section.steps) fields.push(...section.steps);
    if (section.bullets) fields.push(...section.bullets);
    if (section.note) fields.push(section.note);
    if (section.warning) fields.push(section.warning);

    const matched = fields.some((field) =>
      stripInlineCodeTicks(field).toLowerCase().includes(q),
    );
    if (matched) return true;

    if (section.id === "directmail-setup" && dmBlob.includes(q)) {
      return true;
    }

    return false;
  });
}
