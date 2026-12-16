import { expect, test } from "@playwright/test";

test("未登录公开首页、定价、模板库、对比页与文档中心路由与双语 SEO 校验", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 全量中英文公开路由均返回 200 且不写死 Cache-Control: private
  const publicRoutes200 = [
    "/",
    "/pricing",
    "/docs",
    "/docs/directmail-setup",
    "/docs/resend-setup",
    "/docs/sendgrid-setup",
    "/email-templates",
    "/compare",
    "/compare/mailchimp",
    "/compare/klaviyo",
    "/compare/byo-esp",
    "/en",
    "/en/pricing",
    "/en/docs",
    "/en/docs/directmail-setup",
    "/en/docs/resend-setup",
    "/en/docs/sendgrid-setup",
    "/en/email-templates",
    "/en/compare",
    "/en/compare/mailchimp",
    "/en/compare/klaviyo",
    "/en/compare/byo-esp",
    "/privacy",
    "/terms",
    "/en/privacy",
    "/en/terms",
  ] as const;

  for (const route of publicRoutes200) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect(res.status(), route).toBe(200);
    expect(res.headers()["cache-control"] ?? "", route).not.toContain(
      "private",
    );
  }

  // 非法路由与不存在的 slug 均返回 404
  for (const notFoundRoute of [
    "/unknown-route-check-404",
    "/en/nonexistent",
    "/docs/nonexistent-guide",
    "/en/docs/nonexistent-guide",
    "/compare/nonexistent",
    "/en/compare/nonexistent",
  ]) {
    const res = await request.get(notFoundRoute, { maxRedirects: 0 });
    expect(res.status(), notFoundRoute).toBe(404);
  }

  // 2. 确定性语言解析 + 防伪造请求头校验
  const zhCookieSpoofedEn = await request.get("/", {
    headers: {
      Cookie: "NEXT_LOCALE=en",
      "x-marketing-locale": "en",
    },
  });
  const zhRootHtml = await zhCookieSpoofedEn.text();
  expect(zhRootHtml).toContain('<html lang="zh-CN"');
  expect(zhRootHtml).toContain("用自己的域名");

  const enCookieSpoofedZh = await request.get("/en/compare/mailchimp", {
    headers: {
      Cookie: "NEXT_LOCALE=zh-CN",
      "x-marketing-locale": "zh-CN",
    },
  });
  const enCompareHtml = await enCookieSpoofedZh.text();
  expect(enCompareHtml).toContain('<html lang="en"');
  expect(enCompareHtml).toContain("Pixel EDM vs Mailchimp");

  // 3. 首页中英文 canonical 与 hreflang 互指校验
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("heading", {
      name: /用自己的域名，\s*寄出每一封邮件。/,
      level: 1,
    }),
  ).toBeVisible();
  // Hero 主 CTA 下的风险反转行：三项事实均已在代码中确认。
  await expect(
    page.getByText("无需绑卡 · 凭据加密 · 可随时撤销"),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /^http:\/\/localhost:3100\/?$/,
  );
  await expect(
    page.locator('link[rel="alternate"][hreflang="zh-CN"]'),
  ).toHaveAttribute("href", /^http:\/\/localhost:3100\/?$/);
  await expect(
    page.locator('link[rel="alternate"][hreflang="en"]'),
  ).toHaveAttribute("href", "http://localhost:3100/en");
  await expect(
    page.locator('link[rel="alternate"][hreflang="x-default"]'),
  ).toHaveAttribute("href", /^http:\/\/localhost:3100\/?$/);

  // 首页 JSON-LD 校验（Organization + SoftwareApplication + FAQPage）
  const homeJsonLdText = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(homeJsonLdText).toBeTruthy();
  const homeJsonLd = JSON.parse(homeJsonLdText!);
  expect(
    homeJsonLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["Organization", "SoftwareApplication", "FAQPage"]);
  expect(
    homeJsonLd["@graph"][1].offers.map(
      (offer: { price: string }) => offer.price,
    ),
  ).toEqual(["0", "14.90", "149.90", "44.90", "449.90"]);

  // 折叠问题和搜索引擎读到的问答必须来自同一份数据。
  const questions = page.locator("main details");
  await expect(questions).toHaveCount(6);
  await expect(page.locator("main details[open]")).toHaveCount(0);
  const renderedFaq = await questions.evaluateAll((items) =>
    items.map((item) => ({
      name: item.querySelector("summary")?.textContent,
      answer: item.querySelector("p")?.textContent,
    })),
  );
  expect(
    homeJsonLd["@graph"][2].mainEntity.map(
      (entry: { name: string; acceptedAnswer: { text: string } }) => ({
        name: entry.name,
        answer: entry.acceptedAnswer.text,
      }),
    ),
  ).toEqual(renderedFaq);

  // FAQ 凭据安全条目：答案只引用已实现的加密与权限事实。
  const credentialFaq = page.locator("details").filter({
    hasText: "我的 ESP 密钥如何保存、能否随时撤销、团队里谁能看到？",
  });
  await credentialFaq.locator("summary").click();
  await expect(credentialFaq.locator("p")).toContainText(
    "AES-256-GCM 加密保存",
  );

  // 交互检查 1：发前核对单示例切换 ESP 通道
  const checklist = page.getByTestId("hero-checklist-preview");
  await expect(checklist.getByText("示例预览")).toBeVisible();
  await expect(checklist.getByText("通道已验证")).toBeVisible();
  await expect(checklist.getByText("已锁定，待确认发送")).toBeVisible();
  await checklist.getByRole("tab", { name: "Amazon SES" }).click();
  await expect(checklist.getByText(/Easy DKIM · .*MAIL FROM/)).toBeVisible();
  // SES 与 SendGrid 尚未开放：只展示适配器预览，不得出现“已验证 / 已锁定”等可发送状态。
  await expect(
    checklist.getByRole("tab", { name: "Amazon SES" }),
  ).toContainText("即将开放");
  await expect(checklist.getByText("适配器已内置 · 尚未开放")).toBeVisible();
  await expect(checklist.getByText("通道已验证")).toHaveCount(0);
  await expect(checklist.getByText("已锁定，待确认发送")).toHaveCount(0);
  await checklist.getByRole("tab", { name: "SendGrid" }).click();
  await expect(checklist.getByRole("tab", { name: "SendGrid" })).toContainText(
    "即将开放",
  );
  await expect(checklist.getByText(/Signed Event Webhook/)).toBeVisible();
  await expect(checklist.getByText("适配器已内置 · 尚未开放")).toBeVisible();
  // Resend 已正式开放：与 DirectMail 一样呈现已验证与锁定状态，不再带“即将开放”标签。
  const resendTab = checklist.getByRole("tab", { name: "Resend" });
  await resendTab.click();
  await expect(resendTab).not.toContainText("即将开放");
  await expect(
    checklist.getByText(/Signed Webhook 签名投递回执/),
  ).toBeVisible();
  await expect(checklist.getByText("发件域名 DNS 验证已通过")).toBeVisible();
  await expect(checklist.getByText(/首版暂不支持打开与点击追踪/)).toBeVisible();
  await expect(checklist.getByText("通道已验证")).toBeVisible();
  await expect(checklist.getByText("已锁定，待确认发送")).toBeVisible();
  await expect(checklist.getByText("适配器已内置 · 尚未开放")).toHaveCount(0);
  // 切回 DirectMail 后恢复已验证与锁定状态。
  await checklist.getByRole("tab", { name: "阿里云 DirectMail" }).click();
  await expect(checklist.getByText("通道已验证")).toBeVisible();
  await expect(checklist.getByText("已锁定，待确认发送")).toBeVisible();

  // 交互检查 2：首页 6 套电商模板画廊切换及变量/原始视图切换
  const gallery = page.getByTestId("template-gallery");
  await expect(gallery.getByText(/示例预览/)).toBeVisible();
  await gallery.getByRole("tab", { name: /弃购挽回/ }).click();
  await expect(page.getByTestId("template-preview-subject")).toContainText(
    "手工植鞣帆布托特包",
  );
  await gallery.getByRole("button", { name: "原始模板变量" }).click();
  await expect(page.getByTestId("template-preview-subject")).toContainText(
    "{{product}}",
  );
  await gallery.getByRole("button", { name: "变量填充效果" }).click();

  // 顶栏 5 项与页脚合规检查
  const headerNav = page.locator("header nav");
  await expect(headerNav.getByRole("link")).toHaveCount(5);
  await expect(headerNav.getByRole("link", { name: "首页" })).toHaveAttribute(
    "href",
    "/",
  );
  await expect(headerNav.getByRole("link", { name: "模板" })).toHaveAttribute(
    "href",
    "/email-templates",
  );
  await expect(headerNav.getByRole("link", { name: "对比" })).toHaveAttribute(
    "href",
    "/compare",
  );
  await expect(headerNav.getByRole("link", { name: "定价" })).toHaveAttribute(
    "href",
    "/pricing",
  );
  await expect(headerNav.getByRole("link", { name: "文档" })).toHaveAttribute(
    "href",
    "/docs",
  );

  const footer = page.locator("footer");
  await expect(footer).toBeVisible();
  await expect(footer.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(footer.getByRole("link", { name: "隐私政策" })).toHaveAttribute(
    "href",
    "/privacy",
  );
  await expect(footer.getByRole("link", { name: "服务条款" })).toHaveAttribute(
    "href",
    "/terms",
  );
  await expect(footer.getByRole("link", { name: "邮件模板" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "方案对比" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "套餐定价" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "使用文档" })).toBeVisible();

  // 4. /en 英文首页验证 + 链接保活 + LocaleToggle 跨路径切换（/pricing ⇄ /en/pricing）
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", {
      name: "Every email from your own domain.",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "http://localhost:3100/en",
  );
  await expect(
    page.locator('link[rel="alternate"][hreflang="zh-CN"]'),
  ).toHaveAttribute("href", /^http:\/\/localhost:3100\/?$/);
  await expect(
    page.locator('link[rel="alternate"][hreflang="en"]'),
  ).toHaveAttribute("href", "http://localhost:3100/en");

  const enHeaderNav = page.locator("header nav");
  await expect(
    enHeaderNav.getByRole("link", { name: "Templates" }),
  ).toHaveAttribute("href", "/en/email-templates");
  await expect(
    enHeaderNav.getByRole("link", { name: "Compare" }),
  ).toHaveAttribute("href", "/en/compare");
  await expect(
    enHeaderNav.getByRole("link", { name: "Pricing" }),
  ).toHaveAttribute("href", "/en/pricing");
  await expect(enHeaderNav.getByRole("link", { name: "Docs" })).toHaveAttribute(
    "href",
    "/en/docs",
  );

  // 从 /en/pricing 切换回简体中文，同步跳转到 /pricing
  await enHeaderNav.getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/en\/pricing$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
  await page.waitForURL((url) => url.pathname === "/pricing");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

  // 验证定价数值与切换
  await expect(page.getByTestId("pricing-amount-free")).toHaveText("$0");
  await expect(page.getByTestId("pricing-amount-pro")).toHaveText("$14.90");
  await expect(page.getByTestId("pricing-amount-team")).toHaveText("$44.90");
  await page
    .getByTestId("billing-interval-switch")
    .getByRole("button", { name: /按年计费/ })
    .click();
  await expect(page.getByTestId("pricing-amount-pro")).toHaveText("$12.49");
  await expect(page.getByTestId("pricing-amount-team")).toHaveText("$37.49");

  expect(errors).toEqual([]);
});

