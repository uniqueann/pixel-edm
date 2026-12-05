import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DEFAULT_PUBLIC_SITE_URL,
  authCookieName,
  hasBrowserSupabaseAuthCookie,
  hasSupabaseAuthCookie,
  safeSiteUrl,
  siteUrl,
} from "../src/lib/supabase/config.ts";
import {
  DISALLOWED_ROBOT_PATHS,
  PUBLIC_COMPARE_SLUGS,
  PUBLIC_DOC_SLUGS,
  PUBLIC_MARKETING_PATHS,
  buildMarketingAlternates,
  buildRobotsConfig,
  buildSitemapEntries,
  getPublicMarketingPathLocale,
  isPublicMarketingPath,
  localizeMarketingPath,
  stripMarketingLocalePrefix,
  switchMarketingPathLocale,
} from "../src/lib/seo.ts";

test("safeSiteUrl 提供构建期安全回退且不破坏 siteUrl 严格校验", () => {
  const prev = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(safeSiteUrl(), DEFAULT_PUBLIC_SITE_URL);
    assert.throws(() => siteUrl(), /请配置本站回调地址/);

    process.env.NEXT_PUBLIC_SITE_URL = "https://edm.example.com/some/path";
    assert.equal(safeSiteUrl(), "https://edm.example.com");
    assert.equal(siteUrl(), "https://edm.example.com");

    process.env.NEXT_PUBLIC_SITE_URL = "not-a-valid-url";
    assert.equal(safeSiteUrl(), DEFAULT_PUBLIC_SITE_URL);
  } finally {
    if (prev === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = prev;
    }
  }
});

test("hasSupabaseAuthCookie 与 hasBrowserSupabaseAuthCookie 精确识别会话 Cookie 并忽略 PKCE 临时 Cookie", () => {
  assert.equal(hasSupabaseAuthCookie([]), false);
  assert.equal(
    hasSupabaseAuthCookie([{ name: `${authCookieName}-code-verifier` }]),
    false,
  );
  assert.equal(hasSupabaseAuthCookie([{ name: authCookieName }]), true);
  assert.equal(hasSupabaseAuthCookie([{ name: `${authCookieName}.0` }]), true);
  assert.equal(hasSupabaseAuthCookie([{ name: "NEXT_LOCALE" }]), false);

  assert.equal(hasBrowserSupabaseAuthCookie(""), false);
  assert.equal(
    hasBrowserSupabaseAuthCookie("NEXT_LOCALE=en; theme=dark"),
    false,
  );
  assert.equal(
    hasBrowserSupabaseAuthCookie(`${authCookieName}-code-verifier=abc`),
    false,
  );
  assert.equal(
    hasBrowserSupabaseAuthCookie(`NEXT_LOCALE=zh-CN; ${authCookieName}=token`),
    true,
  );
  assert.equal(
    hasBrowserSupabaseAuthCookie(
      `${authCookieName}.0=part0; ${authCookieName}.1=part1`,
    ),
    true,
  );
});

test("混合式双语路径解析、切换、canonical 与 hreflang 互指正确", () => {
  for (const path of [
    "/",
    "/pricing",
    "/docs",
    "/docs/directmail-setup",
    "/email-templates",
    "/compare",
    "/compare/mailchimp",
    "/privacy",
    "/terms",
  ]) {
    assert.equal(isPublicMarketingPath(path), true, path);
    assert.equal(getPublicMarketingPathLocale(path), "zh-CN", path);
  }

  for (const path of [
    "/en",
    "/en/",
    "/en/pricing",
    "/en/docs",
    "/en/docs/directmail-setup",
    "/en/email-templates",
    "/en/compare",
    "/en/compare/klaviyo",
    "/en/compare/nonexistent",
    "/en/privacy",
    "/en/terms",
  ]) {
    assert.equal(isPublicMarketingPath(path), true, path);
    assert.equal(getPublicMarketingPathLocale(path), "en", path);
  }

  for (const path of [
    "/dashboard",
    "/templates",
    "/settings",
    "/login",
    "/pricing/extra",
    "/en/dashboard",
    "/en/templates",
    "/en/login",
    "/en/pricing/extra",
    "/privacy/extra",
    "/en/terms/extra",
  ]) {
    assert.equal(isPublicMarketingPath(path), false, path);
    assert.equal(getPublicMarketingPathLocale(path), null, path);
    assert.equal(switchMarketingPathLocale(path, "en"), null, path);
  }

  assert.deepEqual(stripMarketingLocalePrefix("/en/compare/mailchimp/"), {
    locale: "en",
    basePath: "/compare/mailchimp",
  });
  assert.equal(localizeMarketingPath("/", "zh-CN"), "/");
  assert.equal(localizeMarketingPath("/", "en"), "/en");
  assert.equal(
    localizeMarketingPath("/email-templates", "en"),
    "/en/email-templates",
  );
  assert.equal(
    localizeMarketingPath("/en/compare/byo-esp", "zh-CN"),
    "/compare/byo-esp",
  );

  assert.equal(switchMarketingPathLocale("/", "en"), "/en");
  assert.equal(switchMarketingPathLocale("/en", "zh-CN"), "/");
  assert.equal(
    switchMarketingPathLocale("/docs/directmail-setup", "en"),
    "/en/docs/directmail-setup",
  );
  assert.equal(
    switchMarketingPathLocale("/en/compare/klaviyo", "zh-CN"),
    "/compare/klaviyo",
  );

  assert.deepEqual(
    buildMarketingAlternates(
      "/compare/mailchimp",
      "en",
      "https://edm.contentup.cc",
    ),
    {
      canonical: "https://edm.contentup.cc/en/compare/mailchimp",
      languages: {
        "zh-CN": "https://edm.contentup.cc/compare/mailchimp",
        en: "https://edm.contentup.cc/en/compare/mailchimp",
        "x-default": "https://edm.contentup.cc/compare/mailchimp",
      },
    },
  );
});

