import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  AI_DEFAULT_MODEL,
  AI_ENDPOINT,
  DECISION_QUESTIONS,
  externalCallPolicy,
  mapDecisionStatus,
  parseDecisionResponse,
  prepareDecisionInput,
  requestDecisionReview,
  resolveAiRuntimeConfig,
  sanitizeForDecision,
} from "../src/features/ai/decision-client.ts";
import { buildOptimizationSuggestions } from "../src/features/ai/rules.ts";

const readyEnv = {
  EDM_AI_REMOTE_ENABLED: "true",
  EDM_AI_FREE_TIER_VERIFIED: "true",
  EDM_AI_DECISION_API_KEY: "test-secret-key-do-not-leak",
  EDM_AI_DATA_MODE: "synthetic_only",
  EDM_AI_TIMEOUT_MS: "500",
};

function fullResponse(overrides = {}) {
  return {
    results: {
      misleading_subject: {
        type: "noul",
        answer: false,
        probability: 0.95,
        confidence: 0.9,
      },
      fake_transaction: { answer: false, probability: 0.95, confidence: 0.9 },
      artificial_urgency: {
        answer: false,
        probability: 0.95,
        confidence: 0.9,
      },
      sensitive_request: { answer: false, probability: 0.95, confidence: 0.9 },
      inconsistent_offer: { answer: false, probability: 0.95, confidence: 0.9 },
      unverifiable_claims: {
        answer: false,
        probability: 0.95,
        confidence: 0.9,
      },
      message_intent: { answer: "promotion", confidence: 0.92 },
      tone_style: { answer: "professional", confidence: 0.92 },
      brand_tone: { score: 4, confidence: 0.9 },
      clarity: { score: 4, confidence: 0.9 },
      cta_quality: { score: 4, confidence: 0.9 },
      ...overrides,
    },
  };
}

function mockFetch(payload, options = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (options.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    }
    if (options.hang) {
      await new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    }
    if (options.throwError) throw new Error("network failure");
    const status = options.status ?? 200;
    const body =
      typeof payload === "string" ? payload : JSON.stringify(payload ?? {});
    return new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetchImpl, calls };
}

test("运行时配置默认关闭，仅在显式开启、免费档已核验且提供密钥时就绪", () => {
  const defaults = resolveAiRuntimeConfig({});
  assert.equal(defaults.externalReady, false);
  assert.equal(defaults.reason, "disabled");
  assert.equal(defaults.dataMode, "synthetic_only");
  assert.equal(defaults.model, AI_DEFAULT_MODEL);
  assert.equal(defaults.endpoint, AI_ENDPOINT);
  assert.equal(defaults.timeoutMs, 2500);

  const notConfigured = resolveAiRuntimeConfig({
    EDM_AI_REMOTE_ENABLED: "true",
    EDM_AI_FREE_TIER_VERIFIED: "true",
  });
  assert.equal(notConfigured.reason, "not_configured");
  assert.equal(notConfigured.externalReady, false);

  const noAttestation = resolveAiRuntimeConfig({
    EDM_AI_REMOTE_ENABLED: "true",
    EDM_AI_DECISION_API_KEY: "secret",
  });
  assert.equal(noAttestation.reason, "not_configured");

  const ready = resolveAiRuntimeConfig({
    ...readyEnv,
    EDM_AI_DATA_MODE: "reviewed_public",
    EDM_AI_TIMEOUT_MS: "100",
  });
  assert.equal(ready.reason, "ready");
  assert.equal(ready.externalReady, true);
  assert.equal(ready.dataMode, "reviewed_public");
  assert.equal(ready.timeoutMs, 500);

  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_DATA_MODE: "local_only" })
      .dataMode,
    "local_only",
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_DATA_MODE: "bogus" }).dataMode,
    "synthetic_only",
  );
});

