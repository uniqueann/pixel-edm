/** Schema.org JSON-LD 结构化数据构建器（纯 TypeScript，无运行时路径别名依赖，供页面与单测共用）。 */

export type JsonLdFaqItem = {
  question: string;
  answer: string;
};

export type JsonLdPlanSpec = {
  monthlyUsd: number;
  yearlyUsd: number;
};

export type JsonLdPlanMap = {
  free: JsonLdPlanSpec;
  pro: JsonLdPlanSpec;
  team: JsonLdPlanSpec;
};

export type JsonLdDocSummary = {
  slug: string;
  title: string;
  summary: string;
  keywords?: readonly string[];
};

export type JsonLdTemplateSummary = {
  key: string;
  name: string;
  description: string;
};

export type JsonLdCompareSummary = {
  slug: string;
  title: string;
  description: string;
};

function stripTicks(text: string): string {
  return text.replace(/`([^`]+)`/g, "$1");
}

function formatSchemaPrice(amount: number): string {
  return amount === 0 ? "0" : amount.toFixed(2);
}

function localizedUrl(
  siteOrigin: string,
  basePath: string,
  locale: string,
): string {
  const isEn = locale === "en";
  if (basePath === "/") {
    return isEn ? `${siteOrigin}/en` : `${siteOrigin}/`;
  }
  return isEn ? `${siteOrigin}/en${basePath}` : `${siteOrigin}${basePath}`;
}

/** 将 JSON-LD 对象安全序列化为内联脚本内容，转义 `<` 防止 XSS 闭合注入。 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** 根据 EDM_PLAN_CATALOG 构建 Schema.org Offer 列表（含 Free 与 Pro/Team 月付/年付）。 */
export function buildPlanOffers(
  plans: JsonLdPlanMap,
  siteOrigin: string,
  locale = "zh-CN",
) {
  const pricingUrl = localizedUrl(siteOrigin, "/pricing", locale);
  return [
    {
      "@type": "Offer",
      name: "Pixel EDM Free",
      price: formatSchemaPrice(plans.free.monthlyUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pricingUrl,
    },
    {
      "@type": "Offer",
      name: "Pixel EDM Pro (Monthly)",
      price: formatSchemaPrice(plans.pro.monthlyUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pricingUrl,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: formatSchemaPrice(plans.pro.monthlyUsd),
        priceCurrency: "USD",
        unitCode: "MON",
        billingDuration: 1,
      },
    },
    {
      "@type": "Offer",
      name: "Pixel EDM Pro (Yearly)",
      price: formatSchemaPrice(plans.pro.yearlyUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pricingUrl,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: formatSchemaPrice(plans.pro.yearlyUsd),
        priceCurrency: "USD",
        unitCode: "ANN",
        billingDuration: 1,
      },
    },
    {
      "@type": "Offer",
      name: "Pixel EDM Team (Monthly)",
      price: formatSchemaPrice(plans.team.monthlyUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pricingUrl,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: formatSchemaPrice(plans.team.monthlyUsd),
        priceCurrency: "USD",
        unitCode: "MON",
        billingDuration: 1,
      },
    },
    {
      "@type": "Offer",
      name: "Pixel EDM Team (Yearly)",
      price: formatSchemaPrice(plans.team.yearlyUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pricingUrl,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: formatSchemaPrice(plans.team.yearlyUsd),
        priceCurrency: "USD",
        unitCode: "ANN",
        billingDuration: 1,
      },
    },
  ];
}

function buildFaqSchema(
  items: readonly JsonLdFaqItem[],
  locale: string,
  url: string,
) {
  return {
    "@type": "FAQPage",
    inLanguage: locale,
    url,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildHomeJsonLd(input: {
  siteOrigin: string;
  locale: string;
  organizationName: string;
  appName: string;
  appDescription: string;
  faqItems: readonly JsonLdFaqItem[];
  plans: JsonLdPlanMap;
}) {
  const orgId = `${input.siteOrigin}/#organization`;
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: input.organizationName,
        url: input.siteOrigin,
        logo: `${input.siteOrigin}/icon.svg`,
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${homeUrl}#software`,
        name: input.appName,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: input.locale,
        description: input.appDescription,
        url: homeUrl,
        publisher: {
          "@id": orgId,
        },
        offers: buildPlanOffers(input.plans, input.siteOrigin, input.locale),
      },
      buildFaqSchema(input.faqItems, input.locale, homeUrl),
    ],
  };
}

