import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import IntlMessageFormat from "intl-messageformat";
import {
  AI_DECISION_SPEC_VERSION,
  AI_DEFAULT_COOLDOWN_MS,
  AI_DEFAULT_DAILY_LIMIT_PER_WORKSPACE,
  AI_DEFAULT_MODEL,
  AI_ENDPOINT,
  AI_GATEWAY_PROTOCOL_VERSION,
  DECISION_QUESTIONS,
  externalCallPolicy,
  mapDecisionStatus,
  parseDecisionResponse,
  prepareDecisionInput,
  requestDecisionReview,
  reserveAndRequestDecisionReview,
  resolveAiRuntimeConfig,
  sanitizeForDecision,
} from "../src/features/ai/decision-client.ts";
import { buildOptimizationSuggestions } from "../src/features/ai/rules.ts";

const TEST_API_KEY = "test-gateway-key-do-not-leak";
const TEST_OIDC_TOKEN = "test-oidc-token-do-not-leak";

const readyEnv = {
  EDM_AI_REMOTE_ENABLED: "true",
  EDM_AI_FREE_TIER_VERIFIED: "true",
  AI_GATEWAY_API_KEY: TEST_API_KEY,
  EDM_AI_DATA_MODE: "synthetic_only",
  EDM_AI_TIMEOUT_MS: "500",
};

