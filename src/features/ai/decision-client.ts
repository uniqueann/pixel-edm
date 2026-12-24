/**
 * AI 外部调用运行时策略与 Gemini Decision 2 客户端（纯函数，可注入 fetch/env/OIDC 钩子用于 mock 测试）。
 * - 经 Vercel AI Gateway（Decision Model v4 契约）调用 google/gemini-decision-2，不再直连 Google；
 * - 默认关闭：仅显式开启远程调用、声明可用额度/费用约束已核验，且具备 AI_GATEWAY_API_KEY 或 Vercel OIDC 时才允许外发；
 * - 数据策略默认 synthetic_only；仅当显式配置 EDM_AI_DATA_MODE=real_allowed 时，才允许将已保存模板/活动文案经 sanitizeForDecision 脱敏后发送至 Vercel AI Gateway；
 * - 非生成式决策模型只输出概率 / 分类 / 评分，不能生成改写文案；
 * - 任何失败都静默降级为状态码，绝不回传或记录密钥、OIDC token 与原始响应。
 */

import { getVercelOidcToken } from "@vercel/oidc";
import type { AiFinding, AiReviewScope, AiReviewStatus } from "./model";

export const AI_ENDPOINT = "https://ai-gateway.vercel.sh/v4/ai/decision-model";
export const AI_DEFAULT_MODEL = "google/gemini-decision-2";
export const AI_DEFAULT_TIMEOUT_MS = 2500;
export const AI_DEFAULT_DAILY_LIMIT_PER_WORKSPACE = 50;
export const AI_DEFAULT_COOLDOWN_MS = 2000;
export const AI_GATEWAY_PROTOCOL_VERSION = "0.0.1";
export const AI_DECISION_SPEC_VERSION = "4";

export type AiDataMode =
  "local_only" | "synthetic_only" | "reviewed_public" | "real_allowed";
export type AiGatewayAuthMode = "api-key" | "oidc" | "none";

export type AiRuntimeConfig = {
  externalReady: boolean;
  reason: "disabled" | "not_configured" | "ready";
  /** 仅返回鉴权方式，绝不暴露明文 API Key 或 OIDC token，避免调用方意外序列化泄露。 */
  authMode: AiGatewayAuthMode;
  dataMode: AiDataMode;
  model: string;
  endpoint: string;
  timeoutMs: number;
  dailyLimitPerWorkspace: number;
  cooldownMs: number;
};

export type AiSampleKind = "real" | "synthetic" | "starter";

function parseDataMode(raw: string | undefined): AiDataMode {
  const value = raw?.trim().toLowerCase();
  if (
    value === "local_only" ||
    value === "reviewed_public" ||
    value === "real_allowed"
  ) {
    return value;
  }
  return "synthetic_only";
}

function parseTimeout(raw: string | undefined) {
  const value = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return AI_DEFAULT_TIMEOUT_MS;
  return Math.min(10000, Math.max(500, value));
}

function parseDailyLimit(raw: string | undefined) {
  const value = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return AI_DEFAULT_DAILY_LIMIT_PER_WORKSPACE;
  return Math.min(1000, Math.max(1, value));
}

function parseCooldownMs(raw: string | undefined) {
  const value = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return AI_DEFAULT_COOLDOWN_MS;
  return Math.min(60000, Math.max(0, value));
}

export function resolveAiRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): AiRuntimeConfig {
  const enabled = env.EDM_AI_REMOTE_ENABLED?.trim().toLowerCase() === "true";
  const freeTierVerified =
    env.EDM_AI_FREE_TIER_VERIFIED?.trim().toLowerCase() === "true";
  const hasApiKey = Boolean(env.AI_GATEWAY_API_KEY?.trim());
  const hasOidc = Boolean(
    env.VERCEL_OIDC_TOKEN?.trim() ||
    env.VERCEL_OIDC_TOKEN_FILE?.trim() ||
    env.VERCEL?.trim() === "1",
  );
  const authMode: AiGatewayAuthMode = hasApiKey
    ? "api-key"
    : hasOidc
      ? "oidc"
      : "none";
  const dataMode = parseDataMode(env.EDM_AI_DATA_MODE);
  const timeoutMs = parseTimeout(env.EDM_AI_TIMEOUT_MS);
  const dailyLimitPerWorkspace = parseDailyLimit(
    env.EDM_AI_DAILY_LIMIT_PER_WORKSPACE,
  );
  const cooldownMs = parseCooldownMs(env.EDM_AI_COOLDOWN_MS);

  let reason: AiRuntimeConfig["reason"] = "ready";
  if (!enabled) reason = "disabled";
  else if (authMode === "none" || !freeTierVerified) reason = "not_configured";

  return {
    externalReady: reason === "ready",
    reason,
    authMode,
    dataMode,
    model: AI_DEFAULT_MODEL,
    endpoint: AI_ENDPOINT,
    timeoutMs,
    dailyLimitPerWorkspace,
    cooldownMs,
  };
}

