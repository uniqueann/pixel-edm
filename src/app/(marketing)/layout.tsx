import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { DocumentLangSync } from "@/components/document-lang-sync";
import { resolveMarketingSignedIn } from "@/features/marketing/auth-status";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/features/marketing/marketing-shell";
import styles from "@/features/marketing/marketing.module.css";
import {
  DEFAULT_LOCALE,
  ROOT_CLIENT_NAMESPACES,
  isAppLocale,
} from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [rawLocale, messages, isSignedIn, tShell] = await Promise.all([
    getLocale(),
    getMessages(),
    resolveMarketingSignedIn(),
    getTranslations("shell"),
  ]);
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  // 公开营销路由组按需仅注入公共小包 + marketing namespace，保持首屏体积克制。
  const marketingMessages = pickMessages(messages, [
    ...ROOT_CLIENT_NAMESPACES,
    "marketing",
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={marketingMessages}>
      <DocumentLangSync locale={locale} />
      <div className={styles.shell}>
        <a className="skip-link" href="#main-content">
          {tShell("skipToContent")}
        </a>
        <MarketingHeader isSignedIn={isSignedIn} locale={locale} />
        <main id="main-content" className={styles.main}>
          {children}
        </main>
        <MarketingFooter isSignedIn={isSignedIn} locale={locale} />
      </div>
    </NextIntlClientProvider>
  );
}
