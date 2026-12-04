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
    "/email-templates",
    "/compare",
    "/compare/mailchimp",
    "/compare/klaviyo",
    "/compare/byo-esp",
    "/en",
    "/en/pricing",
    "/en/docs",
    "/en/docs/directmail-setup",
    "/en/email-templates",
    "/en/compare",
    "/en/compare/mailchimp",
    "/en/compare/klaviyo",
    "/en/compare/byo-esp",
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
  expect(zhRootHtml).toContain("连接你的发信通道");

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
      name: "连接你的发信通道，让每一封客户邮件都发得踏实。",
      level: 1,
    }),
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

  // 交互检查 1：Hero 发前核对单示例切换 ESP 通道
  const checklist = page.getByTestId("hero-checklist-preview");
  await expect(checklist.getByText("示例预览")).toBeVisible();
  await checklist.getByRole("tab", { name: "Amazon SES" }).click();
  await expect(checklist.getByText(/Easy DKIM · .*MAIL FROM/)).toBeVisible();
  await checklist.getByRole("tab", { name: "SendGrid" }).click();
  await expect(checklist.getByText(/Signed Event Webhook/)).toBeVisible();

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
  await expect(
    footer.getByRole("link", { name: /隐私|条款|Privacy|Terms/ }),
  ).toHaveCount(0);
  await expect(footer.getByRole("link", { name: "邮件模板" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "方案对比" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "套餐定价" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "使用文档" })).toBeVisible();

  // 4. /en 英文首页验证 + 链接保活 + LocaleToggle 跨路径切换（/pricing ⇄ /en/pricing）
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", {
      name: "Connect your own sending channel and ship every customer email with confidence.",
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
  await expect(page).toHaveURL(/\/pricing$/);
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
  await expect(page).toHaveURL(/\/en\/docs\/directmail-setup$/);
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
  await expect(page).toHaveURL(/\/docs\/directmail-setup$/);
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
  await expect(loginPage).toHaveURL(/\/dashboard$/);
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
