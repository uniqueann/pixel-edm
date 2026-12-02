import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "./database-helper.mjs";
import {
  EDM_PLAN_CATALOG,
  EDM_PLAN_ORDER,
  EDM_PLAN_PRICING,
  STARTER_TEMPLATE_COUNT,
  edmPlanCheckoutDescription,
  formatUsd,
  yearlyMonthlyEquivalentUsd,
  yearlySavingsPercent,
  yearlySavingsUsd,
} from "../src/lib/billing/edm-plan-catalog.ts";

test("EDM_PLAN_CATALOG 与数据库 edm.delivery_plan_limits 保持完全一致", async () => {
  const db = await createDatabase();
  try {
    const { rows } = await db.query(
      `select
         plan,
         max_billable_contacts,
         max_active_members,
         max_custom_templates,
         max_confirmed_campaigns_per_month,
         activity_log_retention_days,
         allows_campaign_statistics,
         daily_send_quota,
         max_rate_per_second,
         max_recipients_per_campaign
       from edm.delivery_plan_limits
       order by plan`,
    );

    const byPlan = new Map(rows.map((row) => [row.plan, row]));
    assert.deepEqual([...byPlan.keys()].sort(), [...EDM_PLAN_ORDER].sort());

    for (const planKey of EDM_PLAN_ORDER) {
      const dbRow = byPlan.get(planKey);
      const spec = EDM_PLAN_CATALOG[planKey];
      assert.ok(dbRow, `数据库缺少套餐 ${planKey}`);
      assert.equal(spec.maxBillableContacts, dbRow.max_billable_contacts);
      assert.equal(spec.maxActiveMembers, dbRow.max_active_members);
      assert.equal(spec.maxCustomTemplates, dbRow.max_custom_templates);
      assert.equal(
        spec.maxConfirmedCampaignsPerMonth,
        dbRow.max_confirmed_campaigns_per_month,
      );
      assert.equal(
        spec.activityLogRetentionDays,
        dbRow.activity_log_retention_days,
      );
      assert.equal(
        spec.allowsCampaignStatistics,
        dbRow.allows_campaign_statistics,
      );
      assert.equal(spec.dailySendQuota, dbRow.daily_send_quota);
      assert.equal(spec.maxRatePerSecond, dbRow.max_rate_per_second);
      assert.equal(
        spec.maxRecipientsPerCampaign,
        dbRow.max_recipients_per_campaign,
      );
      assert.equal(spec.allowsTeamCollaboration, spec.maxActiveMembers > 1);
    }

    const starterCount = (
      await db.query(
        "select count(*)::int as cnt from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='edm_private' and p.proname='seed_default_templates'",
      )
    ).rows[0].cnt;
    assert.equal(starterCount, 1);
    assert.equal(STARTER_TEMPLATE_COUNT, 6);
  } finally {
    await db.close();
  }
});

test("EDM_PLAN_PRICING 与年付折算及省幅计算准确", () => {
  assert.equal(EDM_PLAN_PRICING.pro.monthlyUsd, 14.9);
  assert.equal(EDM_PLAN_PRICING.pro.yearlyUsd, 149.9);
  assert.equal(EDM_PLAN_PRICING.team.monthlyUsd, 44.9);
  assert.equal(EDM_PLAN_PRICING.team.yearlyUsd, 449.9);

  assert.equal(formatUsd(0), "$0");
  assert.equal(formatUsd(14.9), "$14.90");
  assert.equal(formatUsd(149.9), "$149.90");

  assert.equal(yearlyMonthlyEquivalentUsd("pro"), 12.49);
  assert.equal(yearlyMonthlyEquivalentUsd("team"), 37.49);
  assert.equal(yearlySavingsUsd("pro"), 28.9);
  assert.equal(yearlySavingsUsd("team"), 88.9);
  assert.equal(yearlySavingsPercent("pro"), 16);
  assert.equal(yearlySavingsPercent("team"), 16);

  assert.match(edmPlanCheckoutDescription("pro", "monthly"), /5,000/);
  assert.match(edmPlanCheckoutDescription("team", "yearly"), /25,000.*20/);
});
