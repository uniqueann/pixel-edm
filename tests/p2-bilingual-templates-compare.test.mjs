import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { STARTER_TEMPLATE_PREVIEWS } from "../src/features/marketing/starter-templates-preview.ts";
import {
  EDM_PLAN_CATALOG,
  formatUsd,
} from "../src/lib/billing/edm-plan-catalog.ts";
import {
  buildCompareDetailJsonLd,
  buildCompareIndexJsonLd,
  buildDocsArticleJsonLd,
  buildDocsIndexJsonLd,
  buildEmailTemplatesJsonLd,
  buildHomeJsonLd,
  buildPricingJsonLd,
} from "../src/lib/json-ld.ts";
import { PUBLIC_COMPARE_SLUGS } from "../src/lib/seo.ts";

const CJK_REGEX = /[\u4e00-\u9fff]/;

test("对比页 slugs 与双语文案完整、无硬编码竞品美元报价且严格同步 EDM_PLAN_CATALOG", async () => {
  const compareSource = await readFile(
    "src/features/marketing/compare-data.ts",
    "utf8",
  );
  const slugsMatch = compareSource.match(
    /export const COMPARE_SLUGS\s*=\s*\[([^\]]+)\]/,
  );
  assert.ok(slugsMatch, "compare-data.ts 必须导出 COMPARE_SLUGS");
  const parsedSlugs = [...slugsMatch[1].matchAll(/"([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual([...PUBLIC_COMPARE_SLUGS], parsedSlugs);

  const enStart = compareSource.indexOf("\n  en: {\n    mailchimp:");
  assert.ok(enStart > 0, "compare-data.ts 应包含英文专题对比段");
  const enSection = compareSource.slice(enStart);
  assert.equal(
    CJK_REGEX.test(enSection),
    false,
    "compare-data.ts 英文专题部分不得残留中文字符",
  );

  // 所有竞品列禁止出现硬编码第三方美元报价（如 $13 / $20 / $99）
  const otherMatches = compareSource.matchAll(
    /other:\s*(?:`([^`]+)`|"([^"]+)")/g,
  );
  for (const match of otherMatches) {
    const otherText = match[1] ?? match[2] ?? "";
    assert.ok(otherText.length > 0);
    assert.equal(
      /\$\d+/.test(otherText),
      false,
      `竞品列禁止硬编码第三方美元价格: ${otherText}`,
    );
  }

  assert.ok(compareSource.includes("EDM_PLAN_CATALOG.pro.monthlyUsd"));
  assert.ok(compareSource.includes("EDM_PLAN_CATALOG.team.monthlyUsd"));
  assert.ok(compareSource.includes("STARTER_TEMPLATE_COUNT"));
  assert.equal(formatUsd(EDM_PLAN_CATALOG.pro.monthlyUsd), "$14.90");
  assert.equal(formatUsd(EDM_PLAN_CATALOG.team.monthlyUsd), "$44.90");
});

test("对比页文案同步 Resend 已开放、SES / SendGrid 保持分批开放", async () => {
  const compareSource = await readFile(
    "src/features/marketing/compare-data.ts",
    "utf8",
  );
  for (const stale of [
    "Resend 适配器内置待放开",
    "SES / SendGrid / Resend 适配中",
    "SES、SendGrid 与 Resend 适配器已内置待开放",
    "Amazon SES、SendGrid 与 Resend 适配器与回执已内置待开放",
    "SES SNS、SendGrid Signed Webhook 与 Resend Webhook 适配器也已内置待放开",
    "Amazon SES, SendGrid, and Resend adapters built-in for staged rollout",
    "with Amazon SES, SendGrid, and Resend adapters built-in for staged rollout",
    "SES, SendGrid & Resend adapters built-in for staged rollout",
    "preparing for staged SES / SendGrid / Resend rollout",
    "and Resend webhook adapters built-in for rollout",
    "Why are Amazon SES, SendGrid, and Resend marked as staged",
  ]) {
    assert.equal(
      compareSource.includes(stale),
      false,
      `compare-data.ts 不应残留旧文案: ${stale}`,
    );
  }
  assert.match(compareSource, /DirectMail 与 Resend 已开放/);
  assert.match(compareSource, /Alibaba Cloud DirectMail and Resend are live/);
  assert.match(
    compareSource,
    /SES & SendGrid adapters built-in for staged rollout/,
  );
  assert.match(compareSource, /Resend 首版不含打开与点击追踪/);
  assert.match(
    compareSource,
    /open and click tracking are not supported in this version/,
  );
});

test("6 套预置电商模板双语预览正文完整、英文零中文残留", () => {
  const keys = Object.keys(STARTER_TEMPLATE_PREVIEWS["zh-CN"]);
  assert.deepEqual(keys, Object.keys(STARTER_TEMPLATE_PREVIEWS.en));
  assert.equal(keys.length, 6);

  for (const key of keys) {
    const enCopy = STARTER_TEMPLATE_PREVIEWS.en[key];
    assert.ok(enCopy.subject.trim().length > 0);
    assert.ok(enCopy.body.trim().length > 0);
    assert.equal(
      CJK_REGEX.test(enCopy.subject),
      false,
      `en 模板 ${key} subject 不得含中文`,
    );
    assert.equal(
      CJK_REGEX.test(enCopy.body),
      false,
      `en 模板 ${key} body 不得含中文`,
    );
  }
});

test("中文模板样例不使用英文式变量空格，单位与破折号保持中文排印", () => {
  // 中文取值的变量直接贴合中文；discount / order_number 等拉丁值仍可保留自然空格。
  const cjkVariables = /(?:name|store_name|product|sender_name)/;
  const afterVariable = new RegExp(
    String.raw`\{\{\s*(?:${cjkVariables.source})\s*\}\}[ \t]+[一-鿿]`,
  );
  const beforeVariable = new RegExp(
    String.raw`[一-鿿][ \t]+\{\{\s*(?:${cjkVariables.source})\s*\}\}`,
  );

  for (const [key, copy] of Object.entries(
    STARTER_TEMPLATE_PREVIEWS["zh-CN"],
  )) {
    const source = `${copy.subject}\n${copy.body}`;
    assert.doesNotMatch(source, afterVariable, `zh 模板 ${key} 变量后残留空格`);
    assert.doesNotMatch(
      source,
      beforeVariable,
      `zh 模板 ${key} 变量前残留空格`,
    );
    assert.doesNotMatch(source, /9\s+折/, `zh 模板 ${key} 不应写成“9 折”`);
    assert.doesNotMatch(
      source,
      /\s——\s/,
      `zh 模板 ${key} 破折号两侧不应保留英文空格`,
    );
  }

  assert.match(
    STARTER_TEMPLATE_PREVIEWS["zh-CN"].welcome.subject,
    /欢迎来到\{\{store_name\}\}/,
  );
  assert.match(
    STARTER_TEMPLATE_PREVIEWS["zh-CN"].welcome.body,
    /\{\{name\}\}，你好，/,
  );
  assert.match(STARTER_TEMPLATE_PREVIEWS["zh-CN"].welcome.body, /（9折礼遇）/);
  assert.match(
    STARTER_TEMPLATE_PREVIEWS["zh-CN"].winback.subject,
    /好久不见，\{\{name\}\}——/,
  );
});

test("JSON-LD 构建器支持 /en/* 路径与模板库、对比页结构化数据", () => {
  const homeEn = buildHomeJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    organizationName: "Pixel EDM",
    appName: "Pixel EDM",
    appDescription: "Desc",
    faqItems: [{ question: "Q1", answer: "A1" }],
    plans: EDM_PLAN_CATALOG,
  });
  assert.equal(homeEn["@graph"][1].url, "https://edm.pixelsai.app/en");
  assert.equal(
    homeEn["@graph"][1].offers[0].url,
    "https://edm.pixelsai.app/en/pricing",
  );

  const pricingEn = buildPricingJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    appName: "Pixel EDM",
    pageDescription: "Desc",
    faqItems: [{ question: "Q", answer: "A" }],
    plans: EDM_PLAN_CATALOG,
  });
  assert.equal(
    pricingEn["@graph"][0].url,
    "https://edm.pixelsai.app/en/pricing",
  );

  const docsIndexEn = buildDocsIndexJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    title: "Docs",
    description: "Desc",
    homeLabel: "Home",
    docsLabel: "Docs",
    sections: [{ slug: "overview", title: "Overview", summary: "Summary" }],
  });
  assert.equal(
    docsIndexEn["@graph"][0].url,
    "https://edm.pixelsai.app/en/docs",
  );
  assert.equal(
    docsIndexEn["@graph"][0].hasPart[0].url,
    "https://edm.pixelsai.app/en/docs/overview",
  );

  const docsArticleEn = buildDocsArticleJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    title: "Overview",
    description: "Summary",
    slug: "overview",
    homeLabel: "Home",
    docsLabel: "Docs",
    organizationName: "Pixel EDM",
  });
  assert.equal(
    docsArticleEn["@graph"][0].url,
    "https://edm.pixelsai.app/en/docs/overview",
  );

  const templatesLd = buildEmailTemplatesJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "zh-CN",
    title: "模板库",
    description: "6 套电商模板",
    homeLabel: "首页",
    templatesLabel: "邮件模板",
    templates: [
      { key: "welcome", name: "欢迎新客户", description: "首单问候" },
    ],
  });
  assert.equal(templatesLd["@graph"][0]["@type"], "CollectionPage");
  assert.equal(
    templatesLd["@graph"][0].url,
    "https://edm.pixelsai.app/email-templates",
  );
  assert.equal(templatesLd["@graph"][1]["@type"], "BreadcrumbList");

  const compareIndexLd = buildCompareIndexJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    title: "Compare",
    description: "Compare options",
    homeLabel: "Home",
    compareLabel: "Compare",
    items: [{ slug: "mailchimp", title: "vs Mailchimp", description: "Desc" }],
  });
  assert.equal(compareIndexLd["@graph"][0]["@type"], "CollectionPage");
  assert.equal(
    compareIndexLd["@graph"][0].url,
    "https://edm.pixelsai.app/en/compare",
  );

  const compareDetailLd = buildCompareDetailJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    slug: "mailchimp",
    title: "Pixel EDM vs Mailchimp",
    description: "Desc",
    homeLabel: "Home",
    compareLabel: "Compare",
    faqItems: [{ question: "Q1", answer: "A1" }],
  });
  assert.deepEqual(
    compareDetailLd["@graph"].map((node) => node["@type"]),
    ["WebPage", "FAQPage", "BreadcrumbList"],
  );
  assert.equal(
    compareDetailLd["@graph"][0].url,
    "https://edm.pixelsai.app/en/compare/mailchimp",
  );
});

test("LocaleToggle 在公开营销路径间切换支持同步跳转到配对语言 URL", async () => {
  const source = await readFile("src/components/locale-switcher.tsx", "utf8");
  assert.ok(source.includes("switchMarketingPathLocale"));
  assert.ok(source.includes("window.location.assign"));
});
