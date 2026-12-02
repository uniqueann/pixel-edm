import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { DocsArticle } from "@/features/docs/docs-article";
import {
  HELP_SECTION_IDS,
  getAdjacentHelpSections,
  getHelpSectionBySlug,
  getHelpSections,
  isHelpSectionId,
  type HelpLocale,
} from "@/features/help/docs-data";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import { buildDocsArticleJsonLd } from "@/lib/json-ld";
import { safeSiteUrl } from "@/lib/supabase/config";

export function generateStaticParams() {
  return HELP_SECTION_IDS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isHelpSectionId(slug)) {
    return {};
  }

  const [rawLocale, tShell] = await Promise.all([
    getLocale(),
    getTranslations("shell"),
  ]);
  const locale: HelpLocale = rawLocale === "en" ? "en" : "zh-CN";
  const section = getHelpSectionBySlug(slug, locale);
  if (!section) {
    return {};
  }

  const fullTitle = tShell("meta.titleTemplate").replace("%s", section.title);

  return {
    title: section.title,
    description: section.summary,
    alternates: {
      canonical: `/docs/${slug}`,
    },
    openGraph: {
      type: "article",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      title: fullTitle,
      description: section.summary,
      url: `/docs/${slug}`,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: section.summary,
    },
  };
}

export default async function DocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isHelpSectionId(slug)) {
    notFound();
  }

  const [rawLocale, tDocs, tShell, isSignedIn] = await Promise.all([
    getLocale(),
    getTranslations("marketing.docs"),
    getTranslations("shell"),
    resolveMarketingSignedIn(),
  ]);
  const locale: HelpLocale = rawLocale === "en" ? "en" : "zh-CN";
  const section = getHelpSectionBySlug(slug, locale);
  if (!section) {
    notFound();
  }

  const allSections = getHelpSections(locale);
  const { prev, next } = getAdjacentHelpSections(slug, locale);
  const relatedSections = section.relatedSlugs
    .map((relatedSlug) => getHelpSectionBySlug(relatedSlug, locale))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const siteOrigin = safeSiteUrl();
  const jsonLd = buildDocsArticleJsonLd({
    siteOrigin,
    locale,
    title: section.title,
    description: section.summary,
    slug: section.slug,
    homeLabel: tDocs("homeLabel"),
    docsLabel: tDocs("docsLabel"),
    keywords: section.keywords,
    organizationName: tShell("meta.titleDefault"),
  });

  return (
    <>
      <JsonLd data={jsonLd} />
      <DocsArticle
        section={section}
        allSections={allSections}
        prevSection={prev}
        nextSection={next}
        relatedSections={relatedSections}
        locale={locale}
        isSignedIn={isSignedIn}
        copy={{
          breadcrumbsAria: tDocs("breadcrumbsAria"),
          homeLabel: tDocs("homeLabel"),
          docsLabel: tDocs("docsLabel"),
          tocLabel: tDocs("tocLabel"),
          tocToggleLabel: tDocs("tocToggleLabel"),
          readingMinutesLabel: tDocs("readingMinutes", {
            minutes: section.readingMinutes,
          }),
          relatedTitle: tDocs("relatedTitle"),
          prevLabel: tDocs("prevLabel"),
          nextLabel: tDocs("nextLabel"),
          backToIndex: tDocs("backToIndex"),
          ctaTitle: tDocs("ctaTitle"),
          ctaDescription: tDocs("ctaDescription"),
          ctaSignedInDescription: tDocs("ctaSignedInDescription"),
          ctaRegister: tDocs("ctaRegister"),
          ctaPricing: tDocs("ctaPricing"),
          ctaWorkspace: tDocs("ctaWorkspace"),
          ctaWorkspaceHelp: tDocs("ctaWorkspaceHelp"),
          categories: {
            "getting-started": tDocs("categories.getting-started"),
            channels: tDocs("categories.channels"),
            operations: tDocs("categories.operations"),
            roadmap: tDocs("categories.roadmap"),
          },
        }}
      />
    </>
  );
}
