import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { Ecdsa, PrivateKey } from "starkbank-ecdsa";
import curve from "starkbank-ecdsa/ellipticcurve/curve.js";
import {
  sendSendGrid,
  classifySendGridError,
  sendGridHttpFailure,
} from "../supabase/functions/_shared/providers/sendgrid/adapter.ts";
import {
  buildSendGridMailPayload,
  resolveSendGridApiBaseUrl,
} from "../supabase/functions/_shared/providers/sendgrid/request.ts";
import {
  normalizeSendGridMessageId,
  parseSendGridEvent,
} from "../supabase/functions/_shared/providers/sendgrid/event.ts";
import { parseSendGridRetryAfter } from "../supabase/functions/_shared/providers/sendgrid/error.ts";
import {
  derToP1363,
  normalizeSendGridPublicKeyDer,
  verifySendGridWebhookSignature,
  verifySendGridWebhook,
} from "../supabase/functions/_shared/providers/sendgrid/webhook.ts";
import { renderTrackedHtmlBody } from "../supabase/functions/_shared/unsubscribe-token.ts";

const taskId = randomUUID();
const testAttemptId = randomUUID();

const baseRequest = {
  requestContext: { kind: "task", id: taskId },
  senderAddress: "hello@send.example.test",
  senderAlias: "测试邮局",
  replyToAddress: "reply@example.test",
  recipientEmail: "customer@example.test",
  subject: "测试主题",
  textBody: "纯文本内容",
  headers: {
    "List-Unsubscribe": "<https://example.test/api/unsubscribe/token>",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  },
};

test("SendGrid Mail Send 请求体、数据中心、custom_args 与追踪开关", () => {
  assert.equal(resolveSendGridApiBaseUrl("global"), "https://api.sendgrid.com");
  assert.equal(resolveSendGridApiBaseUrl("eu"), "https://api.eu.sendgrid.com");
  assert.equal(
    resolveSendGridApiBaseUrl(undefined),
    "https://api.sendgrid.com",
  );
  assert.throws(() => resolveSendGridApiBaseUrl("us"), /API_HOST_INVALID/);

  const trackedPayload = buildSendGridMailPayload({
    ...baseRequest,
    htmlBody: "<p>HTML</p>",
    trackingEnabled: true,
  });
  assert.deepEqual(trackedPayload.personalizations[0].to, [
    { email: "customer@example.test" },
  ]);
  assert.equal(trackedPayload.from.email, "hello@send.example.test");
  assert.deepEqual(trackedPayload.custom_args, { edm_task: taskId });
  assert.deepEqual(trackedPayload.tracking_settings, {
    click_tracking: { enable: true, enable_text: false },
    open_tracking: { enable: true },
    subscription_tracking: { enable: false },
  });
  assert.equal(trackedPayload.content.length, 2);

  // 未开启追踪时也必须显式关闭请求级追踪与订阅追踪，防止账号全局设置覆盖。
  const plainPayload = buildSendGridMailPayload({
    ...baseRequest,
    requestContext: { kind: "test", id: testAttemptId },
    trackingEnabled: false,
  });
  assert.deepEqual(plainPayload.custom_args, { edm_test: testAttemptId });
  assert.deepEqual(plainPayload.tracking_settings, {
    click_tracking: { enable: false, enable_text: false },
    open_tracking: { enable: false },
    subscription_tracking: { enable: false },
  });
  assert.equal(plainPayload.content.length, 1);

  assert.throws(
    () => buildSendGridMailPayload({ ...baseRequest, trackingEnabled: true }),
    /HTML_BODY_REQUIRED/,
  );
  assert.throws(
    () =>
      buildSendGridMailPayload({
        ...baseRequest,
        senderAlias: "Bad\r\nBcc:evil@example.test",
        trackingEnabled: false,
      }),
    /SENDGRID_INVALID_INPUT/,
  );
  assert.throws(
    () =>
      buildSendGridMailPayload({
        ...baseRequest,
        requestContext: { kind: "task", id: "not-a-uuid" },
        trackingEnabled: false,
      }),
    /SENDGRID_INVALID_INPUT/,
  );
});

