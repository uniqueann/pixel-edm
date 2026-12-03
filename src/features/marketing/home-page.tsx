import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/json-ld";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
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
    isSignedIn,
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
    resolveMarketingSignedIn(),
  ]);
  const savingsPercent = yearlySavingsPercent("pro");
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const templatesHref = localizeMarketingPath("/email-templates", locale);

  const capabilityKeys = ["esp", "consent", "snapshot"] as const;
  const workflowKeys = ["s1", "s2", "s3"] as const;
  const faqItems: FaqItem[] = (["q1", "q2", "q3", "q4"] as const).map(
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
            <h1 className={styles.heroTitle}>{tHero("headline")}</h1>
            <p className={styles.heroSubtitle}>{tHero("subtitle")}</p>
            <div className={styles.heroActions}>
              {isSignedIn ? (
                <>
                  <Button asChild size="lg">
                    <Link href="/dashboard">
                      {tHero("signedInCta")}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href={pricingHref}>{tHero("secondaryCta")}</Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link href="/register">
                      {tHero("primaryCta")}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href={pricingHref}>{tHero("secondaryCta")}</Link>
                  </Button>
                </>
              )}
            </div>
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
              const priceLabel =
                spec.monthlyUsd === 0
                  ? tPricing("freePrice")
                  : formatUsd(spec.monthlyUsd);
              const contactsText = formatNumber(
                spec.maxBillableContacts,
                locale,
              );
              const lines =
                planKey === "free"
                  ? [
                      tPricing("plans.free.line1", { contacts: contactsText }),
                      tPricing("plans.free.line2", {
                        customTemplates: spec.maxCustomTemplates ?? 0,
                        starterTemplates: STARTER_TEMPLATE_COUNT,
                      }),
                      tPricing("plans.free.line3", {
                        campaigns: spec.maxConfirmedCampaignsPerMonth ?? 0,
                      }),
                      tPricing("plans.free.line4"),
                    ]
                  : planKey === "pro"
                    ? [
                        tPricing("plans.pro.line1", { contacts: contactsText }),
                        tPricing("plans.pro.line2"),
                        tPricing("plans.pro.line3", {
                          logDays: spec.activityLogRetentionDays ?? 7,
                        }),
                        tPricing("plans.pro.line4", { savingsPercent }),
                      ]
                    : [
                        tPricing("plans.team.line1", {
                          contacts: contactsText,
                        }),
                        tPricing("plans.team.line2", {
                          seats: spec.maxActiveMembers,
                        }),
                        tPricing("plans.team.line3"),
                        tPricing("plans.team.line4"),
                      ];

              return (
                <article
                  key={planKey}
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
                          {tPricing("perMonth")}
                        </span>
                      </div>
                    </div>

                    <ul className={styles.planFeatureList}>
                      {lines.map((line) => (
                        <li key={line}>
                          <Check size={16} aria-hidden />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    asChild
                    variant={spec.recommended ? "default" : "outline"}
                    className="w-full"
                  >
                    <Link
                      href={
                        isSignedIn
                          ? "/settings#settings-billing"
                          : planKey === "free"
                            ? "/register"
                            : pricingHref
                      }
                    >
                      {isSignedIn
                        ? tHero("signedInCta")
                        : tPricing(`plans.${planKey}.cta`)}
                    </Link>
                  </Button>
                </article>
              );
            })}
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
              <h2 className={styles.closingTitle}>{tClosing("title")}</h2>
              <p className={styles.closingDescription}>
                {tClosing("description")}
              </p>
            </div>
            <div className={styles.closingActions}>
              {isSignedIn ? (
                <Button asChild size="lg">
                  <Link href="/dashboard">
                    {tClosing("signedInCta")}
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link href="/register">
                      {tClosing("primaryCta")}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href={pricingHref}>{tClosing("secondaryCta")}</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
