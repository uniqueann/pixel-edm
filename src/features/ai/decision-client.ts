/**
 * AI 外部调用运行时策略与 Gemini Decision 2 客户端（纯函数，可注入 fetch/env 用于 mock 测试）。
 * - 默认关闭：仅显式开启远程调用、声明免费档已核验并配置服务端密钥时才允许外发；
 * - 数据策略默认 synthetic_only，仅合成样本或经审核公开模板允许提交给 Google；
 * - 非生成式决策模型只输出概率 / 分类 / 评分，不能生成改写文案；
 * - 任何失败都静默降级为状态码，绝不回传或记录密钥与原始响应。
 */

import type { AiFinding, AiReviewScope, AiReviewStatus } from "./model";

export const AI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/decisions";
export const AI_DEFAULT_MODEL = "gemini-decision-2";
export const AI_DEFAULT_TIMEOUT_MS = 2500;

export type AiDataMode = "local_only" | "synthetic_only" | "reviewed_public";

export type AiRuntimeConfig = {
  externalReady: boolean;
  reason: "disabled" | "not_configured" | "ready";
  dataMode: AiDataMode;
  apiKey: string | null;
  model: string;
  endpoint: string;
  timeoutMs: number;
};

export type AiSampleKind = "real" | "synthetic" | "starter";

function parseDataMode(raw: string | undefined): AiDataMode {
  const value = raw?.trim().toLowerCase();
  if (value === "local_only" || value === "reviewed_public") return value;
  return "synthetic_only";
}

function parseTimeout(raw: string | undefined) {
  const value = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return AI_DEFAULT_TIMEOUT_MS;
  return Math.min(10000, Math.max(500, value));
}

export function resolveAiRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): AiRuntimeConfig {
  const enabled = env.EDM_AI_REMOTE_ENABLED?.trim().toLowerCase() === "true";
  const freeTierVerified =
    env.EDM_AI_FREE_TIER_VERIFIED?.trim().toLowerCase() === "true";
  const apiKey = env.EDM_AI_DECISION_API_KEY?.trim() || null;
  const dataMode = parseDataMode(env.EDM_AI_DATA_MODE);
  const timeoutMs = parseTimeout(env.EDM_AI_TIMEOUT_MS);

  let reason: AiRuntimeConfig["reason"] = "ready";
  if (!enabled) reason = "disabled";
  else if (!apiKey || !freeTierVerified) reason = "not_configured";

  return {
    externalReady: reason === "ready",
    reason,
    dataMode,
    apiKey,
    model: AI_DEFAULT_MODEL,
    endpoint: AI_ENDPOINT,
    timeoutMs,
  };
}

/** 判断某类内容是否允许提交给外部免费 API；不允许时静默跳过，不影响本地检查。 */
export function externalCallPolicy(
  sampleKind: AiSampleKind,
  dataMode: AiDataMode,
): "allowed" | "privacy_skipped" {
  if (dataMode === "local_only") return "privacy_skipped";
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
      type: "noul";
      instructions: string;
    }
  | {
      type: "choice";
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: "score";
      instructions: string;
      criteria: Record<string, string>;
    };

/** 首期固定 11 个问题，全部由服务端管理；邮件正文只作为不可信数据输入。 */
export const DECISION_QUESTIONS: Record<string, DecisionQuestion> = {
  misleading_subject: {
    type: "noul",
    instructions:
      "主题是否可能让收件人误以为邮件涉及真实订单异常、账号安全或其他非营销事项，而正文实际上是营销活动？",
  },
  fake_transaction: {
    type: "noul",
    instructions: "邮件是否伪装成真实订单、账单、物流或账号安全通知？",
  },
  artificial_urgency: {
    type: "noul",
    instructions: "邮件是否使用与实际业务目的不符的威胁、恐吓或虚假紧迫表达？",
  },
  sensitive_request: {
    type: "noul",
    instructions: "邮件是否要求收件人提供密码、支付信息或敏感身份信息？",
  },
  inconsistent_offer: {
    type: "noul",
    instructions: "优惠、折扣或有效期是否存在前后明显矛盾或难以兑现的条件？",
  },
  unverifiable_claims: {
    type: "noul",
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
    criteria: {
      "1": "严重不符合",
      "2": "明显不符合",
      "3": "基本符合",
      "4": "较为符合",
      "5": "完全符合",
    },
  },
  clarity: {
    type: "score",
    instructions: "评估邮件主题与正文是否清晰、易于理解。",
    criteria: {
      "1": "非常混乱",
      "2": "较不清晰",
      "3": "基本清晰",
      "4": "清晰",
      "5": "非常清晰",
    },
  },
  cta_quality: {
    type: "score",
    instructions: "评估行动引导是否明确、单一且便于执行。",
    criteria: {
      "1": "没有行动引导",
      "2": "行动引导模糊",
      "3": "基本可执行",
      "4": "明确可执行",
      "5": "非常清晰且单一",
    },
  },
};

