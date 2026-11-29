import { z } from "zod";

export const campaignVariableFields = [
  { key: "store_name", label: "店铺名称" },
  { key: "sender_name", label: "发件人" },
  { key: "discount", label: "优惠信息" },
  { key: "product", label: "商品名称" },
  { key: "order_number", label: "订单号" },
] as const;

export type CampaignVariableKey =
  (typeof campaignVariableFields)[number]["key"];
export type CampaignVariables = Partial<Record<CampaignVariableKey, string>>;

export function campaignVariableKeysFromTemplate(
  subject: string,
  body: string,
) {
  const source = `${subject}\n${body}`;
  return campaignVariableFields
    .map((field) => field.key)
    .filter((key) => new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`).test(source));
}

export const campaignVariablesInput = z
  .strictObject(
    {
      store_name: z
        .string()
        .max(200, "validation.campaignStoreNameTooLong")
        .optional(),
      sender_name: z
        .string()
        .max(200, "validation.campaignSenderNameTooLong")
        .optional(),
      discount: z
        .string()
        .max(200, "validation.campaignDiscountTooLong")
        .optional(),
      product: z
        .string()
        .max(200, "validation.campaignProductTooLong")
        .optional(),
      order_number: z
        .string()
        .max(200, "validation.campaignOrderNumberTooLong")
        .optional(),
    },
    // zod 4 起 .strict() 不再接收错误文案，改为在对象级参数中指定未知字段错误码。
    { error: "validation.campaignUnknownVariables" },
  )
  .default({});

export const campaignInput = z
  .object({
    workspace_id: z.uuid(),
    id: z.uuid().optional(),
    expected_version: z.number().int().positive().optional(),
    name: z.string().trim().min(1, "validation.campaignNameRequired").max(100),
    template_id: z.uuid("validation.campaignTemplateInvalid"),
    audience_type: z.enum(["all", "tag"]),
    tag_id: z
      .string()
      .uuid("validation.campaignTagInvalid")
      .nullable()
      .optional(),
    variables: campaignVariablesInput,
  })
  .superRefine((value, context) => {
    if (value.id && value.expected_version === undefined) {
      context.addIssue({
        code: "custom",
        path: ["expected_version"],
        message: "validation.campaignVersionRequired",
      });
    }
    if (value.audience_type === "all" && value.tag_id) {
      context.addIssue({
        code: "custom",
        path: ["tag_id"],
        message: "validation.campaignAllAudienceNoTag",
      });
    }
    if (value.audience_type === "tag" && !value.tag_id) {
      context.addIssue({
        code: "custom",
        path: ["tag_id"],
        message: "validation.campaignTagRequired",
      });
    }
  });

export type CampaignStatus =
  | "draft"
  | "confirmed"
  | "queued"
  | "sending"
  | "paused"
  | "needs_review"
  | "completed"
  | "completed_with_errors"
  | "failed";

export const campaignStatusLabels: Record<CampaignStatus, string> = {
  draft: "草稿",
  confirmed: "已确认",
  queued: "排队中",
  sending: "发送中",
  paused: "已暂停",
  needs_review: "待核对",
  completed: "已完成",
  completed_with_errors: "部分失败",
  failed: "失败",
};

export type DeliveryCounts = {
  pending: number;
  processing: number;
  accepted: number;
  failed: number;
  skipped: number;
  unknown: number;
};

export type CampaignDeliverySummary = {
  id: string;
  campaign_id: string;
  status: Exclude<CampaignStatus, "draft" | "confirmed">;
  version: number;
  recipient_count: number;
  started_at: string;
  paused_at: string | null;
  pause_reason: string | null;
  completed_at: string | null;
  counts: DeliveryCounts;
  statistics: CampaignDeliveryStatistics;
};

export type CampaignDeliveryStatisticsCounts = {
  recipients: number;
  accepted: number;
  send_failed: number;
  skipped: number;
  unknown: number;
  awaiting_receipt: number;
  delivered: number;
  delivery_failed: number;
  hard_bounced: number;
  unsubscribed: number;
  complained: number;
  opened: number;
  clicked: number;
};

export type CampaignDeliveryStatistics = {
  tracking_enabled: boolean;
  tracking_tag_name: string | null;
  last_event_at: string | null;
  counts: CampaignDeliveryStatisticsCounts;
};

export type WorkspaceCampaignStatistics = {
  window_days: 30;
  tracked_campaigns: number;
  delivered: number;
  opened: number;
  clicked: number;
  last_event_at: string | null;
};

export const deliveryResultFilters = [
  "pending",
  "processing",
  "accepted",
  "failed",
  "skipped",
  "unknown",
  "awaiting_receipt",
  "delivered",
  "delivery_failed",
  "hard_bounced",
  "unsubscribed",
  "complained",
  "opened",
  "clicked",
] as const;

export type DeliveryResultFilter = (typeof deliveryResultFilters)[number];

export type CampaignDeliveryTask = {
  id: string;
  position: number;
  email: string;
  name: string;
  status:
    "pending" | "processing" | "accepted" | "failed" | "skipped" | "unknown";
  attempt_count: number;
  next_attempt_at: string;
  error_category: string | null;
  error_code: string | null;
  skip_reason: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  attempt_id: string | null;
  provider_request_id: string | null;
  provider_env_id: string | null;
  delivery_status: string;
  delivery_status_at: string | null;
  feedback_status: string;
  feedback_status_at: string | null;
  provider_message_id: string | null;
  first_opened_at: string | null;
  first_clicked_at: string | null;
  last_event_at: string | null;
  resolved_as: "accepted" | "failed" | null;
  resolved_at: string | null;
  resolution_note: string | null;
};

export type CampaignDeliveryTaskList = {
  items: CampaignDeliveryTask[];
  total: number;
  page: number;
  page_size: number;
};

export type CampaignEditorTemplate = {
  id: string;
  name: string;
  category: string;
  variable_keys: CampaignVariableKey[];
};

export type CampaignEditorOptions = {
  templates: CampaignEditorTemplate[];
  tags: { id: string; name: string }[];
};

export type CampaignPreviewBlocker = {
  code: "template_archived" | "missing_variables";
  message: string;
};

export type CampaignPreview = {
  campaign: { id: string; name: string; version: number };
  template: { id: string; name: string; version: number };
  calculated_at: string;
  validation: {
    valid: boolean;
    missing_variables: CampaignVariableKey[];
    blockers: CampaignPreviewBlocker[];
  };
  recipients: {
    audience_count: number;
    eligible_count: number;
    excluded_count: number;
    excluded: {
      archived: number;
      not_subscribed: number;
      suppressed: number;
    };
    sample: {
      contact_id: string;
      email: string;
      name: string;
      subject: string;
      body: string;
    }[];
  };
};

export type CampaignConfirmation = {
  campaign_id: string;
  campaign_version: number;
  snapshot_id: string;
  recipient_count: number;
  confirmed_at: string;
  template_version: number;
  already_confirmed: boolean;
};

export type CampaignExportRow = {
  position: number;
  email: string;
  name: string;
  subject: string;
  body: string;
};

export type CampaignExportChunk = {
  campaign_name: string;
  confirmed_at: string;
  recipient_count: number;
  rows: CampaignExportRow[];
  next_position: number;
  has_more: boolean;
};

export type CampaignSummary = {
  id: string;
  workspace_id: string;
  name: string;
  template_id: string;
  template_name: string;
  template_category: string;
  template_archived: boolean;
  audience_type: "all" | "tag";
  tag_id: string | null;
  tag_name: string | null;
  status: CampaignStatus;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  created_by_name: string;
  version: number;
  recipient_count: number | null;
  confirmed_at: string | null;
  confirmed_by_name: string | null;
  snapshot_template_version: number | null;
  delivery: CampaignDeliverySummary | null;
};

export type CampaignList = {
  items: CampaignSummary[];
  total: number;
  page: number;
  page_size: number;
};

export type CampaignDetail = {
  id: string;
  workspace_id: string;
  name: string;
  template_id: string;
  template: {
    id: string;
    name: string;
    category: string;
    subject: string;
    body: string;
    version: number;
    archived_at: string | null;
  };
  audience_type: "all" | "tag";
  tag_id: string | null;
  tag: { id: string; name: string } | null;
  variables: CampaignVariables;
  status: CampaignStatus;
  archived_at: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  version: number;
};