function fullResponse(overrides = {}) {
  return {
    model: AI_DEFAULT_MODEL,
    answers: {
      misleading_subject: { type: "boolean", probability: 0.05 },
      fake_transaction: { type: "boolean", probability: 0.05 },
      artificial_urgency: { type: "boolean", probability: 0.05 },
      sensitive_request: { type: "boolean", probability: 0.05 },
      inconsistent_offer: { type: "boolean", probability: 0.05 },
      unverifiable_claims: { type: "boolean", probability: 0.05 },
      message_intent: {
        type: "choice",
        choice: "promotion",
        probabilities: {
          promotion: 0.92,
          transaction: 0.04,
          support: 0.02,
          other: 0.02,
        },
      },
      tone_style: {
        type: "choice",
        choice: "professional",
        probabilities: {
          professional: 0.9,
          friendly: 0.06,
          promotional: 0.03,
          urgent: 0.01,
        },
      },
      brand_tone: {
        type: "score",
        score: 3,
        probabilities: { 0: 0, 1: 0, 2: 0.1, 3: 0.8, 4: 0.1 },
      },
      clarity: {
        type: "score",
        score: 3,
        probabilities: { 0: 0, 1: 0, 2: 0.1, 3: 0.8, 4: 0.1 },
      },
      cta_quality: {
        type: "score",
        score: 3,
        probabilities: { 0: 0, 1: 0, 2: 0.1, 3: 0.8, 4: 0.1 },
      },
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

test("运行时配置：默认关闭，仅支持 AI_GATEWAY_API_KEY 或 Vercel OIDC 且不暴露明文密钥", () => {
  const defaults = resolveAiRuntimeConfig({});
  assert.equal(defaults.externalReady, false);
  assert.equal(defaults.reason, "disabled");
  assert.equal(defaults.authMode, "none");
  assert.equal(defaults.dataMode, "synthetic_only");
  assert.equal(defaults.model, AI_DEFAULT_MODEL);
  assert.equal(AI_DEFAULT_MODEL, "google/gemini-decision-2");
  assert.equal(defaults.endpoint, AI_ENDPOINT);
  assert.equal(
    AI_ENDPOINT,
    "https://ai-gateway.vercel.sh/v4/ai/decision-model",
  );
  assert.equal(defaults.timeoutMs, 2500);
  assert.equal(
    defaults.dailyLimitPerWorkspace,
    AI_DEFAULT_DAILY_LIMIT_PER_WORKSPACE,
  );
  assert.equal(defaults.dailyLimitPerWorkspace, 50);
  assert.equal(defaults.cooldownMs, AI_DEFAULT_COOLDOWN_MS);
  assert.equal(defaults.cooldownMs, 2000);

  // 即使在 Vercel 环境且已配置凭据，未显式开启总开关仍默认关闭。
  const vercelDisabled = resolveAiRuntimeConfig({
    VERCEL: "1",
    EDM_AI_FREE_TIER_VERIFIED: "true",
    AI_GATEWAY_API_KEY: TEST_API_KEY,
  });
  assert.equal(vercelDisabled.reason, "disabled");
  assert.equal(vercelDisabled.externalReady, false);

  const missingAuth = resolveAiRuntimeConfig({
    EDM_AI_REMOTE_ENABLED: "true",
    EDM_AI_FREE_TIER_VERIFIED: "true",
  });
  assert.equal(missingAuth.reason, "not_configured");
  assert.equal(missingAuth.authMode, "none");
  assert.equal(missingAuth.externalReady, false);

  const deprecatedGoogleKey = resolveAiRuntimeConfig({
    EDM_AI_REMOTE_ENABLED: "true",
    EDM_AI_FREE_TIER_VERIFIED: "true",
    EDM_AI_DECISION_API_KEY: "legacy-google-key",
  });
  assert.equal(deprecatedGoogleKey.reason, "not_configured");
  assert.equal(deprecatedGoogleKey.authMode, "none");

  const noAttestation = resolveAiRuntimeConfig({
    EDM_AI_REMOTE_ENABLED: "true",
    AI_GATEWAY_API_KEY: TEST_API_KEY,
  });
  assert.equal(noAttestation.reason, "not_configured");
  assert.equal(noAttestation.authMode, "api-key");

  const apiKeyReady = resolveAiRuntimeConfig({
    ...readyEnv,
    EDM_AI_DATA_MODE: "reviewed_public",
    EDM_AI_TIMEOUT_MS: "100",
  });
  assert.equal(apiKeyReady.reason, "ready");
  assert.equal(apiKeyReady.externalReady, true);
  assert.equal(apiKeyReady.authMode, "api-key");
  assert.equal(apiKeyReady.dataMode, "reviewed_public");
  assert.equal(apiKeyReady.timeoutMs, 500);
  assert.equal(JSON.stringify(apiKeyReady).includes(TEST_API_KEY), false);

  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_TIMEOUT_MS: "99999" })
      .timeoutMs,
    10000,
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_DATA_MODE: "local_only" })
      .dataMode,
    "local_only",
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_DATA_MODE: "bogus" }).dataMode,
    "synthetic_only",
  );
  assert.equal(
    resolveAiRuntimeConfig({
      ...readyEnv,
      EDM_AI_DATA_MODE: "  REAL_ALLOWED ",
    }).dataMode,
    "real_allowed",
  );
  assert.equal(
    resolveAiRuntimeConfig({
      ...readyEnv,
      EDM_AI_DAILY_LIMIT_PER_WORKSPACE: "0",
      EDM_AI_COOLDOWN_MS: "-50",
    }).dailyLimitPerWorkspace,
    1,
  );
  assert.equal(
    resolveAiRuntimeConfig({
      ...readyEnv,
      EDM_AI_DAILY_LIMIT_PER_WORKSPACE: "5000",
      EDM_AI_COOLDOWN_MS: "999999",
    }).dailyLimitPerWorkspace,
    1000,
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_COOLDOWN_MS: "-50" })
      .cooldownMs,
    0,
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_COOLDOWN_MS: "999999" })
      .cooldownMs,
    60000,
  );
  assert.equal(
    resolveAiRuntimeConfig({
      ...readyEnv,
      EDM_AI_DAILY_LIMIT_PER_WORKSPACE: "abc",
      EDM_AI_COOLDOWN_MS: "",
    }).dailyLimitPerWorkspace,
    50,
  );
  assert.equal(
    resolveAiRuntimeConfig({ ...readyEnv, EDM_AI_COOLDOWN_MS: "abc" })
      .cooldownMs,
    2000,
  );

  // OIDC 就绪判断：VERCEL_OIDC_TOKEN / VERCEL_OIDC_TOKEN_FILE / VERCEL=1。
  for (const oidcEnv of [
    { VERCEL_OIDC_TOKEN: TEST_OIDC_TOKEN },
    { VERCEL_OIDC_TOKEN_FILE: "/tmp/oidc-token" },
    { VERCEL: "1" },
  ]) {
    const resolved = resolveAiRuntimeConfig({
      EDM_AI_REMOTE_ENABLED: "true",
      EDM_AI_FREE_TIER_VERIFIED: "true",
      ...oidcEnv,
    });
    assert.equal(resolved.reason, "ready");
    assert.equal(resolved.externalReady, true);
    assert.equal(resolved.authMode, "oidc");
    assert.equal(JSON.stringify(resolved).includes(TEST_OIDC_TOKEN), false);
  }

  // 同时存在 API Key 与 OIDC 时优先使用 API Key。
  const bothAuth = resolveAiRuntimeConfig({
    ...readyEnv,
    VERCEL_OIDC_TOKEN: TEST_OIDC_TOKEN,
    VERCEL: "1",
  });
  assert.equal(bothAuth.authMode, "api-key");
});

