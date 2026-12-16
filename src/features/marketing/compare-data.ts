import {
  EDM_PLAN_CATALOG,
  STARTER_TEMPLATE_COUNT,
  formatUsd,
} from "../../lib/billing/edm-plan-catalog";

export const COMPARE_SLUGS = ["mailchimp", "klaviyo", "byo-esp"] as const;

export type CompareSlug = (typeof COMPARE_SLUGS)[number];

export type CompareLocale = "zh-CN" | "en";

export type CompareTableRow = {
  dimension: string;
  pixelEdm: string;
  other: string;
  advantage?: "pixelEdm" | "other" | "neutral";
};

export type CompareFaqItem = {
  id: string;
  question: string;
  answer: string;
};

export type CompareDetailSpec = {
  slug: CompareSlug;
  metaTitle: string;
  metaDescription: string;
  otherName: string;
  pageTitle: string;
  summary: string;
  tldr: string;
  tableRows: readonly CompareTableRow[];
  bestForUs: readonly string[];
  bestForOther: readonly string[];
  faqs: readonly CompareFaqItem[];
};

export type CompareOverviewSpec = {
  title: string;
  description: string;
  principlesTitle: string;
  principlesDescription: string;
  principles: readonly {
    index: string;
    title: string;
    summary: string;
    detail: string;
  }[];
  matrixHeaders: {
    dimension: string;
    pixelEdm: string;
    allInOne: string;
    diyEsp: string;
  };
  matrixRows: readonly {
    dimension: string;
    pixelEdm: string;
    allInOne: string;
    diyEsp: string;
  }[];
  closingTitle: string;
  closingDescription: string;
};

const FREE_CONTACTS =
  EDM_PLAN_CATALOG.free.maxBillableContacts.toLocaleString("en-US");
const PRO_CONTACTS =
  EDM_PLAN_CATALOG.pro.maxBillableContacts.toLocaleString("en-US");
const TEAM_CONTACTS =
  EDM_PLAN_CATALOG.team.maxBillableContacts.toLocaleString("en-US");
const TEAM_SEATS = EDM_PLAN_CATALOG.team.maxActiveMembers;
const FREE_CUSTOM_TEMPLATES = EDM_PLAN_CATALOG.free.maxCustomTemplates ?? 3;
const FREE_CAMPAIGNS = EDM_PLAN_CATALOG.free.maxConfirmedCampaignsPerMonth ?? 3;
const PRO_MONTHLY = formatUsd(EDM_PLAN_CATALOG.pro.monthlyUsd);
const PRO_YEARLY = formatUsd(EDM_PLAN_CATALOG.pro.yearlyUsd);
const TEAM_MONTHLY = formatUsd(EDM_PLAN_CATALOG.team.monthlyUsd);
const TEAM_YEARLY = formatUsd(EDM_PLAN_CATALOG.team.yearlyUsd);