test("外发策略：默认仅允许合成样本或经审核公开模板", () => {
  assert.equal(externalCallPolicy("real", "local_only"), "privacy_skipped");
  assert.equal(
    externalCallPolicy("synthetic", "local_only"),
    "privacy_skipped",
  );
  assert.equal(externalCallPolicy("real", "synthetic_only"), "privacy_skipped");
  assert.equal(externalCallPolicy("synthetic", "synthetic_only"), "allowed");
  assert.equal(
    externalCallPolicy("real", "reviewed_public"),
    "privacy_skipped",
  );
  assert.equal(externalCallPolicy("starter", "reviewed_public"), "allowed");
  assert.equal(externalCallPolicy("synthetic", "reviewed_public"), "allowed");
});

test("脱敏与请求输入：替换变量并遮蔽邮箱与长数字", () => {
  const input = prepareDecisionInput({
    subject: "Hello {{name}}",
    body: "联系 real@customer.example 或 +86 138 0000 0000，订单 1234567890",
    category: "营销推广",
  });
  assert.ok(input.includes("示例客户"));
  assert.ok(input.includes("customer@example.invalid"));
  assert.ok(!input.includes("real@customer.example"));
  assert.ok(!input.includes("138 0000 0000"));
  assert.ok(!input.includes("1234567890"));
  assert.equal(sanitizeForDecision("{{unknown}}"), "示例内容");
});

test("默认关闭、缺密钥或隐私策略不允许时不产生任何外部请求", async () => {
  const disabledFetch = mockFetch(fullResponse());
  const disabled = await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: disabledFetch.fetchImpl,
    env: {},
  });
  assert.equal(disabledFetch.calls.length, 0);
  assert.equal(disabled.status, "disabled");
  assert.equal(mapDecisionStatus(disabled.status), "local_only");

  const missingKeyFetch = mockFetch(fullResponse());
  const missingKey = await requestDecisionReview({
    subject: "Hello",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: missingKeyFetch.fetchImpl,
    env: { EDM_AI_REMOTE_ENABLED: "true", EDM_AI_FREE_TIER_VERIFIED: "true" },
  });
  assert.equal(missingKeyFetch.calls.length, 0);
  assert.equal(missingKey.status, "not_configured");

  const realFetch = mockFetch(fullResponse());
  const privacy = await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "Body",
    sampleKind: "real",
    fetchImpl: realFetch.fetchImpl,
    env: readyEnv,
  });
  assert.equal(realFetch.calls.length, 0);
  assert.equal(privacy.status, "privacy_skipped");
  assert.equal(mapDecisionStatus(privacy.status), "privacy_skipped");
});

test("合成样本允许一次受控调用，请求体固定 11 个问题且不含真实收件人信息", async () => {
  const { fetchImpl, calls } = mockFetch(fullResponse());
  const result = await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "联系 real@customer.example",
    category: "营销推广",
    sampleKind: "synthetic",
    fetchImpl,
    env: readyEnv,
  });
  assert.equal(calls.length, 1);
  assert.equal(result.status, "completed");
  assert.equal(result.scope, "synthetic");
  assert.deepEqual(result.findings, []);
  assert.equal(mapDecisionStatus(result.status), "completed");

  const { url, init } = calls[0];
  assert.equal(url, AI_ENDPOINT);
  assert.equal(init.method, "POST");
  assert.equal(
    init.headers["x-goog-api-key"],
    readyEnv.EDM_AI_DECISION_API_KEY,
  );
  const body = JSON.parse(init.body);
  assert.equal(body.model, "gemini-decision-2");
  assert.equal(Object.keys(body.questions).length, 11);
  assert.deepEqual(
    Object.keys(DECISION_QUESTIONS).sort(),
    Object.keys(body.questions).sort(),
  );
  assert.ok(body.input.includes("示例客户"));
  assert.ok(!body.input.includes("real@customer.example"));
  assert.ok(!JSON.stringify(result).includes(readyEnv.EDM_AI_DECISION_API_KEY));
});

