import type { EdmBilledPlan } from "./metadata";

export type EdmPlanKey = "free" | "pro" | "team";

export const EDM_PLAN_ORDER: readonly EdmPlanKey[] = ["free", "pro", "team"];

/** 每套工作区默认自带的预置电商模板数量（不占用自定义模板额度）。 */
export const STARTER_TEMPLATE_COUNT = 6;

export type EdmPlanSpec = {
  key: EdmPlanKey;
  /** 月付价格（美元） */
  monthlyUsd: number;
  /** 年付价格（美元） */
  yearlyUsd: number;
  /** 有效客户数上限（未归档） */
  maxBillableContacts: number;
  /** 自定义模板数量上限（null 表示不限；6 套预置模板不计入） */
  maxCustomTemplates: number | null;
  /** 每月已确认活动数量上限（null 表示不限） */
  maxConfirmedCampaignsPerMonth: number | null;
  /** 单场活动收件人上限 */
  maxRecipientsPerCampaign: number;
  /** 工作区席位上限 */
  maxActiveMembers: number;
  /** 是否开放团队协作与成员邀请 */
  allowsTeamCollaboration: boolean;
  /** 是否支持打开/点击统计 */
  allowsCampaignStatistics: boolean;
  /** 操作日志保留天数（0 表示不可查看，null 表示完整历史保留） */
  activityLogRetentionDays: number | null;
  /** 平台多租户公平与滥用防护日发信护栏（不按发信量对价） */
  dailySendQuota: number;
  /** 平台并发保护速率（封/秒） */
  maxRatePerSecond: number;
  /** 是否作为公开页推荐高亮档位 */
  recommended: boolean;
};

/** 全站唯一套餐规格与价格真源（与 edm.delivery_plan_limits、Creem/Dodo 商品价保持一致）。 */
export const EDM_PLAN_CATALOG: Record<EdmPlanKey, EdmPlanSpec> = {
  free: {
    key: "free",
    monthlyUsd: 0,
    yearlyUsd: 0,
    maxBillableContacts: 500,
    maxCustomTemplates: 3,
    maxConfirmedCampaignsPerMonth: 3,
    maxRecipientsPerCampaign: 500,
    maxActiveMembers: 1,
    allowsTeamCollaboration: false,
    allowsCampaignStatistics: false,
    activityLogRetentionDays: 0,
    dailySendQuota: 1000,
    maxRatePerSecond: 2,
    recommended: false,
  },
  pro: {
    key: "pro",
    monthlyUsd: 14.9,
    yearlyUsd: 149.9,
    maxBillableContacts: 5000,
    maxCustomTemplates: null,
    maxConfirmedCampaignsPerMonth: null,
    maxRecipientsPerCampaign: 5000,
    maxActiveMembers: 1,
    allowsTeamCollaboration: false,
    allowsCampaignStatistics: true,
    activityLogRetentionDays: 7,
    dailySendQuota: 10000,
    maxRatePerSecond: 10,
    recommended: true,
  },
  team: {
    key: "team",
    monthlyUsd: 44.9,
    yearlyUsd: 449.9,
    maxBillableContacts: 25000,
    maxCustomTemplates: null,
    maxConfirmedCampaignsPerMonth: null,
    maxRecipientsPerCampaign: 25000,
    maxActiveMembers: 20,
    allowsTeamCollaboration: true,
    allowsCampaignStatistics: true,
    activityLogRetentionDays: null,
    dailySendQuota: 25000,
    maxRatePerSecond: 20,
    recommended: false,
  },
};

/** 对外展示与结账用定价（直接由 EDM_PLAN_CATALOG 派生，杜绝价格漂移）。 */
export const EDM_PLAN_PRICING: Record<
  EdmBilledPlan,
  { monthlyUsd: number; yearlyUsd: number }
> = {
  pro: {
    monthlyUsd: EDM_PLAN_CATALOG.pro.monthlyUsd,
    yearlyUsd: EDM_PLAN_CATALOG.pro.yearlyUsd,
  },
  team: {
    monthlyUsd: EDM_PLAN_CATALOG.team.monthlyUsd,
    yearlyUsd: EDM_PLAN_CATALOG.team.yearlyUsd,
  },
};

export function formatUsd(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** 计算年付折合每月单价（美元）。 */
export function yearlyMonthlyEquivalentUsd(plan: EdmBilledPlan): number {
  return Math.round((EDM_PLAN_PRICING[plan].yearlyUsd / 12) * 100) / 100;
}

/** 计算年付相对 12 个月月付节省的金额（美元）。 */
export function yearlySavingsUsd(plan: EdmBilledPlan): number {
  const { monthlyUsd, yearlyUsd } = EDM_PLAN_PRICING[plan];
  return Math.round((monthlyUsd * 12 - yearlyUsd) * 100) / 100;
}

/** 计算年付相对月付节省百分比（整数）。 */
export function yearlySavingsPercent(plan: EdmBilledPlan): number {
  const annualAtMonthlyRate = EDM_PLAN_PRICING[plan].monthlyUsd * 12;
  if (annualAtMonthlyRate <= 0) return 0;
  return Math.round((yearlySavingsUsd(plan) / annualAtMonthlyRate) * 100);
}

export function edmPlanCheckoutDescription(
  plan: EdmBilledPlan,
  interval: "monthly" | "yearly",
) {
  const cycle = interval === "yearly" ? "年付" : "月付";
  const spec = EDM_PLAN_CATALOG[plan];
  const contacts = spec.maxBillableContacts.toLocaleString("en-US");
  if (plan === "team") {
    return `团队版（${cycle}）：最多 ${contacts} 位有效客户、${spec.maxActiveMembers} 个团队席位、完整操作日志与成员邀请；含专业版发信与打开/点击统计。`;
  }
  return `专业版（${cycle}）：最多 ${contacts} 位有效客户、不限自定义模板与活动确认、打开/点击统计与 ${spec.activityLogRetentionDays ?? 7} 日操作日志；单人使用。`;
}

export function edmPlanShortLabel(plan: EdmBilledPlan) {
  return plan === "team" ? "团队版" : "专业版";
}
