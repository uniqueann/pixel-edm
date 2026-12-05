import type { DefaultTemplateKey } from "@/features/templates/localization";
import type { AppLocale } from "@/i18n/config";

type TemplateCopy = {
  subject: string;
  body: string;
};

/** 首页 6 套电商预置模板双语示例正文（直接供 renderTemplate 引擎渲染）。 */
export const STARTER_TEMPLATE_PREVIEWS: Record<
  AppLocale,
  Record<DefaultTemplateKey, TemplateCopy>
> = {
  "zh-CN": {
    // 中文变量直接贴合中文语境，不保留英文模板式的机器空格；
    // 优惠码、订单号等拉丁值仍与中文保留一个自然空格。
    welcome: {
      subject: "欢迎来到{{store_name}}，这有一份 10% 首单心意（{{discount}}）",
      body: "{{name}}，你好，\n\n谢谢你关注{{store_name}}。我们是一支专注日常器物的小团队，每一份订单对我们都很重要。\n\n首单结算时可使用优惠码：{{discount}}（9折礼遇）。\n\n如果对尺码或材质有任何问题，直接回复这封邮件就能找到我。\n\n祝好，\n{{sender_name}}",
    },
    abandoned_cart: {
      subject: "你留在购物车里的{{product}}还在等你",
      body: "{{name}}，你好，\n\n注意到{{product}}还安静地留在你的购物车里。不急，想先确认一下你对规格或配送时效是否有疑问。\n\n如果你决定带走它，48 小时内结算填写 {{discount}} 可享专属减免。\n\n随时欢迎留言，\n{{sender_name}}",
    },
    promotion: {
      subject: "仅限本周：{{store_name}}会员专享优惠码 {{discount}}",
      body: "{{name}}，你好，\n\n{{store_name}}本周会员专享活动已经开启，精选款可使用优惠码 {{discount}}。\n\n无需凑单，结账时直接生效；若有任何疑问欢迎随时回信。\n\n感谢陪伴，\n{{sender_name}}",
    },
    shipping: {
      subject: "你的订单 {{order_number}} 已从仓库发出",
      body: "{{name}}，你好，\n\n好消息，订单 {{order_number}} 已交由承运商打包发出。跨境段清关与派送会比本地稍微多花几天，请按预计时窗留意查收。\n\n收到后若有包装破损等问题，请直接联系我们补寄。\n\n感谢耐心等待，\n{{sender_name}}",
    },
    winback: {
      subject: "好久不见，{{name}}——备好了一份老客礼遇",
      body: "{{name}}，你好，\n\n距离你上次在{{store_name}}下单已经过去一段时间了。这段日子我们打磨了几款新面料，也重新整理了老客常买清单。\n\n附上一枚老客专属券 {{discount}}，有空欢迎回来看看。\n\n顺颂近安，\n{{sender_name}}",
    },
    review_request: {
      subject: "{{product}}用起来还顺手吗？",
      body: "{{name}}，你好，\n\n希望这件{{product}}在日常使用中合你心意。对于像{{store_name}}这样的小店来说，每一条真实的佩戴或使用反馈都非常珍贵。\n\n如果方便，直接回复告诉我你的感受就好。\n\n谢谢你，\n{{sender_name}}",
    },
  },
  en: {
    welcome: {
      subject: "Welcome to {{store_name}} — here's 10% off ({{discount}})",
      body: "Hi {{name}},\n\nThanks so much for joining {{store_name}}. We're a small team and every order genuinely means a lot to us.\n\nHere's a code for 10% off your first order: {{discount}}\n\nIf you ever have a question, just reply to this email.\n\nWelcome aboard,\n{{sender_name}}",
    },
    abandoned_cart: {
      subject: "You left {{product}} in your cart",
      body: "Hi {{name}},\n\nI noticed {{product}} is still sitting in your cart. No pressure — just checking if you had any questions about sizing or delivery.\n\nUse code {{discount}} at checkout if you complete your order in the next 48 hours.\n\nBest,\n{{sender_name}}",
    },
    promotion: {
      subject: "{{discount}} off at {{store_name}}, this week only",
      body: "Hi {{name}},\n\nQuick note from {{store_name}} — we're running a subscriber-only offer through this week.\n\nCode at checkout: {{discount}}\n\nThanks for being here,\n{{sender_name}}",
    },
    shipping: {
      subject: "Your order {{order_number}} has shipped",
      body: "Hi {{name}},\n\nGood news — order {{order_number}} is on its way. International shipping can take a little longer, so please allow the estimated window.\n\nReply anytime if you need a hand once it arrives.\n\nThanks for your patience,\n{{sender_name}}",
    },
    winback: {
      subject: "We miss you, {{name}}",
      body: "Hi {{name}},\n\nIt's been a while since your last order with {{store_name}}. We've restocked core essentials and added a few small-batch pieces.\n\nHere's {{discount}} as a thank-you for being an early customer.\n\nWarmly,\n{{sender_name}}",
    },
    review_request: {
      subject: "How's {{product}} treating you?",
      body: "Hi {{name}},\n\nHope {{product}} has been treating you well. A short review means a lot to an independent shop like {{store_name}}.\n\nFeel free to reply directly with your thoughts.\n\nThank you,\n{{sender_name}}",
    },
  },
};
