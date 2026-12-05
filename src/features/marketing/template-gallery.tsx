"use client";

import { useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  EmailOutboundFooterPreview,
  EmailOutboundFromPreview,
} from "@/components/email-outbound-preview";
import { Badge } from "@/components/ui/badge";
import {
  DEFAULT_TEMPLATE_SEEDS,
  type DefaultTemplateKey,
} from "@/features/templates/localization";
import {
  renderTemplate,
  type TemplateValues,
} from "@/features/templates/model";
import { DEFAULT_LOCALE, isAppLocale } from "@/i18n/config";
import { STARTER_TEMPLATE_PREVIEWS } from "./starter-templates-preview";
import { useRovingTablist } from "./use-roving-tablist";
import styles from "./marketing.module.css";

const TEMPLATE_KEYS = Object.keys(
  DEFAULT_TEMPLATE_SEEDS,
) as DefaultTemplateKey[];

/** 首页 6 套电商场景模板交互预览画廊，直接复用站内真实发件头/页脚与模板变量渲染引擎。 */
export function MarketingTemplateGallery() {
  const t = useTranslations("marketing.templates");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const baseId = useId();
  const [activeKey, setActiveKey] = useState<DefaultTemplateKey>("welcome");
  const [previewMode, setPreviewMode] = useState<"rendered" | "raw">(
    "rendered",
  );
  const { registerTab, handleKeyDown, getTabIndex } = useRovingTablist({
    keys: TEMPLATE_KEYS,
    activeKey,
    onActivate: setActiveKey,
  });

  const sampleValues: TemplateValues = useMemo(
    () => ({
      name: t("sampleVariables.name"),
      email: t("sampleVariables.email"),
      store_name: t("sampleVariables.store_name"),
      sender_name: t("sampleVariables.sender_name"),
      discount: t("sampleVariables.discount"),
      product: t("sampleVariables.product"),
      order_number: t("sampleVariables.order_number"),
    }),
    [t],
  );

  const templateCopy = STARTER_TEMPLATE_PREVIEWS[locale][activeKey];
  const rawSubject = templateCopy.subject;
  const rawBody = templateCopy.body;

  const rendered = useMemo(
    () => renderTemplate(rawSubject, rawBody, sampleValues),
    [rawSubject, rawBody, sampleValues],
  );

  const activeSubject =
    previewMode === "rendered" ? rendered.subject : rawSubject;
  const activeBody = previewMode === "rendered" ? rendered.body : rawBody;

  return (
    <div className={styles.galleryFrame} data-testid="template-gallery">
      <div
        className={styles.galleryList}
        role="tablist"
        aria-label={t("tabsAriaLabel")}
      >
        {TEMPLATE_KEYS.map((key) => {
          const selected = activeKey === key;
          return (
            <button
              key={key}
              id={`${baseId}-tab-${key}`}
              ref={registerTab(key)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={getTabIndex(key)}
              className={styles.galleryTab}
              onClick={() => setActiveKey(key)}
              onKeyDown={handleKeyDown}
            >
              <span className={styles.galleryTabTitle}>
                {t(`items.${key}.label`)}
              </span>
              <span className={styles.galleryTabMeta}>
                {t(`items.${key}.category`)}
              </span>
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeKey}`}
        className={styles.galleryPreview}
      >
        <div className={styles.galleryTopBar}>
          <div className="min-w-0 flex-1 space-y-1.5">
            <Badge variant="outline">{t("sampleBadge")}</Badge>
            <p className={styles.galleryUseCase}>
              {t(`items.${activeKey}.useCase`)}
            </p>
          </div>

          <div
            className={styles.modeToggle}
            role="group"
            aria-label={t("modeAriaLabel")}
          >
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={previewMode === "rendered"}
              onClick={() => setPreviewMode("rendered")}
            >
              {t("modeRendered")}
            </button>
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={previewMode === "raw"}
              onClick={() => setPreviewMode("raw")}
            >
              {t("modeRaw")}
            </button>
          </div>
        </div>

        <EmailOutboundFromPreview
          senderAlias={t("sampleSenderAlias")}
          senderAddress={t("sampleSenderAddress")}
        />

        <div className={styles.mailCanvas}>
          <p className={styles.mailLabel}>{t("subjectLabel")}</p>
          <p
            className={styles.mailSubject}
            data-testid="template-preview-subject"
          >
            {activeSubject}
          </p>
          <div className="my-4 border-t" />
          <p className={styles.mailLabel}>{t("bodyLabel")}</p>
          <pre className={styles.mailBody} data-testid="template-preview-body">
            {activeBody}
          </pre>
          <EmailOutboundFooterPreview
            workspaceName={t("sampleStoreName")}
            mailingAddress={t("sampleMailingAddress")}
          />
        </div>
      </div>
    </div>
  );
}
