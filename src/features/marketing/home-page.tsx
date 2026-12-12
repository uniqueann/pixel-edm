import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  Minus,
  ShieldCheck,
  UsersRound,
  MailOpen,
  ReceiptText,
  Send,
} from "lucide-react";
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
import airmail from "./assets/airmail.webp";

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
 * 由本地化文案标出需要一起排版的标题片段，避免拆开关键短语。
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
    tTemplates,
    tWorkflow,
    tPricing,
    tFaq,
    tClosing,
    tMeta,
    tShell,
  ] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.hero" }),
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

  const free = EDM_PLAN_CATALOG.free;
  const campaigns = free.maxConfirmedCampaignsPerMonth ?? 0;
  const benefits = [
    {
      icon: UsersRound,
      title: tHero("contacts", {
        contacts: formatNumber(free.maxBillableContacts, locale),
      }),
      note: tHero("freeLimits", { campaigns }),
    },
    {
      icon: MailOpen,
      title: tHero("templates", { templates: STARTER_TEMPLATE_COUNT }),
      note: tHero("templateNote"),
    },
    { icon: ReceiptText, title: tHero("fees"), note: tHero("feeNote") },
  ];
  const workflowKeys = ["s1", "s2", "s3"] as const;
  const faqItems: FaqItem[] = (
    ["q2", "q6", "q1", "q4", "q3", "q5"] as const
  ).map((key) => ({
    id: key,
    question: tFaq(`items.${key}.question`),
    answer: tFaq(`items.${key}.answer`, {
      campaigns,
      recipients: formatNumber(free.maxRecipientsPerCampaign, locale),
    }),
  }));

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
    <div className={styles.home}>
      <JsonLd data={homeJsonLd} />
      <section className={styles.container}>
        <div className={styles.heroGrid}>
          <div>
            <p className={styles.eyebrow}>
              <Send size={16} aria-hidden />
              {tHero("category")}
            </p>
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
          </div>
          <div className={styles.postage} aria-hidden="true">
            <Image
              src={airmail}
              alt=""
              sizes="(max-width: 640px) 64vw, (max-width: 1200px) 37vw, 444px"
              loading="eager"
              fetchPriority="high"
            />
          </div>
        </div>
        <ul className={styles.benefits}>
          {benefits.map(({ icon: Icon, title, note }) => (
            <li key={title}>
              <Icon size={28} strokeWidth={1.5} aria-hidden />
              <div>
                <p>{title}</p>
                <span>{note}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHeaderSplit}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>{tTemplates("title")}</h2>
              <p className={styles.sectionDescription}>
                {tTemplates("description")}
              </p>
            </div>
            <Link className={styles.sectionLink} href={templatesHref}>
              {tTemplates("viewAllLink")}
              <ArrowRight aria-hidden />
            </Link>
          </div>
          <MarketingTemplateGallery />
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={`${styles.container} ${styles.workflow}`}>
          <div>
            <h2 className={styles.sectionTitle}>{tWorkflow("title")}</h2>
            <ol className={styles.stepsGrid}>
              {workflowKeys.map((key) => (
                <li key={key}>
                  <h3>{tWorkflow(`steps.${key}.title`)}</h3>
                  <p>{tWorkflow(`steps.${key}.body`)}</p>
                </li>
              ))}
            </ol>
            <Link
              className={styles.sectionLink}
              href={localizeMarketingPath("/docs/directmail-setup", locale)}
            >
              {tWorkflow("guide")}
              <ArrowRight aria-hidden />
            </Link>
          </div>
          <HeroChecklistPreview />
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeaderSplit}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>{tPricing("title")}</h2>
              <p className={styles.sectionDescription}>
                {tPricing("description")}
              </p>
            </div>
            <Link className={styles.sectionLink} href={pricingHref}>
              {tPricing("viewDetailsLink")}
              <ArrowRight aria-hidden />
            </Link>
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

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.questions}>
            <div>
              <h2 className={styles.sectionTitle}>{tFaq("title")}</h2>
              <Link
                className={styles.sectionLink}
                href={localizeMarketingPath("/docs", locale)}
              >
                {tFaq("description")}
                <ArrowRight aria-hidden />
              </Link>
            </div>
            <FaqList items={faqItems} expandFirst={false} />
          </div>

          <div className={styles.closingCard}>
            <div className={styles.closingCopy}>
              <h2 className={styles.closingTitle}>
                {tHero.rich("closingTitle", { nw: keepTogether })}
              </h2>
              <p className={styles.closingDescription}>
                {tHero("closingDescription")}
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
    </div>
  );
}
