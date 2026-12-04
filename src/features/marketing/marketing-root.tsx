import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { RootDocumentShell } from "@/components/root-document-shell";
import { MarketingAuthProvider } from "@/features/marketing/marketing-auth-context";
import { MarketingShell } from "@/features/marketing/marketing-shell";
import { MARKETING_CLIENT_NAMESPACES, type AppLocale } from "@/i18n/config";
import { loadMessagesByNamespaces } from "@/i18n/messages";
import { safeSiteUrl } from "@/lib/supabase/config";

/** 生成静态公开营销根布局的默认元数据（按显式 locale 加载，零动态请求调用）。 */
export async function buildMarketingRootMetadata(
  locale: AppLocale,
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "shell" });
  const titleDefault = t("meta.titleDefault");
  const description = t("meta.description");

  return {
    metadataBase: new URL(safeSiteUrl()),
    title: {
      default: titleDefault,
      template: t("meta.titleTemplate"),
    },
    description,
    openGraph: {
      type: "website",
      siteName: titleDefault,
      locale: locale === "en" ? "en_US" : "zh_CN",
      title: titleDefault,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: titleDefault,
      description,
    },
  };
}

/** 公开营销多语种独立静态根布局：编译期锁定语种并按需注入最小消息包。 */
export async function MarketingRootLayout({
  locale,
  children,
}: {
  locale: AppLocale;
  children: ReactNode;
}) {
  const messages = await loadMessagesByNamespaces(
    locale,
    MARKETING_CLIENT_NAMESPACES,
  );
  const skipToContent =
    typeof messages.shell?.skipToContent === "string"
      ? messages.shell.skipToContent
      : locale === "en"
        ? "Skip to content"
        : "跳到内容";

  return (
    <RootDocumentShell locale={locale} messages={messages}>
      <MarketingAuthProvider>
        <MarketingShell locale={locale} skipToContent={skipToContent}>
          {children}
        </MarketingShell>
      </MarketingAuthProvider>
    </RootDocumentShell>
  );
}
