import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import "@fontsource/fraunces/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { ROOT_CLIENT_NAMESPACES } from "@/i18n/config";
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

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  // 根布局仅向客户端下发公共小包，各业务路由按需局部注入自身 namespace。
  const rootMessages = pickMessages(messages, ROOT_CLIENT_NAMESPACES);
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider locale={locale} messages={rootMessages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