test("SEO robots 与 sitemap 在预览环境和生产环境输出完整双语条目", () => {
  const previewRobots = buildRobotsConfig("preview", "https://preview.example");
  assert.deepEqual(previewRobots, {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  });

  const prodRobots = buildRobotsConfig(
    "production",
    "https://edm.contentup.cc",
  );
  assert.deepEqual(prodRobots, {
    rules: {
      userAgent: "*",
      allow: [...PUBLIC_MARKETING_PATHS],
      disallow: [...DISALLOWED_ROBOT_PATHS],
    },
    sitemap: "https://edm.contentup.cc/sitemap.xml",
  });

  const entries = buildSitemapEntries("https://edm.contentup.cc");
  const expectedBasePaths = [
    "/",
    "/pricing",
    "/email-templates",
    "/compare",
    ...PUBLIC_COMPARE_SLUGS.map((slug) => `/compare/${slug}`),
    "/docs",
    ...PUBLIC_DOC_SLUGS.map((slug) => `/docs/${slug}`),
    "/privacy",
    "/terms",
  ];
  assert.equal(entries.length, expectedBasePaths.length * 2);

  const expectedUrls = expectedBasePaths.flatMap((basePath) => [
    `https://edm.contentup.cc${localizeMarketingPath(basePath, "zh-CN")}`,
    `https://edm.contentup.cc${localizeMarketingPath(basePath, "en")}`,
  ]);
  assert.deepEqual(
    entries.map((entry) => entry.url),
    expectedUrls,
  );
  for (const entry of entries) {
    assert.ok(entry.alternates?.languages?.["zh-CN"]);
    assert.ok(entry.alternates?.languages?.en);
    assert.equal(
      entry.alternates?.languages?.["x-default"],
      entry.alternates?.languages?.["zh-CN"],
    );
  }
});

test("src/proxy.ts 直接放行全部公开营销页并保留受保护路径鉴权，且 matcher 排除全部 OG 图与站点元数据", async () => {
  const source = await readFile("src/proxy.ts", "utf8");
  for (const token of [
    "robots\\\\.txt",
    "sitemap\\\\.xml",
    "manifest\\\\.webmanifest",
    ".*opengraph-image",
    ".*twitter-image",
    "ico|webp|avif",
    "isPublicMarketingPath",
    "if (isPublicMarketingPath(pathname))",
    "return NextResponse.next();",
    "await supabase.auth.getUser();",
    'response.headers.set("Cache-Control", "private, no-store");',
  ]) {
    assert.ok(source.includes(token), `src/proxy.ts 应包含 ${token}`);
  }
  assert.equal(
    source.includes("x-marketing-locale"),
    false,
    "src/proxy.ts 不再需要注入 x-marketing-locale",
  );

  const matcherMatch = source.match(/matcher:\s*\[\s*("[^"]+")/);
  assert.ok(matcherMatch, "src/proxy.ts 应声明 matcher");
  const matcherPattern = JSON.parse(matcherMatch[1]);
  const matcherRegex = new RegExp(`^${matcherPattern}$`);

  for (const excludedPath of [
    "/robots.txt",
    "/sitemap.xml",
    "/opengraph-image",
    "/twitter-image",
    "/pricing/opengraph-image",
    "/email-templates/opengraph-image",
    "/compare/opengraph-image",
    "/compare/mailchimp/opengraph-image",
    "/docs/opengraph-image",
    "/docs/directmail-setup/opengraph-image",
    "/docs/directmail-setup/opengraph-image-abc123",
  ]) {
    assert.equal(
      matcherRegex.test(excludedPath),
      false,
      `${excludedPath} 不应被 proxy matcher 拦截`,
    );
  }

  for (const matchedPath of [
    "/",
    "/en",
    "/pricing",
    "/en/pricing",
    "/email-templates",
    "/en/email-templates",
    "/compare",
    "/en/compare/mailchimp",
    "/docs",
    "/en/docs/directmail-setup",
    "/privacy",
    "/en/terms",
    "/dashboard",
  ]) {
    assert.equal(
      matcherRegex.test(matchedPath),
      true,
      `${matchedPath} 应进入 proxy 匹配`,
    );
  }
});