test("外发策略：默认仅允许合成样本或经审核公开模板，仅 real_allowed 允许真实文案", () => {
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
  assert.equal(externalCallPolicy("real", "real_allowed"), "allowed");
  assert.equal(externalCallPolicy("starter", "real_allowed"), "allowed");
  assert.equal(externalCallPolicy("synthetic", "real_allowed"), "allowed");
});

test("real_allowed 模式：成功与 partial 返回 scope=real，失败/禁用/跳过保持 scope=local", async () => {
  const realEnv = { ...readyEnv, EDM_AI_DATA_MODE: "real_allowed" };

  const ok = mockFetch(fullResponse());
  const okResult = await requestDecisionReview({
    subject: "新品上新 {{name}}",
    body: "联系 real@customer.example 领取优惠",
    category: "营销推广",
    sampleKind: "real",
    fetchImpl: ok.fetchImpl,
    env: realEnv,
  });
  assert.equal(ok.calls.length, 1);
  assert.equal(okResult.status, "completed");
  assert.equal(okResult.scope, "real");
  assert.equal(mapDecisionStatus(okResult.status), "completed");
  const sentBody = JSON.parse(ok.calls[0].init.body);
  assert.ok(sentBody.stateParts[0].text.includes("示例客户"));
  assert.ok(!sentBody.stateParts[0].text.includes("real@customer.example"));

  const partialFetch = mockFetch(
    fullResponse({ cta_quality: { type: "refusal" } }),
  );
  const partialResult = await requestDecisionReview({
    subject: "新品上新",
    body: "正文",
    sampleKind: "real",
    fetchImpl: partialFetch.fetchImpl,
    env: realEnv,
  });
  assert.equal(partialResult.status, "partial");
  assert.equal(partialResult.scope, "real");

  // 失败 / 429 / 禁用 / 隐私跳过均保持 scope=local。
  const rateLimited = mockFetch(fullResponse(), { status: 429 });
  const rateResult = await requestDecisionReview({
    subject: "主题",
    body: "正文",
    sampleKind: "real",
    fetchImpl: rateLimited.fetchImpl,
    env: realEnv,
  });
  assert.equal(rateResult.status, "quota_exhausted");
  assert.equal(rateResult.scope, "local");

  const failed = mockFetch(fullResponse(), { status: 500 });
  const failedResult = await requestDecisionReview({
    subject: "主题",
    body: "正文",
    sampleKind: "real",
    fetchImpl: failed.fetchImpl,
    env: realEnv,
  });
  assert.equal(failedResult.status, "error");
  assert.equal(failedResult.scope, "local");

  const skipped = await requestDecisionReview({
    subject: "主题",
    body: "正文",
    sampleKind: "real",
    fetchImpl: mockFetch(fullResponse()).fetchImpl,
    env: { ...readyEnv, EDM_AI_DATA_MODE: "synthetic_only" },
  });
  assert.equal(skipped.status, "privacy_skipped");
  assert.equal(skipped.scope, "local");
});

