/**
 * 本地内容检查与优化建议的核心纯函数。
 * 不依赖 Next.js、数据库或网络，供服务端调用与 Node 单测直接加载。
 * 所有检查结果只作提示，不参与现有发送流程与拦截。
 */

import type {
  AiAction,
  AiFinding,
  AiReviewResult,
  AiSeverity,
  AiSuggestion,
} from "./model";

export const AI_POLICY_VERSION = "2026-12-22.v1";

const KNOWN_VARIABLES = [
  "name",
  "email",
  "store_name",
  "sender_name",
  "discount",
  "product",
  "order_number",
] as const;

const SYNTHETIC_SAMPLES: Record<string, string> = {
  name: "Anna",
  email: "anna@example.com",
  store_name: "示例店铺",
  sender_name: "Anna Chen",
  discount: "10%",
  product: "Canvas Tote",
  order_number: "#1001",
};

const TOKEN_PATTERN = /{{([\s\S]*?)}}/g;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUBJECT_LIMIT = 70;
const PROMO_WORD_PATTERNS: RegExp[] = [
  /\b(?:free|buy\s+now|act\s+now|last\s+chance|limited\s+time|sale|discount|off)\b/gi,
  /(?:免费|限时|立即购买|立即抢购|最后机会|特价|满减|折扣|立减)/g,
];
const SHORT_LINK_HOSTS = new Set([
  "bit.ly",
  "t.co",
  "tinyurl.com",
  "goo.gl",
  "ow.ly",
  "rebrand.ly",
  "is.gd",
  "cutt.ly",
  "shorturl.at",
]);
const DANGEROUS_SCHEME_PATTERN = /\b(javascript|data|vbscript):/gi;
const URL_PATTERN = /https?:\/\/[^\s<>"'()（）[\]{}，。、；：！？]+/gi;
const EXCLAMATION_PATTERN = /[!！]/g;
const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;
const SUBJECT_URGENT_PATTERN =
  /(订单|账单|支付|付款|账号|账户|安全|冻结|逾期|取消|验证|审核|order|payment|billing|account|security|suspended|urgent|verify|verification|expire)/i;
const BODY_PROMO_PATTERN =
  /(优惠|折扣|促销|立减|满减|限时|特价|新品|sale|discount|off\b|promo|coupon|deal|new\s+arrival)/i;

export type LocalRuleContext = {
  workspaceName: string;
  mailingAddress: string;
  /** 由调用方通过 mailing-address.ts 计算后传入，避免本模块产生运行时依赖。 */
  mailingAddressProblemCode?: string | null;
  senderAlias: string;
  senderAddress: string;
  memberDisplayName?: string;
  memberDisplayNameCustomized?: boolean;
  /** 活动变量值（可用于品牌一致性、已渲染长度与署名判断）。 */
  variables?: Record<string, string | undefined>;
  /** 是否来自已审核的公开起步模板（仅用于外部 AI 策略判断）。 */
  reviewedStarterTemplate?: boolean;
};

export type LocalRuleInput = {
  subject: string;
  body: string;
  context: LocalRuleContext;
};

export type LocalAnalysis = {
  findings: AiFinding[];
  suggestions: AiSuggestion[];
};

function cleanText(value: unknown) {
  return typeof value === "string" ? value : "";
}

function truncateParam(value: string, max = 60) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** 用合成示例或活动变量替换模板占位符，仅用于本地规则估算（不外发）。 */
export function renderLocalDraft(
  subject: string,
  body: string,
  variables?: Record<string, string | undefined>,
) {
  const replace = (text: string) =>
    text.replace(TOKEN_PATTERN, (_match, raw: string) => {
      const key = raw.trim();
      const actual = variables?.[key]?.trim();
      if (actual) return actual;
      return SYNTHETIC_SAMPLES[key] ?? "";
    });
  return { subject: replace(subject), body: replace(body) };
}

function validateVariables(
  value: string,
  field: "subject" | "body",
  findings: AiFinding[],
) {
  const stripped = value.replace(TOKEN_PATTERN, (_match, raw: string) => {
    const key = raw.trim();
    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      findings.push({
        code: "variableSyntax",
        dimension: "compliance",
        severity: "review",
        source: "local",
        field,
        params: { raw: truncateParam(raw) },
      });
    } else if (
      !KNOWN_VARIABLES.includes(key as (typeof KNOWN_VARIABLES)[number])
    ) {
      findings.push({
        code: "variableUnknown",
        dimension: "compliance",
        severity: "review",
        source: "local",
        field,
        params: { key },
      });
    }
    return "";
  });
  if (stripped.includes("{{") || stripped.includes("}}")) {
    findings.push({
      code: "bracesUnclosed",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field,
    });
  }
}