test("SendGrid 发送适配器（注入 fetcher）：202、X-Message-Id 缺失、限额与网络未知", async () => {
  const requests = [];
  const receipt = await sendSendGrid(
    {
      requestContext: { kind: "task", id: taskId },
      credentials: {
        accessKeyId: "sendgrid",
        accessKeySecret: "SG.test_key_1234567890",
      },
      providerConfig: { api_host: "eu" },
      senderAddress: baseRequest.senderAddress,
      senderAlias: baseRequest.senderAlias,
      replyToAddress: baseRequest.replyToAddress,
      recipientEmail: baseRequest.recipientEmail,
      subject: baseRequest.subject,
      textBody: baseRequest.textBody,
      trackingEnabled: false,
      headers: baseRequest.headers,
    },
    async (url, options) => {
      requests.push({ url, options });
      return new Response(null, {
        status: 202,
        headers: { "x-message-id": "XBg2anf2TqCy6WXKQFhieQ" },
      });
    },
  );
  assert.equal(requests[0].url, "https://api.eu.sendgrid.com/v3/mail/send");
  assert.equal(requests[0].options.redirect, "error");
  assert.equal(receipt.providerMessageId, "XBg2anf2TqCy6WXKQFhieQ");

  // 202 但缺少 X-Message-Id：归类为 unknown，绝不盲目重试
  await assert.rejects(
    sendSendGrid(
      {
        requestContext: { kind: "task", id: taskId },
        credentials: {
          accessKeyId: "sendgrid",
          accessKeySecret: "SG.test_key_1234567890",
        },
        providerConfig: { api_host: "global" },
        senderAddress: baseRequest.senderAddress,
        senderAlias: baseRequest.senderAlias,
        recipientEmail: baseRequest.recipientEmail,
        subject: baseRequest.subject,
        textBody: baseRequest.textBody,
        trackingEnabled: false,
      },
      async () => new Response(null, { status: 202 }),
    ),
    (error) => {
      const classified = classifySendGridError(error);
      return (
        classified.status === "unknown" &&
        classified.error_category === "unknown" &&
        classified.error_code === "SENDGRID_RECEIPT_MISSING"
      );
    },
  );

  // 429 携带 Retry-After 或 X-RateLimit-Reset
  await assert.rejects(
    sendSendGrid(
      {
        requestContext: { kind: "task", id: taskId },
        credentials: {
          accessKeyId: "sendgrid",
          accessKeySecret: "SG.test_key_1234567890",
        },
        providerConfig: { api_host: "global" },
        senderAddress: baseRequest.senderAddress,
        senderAlias: baseRequest.senderAlias,
        recipientEmail: baseRequest.recipientEmail,
        subject: baseRequest.subject,
        textBody: baseRequest.textBody,
        trackingEnabled: false,
      },
      async () =>
        Response.json(
          { errors: [{ message: "Too many requests" }] },
          { status: 429, headers: { "retry-after": "45" } },
        ),
    ),
    (error) => {
      const classified = classifySendGridError(error);
      return (
        classified.error_category === "rate_limit" &&
        classified.error_code === "SENDGRID_RATE_LIMIT" &&
        classified.retry_after_seconds === 45
      );
    },
  );

  const nowMs = 1_700_000_000_000;
  assert.equal(
    parseSendGridRetryAfter(
      new Headers({ "x-ratelimit-reset": "1700000090" }),
      nowMs,
    ),
    90,
  );
  assert.equal(
    parseSendGridRetryAfter(new Headers({ "retry-after": "999999" }), nowMs),
    86400,
  );
});

