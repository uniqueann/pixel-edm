import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui/button";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import { TemplatesShowcase } from "@/features/marketing/templates-showcase";
import {
  DEFAULT_TEMPLATE_SEEDS,
  type DefaultTemplateKey,
} from "@/features/templates/localization";
import { templateVariables } from "@/features/templates/model";
import type { AppLocale } from "@/i18n/config";
import { EDM_PLAN_CATALOG } from "@/lib/billing/edm-plan-catalog";
import { buildEmailTemplatesJsonLd } from "@/lib/json-ld";
import { buildMarketingAlternates, localizeMarketingPath } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";
import styles from "./templates-showcase.module.css";

const TEMPLATE_KEYS = Object.keys(
  DEFAULT_TEMPLATE_SEEDS,
) as DefaultTemplateKey[];

export async function buildTemplatesMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const [tMarketing, tShell] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const title = tMarketing("templatesTitle");
  const description = tMarketing("templatesDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);
  const alternates = buildMarketingAlternates(
    "/email-templates",
    locale,
    safeSiteUrl(),
  );

  return {
    title,
    description,
    alternates,
    openGraph: {
      type: "website",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      alternateLocale: locale === "en" ? ["zh_CN"] : ["en_US"],
      title: fullTitle,
      description,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}

export async function TemplatesPageView({ locale }: { locale: AppLocale }) {
  const [tMeta, tTemplates, tPage, isSignedIn] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "marketing.templates" }),
    getTranslations({ locale, namespace: "marketing.templatesPage" }),
    resolveMarketingSignedIn(),
  ]);

  const homeHref = localizeMarketingPath("/", locale);
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const compareHref = localizeMarketingPath("/compare", locale);

  const jsonLd = buildEmailTemplatesJsonLd({
    siteOrigin: safeSiteUrl(),
    locale,
    title: tMeta("templatesTitle"),
    description: tMeta("templatesDescription"),
    homeLabel: tPage("homeLabel"),
    templatesLabel: tPage("templatesLabel"),
    templates: TEMPLATE_KEYS.map((key) => ({
      key,
      name: tTemplates(`items.${key}.label`),
      description: tTemplates(`items.${key}.useCase`),
    })),
  });

  return (
    <>
      <JsonLd data={jsonLd} />

      <section className={styles.hero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumbs}
            aria-label={tPage("breadcrumbsAria")}
          >
            <Link href={homeHref} className={styles.breadcrumbLink}>
              {tPage("homeLabel")}
            </Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span className={styles.breadcrumbCurrent} aria-current="page">
              {tPage("templatesLabel")}
            </span>
          </nav>

          <h1 className={styles.heroTitle}>{tPage("title")}</h1>
          <p className={styles.heroDescription}>{tPage("description")}</p>
          <p className={styles.heroNotice}>
            {tPage("builtinNotice", {
              customTemplates: EDM_PLAN_CATALOG.free.maxCustomTemplates ?? 3,
            })}
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <TemplatesShowcase locale={locale} isSignedIn={isSignedIn} />
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tPage("variablesHeading")}</h2>
            <p className={styles.sectionDescription}>
              {tPage("variablesDescription")}
            </p>
          </div>
          <div className={styles.variablesGrid}>
            {templateVariables.map(({ key }) => (
              <div key={key} className={styles.variableRow}>
                <div className={styles.variableHead}>
                  <code className={styles.variableCode}>{`{{${key}}}`}</code>
                  <span className={styles.variableLabel}>
                    {tPage(`variables.${key}.label`)}
                  </span>
                </div>
                <p className={styles.variableDesc}>
                  {tPage(`variables.${key}.description`)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              {tPage("complianceHeading")}
            </h2>
            <p className={styles.sectionDescription}>
              {tPage("complianceDescription")}
            </p>
          </div>

          <div className={styles.complianceGrid}>
            {(["c1", "c2", "c3"] as const).map((key) => (
              <article key={key} className={styles.complianceCard}>
                <h3 className={styles.complianceTitle}>
                  {tPage(`complianceItems.${key}.title`)}
                </h3>
                <p className={styles.complianceBody}>
                  {tPage(`complianceItems.${key}.body`)}
                </p>
              </article>
            ))}
          </div>

          <div className={`${styles.closingCard} mt-10`}>
            <div className={styles.closingCopy}>
              <h2 className={styles.closingTitle}>{tPage("closingTitle")}</h2>
              <p className={styles.closingDescription}>
                {tPage("closingDescription")}
              </p>
            </div>
            <div className={styles.closingActions}>
              <Button asChild size="lg">
                <Link href={isSignedIn ? "/templates" : "/register"}>
                  {isSignedIn
                    ? tPage("useCtaSignedIn")
                    : tPage("useCtaAnonymous")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={pricingHref}>
                  {tPage("closingSecondaryPricing")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={compareHref}>
                  {tPage("closingSecondaryCompare")}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
