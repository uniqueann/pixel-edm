import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { createDatabase, asUser } from "./database-helper.mjs";
import { parseSendGridEvent } from "../supabase/functions/_shared/providers/sendgrid/event.ts";
import { sendGridHttpFailure } from "../supabase/functions/_shared/providers/sendgrid/adapter.ts";

const admin = "28000000-0000-0000-0000-000000000001";
const adminB = "28000000-0000-0000-0000-000000000002";
const sendgridChannelId = "28100000-0000-0000-0000-000000000001";
const sendgridChannelBId = "28100000-0000-0000-0000-000000000002";

function rpc(name, payload) {
  const encoded = JSON.stringify(payload).replaceAll("'", "''");
  return `select edm.${name}('${encoded}'::jsonb) as result`;
}

async function asServiceRole(db, sql) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return tx.query(sql);
  });
}

function credential(version, hint = "SG01") {
  return {
    key_id: "test-v1",
    nonce: Buffer.alloc(12, version).toString("base64"),
    ciphertext: Buffer.alloc(32, version).toString("base64"),
    credential_version: version,
    access_key_hint: hint,
  };
}

function sendgridPayload(workspaceId, overrides = {}) {
  return {
    workspace_id: workspaceId,
    id: sendgridChannelId,
    provider: "sendgrid",
    region: "global",
    provider_config: { api_host: "global" },
    sender_domain: "send.example.test",
    sender_address: "hello@send.example.test",
    sender_alias: "SendGrid 测试",
    reply_to_address: "",
    credential: credential(1),
    ...overrides,
  };
}

function payloadSha256(rawItem) {
  return createHash("sha256").update(JSON.stringify(rawItem)).digest("hex");
}

async function setupWorkspace(db, userId) {
  await db.exec(
    `insert into auth.users(id) values('${userId}') on conflict do nothing`,
  );
  const workspace = (
    await asUser(db, userId, "select edm.initialize_member() as id")
  ).rows[0].id;
  await db.query(
    "update edm.workspaces set mailing_address='上海市测试路 1 号', plan='pro' where id=$1",
    [workspace],
  );
  return workspace;
}

/** 将 SendGrid Event Webhook 单条事件经 parseSendGridEvent 后写入 webhook_ingest。 */
async function ingestSendGridEvent(
  db,
  { channelId, tokenDigest, rawEvent, patch = {} },
) {
  const parsed = parseSendGridEvent({
    kind: "notification",
    payload: [rawEvent],
  });
  const event = parsed[0];
  assert.ok(event, "parseSendGridEvent 应产出可 ingest 事件");
  return (
    await asServiceRole(
      db,
      rpc("webhook_ingest_delivery_event", {
        channel_id: channelId,
        token_digest: tokenDigest,
        payload_sha256: payloadSha256(rawEvent),
        ...event,
        ...patch,
      }),
    )
  ).rows[0].result;
}

