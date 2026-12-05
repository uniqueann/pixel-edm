"use client";

import { useState } from "react";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { isAppLocale } from "@/i18n/config";
import { DEFAULT_LOCALE, formatNumber } from "@/i18n/format";
import { formatOutboundFromLine } from "@/lib/email-outbound-preview";
import styles from "./marketing.module.css";

const PROVIDER_KEYS = ["aliyun_directmail", "amazon_ses", "sendgrid"] as const;

type ProviderKey = (typeof PROVIDER_KEYS)[number];

/** 首页 Hero 右侧交互式「发前核对单」示例预览组件。 */
export function HeroChecklistPreview() {
  const t = useTranslations("marketing.hero.checklist");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const [provider, setProvider] = useState<ProviderKey>("aliyun_directmail");
  // SES / SendGrid 目前仅提供适配器预览，不能呈现“已验证 / 可发送”状态。
  const isLiveProvider = provider === "aliyun_directmail";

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
          <h2 className={styles.checklistSectionTitle}>
            {t("channelHeading")}
          </h2>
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
            const comingSoon = key !== "aliyun_directmail";
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={provider === key}
                className={styles.providerTab}
                onClick={() => setProvider(key)}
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
      </section>

      <section className={styles.checklistSection}>
        <div className={styles.checklistSectionHead}>
          <h2 className={styles.checklistSectionTitle}>
            {t("audienceHeading")}
          </h2>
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
          <h2 className={styles.checklistSectionTitle}>
            {t("complianceHeading")}
          </h2>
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
