"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, CreditCard, Minus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isAppLocale } from "@/i18n/config";
import { DEFAULT_LOCALE, formatNumber } from "@/i18n/format";
import { localizeMarketingPath } from "@/lib/seo";
import {
  EDM_PLAN_CATALOG,
  EDM_PLAN_ORDER,
  STARTER_TEMPLATE_COUNT,
  formatUsd,
  yearlyMonthlyEquivalentUsd,
  yearlySavingsPercent,
  yearlySavingsUsd,
} from "@/lib/billing/edm-plan-catalog";
import { FaqList, type FaqItem } from "./faq-list";
import { useMarketingAuth } from "./marketing-auth-context";
import styles from "./marketing.module.css";

const COMPARISON_TIERS = ["free", "pro", "team"] as const;

type ComparisonTier = (typeof COMPARISON_TIERS)[number];

type ComparisonValue = {
  text: string;
  highlighted?: boolean;
};

type ComparisonRow = {
  id: string;
  label: string;
  values: Record<ComparisonTier, ComparisonValue>;
};

type ComparisonGroup = {
  id: string;
  title: string;
  rows: ComparisonRow[];
};

/** 套餐权益标记：included 用绿色对勾；limit（上限/单人/不含）用中性减号。 */
type PlanFeatureKind = "included" | "limit";

type PlanFeature = {
  text: string;
  kind: PlanFeatureKind;
  /** “不支持 …”这类否定项额外降低文字对比度，与普通上限区分。 */
  excluded?: boolean;
};

