import type { MetadataRoute } from "next";

export type MarketingLocale = "zh-CN" | "en";

export const PUBLIC_MARKETING_PATHS = [
  "/",
  "/pricing",
  "/docs",
  "/email-templates",
  "/compare",
  "/privacy",
  "/terms",
  "/en",
] as const;

/** 与 `HELP_SECTION_IDS` 对齐的公开文档合法 slug 列表（由单测保证完全一致）。 */
export const PUBLIC_DOC_SLUGS = [
  "overview",
  "roles",
  "onboarding",
  "directmail-setup",
  "directmail-channel",
  "resend-setup",
  "sendgrid-setup",
  "contacts",
  "campaigns",
  "go-live",
  "sendgrid-future",
  "ses-future",
] as const;

/** 公开方案/竞品对比专题页合法 slug 列表。 */
export const PUBLIC_COMPARE_SLUGS = [
  "mailchimp",
  "klaviyo",
  "byo-esp",
] as const;

export type PublicCompareSlug = (typeof PUBLIC_COMPARE_SLUGS)[number];

export function isPublicCompareSlug(value: string): value is PublicCompareSlug {
  return (PUBLIC_COMPARE_SLUGS as readonly string[]).includes(value);
}

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return trimmed || "/";
}

function isUnprefixedPublicMarketingPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return (
    normalized === "/" ||
    normalized === "/pricing" ||
    normalized === "/email-templates" ||
    normalized === "/docs" ||
    normalized.startsWith("/docs/") ||
    normalized === "/compare" ||
    normalized.startsWith("/compare/") ||
    normalized === "/privacy" ||
    normalized === "/terms"
  );
}

/**
 * 剥离公开营销路径的 `/en` 语言前缀，返回确定语言与无前缀基准路径。
 * 非公开营销路径（如工作台、认证页、`/en/dashboard`、`/pricing/extra`）返回 null。
 */
export function stripMarketingLocalePrefix(pathname: string): {
  locale: MarketingLocale;
  basePath: string;
} | null {
  const normalized = normalizePathname(pathname);
  if (normalized === "/en") {
    return { locale: "en", basePath: "/" };
  }
  if (normalized.startsWith("/en/")) {
    const rest = normalized.slice(3);
    if (rest && rest !== "/" && isUnprefixedPublicMarketingPath(rest)) {
      return { locale: "en", basePath: rest };
    }
    return null;
  }
  if (isUnprefixedPublicMarketingPath(normalized)) {
    return { locale: "zh-CN", basePath: normalized };
  }
  return null;
}

/** 仅按路径解析公开营销页语言；非公开营销路径返回 null。 */
export function getPublicMarketingPathLocale(
  pathname: string,
): MarketingLocale | null {
  return stripMarketingLocalePrefix(pathname)?.locale ?? null;
}

/** 判断当前路径是否为公开营销、模板、对比或文档页面（含 `/en/*` 配对路由）。 */
export function isPublicMarketingPath(pathname: string): boolean {
  return stripMarketingLocalePrefix(pathname) !== null;
}

/** 按给定语言为公开营销路径添加或移除 `/en` 前缀。 */
export function localizeMarketingPath(
  basePath: string,
  locale: MarketingLocale,
): string {
  const stripped = stripMarketingLocalePrefix(basePath);
  const canonicalBase = stripped
    ? stripped.basePath
    : normalizePathname(basePath);
  if (locale === "en") {
    return canonicalBase === "/" ? "/en" : `/en${canonicalBase}`;
  }
  return canonicalBase;
}

/** 若当前处于公开营销路径，返回目标语言对应的配对 URL；否则返回 null。 */
export function switchMarketingPathLocale(
  pathname: string,
  targetLocale: MarketingLocale,
): string | null {
  const parsed = stripMarketingLocalePrefix(pathname);
  if (!parsed) return null;
  return localizeMarketingPath(parsed.basePath, targetLocale);
}

