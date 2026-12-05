import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/json-ld";
import {
  MarketingAuthLinkButton,
  MarketingClosingActions,
} from "@/features/marketing/marketing-auth-cta";
import { FaqList, type FaqItem } from "@/features/marketing/faq-list";
import { HeroChecklistPreview } from "@/features/marketing/hero-checklist-preview";
import styles from "@/features/marketing/marketing.module.css";
import { MarketingTemplateGallery } from "@/features/marketing/template-gallery";
import type { AppLocale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import {
  EDM_PLAN_CATALOG,
  EDM_PLAN_ORDER,
  STARTER_TEMPLATE_COUNT,
  formatUsd,
  yearlySavingsPercent,
} from "@/lib/billing/edm-plan-catalog";
import { buildHomeJsonLd } from "@/lib/json-ld";
import { buildMarketingAlternates, localizeMarketingPath } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";

/**
 * 套餐权益分两类：真正包含的能力用对勾；上限、单人席位与不含项用中性减号，
 * 避免把限制画成收益（绿色对勾只保留给 included）。
 */
type PlanFeatureKind = "included" | "limit";

type PlanFeatureLine = {
  text: string;
  kind: PlanFeatureKind;
};

/**
 * 中文标题里“每一封 / 第一封”必须保持完整：文案用 <nw> 标记，
 * 这里渲染为 nowrap span，避免交给 text-wrap: balance 碰运气。
 */
const keepTogether = (chunks: ReactNode) => (
  <span className={styles.noWrap}>{chunks}</span>
);

export async function buildHomeMetadata(locale: AppLocale): Promise<Metadata> {
  const [tMarketing, tShell] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const title = tMarketing("homeTitle");
  const description = tMarketing("homeDescription");
  const alternates = buildMarketingAlternates("/", locale, safeSiteUrl());

  return {
    title: {
      absolute: title,
    },
    description,
    alternates,
    openGraph: {
      type: "website",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      alternateLocale: locale === "en" ? ["zh_CN"] : ["en_US"],
      title,
      description,
      url: alternates.canonical,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/twitter-image"],
    },
  };
}

export async function HomePageView({ locale }: { locale: AppLocale }) {
  const [
    tHero,
    tCap,
    tTemplates,
    tWorkflow,
    tPricing,
    tFaq,
    tClosing,
    tMeta,
    tShell,
  ] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.hero" }),
    getTranslations({ locale, namespace: "marketing.capabilities" }),
    getTranslations({ locale, namespace: "marketing.templates" }),
    getTranslations({ locale, namespace: "marketing.workflow" }),
    getTranslations({ locale, namespace: "marketing.pricingAnchor" }),
    getTranslations({ locale, namespace: "marketing.homeFaq" }),
    getTranslations({ locale, namespace: "marketing.closingCta" }),
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const savingsPercent = yearlySavingsPercent("pro");
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const templatesHref = localizeMarketingPath("/email-templates", locale);
  const compareHref = localizeMarketingPath("/compare", locale);

  const capabilityKeys = ["esp", "consent", "snapshot"] as const;
  const workflowKeys = ["s1", "s2", "s3"] as const;
  const faqItems: FaqItem[] = (["q1", "q2", "q3", "q4", "q5"] as const).map(
    (key) => ({
      id: key,
      question: tFaq(`items.${key}.question`),
      answer: tFaq(`items.${key}.answer`),
    }),
  );

  const homeJsonLd = buildHomeJsonLd({
    siteOrigin: safeSiteUrl(),
    locale,
    organizationName: tShell("meta.titleDefault"),
    appName: tShell("meta.titleDefault"),
    appDescription: tMeta("homeDescription"),
    faqItems,
    plans: EDM_PLAN_CATALOG,
  });

  return (
    <>
      <JsonLd data={homeJsonLd} />
      {/* 1. 非对称分栏 Hero */}
      <section className={styles.heroSection}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <h1 className={styles.heroTitle}>
              {tHero.rich("headline", { nw: keepTogether })}
            </h1>
            <p className={styles.heroSubtitle}>{tHero("subtitle")}</p>
            <div className={styles.heroActions}>
              <MarketingAuthLinkButton
                signedInHref="/dashboard"
                signedInLabel={tHero("signedInCta")}
                anonymousHref="/register"
                anonymousLabel={tHero("primaryCta")}
                size="lg"
                showArrow
              />
              <Button asChild variant="outline" size="lg">
                <Link href={pricingHref}>{tHero("secondaryCta")}</Link>
              </Button>
            </div>
            <p className={styles.heroRiskReversal}>
              <ShieldCheck size={15} aria-hidden />
              <span>{tHero("riskReversal")}</span>
            </p>
            <p className={styles.heroTrust}>
              {tHero("trustLine", {
                contacts: formatNumber(
                  EDM_PLAN_CATALOG.free.maxBillableContacts,
                  locale,
                ),
                templates: STARTER_TEMPLATE_COUNT,
              })}
            </p>
          </div>

          <HeroChecklistPreview />
        </div>
      </section>

      {/* 2. 三行细线能力说明（Hairline Ledger） */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tCap("title")}</h2>
            <p className={styles.sectionDescription}>{tCap("description")}</p>
          </div>
          <div className={styles.ledger}>
            {capabilityKeys.map((key) => (
              <div key={key} className={styles.ledgerRow}>
                <span className={styles.ledgerIndex}>
                  {tCap(`items.${key}.index`)}
                </span>
                <h3 className={styles.ledgerTitle}>
                  {tCap(`items.${key}.title`)}
                </h3>
                <div className={styles.ledgerBody}>
                  <p className={styles.ledgerSummary}>
                    {tCap(`items.${key}.summary`)}
                  </p>
                  <p className={styles.ledgerDetail}>
                    {tCap(`items.${key}.detail`)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 可交互 6 套电商场景模板画廊 */}
      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeaderSplit}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>{tTemplates("title")}</h2>
              <p className={styles.sectionDescription}>
                {tTemplates("description")}
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href={templatesHref}>
                {tTemplates("viewAllLink")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <MarketingTemplateGallery />
        </div>
      </section>

      {/* 4. 三步上手流程 */}
      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tWorkflow("title")}</h2>
            <p className={styles.sectionDescription}>
              {tWorkflow("description")}
            </p>
          </div>
          <ol className={styles.stepsGrid}>
            {workflowKeys.map((key) => (
              <li key={key} className={styles.stepItem}>
                <p className={styles.stepLabel}>
                  {tWorkflow(`steps.${key}.step`)}
                </p>
                <h3 className={styles.stepTitle}>
                  {tWorkflow(`steps.${key}.title`)}
                </h3>
                <p className={styles.stepBody}>
                  {tWorkflow(`steps.${key}.body`)}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. 简洁三档定价锚点 */}
      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeaderSplit}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>{tPricing("title")}</h2>
              <p className={styles.sectionDescription}>
                {tPricing("description")}
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href={pricingHref}>
                {tPricing("viewDetailsLink")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>

          <div className={styles.plansGrid}>
            {EDM_PLAN_ORDER.map((planKey) => {
              const spec = EDM_PLAN_CATALOG[planKey];
              const isFreePlan = spec.monthlyUsd === 0;
              const priceLabel = isFreePlan
                ? tPricing("freePrice")
                : formatUsd(spec.monthlyUsd);
              // 免费档不按月续费，后缀改为“永久免费”；付费档保留“/ 月”。
              const priceSuffix = isFreePlan
                ? tPricing("freePeriodSuffix")
                : tPricing("perMonth");
              const contactsText = formatNumber(
                spec.maxBillableContacts,
                locale,
              );
              const lines: PlanFeatureLine[] =
                planKey === "free"
                  ? [
                      {
                        text: tPricing("plans.free.line1", {
                          contacts: contactsText,
                        }),
                        kind: "limit",
                      },
                      {
                        text: tPricing("plans.free.line2", {
                          customTemplates: spec.maxCustomTemplates ?? 0,
                          starterTemplates: STARTER_TEMPLATE_COUNT,
                        }),
                        kind: "limit",
                      },
                      {
                        text: tPricing("plans.free.line3", {
                          campaigns: spec.maxConfirmedCampaignsPerMonth ?? 0,
                        }),
                        kind: "limit",
                      },
                      {
                        text: tPricing("plans.free.line4"),
                        kind: "limit",
                      },
                    ]
                  : planKey === "pro"
                    ? [
                        {
                          text: tPricing("plans.pro.line1", {
                            contacts: contactsText,
                          }),
                          kind: "limit",
                        },
                        {
                          text: tPricing("plans.pro.line2"),
                          kind: "included",
                        },
                        {
                          text: tPricing("plans.pro.line3", {
                            logDays: spec.activityLogRetentionDays ?? 7,
                          }),
                          kind: "included",
                        },
                        {
                          text: tPricing("plans.pro.line4", {
                            savingsPercent,
                          }),
                          kind: "limit",
                        },
                      ]
                    : [
                        {
                          text: tPricing("plans.team.line1", {
                            contacts: contactsText,
                          }),
                          kind: "limit",
                        },
                        {
                          text: tPricing("plans.team.line2", {
                            seats: spec.maxActiveMembers,
                          }),
                          kind: "limit",
                        },
                        {
                          text: tPricing("plans.team.line3"),
                          kind: "included",
                        },
                        {
                          text: tPricing("plans.team.line4"),
                          kind: "included",
                        },
                      ];

              return (
                <article
                  key={planKey}
                  data-testid={`home-plan-${planKey}`}
                  className={
                    spec.recommended
                      ? `${styles.planCard} ${styles.planCardRecommended}`
                      : styles.planCard
                  }
                >
                  <div>
                    <div className={styles.planHead}>
                      <div className={styles.planNameLine}>
                        <h3 className={styles.planName}>
                          {tPricing(`plans.${planKey}.name`)}
                        </h3>
                        {spec.recommended && (
                          <Badge>{tPricing("plans.pro.badge")}</Badge>
                        )}
                      </div>
                      <p className={styles.planSummary}>
                        {tPricing(`plans.${planKey}.summary`)}
                      </p>
                    </div>

                    <div className={styles.planPriceBlock}>
                      <div className={styles.planPriceRow}>
                        <strong className={styles.planPriceAmount}>
                          {priceLabel}
                        </strong>
                        <span className={styles.planPriceSuffix}>
                          {priceSuffix}
                        </span>
                      </div>
                    </div>

                    <ul className={styles.planFeatureList}>
                      {lines.map((line) => (
                        <li
                          key={line.text}
                          data-feature-kind={line.kind}
                          className={
                            line.kind === "limit"
                              ? styles.planFeatureLimit
                              : undefined
                          }
                        >
                          {line.kind === "limit" ? (
                            <Minus size={16} aria-hidden />
                          ) : (
                            <Check size={16} aria-hidden />
                          )}
                          <span>{line.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <MarketingAuthLinkButton
                    signedInHref="/settings#settings-billing"
                    signedInLabel={tHero("signedInCta")}
                    anonymousHref={
                      planKey === "free" ? "/register" : pricingHref
                    }
                    anonymousLabel={tPricing(`plans.${planKey}.cta`)}
                    variant={spec.recommended ? "default" : "outline"}
                    className="w-full"
                  />
                </article>
              );
            })}
          </div>

          {/* 价格区脚注：定义“有效客户”、说明两笔账，并提供对比指南上下文入口。 */}
          <div className={styles.planNotes}>
            <p>{tPricing("activeContactsNote")}</p>
            <p>{tPricing("subscriptionNote")}</p>
            <p>
              <Link href={compareHref} className={styles.noteLink}>
                {tPricing("compareLink")}
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* 6. 精简 FAQ 与底部收口 CTA */}
      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tFaq("title")}</h2>
            <p className={styles.sectionDescription}>{tFaq("description")}</p>
          </div>
          <FaqList items={faqItems} />

          <div className={`${styles.closingCard} mt-10`}>
            <div className={styles.closingCopy}>
              <h2 className={styles.closingTitle}>
                {tClosing.rich("title", { nw: keepTogether })}
              </h2>
              <p className={styles.closingDescription}>
                {tClosing("description")}
              </p>
            </div>
            <MarketingClosingActions
              signedInLabel={tClosing("signedInCta")}
              primaryLabel={tClosing("primaryCta")}
              secondaryLabel={tClosing("secondaryCta")}
              secondaryHref={pricingHref}
            />
          </div>
        </div>
      </section>
    </>
  );
}