export function PricingView({ faqItems }: { faqItems: FaqItem[] }) {
  const t = useTranslations("marketing.pricing");
  const { isSignedIn } = useMarketingAuth();
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");

  const savingsPercent = yearlySavingsPercent("pro");

  const tierNames: Record<ComparisonTier, string> = {
    free: t("tiers.free.name"),
    pro: t("tiers.pro.name"),
    team: t("tiers.team.name"),
  };
  const contactsFree = formatNumber(
    EDM_PLAN_CATALOG.free.maxBillableContacts,
    locale,
  );
  const contactsPro = formatNumber(
    EDM_PLAN_CATALOG.pro.maxBillableContacts,
    locale,
  );
  const contactsTeam = formatNumber(
    EDM_PLAN_CATALOG.team.maxBillableContacts,
    locale,
  );
  const recipientsFree = formatNumber(
    EDM_PLAN_CATALOG.free.maxRecipientsPerCampaign,
    locale,
  );
  const recipientsPro = formatNumber(
    EDM_PLAN_CATALOG.pro.maxRecipientsPerCampaign,
    locale,
  );
  const recipientsTeam = formatNumber(
    EDM_PLAN_CATALOG.team.maxRecipientsPerCampaign,
    locale,
  );
  const dailyFree = formatNumber(EDM_PLAN_CATALOG.free.dailySendQuota, locale);
  const dailyPro = formatNumber(EDM_PLAN_CATALOG.pro.dailySendQuota, locale);
  const dailyTeam = formatNumber(EDM_PLAN_CATALOG.team.dailySendQuota, locale);

  // 桌面表格与移动端堆叠卡共用同一份数据，保证两处限额与高亮完全一致。
  const comparisonGroups: ComparisonGroup[] = [
    {
      id: "limits",
      title: t("comparison.groups.limits"),
      rows: [
        {
          id: "contacts",
          label: t("comparison.rows.contacts"),
          values: {
            free: {
              text: t("comparison.rows.contactsFree", { count: contactsFree }),
            },
            pro: {
              text: t("comparison.rows.contactsPro", { count: contactsPro }),
              highlighted: true,
            },
            team: {
              text: t("comparison.rows.contactsTeam", { count: contactsTeam }),
              highlighted: true,
            },
          },
        },
        {
          id: "customTemplates",
          label: t("comparison.rows.customTemplates"),
          values: {
            free: {
              text: t("comparison.rows.customTemplatesFree", {
                count: EDM_PLAN_CATALOG.free.maxCustomTemplates ?? 0,
                starter: STARTER_TEMPLATE_COUNT,
              }),
            },
            pro: { text: t("comparison.unlimited"), highlighted: true },
            team: { text: t("comparison.unlimited"), highlighted: true },
          },
        },
        {
          id: "confirmedCampaigns",
          label: t("comparison.rows.confirmedCampaigns"),
          values: {
            free: {
              text: t("comparison.rows.confirmedCampaignsFree", {
                count: EDM_PLAN_CATALOG.free.maxConfirmedCampaignsPerMonth ?? 0,
              }),
            },
            pro: { text: t("comparison.unlimited"), highlighted: true },
            team: { text: t("comparison.unlimited"), highlighted: true },
          },
        },
        {
          id: "maxRecipients",
          label: t("comparison.rows.maxRecipients"),
          values: {
            free: {
              text: t("comparison.rows.maxRecipientsFree", {
                count: recipientsFree,
              }),
            },
            pro: {
              text: t("comparison.rows.maxRecipientsPro", {
                count: recipientsPro,
              }),
            },
            team: {
              text: t("comparison.rows.maxRecipientsTeam", {
                count: recipientsTeam,
              }),
            },
          },
        },
      ],
    },
    {
      id: "collaboration",
      title: t("comparison.groups.collaboration"),
      rows: [
        {
          id: "seats",
          label: t("comparison.rows.seats"),
          values: {
            free: {
              text: t("comparison.rows.seatsFree", {
                count: EDM_PLAN_CATALOG.free.maxActiveMembers,
              }),
            },
            pro: {
              text: t("comparison.rows.seatsPro", {
                count: EDM_PLAN_CATALOG.pro.maxActiveMembers,
              }),
            },
            team: {
              text: t("comparison.rows.seatsTeam", {
                count: EDM_PLAN_CATALOG.team.maxActiveMembers,
              }),
              highlighted: true,
            },
          },
        },
        {
          id: "roles",
          label: t("comparison.rows.roles"),
          values: {
            free: { text: t("comparison.notIncluded") },
            pro: { text: t("comparison.notIncluded") },
            team: {
              text: t("comparison.rows.rolesTeam"),
              highlighted: true,
            },
          },
        },
        {
          id: "analytics",
          label: t("comparison.rows.analytics"),
          values: {
            free: { text: t("comparison.notIncluded") },
            pro: {
              text: t("comparison.rows.analyticsSupported"),
              highlighted: true,
            },
            team: {
              text: t("comparison.rows.analyticsSupported"),
              highlighted: true,
            },
          },
        },
        {
          id: "auditLogs",
          label: t("comparison.rows.auditLogs"),
          values: {
            free: { text: t("comparison.notIncluded") },
            pro: {
              text: t("comparison.rows.auditLogsPro", {
                days: EDM_PLAN_CATALOG.pro.activityLogRetentionDays ?? 7,
              }),
            },
            team: {
              text: t("comparison.rows.auditLogsTeam"),
              highlighted: true,
            },
          },
        },
      ],
    },
    {
      id: "sending",
      title: t("comparison.groups.sending"),
      rows: [
        {
          id: "espSupport",
          label: t("comparison.rows.espSupport"),
          values: {
            free: { text: t("comparison.rows.espIncluded") },
            pro: { text: t("comparison.rows.espIncluded") },
            team: { text: t("comparison.rows.espIncluded") },
          },
        },
        {
          id: "dailySafeguard",
          label: t("comparison.rows.dailySafeguard"),
          values: {
            free: {
              text: t("comparison.rows.dailySafeguardFree", {
                count: dailyFree,
              }),
            },
            pro: {
              text: t("comparison.rows.dailySafeguardPro", {
                count: dailyPro,
              }),
            },
            team: {
              text: t("comparison.rows.dailySafeguardTeam", {
                count: dailyTeam,
              }),
            },
          },
        },
      ],
    },
  ];

  return (
    <>
      <section className={styles.pricingHero}>
        <div className={styles.container}>
          <div className={styles.pricingHeroTop}>
            <div>
              <h1 className={styles.pricingTitle}>{t("title")}</h1>
              <p className={styles.pricingLead}>{t("description")}</p>
            </div>

            <div
              className={styles.intervalSwitch}
              role="group"
              aria-label={t("billingAriaLabel")}
              data-testid="billing-interval-switch"
            >
              <button
                type="button"
                className={styles.intervalButton}
                aria-pressed={interval === "monthly"}
                onClick={() => setInterval("monthly")}
              >
                {t("monthlyOption")}
              </button>
              <button
                type="button"
                className={styles.intervalButton}
                aria-pressed={interval === "yearly"}
                onClick={() => setInterval("yearly")}
              >
                <span>{t("yearlyOption")}</span>
                <span className={styles.intervalSaveBadge}>
                  {t("yearlySaveBadge", { percent: savingsPercent })}
                </span>
              </button>
            </div>
          </div>

          <div className={`${styles.plansGrid} mt-8`}>
            {EDM_PLAN_ORDER.map((planKey) => {
              const spec = EDM_PLAN_CATALOG[planKey];
              const displayPrice =
                planKey === "free" || interval === "monthly"
                  ? formatUsd(spec.monthlyUsd)
                  : formatUsd(yearlyMonthlyEquivalentUsd(planKey));

              const priceNote =
                planKey === "free"
                  ? t("freePeriodNote")
                  : interval === "yearly"
                    ? t("perYearNote", {
                        yearlyPrice: formatUsd(spec.yearlyUsd),
                        savings: formatUsd(yearlySavingsUsd(planKey)),
                      })
                    : t("monthlyPeriodNote");

              const contactsText = formatNumber(
                spec.maxBillableContacts,
                locale,
              );
              const recipientsText = formatNumber(
                spec.maxRecipientsPerCampaign,
                locale,
              );

              const features: PlanFeature[] =
                planKey === "free"
                  ? [
                      {
                        text: t("tiers.free.f1", { contacts: contactsText }),
                        kind: "limit",
                      },
                      {
                        text: t("tiers.free.f2", {
                          customTemplates: spec.maxCustomTemplates ?? 0,
                          starterTemplates: STARTER_TEMPLATE_COUNT,
                        }),
                        kind: "limit",
                      },
                      {
                        text: t("tiers.free.f3", {
                          campaigns: spec.maxConfirmedCampaignsPerMonth ?? 0,
                          recipients: recipientsText,
                        }),
                        kind: "limit",
                      },
                      { text: t("tiers.free.f4"), kind: "limit" },
                      {
                        text: t("tiers.free.f5"),
                        kind: "limit",
                        excluded: true,
                      },
                    ]
                  : planKey === "pro"
                    ? [
                        {
                          text: t("tiers.pro.f1", {
                            contacts: contactsText,
                            recipients: recipientsText,
                          }),
                          kind: "limit",
                        },
                        { text: t("tiers.pro.f2"), kind: "included" },
                        { text: t("tiers.pro.f3"), kind: "included" },
                        {
                          text: t("tiers.pro.f4", {
                            logDays: spec.activityLogRetentionDays ?? 7,
                          }),
                          kind: "included",
                        },
                        { text: t("tiers.pro.f5"), kind: "limit" },
                      ]
                    : [
                        {
                          text: t("tiers.team.f1", {
                            contacts: contactsText,
                            recipients: recipientsText,
                          }),
                          kind: "limit",
                        },
                        {
                          text: t("tiers.team.f2", {
                            seats: spec.maxActiveMembers,
                          }),
                          kind: "limit",
                        },
                        { text: t("tiers.team.f3"), kind: "included" },
                        { text: t("tiers.team.f4"), kind: "included" },
                        { text: t("tiers.team.f5"), kind: "included" },
                      ];

              const ctaHref = isSignedIn
                ? "/settings#settings-billing"
                : planKey === "free"
                  ? "/register"
                  : "/register?next=/settings";
              const ctaLabel = isSignedIn
                ? t("ctaSignedIn")
                : planKey === "free"
                  ? t("ctaFree")
                  : t("ctaPaid");

              return (
                <article
                  key={planKey}
                  data-testid={`pricing-card-${planKey}`}
                  className={
                    spec.recommended
                      ? `${styles.planCard} ${styles.planCardRecommended}`
                      : styles.planCard
                  }
                >
                  <div>
                    <div className={styles.planHead}>
                      <div className={styles.planNameLine}>
                        <h2 className={styles.planName}>
                          {t(`tiers.${planKey}.name`)}
                        </h2>
                        {spec.recommended && (
                          <Badge>{t("recommendedBadge")}</Badge>
                        )}
                      </div>
                      <p className={styles.planSummary}>
                        {t(`tiers.${planKey}.tagline`)}
                      </p>
                    </div>

                    <div className={styles.planPriceBlock}>
                      <div className={styles.planPriceRow}>
                        <strong
                          className={styles.planPriceAmount}
                          data-testid={`pricing-amount-${planKey}`}
                        >
                          {displayPrice}
                        </strong>
                        <span className={styles.planPriceSuffix}>
                          {t("perMonthSuffix")}
                        </span>
                      </div>
                      <p
                        className={styles.planPriceNote}
                        data-testid={`pricing-note-${planKey}`}
                      >
                        {priceNote}
                      </p>
                    </div>

                    <ul className={styles.planFeatureList}>
                      {features.map((item) => (
                        <li
                          key={item.text}
                          data-feature-kind={item.kind}
                          className={
                            item.excluded
                              ? styles.planFeatureExcluded
                              : item.kind === "limit"
                                ? styles.planFeatureLimit
                                : undefined
                          }
                        >
                          {item.kind === "limit" ? (
                            <Minus size={16} aria-hidden />
                          ) : (
                            <Check size={16} aria-hidden />
                          )}
                          <span>{item.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    asChild
                    variant={spec.recommended ? "default" : "outline"}
                    className="w-full"
                  >
                    <Link href={ctaHref}>{ctaLabel}</Link>
                  </Button>
                </article>
              );
            })}
          </div>

          <div className={styles.paymentBar}>
            <p className={styles.paymentTitle}>
              <span className="inline-flex items-center gap-2">
                <CreditCard size={16} aria-hidden />
                {t("paymentBar.title")}
              </span>
            </p>
            <p className={styles.paymentText}>
              <strong className="me-1 font-medium text-foreground">
                {t("paymentBar.methodsLabel")}
              </strong>
              {t("paymentBar.methodsValue")}
            </p>
            <p className={styles.paymentText}>{t("paymentBar.checkoutNote")}</p>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeaderSplit}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>{t("twoBills.title")}</h2>
              <p className={styles.sectionDescription}>
                {t("twoBills.description")}
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href={localizeMarketingPath("/compare", locale)}>
                {t("twoBills.compareLink")}
              </Link>
            </Button>
          </div>
          <div className={styles.twoBillsGrid}>
            <article className={styles.twoBillPanel}>
              <h3 className={styles.twoBillTitle}>
                {t("twoBills.softwareTitle")}
              </h3>
              <p className={styles.twoBillBody}>{t("twoBills.softwareBody")}</p>
              <p className={styles.twoBillNote}>
                {t("twoBills.softwareNote", {
                  proMonthly: formatUsd(EDM_PLAN_CATALOG.pro.monthlyUsd),
                  teamMonthly: formatUsd(EDM_PLAN_CATALOG.team.monthlyUsd),
                })}
              </p>
            </article>
            <article className={styles.twoBillPanel}>
              <h3 className={styles.twoBillTitle}>{t("twoBills.espTitle")}</h3>
              <p className={styles.twoBillBody}>{t("twoBills.espBody")}</p>
              <p className={styles.twoBillNote}>{t("twoBills.espNote")}</p>
            </article>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{t("comparison.title")}</h2>
            <p className={styles.sectionDescription}>
              {t("comparison.description")}
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.compareTable}>
              <thead>
                <tr>
                  <th scope="col">{t("comparison.featureColumn")}</th>
                  <th scope="col">{t("tiers.free.name")}</th>
                  <th scope="col">{t("tiers.pro.name")}</th>
                  <th scope="col">{t("tiers.team.name")}</th>
                </tr>
              </thead>
              <tbody>
                {comparisonGroups
                  .flatMap((group) => group.rows)
                  .map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{row.label}</th>
                      {COMPARISON_TIERS.map((tier) => (
                        <td
                          key={tier}
                          className={
                            row.values[tier].highlighted
                              ? styles.compareHighlight
                              : undefined
                          }
                        >
                          {row.values[tier].text}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* ≤640px：按能力分组的堆叠卡片，三档权益同卡呈现，避免横向表格缺列。 */}
          <div
            className={styles.compareCards}
            data-testid="pricing-comparison-cards"
          >
            {comparisonGroups.map((group) => (
              <section key={group.id} className={styles.compareGroup}>
                <h3 className={styles.compareGroupTitle}>{group.title}</h3>
                <dl className={styles.compareCardList}>
                  {group.rows.map((row) => (
                    <div key={row.id} className={styles.compareCard}>
                      <dt className={styles.compareCardTerm}>{row.label}</dt>
                      <dd className={styles.compareCardValues}>
                        {COMPARISON_TIERS.map((tier) => (
                          <div key={tier} className={styles.compareCardValue}>
                            <span className={styles.compareCardTier}>
                              {tierNames[tier]}
                            </span>
                            <span
                              className={
                                row.values[tier].highlighted
                                  ? styles.compareCardHighlight
                                  : undefined
                              }
                            >
                              {row.values[tier].text}
                            </span>
                          </div>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{t("faq.title")}</h2>
          </div>
          <FaqList items={faqItems} />
        </div>
      </section>
    </>
  );
}
