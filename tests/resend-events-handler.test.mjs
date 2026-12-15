import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { asUser, createDatabase } from "./database-helper.mjs";
import { handleResendEvents } from "../supabase/functions/edm-resend-events/handler.ts";
import {
  parseCredentialKeyring,
  sealCredentialPayload,
} from "../src/features/channels/crypto-core.ts";

const maximumBodyBytes = 256 * 1024;
const entryUrl = "http://127.0.0.1:54329/functions/v1/edm-resend-events";

async function expectJson(response, status, body) {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), body);
}

function validDeps(overrides = {}) {
  return {
    getEnv: (key) =>
      key === "SUPABASE_URL"
        ? "http://127.0.0.1:54329"
        : key === "SUPABASE_SERVICE_ROLE_KEY"
          ? "service-role-test"
          : key === "EDM_CREDENTIAL_KEYRING"
            ? overrides.keyring
            : undefined,
    createAdmin: () => {
      throw new Error("校验前置条件时不应创建数据库客户端");
    },
  };
}

test("Resend 回执入口：方法、参数、体积与配置错误", async () => {
  const channelId = randomUUID();
  const url = new URL(entryUrl);
  url.searchParams.set("channel_id", channelId);
  url.searchParams.set("token", "a".repeat(32));

  await expectJson(
    await handleResendEvents(new Request(url, { method: "GET" }), validDeps()),
    405,
    { error: "请求方式无效" },
  );

  const invalidChannelUrl = new URL(entryUrl);
  invalidChannelUrl.searchParams.set("channel_id", "bad");
  invalidChannelUrl.searchParams.set("token", "a".repeat(32));
  await expectJson(
    await handleResendEvents(
      new Request(invalidChannelUrl, { method: "POST", body: "{}" }),
      validDeps(),
    ),
    400,
    { error: "回执通道无效" },
  );

  const shortTokenUrl = new URL(entryUrl);
  shortTokenUrl.searchParams.set("channel_id", channelId);
  shortTokenUrl.searchParams.set("token", "too-short");
  await expectJson(
    await handleResendEvents(
      new Request(shortTokenUrl, { method: "POST", body: "{}" }),
      validDeps(),
    ),
    400,
    { error: "回执通道无效" },
  );

  await expectJson(
    await handleResendEvents(
      new Request(url, {
        method: "POST",
        headers: { "content-length": String(maximumBodyBytes + 1) },
        body: "{}",
      }),
      validDeps(),
    ),
    413,
    { error: "回执内容过大" },
  );

  await expectJson(
    await handleResendEvents(new Request(url, { method: "POST", body: "{}" }), {
      getEnv: () => undefined,
      createAdmin: validDeps().createAdmin,
    }),
    500,
    { error: "回执服务配置不完整" },
  );

  await expectJson(
    await handleResendEvents(new Request(url, { method: "POST", body: "{}" }), {
      getEnv: (key) =>
        key === "SUPABASE_URL"
          ? "http://127.0.0.1:54329"
          : key === "SUPABASE_SERVICE_ROLE_KEY"
            ? "service-role-test"
            : undefined,
      createAdmin: () => ({
        rpc: async () => ({
          data: {
            workspace_id: randomUUID(),
            credential: {
              key_id: "test",
              nonce: "",
              ciphertext: "",
              credential_version: 1,
            },
          },
          error: null,
        }),
      }),
    }),
    500,
    { error: "回执服务配置不完整" },
  );
});

