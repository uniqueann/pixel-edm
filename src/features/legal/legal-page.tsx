import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { AppLocale } from "@/i18n/config";
import { buildMarketingAlternates, localizeMarketingPath } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";
import {
  getLegalBasePath,
  getLegalDocument,
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_OPERATOR_EN,
  LEGAL_OPERATOR_ZH,
  type LegalBlock,
  type LegalDocument,
  type LegalDocumentId,
} from "./legal-content";
import styles from "./legal.module.css";

/** 邮箱地址自动转 mailto；`**粗体**` 解析为强调，不改变草稿文字。 */
const INLINE_TOKEN = /(\*\*[^*]+\*\*|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/g;
const EMAIL_PATTERN = /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/;

function renderInline(text: string) {
  return text
    .split(INLINE_TOKEN)
    .filter((part) => part.length > 0)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      }
      if (EMAIL_PATTERN.test(part)) {
        return (
          <a key={index} href={`mailto:${part}`} className={styles.inlineLink}>
            {part}
          </a>
        );
      }
      return part;
    });
}

function LegalBlockView({ block }: { block: LegalBlock }) {
  if (block.type === "list") {
    const ListTag = block.ordered ? "ol" : "ul";
    return (
      <ListTag
        className={
          block.ordered ? `${styles.list} ${styles.orderedList}` : styles.list
        }
      >
        {block.items.map((item, index) => (
          <li key={index}>{renderInline(item)}</li>
        ))}
      </ListTag>
    );
  }
  return <p className={styles.paragraph}>{renderInline(block.text)}</p>;
}

function LegalToc({
  document,
  label,
}: {
  document: LegalDocument;
  label: string;
}) {
  return (
    <nav aria-label={label}>
      <ul className={styles.tocList}>
        {document.sections.map((section, index) => (
          <li key={section.id}>
            <a href={`#${section.id}`} className={styles.tocLink}>
              <span className={styles.tocNumber}>{index + 1}.</span>
              <span>{section.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** 生成法律页 metadata：canonical 与 hreflang 复用公开营销页的配对规则。 */
export async function buildLegalMetadata(
  documentId: LegalDocumentId,
  locale: AppLocale,
): Promise<Metadata> {
  const tShell = await getTranslations({ locale, namespace: "shell" });
  const document = getLegalDocument(documentId, locale);
  const alternates = buildMarketingAlternates(
    getLegalBasePath(documentId),
    locale,
    safeSiteUrl(),
  );
  const fullTitle = tShell("meta.titleTemplate").replace("%s", document.title);

  return {
    title: document.title,
    description: document.description,
    alternates,
    openGraph: {
      type: "article",
      siteName: tShell("meta.titleDefault"),
      locale: locale === "en" ? "en_US" : "zh_CN",
      alternateLocale: locale === "en" ? ["zh_CN"] : ["en_US"],
      title: fullTitle,
      description: document.description,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: document.description,
    },
  };
}

/** 法律页正文：Read 模式测量约 70ch，目录在桌面吸顶、移动端折叠。 */
export async function LegalPageView({
  documentId,
  locale,
}: {
  documentId: LegalDocumentId;
  locale: AppLocale;
}) {
  const t = await getTranslations({ locale, namespace: "marketing.legal" });
  const document = getLegalDocument(documentId, locale);
  const operator = locale === "en" ? LEGAL_OPERATOR_EN : LEGAL_OPERATOR_ZH;
  const homeHref = localizeMarketingPath("/", locale);

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.layout}>
          <aside className={styles.sidebar}>
            <p className={styles.sidebarHeading}>{t("tocLabel")}</p>
            <LegalToc document={document} label={t("tocLabel")} />
          </aside>

          <div className={styles.main}>
            <details className={styles.mobileToc}>
              <summary className={styles.mobileTocSummary}>
                <span>{t("tocToggleLabel")}</span>
                <ChevronDown
                  size={16}
                  className={styles.mobileTocChevron}
                  aria-hidden="true"
                />
              </summary>
              <div className={styles.mobileTocBody}>
                <LegalToc document={document} label={t("tocLabel")} />
              </div>
            </details>

            <nav
              className={styles.breadcrumbs}
              aria-label={t("breadcrumbsAria")}
            >
              <Link href={homeHref} className={styles.breadcrumbLink}>
                {t("homeLabel")}
              </Link>
              <ChevronRight size={14} aria-hidden="true" />
              <span className={styles.breadcrumbCurrent} aria-current="page">
                {document.title}
              </span>
            </nav>

            <article>
              <header className={styles.header}>
                <h1 className={styles.title}>{document.title}</h1>
                <dl className={styles.metaList}>
                  <div className={styles.metaItem}>
                    <dt>{t("effectiveDateLabel")}</dt>
                    <dd>
                      <time dateTime={LEGAL_EFFECTIVE_DATE}>
                        {LEGAL_EFFECTIVE_DATE}
                      </time>
                    </dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt>{t("operatorLabel")}</dt>
                    <dd>{operator}</dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt>{t("contactLabel")}</dt>
                    <dd>
                      <a
                        href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                        className={styles.inlineLink}
                      >
                        {LEGAL_CONTACT_EMAIL}
                      </a>
                    </dd>
                  </div>
                </dl>
              </header>

              <div className={styles.prose}>
                {document.sections.map((section, index) => {
                  const headingId = `${section.id}-heading`;
                  return (
                    <section
                      key={section.id}
                      id={section.id}
                      className={styles.section}
                      aria-labelledby={headingId}
                    >
                      <h2 id={headingId} className={styles.sectionTitle}>
                        <span className={styles.sectionNumber}>
                          {index + 1}.
                        </span>{" "}
                        {section.title}
                      </h2>
                      {section.blocks.map((block, blockIndex) => (
                        <LegalBlockView key={blockIndex} block={block} />
                      ))}
                    </section>
                  );
                })}
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
