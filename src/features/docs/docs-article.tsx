import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { DirectMailSetupGuide } from "@/features/help/directmail-setup-guide";
import type {
  HelpDocCategory,
  HelpLocale,
  LocalizedHelpSection,
} from "@/features/help/docs-data";
import { InlineCodeText } from "@/features/help/inline-code";
import { localizeMarketingPath } from "@/lib/seo";
import styles from "./docs.module.css";

export type DocsArticleCopy = {
  breadcrumbsAria: string;
  homeLabel: string;
  docsLabel: string;
  tocLabel: string;
  tocToggleLabel: string;
  readingMinutesLabel: string;
  relatedTitle: string;
  prevLabel: string;
  nextLabel: string;
  backToIndex: string;
  ctaTitle: string;
  ctaDescription: string;
  ctaSignedInDescription: string;
  ctaRegister: string;
  ctaPricing: string;
  ctaWorkspace: string;
  ctaWorkspaceHelp: string;
  categories: Record<HelpDocCategory, string>;
};

export function DocsArticle({
  section,
  allSections,
  prevSection,
  nextSection,
  relatedSections,
  locale,
  isSignedIn,
  copy,
}: {
  section: LocalizedHelpSection;
  allSections: LocalizedHelpSection[];
  prevSection: LocalizedHelpSection | null;
  nextSection: LocalizedHelpSection | null;
  relatedSections: LocalizedHelpSection[];
  locale: HelpLocale;
  isSignedIn: boolean;
  copy: DocsArticleCopy;
}) {
  return (
    <section className={styles.articleShell}>
      <div className={styles.container}>
        <div className={styles.articleLayout}>
          <aside className={styles.sidebar} aria-label={copy.tocLabel}>
            <p className={styles.sidebarHeading}>{copy.tocLabel}</p>
            <nav>
              <ul className={styles.sidebarList}>
                {allSections.map((item) => (
                  <li key={item.slug}>
                    <Link
                      href={localizeMarketingPath(`/docs/${item.slug}`, locale)}
                      className={styles.sidebarLink}
                      aria-current={
                        item.slug === section.slug ? "page" : undefined
                      }
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <div className={styles.articleMain}>
            <details className={styles.mobileToc}>
              <summary className={styles.mobileTocSummary}>
                <span>{copy.tocToggleLabel}</span>
                <ChevronDown
                  size={16}
                  className={styles.mobileTocChevron}
                  aria-hidden="true"
                />
              </summary>
              <nav aria-label={copy.tocLabel}>
                <ul className={styles.mobileTocList}>
                  {allSections.map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={localizeMarketingPath(
                          `/docs/${item.slug}`,
                          locale,
                        )}
                        className={styles.sidebarLink}
                        aria-current={
                          item.slug === section.slug ? "page" : undefined
                        }
                      >
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </details>

            <nav
              className={styles.breadcrumbs}
              aria-label={copy.breadcrumbsAria}
            >
              <Link
                href={localizeMarketingPath("/", locale)}
                className={styles.breadcrumbLink}
              >
                {copy.homeLabel}
              </Link>
              <ChevronRight size={14} aria-hidden="true" />
              <Link
                href={localizeMarketingPath("/docs", locale)}
                className={styles.breadcrumbLink}
              >
                {copy.docsLabel}
              </Link>
              <ChevronRight size={14} aria-hidden="true" />
              <span className={styles.breadcrumbCurrent} aria-current="page">
                {section.title}
              </span>
            </nav>

            <article>
              <header className={styles.articleHeader}>
                <h1 className={styles.articleTitle}>{section.title}</h1>
                <p className={styles.articleSummary}>{section.summary}</p>
                <div className={styles.articleMeta}>
                  <Badge variant="secondary">
                    {copy.categories[section.category]}
                  </Badge>
                  <Badge variant="outline">{section.targetRoleLabel}</Badge>
                  <span className={styles.readingTime}>
                    <Clock size={14} aria-hidden="true" />
                    {copy.readingMinutesLabel}
                  </span>
                </div>
              </header>

              {section.slug === "directmail-setup" ? (
                <div className={styles.directmailBody}>
                  <DirectMailSetupGuide
                    locale={locale}
                    mode="public"
                    isSignedIn={isSignedIn}
                  />
                </div>
              ) : (
                <div className={styles.articleProse}>
                  {section.intro ? (
                    <p className={styles.proseLead}>
                      <InlineCodeText text={section.intro} />
                    </p>
                  ) : null}

                  {section.steps?.length ? (
                    <ol className={styles.proseSteps}>
                      {section.steps.map((step) => (
                        <li key={step}>
                          <InlineCodeText text={step} />
                        </li>
                      ))}
                    </ol>
                  ) : null}

                  {section.bullets?.length ? (
                    <ul className={styles.proseBullets}>
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>
                          <InlineCodeText text={bullet} />
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {section.note ? (
                    <Notice>
                      <InlineCodeText text={section.note} />
                    </Notice>
                  ) : null}

                  {section.warning ? (
                    <Notice tone="warning" role="alert">
                      <InlineCodeText text={section.warning} />
                    </Notice>
                  ) : null}

                  {isSignedIn && section.links?.length ? (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {section.links.map((link) => (
                        <Button key={link.href} asChild variant="outline">
                          <Link href={link.href}>
                            {link.label}
                            <ArrowRight aria-hidden="true" />
                          </Link>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </article>

            {relatedSections.length > 0 && (
              <div className={styles.relatedSection}>
                <h2 className={styles.relatedTitle}>{copy.relatedTitle}</h2>
                <ul className={styles.relatedList}>
                  {relatedSections.map((related) => (
                    <li key={related.slug}>
                      <Link
                        href={localizeMarketingPath(
                          `/docs/${related.slug}`,
                          locale,
                        )}
                        className={styles.relatedLink}
                      >
                        <span>{related.title}</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <nav className={styles.pager} aria-label={copy.backToIndex}>
              {prevSection ? (
                <Link
                  href={localizeMarketingPath(
                    `/docs/${prevSection.slug}`,
                    locale,
                  )}
                  className={styles.pagerLink}
                >
                  <span className={styles.pagerLabel}>
                    <ArrowLeft size={14} aria-hidden="true" />
                    {copy.prevLabel}
                  </span>
                  <span className={styles.pagerTitle}>{prevSection.title}</span>
                </Link>
              ) : (
                <Link
                  href={localizeMarketingPath("/docs", locale)}
                  className={styles.pagerLink}
                >
                  <span className={styles.pagerLabel}>
                    <ArrowLeft size={14} aria-hidden="true" />
                    {copy.backToIndex}
                  </span>
                  <span className={styles.pagerTitle}>{copy.docsLabel}</span>
                </Link>
              )}

              {nextSection ? (
                <Link
                  href={localizeMarketingPath(
                    `/docs/${nextSection.slug}`,
                    locale,
                  )}
                  className={`${styles.pagerLink} ${styles.pagerNext}`}
                >
                  <span className={styles.pagerLabel}>
                    {copy.nextLabel}
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                  <span className={styles.pagerTitle}>{nextSection.title}</span>
                </Link>
              ) : (
                <Link
                  href={localizeMarketingPath("/docs", locale)}
                  className={`${styles.pagerLink} ${styles.pagerNext}`}
                >
                  <span className={styles.pagerLabel}>
                    {copy.backToIndex}
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                  <span className={styles.pagerTitle}>{copy.docsLabel}</span>
                </Link>
              )}
            </nav>

            <div className={styles.ctaCard}>
              <div className={styles.ctaCopy}>
                <h2 className={styles.ctaTitle}>{copy.ctaTitle}</h2>
                <p className={styles.ctaDescription}>
                  {isSignedIn
                    ? copy.ctaSignedInDescription
                    : copy.ctaDescription}
                </p>
              </div>
              <div className={styles.ctaActions}>
                {isSignedIn ? (
                  <>
                    <Button asChild>
                      <Link href="/dashboard">
                        {copy.ctaWorkspace}
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/help">{copy.ctaWorkspaceHelp}</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <Button asChild>
                      <Link href="/register">
                        {copy.ctaRegister}
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href={localizeMarketingPath("/pricing", locale)}>
                        {copy.ctaPricing}
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