test("Resend 回执入口：验签、入库状态码与内部错误映射", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());
  const adminId = randomUUID();
  const channelId = randomUUID();
  const messageId = randomUUID();
  const recipient = "admin@example.test";
  const sender = "hello@send.example.test";
  const key = Buffer.alloc(32, 3);
  const otherKey = Buffer.alloc(32, 9);
  const signingSecret = "whsec_" + key.toString("base64");
  const keyringSource = JSON.stringify({
    active: "test",
    keys: { test: key.toString("base64") },
  });
  const wrongKeyringSource = JSON.stringify({
    active: "test",
    keys: { test: otherKey.toString("base64") },
  });

  await db.exec(
    `insert into auth.users(id) values('${adminId}');update edm.delivery_providers set enabled=true where provider='resend'`,
  );
  const workspaceId = (
    await asUser(db, adminId, "select edm.initialize_member() as id")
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
        service ? null : adminId,
        sql,
        service ? "service_role" : "authenticated",
      )
    ).rows[0].result;
  };

  const seal = (version, provider) =>
    sealCredentialPayload(
      parseCredentialKeyring(keyringSource),
      { workspaceId, channelId, credentialVersion: version, provider },
      {
        accessKeyId: provider,
        accessKeySecret:
          provider === "resend"
            ? "re_local_test_fixture_abcdef"
            : signingSecret,
      },
    );

  await rpc("save_delivery_channel", {
    id: channelId,
    provider: "resend",
    sender_address: sender,
    sender_alias: "测试店铺",
    sender_domain: "send.example.test",
    credential: seal(1, "resend"),
  });
  const token = randomBytes(32).toString("base64url");
  const tokenDigest = createHash("sha256").update(token).digest("hex");
  await rpc("configure_delivery_webhook", {
    token_digest: tokenDigest,
    token_hint: token.slice(-4),
  });
  await rpc("save_resend_signing_secret", {
    credential: seal(2, "resend-webhook"),
    expected_version: 1,
  });

  const attemptId = randomUUID();
  await rpc("prepare_delivery_test", {
    attempt_id: attemptId,
    idempotency_key: randomUUID(),
    expected_version: 2,
  });
  await rpc(
    "worker_claim_delivery_test",
    { attempt_id: attemptId, recipient_email: recipient },
    true,
  );

  // 模拟 edge function 内的 service_role 客户端：与真实 Supabase 客户端一致返回 { data, error }。
  const rpcThroughDb = async (name, args) => {
    try {
      const result = await rpc(name, args.payload, true);
      return { data: result ?? null, error: null };
    } catch (error) {
      return {
        data: null,
        error: {
          message: error instanceof Error ? error.message : String(error),
          code: error?.code,
        },
      };
    }
  };
  const makeDeps = (overrides = {}) => ({
    getEnv: (key) =>
      key === "SUPABASE_URL"
        ? "http://127.0.0.1:54329"
        : key === "SUPABASE_SERVICE_ROLE_KEY"
          ? "service-role-test"
          : key === "EDM_CREDENTIAL_KEYRING"
            ? (overrides.keyring ?? keyringSource)
            : undefined,
    createAdmin: () => ({
      rpc: overrides.rpc ?? rpcThroughDb,
    }),
  });

  function signed(type, tags, options = {}) {
    const svixId = options.id ?? "msg_" + randomUUID();
    const ts = Math.floor(Date.now() / 1000);
    const rawBody =
      options.rawBody ??
      JSON.stringify({
        type,
        created_at: new Date().toISOString(),
        data: {
          email_id: messageId,
          to: [options.to ?? recipient],
          tags,
          ...(options.extra ?? {}),
        },
      });
    const signature = createHmac("sha256", key)
      .update([svixId, ts, rawBody].join("."))
      .digest("base64");
    return { svixId, ts, rawBody, signature };
  }

  function eventRequest(event, options = {}) {
    const url = new URL(entryUrl);
    url.searchParams.set("channel_id", channelId);
    if (options.token !== null)
      url.searchParams.set("token", options.token ?? token);
    const headers = new Headers({
      "content-type": "application/json",
      "svix-id": event.svixId,
      "svix-timestamp": String(event.ts),
      "svix-signature": "v1," + event.signature,
    });
    if (options.headerToken)
      headers.set("x-edm-webhook-token", options.headerToken);
    const init = {
      method: "POST",
      headers,
      body: options.body ?? event.rawBody,
    };
    if (options.body instanceof ReadableStream) init.duplex = "half";
    return new Request(url, init);
  }

  const delivered = signed("email.delivered", { edm_test: attemptId });
  // 发送结果尚未写入：回执入库返回 retry，入口以 503 让 Resend 重投。
  await expectJson(
    await handleResendEvents(eventRequest(delivered), makeDeps()),
    503,
    { error: "等待发送结果" },
  );

  await rpc(
    "worker_complete_delivery_test",
    {
      attempt_id: attemptId,
      status: "accepted",
      provider_request_id: messageId,
      provider_event_id: messageId,
    },
    true,
  );
  await expectJson(
    await handleResendEvents(eventRequest(delivered), makeDeps()),
    200,
    { received: true, count: 1 },
  );
  assert.equal((await rpc("get_delivery_channel")).status, "verified");

  // 签名被篡改：鉴权失败 401。
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered, { body: delivered.rawBody + " " }),
      makeDeps(),
    ),
    401,
    { error: "回执鉴权失败" },
  );

  // 验签通过但报文不是合法 JSON：格式错误 400。
  const invalidJson = signed(
    "email.delivered",
    { edm_test: attemptId },
    { rawBody: "not-json" },
  );
  await expectJson(
    await handleResendEvents(eventRequest(invalidJson), makeDeps()),
    400,
    { error: "回执格式无效" },
  );

  // 非 UTF-8 报文：格式错误 400。
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered, { body: new Uint8Array([0xff, 0xfe]) }),
      makeDeps(),
    ),
    400,
    { error: "回执格式无效" },
  );

  // 未声明 Content-Length 的超限流：读取阶段返回 413。
  const oversizedStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(maximumBodyBytes + 1));
      controller.close();
    },
  });
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered, { body: oversizedStream }),
      makeDeps(),
    ),
    413,
    { error: "回执内容过大" },
  );

  // token 也可通过请求头传递。
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered, { token: null, headerToken: token }),
      makeDeps(),
    ),
    200,
    { received: true, count: 1 },
  );

  // 错误 token：通道鉴权失败 401。
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered, { token: "b".repeat(32) }),
      makeDeps(),
    ),
    401,
    { error: "回执鉴权失败" },
  );

  // 回执入库错误按语义映射：事件冲突 409、未授权 401、其余 500。
  const ingestErrorDeps = (error) =>
    makeDeps({
      rpc: (name, args) =>
        name === "webhook_ingest_delivery_event"
          ? Promise.resolve({ data: null, error })
          : rpcThroughDb(name, args),
    });
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered),
      ingestErrorDeps({
        message: "WEBHOOK_EVENT_ID_CONFLICT",
        code: "23505",
      }),
    ),
    409,
    { error: "回执事件标识冲突" },
  );
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered),
      ingestErrorDeps({ message: "WEBHOOK_UNAUTHORIZED", code: "42501" }),
    ),
    401,
    { error: "回执鉴权失败" },
  );
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered),
      ingestErrorDeps({ message: "unexpected failure", code: "XX000" }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );

  // 内部错误（密钥环不匹配导致解密失败、数据库连接异常）必须返回 500，而不是 401。
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered),
      makeDeps({ keyring: wrongKeyringSource }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );
  await expectJson(
    await handleResendEvents(
      eventRequest(delivered),
      makeDeps({
        rpc: () => Promise.reject(new TypeError("fetch failed")),
      }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );
});