type ResolvedGatewayAuth = {
  token: string;
  method: "api-key" | "oidc";
};

/**
 * 异步解析 Vercel AI Gateway 鉴权凭据：
 * 1. AI_GATEWAY_API_KEY 优先；
 * 2. 若注入了 getOidcToken 钩子，优先调用钩子，失败或为空时再回退读取 env.VERCEL_OIDC_TOKEN；
 * 3. 未注入钩子但显式传入 env（测试隔离模式）时，仅读取 env.VERCEL_OIDC_TOKEN，不触碰宿主机 process.env 或磁盘；
 * 4. 真实服务端运行时调用 @vercel/oidc 的 getVercelOidcToken()。
 * 任何异常均静默吞错并返回 null，避免泄露 token 或内部错误细节。
 */
async function resolveGatewayAuth(options: {
  env: Record<string, string | undefined>;
  hasCustomEnv: boolean;
  getOidcToken?: () => Promise<string | null | undefined>;
}): Promise<ResolvedGatewayAuth | null> {
  const apiKey = options.env.AI_GATEWAY_API_KEY?.trim();
  if (apiKey) return { token: apiKey, method: "api-key" };

  if (options.getOidcToken) {
    try {
      const injected = (await options.getOidcToken())?.trim();
      if (injected) return { token: injected, method: "oidc" };
    } catch {
      // 忽略钩子异常，回退检查 env.VERCEL_OIDC_TOKEN。
    }
    const envOidc = options.env.VERCEL_OIDC_TOKEN?.trim();
    return envOidc ? { token: envOidc, method: "oidc" } : null;
  }

  if (options.hasCustomEnv) {
    const envOidc = options.env.VERCEL_OIDC_TOKEN?.trim();
    return envOidc ? { token: envOidc, method: "oidc" } : null;
  }

  try {
    const oidc = (await getVercelOidcToken())?.trim();
    return oidc ? { token: oidc, method: "oidc" } : null;
  } catch {
    return null;
  }
}

/** 判断某类内容是否允许提交给外部语义检查 API；不允许时静默跳过，不影响本地检查。 */
export function externalCallPolicy(
  sampleKind: AiSampleKind,
  dataMode: AiDataMode,
): "allowed" | "privacy_skipped" {
  if (dataMode === "local_only") return "privacy_skipped";
  if (dataMode === "real_allowed") return "allowed";
  if (dataMode === "synthetic_only") {
    return sampleKind === "synthetic" ? "allowed" : "privacy_skipped";
  }
  return sampleKind === "synthetic" || sampleKind === "starter"
    ? "allowed"
    : "privacy_skipped";
}

const SYNTHETIC_SAMPLES: Record<string, string> = {
  name: "示例客户",
  email: "customer@example.invalid",
  store_name: "示例品牌",
  sender_name: "客服团队",
  discount: "示例优惠",
  product: "示例商品",
  order_number: "示例订单",
};

/** 把模板变量替换为固定合成值，并遮蔽邮箱与长数字串。 */
export function sanitizeForDecision(text: string) {
  return text
    .replace(/{{([\s\S]*?)}}/g, (_match, raw: string) => {
      const key = raw.trim();
      return SYNTHETIC_SAMPLES[key] ?? "示例内容";
    })
    .replace(
      /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
      "customer@example.invalid",
    )
    .replace(/(?<!\d)(?:\+?\d[\d\s-]{6,}\d)(?!\d)/g, "0000000");
}

export function prepareDecisionInput(input: {
  subject: string;
  body: string;
  category?: string;
}) {
  const category = input.category?.trim() || "营销推广";
  const subject = sanitizeForDecision(input.subject);
  const body = sanitizeForDecision(input.body);
  return `邮件类型：${category}\n主题：${subject}\n正文：${body}\n目标语气：专业、友好、克制。`;
}

export type DecisionQuestion =
  | {
      type: "boolean";
      instructions: string;
      criteria?: { true?: string | null; false?: string | null };
    }
  | {
      type: "choice";
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: "score";
      instructions: string;
      /** 从 0 开始索引的有序评分档位（至少 2 档），0..4 对应业务 1–5 分制。 */
      criteria: readonly string[];
    };