test("页脚法律入口：隐私政策与服务条款双语路由、目录锚点与可读版式", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 从中文首页页脚进入隐私政策
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const footer = page.locator("footer");
  await footer.getByRole("link", { name: "隐私政策" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("heading", { name: "隐私政策", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { level: 2, name: "1. 适用范围" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "11. 联系我们" }),
  ).toBeVisible();
  await expect(page.getByText("生效日期", { exact: true })).toBeVisible();
  await expect(page.getByText("2026-12-06")).toBeVisible();
  await expect(page.getByText("Pixel EDM（个人开发者）").first()).toBeVisible();
  await expect(
    page.locator('a[href="mailto:uniqueainn@gmail.com"]').first(),
  ).toBeVisible();
  // Next dev 软导航会保留上一页的 head 标签（旧首页 canonical 仍在），
  // 因此按目标 href 精确断言，避免把 dev 模式残留误判为页面重复输出。
  await expect(
    page.locator('link[rel="canonical"][href="http://localhost:3100/privacy"]'),
  ).toHaveCount(1);
  await expect(
    page.locator(
      'link[rel="alternate"][hreflang="en"][href="http://localhost:3100/en/privacy"]',
    ),
  ).toHaveCount(1);

  // 目录锚点跳到对应章节（H2 编号与目录一致）
  await page
    .getByRole("navigation", { name: "本页目录" })
    .first()
    .getByRole("link", { name: "6. 数据保存与删除" })
    .click();
  await expect(page).toHaveURL(/\/privacy#section-6$/);
  await expect(page.locator("#section-6")).toBeInViewport();

  // 2. 页脚进入服务条款
  await footer.getByRole("link", { name: "服务条款" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(
    page.getByRole("heading", { name: "服务条款", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { level: 2, name: "1. 服务说明" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "14. 条款更新" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "12. 适用法律与争议解决" }),
  ).toBeVisible();
  await expect(page.locator("#section-12")).toContainText("中华人民共和国法律");

  // 3. 语言切换保持在同一法律文档并展示英文版本
  await page.getByRole("button", { name: "切换界面语言" }).click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await page.waitForURL((url) => url.pathname === "/en/terms");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Terms of Service", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "1. Service Description",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "12. Governing Law and Dispute Resolution",
    }),
  ).toBeVisible();
  await expect(page.locator("#section-12")).toContainText(
    "People's Republic of China",
  );
  await expect(
    page.locator(
      'link[rel="canonical"][href="http://localhost:3100/en/terms"]',
    ),
  ).toHaveCount(1);
  await expect(
    footer.getByRole("link", { name: "Privacy Policy" }),
  ).toHaveAttribute("href", "/en/privacy");
  await expect(
    footer.getByRole("link", { name: "Terms of Service" }),
  ).toHaveAttribute("href", "/en/terms");

  await footer.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
  await expect(
    page.getByRole("heading", { name: "Privacy Policy", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "2. Information We Collect" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "11. Contact Us" }),
  ).toBeVisible();

  // 4. 390×844：移动端目录可折叠、无横向溢出、触控目标不小于 44px
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/privacy");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  const mobileToc = page.locator("details").first();
  await expect(mobileToc).toBeVisible();
  const summaryBox = await mobileToc.locator("summary").boundingBox();
  expect(summaryBox!.height).toBeGreaterThanOrEqual(44);
  await mobileToc.locator("summary").click();
  const tocLinkBox = await mobileToc
    .getByRole("link", { name: "2. 我们收集的信息" })
    .boundingBox();
  expect(tocLinkBox!.height).toBeGreaterThanOrEqual(44);
  const footerLinkBox = await page
    .locator("footer")
    .getByRole("link", { name: "隐私政策" })
    .boundingBox();
  expect(footerLinkBox!.height).toBeGreaterThanOrEqual(44);

  // 5. 英文法律页在手机宽度同样无横向溢出
  await page.goto("/en/terms");
  const enOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(enOverflow).toBeLessThanOrEqual(1);

  expect(errors).toEqual([]);
});

test("未登录模板库、对比页、文档中心、OG 图、robots/sitemap、noindex 与工作台鉴权拦截", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 5. 公开模板展示页 /email-templates 与 /en/email-templates
  await page.goto("/email-templates");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("heading", {
      name: "6 套开箱即用的纯文本电商邮件模板",
      level: 1,
    }),
  ).toBeVisible();
  const templatesJsonLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    templatesJsonLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["CollectionPage", "BreadcrumbList"]);
  expect(templatesJsonLd["@graph"][0].hasPart).toHaveLength(6);

  await page.getByRole("button", { name: "转化与履约" }).click();
  await expect(page.getByTestId("template-showcase-subject")).toContainText(
    "手工植鞣帆布托特包",
  );
  await page.getByRole("button", { name: "原始模板变量" }).click();
  await expect(page.getByTestId("template-showcase-subject")).toContainText(
    "{{product}}",
  );
  await page.getByRole("button", { name: "变量填充效果" }).click();

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByTestId("copy-template-sample").click();
  await expect(page.getByTestId("copy-template-sample")).toContainText(
    "已复制纯文本",
  );

  await page.goto("/en/email-templates");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", {
      name: "Six ready-to-edit e-commerce plain-text email templates",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "http://localhost:3100/en/email-templates",
  );

  // 6. 对比总览页与专题页（/compare、/compare/mailchimp、/en/compare/klaviyo）
  await page.goto("/compare");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  const compareIndexLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    compareIndexLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["CollectionPage", "BreadcrumbList"]);

  await page
    .getByRole("link", { name: /Mailchimp/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/compare\/mailchimp$/);
  await expect(
    page.getByRole("heading", {
      name: "卖家邮局（Pixel EDM）vs Mailchimp",
      level: 1,
    }),
  ).toBeVisible();
  const compareDetailLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    compareDetailLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["WebPage", "FAQPage", "BreadcrumbList"]);

  await page.goto("/en/compare/klaviyo");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Pixel EDM vs Klaviyo", level: 1 }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "http://localhost:3100/en/compare/klaviyo",
  );
  await expect(
    page.locator('link[rel="alternate"][hreflang="zh-CN"]'),
  ).toHaveAttribute("href", "http://localhost:3100/compare/klaviyo");

  // 7. 公开文档中心 /docs 与 /en/docs/directmail-setup
  await page.goto("/docs");
  await expect(
    page.getByRole("heading", { name: "使用文档与发信接入指南", level: 1 }),
  ).toBeVisible();
  await page.getByRole("link", { name: "进入 DirectMail 图文教程" }).click();
  await expect(page).toHaveURL(/\/docs\/directmail-setup$/);
  await page.getByRole("button", { name: "切换界面语言" }).click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await page.waitForURL((url) => url.pathname === "/en/docs/directmail-setup");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", {
      name: "DirectMail setup walkthrough",
      level: 1,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: /Flow diagram showing DNS records copied from Alibaba Cloud DirectMail/,
    }),
  ).toBeVisible();

  // 恢复简体中文偏好，避免污染后续复用同上下文的测试
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
  await page.waitForURL((url) => url.pathname === "/docs/directmail-setup");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

  // 8. OpenGraph / Twitter 社交分享图返回 200 PNG
  for (const [route, expectedPrefix] of [
    ["/", "/opengraph-image"],
    ["/pricing", "/pricing/opengraph-image"],
    ["/email-templates", "/email-templates/opengraph-image"],
    ["/compare", "/compare/opengraph-image"],
    ["/compare/mailchimp", "/compare/mailchimp/opengraph-image"],
    ["/docs", "/docs/opengraph-image"],
    ["/docs/directmail-setup", "/docs/directmail-setup/opengraph-image"],
  ] as const) {
    await page.goto(route);
    const ogMetaUrl = await page
      .locator('meta[property="og:image"]')
      .first()
      .getAttribute("content");
    expect(ogMetaUrl, `${route} og:image`).toBeTruthy();
    const ogPathname = new URL(ogMetaUrl!).pathname;
    expect(ogPathname, `${route} og:image pathname`).toMatch(
      new RegExp(`^${expectedPrefix}`),
    );
    const ogRes = await request.get(ogPathname, { maxRedirects: 0 });
    expect(ogRes.status(), ogPathname).toBe(200);
    expect(ogRes.headers()["content-type"], ogPathname).toContain("image/png");
    const ogBody = await ogRes.body();
    expect(Array.from(ogBody.subarray(0, 4)), ogPathname).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
  }

  // 9. 未知路径 404 页面渲染验证（含中文顶层 404 与英文根组 404）
  await page.goto("/unknown-route-check-404");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("heading", { name: "没有找到这个页面", level: 1 }),
  ).toBeVisible();

  await page.goto("/en/nonexistent");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Page not found", level: 1 }),
  ).toBeVisible();

  // 10. robots.txt 与 sitemap.xml 包含新增中英文路由与 hreflang
  const robotsResponse = await request.get("/robots.txt");
  expect(robotsResponse.status()).toBe(200);
  const robotsText = await robotsResponse.text();
  expect(robotsText).toContain("Allow: /pricing");
  expect(robotsText).toContain("Allow: /docs");
  expect(robotsText).toContain("Allow: /email-templates");
  expect(robotsText).toContain("Allow: /compare");
  expect(robotsText).toContain("Allow: /en");
  expect(robotsText).toContain("Disallow: /dashboard");
  expect(robotsText).toContain("Disallow: /templates");
  expect(robotsText).toContain("Sitemap: http://localhost:3100/sitemap.xml");

  const sitemapResponse = await request.get("/sitemap.xml");
  expect(sitemapResponse.status()).toBe(200);
  const sitemapXml = await sitemapResponse.text();
  for (const expectedLoc of [
    "http://localhost:3100/",
    "http://localhost:3100/en",
    "http://localhost:3100/email-templates",
    "http://localhost:3100/en/email-templates",
    "http://localhost:3100/compare",
    "http://localhost:3100/en/compare",
    "http://localhost:3100/compare/mailchimp",
    "http://localhost:3100/en/compare/mailchimp",
    "http://localhost:3100/docs/directmail-setup",
    "http://localhost:3100/en/docs/directmail-setup",
    "http://localhost:3100/docs/resend-setup",
    "http://localhost:3100/en/docs/resend-setup",
    "http://localhost:3100/docs/sendgrid-setup",
    "http://localhost:3100/en/docs/sendgrid-setup",
    "http://localhost:3100/privacy",
    "http://localhost:3100/en/privacy",
    "http://localhost:3100/terms",
    "http://localhost:3100/en/terms",
  ]) {
    expect(sitemapXml).toContain(`<loc>${expectedLoc}</loc>`);
  }
  expect(sitemapXml).toContain('hreflang="x-default"');

  // 11. 非公开系统页输出 noindex, nofollow
  for (const noindexPath of [
    "/setup",
    "/disabled",
    "/forgot-password",
    "/reset-password",
    "/invite/invalid-token",
  ]) {
    await page.goto(noindexPath);
    const robotsMeta = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content");
    expect(robotsMeta, noindexPath).toContain("noindex");
    expect(robotsMeta, noindexPath).toContain("nofollow");
  }

  // 12. 未登录访问拆分后的静态工作台路径均保持 307 跳 /login
  for (const protectedPath of ["/dashboard", "/team", "/settings", "/help"]) {
    const res = await request.get(protectedPath, { maxRedirects: 0 });
    expect(res.status(), protectedPath).toBe(307);
    expect(res.headers()["location"], protectedPath).toMatch(/\/login$/);
  }

  expect(errors).toEqual([]);
});

