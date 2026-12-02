"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, CreditCard, Minus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isAppLocale } from "@/i18n/config";
import { DEFAULT_LOCALE, formatNumber } from "@/i18n/format";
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
import styles from "./marketing.module.css";

export function PricingView({ isSignedIn }: { isSignedIn: boolean }) {
  const t = useTranslations("marketing.pricing");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");

  const savingsPercent = yearlySavingsPercent("pro");

  const faqItems: FaqItem[] = (["q1", "q2", "q3", "q4"] as const).map(
    (key) => ({
      id: key,
      question: t(`faq.items.${key}.question`),
      answer:
        key === "q2"
          ? t("faq.items.q2.answer", {
              freeDaily: formatNumber(
                EDM_PLAN_CATALOG.free.dailySendQuota,
                locale,
              ),
              proDaily: formatNumber(
                EDM_PLAN_CATALOG.pro.dailySendQuota,
                locale,
              ),
              teamDaily: formatNumber(
                EDM_PLAN_CATALOG.team.dailySendQuota,
                locale,
              ),
            })
          : key === "q3"
            ? t("faq.items.q3.answer", {
                teamSeats: EDM_PLAN_CATALOG.team.maxActiveMembers,
              })
            : t(`faq.items.${key}.answer`),
    }),
  );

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

              const features: { text: string; excluded?: boolean }[] =
                planKey === "free"
                  ? [
                      { text: t("tiers.free.f1", { contacts: contactsText }) },
                      {
                        text: t("tiers.free.f2", {
                          customTemplates: spec.maxCustomTemplates ?? 0,
                          starterTemplates: STARTER_TEMPLATE_COUNT,
                        }),
                      },
                      {
                        text: t("tiers.free.f3", {
                          campaigns: spec.maxConfirmedCampaignsPerMonth ?? 0,
                          recipients: recipientsText,
                        }),
                      },
                      { text: t("tiers.free.f4") },
                      { text: t("tiers.free.f5"), excluded: true },
                    ]
                  : planKey === "pro"
                    ? [
                        {
                          text: t("tiers.pro.f1", {
                            contacts: contactsText,
                            recipients: recipientsText,
                          }),
                        },
                        { text: t("tiers.pro.f2") },
                        { text: t("tiers.pro.f3") },
                        {
                          text: t("tiers.pro.f4", {
                            logDays: spec.activityLogRetentionDays ?? 7,
                          }),
                        },
                        { text: t("tiers.pro.f5") },
                      ]
                    : [
                        {
                          text: t("tiers.team.f1", {
                            contacts: contactsText,
                            recipients: recipientsText,
                          }),
                        },
                        {
                          text: t("tiers.team.f2", {
                            seats: spec.maxActiveMembers,
                          }),
                        },
                        { text: t("tiers.team.f3") },
                        { text: t("tiers.team.f4") },
                        { text: t("tiers.team.f5") },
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
                          className={
                            item.excluded
                              ? styles.planFeatureExcluded
                              : undefined
                          }
                        >
                          {item.excluded ? (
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
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{t("twoBills.title")}</h2>
            <p className={styles.sectionDescription}>
              {t("twoBills.description")}
            </p>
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
                <tr>
                  <th scope="row">{t("comparison.rows.contacts")}</th>
                  <td>
                    {t("comparison.rows.contactsFree", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.free.maxBillableContacts,
                        locale,
                      ),
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.contactsPro", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.pro.maxBillableContacts,
                        locale,
                      ),
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.contactsTeam", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.team.maxBillableContacts,
                        locale,
                      ),
                    })}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.customTemplates")}</th>
                  <td>
                    {t("comparison.rows.customTemplatesFree", {
                      count: EDM_PLAN_CATALOG.free.maxCustomTemplates ?? 0,
                      starter: STARTER_TEMPLATE_COUNT,
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.unlimited")}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.unlimited")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.confirmedCampaigns")}</th>
                  <td>
                    {t("comparison.rows.confirmedCampaignsFree", {
                      count:
                        EDM_PLAN_CATALOG.free.maxConfirmedCampaignsPerMonth ??
                        0,
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.unlimited")}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.unlimited")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.maxRecipients")}</th>
                  <td>
                    {t("comparison.rows.maxRecipientsFree", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.free.maxRecipientsPerCampaign,
                        locale,
                      ),
                    })}
                  </td>
                  <td>
                    {t("comparison.rows.maxRecipientsPro", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.pro.maxRecipientsPerCampaign,
                        locale,
                      ),
                    })}
                  </td>
                  <td>
                    {t("comparison.rows.maxRecipientsTeam", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.team.maxRecipientsPerCampaign,
                        locale,
                      ),
                    })}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.seats")}</th>
                  <td>
                    {t("comparison.rows.seatsFree", {
                      count: EDM_PLAN_CATALOG.free.maxActiveMembers,
                    })}
                  </td>
                  <td>
                    {t("comparison.rows.seatsPro", {
                      count: EDM_PLAN_CATALOG.pro.maxActiveMembers,
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.seatsTeam", {
                      count: EDM_PLAN_CATALOG.team.maxActiveMembers,
                    })}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.roles")}</th>
                  <td>{t("comparison.notIncluded")}</td>
                  <td>{t("comparison.notIncluded")}</td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.rolesTeam")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.analytics")}</th>
                  <td>{t("comparison.notIncluded")}</td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.analyticsSupported")}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.analyticsSupported")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.auditLogs")}</th>
                  <td>{t("comparison.notIncluded")}</td>
                  <td>
                    {t("comparison.rows.auditLogsPro", {
                      days: EDM_PLAN_CATALOG.pro.activityLogRetentionDays ?? 7,
                    })}
                  </td>
                  <td className={styles.compareHighlight}>
                    {t("comparison.rows.auditLogsTeam")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.espSupport")}</th>
                  <td>{t("comparison.rows.espIncluded")}</td>
                  <td>{t("comparison.rows.espIncluded")}</td>
                  <td>{t("comparison.rows.espIncluded")}</td>
                </tr>
                <tr>
                  <th scope="row">{t("comparison.rows.dailySafeguard")}</th>
                  <td>
                    {t("comparison.rows.dailySafeguardFree", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.free.dailySendQuota,
                        locale,
                      ),
                    })}
                  </td>
                  <td>
                    {t("comparison.rows.dailySafeguardPro", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.pro.dailySendQuota,
                        locale,
                      ),
                    })}
                  </td>
                  <td>
                    {t("comparison.rows.dailySafeguardTeam", {
                      count: formatNumber(
                        EDM_PLAN_CATALOG.team.dailySendQuota,
                        locale,
                      ),
                    })}
                  </td>
                </tr>
              </tbody>
            </table>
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