test("P9-4 SendGrid 完整端到端闭环（门控、回执解锁、追踪、抑制与隔离）", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const publicBase64 = publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");
  const { publicKey: publicKey2 } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicBase64Alt = publicKey2
    .export({ type: "spki", format: "der" })
    .toString("base64");

  await db.exec(`insert into auth.users(id) values('${admin}'),('${adminB}')`);
  const workspace = await setupWorkspace(db, admin);
  const workspaceB = await setupWorkspace(db, adminB);

  // 1. 注册表默认 enabled=false：不可保存 SendGrid 通道
  await assert.rejects(
    asUser(db, admin, rpc("save_delivery_channel", sendgridPayload(workspace))),
    /暂未开放/,
  );

  await db.query(
    "update edm.delivery_providers set enabled=true where provider='sendgrid'",
  );

  await asUser(
    db,
    admin,
    rpc("save_delivery_channel", sendgridPayload(workspace)),
  );
  await asUser(
    db,
    adminB,
    rpc(
      "save_delivery_channel",
      sendgridPayload(workspaceB, { id: sendgridChannelBId }),
    ),
  );

  const digestA = "d".repeat(64);
  const digestB = "e".repeat(64);

  // 未生成令牌或未保存验签公钥时，不可发起测试发送
  const attemptId = randomUUID();
  await assert.rejects(
    asUser(
      db,
      admin,
      rpc("prepare_delivery_test", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
        attempt_id: attemptId,
        idempotency_key: randomUUID(),
        expected_version: 1,
      }),
    ),
    /请先配置 SendGrid/,
  );

  await asUser(
    db,
    admin,
    rpc("configure_delivery_webhook", {
      workspace_id: workspace,
      channel_id: sendgridChannelId,
      token_digest: digestA,
      token_hint: "dddd",
    }),
  );
  await asUser(
    db,
    adminB,
    rpc("configure_delivery_webhook", {
      workspace_id: workspaceB,
      channel_id: sendgridChannelBId,
      token_digest: digestB,
      token_hint: "eeee",
    }),
  );

  // 非法公钥在 SQL 层也被拦截；保存合法公钥后版本递增
  await assert.rejects(
    asUser(
      db,
      admin,
      rpc("save_sendgrid_webhook_public_key", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
        expected_version: 1,
        public_key: "invalid-key",
      }),
    ),
    /SendGrid Webhook 公钥格式无效/,
  );

  const afterKey = (
    await asUser(
      db,
      admin,
      rpc("save_sendgrid_webhook_public_key", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
        expected_version: 1,
        public_key: publicBase64,
      }),
    )
  ).rows[0].result;
  assert.equal(afterKey.webhook.public_key_configured, true);
  assert.equal(afterKey.region, "global");

  // sendgrid_webhook_config 仅 service_role 可调且返回公钥
  await assert.rejects(
    asUser(
      db,
      admin,
      rpc("sendgrid_webhook_config", {
        channel_id: sendgridChannelId,
        token_digest: digestA,
      }),
    ),
    /permission denied/,
  );
  const webhookCfg = (
    await asServiceRole(
      db,
      rpc("sendgrid_webhook_config", {
        channel_id: sendgridChannelId,
        token_digest: digestA,
      }),
    )
  ).rows[0].result;
  assert.equal(webhookCfg.event_webhook_public_key, publicBase64);

  // 2. 发起测试并完成发送受理，必须等待签名 delivered 回执才进入 verified
  await asUser(
    db,
    admin,
    rpc("prepare_delivery_test", {
      workspace_id: workspace,
      channel_id: sendgridChannelId,
      attempt_id: attemptId,
      idempotency_key: randomUUID(),
      expected_version: 2,
    }),
  );
  await asServiceRole(
    db,
    rpc("worker_claim_delivery_test", {
      workspace_id: workspace,
      attempt_id: attemptId,
      recipient_email: "admin@example.test",
    }),
  );
  const testMsgId = "sg-test-x-message-id";
  const testDeliveredRaw = {
    event: "delivered",
    email: "admin@example.test",
    timestamp: Math.floor(Date.now() / 1000),
    sg_message_id: `${testMsgId}.filter001.0`,
    sg_event_id: "evt-sg-test-delivered",
    edm_test: attemptId,
  };
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: testDeliveredRaw,
      })
    ).status,
    "retry",
  );

  await asServiceRole(
    db,
    rpc("worker_complete_delivery_test", {
      workspace_id: workspace,
      attempt_id: attemptId,
      status: "accepted",
      provider_request_id: testMsgId,
      provider_event_id: testMsgId,
    }),
  );
  const waitingChannel = (
    await asUser(
      db,
      admin,
      rpc("get_delivery_channel", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
      }),
    )
  ).rows[0].result;
  assert.equal(waitingChannel.status, "configured");
  assert.equal(waitingChannel.webhook.receipt_pending, true);

  // 错邮箱 / 错消息ID / 错 attempt_id 不能解锁通道
  for (const patch of [
    { recipient_email: "wrong@example.test" },
    { provider_message_id: "other-message-id" },
    { test_attempt_id: randomUUID() },
  ]) {
    assert.equal(
      (
        await ingestSendGridEvent(db, {
          channelId: sendgridChannelId,
          tokenDigest: digestA,
          rawEvent: testDeliveredRaw,
          patch,
        })
      ).status,
      "ignored",
    );
  }

  // 准备客户、模板与活动并确认“回执未完成前不能群发”
  await db.query(
    `insert into edm.contacts(workspace_id,email,name,subscription_status,created_by)
     values($1,'delivered@example.test','送达','subscribed',$2),
           ($1,'soft@example.test','软退','subscribed',$2),
           ($1,'resub@example.test','重订阅','subscribed',$2),
           ($1,'quota@example.test','额度','subscribed',$2),
           ($3,'cross@example.test','跨通道','subscribed',$4)`,
    [workspace, admin, workspaceB, adminB],
  );
  const template = (
    await db.query(
      "select id from edm.templates where workspace_id=$1 and archived_at is null order by id limit 1",
      [workspace],
    )
  ).rows[0].id;
  const campaign = (
    await asUser(
      db,
      admin,
      rpc("save_campaign", {
        workspace_id: workspace,
        name: "P9-4 SendGrid 送达",
        template_id: template,
        audience_type: "all",
        variables: {
          store_name: "测试店铺",
          sender_name: "测试发件人",
          discount: "八折",
          product: "测试商品",
          order_number: "ORDER-SG-1",
        },
      }),
    )
  ).rows[0].result;
  const preview = (
    await asUser(
      db,
      admin,
      rpc("get_campaign_preview", { workspace_id: workspace, id: campaign }),
    )
  ).rows[0].result;
  const confirmation = (
    await asUser(
      db,
      admin,
      rpc("confirm_campaign", {
        workspace_id: workspace,
        id: campaign,
        expected_campaign_version: preview.campaign.version,
        expected_template_version: preview.template.version,
      }),
    )
  ).rows[0].result;

  const startDelivery = () =>
    asUser(
      db,
      admin,
      rpc("start_campaign_delivery", {
        workspace_id: workspace,
        campaign_id: campaign,
        expected_version: confirmation.campaign_version,
        idempotency_key: randomUUID(),
        confirmation_name: "P9-4 SendGrid 送达",
      }),
    );

  await assert.rejects(startDelivery(), /验证发信通道/);

  // 收到正确签名回执后变为 verified，重复回执安全忽略
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: testDeliveredRaw,
      })
    ).status,
    "verified",
  );
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: testDeliveredRaw,
      })
    ).status,
    "ignored",
  );

  // 开启行为追踪不重置 verified 状态
  const tracked = (
    await asUser(
      db,
      admin,
      rpc("configure_delivery_tracking", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
        expected_version: 4,
        tracking_enabled: true,
        tracking_tag_name: "",
        configuration_set_name: "",
      }),
    )
  ).rows[0].result;
  assert.equal(tracked.status, "verified");
  assert.equal(tracked.tracking_enabled, true);

  // 3. enabled=false 运行时门控
  await db.query(
    "update edm.delivery_providers set enabled=false where provider='sendgrid'",
  );
  await assert.rejects(startDelivery(), /验证发信通道/);
  await db.query(
    "update edm.delivery_providers set enabled=true where provider='sendgrid'",
  );

  await startDelivery();

  const runState = async () =>
    (
      await db.query(
        "select id as run_id,version as expected_version,status from edm.campaign_delivery_runs where channel_id=$1",
        [sendgridChannelId],
      )
    ).rows[0];

  // 在途活动不能更换数据中心或公钥
  await assert.rejects(
    asUser(
      db,
      admin,
      rpc(
        "save_delivery_channel",
        sendgridPayload(workspace, {
          expected_version: 5,
          region: "eu",
          provider_config: { api_host: "eu" },
          credential: undefined,
        }),
      ),
    ),
    /进行中的活动不能更换发件身份/,
  );

  // 领取批次（4 个收件人）
  const claims = (
    await asServiceRole(db, rpc("worker_claim_delivery_batch", { limit: 10 }))
  ).rows[0].result;
  assert.equal(claims.length, 4);
  assert.equal(claims[0].channel.provider, "sendgrid");
  assert.equal(claims[0].channel.region, "global");
  assert.equal(claims[0].channel.tracking_enabled, true);

  const byEmail = Object.fromEntries(claims.map((c) => [c.recipient_email, c]));

  // 429 retry_after_seconds 退避调度
  const retried = (
    await asServiceRole(
      db,
      rpc("worker_complete_delivery_task", {
        task_id: byEmail["soft@example.test"].task_id,
        attempt_id: byEmail["soft@example.test"].attempt_id,
        lease_token: byEmail["soft@example.test"].lease_token,
        status: "failed",
        ...sendGridHttpFailure(429, "Too many requests", 120),
      }),
    )
  ).rows[0].result;
  assert.equal(retried.task_status, "pending");
  assert.ok(Date.parse(retried.next_attempt_at) - Date.now() > 110_000);

  // 其余 3 个完成受理（写入 X-Message-Id）
  for (const [email, msgId] of [
    ["delivered@example.test", "sg-msg-delivered-1"],
    ["resub@example.test", "sg-msg-resub-1"],
    ["quota@example.test", "sg-msg-quota-1"],
  ]) {
    await asServiceRole(
      db,
      rpc("worker_complete_delivery_task", {
        task_id: byEmail[email].task_id,
        attempt_id: byEmail[email].attempt_id,
        lease_token: byEmail[email].lease_token,
        status: "accepted",
        provider_request_id: msgId,
        provider_message_id: msgId,
        provider_env_id: "",
      }),
    );
  }

  // 送达 + 打开 + 点击（带 .filter 后缀匹配 X-Message-Id）
  const nowSec = Math.floor(Date.now() / 1000);
  const deliveredResult = await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: {
      event: "delivered",
      email: "delivered@example.test",
      timestamp: nowSec + 10,
      sg_message_id: "sg-msg-delivered-1.filter999.0",
      sg_event_id: "evt-sg-delivered-1",
      edm_task: byEmail["delivered@example.test"].task_id,
    },
  });
  assert.equal(deliveredResult.matched, true);
  assert.equal(deliveredResult.status, "applied");

  await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: {
      event: "open",
      email: "delivered@example.test",
      timestamp: nowSec + 20,
      sg_message_id: "sg-msg-delivered-1.filter999.0",
      sg_event_id: "evt-sg-open-1",
      edm_task: byEmail["delivered@example.test"].task_id,
    },
  });
  await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: {
      event: "click",
      email: "delivered@example.test",
      timestamp: nowSec + 30,
      sg_message_id: "sg-msg-delivered-1.filter999.0",
      sg_event_id: "evt-sg-click-1",
      edm_task: byEmail["delivered@example.test"].task_id,
    },
  });
  const deliveredTask = (
    await db.query(
      "select delivery_status,first_opened_at,first_clicked_at from edm.campaign_delivery_tasks where id=$1",
      [byEmail["delivered@example.test"].task_id],
    )
  ).rows[0];
  assert.equal(deliveredTask.delivery_status, "delivered");
  assert.ok(deliveredTask.first_opened_at);
  assert.ok(deliveredTask.first_clicked_at);

  // 跨通道隔离：channel B 的令牌/ID 与无归属事件不得错配或写入
  await assert.rejects(
    asServiceRole(
      db,
      rpc("webhook_ingest_delivery_event", {
        channel_id: sendgridChannelBId,
        token_digest: digestA,
        provider_event_id: "sg-wrong-token",
        provider_event_type: "sendgrid:delivered",
        event_type: "delivery_succeeded",
        recipient_email: "cross@example.test",
        occurred_at: new Date().toISOString(),
        payload_sha256: "1".repeat(64),
      }),
    ),
    /WEBHOOK_UNAUTHORIZED/,
  );
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: {
          event: "bounce",
          email: "delivered@example.test",
          timestamp: nowSec + 40,
          sg_message_id: "wrong-message-id",
          sg_event_id: "evt-wrong-msg",
          type: "blocked",
          reason: "550 invalid",
          edm_task: byEmail["delivered@example.test"].task_id,
        },
      })
    ).status,
    "ignored",
  );

  // 硬退信抑制 + group_resubscribe 不解除抑制
  await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: {
      event: "bounce",
      email: "resub@example.test",
      timestamp: nowSec + 50,
      sg_message_id: "sg-msg-resub-1.filter",
      sg_event_id: "evt-sg-hard-resub",
      type: "blocked",
      reason: "550 user unknown",
      edm_task: byEmail["resub@example.test"].task_id,
    },
  });
  const resubIgnored = await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: {
      event: "group_resubscribe",
      email: "resub@example.test",
      timestamp: nowSec + 55,
      sg_message_id: "sg-msg-resub-1.filter",
      sg_event_id: "evt-sg-resub-ignored",
      edm_task: byEmail["resub@example.test"].task_id,
    },
  });
  assert.equal(resubIgnored.status, "ignored");
  assert.deepEqual(
    (
      await db.query(
        "select count(*)::int n, min(reason) reason from edm.suppressions where workspace_id=$1 and email='resub@example.test'",
        [workspace],
      )
    ).rows[0],
    { n: 1, reason: "bounced" },
  );

  // Maximum credits exceeded 触发的 dropped 自动暂停活动，且不把收件人写入永久抑制
  const creditsRaw = {
    event: "dropped",
    email: "quota@example.test",
    timestamp: nowSec + 60,
    sg_message_id: "sg-msg-quota-1.filter",
    sg_event_id: "evt-sg-credits",
    reason: "Maximum credits exceeded",
    edm_task: byEmail["quota@example.test"].task_id,
  };
  await ingestSendGridEvent(db, {
    channelId: sendgridChannelId,
    tokenDigest: digestA,
    rawEvent: creditsRaw,
  });
  assert.equal((await runState()).status, "paused");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from edm.suppressions where workspace_id=$1 and email='quota@example.test'",
        [workspace],
      )
    ).rows[0].n,
    0,
  );

  // 恢复发送后重放同一个 credits 事件不会再次误暂停
  await asUser(
    db,
    admin,
    rpc("set_campaign_delivery_paused", {
      workspace_id: workspace,
      ...(await runState()),
      paused: false,
    }),
  );
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: creditsRaw,
      })
    ).duplicate,
    true,
  );
  assert.equal((await runState()).status, "sending");

  // 暂停后更换验签公钥，通道重置为 configured，未重新测试前不可恢复发送
  await asUser(
    db,
    admin,
    rpc("set_campaign_delivery_paused", {
      workspace_id: workspace,
      ...(await runState()),
      paused: true,
    }),
  );
  const currentVersion = (
    await asUser(
      db,
      admin,
      rpc("get_delivery_channel", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
      }),
    )
  ).rows[0].result.version;
  const rotatedKeyChannel = (
    await asUser(
      db,
      admin,
      rpc("save_sendgrid_webhook_public_key", {
        workspace_id: workspace,
        channel_id: sendgridChannelId,
        expected_version: currentVersion,
        public_key: publicBase64Alt,
      }),
    )
  ).rows[0].result;
  assert.equal(rotatedKeyChannel.status, "configured");
  assert.equal(
    (
      await ingestSendGridEvent(db, {
        channelId: sendgridChannelId,
        tokenDigest: digestA,
        rawEvent: testDeliveredRaw,
      })
    ).status,
    "ignored",
  );
  await assert.rejects(
    asUser(
      db,
      admin,
      rpc("set_campaign_delivery_paused", {
        workspace_id: workspace,
        ...(await runState()),
        paused: false,
      }),
    ),
    /验证发信通道/,
  );

  // 停用 Webhook 会清除保存的公钥并阻断 sendgrid_webhook_config
  await asUser(
    db,
    admin,
    rpc("revoke_delivery_webhook", {
      workspace_id: workspace,
      channel_id: sendgridChannelId,
      expected_token_version: 1,
    }),
  );
  assert.equal(
    (
      await asServiceRole(
        db,
        rpc("sendgrid_webhook_config", {
          channel_id: sendgridChannelId,
          token_digest: digestA,
        }),
      )
    ).rows[0].result,
    null,
  );
});