test("reserveAndRequestDecisionReview：按门控决定是否预留，失败或拒绝一律 fail-closed", async () => {
  const realEnv = {
    ...readyEnv,
    EDM_AI_DATA_MODE: "real_allowed",
    EDM_AI_DAILY_LIMIT_PER_WORKSPACE: "12",
    EDM_AI_COOLDOWN_MS: "3500",
  };

  // 禁用 / 未配置 / 隐私跳过时不调用配额 RPC，也不调用 Gateway。
  for (const scenario of [
    { env: {}, expected: "disabled" },
    {
      env: { EDM_AI_REMOTE_ENABLED: "true", EDM_AI_FREE_TIER_VERIFIED: "true" },
      expected: "not_configured",
    },
    { env: readyEnv, expected: "privacy_skipped" },
  ]) {
    let reserveCalls = 0;
    const mocked = mockFetch(fullResponse());
    const result = await reserveAndRequestDecisionReview({
      subject: "主题",
      body: "正文",
      sampleKind: "real",
      env: scenario.env,
      fetchImpl: mocked.fetchImpl,
      reserveQuota: async () => {
        reserveCalls += 1;
        return { data: { allowed: true }, error: null };
      },
    });
    assert.equal(result.status, scenario.expected);
    assert.equal(result.scope, "local");
    assert.equal(reserveCalls, 0);
    assert.equal(mocked.calls.length, 0);
  }

  // daily_limit / cooldown 拒绝 -> quota_exhausted 且不外发。
  for (const reason of ["daily_limit", "cooldown"]) {
    const mocked = mockFetch(fullResponse());
    const result = await reserveAndRequestDecisionReview({
      subject: "主题",
      body: "正文",
      sampleKind: "real",
      env: realEnv,
      fetchImpl: mocked.fetchImpl,
      reserveQuota: async () => ({
        data: { allowed: false, reason },
        error: null,
      }),
    });
    assert.equal(result.status, "quota_exhausted");
    assert.equal(result.scope, "local");
    assert.equal(mapDecisionStatus(result.status), "quota_exhausted");
    assert.equal(mocked.calls.length, 0);
  }

  // RPC 报错 / 抛错 / 非法返回值 -> fail-closed 返回 error（unavailable）且不外发。
  for (const reserveQuota of [
    async () => ({ data: null, error: { code: "42883" } }),
    async () => {
      throw new Error("rpc unavailable");
    },
    async () => ({ data: { unexpected: true }, error: null }),
    async () => ({ data: { allowed: false, reason: "other" }, error: null }),
  ]) {
    const mocked = mockFetch(fullResponse());
    const result = await reserveAndRequestDecisionReview({
      subject: "主题",
      body: "正文",
      sampleKind: "real",
      env: realEnv,
      fetchImpl: mocked.fetchImpl,
      reserveQuota,
    });
    assert.equal(result.status, "error");
    assert.equal(result.scope, "local");
    assert.equal(mapDecisionStatus(result.status), "unavailable");
    assert.equal(mocked.calls.length, 0);
  }

  // 预留通过时透传夹逼后的限额参数并调用 Gateway，返回 scope=real。
  let receivedParams = null;
  const ok = mockFetch(fullResponse());
  const okResult = await reserveAndRequestDecisionReview({
    subject: "主题",
    body: "正文",
    sampleKind: "real",
    env: realEnv,
    fetchImpl: ok.fetchImpl,
    reserveQuota: async (params) => {
      receivedParams = params;
      return { data: { allowed: true, reason: null }, error: null };
    },
  });
  assert.deepEqual(receivedParams, { dailyLimit: 12, cooldownMs: 3500 });
  assert.equal(ok.calls.length, 1);
  assert.equal(okResult.status, "completed");
  assert.equal(okResult.scope, "real");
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

test("默认关闭、缺鉴权、OIDC 获取失败或隐私策略不允许时不产生外部请求", async () => {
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

  const oidcEmptyFetch = mockFetch(fullResponse());
  const oidcEmpty = await requestDecisionReview({
    subject: "Hello",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: oidcEmptyFetch.fetchImpl,
    env: {
      EDM_AI_REMOTE_ENABLED: "true",
      EDM_AI_FREE_TIER_VERIFIED: "true",
      VERCEL: "1",
    },
    getOidcToken: async () => "   ",
  });
  assert.equal(oidcEmptyFetch.calls.length, 0);
  assert.equal(oidcEmpty.status, "not_configured");

  const oidcThrowFetch = mockFetch(fullResponse());
  const oidcThrow = await requestDecisionReview({
    subject: "Hello",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: oidcThrowFetch.fetchImpl,
    env: {
      EDM_AI_REMOTE_ENABLED: "true",
      EDM_AI_FREE_TIER_VERIFIED: "true",
      VERCEL: "1",
    },
    getOidcToken: async () => {
      throw new Error(`secret-${TEST_OIDC_TOKEN}`);
    },
  });
  assert.equal(oidcThrowFetch.calls.length, 0);
  assert.equal(oidcThrow.status, "not_configured");
  assert.equal(JSON.stringify(oidcThrow).includes(TEST_OIDC_TOKEN), false);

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

test("合成样本走 Gateway v4 API Key 契约：请求头、stateParts 与 11 题结构正确", async () => {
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
  assert.equal(init.headers["content-type"], "application/json");
  assert.equal(init.headers.Authorization, `Bearer ${TEST_API_KEY}`);
  assert.equal(
    init.headers["ai-gateway-protocol-version"],
    AI_GATEWAY_PROTOCOL_VERSION,
  );
  assert.equal(
    init.headers["ai-decision-model-specification-version"],
    AI_DECISION_SPEC_VERSION,
  );
  assert.equal(init.headers["ai-model-id"], AI_DEFAULT_MODEL);
  assert.equal(init.headers["ai-gateway-auth-method"], "api-key");
  assert.equal(init.headers["x-goog-api-key"], undefined);

  const body = JSON.parse(init.body);
  assert.equal(body.model, undefined);
  assert.equal(Array.isArray(body.stateParts), true);
  assert.equal(body.stateParts.length, 1);
  assert.equal(body.stateParts[0].type, "text");
  assert.ok(body.stateParts[0].text.includes("示例客户"));
  assert.ok(!body.stateParts[0].text.includes("real@customer.example"));

  const questionEntries = Object.entries(body.questions);
  assert.equal(questionEntries.length, 11);
  assert.deepEqual(
    Object.keys(DECISION_QUESTIONS).sort(),
    Object.keys(body.questions).sort(),
  );
  assert.equal(
    questionEntries.filter(([, q]) => q.type === "boolean").length,
    6,
  );
  assert.equal(
    questionEntries.filter(([, q]) => q.type === "choice").length,
    2,
  );
  const scoreQuestions = questionEntries.filter(([, q]) => q.type === "score");
  assert.equal(scoreQuestions.length, 3);
  for (const [, spec] of scoreQuestions) {
    assert.equal(Array.isArray(spec.criteria), true);
    assert.equal(spec.criteria.length, 5);
  }
  assert.equal(JSON.stringify(result).includes(TEST_API_KEY), false);
});

test("OIDC 鉴权路径：支持 VERCEL_OIDC_TOKEN 与注入钩子，且 API Key 优先", async () => {
  const envOidc = mockFetch(fullResponse());
  const envOidcResult = await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: envOidc.fetchImpl,
    env: {
      EDM_AI_REMOTE_ENABLED: "true",
      EDM_AI_FREE_TIER_VERIFIED: "true",
      VERCEL_OIDC_TOKEN: TEST_OIDC_TOKEN,
      EDM_AI_DATA_MODE: "synthetic_only",
    },
  });
  assert.equal(envOidcResult.status, "completed");
  assert.equal(envOidc.calls.length, 1);
  assert.equal(
    envOidc.calls[0].init.headers.Authorization,
    `Bearer ${TEST_OIDC_TOKEN}`,
  );
  assert.equal(envOidc.calls[0].init.headers["ai-gateway-auth-method"], "oidc");
  assert.equal(JSON.stringify(envOidcResult).includes(TEST_OIDC_TOKEN), false);

  const hookOidc = mockFetch(fullResponse());
  const hookOidcResult = await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: hookOidc.fetchImpl,
    env: {
      EDM_AI_REMOTE_ENABLED: "true",
      EDM_AI_FREE_TIER_VERIFIED: "true",
      VERCEL: "1",
      EDM_AI_DATA_MODE: "synthetic_only",
    },
    getOidcToken: async () => TEST_OIDC_TOKEN,
  });
  assert.equal(hookOidcResult.status, "completed");
  assert.equal(hookOidc.calls.length, 1);
  assert.equal(
    hookOidc.calls[0].init.headers.Authorization,
    `Bearer ${TEST_OIDC_TOKEN}`,
  );
  assert.equal(
    hookOidc.calls[0].init.headers["ai-gateway-auth-method"],
    "oidc",
  );

  // API Key 与 OIDC 同时存在时优先使用 API Key。
  const priority = mockFetch(fullResponse());
  await requestDecisionReview({
    subject: "Hello {{name}}",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl: priority.fetchImpl,
    env: { ...readyEnv, VERCEL_OIDC_TOKEN: TEST_OIDC_TOKEN, VERCEL: "1" },
    getOidcToken: async () => "should-not-be-used",
  });
  assert.equal(
    priority.calls[0].init.headers.Authorization,
    `Bearer ${TEST_API_KEY}`,
  );
  assert.equal(
    priority.calls[0].init.headers["ai-gateway-auth-method"],
    "api-key",
  );
});

