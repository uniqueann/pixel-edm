import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import {
  HELP_SECTION_IDS,
  getAdjacentHelpSections,
  getDirectMailGuide,
  getHelpSectionBySlug,
  getHelpSections,
  searchHelpSections,
  stripInlineCodeTicks,
} from "../src/features/help/docs-data.ts";
import { EDM_PLAN_CATALOG } from "../src/lib/billing/edm-plan-catalog.ts";
import {
  buildDocsArticleJsonLd,
  buildDocsIndexJsonLd,
  buildHomeJsonLd,
  buildPricingJsonLd,
  serializeJsonLd,
} from "../src/lib/json-ld.ts";
import { PUBLIC_DOC_SLUGS } from "../src/lib/seo.ts";

const CJK_REGEX = /[\u4e00-\u9fff]/;

test("PUBLIC_DOC_SLUGS 与 HELP_SECTION_IDS 严格一致且双语帮助正文完整", async () => {
  assert.deepEqual([...PUBLIC_DOC_SLUGS], [...HELP_SECTION_IDS]);

  const zhSections = getHelpSections("zh-CN");
  const enSections = getHelpSections("en");

  assert.equal(zhSections.length, 11);
  assert.equal(enSections.length, 11);

  for (const section of zhSections) {
    assert.ok(section.title.trim().length > 0);
    assert.ok(section.summary.trim().length > 0);
    assert.ok(section.readingMinutes > 0);
    assert.ok(section.keywords.length > 0);
    if (section.slug !== "directmail-setup") {
      const hasBody =
        Boolean(section.intro) ||
        Boolean(section.steps?.length) ||
        Boolean(section.bullets?.length);
      assert.ok(hasBody, `zh-CN 章节 ${section.slug} 必须有正文`);
    }
  }

  // 中文角色描述须与团队权限真源完全同步
  const zhRoles = getHelpSectionBySlug("roles", "zh-CN");
  assert.ok(zhRoles && zhRoles.bullets);
  const roleDescriptionsSource = await readFile(
    "src/features/team/role-descriptions.ts",
    "utf8",
  );
  for (const bullet of zhRoles.bullets) {
    const descriptionBody = bullet.split("：").slice(1).join("：");
    assert.ok(
      roleDescriptionsSource.includes(descriptionBody),
      `role-descriptions.ts 应包含角色描述: ${descriptionBody}`,
    );
  }

  // 英文模式正文必须地道完整且零中文字符残留
  for (const section of enSections) {
    const texts = [
      section.title,
      section.summary,
      section.targetRoleLabel,
      section.intro ?? "",
      section.note ?? "",
      section.warning ?? "",
      ...(section.steps ?? []),
      ...(section.bullets ?? []),
      ...(section.links?.map((l) => l.label) ?? []),
      ...section.keywords,
    ];
    for (const value of texts) {
      assert.equal(
        CJK_REGEX.test(value),
        false,
        `en 章节 ${section.slug} 不得包含中文字符: ${value}`,
      );
    }
  }

  // 英文搜索 "SendGrid" 须精确匹配 overview 与 sendgrid-future 两章（与 E2E 一致）
  const sendgridHits = searchHelpSections(enSections, "SendGrid", "en");
  assert.deepEqual(
    sendgridHits.map((item) => item.slug),
    ["overview", "sendgrid-future"],
  );

  // Resend 章节双语正文与搜索命中须同时存在，且不与 DirectMail 指南混淆
  const zhResend = getHelpSectionBySlug("resend-setup", "zh-CN");
  const enResend = getHelpSectionBySlug("resend-setup", "en");
  assert.ok(zhResend?.steps?.length && zhResend.steps.length === 6);
  assert.ok(enResend?.steps?.length && enResend.steps.length === 6);
  assert.ok(
    searchHelpSections(enSections, "Resend", "en").some(
      (item) => item.slug === "resend-setup",
    ),
  );

  const adj = getAdjacentHelpSections("directmail-setup", "en");
  assert.equal(adj.prev?.slug, "onboarding");
  assert.equal(adj.next?.slug, "directmail-channel");
});

