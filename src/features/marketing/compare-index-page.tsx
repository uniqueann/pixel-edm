import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui/button";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import {
  getAllCompareDetails,
  getCompareOverview,
} from "@/features/marketing/compare-data";
import type { AppLocale } from "@/i18n/config";
import { buildCompareIndexJsonLd } from "@/lib/json-ld";
import { buildMarketingAlternates, localizeMarketingPath } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";
import styles from "./compare.module.css";

export async function buildCompareIndexMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const [tMarketing, tShell] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const title = tMarketing("compareTitle");
  const description = tMarketing("compareDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);
  const alternates = buildMarketingAlternates(
    "/compare",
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

export async function CompareIndexPageView({ locale }: { locale: AppLocale }) {
  const [tMeta, tCompare, isSignedIn] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "marketing.compare" }),
    resolveMarketingSignedIn(),
  ]);

  const overview = getCompareOverview(locale);
  const items = getAllCompareDetails(locale);

  const homeHref = localizeMarketingPath("/", locale);
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const templatesHref = localizeMarketingPath("/email-templates", locale);

  const jsonLd = buildCompareIndexJsonLd({
    siteOrigin: safeSiteUrl(),
    locale,
    title: tMeta("compareTitle"),
    description: tMeta("compareDescription"),
    homeLabel: tCompare("homeLabel"),
    compareLabel: tCompare("compareLabel"),
    items: items.map((item) => ({
      slug: item.slug,
      title: item.pageTitle,
      description: item.summary,
    })),
  });

  return (
    <>
      <JsonLd data={jsonLd} />

      <section className={styles.hero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumbs}
            aria-label={tCompare("breadcrumbsAria")}
          >
            <Link href={homeHref} className={styles.breadcrumbLink}>
              {tCompare("homeLabel")}
            </Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span className={styles.breadcrumbCurrent} aria-current="page">
              {tCompare("compareLabel")}
            </span>
          </nav>

          <h1 className={styles.heroTitle}>{overview.title}</h1>
          <p className={styles.heroDescription}>{overview.description}</p>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              {tCompare("guidesSectionHeading")}
            </h2>
            <p className={styles.sectionDescription}>
              {tCompare("guidesSectionDescription")}
            </p>
          </div>

          <div className={styles.cardsGrid}>
            {items.map((item) => (
              <Link
                key={item.slug}
                href={localizeMarketingPath(`/compare/${item.slug}`, locale)}
                className={styles.compareCard}
              >
                <div>
                  <h3 className={styles.compareCardTitle}>{item.pageTitle}</h3>
                  <p className={styles.compareCardSummary}>{item.summary}</p>
                </div>
                <div className={styles.compareCardFoot}>
                  <span>{tCompare("readDetailLabel")}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{overview.principlesTitle}</h2>
            <p className={styles.sectionDescription}>
              {overview.principlesDescription}
            </p>
          </div>

          <div className={styles.ledger}>
            {overview.principles.map((item) => (
              <div key={item.index} className={styles.ledgerRow}>
                <span className={styles.ledgerIndex}>{item.index}</span>
                <h3 className={styles.ledgerTitle}>{item.title}</h3>
                <div className={styles.ledgerBody}>
                  <p className={styles.ledgerSummary}>{item.summary}</p>
                  <p className={styles.ledgerDetail}>{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              {tCompare("overviewMatrixHeading")}
            </h2>
            <p className={styles.sectionDescription}>
              {tCompare("overviewMatrixDescription")}
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.compareTable}>
              <thead>
                <tr>
                  <th scope="col">{overview.matrixHeaders.dimension}</th>
                  <th scope="col">{overview.matrixHeaders.pixelEdm}</th>
                  <th scope="col">{overview.matrixHeaders.allInOne}</th>
                  <th scope="col">{overview.matrixHeaders.diyEsp}</th>
                </tr>
              </thead>
              <tbody>
                {overview.matrixRows.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td className={styles.cellHighlight}>{row.pixelEdm}</td>
                    <td>{row.allInOne}</td>
                    <td>{row.diyEsp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`${styles.closingCard} mt-10`}>
            <div className={styles.closingCopy}>
              <h2 className={styles.closingTitle}>{overview.closingTitle}</h2>
              <p className={styles.closingDescription}>
                {overview.closingDescription}
              </p>
            </div>
            <div className={styles.closingActions}>
              <Button asChild size="lg">
                <Link href={isSignedIn ? "/dashboard" : "/register"}>
                  {isSignedIn
                    ? tCompare("ctaWorkspace")
                    : tCompare("ctaRegister")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={pricingHref}>{tCompare("ctaPricing")}</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={templatesHref}>{tCompare("ctaTemplates")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