test("boolean 概率阈值：高风险需关注、中风险建议、低概率不误报、异常值记 partial", () => {
  const highRisk = parseDecisionResponse(
    fullResponse({
      misleading_subject: { type: "boolean", probability: 0.95 },
    }),
  );
  assert.equal(highRisk.valid, true);
  assert.equal(highRisk.partial, false);
  const finding = highRisk.findings.find(
    (item) => item.code === "semanticMisleadingSubject",
  );
  assert.equal(finding.severity, "review");
  assert.equal(finding.params.probability, 95);
  assert.equal(finding.params.confidence, 100);

  const mediumRisk = parseDecisionResponse(
    fullResponse({
      artificial_urgency: { type: "boolean", probability: 0.78 },
    }),
  );
  assert.equal(
    mediumRisk.findings.find(
      (item) => item.code === "semanticArtificialUrgency",
    )?.severity,
    "suggestion",
  );

  const lowRisk = parseDecisionResponse(
    fullResponse({
      misleading_subject: { type: "boolean", probability: 0.69 },
    }),
  );
  assert.equal(lowRisk.findings.length, 0);

  const outOfRange = parseDecisionResponse(
    fullResponse({
      sensitive_request: { type: "boolean", probability: 1.7 },
    }),
  );
  assert.equal(outOfRange.partial, true);
  assert.equal(
    outOfRange.findings.some(
      (item) => item.code === "semanticSensitiveRequest",
    ),
    false,
  );

  const wrongType = parseDecisionResponse(
    fullResponse({
      sensitive_request: { type: "noul", probability: 0.95 },
    }),
  );
  assert.equal(wrongType.partial, true);
  assert.equal(
    wrongType.findings.some((item) => item.code === "semanticSensitiveRequest"),
    false,
  );
});