test("已登录用户停留公开页并展示进入工作台 CTA，双语全部新页面在桌面与手机视口无横向溢出", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 先在标签页 A 匿名访问首页，再在标签页 B 完成登录，验证切回焦点后免刷新同步为已登录态
  await page.goto("/");
  await expect(
    page.locator("header").getByRole("link", { name: "登录" }),
  ).toBeVisible();

  const loginPage = await page.context().newPage();
  await loginPage.goto("/login");
  await loginPage
    .getByLabel("邮箱", { exact: true })
    .fill("owner@example.test");
  await loginPage.getByLabel("密码", { exact: true }).fill("edm-test-password");
  await loginPage.getByRole("button", { name: "登录", exact: true }).click();
  await loginPage.waitForURL((url) => url.pathname === "/dashboard");
  await loginPage.close();

  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.locator("header").getByRole("link", { name: "进入工作台" }),
  ).toHaveAttribute("href", "/dashboard");

  try {
    await page.goto("/onboarding");
    const onboardingRobots = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content");
    expect(onboardingRobots).toContain("noindex");

    const header = page.locator("header");
    for (const publicRoute of [
      "/",
      "/email-templates",
      "/compare",
      "/pricing",
      "/docs",
    ]) {
      const signedInRes = await page.request.get(publicRoute, {
        maxRedirects: 0,
      });
      expect(signedInRes.status(), `已登录 ${publicRoute}`).toBe(200);
      expect(
        signedInRes.headers()["cache-control"] ?? "",
        `已登录 ${publicRoute} Cache-Control`,
      ).not.toContain("private");

      await page.goto(publicRoute);
      await expect(page).toHaveURL(
        new RegExp(`${publicRoute === "/" ? "\\/$" : `${publicRoute}$`}`),
      );
      await expect(
        header.getByRole("link", { name: "进入工作台" }),
      ).toHaveAttribute("href", "/dashboard");
    }

    for (const enRoute of ["/en", "/en/email-templates", "/en/compare"]) {
      const signedInEnRes = await page.request.get(enRoute, {
        maxRedirects: 0,
      });
      expect(signedInEnRes.status(), `已登录 ${enRoute}`).toBe(200);
      expect(
        signedInEnRes.headers()["cache-control"] ?? "",
        `已登录 ${enRoute} Cache-Control`,
      ).not.toContain("private");

      await page.goto(enRoute);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(
        header.getByRole("link", { name: "Open workspace" }),
      ).toHaveAttribute("href", "/dashboard");
    }

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of [
        "/",
        "/en",
        "/email-templates",
        "/en/email-templates",
        "/compare",
        "/compare/mailchimp",
        "/en/compare/mailchimp",
        "/pricing",
        "/en/pricing",
        "/docs",
        "/en/docs/directmail-setup",
      ]) {
        await page.goto(route);
        const metrics = await page.evaluate(async () => {
          await document.fonts.ready;
          const navLinks = Array.from(
            document.querySelectorAll<HTMLElement>(
              "header nav a, footer nav a",
            ),
          ).filter((el) => el.checkVisibility());
          const minHeight = Math.min(
            ...navLinks.map((el) => el.getBoundingClientRect().height),
          );
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            minHeight,
          };
        });
        expect(metrics.overflow, `${route} @ ${width}`).toBeLessThanOrEqual(1);
        if (width <= 640) {
          expect(
            metrics.minHeight,
            `${route} @ ${width}`,
          ).toBeGreaterThanOrEqual(44);
        }
      }
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    // 验证从英文营销页 /en 软导航进入中文工作台时，AppShell 与 <html lang> 同步恢复成员偏好语言
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await header.getByRole("link", { name: "Open workspace" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(
      page
        .getByRole("navigation", { name: "邮局导航" })
        .getByRole("link", { name: "总览" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "退出当前账号" }).click();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
    if ((await page.locator("html").getAttribute("lang")) === "en") {
      await page.getByRole("button", { name: "Switch language" }).click();
      await page.getByRole("menuitem", { name: "简体中文" }).click();
    }
  }

  expect(errors).toEqual([]);
});