/** 构建当前公开营销页与配对语言页的互指 canonical 与 hreflang 元数据。 */
export function buildMarketingAlternates(
  basePath: string,
  locale: MarketingLocale,
  siteOrigin: string,
): {
  canonical: string;
  languages: {
    "zh-CN": string;
    en: string;
    "x-default": string;
  };
} {
  const zhUrl = `${siteOrigin}${localizeMarketingPath(basePath, "zh-CN")}`;
  const enUrl = `${siteOrigin}${localizeMarketingPath(basePath, "en")}`;
  return {
    canonical: locale === "en" ? enUrl : zhUrl,
    languages: {
      "zh-CN": zhUrl,
      en: enUrl,
      "x-default": zhUrl,
    },
  };
}

export const DISALLOWED_ROBOT_PATHS = [
  "/dashboard",
  "/contacts",
  "/templates",
  "/campaigns",
  "/logs",
  "/team",
  "/settings",
  "/help",
  "/api",
  "/auth",
  "/unsubscribe",
  "/invite",
  "/onboarding",
  "/setup",
  "/disabled",
  "/forgot-password",
  "/reset-password",
] as const;

/** 根据部署环境生成 robots.txt 配置；非生产预览环境全站禁止收录。 */
export function buildRobotsConfig(
  vercelEnv: string | undefined,
  siteOrigin: string,
): MetadataRoute.Robots {
  if (vercelEnv && vercelEnv !== "production") {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }
  return {
    rules: {
      userAgent: "*",
      allow: [...PUBLIC_MARKETING_PATHS],
      disallow: [...DISALLOWED_ROBOT_PATHS],
    },
    sitemap: `${siteOrigin}/sitemap.xml`,
  };
}

function buildPairedSitemapEntries(
  siteOrigin: string,
  basePath: string,
  changeFrequency: "weekly" | "monthly",
  priority: number,
): MetadataRoute.Sitemap {
  const zhUrl = `${siteOrigin}${localizeMarketingPath(basePath, "zh-CN")}`;
  const enUrl = `${siteOrigin}${localizeMarketingPath(basePath, "en")}`;
  const alternates = {
    languages: {
      "zh-CN": zhUrl,
      en: enUrl,
      "x-default": zhUrl,
    },
  };
  return [
    {
      url: zhUrl,
      changeFrequency,
      priority,
      alternates,
    },
    {
      url: enUrl,
      changeFrequency,
      priority,
      alternates,
    },
  ];
}

/** 生成公开站点地图条目（覆盖全部中英文公开营销页、模板展示页、对比页与文档指南页）。 */
export function buildSitemapEntries(siteOrigin: string): MetadataRoute.Sitemap {
  return [
    ...buildPairedSitemapEntries(siteOrigin, "/", "weekly", 1),
    ...buildPairedSitemapEntries(siteOrigin, "/pricing", "weekly", 0.9),
    ...buildPairedSitemapEntries(
      siteOrigin,
      "/email-templates",
      "weekly",
      0.85,
    ),
    ...buildPairedSitemapEntries(siteOrigin, "/compare", "weekly", 0.85),
    ...PUBLIC_COMPARE_SLUGS.flatMap((slug) =>
      buildPairedSitemapEntries(siteOrigin, `/compare/${slug}`, "monthly", 0.8),
    ),
    ...buildPairedSitemapEntries(siteOrigin, "/docs", "weekly", 0.85),
    ...PUBLIC_DOC_SLUGS.flatMap((slug) =>
      buildPairedSitemapEntries(
        siteOrigin,
        `/docs/${slug}`,
        "monthly",
        slug === "directmail-setup" ? 0.85 : 0.75,
      ),
    ),
    ...buildPairedSitemapEntries(siteOrigin, "/privacy", "monthly", 0.5),
    ...buildPairedSitemapEntries(siteOrigin, "/terms", "monthly", 0.5),
  ];
}
