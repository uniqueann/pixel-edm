import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import type { FaqItem } from "@/features/marketing/faq-list";
import { PricingView } from "@/features/marketing/pricing-view";
import type { AppLocale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import { EDM_PLAN_CATALOG } from "@/lib/billing/edm-plan-catalog";
import { buildPricingJsonLd } from "@/lib/json-ld";
import { buildMarketingAlternates } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";

export async function buildPricingMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const [tMarketing, tShell] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "shell" }),
  ]);
  const title = tMarketing("pricingTitle");
  const description = tMarketing("pricingDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);
  const alternates = buildMarketingAlternates(
    "/pricing",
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

export async function PricingPageView({ locale }: { locale: AppLocale }) {
  const [tMeta, tPricing, tShell, isSignedIn] = await Promise.all([
    getTranslations({ locale, namespace: "marketing.meta" }),
    getTranslations({ locale, namespace: "marketing.pricing" }),
    getTranslations({ locale, namespace: "shell" }),
    resolveMarketingSignedIn(),
  ]);

  const faqItems: FaqItem[] = (["q1", "q2", "q3", "q4"] as const).map(
    (key) => ({
      id: key,
      question: tPricing(`faq.items.${key}.question`),
      answer:
        key === "q2"
          ? tPricing("faq.items.q2.answer", {
              freeDaily: formatNumber(
                EDM_PLAN_CATALOG.free.dailySendQuota,
                locale,
              ),
              proDaily: formatNumber(
                EDM_PLAN_CATALOG.pro.dailySendQuota,
                locale,
              ),
              teamDaily: formatNumber(
                EDM_PLAN_CATALOG.team.dailySendQuota,
                locale,
              ),
            })
          : key === "q3"
            ? tPricing("faq.items.q3.answer", {
                teamSeats: EDM_PLAN_CATALOG.team.maxActiveMembers,
              })
            : tPricing(`faq.items.${key}.answer`),
    }),
  );

  const pricingJsonLd = buildPricingJsonLd({
    siteOrigin: safeSiteUrl(),
    locale,
    appName: tShell("meta.titleDefault"),
    pageDescription: tMeta("pricingDescription"),
    faqItems,
    plans: EDM_PLAN_CATALOG,
  });

  return (
    <>
      <JsonLd data={pricingJsonLd} />
      <PricingView isSignedIn={isSignedIn} faqItems={faqItems} />
    </>
  );
}
