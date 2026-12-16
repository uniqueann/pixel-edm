"use client";

import { useId, useState } from "react";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { isAppLocale } from "@/i18n/config";
import { DEFAULT_LOCALE, formatNumber } from "@/i18n/format";
import { formatOutboundFromLine } from "@/lib/email-outbound-preview";
import { useRovingTablist } from "./use-roving-tablist";
import styles from "./marketing.module.css";

const PROVIDER_KEYS = [
  "aliyun_directmail",
  "amazon_ses",
  "sendgrid",
  "resend",
] as const;

type ProviderKey = (typeof PROVIDER_KEYS)[number];

/** 已正式开放的通道展示“已验证 / 已锁定”状态；SES 与 SendGrid 仍仅展示适配器预览。 */
const LIVE_PROVIDER_KEYS: ReadonlySet<ProviderKey> = new Set([
  "aliyun_directmail",
  "resend",
]);

/** 首页交互式「发前核对单」示例预览组件。 */
export function HeroChecklistPreview() {
  const t = useTranslations("marketing.hero.checklist");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const baseId = useId();
  const [provider, setProvider] = useState<ProviderKey>("aliyun_directmail");
  const isLiveProvider = LIVE_PROVIDER_KEYS.has(provider);
  const { registerTab, handleKeyDown, getTabIndex } = useRovingTablist({
    keys: PROVIDER_KEYS,
    activeKey: provider,
    onActivate: setProvider,
  });

  return (
    <aside
      className={styles.checklistCard}
      aria-label={t("campaignName")}
      data-testid="hero-checklist-preview"
    >
      <div className={styles.checklistHeader}>
        <div className={styles.checklistTitleGroup}>
          <p className={styles.checklistCampaign}>{t("campaignName")}</p>
        </div>
        <div className={styles.checklistBadges}>
          <Badge variant="outline">{t("sampleBadge")}</Badge>
          {isLiveProvider ? (
            <Badge variant="warning">
              <Lock aria-hidden />
              {t("statusLocked")}
            </Badge>
          ) : null}
        </div>
      </div>

      <section className={styles.checklistSection}>
        <div className={styles.checklistSectionHead}>
          <h3 className={styles.checklistSectionTitle}>
            {t("channelHeading")}
          </h3>
          {isLiveProvider ? (
            <Badge variant="success">
              <ShieldCheck aria-hidden />
              {t("channelVerified")}
            </Badge>
          ) : (
            <Badge variant="secondary">{t("channelPendingBadge")}</Badge>
          )}
        </div>
        <p className={styles.checklistHint}>{t("channelHint")}</p>
        <div
          className={styles.providerTabs}
          role="tablist"
          aria-label={t("channelHeading")}
        >
          {PROVIDER_KEYS.map((key) => {
            const comingSoon = !LIVE_PROVIDER_KEYS.has(key);
            return (
              <button
                key={key}
                id={`${baseId}-provider-tab-${key}`}
                ref={registerTab(key)}
                type="button"
                role="tab"
                aria-selected={provider === key}
                aria-controls={`${baseId}-provider-panel`}
                tabIndex={getTabIndex(key)}
                className={styles.providerTab}
                onClick={() => setProvider(key)}
                onKeyDown={handleKeyDown}
              >
                <span>{t(`providers.${key}.label`)}</span>
                {comingSoon ? (
                  <span className={styles.providerTabTag}>
                    {t("comingSoonTag")}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {/* 通道明细作为 tabpanel 与当前 tab 关联；内部无独立可聚焦控件，因此自身进入 Tab 顺序。 */}
        <div
          id={`${baseId}-provider-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-provider-tab-${provider}`}
          tabIndex={0}
        >
          <dl className={styles.kvList}>
            <div className={styles.kvRow}>
              <dt className={styles.kvTerm}>{t("fromLabel")}</dt>
              <dd className={`${styles.kvDesc} ${styles.monoValue}`}>
                {formatOutboundFromLine(
                  t(`providers.${provider}.fromAlias`),
                  t(`providers.${provider}.fromEmail`),
                )}
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt className={styles.kvTerm}>{t("dnsLabel")}</dt>
              <dd className={styles.kvDesc}>
                {t(`providers.${provider}.dns`)} ·{" "}
                {t(`providers.${provider}.region`)}
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt className={styles.kvTerm}>{t("receiptLabel")}</dt>
              <dd className={styles.kvDesc}>
                {t(`providers.${provider}.receipt`)}
              </dd>
            </div>
          </dl>
          {provider === "resend" ? (
            <p className={styles.providerNote}>
              {t("providers.resend.trackingNote")}
            </p>
          ) : null}
        </div>
      </section>

      <section className={styles.checklistSection}>
        <div className={styles.checklistSectionHead}>
          <h3 className={styles.checklistSectionTitle}>
            {t("audienceHeading")}
          </h3>
        </div>
        <div className={styles.audienceStats}>
          <div className={styles.audienceRow}>
            <span className={styles.kvTerm}>{t("audienceEligibleLabel")}</span>
            <strong className={styles.audienceNumber}>
              {t("audienceEligibleCount", {
                count: formatNumber(1248, locale),
              })}
            </strong>
          </div>
          <div className={styles.audienceRow}>
            <span className={styles.kvTerm}>{t("audienceExcludedLabel")}</span>
            <span className={styles.kvDesc}>
              {t("audienceExcludedSummary", {
                total: formatNumber(37, locale),
                unconfirmed: formatNumber(19, locale),
                unsubscribed: formatNumber(12, locale),
                suppressed: formatNumber(6, locale),
              })}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.checklistSection}>
        <div className={styles.checklistSectionHead}>
          <h3 className={styles.checklistSectionTitle}>
            {t("complianceHeading")}
          </h3>
        </div>
        <ul className={styles.checklistLines}>
          <li>
            <Check size={15} aria-hidden />
            <span>{t("complianceFooterNote")}</span>
          </li>
          <li>
            <Check size={15} aria-hidden />
            <span>{t("complianceSnapshotNote")}</span>
          </li>
        </ul>
      </section>
    </aside>
  );
}