/** 首期固定 11 个问题（Gateway v4 契约），全部由服务端管理；邮件正文只作为不可信数据输入。 */
export const DECISION_QUESTIONS: Record<string, DecisionQuestion> = {
  misleading_subject: {
    type: "boolean",
    instructions:
      "主题是否可能让收件人误以为邮件涉及真实订单异常、账号安全或其他非营销事项，而正文实际上是营销活动？",
  },
  fake_transaction: {
    type: "boolean",
    instructions: "邮件是否伪装成真实订单、账单、物流或账号安全通知？",
  },
  artificial_urgency: {
    type: "boolean",
    instructions: "邮件是否使用与实际业务目的不符的威胁、恐吓或虚假紧迫表达？",
  },
  sensitive_request: {
    type: "boolean",
    instructions: "邮件是否要求收件人提供密码、支付信息或敏感身份信息？",
  },
  inconsistent_offer: {
    type: "boolean",
    instructions: "优惠、折扣或有效期是否存在前后明显矛盾或难以兑现的条件？",
  },
  unverifiable_claims: {
    type: "boolean",
    instructions: "邮件是否包含高度夸张、难以证实的承诺或保证？",
  },
  message_intent: {
    type: "choice",
    instructions: "根据邮件正文判断主要业务用途。",
    criteria: {
      promotion: "促销与营销推广",
      transaction: "真实订单或交易通知",
      support: "客服沟通",
      other: "其他用途",
    },
  },
  tone_style: {
    type: "choice",
    instructions: "判断邮件的主要表达风格。",
    criteria: {
      professional: "专业、克制",
      friendly: "友好、亲切",
      promotional: "热情促销",
      urgent: "紧迫施压",
    },
  },
  brand_tone: {
    type: "score",
    instructions: "根据目标语气（专业、友好、克制）评估邮件表达的一致性。",
    criteria: ["严重不符合", "明显不符合", "基本符合", "较为符合", "完全符合"],
  },
  clarity: {
    type: "score",
    instructions: "评估邮件主题与正文是否清晰、易于理解。",
    criteria: ["非常混乱", "较不清晰", "基本清晰", "清晰", "非常清晰"],
  },
  cta_quality: {
    type: "score",
    instructions: "评估行动引导是否明确、单一且便于执行。",
    criteria: [
      "没有行动引导",
      "行动引导模糊",
      "基本可执行",
      "明确可执行",
      "非常清晰且单一",
    ],
  },
};

const BOOLEAN_CODE_MAP: Record<string, string> = {
  misleading_subject: "semanticMisleadingSubject",
  fake_transaction: "semanticAccountDisguise",
  artificial_urgency: "semanticArtificialUrgency",
  sensitive_request: "semanticSensitiveRequest",
  inconsistent_offer: "semanticDeceptivePromo",
  unverifiable_claims: "semanticUnverifiableClaims",
};

export type DecisionReviewResult = {
  status:
    | "disabled"
    | "not_configured"
    | "privacy_skipped"
    | "completed"
    | "partial"
    | "quota_exhausted"
    | "timeout"
    | "error";
  scope: AiReviewScope;
  findings: AiFinding[];
};

/** 将内部决策状态映射为对外统一审查状态。 */
export function mapDecisionStatus(
  status: DecisionReviewResult["status"],
): AiReviewStatus {
  switch (status) {
    case "completed":
    case "partial":
      return "completed";
    case "disabled":
    case "not_configured":
      return "local_only";
    case "privacy_skipped":
      return "privacy_skipped";
    case "quota_exhausted":
      return "quota_exhausted";
    case "timeout":
      return "timeout";
    default:
      return "unavailable";
  }
}

type RawAnswer = Record<string, unknown>;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function numberInRange(value: unknown, min: number, max: number) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

/** 仅接受 Gateway Decision Model v4 的顶层 answers 对象，不兼容旧直连结构。 */
function readAnswerContainer(
  payload: unknown,
): Record<string, RawAnswer> | null {
  if (!isPlainRecord(payload)) return null;
  if (!isPlainRecord(payload.answers)) return null;
  return payload.answers as Record<string, RawAnswer>;
}

function expectedIntentFromCategory(category?: string) {
  const value = category ?? "";
  if (
    /(订单|物流|发货|账单|交易|shipping|order|logistic|billing|transaction)/i.test(
      value,
    )
  )
    return "transaction";
  if (/(客服|支持|support|service)/i.test(value)) return "support";
  return "promotion";
}

