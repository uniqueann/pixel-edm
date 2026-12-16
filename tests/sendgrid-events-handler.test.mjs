import test from "node:test";
import assert from "node:assert/strict";
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
} from "node:crypto";
import { asUser, createDatabase } from "./database-helper.mjs";
import { handleSendGridEvents } from "../supabase/functions/edm-sendgrid-events/handler.ts";
import {
  parseCredentialKeyring,
  sealCredentialPayload,
} from "../src/features/channels/crypto-core.ts";

const maximumBodyBytes = 256 * 1024;
const entryUrl = "http://127.0.0.1:54329/functions/v1/edm-sendgrid-events";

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
          : undefined,
    createAdmin: () => {
      throw new Error("校验前置条件时不应创建数据库客户端");
    },
    ...overrides,
  };
}

test("SendGrid 回执入口：方法、参数、体积与配置错误", async () => {
  const channelId = randomUUID();
  const url = new URL(entryUrl);
  url.searchParams.set("channel_id", channelId);
  url.searchParams.set("token", "a".repeat(32));

  await expectJson(
    await handleSendGridEvents(
      new Request(url, { method: "GET" }),
      validDeps(),
    ),
    405,
    { error: "请求方式无效" },
  );

  const invalidChannelUrl = new URL(entryUrl);
  invalidChannelUrl.searchParams.set("channel_id", "bad");
  invalidChannelUrl.searchParams.set("token", "a".repeat(32));
  await expectJson(
    await handleSendGridEvents(
      new Request(invalidChannelUrl, { method: "POST", body: "[]" }),
      validDeps(),
    ),
    400,
    { error: "回执通道无效" },
  );

  const shortTokenUrl = new URL(entryUrl);
  shortTokenUrl.searchParams.set("channel_id", channelId);
  shortTokenUrl.searchParams.set("token", "too-short");
  await expectJson(
    await handleSendGridEvents(
      new Request(shortTokenUrl, { method: "POST", body: "[]" }),
      validDeps(),
    ),
    400,
    { error: "回执通道无效" },
  );

  await expectJson(
    await handleSendGridEvents(
      new Request(url, {
        method: "POST",
        headers: { "content-length": String(maximumBodyBytes + 1) },
        body: "[]",
      }),
      validDeps(),
    ),
    413,
    { error: "回执内容过大" },
  );

  await expectJson(
    await handleSendGridEvents(
      new Request(url, { method: "POST", body: "[]" }),
      {
        getEnv: () => undefined,
        createAdmin: validDeps().createAdmin,
      },
    ),
    500,
    { error: "回执服务配置不完整" },
  );
});