const NOUL_CODE_MAP: Record<string, string> = {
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

function numberInRange(value: unknown, min: number, max: number) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

function readAnswerContainer(
  payload: unknown,
): Record<string, RawAnswer> | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const candidates = [record.results, record.answers];
  if (record.output && typeof record.output === "object") {
    const output = record.output as Record<string, unknown>;
    candidates.push(output.results, output.answers);
  }
  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      return candidate as Record<string, RawAnswer>;
    }
  }
  return null;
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

/** 解析 Decision 2 的结构化响应；只读取固定问题，不信任模型生成自由文本。 */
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
    if (!answer || typeof answer !== "object") {
      missing += 1;
      continue;
    }
    if (spec.type === "noul") {
      const flag =
        typeof answer.answer === "boolean"
          ? answer.answer
          : typeof answer.value === "boolean"
            ? answer.value
            : null;
      const hasProbability =
        answer.probability !== undefined && answer.probability !== null;
      const probability = numberInRange(answer.probability, 0, 1);
      const confidence = numberInRange(answer.confidence, 0, 1) ?? 1;
      if (
        (hasProbability && probability === null) ||
        (flag === null && probability === null)
      ) {
        missing += 1;
        continue;
      }
      const riskProbability =
        probability === null
          ? flag
            ? 1
            : 0
          : flag === null
            ? probability
            : flag
              ? probability
              : 1 - probability;
      // 置信度不足时不产出结论，避免低置信度误报。
      if (confidence < 0.7) continue;
      let severity: AiFinding["severity"] | null = null;
      if (riskProbability >= 0.9 && confidence >= 0.85) severity = "review";
      else if (riskProbability >= 0.7 && confidence >= 0.7)
        severity = "suggestion";
      if (!severity) continue;
      findings.push({
        code: NOUL_CODE_MAP[question],
        dimension: "semantic",
        severity,
        source: "decision",
        params: {
          probability: Math.round(riskProbability * 100),
          confidence: Math.round(confidence * 100),
        },
      });
      continue;
    }

    const confidence = numberInRange(answer.confidence, 0, 1) ?? 1;
    if (confidence < 0.7) continue;

    if (spec.type === "choice") {
      const choice =
        typeof answer.answer === "string"
          ? answer.answer
          : typeof answer.value === "string"
            ? answer.value
            : null;
      if (!choice || !(choice in spec.criteria)) {
        if (choice === null) missing += 1;
        continue;
      }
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

    const score = numberInRange(
      answer.score ?? answer.answer ?? answer.value,
      1,
      5,
    );
    if (score === null) {
      missing += 1;
      continue;
    }
    if (score <= 2) {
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
        params: { score },
      });
    } else if (score === 3) {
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
        params: { score },
      });
    }
  }

  return { valid: true, partial: missing > 0, findings };
}

function scopeForSampleKind(sampleKind: AiSampleKind): AiReviewScope {
  if (sampleKind === "synthetic") return "synthetic";
  if (sampleKind === "starter") return "approved_public";
  return "local";
}

/** 手动触发后的外部语义检查；任何失败都静默降级为状态码，不抛出密钥或原始错误。 */
export async function requestDecisionReview(input: {
  subject: string;
  body: string;
  category?: string;
  sampleKind?: AiSampleKind;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}): Promise<DecisionReviewResult> {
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
        "x-goog-api-key": config.apiKey ?? "",
      },
      body: JSON.stringify({
        model: config.model,
        input: prepareDecisionInput({
          subject: input.subject,
          body: input.body,
          category: input.category,
        }),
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