export function buildPricingJsonLd(input: {
  siteOrigin: string;
  locale: string;
  appName: string;
  pageDescription: string;
  faqItems: readonly JsonLdFaqItem[];
  plans: JsonLdPlanMap;
}) {
  const pricingUrl = localizedUrl(input.siteOrigin, "/pricing", input.locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: input.appName,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: input.locale,
        description: input.pageDescription,
        url: pricingUrl,
        offers: buildPlanOffers(input.plans, input.siteOrigin, input.locale),
      },
      buildFaqSchema(input.faqItems, input.locale, pricingUrl),
    ],
  };
}

export function buildDocsIndexJsonLd(input: {
  siteOrigin: string;
  locale: string;
  title: string;
  description: string;
  homeLabel: string;
  docsLabel: string;
  sections: readonly JsonLdDocSummary[];
}) {
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  const docsUrl = localizedUrl(input.siteOrigin, "/docs", input.locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: input.title,
        description: input.description,
        inLanguage: input.locale,
        url: docsUrl,
        hasPart: input.sections.map((section) => ({
          "@type": "TechArticle",
          name: stripTicks(section.title),
          description: stripTicks(section.summary),
          url: localizedUrl(
            input.siteOrigin,
            `/docs/${section.slug}`,
            input.locale,
          ),
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: input.homeLabel,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.docsLabel,
            item: docsUrl,
          },
        ],
      },
    ],
  };
}

export function buildDocsArticleJsonLd(input: {
  siteOrigin: string;
  locale: string;
  title: string;
  description: string;
  slug: string;
  homeLabel: string;
  docsLabel: string;
  keywords?: readonly string[];
  organizationName: string;
}) {
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  const docsUrl = localizedUrl(input.siteOrigin, "/docs", input.locale);
  const articleUrl = localizedUrl(
    input.siteOrigin,
    `/docs/${input.slug}`,
    input.locale,
  );
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        headline: stripTicks(input.title),
        description: stripTicks(input.description),
        inLanguage: input.locale,
        url: articleUrl,
        mainEntityOfPage: articleUrl,
        author: {
          "@type": "Organization",
          name: input.organizationName,
        },
        publisher: {
          "@type": "Organization",
          name: input.organizationName,
          url: input.siteOrigin,
        },
        ...(input.keywords?.length
          ? { keywords: input.keywords.join(", ") }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: input.homeLabel,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.docsLabel,
            item: docsUrl,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: stripTicks(input.title),
            item: articleUrl,
          },
        ],
      },
    ],
  };
}

export function buildEmailTemplatesJsonLd(input: {
  siteOrigin: string;
  locale: string;
  title: string;
  description: string;
  homeLabel: string;
  templatesLabel: string;
  templates: readonly JsonLdTemplateSummary[];
}) {
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  const templatesUrl = localizedUrl(
    input.siteOrigin,
    "/email-templates",
    input.locale,
  );
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: input.title,
        description: input.description,
        inLanguage: input.locale,
        url: templatesUrl,
        hasPart: input.templates.map((tpl) => ({
          "@type": "CreativeWork",
          name: tpl.name,
          description: tpl.description,
          url: `${templatesUrl}#template-${tpl.key}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: input.homeLabel,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.templatesLabel,
            item: templatesUrl,
          },
        ],
      },
    ],
  };
}

export function buildCompareIndexJsonLd(input: {
  siteOrigin: string;
  locale: string;
  title: string;
  description: string;
  homeLabel: string;
  compareLabel: string;
  items: readonly JsonLdCompareSummary[];
}) {
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  const compareUrl = localizedUrl(input.siteOrigin, "/compare", input.locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: input.title,
        description: input.description,
        inLanguage: input.locale,
        url: compareUrl,
        hasPart: input.items.map((item) => ({
          "@type": "WebPage",
          name: item.title,
          description: item.description,
          url: localizedUrl(
            input.siteOrigin,
            `/compare/${item.slug}`,
            input.locale,
          ),
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: input.homeLabel,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.compareLabel,
            item: compareUrl,
          },
        ],
      },
    ],
  };
}

export function buildCompareDetailJsonLd(input: {
  siteOrigin: string;
  locale: string;
  slug: string;
  title: string;
  description: string;
  homeLabel: string;
  compareLabel: string;
  faqItems: readonly JsonLdFaqItem[];
}) {
  const homeUrl = localizedUrl(input.siteOrigin, "/", input.locale);
  const compareUrl = localizedUrl(input.siteOrigin, "/compare", input.locale);
  const detailUrl = localizedUrl(
    input.siteOrigin,
    `/compare/${input.slug}`,
    input.locale,
  );
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: input.title,
        description: input.description,
        inLanguage: input.locale,
        url: detailUrl,
      },
      buildFaqSchema(input.faqItems, input.locale, detailUrl),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: input.homeLabel,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: input.compareLabel,
            item: compareUrl,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: input.title,
            item: detailUrl,
          },
        ],
      },
    ],
  };
}
