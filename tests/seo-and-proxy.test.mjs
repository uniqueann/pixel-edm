import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DEFAULT_PUBLIC_SITE_URL,
  authCookieName,
  hasSupabaseAuthCookie,
  safeSiteUrl,
  siteUrl,
} from "../src/lib/supabase/config.ts";
import {
  DISALLOWED_ROBOT_PATHS,
  PUBLIC_DOC_SLUGS,
  PUBLIC_MARKETING_PATHS,
  buildRobotsConfig,
  buildSitemapEntries,
  isPublicMarketingPath,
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

test("hasSupabaseAuthCookie 精确识别会话 Cookie 并忽略 PKCE 临时 Cookie", () => {
  assert.equal(hasSupabaseAuthCookie([]), false);
  assert.equal(
    hasSupabaseAuthCookie([{ name: `${authCookieName}-code-verifier` }]),
    false,
  );
  assert.equal(hasSupabaseAuthCookie([{ name: authCookieName }]), true);
  assert.equal(hasSupabaseAuthCookie([{ name: `${authCookieName}.0` }]), true);
  assert.equal(hasSupabaseAuthCookie([{ name: "NEXT_LOCALE" }]), false);
});

test("SEO robots 与 sitemap 在预览环境和生产环境输出正确", () => {
  assert.equal(isPublicMarketingPath("/"), true);
  assert.equal(isPublicMarketingPath("/pricing"), true);
  assert.equal(isPublicMarketingPath("/docs"), true);
  assert.equal(isPublicMarketingPath("/docs/directmail-setup"), true);
  assert.equal(isPublicMarketingPath("/dashboard"), false);
  assert.equal(isPublicMarketingPath("/pricing/extra"), false);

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
  assert.deepEqual(
    entries.map((entry) => entry.url),
    [
      "https://edm.contentup.cc/",
      "https://edm.contentup.cc/pricing",
      "https://edm.contentup.cc/docs",
      ...PUBLIC_DOC_SLUGS.map(
        (slug) => `https://edm.contentup.cc/docs/${slug}`,
      ),
    ],
  );
});

test("src/proxy.ts matcher 排除 SEO、元数据（含子路由 OG）与静态图片扩展名", async () => {
  const source = await readFile("src/proxy.ts", "utf8");
  for (const token of [
    "robots\\\\.txt",
    "sitemap\\\\.xml",
    "manifest\\\\.webmanifest",
    ".*opengraph-image",
    ".*twitter-image",
    "ico|webp|avif",
    "isPublicMarketingPath",
    "hasSupabaseAuthCookie",
  ]) {
    assert.ok(source.includes(token), `src/proxy.ts 应包含 ${token}`);
  }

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

  for (const matchedPath of ["/", "/pricing", "/docs", "/dashboard"]) {
    assert.equal(
      matcherRegex.test(matchedPath),
      true,
      `${matchedPath} 应进入 proxy 匹配`,
    );
  }
});