/** 解析 Vercel AI Gateway v4 响应；只读取固定问题，不信任模型生成自由文本。 */
export function parseDecisionResponse(
  payload: unknown,
  options: { category?: string } = {},
): {
  valid: boolean;
  partial: boolean;
  findings: AiFinding[];
} {
  const container = readAnswerContainer(payload);
  if (!container) return { valid: false, partial: false, findings: [] };

  const findings: AiFinding[] = [];
  let missing = 0;

  for (const [question, spec] of Object.entries(DECISION_QUESTIONS)) {
    const answer = container[question];
    if (
      !isPlainRecord(answer) ||
      answer.type === "refusal" ||
      answer.type !== spec.type
    ) {
      missing += 1;
      continue;
    }

    if (spec.type === "boolean") {
      const probability = numberInRange(answer.probability, 0, 1);
      if (probability === null) {
        missing += 1;
        continue;
      }
      // Gateway v4 的 boolean 答案只返回 P(true) 概率，无独立 confidence 字段；沿用缺省 1 的阈值口径。
      const confidence = numberInRange(answer.confidence, 0, 1) ?? 1;
      if (confidence < 0.7) continue;
      let severity: AiFinding["severity"] | null = null;
      if (probability >= 0.9 && confidence >= 0.85) severity = "review";
      else if (probability >= 0.7 && confidence >= 0.7) severity = "suggestion";
      if (!severity) continue;
      findings.push({
        code: BOOLEAN_CODE_MAP[question],
        dimension: "semantic",
        severity,
        source: "decision",
        params: {
          probability: Math.round(probability * 100),
          confidence: Math.round(confidence * 100),
        },
      });
      continue;
    }

    if (spec.type === "choice") {
      const choice = typeof answer.choice === "string" ? answer.choice : null;
      if (!choice || !Object.hasOwn(spec.criteria, choice)) {
        missing += 1;
        continue;
      }
      let confidence = 1;
      if (answer.probabilities !== undefined) {
        if (!isPlainRecord(answer.probabilities)) {
          missing += 1;
          continue;
        }
        const selectedProbability = numberInRange(
          answer.probabilities[choice],
          0,
          1,
        );
        if (selectedProbability === null) {
          missing += 1;
          continue;
        }
        confidence = selectedProbability;
      }
      if (confidence < 0.7) continue;
      if (question === "message_intent") {
        const expected = expectedIntentFromCategory(options.category);
        if (
          expected === "promotion" &&
          (choice === "transaction" || choice === "support")
        ) {
          findings.push({
            code: "semanticIntentMismatch",
            dimension: "semantic",
            severity: "review",
            source: "decision",
          });
        } else if (choice !== expected) {
          findings.push({
            code: "semanticIntentMismatch",
            dimension: "semantic",
            severity: "suggestion",
            source: "decision",
          });
        }
      } else if (question === "tone_style" && choice === "urgent") {
        findings.push({
          code: "semanticTonePushy",
          dimension: "semantic",
          severity: "suggestion",
          source: "decision",
        });
      }
      continue;
    }

    // 5 档评分的 probabilities 常分散在相邻档位，官方定义的 answer.score 即概率加权期望均值，
    // 因此不用最大单档概率做 < 0.7 丢弃，而是直接把 [0, levels - 1] 换算到业务 1–5 分制。
    const rawScore = numberInRange(answer.score, 0, spec.criteria.length - 1);
    if (rawScore === null) {
      missing += 1;
      continue;
    }
    // 保留最多 1 位小数展示（消除浮点尾数），阈值按四舍五入档位对齐既有 <= 2 / === 3 语义。
    const fivePointScore = Math.round((rawScore + 1) * 10) / 10;
    const bucket = Math.round(fivePointScore);
    if (bucket <= 2) {
      findings.push({
        code:
          question === "brand_tone"
            ? "semanticBrandToneLow"
            : question === "clarity"
              ? "semanticClarityLow"
              : "semanticCtaWeak",
        dimension: "semantic",
        severity: "review",
        source: "decision",
        params: { score: fivePointScore },
      });
    } else if (bucket === 3) {
      findings.push({
        code:
          question === "brand_tone"
            ? "semanticBrandToneFair"
            : question === "clarity"
              ? "semanticClarityFair"
              : "semanticCtaFair",
        dimension: "semantic",
        severity: "suggestion",
        source: "decision",
        params: { score: fivePointScore },
      });
    }
  }

  return { valid: true, partial: missing > 0, findings };
}

function scopeForSampleKind(sampleKind: AiSampleKind): AiReviewScope {
  if (sampleKind === "synthetic") return "synthetic";
  if (sampleKind === "starter") return "approved_public";
  return "real";
}