test("SendGrid 错误分类：修复内部 Error.message、额度耗尽、发件身份与网络 unknown", () => {
  assert.equal(
    classifySendGridError(new Error("CREDENTIAL_DECRYPT_FAILED"))
      .error_category,
    "configuration",
  );
  assert.equal(
    classifySendGridError(new Error("SENDGRID_API_HOST_INVALID"))
      .error_category,
    "configuration",
  );
  assert.equal(
    classifySendGridError(new TypeError("fetch failed")).status,
    "unknown",
  );
  assert.equal(
    classifySendGridError(new DOMException("aborted", "TimeoutError")).status,
    "unknown",
  );

  assert.deepEqual(sendGridHttpFailure(401, "Maximum credits exceeded"), {
    status: "failed",
    error_category: "configuration",
    error_code: "SENDGRID_CREDITS_EXCEEDED",
  });
  assert.deepEqual(
    sendGridHttpFailure(
      403,
      "The from address does not match a verified Sender Identity",
    ),
    {
      status: "failed",
      error_category: "configuration",
      error_code: "SENDGRID_SENDER_NOT_VERIFIED",
    },
  );
  assert.equal(
    classifySendGridError({ name: "SendGridHttpError", status: 401 })
      .error_category,
    "authentication",
  );
  assert.equal(
    classifySendGridError({ name: "SendGridHttpError", status: 422 })
      .error_category,
    "configuration",
  );
  assert.equal(
    classifySendGridError({ name: "SendGridHttpError", status: 429 })
      .error_category,
    "rate_limit",
  );
  assert.equal(
    classifySendGridError({ name: "SendGridHttpError", status: 503 })
      .error_category,
    "temporary",
  );
});

