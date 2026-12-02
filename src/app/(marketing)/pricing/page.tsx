import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import { PricingView } from "@/features/marketing/pricing-view";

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
      card: "summary",
      title: fullTitle,
      description,
    },
  };
}

export default async function PricingPage() {
  const isSignedIn = await resolveMarketingSignedIn();
  return <PricingView isSignedIn={isSignedIn} />;
}
