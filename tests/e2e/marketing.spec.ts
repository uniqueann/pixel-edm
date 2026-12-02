import { expect, test } from "@playwright/test";

test("未登录公开首页、定价页、文档中心、OG 图、JSON-LD、noindex 与工作台鉴权拦截", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. 未登录访问 / 直接返回 200，且 proxy 未写死 Cache-Control: private, no-store
  const rootResponse = await request.get("/", { maxRedirects: 0 });
  expect(rootResponse.status()).toBe(200);
  const rootCacheControl = rootResponse.headers()["cache-control"] ?? "";
  expect(rootCacheControl).not.toContain("private");

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", {
      name: "连接你的发信通道，让每一封客户邮件都发得踏实。",
      level: 1,
    }),
  ).toBeVisible();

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

  // 交互检查 2：6 套电商模板画廊切换及变量/原始视图切换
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

  // 顶栏与页脚合规：包含文档入口，不出现 mailto / 隐私 / 服务条款死链
  const headerNav = page.locator("header nav");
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
  await expect(footer.getByRole("link", { name: "套餐定价" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "使用文档" })).toBeVisible();

  // 2. 未登录访问 /pricing 返回 200、JSON-LD 合法且月/年付切换生效
  const pricingResponse = await request.get("/pricing", { maxRedirects: 0 });
  expect(pricingResponse.status()).toBe(200);
  const pricingCacheControl = pricingResponse.headers()["cache-control"] ?? "";
  expect(pricingCacheControl).not.toContain("private");

  await page.goto("/pricing");
  await expect(page.getByTestId("pricing-amount-free")).toHaveText("$0");
  await expect(page.getByTestId("pricing-amount-pro")).toHaveText("$14.90");
  await expect(page.getByTestId("pricing-amount-team")).toHaveText("$44.90");
  const pricingJsonLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    pricingJsonLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["SoftwareApplication", "FAQPage"]);

  await page
    .getByTestId("billing-interval-switch")
    .getByRole("button", { name: /按年计费/ })
    .click();
  await expect(page.getByTestId("pricing-amount-pro")).toHaveText("$12.49");
  await expect(page.getByTestId("pricing-amount-team")).toHaveText("$37.49");
  await expect(page.getByTestId("pricing-note-pro")).toContainText("$149.90");
  await expect(page.getByTestId("pricing-note-team")).toContainText("$449.90");

  // 3. 公开文档中心 /docs 与 /docs/[slug]（匿名返回 200，无效 slug 返回 404，JSON-LD 合法）
  const docsResponse = await request.get("/docs", { maxRedirects: 0 });
  expect(docsResponse.status()).toBe(200);
  expect(docsResponse.headers()["cache-control"] ?? "").not.toContain(
    "private",
  );

  await page.goto("/docs");
  await expect(
    page.getByRole("heading", { name: "使用文档与发信接入指南", level: 1 }),
  ).toBeVisible();
  const docsIndexJsonLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    docsIndexJsonLd["@graph"].map((node: { "@type": string }) => node["@type"]),
  ).toEqual(["CollectionPage", "BreadcrumbList"]);

  await page.getByRole("link", { name: "进入 DirectMail 图文教程" }).click();
  await expect(page).toHaveURL(/\/docs\/directmail-setup$/);
  await expect(
    page.getByRole("heading", { name: "图解开通 DirectMail", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /发信子域名的 DNS 记录/ }),
  ).toBeVisible();
  const docsArticleJsonLd = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent())!,
  );
  expect(
    docsArticleJsonLd["@graph"].map(
      (node: { "@type": string }) => node["@type"],
    ),
  ).toEqual(["TechArticle", "BreadcrumbList"]);

  const invalidDocResponse = await request.get("/docs/nonexistent-guide", {
    maxRedirects: 0,
  });
  expect(invalidDocResponse.status()).toBe(404);

  // 4. OpenGraph / Twitter 社交分享图返回 200 PNG（含首页、定价与文档子路由自动哈希路径）
  for (const ogPath of ["/opengraph-image", "/twitter-image"]) {
    const ogResponse = await request.get(ogPath, { maxRedirects: 0 });
    expect(ogResponse.status(), ogPath).toBe(200);
    expect(ogResponse.headers()["content-type"], ogPath).toContain("image/png");
    const body = await ogResponse.body();
    expect(Array.from(body.subarray(0, 4)), ogPath).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
  }

  for (const [route, expectedPrefix] of [
    ["/", "/opengraph-image"],
    ["/pricing", "/pricing/opengraph-image"],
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

  // 5. 未知一级路径返回标准 404（不再 307 跳 /login）
  const notFoundResponse = await request.get("/unknown-route-check-404", {
    maxRedirects: 0,
  });
  expect(notFoundResponse.status()).toBe(404);
  await page.goto("/unknown-route-check-404");
  await expect(
    page.getByRole("heading", { name: "没有找到这个页面", level: 1 }),
  ).toBeVisible();

  // 6. robots.txt 与 sitemap.xml 返回 200 并包含 /docs 与核心指南
  const robotsResponse = await request.get("/robots.txt");
  expect(robotsResponse.status()).toBe(200);
  const robotsText = await robotsResponse.text();
  expect(robotsText).toContain("Allow: /pricing");
  expect(robotsText).toContain("Allow: /docs");
  expect(robotsText).toContain("Disallow: /dashboard");
  expect(robotsText).toContain("Disallow: /settings");
  expect(robotsText).toContain("Sitemap: http://localhost:3100/sitemap.xml");

  const sitemapResponse = await request.get("/sitemap.xml");
  expect(sitemapResponse.status()).toBe(200);
  const sitemapXml = await sitemapResponse.text();
  expect(sitemapXml).toContain("<loc>http://localhost:3100/</loc>");
  expect(sitemapXml).toContain("<loc>http://localhost:3100/pricing</loc>");
  expect(sitemapXml).toContain("<loc>http://localhost:3100/docs</loc>");
  expect(sitemapXml).toContain(
    "<loc>http://localhost:3100/docs/directmail-setup</loc>",
  );

  // 7. 非公开系统页输出 noindex, nofollow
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

  // 8. 未登录访问拆分后的静态工作台路径均保持 307 跳 /login
  for (const protectedPath of ["/dashboard", "/team", "/settings", "/help"]) {
    const res = await request.get(protectedPath, { maxRedirects: 0 });
    expect(res.status(), protectedPath).toBe(307);
    expect(res.headers()["location"], protectedPath).toMatch(/\/login$/);
  }

  expect(errors).toEqual([]);
});

