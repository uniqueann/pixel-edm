"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  searchHelpSections,
  type HelpDocCategory,
  type HelpIconName,
  type HelpLocale,
  type LocalizedHelpSection,
} from "@/features/help/docs-data";
import { useMarketingAuth } from "@/features/marketing/marketing-auth-context";
import { localizeMarketingPath } from "@/lib/seo";
import styles from "./docs.module.css";

const CATEGORY_ORDER: readonly HelpDocCategory[] = [
  "getting-started",
  "channels",
  "operations",
  "roadmap",
];

const SECTION_ICONS: Record<
  HelpIconName,
  React.ComponentType<{ className?: string }>
> = {
  sparkles: Sparkles,
  shield: ShieldCheck,
  rocket: Rocket,
  mail: Mail,
  users: Users,
  send: Send,
  "check-circle": CheckCircle2,
  clock: Clock,
};

export function DocsIndexView({
  sections,
  locale,
}: {
  sections: LocalizedHelpSection[];
  locale: HelpLocale;
}) {
  const t = useTranslations("marketing.docs");
  const { isSignedIn } = useMarketingAuth();
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | HelpDocCategory
  >("all");
  const searchId = useId();

  const filteredSections = useMemo(() => {
    const byQuery = searchHelpSections(sections, query, locale);
    if (selectedCategory === "all") return byQuery;
    return byQuery.filter((section) => section.category === selectedCategory);
  }, [sections, query, locale, selectedCategory]);

  const groupedSections = useMemo(() => {
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: filteredSections.filter(
        (section) => section.category === category,
      ),
    })).filter((group) => group.items.length > 0);
  }, [filteredSections]);

  return (
    <>
      <section className={styles.indexHero}>
        <div className={styles.container}>
          <h1 className={styles.indexTitle}>{t("title")}</h1>
          <p className={styles.indexDescription}>{t("description")}</p>

          <div className={styles.featuredBanner}>
            <div className={styles.featuredCopy}>
              <h2 className={styles.featuredTitle}>{t("featuredTitle")}</h2>
              <p className={styles.featuredDescription}>
                {t("featuredDescription")}
              </p>
            </div>
            <Button asChild>
              <Link
                href={localizeMarketingPath("/docs/directmail-setup", locale)}
              >
                {t("featuredAction")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className={styles.indexBody}>
        <div className={styles.container}>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search
                size={16}
                className={styles.searchIcon}
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchAriaLabel")}
                className={styles.searchInput}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("searchClearAria")}
                  className={styles.searchClear}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className={styles.categoryRow}>
              <button
                type="button"
                className={styles.categoryButton}
                aria-pressed={selectedCategory === "all"}
                onClick={() => setSelectedCategory("all")}
              >
                {t("allCategories")}
              </button>
              {CATEGORY_ORDER.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={styles.categoryButton}
                  aria-pressed={selectedCategory === category}
                  onClick={() => setSelectedCategory(category)}
                >
                  {t(`categories.${category}`)}
                </button>
              ))}
            </div>
          </div>

          {query.trim() && (
            <div className={styles.searchSummary}>
              <span>
                {t("searchSummary", {
                  query: query.trim(),
                  count: filteredSections.length,
                })}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setSelectedCategory("all");
                }}
              >
                {t("searchReset")}
              </Button>
            </div>
          )}

          {groupedSections.length === 0 ? (
            <div className={styles.emptyCard}>
              <p className="m-0 text-base font-semibold text-foreground">
                {t("emptyTitle")}
              </p>
              <p className="m-0 max-w-md text-sm text-muted-foreground">
                {t("emptyDescription")}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setSelectedCategory("all");
                }}
              >
                {t("showAll")}
              </Button>
            </div>
          ) : (
            groupedSections.map(({ category, items }) => (
              <div key={category} className={styles.categoryGroup}>
                <h2 className={styles.categoryHeading}>
                  {t(`categories.${category}`)}
                </h2>
                <div className={styles.guidesGrid}>
                  {items.map((item) => {
                    const Icon = SECTION_ICONS[item.icon] ?? Sparkles;
                    return (
                      <Link
                        key={item.slug}
                        href={localizeMarketingPath(
                          `/docs/${item.slug}`,
                          locale,
                        )}
                        className={styles.guideCard}
                      >
                        <div className={styles.guideCardHead}>
                          <span
                            className={styles.guideIconWrap}
                            aria-hidden="true"
                          >
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className={styles.guideCardTitle}>
                              {item.title}
                            </h3>
                            <p className={styles.guideCardSummary}>
                              {item.summary}
                            </p>
                          </div>
                        </div>

                        <div className={styles.guideCardFoot}>
                          <div className={styles.guideMeta}>
                            <Badge variant="outline">
                              {item.targetRoleLabel}
                            </Badge>
                            <span className={styles.readingTime}>
                              <Clock size={13} aria-hidden="true" />
                              {t("readingMinutes", {
                                minutes: item.readingMinutes,
                              })}
                            </span>
                          </div>
                          <span className={styles.guideOpenLabel}>
                            {t("openGuide")}
                            <ArrowRight size={14} aria-hidden="true" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          <div className={styles.ctaCard}>
            <div className={styles.ctaCopy}>
              <h2 className={styles.ctaTitle}>{t("ctaTitle")}</h2>
              <p className={styles.ctaDescription}>
                {isSignedIn ? t("ctaSignedInDescription") : t("ctaDescription")}
              </p>
            </div>
            <div className={styles.ctaActions}>
              {isSignedIn ? (
                <>
                  <Button asChild>
                    <Link href="/dashboard">
                      {t("ctaWorkspace")}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/help">{t("ctaWorkspaceHelp")}</Link>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild>
                    <Link href="/register">
                      {t("ctaRegister")}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={localizeMarketingPath("/pricing", locale)}>
                      {t("ctaPricing")}
                    </Link>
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
