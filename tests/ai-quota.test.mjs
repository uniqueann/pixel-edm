import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase, asUser } from "./database-helper.mjs";

test("AI 语义检查限流配额：权限隔离、参数夹逼、冷却、每日上限与跨日重置", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  const admin = "72000000-0000-0000-0000-000000000001";
  const editor = "72000000-0000-0000-0000-000000000002";
  const viewer = "72000000-0000-0000-0000-000000000003";
  const outsider = "72000000-0000-0000-0000-000000000004";
  const disabled = "72000000-0000-0000-0000-000000000005";
  await db.exec(
    `insert into auth.users(id) values('${admin}'),('${editor}'),('${viewer}'),('${outsider}'),('${disabled}')`,
  );
  await db.query(
    "update edm.delivery_plan_limits set max_active_members=20 where plan='free'",
  );
  const workspace = (
    await asUser(db, admin, "select edm.initialize_member() id")
  ).rows[0].id;
  const otherWorkspace = (
    await asUser(db, outsider, "select edm.initialize_member() id")
  ).rows[0].id;
  for (const uid of [editor, viewer, disabled]) {
    await asUser(db, uid, "select edm.initialize_member()");
  }
  await db.exec(`
    insert into edm.workspace_members(workspace_id,user_id,role)
    values
      ('${workspace}','${editor}','editor'),
      ('${workspace}','${viewer}','viewer'),
      ('${workspace}','${disabled}','editor');
    update edm.members set status='disabled' where user_id='${disabled}';
  `);

  const reserve = async (payload, user = admin, role = "authenticated") =>
    (
      await asUser(
        db,
        user,
        `select edm.reserve_ai_review_request('${JSON.stringify(payload).replaceAll("'", "''")}'::jsonb) result`,
        role,
      )
    ).rows[0].result;

  await t.test(
    "权限隔离：仅活跃 admin/editor 可调用，私密表启用 RLS 且拒绝直读",
    async () => {
      const base = {
        workspace_id: workspace,
        daily_limit: 50,
        cooldown_ms: 0,
      };
      await assert.rejects(reserve(base, viewer), /无权使用/);
      await assert.rejects(reserve(base, outsider), /工作区不可访问/);
      await assert.rejects(reserve(base, disabled), /工作区不可访问/);
      await assert.rejects(reserve(base, null), /需要登录/);
      await assert.rejects(reserve(base, null, "anon"), /permission denied/i);
      await assert.rejects(
        reserve(base, admin, "aigc_api"),
        /permission denied/i,
      );

      for (const role of ["authenticated", "anon", "aigc_api"]) {
        await assert.rejects(
          asUser(
            db,
            role === "anon" ? null : admin,
            "select * from edm_private.ai_usage_windows",
            role,
          ),
          /permission denied/i,
        );
      }

      const rlsInfo = (
        await db.query(`
          select c.relrowsecurity,
                 exists(
                   select 1 from pg_policies p
                   where p.schemaname = 'edm_private'
                     and p.tablename = 'ai_usage_windows'
                     and p.policyname = 'ai_usage_windows_deny_authenticated'
                 ) as has_deny_policy
          from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'edm_private' and c.relname = 'ai_usage_windows'
        `)
      ).rows[0];
      assert.equal(rlsInfo.relrowsecurity, true);
      assert.equal(rlsInfo.has_deny_policy, true);

      const editorAllowed = await reserve(base, editor);
      assert.equal(editorAllowed.allowed, true);
      assert.equal(editorAllowed.count, 1);
      assert.equal(editorAllowed.remaining, 49);
    },
  );

  await t.test(
    "参数校验与 SQL 内 clamp（daily_limit 1–1000，cooldown_ms 0–60000）",
    async () => {
      await db.query("delete from edm_private.ai_usage_windows");

      await assert.rejects(
        reserve({
          workspace_id: workspace,
          daily_limit: 5,
          extra_key: "nope",
        }),
        /不支持的配额字段/,
      );
      await assert.rejects(
        reserve({ workspace_id: "not-a-uuid" }),
        /工作区标识无效/,
      );
      await assert.rejects(
        reserve({ workspace_id: workspace, daily_limit: "5" }),
        /必须为数字/,
      );
      await assert.rejects(
        reserve({ workspace_id: workspace, cooldown_ms: "100" }),
        /必须为数字/,
      );

      const lowClamp = await reserve({
        workspace_id: workspace,
        daily_limit: 0,
        cooldown_ms: -100,
      });
      assert.equal(lowClamp.allowed, true);
      assert.equal(lowClamp.limit, 1);
      assert.equal(lowClamp.remaining, 0);

      const negClamp = await reserve({
        workspace_id: workspace,
        daily_limit: -5,
        cooldown_ms: -5,
      });
      assert.equal(negClamp.allowed, false);
      assert.equal(negClamp.reason, "daily_limit");
      assert.equal(negClamp.limit, 1);

      const highClamp = await reserve({
        workspace_id: workspace,
        daily_limit: 999999999999,
        cooldown_ms: 999999,
      });
      assert.equal(highClamp.limit, 1000);
      assert.equal(highClamp.allowed, false);
      assert.equal(highClamp.reason, "cooldown");
      assert.ok(highClamp.retry_after_ms > 0);
      assert.ok(highClamp.retry_after_ms <= 60000);
    },
  );

  await t.test(
    "冷却控制：拒绝时不增加计数且不刷新 last_request_at",
    async () => {
      await db.query("delete from edm_private.ai_usage_windows");

      const first = await reserve({
        workspace_id: workspace,
        daily_limit: 10,
        cooldown_ms: 5000,
      });
      assert.equal(first.allowed, true);
      assert.equal(first.count, 1);

      const before = (
        await db.query(
          "select request_count, last_request_at from edm_private.ai_usage_windows where workspace_id=$1",
          [workspace],
        )
      ).rows[0];

      const blocked = await reserve({
        workspace_id: workspace,
        daily_limit: 10,
        cooldown_ms: 5000,
      });
      assert.equal(blocked.allowed, false);
      assert.equal(blocked.reason, "cooldown");
      assert.equal(blocked.count, 1);
      assert.equal(blocked.remaining, 9);
      assert.ok(blocked.retry_after_ms > 0);

      const after = (
        await db.query(
          "select request_count, last_request_at from edm_private.ai_usage_windows where workspace_id=$1",
          [workspace],
        )
      ).rows[0];
      assert.equal(after.request_count, before.request_count);
      assert.equal(
        new Date(after.last_request_at).getTime(),
        new Date(before.last_request_at).getTime(),
      );

      // 回拨 last_request_at 超过冷却窗口后再次允许。
      await db.query(
        "update edm_private.ai_usage_windows set last_request_at = last_request_at - interval '6 seconds' where workspace_id=$1",
        [workspace],
      );
      const second = await reserve({
        workspace_id: workspace,
        daily_limit: 10,
        cooldown_ms: 5000,
      });
      assert.equal(second.allowed, true);
      assert.equal(second.count, 2);
      assert.equal(second.remaining, 8);
    },
  );

  await t.test(
    "每日上限与优先顺序：同时命中日上限与冷却时优先返回 daily_limit",
    async () => {
      await db.query("delete from edm_private.ai_usage_windows");

      const r1 = await reserve({
        workspace_id: workspace,
        daily_limit: 3,
        cooldown_ms: 0,
      });
      const r2 = await reserve({
        workspace_id: workspace,
        daily_limit: 3,
        cooldown_ms: 0,
      });
      const r3 = await reserve({
        workspace_id: workspace,
        daily_limit: 3,
        cooldown_ms: 0,
      });
      assert.deepEqual([r1.remaining, r2.remaining, r3.remaining], [2, 1, 0]);

      const r4 = await reserve({
        workspace_id: workspace,
        daily_limit: 3,
        cooldown_ms: 60000,
      });
      assert.equal(r4.allowed, false);
      assert.equal(r4.reason, "daily_limit");
      assert.equal(r4.count, 3);
      assert.equal(r4.remaining, 0);
    },
  );

  await t.test("跨日 UTC 窗口重置且多工作区互不干扰", async () => {
    // 将已耗尽工作区窗口回拨 1 天，确认新一日会新建窗口行并保留历史行。
    await db.query(
      "update edm_private.ai_usage_windows set window_start = window_start - interval '1 day', last_request_at = last_request_at - interval '1 day' where workspace_id=$1",
      [workspace],
    );
    const nextDay = await reserve({
      workspace_id: workspace,
      daily_limit: 3,
      cooldown_ms: 5000,
    });
    assert.equal(nextDay.allowed, true);
    assert.equal(nextDay.count, 1);
    assert.equal(nextDay.remaining, 2);

    const windowsCount = (
      await db.query(
        "select count(*)::int n from edm_private.ai_usage_windows where workspace_id=$1",
        [workspace],
      )
    ).rows[0].n;
    assert.equal(windowsCount, 2);

    // 另一工作区不受当前工作区窗口影响。
    const other = await reserve(
      { workspace_id: otherWorkspace, daily_limit: 3, cooldown_ms: 0 },
      outsider,
    );
    assert.equal(other.allowed, true);
    assert.equal(other.count, 1);
    assert.equal(other.remaining, 2);
  });
});