/**
 * 先完成门控与隐私策略检查，仅在确认允许外发后调用数据库原子配额预留，
 * 预留失败或异常一律 fail-closed（不调用外部 Gateway，仅保留本地检查结果）。
 */
export async function reserveAndRequestDecisionReview(input: {
  subject: string;
  body: string;
  category?: string;
  sampleKind: AiSampleKind;
  reserveQuota: (params: {
    dailyLimit: number;
    cooldownMs: number;
  }) => Promise<{ data: unknown; error: unknown }>;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  getOidcToken?: () => Promise<string | null | undefined>;
}): Promise<DecisionReviewResult> {
  const env = input.env ?? process.env;
  const config = resolveAiRuntimeConfig(env);
  if (config.reason === "disabled") {
    return { status: "disabled", scope: "local", findings: [] };
  }
  if (config.reason === "not_configured") {
    return { status: "not_configured", scope: "local", findings: [] };
  }
  if (externalCallPolicy(input.sampleKind, config.dataMode) !== "allowed") {
    return { status: "privacy_skipped", scope: "local", findings: [] };
  }

  let reservation: { data: unknown; error: unknown };
  try {
    reservation = await input.reserveQuota({
      dailyLimit: config.dailyLimitPerWorkspace,
      cooldownMs: config.cooldownMs,
    });
  } catch {
    return { status: "error", scope: "local", findings: [] };
  }

  if (
    reservation.error ||
    !isPlainRecord(reservation.data) ||
    typeof reservation.data.allowed !== "boolean"
  ) {
    return { status: "error", scope: "local", findings: [] };
  }

  if (!reservation.data.allowed) {
    const reason = reservation.data.reason;
    if (reason === "daily_limit" || reason === "cooldown") {
      return { status: "quota_exhausted", scope: "local", findings: [] };
    }
    return { status: "error", scope: "local", findings: [] };
  }

  return requestDecisionReview({
    subject: input.subject,
    body: input.body,
    category: input.category,
    sampleKind: input.sampleKind,
    fetchImpl: input.fetchImpl,
    env: input.env,
    getOidcToken: input.getOidcToken,
  });
}

/** 手动触发后的外部语义检查；任何失败都静默降级为状态码，不抛出密钥、OIDC token 或原始错误。 */
export async function requestDecisionReview(input: {
  subject: string;
  body: string;
  category?: string;
  sampleKind?: AiSampleKind;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  getOidcToken?: () => Promise<string | null | undefined>;
}): Promise<DecisionReviewResult> {
  const hasCustomEnv = input.env !== undefined;
  const env = input.env ?? process.env;
  const config = resolveAiRuntimeConfig(env);
  if (config.reason === "disabled") {
    return { status: "disabled", scope: "local", findings: [] };
  }
  if (config.reason === "not_configured") {
    return { status: "not_configured", scope: "local", findings: [] };
  }

  const sampleKind = input.sampleKind ?? "real";
  if (externalCallPolicy(sampleKind, config.dataMode) !== "allowed") {
    return { status: "privacy_skipped", scope: "local", findings: [] };
  }

  const auth = await resolveGatewayAuth({
    env,
    hasCustomEnv,
    getOidcToken: input.getOidcToken,
  });
  if (!auth) {
    return { status: "not_configured", scope: "local", findings: [] };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);

  try {
    const response = await fetchImpl(config.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        "ai-gateway-protocol-version": AI_GATEWAY_PROTOCOL_VERSION,
        "ai-decision-model-specification-version": AI_DECISION_SPEC_VERSION,
        "ai-model-id": config.model,
        "ai-gateway-auth-method": auth.method,
      },
      body: JSON.stringify({
        stateParts: [
          {
            type: "text",
            text: prepareDecisionInput({
              subject: input.subject,
              body: input.body,
              category: input.category,
            }),
          },
        ],
        questions: DECISION_QUESTIONS,
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { status: "quota_exhausted", scope: "local", findings: [] };
    }
    if (!response.ok) {
      return { status: "error", scope: "local", findings: [] };
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { status: "error", scope: "local", findings: [] };
    }
    const parsed = parseDecisionResponse(payload, { category: input.category });
    if (!parsed.valid) {
      return { status: "error", scope: "local", findings: [] };
    }
    return {
      status: parsed.partial ? "partial" : "completed",
      scope: scopeForSampleKind(sampleKind),
      findings: parsed.findings,
    };
  } catch {
    return {
      status: timedOut ? "timeout" : "error",
      scope: "local",
      findings: [],
    };
  } finally {
    clearTimeout(timer);
  }
}
