"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { ArrowRight, Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  EmailOutboundFooterPreview,
  EmailOutboundFromPreview,
} from "@/components/email-outbound-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_TEMPLATE_SEEDS,
  type DefaultTemplateKey,
} from "@/features/templates/localization";
import {
  renderTemplate,
  type TemplateValues,
} from "@/features/templates/model";
import type { AppLocale } from "@/i18n/config";
import { useMarketingAuth } from "./marketing-auth-context";
import { STARTER_TEMPLATE_PREVIEWS } from "./starter-templates-preview";
import styles from "./templates-showcase.module.css";

type TemplateGroup = "all" | "acquisition" | "conversion" | "retention";

const GROUP_MAPPING: Record<
  DefaultTemplateKey,
  Exclude<TemplateGroup, "all">
> = {
  welcome: "acquisition",
  promotion: "acquisition",
  abandoned_cart: "conversion",
  shipping: "conversion",
  winback: "retention",
  review_request: "retention",
};

const ALL_TEMPLATE_KEYS = Object.keys(
  DEFAULT_TEMPLATE_SEEDS,
) as DefaultTemplateKey[];

const GROUP_ORDER: readonly TemplateGroup[] = [
  "all",
  "acquisition",
  "conversion",
  "retention",
];

function extractVariables(subject: string, body: string): string[] {
  const tokens = new Set<string>();
  const pattern = /{{\s*([a-z0-9_]+)\s*}}/g;
  for (const source of [subject, body]) {
    for (const match of source.matchAll(pattern)) {
      if (match[1]) tokens.add(match[1]);
    }
  }
  return [...tokens];
}