test("模板画廊移动端网格、tablist 键盘语义、深色选中态与中文排印", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 390×844：6 个场景在 2×3 网格内全部可见，tablist 不再横向滚动。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const gallery = page.getByTestId("template-gallery");
  const galleryTabs = gallery.getByRole("tab");
  const galleryTablist = gallery.getByRole("tablist");
  await expect(galleryTabs).toHaveCount(6);

  const tabMetrics = await galleryTablist.evaluate((el) => {
    const tabs = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
    const listRect = el.getBoundingClientRect();
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      tabsInside: tabs.every((tab) => {
        const rect = tab.getBoundingClientRect();
        return (
          rect.left >= listRect.left - 1 &&
          rect.right <= listRect.right + 1 &&
          rect.width >= 44
        );
      }),
      firstRowTop: tabs[0]?.getBoundingClientRect().top ?? 0,
      firstRowSecondTop: tabs[1]?.getBoundingClientRect().top ?? 0,
      secondRowTop: tabs[2]?.getBoundingClientRect().top ?? 0,
    };
  });
  expect(tabMetrics.scrollWidth).toBeLessThanOrEqual(
    tabMetrics.clientWidth + 1,
  );
  expect(tabMetrics.tabsInside).toBe(true);
  // 每行两个：第 1、2 个同高，第 3 个换到下一行。
  expect(tabMetrics.firstRowSecondTop).toBe(tabMetrics.firstRowTop);
  expect(tabMetrics.secondRowTop).toBeGreaterThan(tabMetrics.firstRowTop);

  // 2. Roving tabindex：只有当前 tab 进入 Tab 顺序，方向键 / Home / End 切换选中并移动焦点。
  const welcomeTab = gallery.getByRole("tab", { name: /欢迎新客户/ });
  const cartTab = gallery.getByRole("tab", { name: /弃购挽回/ });
  const reviewTab = gallery.getByRole("tab", { name: /评价邀请/ });
  await expect(welcomeTab).toHaveAttribute("tabindex", "0");
  await expect(cartTab).toHaveAttribute("tabindex", "-1");
  await expect(welcomeTab).toHaveAttribute("aria-selected", "true");

  await welcomeTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(cartTab).toBeFocused();
  await expect(cartTab).toHaveAttribute("aria-selected", "true");
  await expect(cartTab).toHaveAttribute("tabindex", "0");
  await expect(welcomeTab).toHaveAttribute("tabindex", "-1");
  await expect(page.getByTestId("template-preview-subject")).toContainText(
    "手工植鞣帆布托特包",
  );

  await page.keyboard.press("End");
  await expect(reviewTab).toBeFocused();
  await expect(reviewTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(welcomeTab).toBeFocused();
  await expect(welcomeTab).toHaveAttribute("aria-selected", "true");

  const galleryPanel = gallery.getByRole("tabpanel");
  await expect(galleryPanel).toHaveAttribute(
    "aria-labelledby",
    (await welcomeTab.getAttribute("id"))!,
  );

  // 3. 发件通道同样是完整 tabs 模式：roving tabindex、aria-controls 与 tabpanel。
  const checklist = page.getByTestId("hero-checklist-preview");
  const directMailTab = checklist.getByRole("tab", {
    name: /阿里云 DirectMail/,
  });
  const sesTab = checklist.getByRole("tab", { name: /Amazon SES/ });
  const checklistPanel = checklist.getByRole("tabpanel");
  await expect(directMailTab).toHaveAttribute("tabindex", "0");
  await expect(sesTab).toHaveAttribute("tabindex", "-1");
  await expect(checklistPanel).toHaveAttribute(
    "aria-labelledby",
    (await directMailTab.getAttribute("id"))!,
  );
  await expect(directMailTab).toHaveAttribute(
    "aria-controls",
    (await checklistPanel.getAttribute("id"))!,
  );

  await directMailTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(sesTab).toBeFocused();
  await expect(sesTab).toHaveAttribute("aria-selected", "true");
  await expect(checklistPanel).toHaveAttribute(
    "aria-labelledby",
    (await sesTab.getAttribute("id"))!,
  );
  // 键盘切换到 SES 后仍保持“即将开放”语义，不出现可发送状态。
  await expect(checklist.getByText("通道已验证")).toHaveCount(0);
  await expect(checklist.getByText("已锁定，待确认发送")).toHaveCount(0);

  // 4. 核对单内部标题降为 H3，不再与页面级 H2 同级。
  await expect(
    page.getByRole("heading", { level: 3, name: "1. 发件通道与域名验证" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "2. 授权名单与自动抑制" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "3. 合规页脚与发前锁定" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "1. 发件通道与域名验证" }),
  ).toHaveCount(0);

  // 5. 中文模板样例不再出现英文式机器空格。
  await welcomeTab.click();
  await expect(page.getByTestId("template-preview-subject")).toContainText(
    "欢迎来到晨雾手作工坊",
  );
  await expect(page.getByTestId("template-preview-body")).toContainText(
    "林敏，你好，",
  );
  await expect(page.getByTestId("template-preview-body")).toContainText(
    "谢谢你关注晨雾手作工坊。",
  );
  await expect(page.getByTestId("template-preview-body")).toContainText(
    "（9折礼遇）",
  );
  await expect(page.getByTestId("template-preview-body")).not.toContainText(
    "林敏 你好",
  );

  await gallery.getByRole("tab", { name: /复购唤醒/ }).click();
  await expect(page.getByTestId("template-preview-subject")).toContainText(
    "好久不见，林敏——备好了一份老客礼遇",
  );

  // 6. “每一封 / 第一封”用 nowrap span 保持完整，1440 与 390 都只占一个行盒。
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const heroKeepTogether = page
      .locator("h1")
      .locator("span")
      .filter({ hasText: "每一封" });
    const closingKeepTogether = page
      .getByRole("heading", { name: /用免费版寄出第一封邮件/ })
      .locator("span")
      .filter({ hasText: "第一封" });
    await expect(heroKeepTogether).toHaveCount(1);
    await expect(closingKeepTogether).toHaveCount(1);
    expect(
      await heroKeepTogether.evaluate((el) => el.getClientRects().length),
      `H1 每一封 @ ${width}`,
    ).toBe(1);
    expect(
      await closingKeepTogether.evaluate((el) => el.getClientRects().length),
      `收口标题 第一封 @ ${width}`,
    ).toBe(1);
  }

  // 7. 营销页 12px 元数据提升到 13px。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const metaFontSizes = await page.evaluate(() => {
    const galleryEl = document.querySelector<HTMLElement>(
      '[data-testid="template-gallery"]',
    )!;
    const checklistEl = document.querySelector<HTMLElement>(
      '[data-testid="hero-checklist-preview"]',
    )!;
    const tabMeta = galleryEl.querySelector<HTMLElement>(
      '[role="tab"] span:last-child',
    )!;
    const hint = Array.from(
      checklistEl.querySelectorAll<HTMLElement>("p"),
    ).find((el) => el.textContent?.includes("点击切换预览"))!;
    const mailLabel = Array.from(
      galleryEl.querySelectorAll<HTMLElement>("p"),
    ).find((el) => el.textContent === "邮件主题")!;
    return {
      tabMeta: getComputedStyle(tabMeta).fontSize,
      hint: getComputedStyle(hint).fontSize,
      mailLabel: getComputedStyle(mailLabel).fontSize,
    };
  });
  expect(metaFontSizes).toEqual({
    tabMeta: "13px",
    hint: "13px",
    mailLabel: "13px",
  });

  // 8. 深色模式下模板 tab 与预览形态切换的选中态比未选中更亮，并带主色指示。
  const selectedState = await page.evaluate(() => {
    const parseLuminance = (value: string) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const [r, g, b] = match[1].split(/[\s,/]+/).map(Number);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const galleryEl = document.querySelector<HTMLElement>(
      '[data-testid="template-gallery"]',
    )!;
    const tablist = galleryEl.querySelector<HTMLElement>('[role="tablist"]')!;
    const selectedTab = tablist.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    )!;
    const modeGroup = galleryEl.querySelector<HTMLElement>('[role="group"]')!;
    const pressedMode = modeGroup.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    )!;

    const measure = (theme: "light" | "dark") => {
      document.documentElement.classList.toggle("dark", theme === "dark");
      const tabSelected = getComputedStyle(selectedTab);
      const list = getComputedStyle(tablist);
      const modeSelected = getComputedStyle(pressedMode);
      const modeGroupStyle = getComputedStyle(modeGroup);
      return {
        tabSelectedLum: parseLuminance(tabSelected.backgroundColor),
        tabListLum: parseLuminance(list.backgroundColor),
        tabShadow: tabSelected.boxShadow,
        modeSelectedLum: parseLuminance(modeSelected.backgroundColor),
        modeGroupLum: parseLuminance(modeGroupStyle.backgroundColor),
        modeShadow: modeSelected.boxShadow,
      };
    };
    const light = measure("light");
    const dark = measure("dark");
    document.documentElement.classList.toggle("dark", false);
    return { light, dark };
  });

  for (const theme of ["light", "dark"] as const) {
    const values = selectedState[theme];
    expect(values.tabSelectedLum).not.toBeNull();
    expect(values.tabListLum).not.toBeNull();
    expect(
      values.tabSelectedLum!,
      `${theme} 模板选中态应比 tablist 更亮`,
    ).toBeGreaterThan(values.tabListLum!);
    expect(values.tabShadow).toContain("inset");
    expect(values.modeSelectedLum).not.toBeNull();
    expect(values.modeGroupLum).not.toBeNull();
    expect(
      values.modeSelectedLum!,
      `${theme} 预览形态选中态应比容器更亮`,
    ).toBeGreaterThan(values.modeGroupLum!);
    expect(values.modeShadow).toContain("inset");
  }

  expect(errors).toEqual([]);
});

