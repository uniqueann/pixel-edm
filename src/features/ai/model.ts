/** AI 助手（检测 / 优化）共享类型：仅手动触发、结果只读提示，不参与发送拦截。 */

export type AiAction = "detect" | "optimize";

export type AiToolSettings = {
  ai_detection_enabled: boolean;
  ai_optimization_enabled: boolean;
  ai_settings_version: number;
};

/** 规范化 AI 设置：缺列/降级时缺失字段回退为关闭与版本 1，保证开关始终有布尔状态。 */
export function normalizeAiToolSettings(
  input: Partial<AiToolSettings> | null | undefined,
): AiToolSettings {
  const version = input?.ai_settings_version;
  return {
    ai_detection_enabled: Boolean(input?.ai_detection_enabled),
    ai_optimization_enabled: Boolean(input?.ai_optimization_enabled),
    ai_settings_version:
      typeof version === "number" && Number.isInteger(version) && version > 0
        ? version
        : 1,
  };
}

/** 判断数据库是否已具备 AI 设置列；迁移未应用时返回 false，用于降级提示。 */
export function hasAiSettingsColumns(
  input: Partial<AiToolSettings> | null | undefined,
): boolean {
  return (
    typeof input?.ai_detection_enabled === "boolean" &&
    typeof input?.ai_optimization_enabled === "boolean" &&
    typeof input?.ai_settings_version === "number" &&
    Number.isInteger(input.ai_settings_version) &&
    input.ai_settings_version > 0
  );
}

export type AiSeverity = "review" | "suggestion";

export type AiDimension = "compliance" | "spam" | "brand" | "semantic";

export type AiFindingSource = "local" | "decision";

export type AiFinding = {
  /** 对应 messages/{locale}/ai.json 中 findings.<code>。 */
  code: string;
  dimension: AiDimension;
  severity: AiSeverity;
  source: AiFindingSource;
  field?: "subject" | "body" | "sender" | "footer";
  params?: Record<string, string | number>;
};

export type AiSuggestionField = "subject" | "body" | "settings" | "content";

export type AiSuggestion = {
  /** 对应 messages/{locale}/ai.json 中 suggestions.<code>。 */
  code: string;
  field: AiSuggestionField;
  findingCode?: string;
  params?: Record<string, string | number>;
  /** 可直接复制的建议文案；绝不自动写回模板或活动。 */
  suggestedText?: string;
  /** 指向设置页锚点的修复入口。 */
  href?: string;
};

export type AiReviewStatus =
  | "completed"
  | "local_only"
  | "privacy_skipped"
  | "quota_exhausted"
  | "timeout"
  | "unavailable"
  | "stale";

export type AiReviewScope = "local" | "synthetic" | "approved_public" | "real";

export type AiReviewResult = {
  action: AiAction;
  status: AiReviewStatus;
  scope: AiReviewScope;
  findings: AiFinding[];
  suggestions: AiSuggestion[];
  checkedAt: string;
  policyVersion: string;
  cached: boolean;
};

export type AiReviewErrorCode =
  | "invalidInput"
  | "emptyContent"
  | "forbidden"
  | "disabled"
  | "settingsChanged"
  | "stale"
  | "notFound"
  | "failed";

export type AiSettingsSaveResult =
  | { ok: true; settings: AiToolSettings }
  | {
      ok: false;
      error: string;
      errorCode:
        | "invalidInput"
        | "versionConflict"
        | "forbidden"
        | "schemaMissing"
        | "failed";
    };