test("DirectMail 图解双语文案与明暗两套 SVG 文件全部就绪", async () => {
  const zhGuide = getDirectMailGuide("zh-CN");
  const enGuide = getDirectMailGuide("en");

  assert.equal(zhGuide.heading, "阿里云 DirectMail 发信配置");
  assert.equal(zhGuide.requiredSteps.length, 6);
  assert.equal(zhGuide.advancedSteps.length, 2);
  assert.equal(enGuide.requiredSteps.length, 6);
  assert.equal(enGuide.advancedSteps.length, 2);

  for (const field of [
    enGuide.heading,
    enGuide.lead,
    enGuide.securityWarning,
    enGuide.stage1Title,
    enGuide.stage2Title,
    enGuide.acceptanceTitle,
    ...enGuide.chips,
    ...enGuide.acceptanceSteps,
    ...enGuide.requiredSteps.flatMap((s) => [
      s.title,
      s.place,
      s.description,
      s.done,
      ...s.actions,
      s.illustration?.alt ?? "",
      s.illustration?.caption ?? "",
    ]),
    ...enGuide.advancedSteps.flatMap((s) => [
      s.title,
      s.place,
      s.description,
      s.done,
      ...s.actions,
      s.illustration?.alt ?? "",
      s.illustration?.caption ?? "",
    ]),
  ]) {
    assert.equal(
      CJK_REGEX.test(field),
      false,
      `en DirectMail 指南不得包含中文: ${field}`,
    );
  }

  const svgPaths = new Set();
  for (const guide of [zhGuide, enGuide]) {
    for (const step of [...guide.requiredSteps, ...guide.advancedSteps]) {
      if (step.illustration) {
        svgPaths.add(step.illustration.lightSrc);
        svgPaths.add(step.illustration.darkSrc);
      }
    }
  }
  assert.equal(svgPaths.size, 8);

  for (const publicPath of svgPaths) {
    const filePath = path.join(process.cwd(), "public", publicPath);
    await access(filePath);
    const svg = await readFile(filePath, "utf8");
    assert.ok(svg.includes('viewBox="0 0 960 300"'), `${publicPath} 尺寸正确`);
  }

  assert.equal(
    stripInlineCodeTicks("使用 `send.example.com` 验证"),
    "使用 send.example.com 验证",
  );
});

test("JSON-LD 构建器安全转义并严格同步 EDM_PLAN_CATALOG 报价", () => {
  const escaped = serializeJsonLd({ danger: "</script><script>alert(1)" });
  assert.equal(escaped.includes("<"), false);
  assert.deepEqual(JSON.parse(escaped), {
    danger: "</script><script>alert(1)",
  });

  const homeLd = buildHomeJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "zh-CN",
    organizationName: "卖家邮局",
    appName: "卖家邮局",
    appDescription: "测试描述",
    faqItems: [{ question: "Q1", answer: "A1" }],
    plans: EDM_PLAN_CATALOG,
  });
  const homeGraph = homeLd["@graph"];
  assert.equal(homeGraph.length, 3);
  assert.equal(homeGraph[0]["@type"], "Organization");
  assert.equal(homeGraph[1]["@type"], "SoftwareApplication");
  assert.equal(homeGraph[2]["@type"], "FAQPage");
  assert.deepEqual(
    homeGraph[1].offers.map((o) => o.price),
    ["0", "14.90", "149.90", "44.90", "449.90"],
  );

  const pricingLd = buildPricingJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    appName: "Pixel EDM",
    pageDescription: "Pricing desc",
    faqItems: [{ question: "Q", answer: "A" }],
    plans: EDM_PLAN_CATALOG,
  });
  assert.equal(pricingLd["@graph"][0]["@type"], "SoftwareApplication");
  assert.equal(pricingLd["@graph"][1]["@type"], "FAQPage");

  const docsIndexLd = buildDocsIndexJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    title: "Docs",
    description: "Docs desc",
    homeLabel: "Home",
    docsLabel: "Docs",
    sections: getHelpSections("en"),
  });
  assert.equal(docsIndexLd["@graph"][0]["@type"], "CollectionPage");
  assert.equal(docsIndexLd["@graph"][0].hasPart.length, 11);
  assert.equal(docsIndexLd["@graph"][1]["@type"], "BreadcrumbList");

  const article = getHelpSectionBySlug("directmail-setup", "en");
  assert.ok(article);
  const articleLd = buildDocsArticleJsonLd({
    siteOrigin: "https://edm.pixelsai.app",
    locale: "en",
    title: article.title,
    description: article.summary,
    slug: article.slug,
    homeLabel: "Home",
    docsLabel: "Docs",
    keywords: article.keywords,
    organizationName: "Pixel EDM",
  });
  assert.equal(articleLd["@graph"][0]["@type"], "TechArticle");
  assert.equal(articleLd["@graph"][1]["@type"], "BreadcrumbList");
  assert.equal(articleLd["@graph"][1].itemListElement.length, 3);
});

test("非公开系统页显式声明 noindex 且退订页保留既有配置", async () => {
  const noindexFiles = [
    "src/app/(app)/setup/page.tsx",
    "src/app/(app)/(auth)/disabled/page.tsx",
    "src/app/(app)/(auth)/forgot-password/page.tsx",
    "src/app/(app)/(auth)/reset-password/page.tsx",
    "src/app/(app)/(auth)/invite/[token]/page.tsx",
    "src/app/(app)/(auth)/onboarding/page.tsx",
  ];

  for (const file of noindexFiles) {
    const content = await readFile(file, "utf8");
    assert.match(
      content,
      /robots:\s*\{\s*index:\s*false,\s*follow:\s*false/,
      `${file} 必须声明 robots: { index: false, follow: false }`,
    );
  }

  const unsubscribe = await readFile(
    "src/app/(app)/unsubscribe/[token]/page.tsx",
    "utf8",
  );
  assert.match(
    unsubscribe,
    /robots:\s*\{\s*index:\s*false,\s*follow:\s*false,\s*noarchive:\s*true\s*\}/,
  );
});
