/** AI 助手（检测 / 优化）共享类型：仅手动触发、结果只读提示，不参与发送拦截。 */

export type AiAction = "detect" | "optimize";

export type AiToolSettings = {
  ai_detection_enabled: boolean;
  ai_optimization_enabled: boolean;
  ai_settings_version: number;
};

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

export type AiReviewScope = "local" | "synthetic" | "approved_public";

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
      errorCode: "invalidInput" | "versionConflict" | "forbidden" | "failed";
    };
