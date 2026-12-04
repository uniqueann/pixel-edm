import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { RootDocumentShell } from "@/components/root-document-shell";
import {
  DEFAULT_LOCALE,
  ROOT_CLIENT_NAMESPACES,
  isAppLocale,
} from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";
import { safeSiteUrl } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("shell"),
  ]);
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

export default async function AppRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [rawLocale, messages] = await Promise.all([getLocale(), getMessages()]);
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  // 动态应用根仅向客户端下发公共小包，各业务路由按需局部注入自身 namespace。
  const rootMessages = pickMessages(messages, ROOT_CLIENT_NAMESPACES);

  return (
    <RootDocumentShell locale={locale} messages={rootMessages}>
      {children}
    </RootDocumentShell>
  );
}
