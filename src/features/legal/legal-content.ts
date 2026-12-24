import type { MarketingLocale } from "@/lib/seo";

/**
 * 法务文案唯一来源：中文以 owner 定稿草稿为准，英文为忠实翻译。
 * 除翻译外不得增删法律承诺；正文中的 **粗体** 标记由渲染器解析，
 * 邮箱地址会自动渲染为 mailto 链接。
 */

export const LEGAL_EFFECTIVE_DATE = "2026-12-06";
export const LEGAL_OPERATOR_ZH = "Pixel EDM（个人开发者）";
export const LEGAL_OPERATOR_EN = "Pixel EDM (individual developer)";
export const LEGAL_CONTACT_EMAIL = "uniqueainn@gmail.com";

export type LegalDocumentId = "privacy" | "terms";

export type LegalBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered?: boolean; items: string[] };

export type LegalSection = {
  /** 稳定的锚点 id，中英文共用，便于目录跳转。 */
  id: string;
  title: string;
  blocks: LegalBlock[];
};

export type LegalDocument = {
  title: string;
  description: string;
  sections: LegalSection[];
};

export const LEGAL_DOCUMENT_IDS = ["privacy", "terms"] as const;

/** 中文先写、英文紧随其后，保持章节一一对应。 */
export const LEGAL_DOCUMENTS: Record<
  LegalDocumentId,
  Record<MarketingLocale, LegalDocument>
