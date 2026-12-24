"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import {
  normalizeAiToolSettings,
  type AiToolSettings,
} from "@/features/ai/model";
import styles from "@/features/ai/ai.module.css";
import { saveWorkspaceAiSettings } from "./ai-settings-actions";

type Draft = {
  detection: boolean;
  optimization: boolean;
};

function ToggleRow({
  id,
  label,
  description,
  externalHint,
  checked,
  disabled,
  statusOn,
  statusOff,
  testId,
  onToggle,
}: {
  id: string;
  label: string;
  description: string;
  externalHint: string;
  checked: boolean;
  disabled: boolean;
  statusOn: string;
  statusOff: string;
  testId: string;
  onToggle: () => void;
}) {
  // 始终使用布尔值，避免缺列/降级时 role="switch" 丢失 aria-checked。
  const isChecked = Boolean(checked);
  return (
    <div className={styles.settingRow}>
      <div className={styles.settingText}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={id} className="text-sm font-semibold">
            {label}
          </h3>
          <Badge variant={isChecked ? "success" : "secondary"}>
            {isChecked ? statusOn : statusOff}
          </Badge>
        </div>
        <p id={`${id}-desc`} className="hint mt-1 mb-0">
          {description}
        </p>
        <p id={`${id}-external-hint`} className={styles.externalHint}>
          {externalHint}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={isChecked}
        aria-labelledby={id}
        aria-describedby={`${id}-desc ${id}-external-hint`}
        disabled={disabled}
        className={styles.switch}
        data-testid={testId}
        onClick={onToggle}
      >
        <span className={styles.switchThumb} aria-hidden="true" />
      </button>
    </div>
  );
}

/** 设置页「AI 助手」：工作区级双开关，默认关闭，保存后生效，仅管理员可改。 */
export function AiSettings({
  workspaceId,
  initialSettings,
  schemaReady,
  canEdit,
  remoteReady,
}: {
  workspaceId: string;
  initialSettings: AiToolSettings;
  schemaReady: boolean;
  canEdit: boolean;
  remoteReady: boolean;
}) {
  const t = useTranslations("settings.ai");
  const router = useRouter();
  // 缺列/降级时统一规范化为布尔值与可用版本号，避免开关控件丢失状态。
  const initial = normalizeAiToolSettings(initialSettings);
  const editable = canEdit && schemaReady;
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<Draft>({
    detection: initial.ai_detection_enabled,
    optimization: initial.ai_optimization_enabled,
  });
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");
  const saveButtonRef = useRef<HTMLButtonElement | null>(null);

  const dirty =
    draft.detection !== saved.ai_detection_enabled ||
    draft.optimization !== saved.ai_optimization_enabled;
  // 只要管理员把任一开关从关改为开，保存前先弹出外发与费用确认弹窗。
  const enablingRemote =
    (!saved.ai_detection_enabled && draft.detection) ||
    (!saved.ai_optimization_enabled && draft.optimization);

  function handleSaveClick() {
    if (!editable || saving || !dirty) return;
    if (enablingRemote) {
      setConfirmOpen(true);
      return;
    }
    void save();
  }

  async function save() {
    if (!editable || saving || !dirty) return;
    setSaving(true);
    setErrorCode(null);
    setErrorText("");
    try {
      const result = await saveWorkspaceAiSettings({
        workspace_id: workspaceId,
        ai_detection_enabled: draft.detection,
        ai_optimization_enabled: draft.optimization,
        expected_version: saved.ai_settings_version,
      });
      if (!result.ok) {
        setErrorCode(result.errorCode);
        setErrorText(result.error);
        toast.error(
          result.errorCode === "versionConflict"
            ? t("versionConflict")
            : result.errorCode === "forbidden"
              ? t("adminOnly")
              : result.errorCode === "schemaMissing"
                ? t("schemaMissing")
                : result.error || t("saveFailed"),
        );
        return;
      }
      setSaved(result.settings);
      setDraft({
        detection: result.settings.ai_detection_enabled,
        optimization: result.settings.ai_optimization_enabled,
      });
      toast.success(t("savedToast"));
      router.refresh();
    } catch {
      setErrorCode("failed");
      setErrorText("");
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const errorMessage =
    errorCode === "versionConflict"
      ? t("versionConflict")
      : errorCode === "forbidden"
        ? t("adminOnly")
        : errorCode === "schemaMissing"
          ? t("schemaMissing")
          : errorText;

  return (
    <Card>
      <CardContent className="space-y-5">
        <Notice tone="warning" data-testid="ai-remote-content-notice">
          <p className="m-0 font-semibold">{t("externalNoticeTitle")}</p>
          <p className="m-0 mt-1">{t("externalNoticeBody")}</p>
        </Notice>
        <ToggleRow
          id="ai-detection-toggle"
          label={t("detectionTitle")}
          description={t("detectionDescription")}
          externalHint={t("detectionExternalHint")}
          checked={draft.detection}
          disabled={!editable || saving}
          statusOn={t("enabled")}
          statusOff={t("disabled")}
          testId="ai-toggle-detection"
          onToggle={() =>
            setDraft((current) => ({
              ...current,
              detection: !current.detection,
            }))
          }
        />
        <div className="border-t border-border/70" />
        <ToggleRow
          id="ai-optimization-toggle"
          label={t("optimizationTitle")}
          description={t("optimizationDescription")}
          externalHint={t("optimizationExternalHint")}
          checked={draft.optimization}
          disabled={!editable || saving}
          statusOn={t("enabled")}
          statusOff={t("disabled")}
          testId="ai-toggle-optimization"
          onToggle={() =>
            setDraft((current) => ({
              ...current,
              optimization: !current.optimization,
            }))
          }
        />
        <div className="space-y-2 border-t border-border/70 pt-4">
          <p className="m-0 text-sm font-medium">{t("privacyTitle")}</p>
          <p className="hint m-0">{t("privacyNote")}</p>
          <p className="hint m-0">{t("feeNote")}</p>
          <p className="hint m-0" data-testid="ai-remote-status">
            {remoteReady ? t("remoteReadyNote") : t("remoteUnavailable")}
          </p>
          <p className="hint m-0">{t("advisoryNote")}</p>
          {!schemaReady && (
            <p
              className="field-error m-0"
              role="status"
              data-testid="ai-schema-missing"
            >
              {t("schemaMissing")}
            </p>
          )}
          {!canEdit && <p className="hint m-0">{t("adminOnly")}</p>}
        </div>
        {errorMessage && (
          <p className="field-error" role="alert">
            {errorMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            ref={saveButtonRef}
            type="button"
            className="min-h-11"
            disabled={!editable || saving || !dirty}
            onClick={handleSaveClick}
            data-testid="ai-settings-save"
          >
            {saving ? t("saving") : t("saveButton")}
          </Button>
          {editable && dirty && (
            <span className="hint" role="status">
              {t("dirtyHint")}
            </span>
          )}
        </div>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={t("enableConfirmTitle")}
          description={
            <>
              <p className="m-0">{t("enableConfirmBody")}</p>
              <p className="m-0">{t("enableConfirmFee")}</p>
            </>
          }
          confirmLabel={t("enableConfirmAction")}
          cancelLabel={t("enableConfirmCancel")}
          loading={saving}
          onConfirm={() => void save()}
          onReturnFocus={() => saveButtonRef.current?.focus()}
        />
      </CardContent>
    </Card>
  );
}