test("概率、置信度与评分阈值：高风险需关注、否定高置信不误报、低置信忽略", () => {
  const highRisk = parseDecisionResponse(
    fullResponse({
      misleading_subject: {
        type: "noul",
        answer: true,
        probability: 0.95,
        confidence: 0.9,
      },
    }),
  );
  assert.equal(highRisk.valid, true);
  assert.equal(highRisk.partial, false);
  const finding = highRisk.findings.find(
    (item) => item.code === "semanticMisleadingSubject",
  );
  assert.equal(finding.severity, "review");
  assert.equal(finding.params.probability, 95);
  assert.equal(finding.params.confidence, 90);

  const confidentNegative = parseDecisionResponse(
    fullResponse({
      misleading_subject: {
        type: "noul",
        answer: false,
        probability: 0.97,
        confidence: 0.95,
      },
    }),
  );
  assert.equal(
    confidentNegative.findings.some(
      (item) => item.code === "semanticMisleadingSubject",
    ),
    false,
  );

  const lowConfidence = parseDecisionResponse(
    fullResponse({
      misleading_subject: {
        type: "noul",
        answer: true,
        probability: 0.99,
        confidence: 0.5,
      },
    }),
  );
  assert.equal(lowConfidence.findings.length, 0);

  const mediumRisk = parseDecisionResponse(
    fullResponse({
      artificial_urgency: {
        type: "noul",
        answer: true,
        probability: 0.78,
        confidence: 0.8,
      },
    }),
  );
  assert.equal(
    mediumRisk.findings.find(
      (item) => item.code === "semanticArtificialUrgency",
    )?.severity,
    "suggestion",
  );

  const outOfRange = parseDecisionResponse(
    fullResponse({
      sensitive_request: {
        answer: true,
        probability: 1.7,
        confidence: 0.9,
      },
    }),
  );
  assert.equal(outOfRange.partial, true);
  assert.equal(
    outOfRange.findings.some(
      (item) => item.code === "semanticSensitiveRequest",
    ),
    false,
  );
});

test("评分与分类结果映射以及缺失问题降级", () => {
  const lowScore = parseDecisionResponse(
    fullResponse({ brand_tone: { score: 2, confidence: 0.9 } }),
  );
  assert.equal(
    lowScore.findings.find((item) => item.code === "semanticBrandToneLow")
      ?.severity,
    "review",
  );
  const fairScore = parseDecisionResponse(
    fullResponse({
      brand_tone: { score: 4, confidence: 0.9 },
      clarity: { score: 3, confidence: 0.9 },
      cta_quality: { score: 2, confidence: 0.9 },
    }),
  );
  assert.equal(
    fairScore.findings.find((item) => item.code === "semanticClarityFair")
      ?.severity,
    "suggestion",
  );
  assert.equal(
    fairScore.findings.find((item) => item.code === "semanticCtaWeak")
      ?.severity,
    "review",
  );

  const mismatch = parseDecisionResponse(
    fullResponse({
      message_intent: { answer: "transaction", confidence: 0.9 },
    }),
  );
  assert.equal(
    mismatch.findings.find((item) => item.code === "semanticIntentMismatch")
      ?.severity,
    "review",
  );
  const transactionCategory = parseDecisionResponse(
    fullResponse({
      message_intent: { answer: "transaction", confidence: 0.9 },
    }),
    { category: "物流通知" },
  );
  assert.equal(
    transactionCategory.findings.some(
      (item) => item.code === "semanticIntentMismatch",
    ),
    false,
  );
  const pushyTone = parseDecisionResponse(
    fullResponse({ tone_style: { answer: "urgent", confidence: 0.9 } }),
  );
  assert.equal(
    pushyTone.findings.find((item) => item.code === "semanticTonePushy")
      ?.severity,
    "suggestion",
  );

  const missing = fullResponse();
  delete missing.results.cta_quality;
  const partial = parseDecisionResponse(missing);
  assert.equal(partial.valid, true);
  assert.equal(partial.partial, true);
  assert.equal(parseDecisionResponse({}).valid, false);
  assert.equal(parseDecisionResponse({ results: {} }).partial, true);
});