test("SendGrid 回执入口：ECDSA 验签、批过滤、重投去重与内部错误映射", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());
  const adminId = randomUUID();
  const channelId = randomUUID();
  const messageId = "XBg2anf2TqCy6WXKQFhieQ";
  const recipient = "admin@example.test";
  const sender = "hello@send.example.test";
  const key = Buffer.alloc(32, 4);
  const keyringSource = JSON.stringify({
    active: "test",
    keys: { test: key.toString("base64") },
  });

  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicBase64 = publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");

  await db.exec(
    `insert into auth.users(id) values('${adminId}');update edm.delivery_providers set enabled=true where provider='sendgrid'`,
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

  const credential = sealCredentialPayload(
    parseCredentialKeyring(keyringSource),
    { workspaceId, channelId, credentialVersion: 1, provider: "sendgrid" },
    {
      accessKeyId: "sendgrid",
      accessKeySecret: "SG.local_test_fixture_abcdef",
    },
  );
  await rpc("save_delivery_channel", {
    id: channelId,
    provider: "sendgrid",
    region: "global",
    sender_address: sender,
    sender_alias: "测试店铺",
    sender_domain: "send.example.test",
    credential,
  });

  const token = randomBytes(32).toString("base64url");
  const tokenDigest = createHash("sha256").update(token).digest("hex");
  await rpc("configure_delivery_webhook", {
    token_digest: tokenDigest,
    token_hint: token.slice(-4),
  });
  await rpc("save_sendgrid_webhook_public_key", {
    expected_version: 1,
    public_key: publicBase64,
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
    getEnv: (envKey) =>
      envKey === "SUPABASE_URL"
        ? "http://127.0.0.1:54329"
        : envKey === "SUPABASE_SERVICE_ROLE_KEY"
          ? "service-role-test"
          : undefined,
    createAdmin: () => ({
      rpc: overrides.rpc ?? rpcThroughDb,
    }),
  });

  function signPayload(eventsOrRawBody) {
    const ts = String(Math.floor(Date.now() / 1000));
    const rawBody =
      typeof eventsOrRawBody === "string"
        ? eventsOrRawBody
        : JSON.stringify(eventsOrRawBody);
    const signature = sign("sha256", Buffer.from(`${ts}${rawBody}`, "utf8"), {
      key: privateKey,
      dsaEncoding: "der",
    }).toString("base64");
    return { ts, rawBody, signature };
  }

  function eventRequest(signed, options = {}) {
    const url = new URL(entryUrl);
    url.searchParams.set("channel_id", channelId);
    if (options.token !== null)
      url.searchParams.set("token", options.token ?? token);
    const headers = new Headers({
      "content-type": "application/json",
      "x-twilio-email-event-webhook-signature":
        options.signature ?? signed.signature,
      "x-twilio-email-event-webhook-timestamp": options.ts ?? signed.ts,
    });
    if (options.headerToken)
      headers.set("x-edm-webhook-token", options.headerToken);
    const init = {
      method: "POST",
      headers,
      body: options.body ?? signed.rawBody,
    };
    if (options.body instanceof ReadableStream) init.duplex = "half";
    return new Request(url, init);
  }

  const deliveredEvent = {
    event: "delivered",
    email: recipient,
    timestamp: Math.floor(Date.now() / 1000),
    sg_message_id: `${messageId}.filter0905p1mdw1-1.0`,
    sg_event_id: "evt-sg-test-1",
    edm_test: attemptId,
  };
  const delivered = signPayload([deliveredEvent]);

  // 发送结果尚未落库：返回 503 让 SendGrid 重试
  await expectJson(
    await handleSendGridEvents(eventRequest(delivered), makeDeps()),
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

  // 同批包含 processed / 无归属外部事件 / 未知事件类型与正式测试 delivered，仅消费合法测试回执并解锁 verified
  const mixedBatch = signPayload([
    {
      event: "processed",
      email: recipient,
      timestamp: Math.floor(Date.now() / 1000),
      sg_message_id: `${messageId}.filter0905p1mdw1-1.0`,
      edm_test: attemptId,
    },
    {
      event: "delivered",
      email: "external-app@example.test",
      timestamp: Math.floor(Date.now() / 1000),
      sg_message_id: "other-app-msg",
    },
    deliveredEvent,
  ]);
  await expectJson(
    await handleSendGridEvents(eventRequest(mixedBatch), makeDeps()),
    200,
    { received: true, count: 1 },
  );
  assert.equal((await rpc("get_delivery_channel")).status, "verified");

  // 同一事件单独重新打包重投：因按单条事件哈希，必须幂等返回 200 而不触发 409 冲突
  await expectJson(
    await handleSendGridEvents(eventRequest(delivered), makeDeps()),
    200,
    { received: true, count: 1 },
  );

  // 签名被篡改：401
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered, { body: delivered.rawBody + " " }),
      makeDeps(),
    ),
    401,
    { error: "回执鉴权失败" },
  );

  // 验签通过但不是合法 JSON 数组：400
  await expectJson(
    await handleSendGridEvents(
      eventRequest(signPayload("not-json")),
      makeDeps(),
    ),
    400,
    { error: "回执格式无效" },
  );
  await expectJson(
    await handleSendGridEvents(
      eventRequest(signPayload({ event: "delivered" })),
      makeDeps(),
    ),
    400,
    { error: "回执格式无效" },
  );

  // 非 UTF-8 报文：400
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered, { body: new Uint8Array([0xff, 0xfe]) }),
      makeDeps(),
    ),
    400,
    { error: "回执格式无效" },
  );

  // 超限流：413
  const oversizedStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(maximumBodyBytes + 1));
      controller.close();
    },
  });
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered, { body: oversizedStream }),
      makeDeps(),
    ),
    413,
    { error: "回执内容过大" },
  );

  // 支持通过 x-edm-webhook-token 请求头传 token
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered, { token: null, headerToken: token }),
      makeDeps(),
    ),
    200,
    { received: true, count: 1 },
  );

  // 错误 token：401
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered, { token: "b".repeat(32) }),
      makeDeps(),
    ),
    401,
    { error: "回执鉴权失败" },
  );

  // 入库错误语义映射：409 / 401 / 500
  const ingestErrorDeps = (error) =>
    makeDeps({
      rpc: (name, args) =>
        name === "webhook_ingest_delivery_event"
          ? Promise.resolve({ data: null, error })
          : rpcThroughDb(name, args),
    });
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered),
      ingestErrorDeps({ message: "WEBHOOK_EVENT_ID_CONFLICT", code: "23505" }),
    ),
    409,
    { error: "回执事件标识冲突" },
  );
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered),
      ingestErrorDeps({ message: "WEBHOOK_UNAUTHORIZED", code: "42501" }),
    ),
    401,
    { error: "回执鉴权失败" },
  );
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered),
      ingestErrorDeps({ message: "unexpected failure", code: "XX000" }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );

  // 存储公钥异常 / RPC 网络异常：返回 500，不得误报 401
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered),
      makeDeps({
        rpc: () =>
          Promise.resolve({
            data: {
              workspace_id: workspaceId,
              event_webhook_public_key: "corrupt-key",
            },
            error: null,
          }),
      }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );
  await expectJson(
    await handleSendGridEvents(
      eventRequest(delivered),
      makeDeps({ rpc: () => Promise.reject(new TypeError("fetch failed")) }),
    ),
    500,
    { error: "回执暂时无法处理" },
  );
});
