"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Copy, RotateCw, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/i18n/format";
import { DEFAULT_LOCALE, normalizeLocale } from "@/i18n/config";
import { mailingAddressProblemCode } from "@/lib/mailing-address";
import { buildLocalReview } from "./rules";
import type {
  AiAction,
  AiReviewErrorCode,
  AiReviewResult,
  AiToolSettings,
} from "./model";
import styles from "./ai.module.css";

type DynamicT = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export type AiFloatingLocalContext = {
  workspaceName: string;
  mailingAddress: string;
  senderAlias: string;
  senderAddress: string;
  memberDisplayName: string;
  memberDisplayNameCustomized?: boolean;
};

export type AiFloatingTarget =
  | {
      kind: "template-editor";
      templateId?: string;
      version?: number;
      subject: string;
      body: string;
      category?: string;
      name?: string;
      /** 当前编辑内容与已保存模板完全一致时，才按模板版本请求服务端检查。 */
      matchesSaved: boolean;
      onFocusField?: (field: "subject" | "body") => void;
    }
  | {
      kind: "template-saved";
      templateId: string;
      version: number;
    }
  | {
      kind: "campaign";
      campaignId: string;
      version: number;
      templateVersion: number;
    };

const KNOWN_ERROR_CODES = new Set<AiReviewErrorCode>([
  "invalidInput",
  "emptyContent",
  "forbidden",
  "disabled",
  "settingsChanged",
  "stale",
  "notFound",
  "failed",
]);

function targetSignature(target: AiFloatingTarget) {
  if (target.kind === "template-editor") {
    return `template-editor:${target.subject}\u0000${target.body}\u0000${target.category ?? ""}`;
  }
  if (target.kind === "template-saved") {
    return `template-saved:${target.templateId}:${target.version}`;
  }
  return `campaign:${target.campaignId}:${target.version}:${target.templateVersion}`;
}

function actionTarget(target: AiFloatingTarget) {
  if (target.kind === "template-saved") {
    return {
      type: "template" as const,
      id: target.templateId,
      version: target.version,
    };
  }
  if (target.kind === "campaign") {
    return {
      type: "campaign" as const,
      id: target.campaignId,
      version: target.version,
      templateVersion: target.templateVersion,
    };
  }
  return target.templateId && target.version
    ? {
        type: "template" as const,
        id: target.templateId,
        version: target.version,
      }
    : null;
}

/**
 * 页面浮动 AI 入口：仅在对应开关开启且当前角色可写时挂载。
 * - 模板未保存草稿或已改动内容：仅在浏览器内执行本地规则，不发送任何网络请求；
 * - 已保存模板/活动预览：点击后请求 /api/ai/review，由服务端读取受控内容并二次校验开关与版本；
 * - 关闭/超时/失败只展示状态或保留本地结果，绝不自动改写文案或影响发送流程。
 */