/** 公开模板库交互画布：场景筛选、变量/原始模式切换、纯文本一键复制与 6 套模板目录。 */
export function TemplatesShowcase({ locale }: { locale: AppLocale }) {
  const tTemplates = useTranslations("marketing.templates");
  const tPage = useTranslations("marketing.templatesPage");
  const { isSignedIn } = useMarketingAuth();
  const baseId = useId();

  const [group, setGroup] = useState<TemplateGroup>("all");
  const [activeKey, setActiveKey] = useState<DefaultTemplateKey>("welcome");
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">(
    "rendered",
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const visibleKeys = useMemo(() => {
    if (group === "all") return ALL_TEMPLATE_KEYS;
    return ALL_TEMPLATE_KEYS.filter((key) => GROUP_MAPPING[key] === group);
  }, [group]);

  const currentKey = visibleKeys.includes(activeKey)
    ? activeKey
    : (visibleKeys[0] ?? "welcome");

  const sampleValues: TemplateValues = useMemo(
    () => ({
      name: tTemplates("sampleVariables.name"),
      email: tTemplates("sampleVariables.email"),
      store_name: tTemplates("sampleVariables.store_name"),
      sender_name: tTemplates("sampleVariables.sender_name"),
      discount: tTemplates("sampleVariables.discount"),
      product: tTemplates("sampleVariables.product"),
      order_number: tTemplates("sampleVariables.order_number"),
    }),
    [tTemplates],
  );

  const templateCopy = STARTER_TEMPLATE_PREVIEWS[locale][currentKey];
  const rawSubject = templateCopy.subject;
  const rawBody = templateCopy.body;

  const rendered = useMemo(
    () => renderTemplate(rawSubject, rawBody, sampleValues),
    [rawSubject, rawBody, sampleValues],
  );

  const activeSubject =
    previewMode === "rendered" ? rendered.subject : rawSubject;
  const activeBody = previewMode === "rendered" ? rendered.body : rawBody;
  const usedVars = useMemo(
    () => extractVariables(rawSubject, rawBody),
    [rawSubject, rawBody],
  );

  function selectGroup(nextGroup: TemplateGroup) {
    setGroup(nextGroup);
    if (nextGroup === "all") return;
    const firstInGroup = ALL_TEMPLATE_KEYS.find(
      (key) => GROUP_MAPPING[key] === nextGroup,
    );
    if (firstInGroup && GROUP_MAPPING[currentKey] !== nextGroup) {
      setActiveKey(firstInGroup);
    }
  }

  async function handleCopySample() {
    const plainSample = `${tTemplates("subjectLabel")}: ${activeSubject}\n\n${activeBody}`;
    try {
      await navigator.clipboard.writeText(plainSample);
      const token = `${currentKey}:${previewMode}`;
      setCopiedKey(token);
      toast.success(
        tPage("copySuccess", { name: tTemplates(`items.${currentKey}.label`) }),
      );
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === token ? null : curr));
      }, 2000);
    } catch {
      toast.error(tPage("copyFailed"));
    }
  }

  const isCopied = copiedKey === `${currentKey}:${previewMode}`;

  return (
    <div>
      {/* 场景分类筛选 */}
      <div
        className={styles.filterRow}
        role="group"
        aria-label={tPage("filterAriaLabel")}
      >
        {GROUP_ORDER.map((itemGroup) => (
          <button
            key={itemGroup}
            type="button"
            className={styles.filterButton}
            aria-pressed={group === itemGroup}
            onClick={() => selectGroup(itemGroup)}
          >
            {itemGroup === "all"
              ? tPage("groups.all", { count: ALL_TEMPLATE_KEYS.length })
              : tPage(`groups.${itemGroup}`)}
          </button>
        ))}
      </div>

      {/* 主交互预览双栏画布 */}
      <div
        id={`${baseId}-canvas`}
        className={styles.showcaseFrame}
        data-testid="templates-showcase-canvas"
      >
        <div
          className={styles.templateList}
          role="tablist"
          aria-label={tTemplates("tabsAriaLabel")}
        >
          {visibleKeys.map((key) => {
            const selected = currentKey === key;
            return (
              <button
                key={key}
                id={`${baseId}-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                className={styles.templateTab}
                onClick={() => setActiveKey(key)}
              >
                <span className={styles.templateTabTitle}>
                  {tTemplates(`items.${key}.label`)}
                </span>
                <span className={styles.templateTabMeta}>
                  {tTemplates(`items.${key}.category`)}
                </span>
              </button>
            );
          })}
        </div>

        <div
          id={`${baseId}-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${currentKey}`}
          className={styles.previewPane}
        >
          <div className={styles.previewTopBar}>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{tTemplates("sampleBadge")}</Badge>
                <Badge variant="secondary">
                  {tTemplates(`items.${currentKey}.category`)}
                </Badge>
              </div>
              <p className={styles.previewUseCase}>
                {tTemplates(`items.${currentKey}.useCase`)}
              </p>
            </div>

            <div className={styles.previewControls}>
              <div
                className={styles.modeToggle}
                role="group"
                aria-label={tTemplates("modeAriaLabel")}
              >
                <button
                  type="button"
                  className={styles.modeButton}
                  aria-pressed={previewMode === "rendered"}
                  onClick={() => setPreviewMode("rendered")}
                >
                  {tTemplates("modeRendered")}
                </button>
                <button
                  type="button"
                  className={styles.modeButton}
                  aria-pressed={previewMode === "raw"}
                  onClick={() => setPreviewMode("raw")}
                >
                  {tTemplates("modeRaw")}
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopySample}
                data-testid="copy-template-sample"
              >
                {isCopied ? (
                  <>
                    <Check size={14} aria-hidden />
                    {tPage("copiedButton")}
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden />
                    {tPage("copyButton")}
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className={styles.tokenRow}>
            <span>{tPage("variablesUsedLabel")}:</span>
            {usedVars.map((token) => (
              <code key={token} className={styles.tokenChip}>
                {`{{${token}}}`}
              </code>
            ))}
          </div>

          <EmailOutboundFromPreview
            senderAlias={tTemplates("sampleSenderAlias")}
            senderAddress={tTemplates("sampleSenderAddress")}
          />

          <div className={styles.mailCanvas}>
            <p className={styles.mailLabel}>{tTemplates("subjectLabel")}</p>
            <p
              className={styles.mailSubject}
              data-testid="template-showcase-subject"
            >
              {activeSubject}
            </p>
            <div className="my-4 border-t" />
            <p className={styles.mailLabel}>{tTemplates("bodyLabel")}</p>
            <pre
              className={styles.mailBody}
              data-testid="template-showcase-body"
            >
              {activeBody}
            </pre>
            <EmailOutboundFooterPreview
              workspaceName={tTemplates("sampleStoreName")}
              mailingAddress={tTemplates("sampleMailingAddress")}
            />
          </div>

          <div className={styles.previewActionBar}>
            <p className={styles.previewQuotaNote}>
              {tTemplates("description")}
            </p>
            <Button asChild size="sm">
              <Link href={isSignedIn ? "/templates" : "/register"}>
                {isSignedIn
                  ? tPage("useCtaSignedIn")
                  : tPage("useCtaAnonymous")}
                <ArrowRight size={14} aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* 全部 6 套模板速览网格，方便直接浏览与定位 */}
      <div className="mt-10">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>{tPage("catalogHeading")}</h2>
          <p className={styles.sectionDescription}>
            {tPage("catalogDescription")}
          </p>
        </div>

        <div className={styles.catalogGrid}>
          {ALL_TEMPLATE_KEYS.map((key) => {
            const copy = STARTER_TEMPLATE_PREVIEWS[locale][key];
            const cardVars = extractVariables(copy.subject, copy.body);
            const selected = currentKey === key;
            return (
              <article
                key={key}
                id={`template-${key}`}
                className={
                  selected
                    ? `${styles.catalogCard} ${styles.catalogCardActive}`
                    : styles.catalogCard
                }
              >
                <div>
                  <Badge variant="outline">
                    {tTemplates(`items.${key}.category`)}
                  </Badge>
                  <h3 className={styles.catalogTitle}>
                    {tTemplates(`items.${key}.label`)}
                  </h3>
                  <p className={styles.catalogBody}>
                    {tTemplates(`items.${key}.useCase`)}
                  </p>
                </div>

                <div>
                  <div className={`${styles.tokenRow} mb-3`}>
                    {cardVars.map((token) => (
                      <code key={token} className={styles.tokenChip}>
                        {`{{${token}}}`}
                      </code>
                    ))}
                  </div>
                  <div className={styles.catalogFoot}>
                    <Button
                      type="button"
                      size="sm"
                      variant={selected ? "default" : "outline"}
                      onClick={() => {
                        setGroup("all");
                        setActiveKey(key);
                        document
                          .getElementById(`${baseId}-canvas`)
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      {selected
                        ? tPage("inspectingButton")
                        : tPage("inspectButton")}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
