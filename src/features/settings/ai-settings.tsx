"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { AiToolSettings } from "@/features/ai/model";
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
  checked: boolean;
  disabled: boolean;
  statusOn: string;
  statusOff: string;
  testId: string;
  onToggle: () => void;
}) {
  return (
    <div className={styles.settingRow}>
      <div className={styles.settingText}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={id} className="text-sm font-semibold">
            {label}
          </h3>
          <Badge variant={checked ? "success" : "secondary"}>
            {checked ? statusOn : statusOff}
          </Badge>
        </div>
        <p id={`${id}-desc`} className="hint mt-1 mb-0">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        aria-describedby={`${id}-desc`}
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
  canEdit,
  remoteReady,
}: {
  workspaceId: string;
  initialSettings: AiToolSettings;
  canEdit: boolean;
  remoteReady: boolean;
}) {
  const t = useTranslations("settings.ai");
  const router = useRouter();
  const [saved, setSaved] = useState(initialSettings);
  const [draft, setDraft] = useState<Draft>({
    detection: initialSettings.ai_detection_enabled,
    optimization: initialSettings.ai_optimization_enabled,
  });
  const [saving, setSaving] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");

  const dirty =
    draft.detection !== saved.ai_detection_enabled ||
    draft.optimization !== saved.ai_optimization_enabled;

  async function save() {
    if (!canEdit || saving || !dirty) return;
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
        : errorText;

  return (
    <Card>
      <CardContent className="space-y-5">
        <ToggleRow
          id="ai-detection-toggle"
          label={t("detectionTitle")}
          description={t("detectionDescription")}
          checked={draft.detection}
          disabled={!canEdit || saving}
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
          checked={draft.optimization}
          disabled={!canEdit || saving}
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
          {!canEdit && <p className="hint m-0">{t("adminOnly")}</p>}
        </div>
        {errorMessage && (
          <p className="field-error" role="alert">
            {errorMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className="min-h-11"
            disabled={!canEdit || saving || !dirty}
            onClick={() => void save()}
            data-testid="ai-settings-save"
          >
            {saving ? t("saving") : t("saveButton")}
          </Button>
          {canEdit && dirty && (
            <span className="hint" role="status">
              {t("dirtyHint")}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