export function AiFloatingActions({
  workspaceId,
  settings,
  canUse,
  target,
  localContext,
}: {
  workspaceId: string;
  settings: AiToolSettings;
  canUse: boolean;
  target: AiFloatingTarget;
  localContext?: AiFloatingLocalContext;
}) {
  const tRaw = useTranslations("ai");
  const t = tRaw as unknown as DynamicT;
  const locale = normalizeLocale(useLocale()) ?? DEFAULT_LOCALE;
  const router = useRouter();
  const [activeAction, setActiveAction] = useState<AiAction | null>(null);
  const [inFlight, setInFlight] = useState<AiAction | null>(null);
  const [report, setReport] = useState<AiReviewResult | null>(null);
  const [reportSignature, setReportSignature] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<AiReviewErrorCode | null>(null);
  const detectionRef = useRef<HTMLButtonElement | null>(null);
  const optimizationRef = useRef<HTMLButtonElement | null>(null);

  const signature = useMemo(() => targetSignature(target), [target]);
  const stale = Boolean(report && reportSignature !== signature);

  if (
    !canUse ||
    (!settings.ai_detection_enabled && !settings.ai_optimization_enabled)
  ) {
    return null;
  }

  function focusTrigger(action: AiAction | null) {
    const element =
      action === "optimize" ? optimizationRef.current : detectionRef.current;
    requestAnimationFrame(() => element?.focus());
  }

  async function trigger(action: AiAction) {
    if (inFlight) return;
    setActiveAction(action);
    setErrorCode(null);
    const capturedSignature = signature;

    const useLocalOnly =
      target.kind === "template-editor" &&
      (!target.matchesSaved || !target.templateId || !target.version);
    if (useLocalOnly) {
      if (!target.subject.trim() && !target.body.trim()) {
        setReport(null);
        setReportSignature(null);
        setErrorCode("emptyContent");
        return;
      }
      const context = localContext ?? {
        workspaceName: "",
        mailingAddress: "",
        senderAlias: "",
        senderAddress: "",
        memberDisplayName: "",
        memberDisplayNameCustomized: false,
      };
      setInFlight(action);
      const result = buildLocalReview(action, {
        subject: target.subject,
        body: target.body,
        context: {
          workspaceName: context.workspaceName,
          mailingAddress: context.mailingAddress,
          mailingAddressProblemCode: mailingAddressProblemCode(
            context.mailingAddress,
          ),
          senderAlias: context.senderAlias,
          senderAddress: context.senderAddress,
          memberDisplayName: context.memberDisplayName,
          memberDisplayNameCustomized: context.memberDisplayNameCustomized,
        },
      });
      setReport(result);
      setReportSignature(capturedSignature);
      setInFlight(null);
      return;
    }

    const prepared = actionTarget(target);
    if (!prepared) {
      setErrorCode("invalidInput");
      return;
    }

    setInFlight(action);
    try {
      const response = await fetch("/api/ai/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          action,
          context: prepared,
          settingsVersion: settings.ai_settings_version,
        }),
      });
      if (!response.ok) {
        let code: AiReviewErrorCode = "failed";
        try {
          const errorBody = (await response.json()) as { error?: string };
          if (
            typeof errorBody.error === "string" &&
            KNOWN_ERROR_CODES.has(errorBody.error as AiReviewErrorCode)
          ) {
            code = errorBody.error as AiReviewErrorCode;
          }
        } catch {
          /* 忽略非 JSON 错误响应 */
        }
        if (code === "settingsChanged") router.refresh();
        setReport(null);
        setReportSignature(null);
        setErrorCode(code);
        return;
      }
      const data = (await response.json()) as Partial<AiReviewResult>;
      if (!Array.isArray(data.findings) || !Array.isArray(data.suggestions)) {
        setReport(null);
        setReportSignature(null);
        setErrorCode("failed");
        return;
      }
      setReport(data as AiReviewResult);
      setReportSignature(capturedSignature);
    } catch {
      setReport(null);
      setReportSignature(null);
      setErrorCode("failed");
    } finally {
      setInFlight(null);
    }
  }

  function closePanel() {
    const current = activeAction;
    setActiveAction(null);
    setErrorCode(null);
    setReport(null);
    setReportSignature(null);
    focusTrigger(current);
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("panel.copied"));
    } catch {
      toast.error(t("panel.copyFailed"));
    }
  }

  function copyAllSuggestions(current: AiReviewResult) {
    const lines = current.suggestions.map((suggestion) => {
      const message = t(
        `suggestions.${suggestion.code}`,
        suggestion.params ?? {},
      );
      return suggestion.suggestedText
        ? `${message}\n${suggestion.suggestedText}`
        : message;
    });
    if (!lines.length) return;
    void copyText(lines.join("\n\n"));
  }

  const focusField =
    target.kind === "template-editor" ? target.onFocusField : undefined;

  return (
    <div className={styles.dock} data-testid="ai-floating-actions">
      {activeAction && (
        <section
          className={styles.panel}
          role="region"
          aria-label={t("floating.ariaLabel")}
          aria-busy={inFlight ? true : undefined}
          data-testid="ai-result-panel"
        >
          <header className={styles.panelHeader}>
            <div className="min-w-0">
              <h3 className={styles.panelTitle}>
                {t(
                  activeAction === "optimize"
                    ? "panel.titleOptimization"
                    : "panel.titleDetection",
                )}
              </h3>
              {report && !inFlight && (
                <p className={styles.panelMeta}>
                  {t("panel.checkedAt", {
                    time: formatDateTime(report.checkedAt, locale),
                  })}
                </p>
              )}
            </div>
            <button
              type="button"
              className={styles.closeButton}
              aria-label={t("panel.close")}
              disabled={Boolean(inFlight)}
              onClick={closePanel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          {inFlight ? (
            <p className={styles.stateText} role="status">
              {t(
                activeAction === "optimize"
                  ? "panel.loadingOptimization"
                  : "panel.loadingDetection",
              )}
            </p>
          ) : errorCode ? (
            <p className={styles.errorText} role="alert">
              {t(`errors.${errorCode}`)}
            </p>
          ) : report ? (
            <div className={styles.panelBody}>
              {stale && (
                <p className={styles.staleText} role="status">
                  {t("panel.staleHint")}
                </p>
              )}
              <dl className={styles.metaGrid}>
                <div className={styles.semanticRow}>
                  <dt className={styles.semanticLabel}>
                    {t("panel.scopeLabel")}
                  </dt>
                  <dd className={styles.metaValue} data-testid="ai-scope">
                    {t(`scope.${report.scope}`)}
                  </dd>
                </div>
                <div className={styles.semanticRow}>
                  <dt className={styles.semanticLabel}>{t("status.label")}</dt>
                  <dd className={styles.metaValue} data-testid="ai-status">
                    {stale ? t("status.stale") : t(`status.${report.status}`)}
                  </dd>
                </div>
              </dl>

              {activeAction === "detect" ? (
                report.findings.length === 0 ? (
                  <p className={styles.emptyText} data-testid="ai-empty">
                    {t("panel.emptyFindings")}
                  </p>
                ) : (
                  <ul className={styles.list} data-testid="ai-findings">
                    {report.findings.map((finding, index) => (
                      <li
                        key={`${finding.code}-${finding.field ?? ""}-${index}`}
                        className={styles.listItem}
                        data-severity={finding.severity}
                        data-code={finding.code}
                      >
                        <div className={styles.itemHeader}>
                          <Badge
                            variant={
                              finding.severity === "review"
                                ? "warning"
                                : "secondary"
                            }
                          >
                            {t(`severity.${finding.severity}`)}
                          </Badge>
                          <span className={styles.dimension}>
                            {t(`dimensions.${finding.dimension}`)}
                          </span>
                          {focusField &&
                            (finding.field === "subject" ||
                              finding.field === "body") && (
                              <button
                                type="button"
                                className={styles.inlineAction}
                                onClick={() =>
                                  focusField(
                                    finding.field as "subject" | "body",
                                  )
                                }
                              >
                                {t(
                                  finding.field === "subject"
                                    ? "panel.focusSubject"
                                    : "panel.focusBody",
                                )}
                              </button>
                            )}
                        </div>
                        <p>
                          {t(`findings.${finding.code}`, finding.params ?? {})}
                        </p>
                      </li>
                    ))}
                  </ul>
                )
              ) : report.suggestions.length === 0 ? (
                <p className={styles.emptyText} data-testid="ai-empty">
                  {t("panel.emptySuggestions")}
                </p>
              ) : (
                <ul className={styles.list} data-testid="ai-suggestions">
                  {report.suggestions.map((suggestion, index) => (
                    <li
                      key={`${suggestion.code}-${suggestion.field}-${index}`}
                      className={styles.listItem}
                      data-code={suggestion.code}
                    >
                      <p>
                        {t(
                          `suggestions.${suggestion.code}`,
                          suggestion.params ?? {},
                        )}
                      </p>
                      {suggestion.suggestedText && (
                        <div className={styles.suggestedBlock}>
                          <span className={styles.suggestedLabel}>
                            {t("panel.suggestedTextLabel")}
                          </span>
                          <pre className={styles.suggestedText}>
                            {suggestion.suggestedText}
                          </pre>
                        </div>
                      )}
                      <div className={styles.suggestionActions}>
                        {suggestion.suggestedText && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={styles.copyButton}
                            onClick={() =>
                              void copyText(suggestion.suggestedText ?? "")
                            }
                          >
                            <Copy size={16} aria-hidden="true" />
                            {t("panel.copySuggestion")}
                          </Button>
                        )}
                        {focusField &&
                          (suggestion.field === "subject" ||
                            suggestion.field === "body") && (
                            <button
                              type="button"
                              className={styles.inlineAction}
                              onClick={() =>
                                focusField(
                                  suggestion.field as "subject" | "body",
                                )
                              }
                            >
                              {t(
                                suggestion.field === "subject"
                                  ? "panel.focusSubject"
                                  : "panel.focusBody",
                              )}
                            </button>
                          )}
                        {suggestion.href && (
                          <Link href={suggestion.href} className={styles.link}>
                            {t("panel.openSettings")}
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className={styles.panelFooter}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={styles.panelFooterButton}
                  disabled={Boolean(inFlight)}
                  data-testid="ai-retry"
                  onClick={() => void trigger(report.action)}
                >
                  <RotateCw size={15} aria-hidden="true" />
                  {t("panel.retry")}
                </Button>
                {activeAction === "optimize" &&
                  report.suggestions.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={styles.panelFooterButton}
                      disabled={Boolean(inFlight)}
                      data-testid="ai-copy-all"
                      onClick={() => copyAllSuggestions(report)}
                    >
                      <Copy size={15} aria-hidden="true" />
                      {t("panel.copyAll")}
                    </Button>
                  )}
              </div>

              <p className={styles.disclaimer}>
                {t(
                  activeAction === "optimize"
                    ? "panel.disclaimerOptimization"
                    : "panel.disclaimerDetection",
                )}
              </p>
            </div>
          ) : null}
        </section>
      )}

      <div
        className={styles.actions}
        role="group"
        aria-label={t("floating.ariaLabel")}
      >
        {settings.ai_detection_enabled && (
          <Button
            ref={detectionRef}
            type="button"
            variant="outline"
            size="sm"
            className={styles.actionButton}
            aria-pressed={activeAction === "detect"}
            disabled={Boolean(inFlight)}
            data-testid="ai-floating-detection"
            onClick={() => void trigger("detect")}
          >
            <Search size={16} aria-hidden="true" />
            {inFlight === "detect"
              ? t("floating.runningDetection")
              : t("floating.detection")}
          </Button>
        )}
        {settings.ai_optimization_enabled && (
          <Button
            ref={optimizationRef}
            type="button"
            variant="outline"
            size="sm"
            className={styles.actionButton}
            aria-pressed={activeAction === "optimize"}
            disabled={Boolean(inFlight)}
            data-testid="ai-floating-optimization"
            onClick={() => void trigger("optimize")}
          >
            <Sparkles size={16} aria-hidden="true" />
            {inFlight === "optimize"
              ? t("floating.runningOptimization")
              : t("floating.optimization")}
          </Button>
        )}
      </div>
    </div>
  );
}