test("SendGrid sg_message_id 归一化、归属隔离、退信/dropped 分级与无关事件忽略", () => {
  assert.equal(
    normalizeSendGridMessageId(
      "XBg2anf2TqCy6WXKQFhieQ.filter0905p1mdw1-4434-59E0C6FF-3.0",
    ),
    "XBg2anf2TqCy6WXKQFhieQ",
  );
  assert.equal(
    normalizeSendGridMessageId(
      "XBg2anf2TqCy6WXKQFhieQ.recvd-56b4dc885b-abc12-1-65A1B2C3-1.0",
    ),
    "XBg2anf2TqCy6WXKQFhieQ",
  );
  assert.equal(
    normalizeSendGridMessageId(
      "14c5d75ce93.dfd.64b469.filter0001.16648.5515E0B88.0",
    ),
    "14c5d75ce93.dfd.64b469",
  );
  assert.equal(
    normalizeSendGridMessageId("XBg2anf2TqCy6WXKQFhieQ"),
    "XBg2anf2TqCy6WXKQFhieQ",
  );

  const delivered = parseSendGridEvent({
    kind: "notification",
    payload: [
      {
        event: "delivered",
        email: "User@Example.test",
        timestamp: 1_700_000_000,
        sg_message_id: "XBg2anf2TqCy6WXKQFhieQ.filter0905p1mdw1-1.0",
        sg_event_id: "evt-delivered",
        edm_task: taskId,
      },
    ],
  });
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].event_type, "delivery_succeeded");
  assert.equal(delivered[0].recipient_email, "user@example.test");
  assert.equal(delivered[0].provider_message_id, "XBg2anf2TqCy6WXKQFhieQ");
  assert.equal(delivered[0].delivery_task_id, taskId);

  // processed / deferred / 未知事件类型 / 无 edm_task/edm_test 的其他应用事件均安全忽略
  const ignored = parseSendGridEvent({
    kind: "notification",
    payload: [
      {
        event: "processed",
        email: "a@b.co",
        timestamp: 1,
        sg_message_id: "x.filter",
        edm_task: taskId,
      },
      {
        event: "deferred",
        email: "a@b.co",
        timestamp: 1,
        sg_message_id: "x.filter",
        edm_task: taskId,
      },
      {
        event: "future_unknown_event",
        email: "a@b.co",
        timestamp: 1,
        sg_message_id: "x.filter",
        edm_task: taskId,
      },
      {
        event: "delivered",
        email: "other-app@b.co",
        timestamp: 1,
        sg_message_id: "other-msg",
      },
      {
        event: "delivered",
        email: "both@b.co",
        timestamp: 1,
        sg_message_id: "x",
        edm_task: taskId,
        edm_test: testAttemptId,
      },
    ],
  });
  assert.equal(ignored.length, 0);

  // 退信分级：无效地址/5.1.1 为硬退；信誉临时拦截/Mailbox Unavailable 4.2.2/expired 为软退
  const bounces = parseSendGridEvent({
    kind: "notification",
    payload: [
      {
        event: "bounce",
        email: "invalid@example.test",
        timestamp: 1_700_000_001,
        sg_message_id: "msg-1.filter",
        sg_event_id: "evt-b1",
        type: "blocked",
        reason: "550 invalid",
        edm_task: taskId,
      },
      {
        event: "bounce",
        email: "unknown511@example.test",
        timestamp: 1_700_000_002,
        sg_message_id: "msg-2.filter",
        sg_event_id: "evt-b2",
        type: "bounce",
        status: "5.1.1",
        reason: "550 5.1.1 Recipient unknown",
        bounce_classification: "Invalid Address",
        edm_task: taskId,
      },
      {
        event: "bounce",
        email: "reputation@example.test",
        timestamp: 1_700_000_003,
        sg_message_id: "msg-3.filter",
        sg_event_id: "evt-b3",
        type: "blocked",
        reason: "554 5.7.1 IP listed on RBL",
        bounce_classification: "Reputation",
        edm_task: taskId,
      },
      {
        event: "bounce",
        email: "full@example.test",
        timestamp: 1_700_000_004,
        sg_message_id: "msg-4.filter",
        sg_event_id: "evt-b4",
        type: "bounce",
        status: "4.2.2",
        reason: "452 Mailbox full",
        bounce_classification: "Mailbox Unavailable",
        edm_task: taskId,
      },
    ],
  });
  assert.deepEqual(
    bounces.map((b) => b.failure_class),
    ["hard_bounce", "hard_bounce", "soft_bounce", "soft_bounce"],
  );

  // dropped 区分 Maximum credits exceeded、Spam 与 Bounced
  const drops = parseSendGridEvent({
    kind: "notification",
    payload: [
      {
        event: "dropped",
        email: "quota@example.test",
        timestamp: 1_700_000_010,
        sg_message_id: "msg-d1",
        sg_event_id: "evt-d1",
        reason: "Maximum credits exceeded",
        edm_task: taskId,
      },
      {
        event: "dropped",
        email: "spam@example.test",
        timestamp: 1_700_000_011,
        sg_message_id: "msg-d2",
        sg_event_id: "evt-d2",
        reason: "Spam Reporting Address",
        edm_task: taskId,
      },
      {
        event: "dropped",
        email: "hard@example.test",
        timestamp: 1_700_000_012,
        sg_message_id: "msg-d3",
        sg_event_id: "evt-d3",
        reason: "Bounced Address",
        edm_task: taskId,
      },
    ],
  });
  assert.equal(drops[0].failure_class, "undetermined");
  assert.equal(drops[0].error_code, "SENDGRID_CREDITS_EXCEEDED");
  assert.equal(drops[1].failure_class, "complaint");
  assert.equal(drops[2].failure_class, "hard_bounce");

  const resubscribe = parseSendGridEvent({
    kind: "notification",
    payload: [
      {
        event: "group_resubscribe",
        email: "u@example.test",
        timestamp: 2,
        sg_message_id: "msg-r",
        sg_event_id: "evt-r",
        edm_task: taskId,
      },
    ],
  });
  assert.equal(resubscribe[0].event_type, "provider_resubscribed");
});