test("choice 与 probabilities 置信度解析：误匹配告警、低置信忽略、非法值记 partial", () => {
  const mismatch = parseDecisionResponse(
    fullResponse({
      message_intent: {
        type: "choice",
        choice: "transaction",
        probabilities: {
          promotion: 0.05,
          transaction: 0.9,
          support: 0.03,
          other: 0.02,
        },
      },
    }),
  );
  assert.equal(
    mismatch.findings.find((item) => item.code === "semanticIntentMismatch")
      ?.severity,
    "review",
  );

  const suggestionMismatch = parseDecisionResponse(
    fullResponse({
      message_intent: { type: "choice", choice: "other" },
    }),
  );
  assert.equal(
    suggestionMismatch.findings.find(
      (item) => item.code === "semanticIntentMismatch",
    )?.severity,
    "suggestion",
  );

  const transactionCategory = parseDecisionResponse(
    fullResponse({
      message_intent: {
        type: "choice",
        choice: "transaction",
        probabilities: {
          promotion: 0.05,
          transaction: 0.9,
          support: 0.03,
          other: 0.02,
        },
      },
    }),
    { category: "物流通知" },
  );
  assert.equal(
    transactionCategory.findings.some(
      (item) => item.code === "semanticIntentMismatch",
    ),
    false,
  );

  const lowConfidenceChoice = parseDecisionResponse(
    fullResponse({
      message_intent: {
        type: "choice",
        choice: "transaction",
        probabilities: {
          promotion: 0.3,
          transaction: 0.55,
          support: 0.1,
          other: 0.05,
        },
      },
      tone_style: {
        type: "choice",
        choice: "urgent",
        probabilities: {
          professional: 0.2,
          friendly: 0.15,
          promotional: 0.15,
          urgent: 0.5,
        },
      },
    }),
  );
  assert.equal(lowConfidenceChoice.partial, false);
  assert.equal(lowConfidenceChoice.findings.length, 0);

  const pushyTone = parseDecisionResponse(
    fullResponse({
      tone_style: {
        type: "choice",
        choice: "urgent",
        probabilities: {
          professional: 0.1,
          friendly: 0.05,
          promotional: 0.15,
          urgent: 0.7,
        },
      },
    }),
  );
  assert.equal(
    pushyTone.findings.find((item) => item.code === "semanticTonePushy")
      ?.severity,
    "suggestion",
  );

  const invalidOption = parseDecisionResponse(
    fullResponse({
      tone_style: { type: "choice", choice: "unknown_option" },
    }),
  );
  assert.equal(invalidOption.partial, true);

  const invalidProbabilities = parseDecisionResponse(
    fullResponse({
      tone_style: {
        type: "choice",
        choice: "urgent",
        probabilities: { urgent: 1.5 },
      },
    }),
  );
  assert.equal(invalidProbabilities.partial, true);
  assert.equal(invalidProbabilities.findings.length, 0);
});

