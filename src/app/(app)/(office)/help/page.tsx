import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { HelpGuide } from "@/features/help/help-guide";
import { ROOT_CLIENT_NAMESPACES } from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";
import { getContext } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help");
  return { title: t("title") };
}

export default async function HelpPage() {
  const { role } = await getContext();
  const [locale, messages, tHelp] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations("help"),
  ]);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages, [...ROOT_CLIENT_NAMESPACES, "help"])}
    >
      <PageHeader
        title={tHelp("title")}
        meta={<Badge variant="secondary">{tHelp("badge")}</Badge>}
      />
      <HelpGuide role={role} />
    </NextIntlClientProvider>
  );
}
