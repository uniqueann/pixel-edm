import type { MetadataRoute } from "next";

export const PUBLIC_MARKETING_PATHS = ["/", "/pricing"] as const;

/** 判断当前路径是否为公开营销页面。 */
export function isPublicMarketingPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/pricing";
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

/** 生成公开站点地图条目。 */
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
  ];
}
