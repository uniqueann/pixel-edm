import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac, createHash } from "node:crypto";
import { asUser, createDatabase } from "./database-helper.mjs";
import {
  sendResend,
  resendHttpFailure,
  classifyResendError,
} from "../supabase/functions/_shared/providers/resend/adapter.ts";
import {
  parseResendEvent,
  verifyResendWebhook,
} from "../supabase/functions/_shared/providers/resend/webhook.ts";
import { unsubscribeHeaders } from "../supabase/functions/_shared/unsubscribe-token.ts";
import {
  parseCredentialKeyring,
  sealCredentialPayload,
} from "../src/features/channels/crypto-core.ts";
import { openCredentialEnvelope } from "../supabase/functions/_shared/credential-envelope.ts";

const channelId = randomUUID(),
  admin = randomUUID(),
  messageId = randomUUID();
const sender = "hello@send.example.test",
  recipient = "admin@example.test";
const key = Buffer.alloc(32, 3),
  signingSecret = "whsec_" + key.toString("base64");
const keyringSource = JSON.stringify({
  active: "test",
  keys: { test: key.toString("base64") },
});
function seal(workspaceId, version, provider) {
  return sealCredentialPayload(
    parseCredentialKeyring(keyringSource),
    { workspaceId, channelId, credentialVersion: version, provider },
    {
      accessKeyId: provider,
      accessKeySecret:
        provider === "resend" ? "re_local_test_fixture_abcdef" : signingSecret,
    },
  );
}

test("Resend 单收件人发送、幂等重试、退订与错误分类", async () => {
  const id = randomUUID(),
    requests = [];
  const headers = unsubscribeHeaders("https://example.test/u/test");
  const input = {
    requestContext: { kind: "task", id },
    senderAddress: sender,
    senderAlias: "测试商店",
    subject: "测试",
    recipientEmail: recipient,
    textBody: "正文",
    trackingEnabled: false,
    credentials: { accessKeySecret: "re_test" },
    headers,
    replyToAddress: sender,
  };
  const fetcher = async (url, options) => {
    requests.push({ url, options });
    return Response.json({ id: messageId });
  };
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await sendResend(input, fetcher)).providerMessageId,
      messageId,
    );
  assert.equal(requests[0].url, "https://api.resend.com/emails");
  const { options } = requests[0];
  assert.equal(options.headers["Idempotency-Key"], "edm/task/" + id);
  assert.equal(requests[1].options.body, options.body);
  const body = JSON.parse(options.body);
  assert.deepEqual(body.to, [recipient]);
  assert.equal(body.reply_to, sender);
  assert.deepEqual(body.headers, headers);
  assert.deepEqual(body.tags, [{ name: "edm_task", value: id }]);
  assert.equal(body.html, undefined);
  await assert.rejects(
    sendResend({ ...input, senderAlias: "x\r\nCC:y" }, fetcher),
  );
  await assert.rejects(
    sendResend(input, async () => Response.json({})),
    (e) => classifyResendError(e).status === "unknown",
  );
  assert.equal(classifyResendError(new TypeError("network")).status, "unknown");
  assert.equal(
    resendHttpFailure(429, "rate_limit_exceeded", 70).retry_after_seconds,
    70,
  );
  for (const name of ["daily_quota_exceeded", "monthly_quota_exceeded"])
    assert.equal(resendHttpFailure(429, name).error_category, "configuration");
  assert.equal(
    resendHttpFailure(403, "validation_error").error_category,
    "configuration",
  );
  assert.equal(
    resendHttpFailure(403, "invalid_api_key").error_category,
    "authentication",
  );
  assert.equal(resendHttpFailure(500).error_category, "temporary");
  assert.equal(
    resendHttpFailure(409, "invalid_idempotent_request").error_category,
    "configuration",
  );
});