test("P3 套餐标记、CTA 目的地、价格脚注与 SES 说明收敛", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 首页三档套餐：上限/限制用中性减号，真正包含项保留绿色对勾。
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const freePlan = page.getByTestId("home-plan-free");
  const proPlan = page.getByTestId("home-plan-pro");
  const teamPlan = page.getByTestId("home-plan-team");
  await expect(freePlan.locator('[data-feature-kind="limit"]')).toHaveCount(4);
  await expect(freePlan.locator('[data-feature-kind="included"]')).toHaveCount(
    0,
  );
  await expect(proPlan.locator('[data-feature-kind="limit"]')).toHaveCount(2);
  await expect(proPlan.locator('[data-feature-kind="included"]')).toHaveCount(
    2,
  );
  await expect(teamPlan.locator('[data-feature-kind="limit"]')).toHaveCount(2);
  await expect(teamPlan.locator('[data-feature-kind="included"]')).toHaveCount(
    2,
  );
  await expect(
    proPlan.locator('[data-feature-kind="limit"] svg').first(),
  ).toHaveClass(/lucide-minus/);
  await expect(
    proPlan.locator('[data-feature-kind="included"] svg').first(),
  ).toHaveClass(/lucide-check/);

  // 明暗主题下 limit == muted-foreground，included == green，两者始终可辨。
  const markerColors = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    document.body.append(probe);
    const readVar = (name: string) => {
      probe.style.color = `var(${name})`;
      return getComputedStyle(probe).color;
    };
    const card = document.querySelector<HTMLElement>(
      '[data-testid="home-plan-pro"]',
    )!;
    const read = () => ({
      limit: getComputedStyle(
        card.querySelector<SVGElement>('[data-feature-kind="limit"] svg')!,
      ).color,
      included: getComputedStyle(
        card.querySelector<SVGElement>('[data-feature-kind="included"] svg')!,
      ).color,
      muted: readVar("--muted-foreground"),
      green: readVar("--green"),
    });
    const light = read();
    document.documentElement.classList.add("dark");
    const dark = read();
    document.documentElement.classList.remove("dark");
    probe.remove();
    return { light, dark };
  });
  for (const theme of ["light", "dark"] as const) {
    expect(markerColors[theme].limit, `${theme} limit 应为 muted`).toBe(
      markerColors[theme].muted,
    );
    expect(markerColors[theme].included, `${theme} included 应为 green`).toBe(
      markerColors[theme].green,
    );
    expect(markerColors[theme].limit).not.toBe(markerColors[theme].included);
  }

  // 2. CTA 与目的地一致：免费注册指向 /register，付费详情指向 /pricing。
  await expect(
    freePlan.getByRole("link", { name: "免费开始使用" }),
  ).toHaveAttribute("href", "/register");
  await expect(
    proPlan.getByRole("link", { name: "了解专业版" }),
  ).toHaveAttribute("href", "/pricing");
  await expect(
    teamPlan.getByRole("link", { name: "了解团队版" }),
  ).toHaveAttribute("href", "/pricing");

  // 3. 免费档不按月续费；价格脚注与对比指南入口到位。
  await expect(freePlan).toContainText("$0");
  await expect(freePlan).toContainText("· 永久免费");
  await expect(freePlan).not.toContainText("/ 月");
  await expect(proPlan).toContainText("$14.90");
  await expect(proPlan).toContainText("/ 月");
  await expect(
    page.getByText(
      "有效客户 = 未归档联系人（与「客户」页的「有效客户」筛选一致）。",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("以上为工作台订阅；ESP 通道费按服务商官方账单另计。"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "阅读两笔账与竞品对比指南" }),
  ).toHaveAttribute("href", "/compare");

  // 4. 通道开放状态收敛：Resend 与 DirectMail 已开放，SES / SendGrid 保留“即将开放”，
  //    接入步骤与 FAQ 保留完整说明。
  await expect(
    page.getByText(
      "点击切换预览不同自有 ESP 通道配置（Resend 已开放 · SES / SendGrid 即将开放）",
    ),
  ).toBeVisible();
  await expect(page.getByText(/待生产验收后分批开放/)).toHaveCount(0);
  await expect(page.getByText(/SES 与 SendGrid 适配器待分批开放/)).toHaveCount(
    0,
  );
  // 落地页明确把 Resend 呈现为已开放通道，而不是“即将开放”。
  await expect(page.getByText(/连接阿里云 DirectMail 或 Resend/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Resend" })).not.toContainText(
    "即将开放",
  );
  await expect(
    page.locator("ol li").filter({ hasText: "连接发信账号" }),
  ).toContainText("当前支持阿里云 DirectMail 与 Resend");
  await expect(
    page.locator("ol li").filter({ hasText: "连接发信账号" }),
  ).toContainText("Amazon SES、SendGrid 适配器已内置、按批次开放");
  const channelFaq = page.locator("details").filter({
    hasText: "软件订阅费用包含 ESP 发信通道费用吗？",
  });
  await expect(channelFaq.locator("p")).toContainText(
    "当前支持阿里云 DirectMail 与 Resend",
  );
  await expect(channelFaq.locator("p")).toContainText(
    "Amazon SES、SendGrid 适配器已内置、按批次开放",
  );

  // 5. 模板预览页脚的“退订”是占位文本，不再带链接样式。
  const footerPreview = page
    .getByTestId("email-outbound-footer-preview")
    .first();
  const unsubscribePlaceholder = footerPreview.getByText("Unsubscribe / 退订");
  await expect(unsubscribePlaceholder).toHaveCount(1);
  const unsubscribeStyle = await unsubscribePlaceholder.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      textDecorationLine: style.textDecorationLine,
      cursor: style.cursor,
      insideLink: Boolean(el.closest("a")),
    };
  });
  expect(unsubscribeStyle.textDecorationLine).toBe("none");
  expect(unsubscribeStyle.cursor).toBe("default");
  expect(unsubscribeStyle.insideLink).toBe(false);

  // 6. 英文首页同步：短 CTA、免费永久、脚注与本地化对比链接。
  await page.goto("/en");
  await expect(
    freePlan.getByRole("link", { name: "Start free" }),
  ).toHaveAttribute("href", "/register");
  await expect(
    proPlan.getByRole("link", { name: "See Pro plan" }),
  ).toHaveAttribute("href", "/en/pricing");
  await expect(
    teamPlan.getByRole("link", { name: "See Team plan" }),
  ).toHaveAttribute("href", "/en/pricing");
  await expect(freePlan).toContainText("· free forever");
  await expect(freePlan).not.toContainText("/ mo");
  await expect(
    page.getByText(
      "Active contacts = non-archived contacts (same as the Active contacts filter on the Contacts page).",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "See how the two-bill model compares" }),
  ).toHaveAttribute("href", "/en/compare");

  // 英文落地页同步：Resend 呈现为已开放，并如实说明不提供打开与点击追踪。
  await expect(
    page.getByText(/Send through Alibaba Cloud DirectMail or Resend/),
  ).toBeVisible();
  const enChecklist = page.getByTestId("hero-checklist-preview");
  const enResendTab = enChecklist.getByRole("tab", { name: "Resend" });
  await expect(enResendTab).not.toContainText("Coming soon");
  await enResendTab.click();
  await expect(
    enChecklist.getByText(/Signed webhook delivery receipts/),
  ).toBeVisible();
  await expect(
    enChecklist.getByText(/Open and click tracking are not supported/),
  ).toBeVisible();
  await expect(
    enChecklist.getByText("Verified", { exact: true }),
  ).toBeVisible();
  await expect(
    enChecklist.getByText("Locked · Ready to confirm", { exact: true }),
  ).toBeVisible();
  // SES / SendGrid 标签仍保留“Coming soon”，Resend 标签已移除。
  await expect(
    enChecklist.getByRole("tab", { name: "Amazon SES" }),
  ).toContainText("Coming soon");
  await expect(
    enChecklist.getByRole("tab", { name: "SendGrid" }),
  ).toContainText("Coming soon");
  await expect(enResendTab).not.toContainText("Coming soon");

  // 7. /pricing 同样区分“包含”与“上限/不含”，免费 CTA 与目的地保持一致。
  await page.goto("/pricing");
  const pricingFree = page.getByTestId("pricing-card-free");
  const pricingPro = page.getByTestId("pricing-card-pro");
  const pricingTeam = page.getByTestId("pricing-card-team");
  await expect(pricingFree.locator('[data-feature-kind="limit"]')).toHaveCount(
    5,
  );
  await expect(
    pricingFree.locator('[data-feature-kind="included"]'),
  ).toHaveCount(0);
  await expect(
    pricingPro.locator('[data-feature-kind="included"]'),
  ).toHaveCount(3);
  await expect(pricingPro.locator('[data-feature-kind="limit"]')).toHaveCount(
    2,
  );
  await expect(
    pricingPro
      .locator('li[data-feature-kind="limit"]')
      .filter({ hasText: "单人使用（不含团队成员邀请）" }),
  ).toHaveCount(1);
  await expect(
    pricingTeam.locator('[data-feature-kind="included"]'),
  ).toHaveCount(3);
  await expect(
    pricingFree.getByRole("link", { name: "免费开始使用" }),
  ).toHaveAttribute("href", "/register");
  await expect(
    pricingPro.getByRole("link", { name: "注册后在设置中升级" }),
  ).toHaveAttribute("href", "/register?next=/settings");
  await expect(page.getByText("DirectMail 已上线 · 多通道已适配")).toHaveCount(
    0,
  );

  expect(errors).toEqual([]);
});