test("score 0–4 到 1–5 换算、小数保留、分散概率低分与越界处理", () => {
  // 整数边界：0->1(review), 1->2(review), 2->3(suggestion), 3->4(无), 4->5(无)。
  const integers = parseDecisionResponse(
    fullResponse({
      brand_tone: { type: "score", score: 0 },
      clarity: { type: "score", score: 1 },
      cta_quality: { type: "score", score: 2 },
    }),
  );
  assert.equal(
    integers.findings.find((item) => item.code === "semanticBrandToneLow")
      ?.params?.score,
    1,
  );
  assert.equal(
    integers.findings.find((item) => item.code === "semanticClarityLow")?.params
      ?.score,
    2,
  );
  assert.equal(
    integers.findings.find((item) => item.code === "semanticCtaFair")?.params
      ?.score,
    3,
  );
  const highIntegers = parseDecisionResponse(
    fullResponse({
      brand_tone: { type: "score", score: 3 },
      clarity: { type: "score", score: 4 },
      cta_quality: { type: "score", score: 4 },
    }),
  );
  assert.equal(highIntegers.findings.length, 0);

  // 小数换算与四舍五入档位边界：1.4->2.4(review)、1.5->2.5(suggestion)、2.4->3.4(suggestion)、2.5->3.5(无)。
  const decimalsLow = parseDecisionResponse(
    fullResponse({
      brand_tone: { type: "score", score: 1.4 },
      clarity: { type: "score", score: 1.5 },
      cta_quality: { type: "score", score: 2.4 },
    }),
  );
  const toneLow = decimalsLow.findings.find(
    (item) => item.code === "semanticBrandToneLow",
  );
  assert.equal(toneLow?.severity, "review");
  assert.equal(toneLow?.params?.score, 2.4);
  const clarityFair = decimalsLow.findings.find(
    (item) => item.code === "semanticClarityFair",
  );
  assert.equal(clarityFair?.severity, "suggestion");
  assert.equal(clarityFair?.params?.score, 2.5);
  const ctaFair = decimalsLow.findings.find(
    (item) => item.code === "semanticCtaFair",
  );
  assert.equal(ctaFair?.severity, "suggestion");
  assert.equal(ctaFair?.params?.score, 3.4);

  const decimalsHigh = parseDecisionResponse(
    fullResponse({
      brand_tone: { type: "score", score: 2.5 },
    }),
  );
  assert.equal(decimalsHigh.findings.length, 0);

  // 即使 5 档概率分散（最大单档概率 < 0.7），低分仍按期望均值触发 review。
  const dispersed = parseDecisionResponse(
    fullResponse({
      clarity: {
        type: "score",
        score: 0.65,
        probabilities: { 0: 0.45, 1: 0.45, 2: 0.1, 3: 0, 4: 0 },
      },
    }),
  );
  const dispersedFinding = dispersed.findings.find(
    (item) => item.code === "semanticClarityLow",
  );
  assert.equal(dispersedFinding?.severity, "review");
  assert.equal(dispersedFinding?.params?.score, 1.7);

  // 越界 score 计入 partial 且不产出错误告警。
  const outOfRange = parseDecisionResponse(
    fullResponse({
      brand_tone: { type: "score", score: -0.1 },
      clarity: { type: "score", score: 4.1 },
    }),
  );
  assert.equal(outOfRange.partial, true);
  assert.equal(outOfRange.findings.length, 0);
});

