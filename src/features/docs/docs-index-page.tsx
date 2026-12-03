import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { DocsIndexView } from "@/features/docs/docs-index-view";
import { getHelpSections, type HelpLocale } from "@/features/help/docs-data";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import { buildDocsIndexJsonLd } from "@/lib/json-ld";
import { buildMarketingAlternates } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";

export async function buildDocsIndexMetadata(
  locale: HelpLocale,
): Promise<Metadata> {
  const [tMarketing, tShell] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const title = tMarketing("docsTitle");
  const description = tMarketing("docsDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);
  const alternates = buildMarketingAlternates("/docs", locale, safeSiteUrl());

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

export async function DocsIndexPageView({ locale }: { locale: HelpLocale }) {
  const [tMeta, tDocs, isSignedIn] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "marketing.docs" }),
    resolveMarketingSignedIn(),
  ]);
  const sections = getHelpSections(locale);
  const siteOrigin = safeSiteUrl();

  const jsonLd = buildDocsIndexJsonLd({
    siteOrigin,
    locale,
    title: tMeta("docsTitle"),
    description: tMeta("docsDescription"),
    homeLabel: tDocs("homeLabel"),
    docsLabel: tDocs("docsLabel"),
    sections,
  });

  return (
    <>
      <JsonLd data={jsonLd} />
      <DocsIndexView
        sections={sections}
        locale={locale}
        isSignedIn={isSignedIn}
      />
    </>
  );
}
