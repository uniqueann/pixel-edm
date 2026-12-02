import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import type { FaqItem } from "@/features/marketing/faq-list";
import { PricingView } from "@/features/marketing/pricing-view";
import { isAppLocale } from "@/i18n/config";
import { DEFAULT_LOCALE, formatNumber } from "@/i18n/format";
import { EDM_PLAN_CATALOG } from "@/lib/billing/edm-plan-catalog";
import { buildPricingJsonLd } from "@/lib/json-ld";
import { safeSiteUrl } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, tMarketing, tShell] = await Promise.all([
    getLocale(),
    getTranslations("marketing.meta"),
    getTranslations("shell"),
  ]);
  const title = tMarketing("pricingTitle");
  const description = tMarketing("pricingDescription");
  const fullTitle = tShell("meta.titleTemplate").replace("%s", title);

  return {
    title,
    description,
    alternates: {
      canonical: "/pricing",
    },
    openGraph: {
      type: "website",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      title: fullTitle,
      description,
      url: "/pricing",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}

export default async function PricingPage() {
  const [rawLocale, tMeta, tPricing, tShell, isSignedIn] = await Promise.all([
    getLocale(),
    getTranslations("marketing.meta"),
    getTranslations("marketing.pricing"),
    getTranslations("shell"),
    resolveMarketingSignedIn(),
  ]);
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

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