test("已登录用户停留公开页并展示进入工作台 CTA，双语文档与移动视口无溢出", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill("owner@example.test");
  await page.getByLabel("密码", { exact: true }).fill("edm-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  try {
    // 校验已登录才能访问的 /onboarding 也输出 noindex
    await page.goto("/onboarding");
    const onboardingRobots = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content");
    expect(onboardingRobots).toContain("noindex");

    // 1. 已登录访问 /、/pricing、/docs 均停留公开页，顶栏 CTA 为「进入工作台」
    const header = page.locator("header");
    for (const publicRoute of ["/", "/pricing", "/docs"]) {
      await page.goto(publicRoute);
      await expect(page).toHaveURL(
        new RegExp(`${publicRoute === "/" ? "\\/$" : `${publicRoute}$`}`),
      );
      await expect(
        header.getByRole("link", { name: "进入工作台" }),
      ).toHaveAttribute("href", "/dashboard");
    }

    // 2. 公开页切换英文并验证 /docs 与 /docs/directmail-setup 完整英文正文及零横向溢出
    await page.goto("/docs");
    await page.getByRole("button", { name: "切换界面语言" }).click();
    await page.getByRole("menuitem", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", {
        name: "Documentation & Sending Guides",
        level: 1,
      }),
    ).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Open workspace" }),
    ).toBeVisible();

    await page.goto("/docs/directmail-setup");
    await expect(
      page.getByRole("heading", {
        name: "DirectMail setup walkthrough",
        level: 1,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/Detailed tutorial body content is currently available/),
    ).toHaveCount(0);
    await expect(
      page.getByRole("img", {
        name: /Flow diagram showing DNS records copied from Alibaba Cloud DirectMail/,
      }),
    ).toBeVisible();

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of [
        "/",
        "/pricing",
        "/docs",
        "/docs/directmail-setup",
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

    // 恢复简体中文与桌面视口，并从公开页进入工作台验证后退出
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name: "Switch language" }).click();
    await page.getByRole("menuitem", { name: "简体中文" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

    await header.getByRole("link", { name: "进入工作台" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.getByRole("button", { name: "退出当前账号" }).click();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    // 若中途异常退出仍停留在英文，尽量复位以免污染后续用例
    if ((await page.locator("html").getAttribute("lang")) === "en") {
      await page.getByRole("button", { name: "Switch language" }).click();
      await page.getByRole("menuitem", { name: "简体中文" }).click();
    }
  }

  expect(errors).toEqual([]);
});
