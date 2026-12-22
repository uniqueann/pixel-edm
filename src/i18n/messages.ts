import {
  ALL_NAMESPACES,
  type AppLocale,
  type MessageNamespace,
} from "./config";

export type MessagesMap = Record<MessageNamespace, Record<string, unknown>>;

/** 显式映射 18 个 JSON 动态导入路径，确保构建期静态分析完整收录全部语言包。 */
const NAMESPACE_LOADERS: Record<
  MessageNamespace,
  (locale: AppLocale) => Promise<Record<string, unknown>>
> = {
  common: (locale) =>
    import(`../../messages/${locale}/common.json`).then((m) => m.default),
  shell: (locale) =>
    import(`../../messages/${locale}/shell.json`).then((m) => m.default),
  marketing: (locale) =>
    import(`../../messages/${locale}/marketing.json`).then((m) => m.default),
  auth: (locale) =>
    import(`../../messages/${locale}/auth.json`).then((m) => m.default),
  dashboard: (locale) =>
    import(`../../messages/${locale}/dashboard.json`).then((m) => m.default),
  settings: (locale) =>
    import(`../../messages/${locale}/settings.json`).then((m) => m.default),
  team: (locale) =>
    import(`../../messages/${locale}/team.json`).then((m) => m.default),
  campaigns: (locale) =>
    import(`../../messages/${locale}/campaigns.json`).then((m) => m.default),
  contacts: (locale) =>
    import(`../../messages/${locale}/contacts.json`).then((m) => m.default),
  templates: (locale) =>
    import(`../../messages/${locale}/templates.json`).then((m) => m.default),
  channels: (locale) =>
    import(`../../messages/${locale}/channels.json`).then((m) => m.default),
  billing: (locale) =>
    import(`../../messages/${locale}/billing.json`).then((m) => m.default),
  audit: (locale) =>
    import(`../../messages/${locale}/audit.json`).then((m) => m.default),
  help: (locale) =>
    import(`../../messages/${locale}/help.json`).then((m) => m.default),
  unsubscribe: (locale) =>
    import(`../../messages/${locale}/unsubscribe.json`).then((m) => m.default),
  errors: (locale) =>
    import(`../../messages/${locale}/errors.json`).then((m) => m.default),
  validation: (locale) =>
    import(`../../messages/${locale}/validation.json`).then((m) => m.default),
  ai: (locale) =>
    import(`../../messages/${locale}/ai.json`).then((m) => m.default),
};

/** 按指定命名空间列表按需加载消息包，避免公开页读取全站 18 个 JSON。 */
export async function loadMessagesByNamespaces(
  locale: AppLocale,
  namespaces: readonly MessageNamespace[],
): Promise<Record<string, Record<string, unknown>>> {
  const uniqueNamespaces = [...new Set(namespaces)];
  const entries = await Promise.all(
    uniqueNamespaces.map(async (ns) => {
      const content = await NAMESPACE_LOADERS[ns](locale);
      return [ns, content] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** 按 locale 加载全部 18 个 namespace JSON。 */
export async function loadMessages(locale: AppLocale): Promise<MessagesMap> {
  return (await loadMessagesByNamespaces(
    locale,
    ALL_NAMESPACES,
  )) as MessagesMap;
}

/** 裁剪出指定 namespace 子集，用于按路由向 NextIntlClientProvider 下发最小文案包。 */
export function pickMessages(
  messages: Record<string, unknown>,
  namespaces: readonly MessageNamespace[],
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const ns of namespaces) {
    if (ns in messages) {
      picked[ns] = messages[ns];
    }
  }
  return picked;
}
