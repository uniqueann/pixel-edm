import type { MetadataRoute } from "next";

export const PUBLIC_MARKETING_PATHS = ["/", "/pricing", "/docs"] as const;

/** 与 `HELP_SECTION_IDS` 对齐的公开文档合法 slug 列表（由单测保证完全一致）。 */
export const PUBLIC_DOC_SLUGS = [
  "overview",
  "roles",
  "onboarding",
  "directmail-setup",
  "directmail-channel",
  "contacts",
  "campaigns",
  "go-live",
  "sendgrid-future",
  "ses-future",
] as const;

/** 判断当前路径是否为公开营销或文档页面。 */
export function isPublicMarketingPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/pricing" ||
    pathname === "/docs" ||
    pathname.startsWith("/docs/")
  );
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

/** 生成公开站点地图条目（含首页、定价页、文档总览与全部文档指南页）。 */
export function buildSitemapEntries(siteOrigin: string): MetadataRoute.Sitemap {
  return [
    {
      url: `${siteOrigin}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteOrigin}/pricing`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteOrigin}/docs`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    ...PUBLIC_DOC_SLUGS.map((slug) => ({
      url: `${siteOrigin}/docs/${slug}`,
      changeFrequency: "monthly" as const,
      priority: slug === "directmail-setup" ? 0.85 : 0.75,
    })),
  ];
}