test("SendGrid WebCrypto ECDSA P-256 验签（PEM 与单行 Base64、DER→P1363 与 starkbank 交叉校验）", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicPem = publicKey
    .export({ type: "spki", format: "pem" })
    .toString();
  const publicBase64 = publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");

  // 连续验证 20 组随机签名以覆盖 DER r/s 31/32/33 字节填充边界
  for (let i = 0; i < 20; i += 1) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify([
      {
        event: "open",
        email: "open@example.test",
        timestamp: Number(timestamp),
        sg_message_id: `msg-open-${i}.filter`,
        sg_event_id: `evt-open-${i}`,
        edm_task: taskId,
      },
    ]);
    const signature = sign(
      "sha256",
      Buffer.from(`${timestamp}${rawBody}`, "utf8"),
      { key: privateKey, dsaEncoding: "der" },
    ).toString("base64");

    await verifySendGridWebhookSignature({
      publicKeyPem: i % 2 === 0 ? publicPem : publicBase64,
      rawBody,
      signature,
      timestamp,
      now: Date.now(),
    });
  }

  // 与 starkbank-ecdsa P-256 签名实现交叉验证
  const sbPrivate = new PrivateKey(curve.p256);
  const sbPublicPem = sbPrivate.publicKey().toPem();
  const sbTimestamp = String(Math.floor(Date.now() / 1000));
  const sbBody = JSON.stringify([
    {
      event: "delivered",
      email: "sb@example.test",
      timestamp: Number(sbTimestamp),
      sg_message_id: "msg-sb.filter",
      sg_event_id: "evt-sb",
      edm_test: testAttemptId,
    },
  ]);
  const sbSignature = Ecdsa.sign(
    `${sbTimestamp}${sbBody}`,
    sbPrivate,
  ).toBase64();
  const verified = await verifySendGridWebhook({
    requestUrl: "https://example.test/edm-sendgrid-events",
    headers: new Headers({
      "x-twilio-email-event-webhook-signature": sbSignature,
      "x-twilio-email-event-webhook-timestamp": sbTimestamp,
    }),
    rawBody: sbBody,
    providerConfig: { event_webhook_public_key: sbPublicPem },
  });
  const events = parseSendGridEvent(verified);
  assert.equal(events[0].test_attempt_id, testAttemptId);
  assert.equal(events[0].provider_message_id, "msg-sb");

  // 错误用例：篡改签名、超窗时间戳、损坏公钥与非法 DER
  await assert.rejects(
    verifySendGridWebhookSignature({
      publicKeyPem: publicBase64,
      rawBody: sbBody,
      signature: "AAAA",
      timestamp: sbTimestamp,
      now: Date.now(),
    }),
    /SIGNATURE_INVALID/,
  );
  await assert.rejects(
    verifySendGridWebhookSignature({
      publicKeyPem: publicBase64,
      rawBody: sbBody,
      signature: sbSignature,
      timestamp: sbTimestamp,
      now: Date.now() + 301_000,
    }),
    /TIMESTAMP_EXPIRED/,
  );
  assert.throws(() => normalizeSendGridPublicKeyDer(""), /KEY_MISSING/);
  assert.throws(
    () => normalizeSendGridPublicKeyDer("not!base64"),
    /KEY_INVALID/,
  );
  assert.throws(
    () =>
      derToP1363(
        new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x80, 0x02, 0x01, 0x01]),
      ),
    /SIGNATURE_INVALID/,
  );
});

test("SendGrid 退订链接禁用点击追踪", () => {
  const html = renderTrackedHtmlBody({
    body: "正文",
    workspaceName: "测试邮局",
    mailingAddress: "示例地址",
    pageUrl: "https://example.test/unsubscribe/token",
    provider: "sendgrid",
  });
  assert.match(html, /clicktracking="off"/);
  assert.doesNotMatch(html, /ses:no-track/);
});