const COMPARE_OVERVIEW: Record<CompareLocale, CompareOverviewSpec> = {
  "zh-CN": {
    title: "选型先算清两笔账：自有通道工作台 vs 传统捆绑 SaaS 与自写脚本",
    description:
      "邮件营销的长期成本与可控性，取决于发信通道是否归你所有、是否按发送封数加价，以及发前合规与防误发是否内建在流程里。",
    principlesTitle: "判断你适合哪种方案的三条标准",
    principlesDescription:
      "不靠模糊营销词对比：以下 3 条架构差异直接决定了团队日常体验与长期账单结构。",
    principles: [
      {
        index: "01",
        title: "软件订阅与 ESP 发信分开算账",
        summary: `卖家邮局工作台固定档位（免费版 $0 / 专业版 ${PRO_MONTHLY}/月 / 团队版 ${TEAM_MONTHLY}/月），邮件投递直接走你自己的 ESP 原价账单，不按发信封数加价。`,
        detail: "适合客户数稳定增长、希望发信边际成本接近云服务商底价的店铺。",
      },
      {
        index: "02",
        title: "纯文本可信触达 vs 重视觉自动化流",
        summary: `卖家邮局主打高可读性的纯文本模板（内置 ${STARTER_TEMPLATE_COUNT} 套电商场景）、动态变量与严格受众快照锁定；若你需要复杂多分支行为触发、拖拽画报或短信，Mailchimp / Klaviyo 更合适。`,
        detail: "我们会在每篇对比中坦诚列出适合选择对方的明确边界。",
      },
      {
        index: "03",
        title: "工作台合规护栏 vs 自己维护裸 API 脚本",
        summary:
          "相比直接调用阿里云 DirectMail 或其他云 ESP API，卖家邮局直接接管授权导入、全球退订令牌签名、实体地址校验、并发限速与团队角色权限。",
        detail: "不用把工程精力花在重复造退订页、回执解析和误发兜底上。",
      },
    ],
    matrixHeaders: {
      dimension: "核心选型维度",
      pixelEdm: "卖家邮局（Pixel EDM）",
      allInOne: "传统一体化平台（Mailchimp / Klaviyo）",
      diyEsp: "自建脚本 / 裸调云 ESP 控制台",
    },
    matrixRows: [
      {
        dimension: "账单结构",
        pixelEdm: `工作台固定档位（$0 / ${PRO_MONTHLY} / ${TEAM_MONTHLY}）+ 自有 ESP 原价结算`,
        allInOne: "按联系人数量与发送量阶梯捆绑计费，规模扩大后月费跃升",
        diyEsp: "仅付云 ESP 发信费，但需承担全部开发与维护工时",
      },
      {
        dimension: "发信通道与域名信誉",
        pixelEdm:
          "直连自有账号（DirectMail 与 Resend 已开放；SES / SendGrid 适配器内置、按批次开放），域名信誉完全独立",
        allInOne: "默认共享平台通道池，独立 IP 或高级隔离通常需高阶套餐",
        diyEsp: "完全使用自有通道与域名，但无统一多通道工作台校验",
      },
      {
        dimension: "邮件形态与自动化",
        pixelEdm: `纯文本与动态变量（含 ${STARTER_TEMPLATE_COUNT} 套电商预置模板），专注可控批量触达`,
        allInOne: "拖拽富文本画报编辑器、多分支自动化流与多渠道触达",
        diyEsp: "完全由模板代码或云控制台原始参数决定",
      },
      {
        dimension: "防误发与合规页脚",
        pixelEdm:
          "授权分流、实体地址校验、签名退订链接、受众快照锁定与管理员二次确认",
        allInOne: "内置平台退订与基础合规检查，名单状态随平台逻辑变动",
        diyEsp: "须自行实现退订令牌签名、防重发队列、退信抑制与地址校验",
      },
      {
        dimension: "中文工作台与本土支付",
        pixelEdm:
          "完整简体中文 / English 双语工作台与退订页；支持支付宝、微信支付与银行卡",
        allInOne: "以英文界面与国际信用卡为主，跨境团队中文协作成本较高",
        diyEsp: "云控制台界面面向研发，缺乏面向运营与查看者的角色分工",
      },
    ],
    closingTitle: "已经清楚自己的边界？一分钟先试用免费工作区",
    closingDescription: `免费版包含 ${FREE_CONTACTS} 位有效客户、${FREE_CUSTOM_TEMPLATES} 个自定义模板与 ${STARTER_TEMPLATE_COUNT} 套预置模板，支持直接校验你的阿里云 DirectMail 或 Resend 通道。`,
  },
  en: {
    title:
      "Compare email architectures clearly: Two transparent bills vs. bundled suites & raw scripts",
    description:
      "Long-term email cost and reliability depend on whether you control your sending channel, avoid per-email markup, and enforce consent and snapshot checks before sending.",
    principlesTitle: "Three criteria to choose the right setup",
    principlesDescription:
      "No vague marketing checklists — these three architectural choices drive your daily workflow and total cost.",
    principles: [
      {
        index: "01",
        title: "Separate workspace software from ESP transport costs",
        summary: `Pixel EDM charges predictable workspace tiers (Free $0 / Pro ${PRO_MONTHLY}/mo / Team ${TEAM_MONTHLY}/mo) while your email traffic bills directly through your own ESP account with zero markup.`,
        detail:
          "Ideal when your list grows and you want raw provider transport pricing.",
      },
      {
        index: "02",
        title: "Plain-text reliability vs. drag-and-drop automation suites",
        summary: `Pixel EDM focuses on high-clarity plain-text outreach (${STARTER_TEMPLATE_COUNT} starter templates included), dynamic variables, and locked audience snapshots. If you need visual canvas builders or multi-branch behavior flows, Mailchimp or Klaviyo fits better.`,
        detail:
          "Every comparison page below explicitly calls out where alternatives win.",
      },
      {
        index: "03",
        title: "Built-in compliance guardrails vs. maintaining raw ESP scripts",
        summary:
          "Instead of coding your own unsubscribe endpoints, suppression lists, webhook verifiers, and campaign snapshot locks on top of cloud ESP APIs, Pixel EDM ships them ready for non-technical operators.",
        detail:
          "Keep engineering time on your store while marketing runs safe campaigns.",
      },
    ],
    matrixHeaders: {
      dimension: "Evaluation dimension",
      pixelEdm: "Pixel EDM",
      allInOne: "Bundled suites (Mailchimp / Klaviyo)",
      diyEsp: "Raw ESP console / custom scripts",
    },
    matrixRows: [
      {
        dimension: "Pricing structure",
        pixelEdm: `Fixed tiers ($0 / ${PRO_MONTHLY} / ${TEAM_MONTHLY} per mo) + direct ESP bill`,
        allInOne:
          "Bundled tiers scaling simultaneously with contacts, sends, and add-ons",
        diyEsp:
          "Raw ESP usage cost only, plus ongoing engineering & ops maintenance",
      },
      {
        dimension: "Sending channel & reputation",
        pixelEdm:
          "BYO account (DirectMail & Resend live now; SES & SendGrid adapters built-in for staged rollout) with isolated domain reputation",
        allInOne:
          "Shared sending pools by default; dedicated isolation typically gated to upper tiers",
        diyEsp:
          "Full channel ownership, without unified team checklists or campaign locks",
      },
      {
        dimension: "Authoring & automation",
        pixelEdm: `Plain-text emails + variables (${STARTER_TEMPLATE_COUNT} e-commerce starter templates included) built for deliberate campaigns`,
        allInOne:
          "Visual drag-and-drop HTML editors, multi-branch automations, and omnichannel flows",
        diyEsp: "Raw templates or bespoke code maintained by engineers",
      },
      {
        dimension: "Safety & compliance guardrails",
        pixelEdm:
          "Consent separation, physical address check, signed unsubscribe links, snapshot locking, and admin send confirmation",
        allInOne:
          "Platform-managed unsubscribes and standard compliance tools tied to their list model",
        diyEsp:
          "You build and audit unsubscribe tokens, bounce suppression, and rate limits yourself",
      },
      {
        dimension: "Bilingual UX & checkout",
        pixelEdm:
          "Full English & Simplified Chinese workspace + bilingual unsubscribe pages; Cards, Apple/Google Pay, Alipay & WeChat Pay",
        allInOne:
          "Primarily English-first workflows and international card billing",
        diyEsp:
          "Developer consoles unsuitable for non-technical editors or read-only stakeholders",
      },
    ],
    closingTitle: "Ready to test the workflow yourself?",
    closingDescription: `Start free with up to ${FREE_CONTACTS} active contacts, ${FREE_CUSTOM_TEMPLATES} custom templates, and all ${STARTER_TEMPLATE_COUNT} starter templates — connect your Alibaba DirectMail or Resend domain in minutes.`,
  },
};

const COMPARE_DETAILS: Record<
  CompareLocale,
  Record<CompareSlug, CompareDetailSpec>