function countExclamations(value: string) {
  return value.match(EXCLAMATION_PATTERN)?.length ?? 0;
}

function normalizeExclamations(value: string) {
  return value.replace(/[!！]{2,}/g, (match) => match[0]);
}

/** 保留 {{变量}} 占位符不变，仅转换普通英文文案大小写。 */
function sentenceCaseOutsideTokens(value: string) {
  const parts = value.split(/({{[\s\S]*?}})/g);
  let firstLetterHandled = false;
  return parts
    .map((part) => {
      if (part.startsWith("{{")) return part;
      const lowered = part.replace(/[A-Z]/g, (char) => char.toLowerCase());
      if (firstLetterHandled) return lowered;
      return lowered.replace(/[a-z]/, (char) => {
        firstLetterHandled = true;
        return char.toUpperCase();
      });
    })
    .join("");
}

function extractUrls(body: string) {
  return body.match(URL_PATTERN) ?? [];
}

function hostFromUrl(url: string) {
  const match = url.match(/^https?:\/\/([^/?#:]+)/i);
  return match?.[1]?.toLowerCase() ?? "";
}

function isAllCapsSubject(subject: string) {
  const letters = subject.match(/[A-Za-z]/g) ?? [];
  if (letters.length < 8) return false;
  const uppercase = letters.filter(
    (char) => char === char.toUpperCase(),
  ).length;
  return uppercase / letters.length >= 0.6;
}

function promoWordCount(text: string) {
  let total = 0;
  for (const pattern of PROMO_WORD_PATTERNS) {
    total += text.match(pattern)?.length ?? 0;
  }
  return total;
}

function sortFindings(findings: AiFinding[]) {
  const rank: Record<AiSeverity, number> = { review: 0, suggestion: 1 };
  return findings
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        rank[a.item.severity] - rank[b.item.severity] || a.index - b.index,
    )
    .map(({ item }) => item);
}

/** 本地确定性检查：合规、反垃圾与品牌一致性；不产生任何外部请求。 */
export function analyzeLocalContent(input: LocalRuleInput): LocalAnalysis {
  const subject = cleanText(input.subject);
  const body = cleanText(input.body);
  const { context } = input;
  const findings: AiFinding[] = [];

  const rendered = renderLocalDraft(subject, body, context.variables);
  const trimmedSubject = subject.trim();
  const trimmedBody = body.trim();

  if (!trimmedSubject) {
    findings.push({
      code: "subjectEmpty",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field: "subject",
    });
  }
  if (!trimmedBody) {
    findings.push({
      code: "bodyEmpty",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field: "body",
    });
  }

  // 合规：模板变量、主题换行、页脚地址与发件地址。
  validateVariables(subject, "subject", findings);
  validateVariables(body, "body", findings);
  if (/[\r\n]/.test(subject)) {
    findings.push({
      code: "subjectNewline",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field: "subject",
    });
  }
  if (
    !context.mailingAddress.trim() ||
    Boolean(context.mailingAddressProblemCode)
  ) {
    findings.push({
      code: "mailingAddressInvalid",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field: "footer",
    });
  }
  if (
    !context.senderAddress.trim() ||
    !EMAIL_PATTERN.test(context.senderAddress.trim())
  ) {
    findings.push({
      code: "senderAddressMissing",
      dimension: "compliance",
      severity: "review",
      source: "local",
      field: "sender",
    });
  }

  // 反垃圾：长度、标点、大小写、营销词、链接与主题误导风险。
  const renderedSubject = rendered.subject.trim();
  const renderedBody = rendered.body.trim();
  if (renderedSubject.length > SUBJECT_LIMIT) {
    findings.push({
      code: "subjectTooLong",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "subject",
      params: { length: renderedSubject.length, limit: SUBJECT_LIMIT },
    });
  }
  const subjectExclamations = countExclamations(subject);
  if (subjectExclamations >= 3) {
    findings.push({
      code: "excessiveExclamation",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "subject",
      params: { count: subjectExclamations },
    });
  }
  const bodyExclamations = countExclamations(body);
  if (bodyExclamations >= 3) {
    findings.push({
      code: "excessiveExclamation",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "body",
      params: { count: bodyExclamations },
    });
  }
  if (isAllCapsSubject(subject)) {
    findings.push({
      code: "allCapsSubject",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "subject",
    });
  }
  const promoCount = promoWordCount(`${subject}\n${body}`);
  if (promoCount >= 8) {
    findings.push({
      code: "repeatedPromoWords",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "body",
      params: { count: promoCount },
    });
  }
  const emojiCount = subject.match(EMOJI_PATTERN)?.length ?? 0;
  if (emojiCount >= 4) {
    findings.push({
      code: "emojiStack",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "subject",
      params: { count: emojiCount },
    });
  }
  const dangerousMatch = `${subject}\n${body}`.match(DANGEROUS_SCHEME_PATTERN);
  if (dangerousMatch) {
    const scheme = dangerousMatch[0].replace(":", "").toLowerCase();
    findings.push({
      code: "dangerousLink",
      dimension: "spam",
      severity: "review",
      source: "local",
      field: "body",
      params: { scheme },
    });
  }
  const urls = extractUrls(body);
  const domains = new Set<string>();
  for (const url of urls) {
    const host = hostFromUrl(url);
    if (!host) continue;
    domains.add(host);
    const rootHost = host.replace(/^www\./, "");
    if (SHORT_LINK_HOSTS.has(rootHost)) {
      findings.push({
        code: "shortLink",
        dimension: "spam",
        severity: "suggestion",
        source: "local",
        field: "body",
        params: { host: rootHost },
      });
    }
  }
  if (domains.size >= 4) {
    findings.push({
      code: "manyLinkDomains",
      dimension: "spam",
      severity: "suggestion",
      source: "local",
      field: "body",
      params: { count: domains.size },
    });
  }
  if (
    SUBJECT_URGENT_PATTERN.test(renderedSubject) &&
    BODY_PROMO_PATTERN.test(renderedBody)
  ) {
    findings.push({
      code: "misleadingSubject",
      dimension: "spam",
      severity: "review",
      source: "local",
      field: "subject",
    });
  }

  // 品牌一致性：复用现有店铺名、发件人、署名与域名信息。
  const vars = context.variables ?? {};
  const usesSenderName =
    /\{\{\s*sender_name\s*\}\}/.test(subject) ||
    /\{\{\s*sender_name\s*\}\}/.test(body);
  if (usesSenderName) {
    const campaignSenderName = vars.sender_name?.trim();
    const senderName =
      campaignSenderName ??
      (context.memberDisplayNameCustomized
        ? (context.memberDisplayName ?? "").trim()
        : "");
    if (!senderName || senderName === "店主") {
      findings.push({
        code: "senderNameDefault",
        dimension: "brand",
        severity: "review",
        source: "local",
        field: "sender",
      });
    }
  }
  const campaignStoreName = vars.store_name?.trim();
  if (
    campaignStoreName &&
    context.workspaceName.trim() &&
    campaignStoreName !== context.workspaceName.trim()
  ) {
    findings.push({
      code: "storeNameMismatch",
      dimension: "brand",
      severity: "suggestion",
      source: "local",
      params: {
        storeName: truncateParam(campaignStoreName),
        workspaceName: truncateParam(context.workspaceName.trim()),
      },
    });
  }
  if (!context.senderAlias.trim()) {
    findings.push({
      code: "senderAliasMissing",
      dimension: "brand",
      severity: "suggestion",
      source: "local",
      field: "sender",
    });
  }

  return {
    findings: sortFindings(findings),
    suggestions: buildOptimizationSuggestions({
      subject,
      body,
      findings,
    }),
  };
}

/** 根据检查结果生成具体、可复制的修改建议；绝不自动改写用户文案。 */
export function buildOptimizationSuggestions(input: {
  subject: string;
  body: string;
  findings: AiFinding[];
}): AiSuggestion[] {
  const { subject, body, findings } = input;
  const suggestions: AiSuggestion[] = [];
  const seen = new Set<string>();
  const push = (suggestion: AiSuggestion) => {
    const key = `${suggestion.code}:${suggestion.field}:${JSON.stringify(suggestion.params ?? {})}`;
    if (seen.has(key)) return;
    seen.add(key);
    suggestions.push(suggestion);
  };

  const has = (code: string) => findings.some((item) => item.code === code);
  const findingOf = (code: string) =>
    findings.find((item) => item.code === code);

  if (
    has("variableSyntax") ||
    has("variableUnknown") ||
    has("bracesUnclosed")
  ) {
    push({
      code: "fixTemplateVariables",
      field: "content",
      findingCode:
        findingOf("variableUnknown")?.code ??
        findingOf("variableSyntax")?.code ??
        "bracesUnclosed",
    });
  }
  if (has("subjectNewline")) {
    push({
      code: "fixSubjectNewline",
      field: "subject",
      findingCode: "subjectNewline",
    });
  }
  if (has("subjectTooLong")) {
    push({
      code: "shortenSubject",
      field: "subject",
      findingCode: "subjectTooLong",
      params: findingOf("subjectTooLong")?.params,
    });
  }
  const normalizedSubject = normalizeExclamations(subject);
  if (
    findings.some(
      (item) =>
        item.code === "excessiveExclamation" && item.field === "subject",
    )
  ) {
    push({
      code: "reduceExclamation",
      field: "subject",
      findingCode: "excessiveExclamation",
      ...(normalizedSubject !== subject
        ? { suggestedText: normalizedSubject }
        : {}),
    });
  }
  const normalizedBody = normalizeExclamations(body);
  if (
    findings.some(
      (item) => item.code === "excessiveExclamation" && item.field === "body",
    )
  ) {
    push({
      code: "reduceExclamation",
      field: "body",
      findingCode: "excessiveExclamation",
      ...(normalizedBody !== body ? { suggestedText: normalizedBody } : {}),
    });
  }
  if (has("allCapsSubject")) {
    const sentenceCase = sentenceCaseOutsideTokens(subject);
    push({
      code: "sentenceCaseSubject",
      field: "subject",
      findingCode: "allCapsSubject",
      ...(sentenceCase !== subject ? { suggestedText: sentenceCase } : {}),
    });
  }
  if (has("emojiStack")) {
    push({
      code: "reduceEmoji",
      field: "subject",
      findingCode: "emojiStack",
    });
  }
  if (has("repeatedPromoWords")) {
    push({
      code: "reducePromoWords",
      field: "content",
      findingCode: "repeatedPromoWords",
      params: findingOf("repeatedPromoWords")?.params,
    });
  }
  if (has("dangerousLink")) {
    push({
      code: "removeDangerousLink",
      field: "body",
      findingCode: "dangerousLink",
    });
  }
  const shortLink = findingOf("shortLink");
  if (shortLink) {
    push({
      code: "replaceShortLink",
      field: "body",
      findingCode: "shortLink",
      params: shortLink.params,
    });
  }
  if (has("manyLinkDomains")) {
    push({
      code: "consolidateLinkDomains",
      field: "body",
      findingCode: "manyLinkDomains",
      params: findingOf("manyLinkDomains")?.params,
    });
  }
  if (has("misleadingSubject")) {
    push({
      code: "clarifySubject",
      field: "subject",
      findingCode: "misleadingSubject",
    });
  }
  if (has("senderNameDefault")) {
    push({
      code: "setRealSignOff",
      field: "settings",
      findingCode: "senderNameDefault",
      href: "/settings#settings-profile",
    });
  }
  if (has("storeNameMismatch")) {
    push({
      code: "alignStoreName",
      field: "content",
      findingCode: "storeNameMismatch",
      params: findingOf("storeNameMismatch")?.params,
    });
  }
  if (has("senderAliasMissing")) {
    push({
      code: "setSenderAlias",
      field: "settings",
      findingCode: "senderAliasMissing",
      href: "/settings#settings-channels",
    });
  }
  if (has("senderAddressMissing")) {
    push({
      code: "fixSenderChannel",
      field: "settings",
      findingCode: "senderAddressMissing",
      href: "/settings#settings-channels",
    });
  }
  if (has("mailingAddressInvalid")) {
    push({
      code: "fixMailingAddress",
      field: "settings",
      findingCode: "mailingAddressInvalid",
      href: "/settings#settings-store",
    });
  }
  if (has("semanticMisleadingSubject") || has("semanticAccountDisguise")) {
    push({
      code: "clarifySubject",
      field: "subject",
      findingCode: "semanticMisleadingSubject",
    });
  }
  if (has("semanticArtificialUrgency") || has("semanticTonePushy")) {
    push({
      code: "softenUrgency",
      field: "content",
      findingCode: "semanticArtificialUrgency",
    });
  }
  if (has("semanticSensitiveRequest")) {
    push({
      code: "removeSensitiveRequest",
      field: "content",
      findingCode: "semanticSensitiveRequest",
    });
  }
  if (has("semanticDeceptivePromo")) {
    push({
      code: "clarifyPromoTerms",
      field: "content",
      findingCode: "semanticDeceptivePromo",
    });
  }
  if (has("semanticUnverifiableClaims")) {
    push({
      code: "clarifyClaims",
      field: "content",
      findingCode: "semanticUnverifiableClaims",
    });
  }
  if (has("semanticIntentMismatch")) {
    push({
      code: "matchTemplatePurpose",
      field: "content",
      findingCode: "semanticIntentMismatch",
    });
  }
  if (has("semanticClarityLow") || has("semanticClarityFair")) {
    push({
      code: "improveClarity",
      field: "content",
      findingCode: "semanticClarityLow",
    });
  }
  if (has("semanticCtaWeak") || has("semanticCtaFair")) {
    push({
      code: "simplifyCta",
      field: "content",
      findingCode: "semanticCtaWeak",
    });
  }
  if (has("semanticBrandToneLow") || has("semanticBrandToneFair")) {
    push({
      code: "adjustBrandTone",
      field: "content",
      findingCode: "semanticBrandToneLow",
    });
  }
  return suggestions;
}

/** 仅使用本地规则生成统一审查结果（模板未保存草稿走此路径，不发起任何网络请求）。 */
export function buildLocalReview(
  action: AiAction,
  input: LocalRuleInput,
): AiReviewResult {
  const { findings } = analyzeLocalContent(input);
  return {
    action,
    status: "local_only",
    scope: "local",
    findings,
    suggestions:
      action === "optimize"
        ? buildOptimizationSuggestions({
            subject: input.subject,
            body: input.body,
            findings,
          })
        : [],
    checkedAt: new Date().toISOString(),
    policyVersion: AI_POLICY_VERSION,
    cached: false,
  };
}