async function signed(type, tags, to = recipient, extra = {}) {
  const id = "msg_" + randomUUID(),
    ts = Math.floor(Date.now() / 1000);
  const rawBody = JSON.stringify({
    type,
    created_at: new Date().toISOString(),
    data: { email_id: messageId, to: [to], tags, ...extra },
  });
  const signature = createHmac("sha256", key)
    .update([id, ts, rawBody].join("."))
    .digest("base64");
  const headers = new Headers({
    "svix-id": id,
    "svix-timestamp": String(ts),
    "svix-signature": "v1," + signature,
  });
  const input = { headers, rawBody, signingSecret };
  const verified = await verifyResendWebhook(input);
  return {
    input,
    event: parseResendEvent(verified)[0],
    payload_sha256: createHash("sha256").update(rawBody).digest("hex"),
  };
}
test("原始报文验签、重放窗口、标签隔离和退信分级", async () => {
  const tags = { edm_task: randomUUID() };
  const { input } = await signed("email.delivered", tags);
  await assert.rejects(
    verifyResendWebhook({ ...input, rawBody: input.rawBody + " " }),
  );
  await assert.rejects(
    verifyResendWebhook({ ...input, now: Date.now() + 301000 }),
  );
  await assert.rejects(
    verifyResendWebhook({ ...input, signingSecret: "whsec_YWJj" }),
  );
  for (const eventType of [
    "email.sent",
    "email.delivery_delayed",
    "email.opened",
    "email.clicked",
  ])
    assert.equal((await signed(eventType, tags)).event, undefined);
  assert.equal((await signed("email.complained", {})).event, undefined);
  for (const [type, expected] of [
    ["Permanent", "hard_bounce"],
    ["Transient", "soft_bounce"],
    ["Undetermined", "undetermined"],
  ])
    assert.equal(
      (await signed("email.bounced", tags, recipient, { bounce: { type } }))
        .event.failure_class,
      expected,
    );
  assert.equal(
    (await signed("email.suppressed", tags)).event.failure_class,
    "undetermined",
  );
});