test("HTTP 429 / 5xx / 非法 JSON / 超时 / 网络错误均安全降级且不泄露密钥", async () => {
  const cases = [
    { status: 429, expected: "quota_exhausted", mapped: "quota_exhausted" },
    { status: 500, expected: "error", mapped: "unavailable" },
    { payload: "not-json", expected: "error", mapped: "unavailable" },
    { throwError: true, expected: "error", mapped: "unavailable" },
  ];
  for (const item of cases) {
    const { fetchImpl } = mockFetch(item.payload ?? fullResponse(), item);
    const result = await requestDecisionReview({
      subject: "Hello",
      body: "Body",
      sampleKind: "synthetic",
      fetchImpl,
      env: readyEnv,
    });
    assert.equal(result.status, item.expected);
    assert.equal(mapDecisionStatus(result.status), item.mapped);
    assert.equal(
      JSON.stringify(result).includes(readyEnv.EDM_AI_DECISION_API_KEY),
      false,
    );
  }

  const hanging = mockFetch(fullResponse(), { hang: true });
  const started = Date.now();
  const timedOut = await requestDecisionReview({
    subject: "Hello",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: hanging.fetchImpl,
    env: readyEnv,
  });
  assert.equal(timedOut.status, "timeout");
  assert.equal(mapDecisionStatus(timedOut.status), "timeout");
  assert.ok(Date.now() - started >= 400);
});

test("语义风险代码对应的文案键在中英文语言包中均存在", async () => {
  const zh = JSON.parse(
    await readFile(
      new URL("../messages/zh-CN/ai.json", import.meta.url),
      "utf8",
    ),
  );
  const en = JSON.parse(
    await readFile(new URL("../messages/en/ai.json", import.meta.url), "utf8"),
  );
  const findings = [
    ...parseDecisionResponse(
      fullResponse({
        misleading_subject: {
          answer: true,
          probability: 0.95,
          confidence: 0.9,
        },
        fake_transaction: { answer: true, probability: 0.95, confidence: 0.9 },
        artificial_urgency: {
          answer: true,
          probability: 0.95,
          confidence: 0.9,
        },
        sensitive_request: { answer: true, probability: 0.95, confidence: 0.9 },
        inconsistent_offer: {
          answer: true,
          probability: 0.95,
          confidence: 0.9,
        },
        unverifiable_claims: {
          answer: true,
          probability: 0.95,
          confidence: 0.9,
        },
        message_intent: { answer: "transaction", confidence: 0.9 },
        tone_style: { answer: "urgent", confidence: 0.9 },
        brand_tone: { score: 2, confidence: 0.9 },
        clarity: { score: 3, confidence: 0.9 },
        cta_quality: { score: 2, confidence: 0.9 },
      }),
    ).findings,
    ...parseDecisionResponse(
      fullResponse({
        brand_tone: { score: 3, confidence: 0.9 },
        clarity: { score: 2, confidence: 0.9 },
        cta_quality: { score: 3, confidence: 0.9 },
      }),
    ).findings,
  ];
  const suggestions = buildOptimizationSuggestions({
    subject: "Hello!!!",
    body: "Body",
    findings,
  });
  for (const finding of findings) {
    assert.ok(zh.findings[finding.code], `zh-CN 缺少 findings.${finding.code}`);
    assert.ok(en.findings[finding.code], `en 缺少 findings.${finding.code}`);
  }
  for (const suggestion of suggestions) {
    assert.ok(
      zh.suggestions[suggestion.code],
      `zh-CN 缺少 suggestions.${suggestion.code}`,
    );
    assert.ok(
      en.suggestions[suggestion.code],
      `en 缺少 suggestions.${suggestion.code}`,
    );
  }
});