test("refusal、缺失问题与非法容器降级语义", async () => {
  const refusalResponse = fullResponse({
    cta_quality: { type: "refusal" },
  });
  const refusalParsed = parseDecisionResponse(refusalResponse);
  assert.equal(refusalParsed.valid, true);
  assert.equal(refusalParsed.partial, true);

  const { fetchImpl } = mockFetch(refusalResponse);
  const refusalResult = await requestDecisionReview({
    subject: "Hello",
    body: "Body",
    sampleKind: "synthetic",
    fetchImpl,
    env: readyEnv,
  });
  assert.equal(refusalResult.status, "partial");
  assert.equal(mapDecisionStatus(refusalResult.status), "completed");

  const missing = fullResponse();
  delete missing.answers.cta_quality;
  const partial = parseDecisionResponse(missing);
  assert.equal(partial.valid, true);
  assert.equal(partial.partial, true);

  assert.equal(parseDecisionResponse({ answers: {} }).valid, true);
  assert.equal(parseDecisionResponse({ answers: {} }).partial, true);
  assert.equal(parseDecisionResponse({}).valid, false);
  assert.equal(parseDecisionResponse({ answers: [] }).valid, false);
  assert.equal(parseDecisionResponse({ results: {} }).valid, false);
});

test("HTTP 429 / 401 / 402 / 5xx / 非法 JSON / 超时 / 网络错误均安全降级且不泄露凭据", async () => {
  const cases = [
    { status: 429, expected: "quota_exhausted", mapped: "quota_exhausted" },
    { status: 401, expected: "error", mapped: "unavailable" },
    { status: 402, expected: "error", mapped: "unavailable" },
    { status: 500, expected: "error", mapped: "unavailable" },
    { payload: "not-json", expected: "error", mapped: "unavailable" },
    { payload: { results: {} }, expected: "error", mapped: "unavailable" },
    { throwError: true, expected: "error", mapped: "unavailable" },
  ];
  for (const item of cases) {
    const { fetchImpl } = mockFetch(item.payload ?? fullResponse(), item);
    const result = await requestDecisionReview({
      subject: "Hello",
      body: "Body",
      sampleKind: "synthetic",
      fetchImpl,
      env: { ...readyEnv, VERCEL_OIDC_TOKEN: TEST_OIDC_TOKEN },
    });
    assert.equal(result.status, item.expected);
    assert.equal(mapDecisionStatus(result.status), item.mapped);
    const serialized = JSON.stringify(result);
    assert.equal(serialized.includes(TEST_API_KEY), false);
    assert.equal(serialized.includes(TEST_OIDC_TOKEN), false);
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

test("语义风险代码（含小数评分）对应的文案键在中英文语言包中均存在且可格式化", async () => {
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
        misleading_subject: { type: "boolean", probability: 0.95 },
        fake_transaction: { type: "boolean", probability: 0.95 },
        artificial_urgency: { type: "boolean", probability: 0.95 },
        sensitive_request: { type: "boolean", probability: 0.95 },
        inconsistent_offer: { type: "boolean", probability: 0.95 },
        unverifiable_claims: { type: "boolean", probability: 0.95 },
        message_intent: { type: "choice", choice: "transaction" },
        tone_style: { type: "choice", choice: "urgent" },
        brand_tone: { type: "score", score: 1.4 },
        clarity: { type: "score", score: 2 },
        cta_quality: { type: "score", score: 1 },
      }),
    ).findings,
    ...parseDecisionResponse(
      fullResponse({
        brand_tone: { type: "score", score: 2 },
        clarity: { type: "score", score: 1 },
        cta_quality: { type: "score", score: 2.4 },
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
    assert.doesNotThrow(() =>
      new IntlMessageFormat(zh.findings[finding.code], "zh-CN").format(
        finding.params ?? {},
      ),
    );
    assert.doesNotThrow(() =>
      new IntlMessageFormat(en.findings[finding.code], "en").format(
        finding.params ?? {},
      ),
    );
  }
  assert.equal(zh.scope.real, "当前文案（已脱敏）");
  assert.equal(en.scope.real, "Current copy (sanitized)");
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
