import { getRequestConfig } from "next-intl/server";
import { MARKETING_CLIENT_NAMESPACES, isAppLocale } from "./config";
import { resolveRequestLocale } from "./locale";
import { loadMessages, loadMessagesByNamespaces } from "./messages";

export default getRequestConfig(async ({ locale }) => {
  // 显式传入 locale（如静态公开营销页 getTranslations({ locale, ... })）时，不读取 headers/cookies，且仅按需加载公开页命名空间。
  if (isAppLocale(locale)) {
    const messages = await loadMessagesByNamespaces(
      locale,
      MARKETING_CLIENT_NAMESPACES,
    );
    return {
      locale,
      messages,
    };
  }
  const resolvedLocale = await resolveRequestLocale();
  const messages = await loadMessages(resolvedLocale);
  return {
    locale: resolvedLocale,
    messages,
  };
});
