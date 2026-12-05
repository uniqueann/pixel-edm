import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ChevronRight, Minus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui/button";
import { MarketingAuthLinkButton } from "@/features/marketing/marketing-auth-cta";
import {
  getAllCompareDetails,
  getCompareDetail,
} from "@/features/marketing/compare-data";
import { FaqList } from "@/features/marketing/faq-list";
import type { AppLocale } from "@/i18n/config";
import { buildCompareDetailJsonLd } from "@/lib/json-ld";
import {
  buildMarketingAlternates,
  isPublicCompareSlug,
  localizeMarketingPath,
} from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";
import styles from "./compare.module.css";

/** 收口标题中的“第一封”在窄屏不拆行，与首页使用同一份富文本文案。 */
const keepTogether = (chunks: ReactNode) => (
  <span className={styles.noWrap}>{chunks}</span>
);

export async function buildCompareDetailMetadata(
  slug: string,
  locale: AppLocale,
): Promise<Metadata> {
  if (!isPublicCompareSlug(slug)) {
    return {};
  }

  const tShell = await getTranslations({ locale, namespace: "shell" });
  const detail = getCompareDetail(slug, locale);
  const fullTitle = tShell("meta.titleTemplate").replace(
    "%s",
    detail.metaTitle,
  );
  const alternates = buildMarketingAlternates(
    `/compare/${slug}`,
    locale,
    safeSiteUrl(),
  );

  return {
    title: detail.metaTitle,
    description: detail.metaDescription,
    alternates,
    openGraph: {
      type: "article",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      alternateLocale: locale === "en" ? ["zh_CN"] : ["en_US"],
      title: fullTitle,
      description: detail.metaDescription,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: detail.metaDescription,
    },
  };
}

export async function CompareDetailPageView({
  slug,
  locale,
}: {
  slug: string;
  locale: AppLocale;
}) {
  if (!isPublicCompareSlug(slug)) {
    notFound();
  }

  const [tCompare, tClosing] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.compare" }),
    getTranslations({ locale, namespace: "marketing.closingCta" }),
  ]);

  const detail = getCompareDetail(slug, locale);
  const otherComparisons = getAllCompareDetails(locale).filter(
    (item) => item.slug !== slug,
  );

  const homeHref = localizeMarketingPath("/", locale);
  const compareHref = localizeMarketingPath("/compare", locale);
  const pricingHref = localizeMarketingPath("/pricing", locale);

  const jsonLd = buildCompareDetailJsonLd({
    siteOrigin: safeSiteUrl(),
    locale,
    slug: detail.slug,
    title: detail.pageTitle,
    description: detail.metaDescription,
    homeLabel: tCompare("homeLabel"),
    compareLabel: tCompare("compareLabel"),
    faqItems: detail.faqs,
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
            <Link href={compareHref} className={styles.breadcrumbLink}>
              {tCompare("compareLabel")}
            </Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span className={styles.breadcrumbCurrent} aria-current="page">
              {detail.pageTitle}
            </span>
          </nav>

          <h1 className={styles.heroTitle}>{detail.pageTitle}</h1>
          <p className={styles.heroDescription}>{detail.summary}</p>

          <div className={styles.tldrCard}>
            <p className={styles.tldrText}>{detail.tldr}</p>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.tableWrap}>
            <table className={styles.compareTable}>
              <thead>
                <tr>
                  <th scope="col">{tCompare("dimensionColumn")}</th>
                  <th scope="col">{tCompare("pixelEdmColumn")}</th>
                  <th scope="col">{detail.otherName}</th>
                </tr>
              </thead>
              <tbody>
                {detail.tableRows.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td
                      className={
                        row.advantage === "pixelEdm"
                          ? styles.cellHighlight
                          : undefined
                      }
                    >
                      {row.pixelEdm}
                    </td>
                    <td
                      className={
                        row.advantage === "other"
                          ? styles.cellHighlight
                          : undefined
                      }
                    >
                      {row.other}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.fitGrid}>
            <article className={styles.fitPanel}>
              <h2 className={styles.fitTitle}>
                {tCompare("bestForUsHeading")}
              </h2>
              <ul className={styles.fitList}>
                {detail.bestForUs.map((point) => (
                  <li key={point}>
                    <Check
                      size={16}
                      className={styles.fitIconPositive}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className={styles.fitPanel}>
              <h2 className={styles.fitTitle}>
                {tCompare("bestForOtherHeading")}
              </h2>
              <ul className={styles.fitList}>
                {detail.bestForOther.map((point) => (
                  <li key={point}>
                    <Minus
                      size={16}
                      className={styles.fitIconNeutral}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionBorder}`}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{tCompare("faqHeading")}</h2>
          </div>
          <FaqList items={[...detail.faqs]} />

          <div className="mt-10">
            <h2 className={`${styles.sectionTitle} mb-4`}>
              {tCompare("otherComparisonsHeading")}
            </h2>
            <div className={styles.otherGrid}>
              {otherComparisons.map((item) => (
                <Link
                  key={item.slug}
                  href={localizeMarketingPath(`/compare/${item.slug}`, locale)}
                  className={styles.otherLinkCard}
                >
                  <span>{item.pageTitle}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          <div className={`${styles.closingCard} mt-10`}>
            <div className={styles.closingCopy}>
              <h2 className={styles.closingTitle}>
                {tClosing.rich("title", { nw: keepTogether })}
              </h2>
              <p className={styles.closingDescription}>
                {tClosing("description")}
              </p>
            </div>
            <div className={styles.closingActions}>
              <MarketingAuthLinkButton
                signedInHref="/dashboard"
                signedInLabel={tCompare("ctaWorkspace")}
                anonymousHref="/register"
                anonymousLabel={tCompare("ctaRegister")}
                size="lg"
                showArrow
              />
              <Button asChild variant="outline" size="lg">
                <Link href={pricingHref}>{tCompare("ctaPricing")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