test("Resend 通道验证、发送门控、回执隔离及抑制闭环", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());
  await db.exec(
    `insert into auth.users(id) values('${admin}');update edm.delivery_providers set enabled=true where provider='resend'`,
  );
  const workspaceId = (
    await asUser(db, admin, "select edm.initialize_member() as id")
  ).rows[0].id;
  const base = { workspace_id: workspaceId, channel_id: channelId };
  const rpc = async (name, data = {}, service = false) => {
    const sql =
      "select edm." +
      name +
      "('" +
      JSON.stringify({ ...base, ...data }).replaceAll("'", "''") +
      "'::jsonb) as result";
    return (
      await asUser(
        db,
        service ? null : admin,
        sql,
        service ? "service_role" : "authenticated",
      )
    ).rows[0].result;
  };
  const worker = (name, data) => rpc(name, data, true);
  const get = () => rpc("get_delivery_channel");
  const channel = {
    id: channelId,
    provider: "resend",
    sender_address: sender,
    sender_alias: "测试店铺",
    sender_domain: "send.example.test",
    credential: seal(workspaceId, 1, "resend"),
  };
  await rpc("save_delivery_channel", channel);
  const token_digest = "a".repeat(64);
  await rpc("configure_delivery_webhook", { token_digest, token_hint: "aaaa" });
  const attempt_id = randomUUID(),
    testInput = { attempt_id, idempotency_key: randomUUID() };
  await assert.rejects(
    rpc("prepare_delivery_test", { ...testInput, expected_version: 1 }),
    /签名密钥/,
  );
  const credential = seal(workspaceId, 2, "resend-webhook");
  await rpc("save_resend_signing_secret", { credential, expected_version: 1 });
  assert.ok(!JSON.stringify(await get()).includes(credential.ciphertext));
  await assert.rejects(
    rpc("resend_webhook_secret", { token_digest }),
    /permission denied/,
  );
  assert.equal(
    await worker("resend_webhook_secret", { token_digest: "b".repeat(64) }),
    null,
  );
  const envelope = (await worker("resend_webhook_secret", { token_digest }))
    .credential;
  const context = {
    workspaceId,
    channelId,
    provider: "resend-webhook",
    credentialVersion: 2,
  };
  assert.equal(
    (await openCredentialEnvelope({ keyringSource, envelope, context }))
      .accessKeySecret,
    signingSecret,
  );
  await assert.rejects(
    openCredentialEnvelope({
      keyringSource,
      envelope,
      context: { ...context, provider: "resend" },
    }),
  );
  await rpc("prepare_delivery_test", { ...testInput, expected_version: 2 });
  await worker("worker_claim_delivery_test", {
    attempt_id,
    recipient_email: recipient,
  });
  const testMail = await signed("email.delivered", { edm_test: attempt_id });
  const ingest = ({ event, payload_sha256 }, patch = {}) =>
    worker("webhook_ingest_delivery_event", {
      ...event,
      payload_sha256,
      signing_version: 2,
      token_digest,
      ...patch,
    });
  assert.equal((await ingest(testMail)).status, "retry");
  await worker("worker_complete_delivery_test", {
    attempt_id,
    status: "accepted",
    provider_request_id: messageId,
    provider_event_id: messageId,
  });
  assert.equal((await get()).status, "configured");
  assert.equal((await get()).webhook.receipt_pending, true);
  for (const patch of [
    { recipient_email: sender },
    { provider_message_id: randomUUID() },
    { test_attempt_id: randomUUID() },
  ])
    assert.equal((await ingest(testMail, patch)).status, "ignored");
  await assert.rejects(
    ingest(testMail, { signing_version: 99 }),
    /WEBHOOK_UNAUTHORIZED/,
  );
  await db.query(
    "update edm.workspaces set mailing_address='上海测试路' where id=$1",
    [workspaceId],
  );
  await db.query(
    "insert into edm.contacts(workspace_id,email,name,subscription_status,created_by) select $1,'client'||n||'@example.test','订阅者','subscribed',$2 from generate_series(1,3) n",
    [workspaceId, admin],
  );
  const template_id = (
    await db.query(
      "select id from edm.templates where workspace_id=$1 limit 1",
      [workspaceId],
    )
  ).rows[0].id;
  const name = "Resend 测试";
  const id = await rpc("save_campaign", {
    name,
    template_id,
    audience_type: "all",
    variables: {
      store_name: "店铺",
      sender_name: "测试人",
      discount: "八折",
      product: "测试",
      order_number: "1234",
    },
  });
  const preview = await rpc("get_campaign_preview", { id });
  const confirmed = await rpc("confirm_campaign", {
    id,
    expected_campaign_version: preview.campaign.version,
    expected_template_version: preview.template.version,
  });
  const start = () =>
    rpc("start_campaign_delivery", {
      campaign_id: id,
      expected_version: confirmed.campaign_version,
      idempotency_key: randomUUID(),
      confirmation_name: name,
    });
  await assert.rejects(start(), /验证发信通道/);
  assert.equal((await ingest(testMail)).status, "verified");
  assert.equal((await ingest(testMail)).status, "ignored");
  assert.equal((await get()).status, "verified");
  await db.exec(
    "update edm.delivery_providers set enabled=false where provider='resend'",
  );
  await assert.rejects(start(), /验证发信通道/);
  await db.exec(
    "update edm.delivery_providers set enabled=true where provider='resend'",
  );
  await start();
  const runState = async () =>
    (
      await db.query(
        "select id as run_id,version as expected_version,status from edm.campaign_delivery_runs where channel_id=$1",
        [channelId],
      )
    ).rows[0];
  await db.exec(
    "update edm.delivery_providers set enabled=false where provider='resend'",
  );
  assert.deepEqual(
    await worker("worker_claim_delivery_batch", { limit: 5 }),
    [],
  );
  assert.equal((await runState()).status, "paused");
  await assert.rejects(
    rpc("set_campaign_delivery_paused", {
      ...(await runState()),
      paused: false,
    }),
    /验证发信通道/,
  );
  await db.exec(
    "update edm.delivery_providers set enabled=true where provider='resend'",
  );
  await rpc("set_campaign_delivery_paused", {
    ...(await runState()),
    paused: false,
  });
  const batch = await worker("worker_claim_delivery_batch", { limit: 5 });
  assert.equal(batch.length, 2);
  const [claim, second] = batch;
  const retried = await worker("worker_complete_delivery_task", {
    task_id: second.task_id,
    attempt_id: second.attempt_id,
    lease_token: second.lease_token,
    status: "failed",
    ...resendHttpFailure(429, "rate_limit_exceeded", 120),
  });
  assert.equal(retried.task_status, "pending");
  assert.ok(Date.parse(retried.next_attempt_at) - Date.now() > 110000);
  await db.query("update edm.delivery_channels set daily_quota=2 where id=$1", [
    channelId,
  ]);
  await db.exec(
    "update edm.campaign_delivery_attempts set provider_call_started_at=clock_timestamp()-interval '2 seconds'",
  );
  assert.deepEqual(
    await worker("worker_claim_delivery_batch", { limit: 5 }),
    [],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as total from edm.campaign_delivery_tasks where next_attempt_at>clock_timestamp() and status='pending'",
      )
    ).rows[0].total,
    2,
  );
  assert.equal(claim.channel.provider, "resend");
  const tags = { edm_task: claim.task_id };
  const hard = await signed("email.bounced", tags, claim.recipient_email, {
    bounce: { type: "Permanent" },
  });
  assert.equal((await ingest(hard)).status, "retry");
  await worker("worker_complete_delivery_task", {
    task_id: claim.task_id,
    attempt_id: claim.attempt_id,
    lease_token: claim.lease_token,
    status: "accepted",
    provider_request_id: messageId,
    provider_message_id: messageId,
  });
  for (const patch of [
    { recipient_email: recipient },
    { delivery_task_id: randomUUID() },
    { provider_message_id: randomUUID() },
  ])
    assert.equal((await ingest(hard, patch)).status, "ignored");
  await ingest(await signed("email.suppressed", tags, claim.recipient_email));
  await ingest(
    await signed("email.bounced", tags, claim.recipient_email, {
      bounce: { type: "Transient" },
    }),
  );
  const suppressed = async () =>
    (
      await db.query(
        "select reason from edm.suppressions where workspace_id=$1 order by reason",
        [workspaceId],
      )
    ).rows.map((x) => x.reason);
  assert.deepEqual(await suppressed(), []);
  await ingest(hard);
  assert.equal((await ingest(hard)).duplicate, true);
  await ingest(await signed("email.complained", tags, claim.recipient_email));
  assert.deepEqual(await suppressed(), ["bounced", "complained"]);
  const quotaEvent = await signed("email.failed", tags, claim.recipient_email, {
    failed: { reason: "reached_daily_quota" },
  });
  await ingest(quotaEvent);
  assert.equal((await runState()).status, "paused");
  await rpc("set_campaign_delivery_paused", {
    ...(await runState()),
    paused: false,
  });
  assert.equal((await ingest(quotaEvent)).duplicate, true);
  assert.equal((await runState()).status, "sending");
  await rpc("set_campaign_delivery_paused", {
    ...(await runState()),
    paused: true,
  });
  const version = (await get()).version;
  await rpc("save_resend_signing_secret", {
    credential: seal(workspaceId, version + 1, "resend-webhook"),
    expected_version: version,
  });
  assert.equal((await get()).status, "configured");
  assert.equal(
    (await ingest(testMail, { signing_version: version + 1 })).status,
    "ignored",
  );
  await assert.rejects(
    rpc("set_campaign_delivery_paused", {
      ...(await runState()),
      paused: false,
    }),
    /验证发信通道/,
  );
  await rpc("revoke_delivery_webhook", { expected_token_version: 1 });
  assert.equal(await worker("resend_webhook_secret", { token_digest }), null);
});