test("移动端单行头部、折叠菜单键盘行为与定价三档同卡对比", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 390×844：头部收敛为 56–64px 单行，主导航与切换项收进菜单。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const header = page.locator("header");
  const headerBox = await header.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(headerBox!.height).toBeGreaterThanOrEqual(56);
  expect(headerBox!.height).toBeLessThanOrEqual(64);

  const brandBox = await header.locator("a").first().boundingBox();
  expect(brandBox!.height).toBeGreaterThanOrEqual(44);

  const registerCta = header.getByRole("link", { name: "免费开始" });
  await expect(registerCta).toBeVisible();
  const ctaBox = await registerCta.boundingBox();
  expect(ctaBox!.height).toBeGreaterThanOrEqual(44);

  const menuButton = header.getByRole("button", { name: "导航菜单" });
  await expect(menuButton).toBeVisible();
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton).toHaveAttribute(
    "aria-controls",
    "marketing-mobile-menu",
  );
  const menuPanel = page.locator("#marketing-mobile-menu");
  await expect(menuPanel).toBeHidden();
  await expect(header.locator("nav")).toBeHidden();

  const menuBox = await menuButton.boundingBox();
  expect(menuBox!.width).toBeGreaterThanOrEqual(44);
  expect(menuBox!.height).toBeGreaterThanOrEqual(44);

  // 2. 菜单可键盘操作：展开内容、Esc 关闭并把焦点交还触发器。
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await expect(menuPanel).toBeVisible();
  await expect(menuPanel.getByRole("link", { name: "模板" })).toBeVisible();
  await expect(menuPanel.getByRole("link", { name: "登录" })).toBeVisible();
  const localeToggle = menuPanel.getByRole("button", {
    name: "切换界面语言",
  });
  await expect(localeToggle).toBeVisible();
  await expect(
    menuPanel.getByRole("button", { name: "切换主题" }),
  ).toBeVisible();
  const localeBox = await localeToggle.boundingBox();
  expect(localeBox!.height).toBeGreaterThanOrEqual(44);

  await menuPanel.getByRole("link", { name: "模板" }).focus();
  await page.keyboard.press("Escape");
  await expect(menuPanel).toBeHidden();
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton).toBeFocused();

  // 平板英文导航保持单行，展开时切到桌面再返回不应留下悬浮菜单。
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/en");
  const tabletMenu = header.getByRole("button", { name: "Navigation menu" });
  await tabletMenu.click();
  await expect(menuPanel).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(header.locator("nav")).toBeVisible();
  await expect(
    header.locator("[aria-controls='marketing-mobile-menu']"),
  ).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(menuPanel).toBeHidden();
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(64);

  // 3. 中英文页面在 320/360/390 与 640×360 横屏均无横向溢出。
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ["/", "/en", "/pricing", "/en/pricing"]) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${route} @ ${width}`).toBeLessThanOrEqual(1);
    }
  }

  await page.setViewportSize({ width: 640, height: 360 });
  for (const route of ["/", "/en"]) {
    await page.goto(route);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${route} @ 640x360`).toBeLessThanOrEqual(1);
    const landscapeHeader = await header.boundingBox();
    expect(landscapeHeader!.height).toBeGreaterThanOrEqual(56);
    expect(landscapeHeader!.height).toBeLessThanOrEqual(64);
  }

  // 4. /pricing ≤640px：三档同卡呈现，横向表格不再出现。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pricing");
  const cards = page.getByTestId("pricing-comparison-cards");
  await expect(cards).toBeVisible();
  await expect(page.locator("table")).toBeHidden();
  const contactsCard = cards
    .locator("dl > div")
    .filter({ hasText: "有效客户上限（未归档）" });
  await expect(contactsCard).toHaveCount(1);
  await expect(contactsCard).toContainText("免费版");
  await expect(contactsCard).toContainText("专业版");
  await expect(contactsCard).toContainText("团队版");
  await expect(contactsCard).toContainText("500 位");
  await expect(contactsCard).toContainText("5,000 位");
  await expect(contactsCard).toContainText("25,000 位");

  // 英文长文案在 320 宽不溢出，三档仍同卡。
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/en/pricing");
  await expect(page.getByTestId("pricing-comparison-cards")).toBeVisible();
  await expect(page.locator("table")).toBeHidden();
  const enContactsCard = page
    .getByTestId("pricing-comparison-cards")
    .locator("dl > div")
    .filter({ hasText: "Active contacts (non-archived)" });
  await expect(enContactsCard).toContainText("Free");
  await expect(enContactsCard).toContainText("Pro");
  await expect(enContactsCard).toContainText("Team");

  // 5. 1440×900：保留桌面表格，隐藏移动卡片。
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/pricing");
  await expect(page.locator("table")).toBeVisible();
  await expect(page.getByTestId("pricing-comparison-cards")).toBeHidden();

  expect(errors).toEqual([]);
});