> = {
  "zh-CN": {
    mailchimp: {
      slug: "mailchimp",
      metaTitle: "卖家邮局 vs Mailchimp：自有通道工作台与传统营销套件对比",
      metaDescription:
        "客观对比卖家邮局（Pixel EDM）与 Mailchimp 在发信通道归属、计费模式、纯文本可信触达、团队协作与中文跨境工作流上的差异，明确各自适用场景。",
      otherName: "Mailchimp",
      pageTitle: "卖家邮局（Pixel EDM）vs Mailchimp",
      summary:
        "Mailchimp 是老牌全功能视觉营销套件；卖家邮局则将工作台订阅与自有 ESP 通道彻底拆开，把重点放在纯文本送达可控性、防误发快照与中英双语团队协作。",
      tldr: `如果你希望把邮件通道费用按官方原价直接留在自己的阿里云 DirectMail 或 Resend 账号里（Amazon SES 与 SendGrid 适配器已内置、按批次开放），且日常以通知、回访、上新和轻量促销为主，卖家邮局能提供清晰封顶的软件订阅（专业版 ${PRO_MONTHLY}/月、团队版 ${TEAM_MONTHLY}/月）；如果你重度依赖拖拽式视觉画报排版、多分支自动化客户旅程或第三方应用市场，Mailchimp 更成熟。`,
      tableRows: [
        {
          dimension: "计费与成本结构",
          pixelEdm: `软件订阅与发信通道分开：免费版 $0（${FREE_CONTACTS} 客户）、专业版 ${PRO_MONTHLY}/月（年付 ${PRO_YEARLY}）、团队版 ${TEAM_MONTHLY}/月（年付 ${TEAM_YEARLY}），ESP 发信按原价自付零加价。`,
          other:
            "按联系人规模与发送倍数阶梯捆绑订阅；软件能力与代发通道打包在一起，随名单或发送量增长逐档上调费用。",
          advantage: "pixelEdm",
        },
        {
          dimension: "发信通道与域名隔离",
          pixelEdm:
            "强制直连你自己的 ESP 账号（当前正式开放阿里云 DirectMail 与 Resend；Amazon SES、SendGrid 适配器与回执已内置待开放），域名 SPF/DKIM/DMARC 信誉完全归你自己。",
          other:
            "默认使用 Mailchimp 共享发送池；多商户共享同一基础设施，独立 IP 仅在更高阶方案提供。",
          advantage: "pixelEdm",
        },
        {
          dimension: "邮件编辑与内容形态",
          pixelEdm: `专注纯文本邮件与 7 个动态变量，免费内置 ${STARTER_TEMPLATE_COUNT} 套电商场景模板，避免重度 HTML 排版错位与促销标签折叠。`,
          other:
            "提供成熟的拖拽式 HTML 视觉编辑器、丰富设计模板库、内容区块与品牌素材库。",
          advantage: "other",
        },
        {
          dimension: "自动化营销流与集成",
          pixelEdm:
            "专注可控的「草稿 → 预览 → 锁定受众快照 → 管理员二次确认」单次或周期人工复核活动，暂不提供多分支自动流。",
          other:
            "具备完善的多分支 Customer Journey 自动化流、站点表单弹窗及数百家建站/CRM 插件生态。",
          advantage: "other",
        },
        {
          dimension: "防误发与发送前检查",
          pixelEdm:
            "导入严格区分已订阅与未确认；发前强制检查实体邮寄地址与占位符；锁定名单快照并须输入活动名称二次确认。",
          other:
            "提供基础受众分群、发送检查清单与取消订阅链接，但允许同一套运营角色直接完成编辑并调度发出。",
          advantage: "pixelEdm",
        },
        {
          dimension: "退订与跨语言体验",
          pixelEdm:
            "内置工作区级退订隔离与 HMAC 签名退订页，支持 ?lang 与 Accept-Language 自动识别中英文或双语兜底。",
          other:
            "支持标准化单语/基础自定义退订页，但面向中英混合跨境团队的本地化操作指引较少。",
          advantage: "pixelEdm",
        },
        {
          dimension: "团队角色与审计日志",
          pixelEdm: `团队版支持最多 ${TEAM_SEATS} 席位，拆分管理员 / 运营 / 查看者三档权限，运营可建草稿但无权改通道或正式发送；保留完整操作日志。`,
          other:
            "支持多用户协作与权限分级，高阶日志审计与多席位随套餐提升开放。",
          advantage: "neutral",
        },
        {
          dimension: "工作台语言与付款方式",
          pixelEdm:
            "原生简体中文与 English 界面切换；支持信用卡/借记卡、Apple Pay、Google Pay、支付宝与微信支付（暂不支持 PayPal）。",
          other: "以英文界面与国际信用卡/PayPal 等欧美支付方式为主。",
          advantage: "pixelEdm",
        },
      ],
      bestForUs: [
        "拥有独立站或外贸品牌，已经（或准备）配置自有发信域名与阿里云 DirectMail 或 Resend（或等待 SES/SendGrid 开放）的团队。",
        "不想为每封发出邮件支付软件平台加价，且名单中同时有活跃客户与只保留不常发信的留存客户。",
        "重视发前人为核对、运营/管理员职责隔离，以及中英双语团队共同协作的店铺。",
      ],
      bestForOther: [
        "需要拖拽式富文本画报、商品卡片拼图与品牌视觉期刊排版的消费品团队。",
        "高度依赖事件触发的多分支自动化旅程（如浏览未购、阶梯优惠自动流）与现成 Shopify/Woo 插件。",
        "不愿自己申请云 ESP 账号、配置 DNS（SPF/DKIM/DMARC）或维护 Webhook 秘钥的新手用户。",
      ],
      faqs: [
        {
          id: "mc-q1",
          question:
            "从 Mailchimp 迁移到卖家邮局需要重新导客户吗？退订状态怎么处理？",
          answer:
            "需要通过 CSV 导出已订阅与已退订清单后分批导入。建议先导入已退订/退信名单标记状态，再导入已明确授权的客户，避免向原平台已退订收件人再次发送。",
        },
        {
          id: "mc-q2",
          question: "为什么卖家邮局目前只默认做纯文本而不做拖拽 HTML 编辑器？",
          answer:
            "外贸跟进、老客回访与店铺公告中，纯文本邮件更接近一对一真实来信，不容易在 Gmail 等收件箱触发复杂排版折行或过重广告感。未来如扩展能力也会以可预测与安全校验为前提。",
        },
        {
          id: "mc-q3",
          question: "卖家邮局现在就支持接 Mailchimp 里的同款通道吗？",
          answer:
            "卖家邮局对接的是底层的云 ESP 账号而非共享营销代发池。目前所有工作区已正式开放阿里云邮件推送（DirectMail）与 Resend 直连；Amazon SES、SendGrid 的适配器及回执处理也已内置代码，待生产云资源验收后逐步开放。",
        },
        {
          id: "mc-q4",
          question: "如果团队只用免费版测试，有哪些明确限制？",
          answer: `免费版包含最多 ${FREE_CONTACTS} 位有效客户、${FREE_CUSTOM_TEMPLATES} 个自定义模板（另含 ${STARTER_TEMPLATE_COUNT} 套预置模板）、每月 ${FREE_CAMPAIGNS} 场已确认活动，不含打开/点击统计与操作日志，不绑卡可长期验证流程。`,
        },
      ],
    },
    klaviyo: {
      slug: "klaviyo",
      metaTitle: "卖家邮局 vs Klaviyo：轻量可控发信工作台与深度电商自动化对比",
      metaDescription:
        "诚实对比卖家邮局（Pixel EDM）与 Klaviyo：自建通道零加价工作台 vs 面向 Shopify 深度数据归因与多分支自动化的电商 CRM 引擎。",
      otherName: "Klaviyo",
      pageTitle: "卖家邮局（Pixel EDM）vs Klaviyo",
      summary:
        "Klaviyo 是围绕店铺实时订单事件、SMS 与复杂行为流构建的电商自动化引擎；卖家邮局定位截然不同——它是一座安静、低成本、可把自有发信通道与合规确认掌握在自己手里的发信工作台。",
      tldr: `如果你的团队已经配备专职运营，需要 Shopify 结账级实时事件触发、SMS 短信协同与多分支自动化归因，Klaviyo 是行业标杆；如果你不需要复杂的实时行为流引擎，只想用固定软件订阅（${PRO_MONTHLY}/月起，团队版 ${TEAM_MONTHLY}/月封顶）配合自己的 ESP 发信通道稳妥发送活动、回访与物流通知，卖家邮局会轻得多、账单也更可控。`,
      tableRows: [
        {
          dimension: "产品定位与复杂度",
          pixelEdm:
            "轻量邮件工作台：集中管理授权名单、纯文本模板、发前快照锁定与可控人工确认发送。",
          other:
            "全栈电商营销数据平台（CDP + Email + SMS + 预测分析 + 复杂自动化流）。",
          advantage: "neutral",
        },
        {
          dimension: "计费随名单增长的曲线",
          pixelEdm: `只分 Free（${FREE_CONTACTS}）/ Pro（${PRO_CONTACTS}）/ Team（${TEAM_CONTACTS}）三档固定工作台月费，ESP 发信由你名下账号直付，不按单次邮件加价。`,
          other:
            "随活跃档案数、邮件量及 SMS 短信点数联动升级，高活跃周期还可能触发档位自动上浮。",
          advantage: "pixelEdm",
        },
        {
          dimension: "电商实时事件与自动化流",
          pixelEdm: `提供 ${STARTER_TEMPLATE_COUNT} 套电商场景模板（含弃购/物流/复购/评价文案），通过工作台导入/标签筛选发出，暂不直连店站购物车实时 Webhook 自动触发。`,
          other:
            "深度原生集成 Shopify 等电商平台，支持加购、结账流失、预测复购窗口的毫秒级自动触发与归因。",
          advantage: "other",
        },
        {
          dimension: "多渠道触达（SMS / Push）",
          pixelEdm:
            "专注电子邮件单一渠道的合规与送达确定性，不含 SMS 与 App 推送。",
          other: "原生支持 Email、SMS 短信与移动端 Push 联合编排。",
          advantage: "other",
        },
        {
          dimension: "发信通道所有权",
          pixelEdm:
            "直接使用你的自有 ESP（DirectMail 与 Resend 已上线，SES / SendGrid 即将开放），发送日志与退信事件与你的云账号一一对应。",
          other:
            "由平台基础设施统一调度投递，深度配置独立发送域或专属 IP 需更高档位支持。",
          advantage: "pixelEdm",
        },
        {
          dimension: "发前人为防误发机制",
          pixelEdm:
            "受众快照锁定后才允许发送，必须由工作区管理员核对发件人、实体地址与收件人总数并输入活动名确认。",
          other:
            "强调自动化流后台静默运行；活动发送灵活，但缺乏面向多角色协作的强快照锁与管理员口令式二次确认。",
          advantage: "pixelEdm",
        },
        {
          dimension: "团队协作与本土化支持",
          pixelEdm: `团队版（${TEAM_MONTHLY}/月）即含 ${TEAM_SEATS} 席位与管理员/运营/查看者角色，中英双语界面并支持支付宝、微信支付。`,
          other: "主要面向英文与欧美电商生态设计，支付以国际卡为主。",
          advantage: "pixelEdm",
        },
      ],
      bestForUs: [
        "年发信需求稳定但不想被高阶自动化平台月费捆绑的独立站、工贸一体品牌与小团队。",
        "不希望自动化脚本在后台“悄悄给未确认客户发信”，更偏好「准备完 → 预览 → 锁快照 → 管理员点确认」的稳健节奏。",
        "需要中英文切换后台、支持国内常用支付方式（支付宝/微信支付）以及阿里云 DirectMail 与 Resend 直连的团队。",
      ],
      bestForOther: [
        "GMV 依赖实时弃购挽回 Flow、浏览流失触发以及精准到单笔订单 ROI 归因的成熟 Shopify 大店。",
        "同时需要邮件 + SMS 短信 + 弹窗表单一体化的营销增长团队。",
        "需要富文本商品动态推荐区块（基于订单历史实时渲染 SKU 图片）的场景。",
      ],
      faqs: [
        {
          id: "kl-q1",
          question: "卖家邮局能替代 Klaviyo 的全自动弃购挽回 Flow 吗？",
          answer:
            "目前不能自动监听购物车事件实时触发。卖家邮局内置了「弃购挽回」与「物流通知」纯文本模板，适合团队将导出的未结算/已发货名单按标签整理后人工复核并批量发送。",
        },
        {
          id: "kl-q2",
          question: "如果我已经买了高客单 Shopify 店铺，适合两者并存吗？",
          answer:
            "不少团队会用店铺自带或高阶流处理瞬时交易触发，同时用卖家邮局连接自有 ESP 发月度回访、批发老客联系或重要通知，以独立域名与纯文本确保进箱率并压低常规沟通成本。",
        },
        {
          id: "kl-q3",
          question: "专业版和团队版之间差在哪里？我需要一上来就买团队版吗？",
          answer: `如果只有你一人操作，专业版（${PRO_MONTHLY}/月，最多 ${PRO_CONTACTS} 位有效客户，不限模板与活动）就够用了；只有当你需要邀请同事分别担任运营或只读查看者（最多 ${TEAM_SEATS} 席），或需要保留超过 7 天的完整操作日志时，再选团队版（${TEAM_MONTHLY}/月）。`,
        },
        {
          id: "kl-q4",
          question: "为什么不内置发送后自动重试未知异常？",
          answer:
            "在真实发信场景中，网络超时后盲目自动重试极易导致同一客户收到两封相同促销信。卖家邮局将状态未知的任务标出来交给管理员核对，避免重复触达损害品牌声誉。",
        },
      ],
    },
    "byo-esp": {
      slug: "byo-esp",
      metaTitle:
        "卖家邮局 vs 直接用云 ESP 控制台 / 自写脚本：省掉哪些隐形工程量",
      metaDescription:
        "既然已经在用阿里云 DirectMail 或其他云 ESP 账号，为什么还要接入卖家邮局工作台？逐项拆解授权名单管理、退订签名、回执解析、快照锁定与团队防误发。",
      otherName: "云 ESP 控制台 / 自写脚本",
      pageTitle: "卖家邮局 vs 直接用云 ESP 控制台 / 自写脚本",
      summary:
        "阿里云 DirectMail 等云 ESP 擅长稳定投递本身，但它们是面向研发的基础设施，而不是给运营、客服与店主协作的合规发信工作台。",
      tldr: `云 ESP 原生控制台和自写脚本能把单封邮件发出去，却不帮你管理「谁授权了订阅」「谁点了退订」「运营能不能改模板但不能点发送」以及「发送前预览每一行变量和实体地址」。卖家邮局把这整套日常工作台和防误发安全护栏直接套在你自己的 ESP 账号之上，省去数周自研与长期运维负担。`,
      tableRows: [
        {
          dimension: "发信成本",
          pixelEdm: `在云 ESP 原价基础上仅增加固定软件订阅（免费版 $0 / 专业版 ${PRO_MONTHLY}/月 / 团队版 ${TEAM_MONTHLY}/月），零通道加价。`,
          other:
            "只付云 ESP 按量资费，但需持续投入研发工时搭建并维护发信后台、退订接口与回执消费服务。",
          advantage: "neutral",
        },
        {
          dimension: "客户授权与抑制名单",
          pixelEdm:
            "内置订阅状态（已订阅 / 未确认 / 已退订）、手动授权留痕、硬退信与投诉自动抑制，重新导入也不会误恢复已退订用户。",
          other:
            "云 ESP 控制台通常只提供基础黑名单或原始 CSV 上传，缺乏店铺级「已订阅 vs 未确认」合规分流逻辑。",
          advantage: "pixelEdm",
        },
        {
          dimension: "一键退订页与防伪造令牌",
          pixelEdm:
            "自动为每封活动邮件生成带 HMAC 签名的双语退订链接与实体邮寄地址页脚，收件人点击后立即写入全局防打扰名单。",
          other:
            "必须自己编写签名令牌服务、公开退订落地页、防止参数遍历与同步回写本地数据库。",
          advantage: "pixelEdm",
        },
        {
          dimension: "发前预览与受众快照",
          pixelEdm: `支持 ${STARTER_TEMPLATE_COUNT} 套预置及无限自定义模板、变量缺失预警、锁定收件人快照，并要求管理员输入活动名称确认发送。`,
          other:
            "自写脚本一跑错参数或 SQL 条件就可能发给全表；控制台批量发送通常缺少多人审批与锁定快照机制。",
          advantage: "pixelEdm",
        },
        {
          dimension: "回执 Webhook 与状态追踪",
          pixelEdm:
            "内置阿里云 EventBridge HTTP 验签与事件消费队列，以及 Resend Signed Webhook 投递回执（SES SNS 与 SendGrid Signed Event Webhook 适配器也已内置待放开），自动映射接收、送达、退信、打开与点击（Resend 首版不含打开与点击追踪）。",
          other:
            "需要自己对接服务商各不相同的 Webhook 签名算法、握手确认逻辑与失败重试补偿。",
          advantage: "pixelEdm",
        },
        {
          dimension: "团队角色与权限隔离",
          pixelEdm: `团队版支持最多 ${TEAM_SEATS} 席位，将管理员、运营与只读查看者彻底隔离，敏感 AccessKey 加密存储且运营不可见。`,
          other:
            "直接分发云控制台子账号风险高、操作门槛大，非技术同事极易在云控制台误点或混淆环境。",
          advantage: "pixelEdm",
        },
        {
          dimension: "纯系统事务性通知（OTP/验证码）",
          pixelEdm:
            "专为客户沟通与营销活动设计，不用于高并发登录验证码或毫秒级系统告警直发。",
          other:
            "后端微服务直接调云 ESP 单封 API 发送验证码、密码重置与订单瞬时回执最直接高效。",
          advantage: "other",
        },
      ],
      bestForUs: [
        "已经开通了阿里云 DirectMail 或 Resend 域名和密钥，但不希望团队天天在云控制台裸传 CSV 或找工程师改脚本发邮件。",
        "有专职运营或客服参与撰稿、整理客户名单，需要把「编辑权」和「通道密钥/正式发信确认权」分开的店铺。",
        "重视合规退订（支持中英文收件人）、操作审计记录以及可控并发限速的团队。",
      ],
      bestForOther: [
        "只需要发送用户注册验证码、支付成功通知等纯后端事务性邮件（Transactional Email），建议直接由业务后端调云 ESP API。",
        "公司已有专职营销工具研发团队，且需求高度绑定内部私有 ERP/CRM 数据库字段与自定义调度规则。",
      ],
      faqs: [
        {
          id: "byo-q1",
          question: "连上卖家邮局后，我的云 ESP 密钥安全吗？",
          answer:
            "所有通道凭据均通过服务端加密信封存储在独立的工作区密钥环中，浏览器端与运营/查看者角色均无法回显明文 Secret；断开通道即删除已保存凭据。文档中也提供了最小权限 RAM 策略指引。",
        },
        {
          id: "byo-q2",
          question: "如果我已经有在发验证码的 DirectMail 域名，还能接过来吗？",
          answer:
            "可以，但行业最佳实践是为营销/活动联络单独配置子域名（如 mail.yourstore.com）和独立的发信账号标签，避免与验证码等事务邮件共用信誉相互影响。",
        },
        {
          id: "byo-q3",
          question:
            "你们现在支持哪些自有 ESP 通道？SES 和 SendGrid 什么时候开放？",
          answer:
            "阿里云 DirectMail 与 Resend 均已正式开放，所有工作区都可以接入：Resend 使用自有账号与已验证域名，通过 Signed Webhook 接收投递回执（首版暂不支持打开与点击追踪）。Amazon SES（含 SNS 签名与配置集）和 SendGrid（含 Signed Event Webhook）的适配器、UI 配置字段与 Edge Function 均已在代码库中完成，目前保持分批开放状态，待对应云端基础设施与人工端到端验收完成后再逐家放开。",
        },
        {
          id: "byo-q4",
          question: "卖家邮局的日发信安全护栏会限制我阿里云账号自己的额度吗？",
          answer: `不会改变你云账号的官方额度。卖家邮局内置的日发信护栏（免费版 ${EDM_PLAN_CATALOG.free.dailySendQuota.toLocaleString("en-US")}、专业版 ${EDM_PLAN_CATALOG.pro.dailySendQuota.toLocaleString("en-US")}、团队版 ${EDM_PLAN_CATALOG.team.dailySendQuota.toLocaleString("en-US")} 封/日）仅作多租户公平与防脚本失控保护；实际发送速率同时受限于你通道上的设置与云账号本身限额。`,
        },
      ],
    },
  },
  en: {
    mailchimp: {
      slug: "mailchimp",
      metaTitle: "Pixel EDM vs Mailchimp: BYO ESP Workspace vs Bundled Suite",
      metaDescription:
        "An honest comparison between Pixel EDM and Mailchimp across ESP billing ownership, plain-text deliverability, consent separation, snapshot locking, and bilingual team workflows.",
      otherName: "Mailchimp",
      pageTitle: "Pixel EDM vs Mailchimp",
      summary:
        "Mailchimp is a mature all-in-one visual email marketing suite; Pixel EDM separates predictable workspace pricing from your own ESP transport channel with plain-text discipline and pre-send snapshot locks.",
      tldr: `If you want raw ESP transport billed directly through your own Alibaba Cloud DirectMail or Resend account (with Amazon SES and SendGrid adapters built-in for staged rollout) plus calm plain-text outreach, Pixel EDM keeps software costs predictable (Pro ${PRO_MONTHLY}/mo, Team ${TEAM_MONTHLY}/mo). If your team relies on drag-and-drop visual newsletters, complex multi-branch journeys, or an app marketplace, Mailchimp is the stronger fit.`,
      tableRows: [
        {
          dimension: "Billing structure",
          pixelEdm: `Two separate bills: workspace software at Free $0 (${FREE_CONTACTS} contacts), Pro ${PRO_MONTHLY}/mo (${PRO_YEARLY}/yr), or Team ${TEAM_MONTHLY}/mo (${TEAM_YEARLY}/yr), plus direct provider rates on your own ESP.`,
          other:
            "Bundled contact-tier and email-volume pricing where software features and delivery transport scale together in one subscription.",
          advantage: "pixelEdm",
        },
        {
          dimension: "ESP ownership & reputation",
          pixelEdm:
            "Mandatory connection to your own ESP account (Alibaba Cloud DirectMail and Resend live today; Amazon SES and SendGrid adapters built-in for staged rollout). SPF, DKIM, and DMARC stay solely under your domain.",
          other:
            "Shared sending infrastructure by default; dedicated IP isolation typically requires upper-tier plans.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Authoring & content format",
          pixelEdm: `Plain-text emails with 7 dynamic variables and ${STARTER_TEMPLATE_COUNT} free starter templates built for clean inbox delivery without heavy HTML bloat.`,
          other:
            "Full drag-and-drop visual HTML builder, image layouts, content blocks, and rich template libraries.",
          advantage: "other",
        },
        {
          dimension: "Automations & app ecosystem",
          pixelEdm:
            "Deliberate campaign workflow (draft → preview → lock audience snapshot → admin confirmation) rather than multi-branch behavioral flows.",
          other:
            "Mature multi-step Customer Journeys, pop-up forms, and hundreds of e-commerce and CRM integrations.",
          advantage: "other",
        },
        {
          dimension: "Pre-send safety & guardrails",
          pixelEdm:
            "Separates subscribed vs. unconfirmed contacts, checks physical mailing addresses before dispatch, locks the audience snapshot, and requires typed campaign confirmation.",
          other:
            "Provides standard audience segments and unsubscribe tags, but operators can typically edit and fire campaigns without a hard snapshot/admin split.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Bilingual unsubscribe handling",
          pixelEdm:
            "Workspace-scoped suppression plus HMAC-signed unsubscribe pages adapting automatically across English, Chinese, and bilingual recipients.",
          other:
            "Standard single-language or manual custom unsubscribe pages with limited built-in Chinese/English workflow support.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Roles & audit visibility",
          pixelEdm: `Team plan includes up to ${TEAM_SEATS} seats split cleanly across Admin, Editor, and Viewer roles with full activity logs.`,
          other:
            "Supports multi-user access and permissions; deeper audit and seat limits expand on higher plans.",
          advantage: "neutral",
        },
        {
          dimension: "Language & payment methods",
          pixelEdm:
            "Native English and Simplified Chinese UI; supports Cards, Apple Pay, Google Pay, Alipay, and WeChat Pay (PayPal unavailable).",
          other:
            "English-first UI with standard international card and PayPal billing.",
          advantage: "pixelEdm",
        },
      ],
      bestForUs: [
        "Export and DTC brands already managing (or ready to manage) their own verified sending domain on Alibaba DirectMail or Resend — or preparing for staged SES / SendGrid rollout.",
        "Teams that want predictable software pricing without paying markup on every email sent.",
        "Cross-border teams that want bilingual English/Chinese support, strict Editor vs. Admin controls, and pre-send snapshot locks.",
      ],
      bestForOther: [
        "Teams sending image-heavy visual newsletters, lookbooks, or drag-and-drop promotional flyers.",
        "Stores heavily dependent on automated multi-branch customer journeys, pop-up lead capture, and one-click app integrations.",
        "Founders who prefer not to touch DNS records, cloud ESP accounts, or webhook setup at all.",
      ],
      faqs: [
        {
          id: "mc-q1",
          question:
            "How should we migrate contacts from Mailchimp without emailing unsubscribed shoppers?",
          answer:
            "Export subscribed and unsubscribed lists separately as CSVs. Import suppressed/unsubscribed contacts first or tag statuses explicitly so Pixel EDM's workspace suppression keeps them excluded before your first campaign.",
        },
        {
          id: "mc-q2",
          question:
            "Why does Pixel EDM focus on plain-text templates instead of a drag-and-drop HTML builder?",
          answer:
            "For founder notes, export follow-ups, shipping updates, and win-back outreach, plain-text emails look like real human correspondence and avoid layout breakage or overly promotional rendering across inboxes.",
        },
        {
          id: "mc-q3",
          question: "Which ESPs can I connect in Pixel EDM today?",
          answer:
            "Alibaba Cloud DirectMail and Resend are live across all workspaces today. Amazon SES and SendGrid adapters, UI forms, and signed webhook handlers are built into the codebase and rolling out in stages after production verification.",
        },
        {
          id: "mc-q4",
          question: "What are the exact limits if we just test on Free?",
          answer: `Free includes up to ${FREE_CONTACTS} active contacts, ${FREE_CUSTOM_TEMPLATES} custom templates (plus ${STARTER_TEMPLATE_COUNT} starter templates), and ${FREE_CAMPAIGNS} confirmed campaigns per month without requiring a credit card.`,
        },
      ],
    },
    klaviyo: {
      slug: "klaviyo",
      metaTitle:
        "Pixel EDM vs Klaviyo: Calm BYO-ESP Outreach vs Deep E-Commerce Automation",
      metaDescription:
        "Honest comparison between Pixel EDM and Klaviyo: predictable two-bill workspace on your own ESP vs real-time Shopify event automation, SMS, and revenue attribution.",
      otherName: "Klaviyo",
      pageTitle: "Pixel EDM vs Klaviyo",
      summary:
        "Klaviyo is an enterprise-grade e-commerce data and automation engine built around real-time store events and SMS; Pixel EDM is intentionally lighter, giving you direct ESP ownership and human-verified dispatch.",
      tldr: `If your store growth relies on real-time Shopify checkout triggers, SMS flows, dynamic product blocks, and granular revenue attribution, Klaviyo is built for that job. If you do not need a heavy CDP/flow engine and want calm, predictable pricing (${PRO_MONTHLY}/mo Pro, ${TEAM_MONTHLY}/mo Team) on your own ESP with strict pre-send checks, Pixel EDM saves budget and complexity.`,
      tableRows: [
        {
          dimension: "Core product scope",
          pixelEdm:
            "Focused email operations workspace: consented contact lists, plain-text templates, snapshot locking, and admin-confirmed sends.",
          other:
            "Full customer data platform combining email, SMS, predictive analytics, dynamic product feeds, and automated flows.",
          advantage: "neutral",
        },
        {
          dimension: "Pricing curve as lists scale",
          pixelEdm: `Flat Free (${FREE_CONTACTS}) / Pro (${PRO_CONTACTS}) / Team (${TEAM_CONTACTS}) tiers; actual email volume bills directly through your ESP with zero markup.`,
          other:
            "Scales with active profiles, email volume, and SMS credits, with costs rising substantially as list and flow usage expand.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Real-time store event flows",
          pixelEdm: `Includes ${STARTER_TEMPLATE_COUNT} e-commerce templates (abandoned cart, shipping, win-back, reviews) for segmented outreach; does not ingest live storefront cart webhooks automatically.`,
          other:
            "Deep native Shopify and storefront integrations triggering real-time flows on browse, add-to-cart, checkout, and fulfillment events.",
          advantage: "other",
        },
        {
          dimension: "SMS & push channels",
          pixelEdm:
            "Email-only by design so deliverability, consent, and unsubscribe rules stay crystal clear.",
          other:
            "Native omnichannel orchestration across email, SMS, and mobile push.",
          advantage: "other",
        },
        {
          dimension: "Sending channel control",
          pixelEdm:
            "Direct connection to your own ESP account (DirectMail and Resend live; SES & SendGrid adapters built-in for staged rollout) with per-campaign locked provider snapshots.",
          other:
            "Managed platform sending infrastructure; dedicated sending isolation is geared toward higher-volume accounts.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Pre-send human verification",
          pixelEdm:
            "Requires previewing variables, locking the exact recipient snapshot, and explicit admin confirmation by typing the campaign name.",
          other:
            "Optimized for automated background triggers running continuously with flexible editorial access.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Team seats & local checkout",
          pixelEdm: `Team (${TEAM_MONTHLY}/mo) includes ${TEAM_SEATS} seats with Admin/Editor/Viewer roles, full EN/ZH UI, and Alipay/WeChat Pay support.`,
          other:
            "English-centric ecosystem focused on Western DTC tooling and card billing.",
          advantage: "pixelEdm",
        },
      ],
      bestForUs: [
        "Export brands and DTC stores tired of paying steep monthly SaaS tiers for features they rarely use.",
        "Teams that prefer intentional, admin-confirmed sends over always-on background automation scripts.",
        "Bilingual EN/ZH teams using Alibaba DirectMail or Resend (or preparing for SES/SendGrid) with role separation.",
      ],
      bestForOther: [
        "High-velocity Shopify Plus stores optimizing automated cart/browse recovery flows and SKU-level revenue attribution.",
        "Brands running coordinated email + SMS + mobile push lifecycle campaigns.",
        "Marketers requiring dynamic product recommendation blocks pulled straight from live catalog feeds.",
      ],
      faqs: [
        {
          id: "kl-q1",
          question:
            "Can Pixel EDM replace Klaviyo's real-time abandoned cart flows?",
          answer:
            "Not for instant webhook-triggered automation. Pixel EDM ships a ready-to-edit Abandoned Cart Recovery template for curated batch follow-ups after exporting or tagging uncompleted checkouts.",
        },
        {
          id: "kl-q2",
          question: "Can a store use both tools side by side?",
          answer:
            "Yes. Some export teams keep transactional or storefront flows inside their platform while running founder updates, wholesale outreach, and seasonal customer notes on Pixel EDM through their own domain.",
        },
        {
          id: "kl-q3",
          question: "Should we start on Pro or Team?",
          answer: `Solo operators fit comfortably on Pro (${PRO_MONTHLY}/mo for up to ${PRO_CONTACTS} contacts and unlimited campaigns). Choose Team (${TEAM_MONTHLY}/mo) when you need up to ${TEAM_SEATS} seats, Editor/Viewer permissions, or full activity log retention.`,
        },
        {
          id: "kl-q4",
          question:
            "Why doesn't Pixel EDM automatically retry failed sends with unknown outcomes?",
          answer:
            "Blindly retrying after an upstream timeout risks sending duplicate emails to the same customer. Pixel EDM flags unknown delivery results for admin verification before taking further action.",
        },
      ],
    },
    "byo-esp": {
      slug: "byo-esp",
      metaTitle:
        "Pixel EDM vs Raw ESP Consoles & Custom Scripts: What Workspace Tooling Saves You",
      metaDescription:
        "Already have an Alibaba DirectMail or cloud ESP account? See why connecting Pixel EDM beats using raw ESP consoles or building custom mailing scripts from scratch.",
      otherName: "Raw ESP console / custom scripts",
      pageTitle: "Pixel EDM vs Raw ESP Consoles & Custom Scripts",
      summary:
        "Cloud ESPs excel at raw SMTP/HTTP mail transport, but they are developer infrastructure — not a consent-aware, role-safe campaign workspace for store operators.",
      tldr: `Raw ESP consoles and custom scripts can deliver a message, yet they leave you building and auditing contact consent, HMAC-signed unsubscribe pages, physical address checks, webhook signature verification, snapshot locks, and team permissions by hand. Pixel EDM wraps your own ESP in a ready-to-use workspace for $0–${TEAM_MONTHLY}/mo with zero per-send markup.`,
      tableRows: [
        {
          dimension: "Total cost",
          pixelEdm: `Your direct ESP bill plus flat workspace software ($0 Free / ${PRO_MONTHLY}/mo Pro / ${TEAM_MONTHLY}/mo Team) — zero engineering maintenance.`,
          other:
            "Direct ESP usage only, plus ongoing developer hours to build, secure, and maintain admin tools.",
          advantage: "neutral",
        },
        {
          dimension: "Consent & suppression hygiene",
          pixelEdm:
            "Built-in subscribed vs. unconfirmed split, CSV consent audit trail, and automatic suppression across unsubscribes, bounces, and complaints.",
          other:
            "Basic provider suppression lists only; enforcing consent status across imports must be coded yourself.",
          advantage: "pixelEdm",
        },
        {
          dimension: "One-click unsubscribe pages",
          pixelEdm:
            "Automatic HMAC-signed unsubscribe links, physical mailing address footer checks, and bilingual EN/ZH landing pages out of the box.",
          other:
            "Requires building signed token endpoints, public unsubscribe UI, and database sync pipelines.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Pre-send preview & snapshot lock",
          pixelEdm: `Includes ${STARTER_TEMPLATE_COUNT} starter templates, variable validation, audience snapshot locking, and admin typed-name confirmation.`,
          other:
            "One bad script flag or SQL filter can email the wrong segment with no preview or rollback checkpoint.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Webhook receipt pipelines",
          pixelEdm:
            "Handles DirectMail EventBridge HTTP receipts and Resend signed webhook delivery receipts out of the box (with SES SNS confirmation and SendGrid Signed Event Webhook adapters built-in for rollout).",
          other:
            "Requires implementing and maintaining each ESP's distinct signature verification, handshakes, and retry queues.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Operator access & key security",
          pixelEdm: `Encrypted workspace credential keyring; Team plan (${TEAM_SEATS} seats) lets Editors draft while only Admins manage keys and send.`,
          other:
            "Sharing cloud console credentials or IAM sub-users with non-technical operators introduces security risk.",
          advantage: "pixelEdm",
        },
        {
          dimension: "Transactional OTP & system alerts",
          pixelEdm:
            "Designed for deliberate customer campaigns rather than high-concurrency login OTPs or instant password resets.",
          other:
            "Calling your ESP API directly from backend services remains ideal for single-message transactional alerts.",
          advantage: "other",
        },
      ],
      bestForUs: [
        "Teams that already have Alibaba DirectMail or Resend verified and want operators to import contacts, preview variables, and ship safely without engineering tickets.",
        "Businesses separating copywriting/list prep (Editors) from API credentials and final send approval (Admins).",
        "Anyone wanting signed bilingual unsubscribe pages and delivery event logs without building internal tools.",
      ],
      bestForOther: [
        "Backend services sending automated 2FA codes, password resets, or payment receipts via direct API calls.",
        "Engineering-heavy organizations with dedicated internal messaging teams building custom ERP-coupled mailers.",
      ],
      faqs: [
        {
          id: "byo-q1",
          question: "Are my ESP API keys safe once connected to Pixel EDM?",
          answer:
            "Yes. Credentials are encrypted server-side in a workspace keyring and never exposed back to the browser or to Editor/Viewer members. Disconnecting a channel deletes saved secrets immediately.",
        },
        {
          id: "byo-q2",
          question:
            "Can I use the same root domain I already use for backend transactional mail?",
          answer:
            "You can, though best practice is to verify a dedicated subdomain (such as mail.yourstore.com) for marketing outreach so campaign reputation stays isolated from password resets and receipts.",
        },
        {
          id: "byo-q3",
          question:
            "Which ESPs are live today, and when will Amazon SES and SendGrid open?",
          answer:
            "Alibaba Cloud DirectMail and Resend are live across all workspaces: Resend connects your own account and verified domain and uses signed webhooks for delivery receipts (open and click tracking are not supported in this version). Full adapters, configuration forms, and webhook functions for Amazon SES (SNS signatures and configuration sets) and SendGrid (Signed Event Webhook) are already built in code; they remain in staged rollout and flip live only after end-to-end cloud verification.",
        },
        {
          id: "byo-q4",
          question:
            "Does Pixel EDM's daily safeguard cap alter my cloud ESP quota?",
          answer: `No. Pixel EDM's daily safeguard caps (${EDM_PLAN_CATALOG.free.dailySendQuota.toLocaleString("en-US")} Free / ${EDM_PLAN_CATALOG.pro.dailySendQuota.toLocaleString("en-US")} Pro / ${EDM_PLAN_CATALOG.team.dailySendQuota.toLocaleString("en-US")} Team per day) only guard against runaway scripts inside the shared platform; your ESP account's native limits remain untouched.`,
        },
      ],
    },
  },
};

export function getCompareOverview(locale: CompareLocale): CompareOverviewSpec {
  return COMPARE_OVERVIEW[locale];
}

export function getCompareDetail(
  slug: CompareSlug,
  locale: CompareLocale,
): CompareDetailSpec {
  return COMPARE_DETAILS[locale][slug];
}

export function getAllCompareDetails(
  locale: CompareLocale,
): CompareDetailSpec[] {
  return COMPARE_SLUGS.map((slug) => COMPARE_DETAILS[locale][slug]);
}
