import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { DocsIndexView } from "@/features/docs/docs-index-view";
import { getHelpSections, type HelpLocale } from "@/features/help/docs-data";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import { buildDocsIndexJsonLd } from "@/lib/json-ld";
import { safeSiteUrl } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, tMarketing, tShell] = await Promise.all([
    getLocale(),
    getTranslations("marketing.meta"),
    getTranslations("shell"),
  ]);
  const title = tMarketing("docsTitle");
  const description = tMarketing("docsDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);

  return {
    title,
    description,
    alternates: {
      canonical: "/docs",
    },
    openGraph: {
      type: "website",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      title: fullTitle,
      description,
      url: "/docs",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}

export default async function DocsIndexPage() {
  const [rawLocale, tMeta, tDocs, isSignedIn] = await Promise.all([
    getLocale(),
    getTranslations("marketing.meta"),
    getTranslations("marketing.docs"),
    resolveMarketingSignedIn(),
  ]);
  const locale: HelpLocale = rawLocale === "en" ? "en" : "zh-CN";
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