> = {
  privacy: {
    "zh-CN": {
      title: "隐私政策",
      description:
        "卖家邮局（Pixel EDM）隐私政策：说明我们收集的信息、使用与共享方式、保存与删除规则，以及你可以行使的权利。",
      sections: [
        {
          id: "section-1",
          title: "适用范围",
          blocks: [
            {
              type: "paragraph",
              text: "本政策适用于卖家邮局（Pixel EDM，以下简称“本服务”）网站 https://edm.pixelsai.app 及工作台。本服务面向企业与商家用户，不面向未成年人。",
            },
          ],
        },
        {
          id: "section-2",
          title: "我们收集的信息",
          blocks: [
            {
              type: "list",
              items: [
                "**账号信息**：邮箱地址、姓名或头像（如使用 Google 登录）、登录凭据与会话信息。",
                "**工作区信息**：工作区名称、店铺名称、发件人署名、实体邮寄地址、成员角色与邀请信息。",
                "**客户名单**：你导入或手动录入的联系人姓名、邮箱、标签、订阅状态、来源与相关备注。",
                "**活动与模板内容**：邮件主题、正文、变量值、发送对象、发送时间、锁定快照与操作日志。",
                "**发信通道配置**：ESP 类型、发件域名、区域与通道状态。ESP 凭据在服务器端使用 AES-256-GCM 加密保存，页面不回显明文，仅向工作区管理员显示末四位提示。",
                "**投递与行为数据**：接收、投递、退信、投诉、打开与点击事件（取决于套餐）。",
                "**支付与订阅信息**：套餐、计费周期与订阅状态。银行卡号等支付信息由 Creem 或 Dodo Payments 处理，本服务不保存完整卡号。",
                "**技术与日志信息**：IP 地址、浏览器类型、访问时间、错误日志与安全日志。",
              ],
            },
          ],
        },
        {
          id: "section-3",
          title: "信息用途",
          blocks: [
            {
              type: "list",
              items: [
                "提供、维护与改进本服务；",
                "创建工作区、发送测试邮件与活动邮件、生成受众快照与投递回执；",
                "处理订阅、付款、退款与账单；",
                "保障安全、防止滥用、排查故障；",
                "履行法律义务与响应合法请求；",
                "在你同意的情况下发送产品通知（如有）。",
              ],
            },
            {
              type: "paragraph",
              text: "我们基于履行合同、履行法律义务、保护重要利益以及你的同意等合法性基础处理信息。",
            },
          ],
        },
        {
          id: "section-4",
          title: "信息共享与委托处理",
          blocks: [
            {
              type: "paragraph",
              text: "我们不会出售你的个人信息。为提供服务，可能向以下受托方或第三方披露必要信息：",
            },
            {
              type: "list",
              items: [
                "**Supabase**：账号认证与数据库托管；",
                "**Vercel**：网站托管与访问日志；",
                "**Creem、Dodo Payments**：支付处理与订阅管理；",
                "**Google**：如你选择 Google 登录，用于身份认证；",
                "**Vercel AI Gateway、Google（Gemini Decision 2）**：仅当工作区管理员开启 AI 助手并由有权限成员主动使用 AI 检测或 AI 优化时，为完成语义检查，会将脱敏后的已保存模板/活动文案（替换变量并遮蔽邮箱与长数字串）发送至上述服务；不发送收件人名单或客户资料。正文中直接写出的店铺名、商品、价格、优惠与链接不会被遮蔽；",
                "**你自行连接的 ESP**（阿里云 DirectMail、Amazon SES、SendGrid 等）：为完成投递，将邮件内容、收件人地址与发件配置发送至你名下的通道账号。该等通道由你自行开通并结算，其数据处理受其自身条款约束；",
                "法律要求或保护权利所必需时，向主管机关披露。",
              ],
            },
            {
              type: "paragraph",
              text: "上述服务商可能在中国境外处理数据。我们将依据适用法律采取必要措施；如法律要求取得单独同意，我们会另行征求。",
            },
          ],
        },
        {
          id: "section-5",
          title: "Cookie 与本地存储",
          blocks: [
            {
              type: "paragraph",
              text: "本服务使用必要的 Cookie 维持登录会话，并使用浏览器本地存储保存主题、语言与引导状态等偏好。当前未接入第三方广告或行为分析工具。你可以通过浏览器设置清除本地存储，但这可能影响登录或偏好保存。",
            },
          ],
        },
        {
          id: "section-6",
          title: "数据保存与删除",
          blocks: [
            {
              type: "list",
              items: [
                "客户名单、模板与活动记录在账户存续期间保存；你可以在工作台内归档客户或删除内容。",
                "操作日志按套餐保留：免费版不提供，专业版近 7 天，团队版保留完整历史。",
                "断开 ESP 通道时，已保存的凭据密文会从数据库中删除。",
                "当前工作台未提供自助注销入口；你可以通过 uniqueainn@gmail.com 提出账号注销或数据删除请求，我们将在核实身份后处理，但法律要求保留的信息除外。",
              ],
            },
          ],
        },
        {
          id: "section-7",
          title: "安全",
          blocks: [
            {
              type: "paragraph",
              text: "我们采取 HTTPS 传输、访问控制、工作区角色隔离与凭据加密等措施。但互联网传输与存储不存在绝对安全，请妥善保管账号与 ESP 凭据，并按最小权限分配成员角色。",
            },
          ],
        },
        {
          id: "section-8",
          title: "你的权利",
          blocks: [
            {
              type: "paragraph",
              text: "在适用法律范围内，你有权访问、更正、导出或删除个人信息，撤回同意，或反对、限制某些处理。请通过 uniqueainn@gmail.com 联系我们；我们可能要求验证身份。",
            },
          ],
        },
        {
          id: "section-9",
          title: "未成年人",
          blocks: [
            {
              type: "paragraph",
              text: "本服务不面向未成年人。我们不会有意收集未成年人的个人信息。",
            },
          ],
        },
        {
          id: "section-10",
          title: "政策更新",
          blocks: [
            {
              type: "paragraph",
              text: "我们可能更新本政策，并在页面标注生效日期；重大变更会通过站内或邮件通知。",
            },
          ],
        },
        {
          id: "section-11",
          title: "联系我们",
          blocks: [
            {
              type: "paragraph",
              text: "运营主体：Pixel EDM（个人开发者）",
            },
            { type: "paragraph", text: "邮箱：uniqueainn@gmail.com" },
          ],
        },
      ],
    },
    en: {
      title: "Privacy Policy",
      description:
        "Pixel EDM Privacy Policy: what information we collect, how we use and share it, how long we keep it, and the rights you can exercise.",
      sections: [
        {
          id: "section-1",
          title: "Scope",
          blocks: [
            {
              type: "paragraph",
              text: 'This Policy applies to the Pixel EDM website at https://edm.pixelsai.app and the workspace (the "Service"). The Service is intended for business and merchant users and is not directed to minors.',
            },
          ],
        },
        {
          id: "section-2",
          title: "Information We Collect",
          blocks: [
            {
              type: "list",
              items: [
                "**Account information**: email address, name or avatar (if you sign in with Google), login credentials, and session information.",
                "**Workspace information**: workspace name, store name, sender signature, physical mailing address, member roles, and invitation information.",
                "**Customer lists**: names, email addresses, tags, subscription status, source, and related notes of contacts you import or enter manually.",
                "**Campaign and template content**: email subject lines, bodies, variable values, recipients, send times, locked snapshots, and operation logs.",
                "**Sending channel configuration**: ESP type, sending domain, region, and channel status. ESP credentials are encrypted at rest on the server using AES-256-GCM and are never displayed in plaintext on any page; only workspace administrators see a last-four hint.",
                "**Delivery and engagement data**: receive, delivery, bounce, complaint, open, and click events (depending on your plan).",
                "**Payment and subscription information**: plan, billing cycle, and subscription status. Payment information such as card numbers is processed by Creem or Dodo Payments; the Service does not store full card numbers.",
                "**Technical and log information**: IP address, browser type, access time, error logs, and security logs.",
              ],
            },
          ],
        },
        {
          id: "section-3",
          title: "How We Use Information",
          blocks: [
            {
              type: "list",
              items: [
                "Provide, maintain, and improve the Service;",
                "Create workspaces, send test emails and campaign emails, and generate audience snapshots and delivery receipts;",
                "Process subscriptions, payments, refunds, and billing;",
                "Protect security, prevent abuse, and troubleshoot issues;",
                "Comply with legal obligations and respond to lawful requests;",
                "Send product notifications with your consent (if any).",
              ],
            },
            {
              type: "paragraph",
              text: "We process information on legal bases including performance of a contract, compliance with legal obligations, protection of vital interests, and your consent.",
            },
          ],
        },
        {
          id: "section-4",
          title: "Sharing and Processors",
          blocks: [
            {
              type: "paragraph",
              text: "We do not sell your personal information. To provide the Service, we may disclose necessary information to the following processors or third parties:",
            },
            {
              type: "list",
              items: [
                "**Supabase**: account authentication and database hosting;",
                "**Vercel**: website hosting and access logs;",
                "**Creem and Dodo Payments**: payment processing and subscription management;",
                "**Google**: identity authentication if you choose Google sign-in;",
                "**Vercel AI Gateway and Google (Gemini Decision 2)**: only when a workspace administrator enables the AI Assistant and an authorized member manually runs AI check or optimize, sanitized saved template or campaign copy (variables replaced, email addresses and long digit strings masked) is sent for semantic review. Recipient lists and customer records are never sent, but store names, products, prices, offers, and links written directly in the body are not masked;",
                "**ESPs you connect yourself** (Alibaba Cloud DirectMail, Amazon SES, SendGrid, etc.): to complete delivery, email content, recipient addresses, and sending configuration are sent to channel accounts under your name. You open and pay for these channels yourself, and their data processing is governed by their own terms;",
                "Supervisory authorities when required by law or necessary to protect rights.",
              ],
            },
            {
              type: "paragraph",
              text: "These providers may process data outside China. We will take necessary measures in accordance with applicable law; where law requires separate consent, we will seek it separately.",
            },
          ],
        },
        {
          id: "section-5",
          title: "Cookies and Local Storage",
          blocks: [
            {
              type: "paragraph",
              text: "The Service uses necessary cookies to maintain login sessions and browser local storage to save preferences such as theme, language, and onboarding state. We currently do not use third-party advertising or behavioral analytics tools. You can clear local storage through your browser settings, but this may affect login or preference retention.",
            },
          ],
        },
        {
          id: "section-6",
          title: "Data Retention and Deletion",
          blocks: [
            {
              type: "list",
              items: [
                "Customer lists, templates, and campaign records are retained while your account remains active; you can archive customers or delete content in the workspace.",
                "Operation logs are retained according to your plan: not available on Free, the last 7 days on Pro, and full history on Team.",
                "When you disconnect an ESP channel, the stored credential ciphertext is deleted from the database.",
                "The workspace currently does not provide a self-service account deletion entry; you may request account deletion or data deletion through uniqueainn@gmail.com, and we will process it after verifying your identity, except for information we are required by law to retain.",
              ],
            },
          ],
        },
        {
          id: "section-7",
          title: "Security",
          blocks: [
            {
              type: "paragraph",
              text: "We use HTTPS transmission, access controls, workspace role isolation, and credential encryption. However, no transmission over the Internet or storage is absolutely secure. Please safeguard your account and ESP credentials and assign member roles on a least-privilege basis.",
            },
          ],
        },
        {
          id: "section-8",
          title: "Your Rights",
          blocks: [
            {
              type: "paragraph",
              text: "To the extent permitted by applicable law, you have the right to access, correct, export, or delete personal information, withdraw consent, or object to or restrict certain processing. Please contact us through uniqueainn@gmail.com; we may require identity verification.",
            },
          ],
        },
        {
          id: "section-9",
          title: "Minors",
          blocks: [
            {
              type: "paragraph",
              text: "The Service is not directed to minors. We do not knowingly collect personal information from minors.",
            },
          ],
        },
        {
          id: "section-10",
          title: "Policy Updates",
          blocks: [
            {
              type: "paragraph",
              text: "We may update this Policy and will indicate the effective date on the page; material changes will be notified in-app or by email.",
            },
          ],
        },
        {
          id: "section-11",
          title: "Contact Us",
          blocks: [
            {
              type: "paragraph",
              text: "Operator: Pixel EDM (individual developer)",
            },
            { type: "paragraph", text: "Email: uniqueainn@gmail.com" },
          ],
        },
      ],
    },
  },
  terms: {
    "zh-CN": {
      title: "服务条款",
      description:
        "卖家邮局（Pixel EDM）服务条款：约定账号与工作区、订阅计费与退款、可接受使用、内容责任、责任限制与争议解决。",
      sections: [
        {
          id: "section-1",
          title: "服务说明",
          blocks: [
            {
              type: "paragraph",
              text: "卖家邮局（Pixel EDM）是一个邮件营销工作台：你连接自己的 ESP 账号，导入授权客户名单，编辑模板、预览并锁定活动，再由管理员确认投递。本服务不提供共享代发池；邮件由你名下的 ESP 通道发出，通道费用由你与服务商直接结算。",
            },
          ],
        },
        {
          id: "section-2",
          title: "账号与工作区",
          blocks: [
            {
              type: "list",
              items: [
                "你需要提供真实、准确的信息，并妥善保管账号凭据。",
                "工作区管理员负责成员邀请、角色分配与通道配置；管理员的操作视为工作区行为。",
                "你不得将账号转让、出租或共享给无关第三方。",
              ],
            },
          ],
        },
        {
          id: "section-3",
          title: "订阅、计费与续费",
          blocks: [
            {
              type: "list",
              items: [
                "套餐与限额以定价页和工作台显示为准；免费版无需绑卡。",
                "付费套餐通过 Creem 或 Dodo Payments 处理，按月或按年自动续费，除非你在到期前取消。",
                "价格可能调整；调整前会提前通知，已生效周期不受影响。",
                "你应自行承担适用税费（如适用）。",
              ],
            },
          ],
        },
        {
          id: "section-4",
          title: "取消、降级与退款",
          blocks: [
            {
              type: "list",
              items: [
                "你可以随时取消自动续费；取消后当前计费周期仍可使用，到期后转为免费版，客户与成员数据按本服务规则保留。",
                "退款按原支付渠道（Creem 或 Dodo Payments）的规则处理；已使用的服务周期通常不予退款，法律另有规定或渠道政策另有要求的除外。",
                "因违规被终止的账号，已支付费用不予退还，法律另有规定的除外。",
              ],
            },
          ],
        },
        {
          id: "section-5",
          title: "可接受使用",
          blocks: [
            { type: "paragraph", text: "你同意：" },
            {
              type: "list",
              items: [
                "只向已获得明确授权或订阅的收件人发送邮件，并遵守 CAN-SPAM、GDPR、ePrivacy 及适用地法律；",
                "在邮件中提供真实发件人信息、实体邮寄地址与可用的退订方式；",
                "不发送垃圾邮件、欺诈、违法、骚扰、恶意软件或侵犯他人权利的内容；",
                "不未经授权使用他人 ESP 账号、域名或凭据；",
                "不绕过平台限额、安全护栏或速率限制；",
                "不将本服务用于违法或高风险用途。",
              ],
            },
            {
              type: "paragraph",
              text: "我们有权在发现违规、滥用、投诉率异常或欠费时暂停或终止服务。",
            },
          ],
        },
        {
          id: "section-6",
          title: "你的内容与责任",
          blocks: [
            {
              type: "list",
              items: [
                "你保留客户名单、模板与邮件内容的权利；你授予我们为提供服务所必需的托管、处理与传输许可。",
                "你负责客户名单的合法性、准确性、授权状态与退订处理。",
                "你负责 ESP 账号、域名、DNS 与发信信誉的配置与费用。",
                "邮件送达率受 ESP、收件方策略与内容影响，我们不保证每封邮件必达或进入收件箱。",
              ],
            },
          ],
        },
        {
          id: "section-7",
          title: "第三方服务",
          blocks: [
            {
              type: "paragraph",
              text: "本服务依赖 Supabase、Vercel（含按需启用的 Vercel AI Gateway）、Creem、Dodo Payments、Google（含管理员开启 AI 助手后手动使用的 Gemini 语义检查服务）及你自行连接的 ESP。AI 语义检查仅在管理员开启开关并由成员主动触发时发送脱敏后的已保存文案，结果仅供参考。第三方服务中断、条款变更或费用调整可能影响本服务；我们将合理协助，但不承担第三方行为导致的损失。",
            },
          ],
        },
        {
          id: "section-8",
          title: "知识产权",
          blocks: [
            {
              type: "paragraph",
              text: "本服务的软件、界面、模板与品牌归运营主体或授权方所有。未经许可，不得复制、反编译、转售或用于竞争产品。",
            },
          ],
        },
        {
          id: "section-9",
          title: "服务可用性与变更",
          blocks: [
            {
              type: "paragraph",
              text: "我们努力保持服务稳定，但可能因维护、升级、安全事件或不可抗力中断。我们可能调整功能或限额，重大变更会提前通知。",
            },
          ],
        },
        {
          id: "section-10",
          title: "责任限制",
          blocks: [
            {
              type: "paragraph",
              text: "在适用法律允许的最大范围内，我们不对间接、附带、特殊或惩罚性损失负责；对因邮件内容、收件人名单、ESP 配置、域名信誉或第三方服务导致的损失不承担责任。我们的累计责任不超过你在争议发生前 12 个月内为本服务支付的费用。",
            },
          ],
        },
        {
          id: "section-11",
          title: "终止",
          blocks: [
            {
              type: "paragraph",
              text: "你可以停止使用并取消订阅。我们可在你严重违约、违法、滥用、欠费或长期不活跃时暂停或终止服务。终止后，我们按隐私政策与法律要求处理数据。",
            },
          ],
        },
        {
          id: "section-12",
          title: "适用法律与争议解决",
          blocks: [
            {
              type: "paragraph",
              text: "本条款适用中华人民共和国法律；争议由运营主体所在地有管辖权的人民法院管辖。",
            },
          ],
        },
        {
          id: "section-13",
          title: "联系我们",
          blocks: [
            {
              type: "paragraph",
              text: "运营主体：Pixel EDM（个人开发者）",
            },
            { type: "paragraph", text: "邮箱：uniqueainn@gmail.com" },
          ],
        },
        {
          id: "section-14",
          title: "条款更新",
          blocks: [
            {
              type: "paragraph",
              text: "我们可能更新本条款，并在页面标注生效日期；继续使用即表示接受更新后的条款。",
            },
          ],
        },
      ],
    },
    en: {
      title: "Terms of Service",
      description:
        "Pixel EDM Terms of Service: accounts and workspaces, subscriptions, billing and refunds, acceptable use, content responsibility, liability limits, and dispute resolution.",
      sections: [
        {
          id: "section-1",
          title: "Service Description",
          blocks: [
            {
              type: "paragraph",
              text: "Pixel EDM is an email marketing workspace: you connect your own ESP account, import authorized customer lists, edit templates, preview and lock campaigns, and an administrator confirms delivery. The Service does not provide a shared sending pool; emails are sent through ESP channels under your name, and channel fees are settled directly between you and the provider.",
            },
          ],
        },
        {
          id: "section-2",
          title: "Accounts and Workspaces",
          blocks: [
            {
              type: "list",
              items: [
                "You must provide truthful, accurate information and safeguard your account credentials.",
                "Workspace administrators are responsible for member invitations, role assignment, and channel configuration; administrator actions are deemed workspace actions.",
                "You must not transfer, rent, or share your account with unrelated third parties.",
              ],
            },
          ],
        },
        {
          id: "section-3",
          title: "Subscriptions, Billing, and Renewal",
          blocks: [
            {
              type: "list",
              items: [
                "Plans and limits are as shown on the pricing page and in the workspace; no card is required for the Free plan.",
                "Paid plans are processed through Creem or Dodo Payments and renew automatically monthly or annually unless you cancel before the renewal date.",
                "Prices may change; we will notify you in advance of changes, and the current billing period will not be affected.",
                "You are responsible for applicable taxes (if any).",
              ],
            },
          ],
        },
        {
          id: "section-4",
          title: "Cancellation, Downgrades, and Refunds",
          blocks: [
            {
              type: "list",
              items: [
                "You may cancel auto-renewal at any time; after cancellation, you can continue to use the Service for the current billing period, and the account will convert to the Free plan upon expiry, with customer and member data retained in accordance with the Service rules.",
                "Refunds are handled according to the rules of the original payment channel (Creem or Dodo Payments); service periods already used are generally non-refundable, except as required by law or by the channel's policy.",
                "Accounts terminated for violations will not receive refunds of fees paid, except as required by law.",
              ],
            },
          ],
        },
        {
          id: "section-5",
          title: "Acceptable Use",
          blocks: [
            { type: "paragraph", text: "You agree to:" },
            {
              type: "list",
              items: [
                "Send emails only to recipients who have given explicit authorization or subscribed, and comply with CAN-SPAM, GDPR, ePrivacy, and applicable local laws;",
                "Provide truthful sender information, a physical mailing address, and a working unsubscribe method in emails;",
                "Not send spam, fraudulent, illegal, harassing, malware, or rights-infringing content;",
                "Not use another party's ESP account, domain, or credentials without authorization;",
                "Not bypass platform limits, security guardrails, or rate limits;",
                "Not use the Service for illegal or high-risk purposes.",
              ],
            },
            {
              type: "paragraph",
              text: "We may suspend or terminate the Service if we discover violations, abuse, abnormal complaint rates, or non-payment.",
            },
          ],
        },
        {
          id: "section-6",
          title: "Your Content and Responsibilities",
          blocks: [
            {
              type: "list",
              items: [
                "You retain rights to customer lists, templates, and email content; you grant us the hosting, processing, and transmission license necessary to provide the Service.",
                "You are responsible for the legality, accuracy, authorization status, and unsubscribe handling of customer lists.",
                "You are responsible for configuring and paying for ESP accounts, domains, DNS, and sending reputation.",
                "Email deliverability is affected by the ESP, recipient policies, and content; we do not guarantee that every email will be delivered or reach the inbox.",
              ],
            },
          ],
        },
        {
          id: "section-7",
          title: "Third-Party Services",
          blocks: [
            {
              type: "paragraph",
              text: "The Service relies on Supabase, Vercel (including Vercel AI Gateway when enabled), Creem, Dodo Payments, Google (including Gemini semantic review manually triggered after an administrator enables the AI Assistant), and ESPs you connect yourself. AI semantic review sends only sanitized saved copy when enabled and manually triggered, and results are advisory only. Third-party service interruptions, terms changes, or fee adjustments may affect the Service; we will provide reasonable assistance but are not liable for losses caused by third-party actions.",
            },
          ],
        },
        {
          id: "section-8",
          title: "Intellectual Property",
          blocks: [
            {
              type: "paragraph",
              text: "The software, interface, templates, and brand of the Service are owned by the operator or its licensors. You may not copy, decompile, resell, or use them for competing products without permission.",
            },
          ],
        },
        {
          id: "section-9",
          title: "Service Availability and Changes",
          blocks: [
            {
              type: "paragraph",
              text: "We strive to keep the Service stable, but it may be interrupted due to maintenance, upgrades, security incidents, or force majeure. We may adjust features or limits, and will notify you in advance of material changes.",
            },
          ],
        },
        {
          id: "section-10",
          title: "Limitation of Liability",
          blocks: [
            {
              type: "paragraph",
              text: "To the maximum extent permitted by applicable law, we are not liable for indirect, incidental, special, or punitive damages; and we are not liable for losses caused by email content, recipient lists, ESP configuration, domain reputation, or third-party services. Our aggregate liability shall not exceed the fees you paid for the Service in the 12 months preceding the event giving rise to the dispute.",
            },
          ],
        },
        {
          id: "section-11",
          title: "Termination",
          blocks: [
            {
              type: "paragraph",
              text: "You may stop using the Service and cancel your subscription. We may suspend or terminate the Service if you materially breach these Terms, violate the law, abuse the Service, fail to pay, or remain inactive for a long period. After termination, we process data in accordance with the Privacy Policy and applicable law.",
            },
          ],
        },
        {
          id: "section-12",
          title: "Governing Law and Dispute Resolution",
          blocks: [
            {
              type: "paragraph",
              text: "These Terms are governed by the laws of the People's Republic of China; disputes shall be subject to the jurisdiction of the competent people's court at the place where the operator is located.",
            },
          ],
        },
        {
          id: "section-13",
          title: "Contact Us",
          blocks: [
            {
              type: "paragraph",
              text: "Operator: Pixel EDM (individual developer)",
            },
            { type: "paragraph", text: "Email: uniqueainn@gmail.com" },
          ],
        },
        {
          id: "section-14",
          title: "Changes to These Terms",
          blocks: [
            {
              type: "paragraph",
              text: "We may update these Terms and will indicate the effective date on the page; continued use constitutes acceptance of the updated Terms.",
            },
          ],
        },
      ],
    },
  },
};

/** 按文档与语言读取法务正文；调用方保证 id 来自受控路由。 */
export function getLegalDocument(
  documentId: LegalDocumentId,
  locale: MarketingLocale,
): LegalDocument {
  return LEGAL_DOCUMENTS[documentId][locale];
}

/** 生成法律页的基础路径（中文无前缀，英文带 `/en`）。 */
export function getLegalBasePath(documentId: LegalDocumentId): string {
  return `/${documentId}`;
}
