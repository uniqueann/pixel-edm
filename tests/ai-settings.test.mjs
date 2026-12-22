import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase, asUser } from "./database-helper.mjs";
import {
  hasAiSettingsColumns,
  normalizeAiToolSettings,
} from "../src/features/ai/model.ts";

test("AI 设置降级：缺列时规范化为关闭与版本 1，并识别迁移未就绪", () => {
  const fallback = {
    ai_detection_enabled: false,
    ai_optimization_enabled: false,
    ai_settings_version: 1,
  };
  assert.deepEqual(normalizeAiToolSettings(undefined), fallback);
  assert.deepEqual(normalizeAiToolSettings({}), fallback);
  assert.equal(hasAiSettingsColumns(undefined), false);
  assert.equal(hasAiSettingsColumns({}), false);
  assert.equal(
    hasAiSettingsColumns({
      ai_detection_enabled: true,
      ai_optimization_enabled: false,
      ai_settings_version: 0,
    }),
    false,
  );

  const saved = {
    ai_detection_enabled: true,
    ai_optimization_enabled: false,
    ai_settings_version: 3,
  };
  assert.deepEqual(normalizeAiToolSettings(saved), saved);
  assert.equal(hasAiSettingsColumns(saved), true);
});

test("AI 助手设置：默认关闭、管理员可改、版本并发与权限隔离", async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());

  const admin = "71000000-0000-0000-0000-000000000001";
  const editor = "71000000-0000-0000-0000-000000000002";
  const viewer = "71000000-0000-0000-0000-000000000003";
  const outsider = "71000000-0000-0000-0000-000000000004";
  const disabled = "71000000-0000-0000-0000-000000000005";
  await db.exec(
    `insert into auth.users(id) values('${admin}'),('${editor}'),('${viewer}'),('${outsider}'),('${disabled}')`,
  );
  await db.query(
    "update edm.delivery_plan_limits set max_active_members=20 where plan='free'",
  );
  const workspace = (
    await asUser(db, admin, "select edm.initialize_member() id")
  ).rows[0].id;
  for (const uid of [editor, viewer, outsider, disabled]) {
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

  const rpc = async (payload, user = admin, role = "authenticated") =>
    (
      await asUser(
        db,
        user,
        `select edm.update_workspace_ai_settings('${JSON.stringify(payload).replaceAll("'", "''")}'::jsonb) result`,
        role,
      )
    ).rows[0].result;

  const row = async (id = workspace) =>
    (
      await db.query(
        "select ai_detection_enabled, ai_optimization_enabled, ai_settings_version from edm.workspaces where id=$1",
        [id],
      )
    ).rows[0];

  const auditCount = async () =>
    (
      await db.query(
        "select count(*)::int n from edm.activity_logs where workspace_id=$1 and action='workspace.ai_settings_updated'",
        [workspace],
      )
    ).rows[0].n;

  await t.test("新工作区两个开关默认关闭、版本为 1", async () => {
    assert.deepEqual(await row(), {
      ai_detection_enabled: false,
      ai_optimization_enabled: false,
      ai_settings_version: 1,
    });
  });

  await t.test("管理员可独立保存开关并递增版本、写入脱敏审计", async () => {
    const first = await rpc({
      workspace_id: workspace,
      ai_detection_enabled: true,
      ai_optimization_enabled: false,
      expected_version: 1,
    });
    assert.equal(first.ai_detection_enabled, true);
    assert.equal(first.ai_optimization_enabled, false);
    assert.equal(first.ai_settings_version, 2);
    assert.equal((await row()).ai_settings_version, 2);
    assert.equal(await auditCount(), 1);

    const audit = (
      await db.query(
        "select action, target_type, metadata from edm.activity_logs where workspace_id=$1 and action='workspace.ai_settings_updated' order by created_at limit 1",
        [workspace],
      )
    ).rows[0];
    assert.equal(audit.target_type, "workspace");
    assert.equal(audit.metadata.ai_detection_enabled, true);
    assert.equal(audit.metadata.ai_optimization_enabled, false);
    assert.equal(audit.metadata.ai_settings_version, 2);

    const second = await rpc({
      workspace_id: workspace,
      ai_detection_enabled: true,
      ai_optimization_enabled: true,
      expected_version: 2,
    });
    assert.equal(second.ai_optimization_enabled, true);
    assert.equal(second.ai_settings_version, 3);
  });

  await t.test("重复保存相同值不递增版本也不重复写审计", async () => {
    const before = await auditCount();
    const result = await rpc({
      workspace_id: workspace,
      ai_detection_enabled: true,
      ai_optimization_enabled: true,
      expected_version: 3,
    });
    assert.equal(result.ai_settings_version, 3);
    assert.equal(await auditCount(), before);
  });

  await t.test("旧版本保存被拒绝，防止并发覆盖", async () => {
    await assert.rejects(
      rpc({
        workspace_id: workspace,
        ai_detection_enabled: false,
        ai_optimization_enabled: true,
        expected_version: 1,
      }),
      /已被其他管理员修改/,
    );
    assert.deepEqual(await row(), {
      ai_detection_enabled: true,
      ai_optimization_enabled: true,
      ai_settings_version: 3,
    });
  });

  await t.test("Editor、Viewer、停用成员与外部工作区均无权修改", async () => {
    const payload = {
      workspace_id: workspace,
      ai_detection_enabled: false,
      ai_optimization_enabled: false,
      expected_version: 3,
    };
    await assert.rejects(rpc(payload, editor), /仅管理员/);
    await assert.rejects(rpc(payload, viewer), /仅管理员/);
    await assert.rejects(rpc(payload, disabled), /工作区不可访问/);
    await assert.rejects(rpc(payload, outsider), /工作区不可访问/);
    assert.equal((await row()).ai_settings_version, 3);
  });

  await t.test("输入字段与类型白名单校验", async () => {
    const base = {
      workspace_id: workspace,
      ai_detection_enabled: true,
      ai_optimization_enabled: true,
      expected_version: 3,
    };
    await assert.rejects(
      rpc({ ...base, extra_field: true }),
      /不支持的设置字段/,
    );
    await assert.rejects(
      rpc({ ...base, ai_detection_enabled: "yes" }),
      /布尔值/,
    );
    await assert.rejects(
      rpc({
        workspace_id: workspace,
        ai_detection_enabled: true,
        ai_optimization_enabled: true,
      }),
      /设置版本/,
    );
    await assert.rejects(rpc({ ...base, expected_version: 0 }), /设置版本/);
    await assert.rejects(
      rpc({
        ai_detection_enabled: true,
        ai_optimization_enabled: true,
        expected_version: 3,
      }),
      /工作区标识无效/,
    );
    assert.equal((await row()).ai_settings_version, 3);
  });

  await t.test(
    "普通成员不能直接 UPDATE AI 字段，但保留原有名称与地址更新权限",
    async () => {
      await db.query(
        "update edm.workspaces set mailing_address='上海市测试路 1 号' where id=$1",
        [workspace],
      );
      await assert.rejects(
        asUser(
          db,
          admin,
          `update edm.workspaces set ai_detection_enabled=false where id='${workspace}'`,
          "authenticated",
        ),
        /permission denied/i,
      );
      const updated = await asUser(
        db,
        admin,
        `update edm.workspaces set name='AI 验证邮局改名' where id='${workspace}' returning name`,
      );
      assert.equal(updated.rows[0].name, "AI 验证邮局改名");
    },
  );

  await t.test("店铺地址为空时仍可独立保存 AI 设置", async () => {
    await db.query("update edm.workspaces set mailing_address='' where id=$1", [
      workspace,
    ]);
    const result = await rpc({
      workspace_id: workspace,
      ai_detection_enabled: false,
      ai_optimization_enabled: true,
      expected_version: 3,
    });
    assert.equal(result.ai_detection_enabled, false);
    assert.equal(result.ai_settings_version, 4);
  });

  await t.test("anon 与其他业务角色无法执行设置 RPC", async () => {
    const sql = `select edm.update_workspace_ai_settings('${JSON.stringify({
      workspace_id: workspace,
      ai_detection_enabled: true,
      ai_optimization_enabled: true,
      expected_version: 4,
    })}'::jsonb)`;
    await assert.rejects(asUser(db, null, sql, "anon"), /permission denied/i);
    await assert.rejects(
      asUser(db, admin, sql, "aigc_api"),
      /permission denied/i,
    );
  });
});
