import { z } from "zod";
import { channelApiKeyIssueCode } from "./api-key";
import { directMailRegions, type DirectMailRegion } from "./provider";

export type DeliveryProviderName =
  "aliyun_directmail" | "amazon_ses" | "sendgrid" | "resend";

const sendGridDataCenters = ["global", "eu"] as const;

export type DeliveryProviderCapabilities = {
  display_name: string;
  sender_alias_max_length: number;
  requires_sender_domain: boolean;
  supports_open_tracking: boolean;
  supports_click_tracking: boolean;
  requires_html_for_tracking: boolean;
  supports_link_tracking_opt_out: boolean;
  requires_webhook_subscription_confirmation: boolean;
};

export const deliveryChannelStatuses = [
  "incomplete",
  "configured",
  "verified",
  "error",
  "disconnected",
] as const;

export type DeliveryChannelStatus = (typeof deliveryChannelStatuses)[number];

export const deliveryChannelStatusLabels: Record<
  DeliveryChannelStatus,
  string
> = {
  incomplete: "未完成",
  configured: "已配置，待验证",
  verified: "已验证",
  error: "配置异常",
  disconnected: "已断开",
};

export const directMailRegionLabels: Record<DirectMailRegion, string> = {
  "cn-hangzhou": "中国（杭州）",
  "ap-southeast-1": "新加坡",
  "us-east-1": "美国（弗吉尼亚）",
  "eu-central-1": "德国（法兰克福）",
};

const domainPattern =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const awsRegionPattern = /^[a-z]{2}(-gov)?-[a-z]+-[0-9]$/;
const sesConfigSetPattern = /^[A-Za-z0-9_-]+$/;
const snsTopicArnPattern =
  /^arn:(aws|aws-cn|aws-us-gov):sns:[a-z0-9-]+:[0-9]{12}:[A-Za-z0-9_-]+$/;

/** 客户端与模型层纯 JS 校验 SendGrid SPKI 公钥格式（PEM 或单行 Base64）。 */
export function isValidSendGridPublicKeyFormat(raw: string): boolean {
  const stripped = raw
    .trim()
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  if (!stripped || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) return false;
  try {
    const decoded = atob(stripped);
    return decoded.length >= 56 && decoded.length <= 512;
  } catch {
    return false;
  }
}

function encodeIssue(code: string, params?: Record<string, string | number>) {
  if (!params) return code;
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) search.set(k, String(v));
  return `${code}?${search.toString()}`;
}

export function createDeliveryChannelInput(options: {
  provider: DeliveryProviderName;
  senderAliasMaxLength: number;
  requiresSenderDomain: boolean;
}) {
  return z
    .object({
      workspace_id: z.uuid(),
      provider: z.enum([
        "aliyun_directmail",
        "amazon_ses",
        "sendgrid",
        "resend",
      ]),
      id: z.uuid().optional(),
      expected_version: z.number().int().positive().optional(),
      region:
        options.provider === "resend"
          ? z.literal("")
          : z.string().trim().min(1, "validation.channelRegionRequired"),
      sender_domain: z.string().trim().toLowerCase().max(253),
      sender_address: z
        .string()
        .trim()
        .toLowerCase()
        .email("validation.channelSenderAddressInvalid")
        .max(254),
      sender_alias: z
        .string()
        .trim()
        .min(1, "validation.channelSenderAliasRequired")
        .max(
          options.senderAliasMaxLength,
          encodeIssue("validation.channelSenderAliasTooLong", {
            max: options.senderAliasMaxLength,
          }),
        ),
      reply_to_address: z
        .string()
        .trim()
        .toLowerCase()
        .max(254)
        .refine(
          (value) => !value || z.string().email().safeParse(value).success,
          { message: "validation.channelReplyToInvalid" },
        ),
      sns_topic_arn: z.string().trim().max(2048).optional(),
      event_webhook_public_key: z.string().trim().max(8192).optional(),
      access_key_id: z.string().trim().max(128).optional(),
      access_key_secret: z.string().max(512).optional(),
    })
    .superRefine((value, context) => {
      if (value.id && value.expected_version === undefined) {
        context.addIssue({
          code: "custom",
          path: ["expected_version"],
          message: "validation.channelVersionRequired",
        });
      }
      if (options.provider === "aliyun_directmail") {
        if (!(directMailRegions as readonly string[]).includes(value.region)) {
          context.addIssue({
            code: "custom",
            path: ["region"],
            message: "validation.channelAliyunRegionInvalid",
          });
        }
      } else if (options.provider === "sendgrid") {
        if (
          !(sendGridDataCenters as readonly string[]).includes(value.region)
        ) {
          context.addIssue({
            code: "custom",
            path: ["region"],
            message: "validation.channelSendgridRegionInvalid",
          });
        }
      } else if (
        options.provider !== "resend" &&
        !awsRegionPattern.test(value.region)
      ) {
        context.addIssue({
          code: "custom",
          path: ["region"],
          message: "validation.channelAwsRegionInvalid",
        });
      }

      if (options.requiresSenderDomain) {
        if (value.sender_domain.length < 3) {
          context.addIssue({
            code: "custom",
            path: ["sender_domain"],
            message: "validation.channelSenderDomainRequired",
          });
        } else if (!domainPattern.test(value.sender_domain)) {
          context.addIssue({
            code: "custom",
            path: ["sender_domain"],
            message: "validation.channelSenderDomainInvalid",
          });
        }
        const senderDomain = value.sender_address.split("@")[1];
        if (senderDomain && senderDomain !== value.sender_domain) {
          context.addIssue({
            code: "custom",
            path: ["sender_address"],
            message: "validation.channelSenderDomainMismatch",
          });
        }
      }

      if (
        value.sns_topic_arn &&
        !snsTopicArnPattern.test(value.sns_topic_arn)
      ) {
        context.addIssue({
          code: "custom",
          path: ["sns_topic_arn"],
          message: "validation.channelSnsTopicInvalid",
        });
      }

      if (
        options.provider === "sendgrid" &&
        value.event_webhook_public_key &&
        !isValidSendGridPublicKeyFormat(value.event_webhook_public_key)
      ) {
        context.addIssue({
          code: "custom",
          path: ["event_webhook_public_key"],
          message: "validation.channelSendgridPublicKeyInvalid",
        });
      }

      const hasId = Boolean(value.access_key_id);
      const hasSecret = Boolean(value.access_key_secret);
      const credentialLabel =
        options.provider === "amazon_ses"
          ? "AWS 访问密钥"
          : options.provider === "sendgrid"
            ? "API Key"
            : "AccessKey";
      if (options.provider === "sendgrid" || options.provider === "resend") {
        if (!value.id && !hasSecret) {
          context.addIssue({
            code: "custom",
            path: ["access_key_secret"],
            message:
              options.provider === "resend"
                ? "validation.channelResendKeyRequired"
                : "validation.channelSendgridKeyRequired",
          });
        }
        const apiKeyIssue = hasSecret
          ? channelApiKeyIssueCode(
              value.access_key_secret ?? "",
              options.provider,
            )
          : null;
        if (apiKeyIssue) {
          context.addIssue({
            code: "custom",
            path: ["access_key_secret"],
            message: apiKeyIssue,
          });
        }
      } else {
        if (hasId !== hasSecret) {
          context.addIssue({
            code: "custom",
            path: hasId ? ["access_key_secret"] : ["access_key_id"],
            message: encodeIssue("validation.channelCredentialsPairRequired", {
              label: credentialLabel,
            }),
          });
        }
        if (!value.id && (!hasId || !hasSecret)) {
          context.addIssue({
            code: "custom",
            path: ["access_key_id"],
            message: encodeIssue(
              "validation.channelCredentialsInitialRequired",
              { label: credentialLabel },
            ),
          });
        }
        if (hasId && (value.access_key_id?.length ?? 0) < 8) {
          context.addIssue({
            code: "custom",
            path: ["access_key_id"],
            message: "validation.channelAccessKeyIdTooShort",
          });
        }
        if (hasSecret && (value.access_key_secret?.length ?? 0) < 8) {
          context.addIssue({
            code: "custom",
            path: ["access_key_secret"],
            message: "validation.channelAccessKeySecretTooShort",
          });
        }
      }
    });
}

export type DeliveryChannelInput = z.infer<
  ReturnType<typeof createDeliveryChannelInput>
>;

/** DirectMail 默认校验，供测试与向后兼容 */
export const deliveryChannelInput = createDeliveryChannelInput({
  provider: "aliyun_directmail",
  senderAliasMaxLength: 14,
  requiresSenderDomain: true,
});

export function createDeliveryTrackingInput(provider: DeliveryProviderName) {
  return z
    .object({
      workspace_id: z.uuid(),
      channel_id: z.uuid(),
      expected_version: z.number().int().positive(),
      tracking_enabled: z.boolean(),
      tracking_tag_name: z.string().trim().max(128),
      configuration_set_name: z.string().trim().max(64),
    })
    .superRefine((value, context) => {
      if (!value.tracking_enabled) return;
      if (provider === "aliyun_directmail") {
        if (!value.tracking_tag_name) {
          context.addIssue({
            code: "custom",
            path: ["tracking_tag_name"],
            message: "validation.trackingAliyunTagRequired",
          });
        } else if (!/^[A-Za-z0-9_]+$/.test(value.tracking_tag_name)) {
          context.addIssue({
            code: "custom",
            path: ["tracking_tag_name"],
            message: "validation.trackingAliyunTagInvalid",
          });
        }
      } else if (provider === "sendgrid") {
        return;
      } else {
        if (!value.configuration_set_name) {
          context.addIssue({
            code: "custom",
            path: ["configuration_set_name"],
            message: "validation.trackingSesConfigSetRequired",
          });
        } else if (
          !sesConfigSetPattern.test(value.configuration_set_name) ||
          value.configuration_set_name.length < 1
        ) {
          context.addIssue({
            code: "custom",
            path: ["configuration_set_name"],
            message: "validation.trackingSesConfigSetInvalid",
          });
        }
      }
    });
}

export const deliveryTrackingInput =
  createDeliveryTrackingInput("aliyun_directmail");

export type DeliveryTrackingInput = z.infer<
  ReturnType<typeof createDeliveryTrackingInput>
>;

export type DeliveryChannel = {
  id: string;
  workspace_id: string;
  provider: DeliveryProviderName;
  status: DeliveryChannelStatus;
  region: string;
  provider_config?: Record<string, unknown>;
  is_primary?: boolean;
  sender_domain?: string;
  sender_address: string;
  sender_alias: string;
  reply_to_address?: string;
  credential_configured: boolean;
  credential_hint?: string;
  access_key_hint?: string;
  credential_version?: number;
  tracking_enabled: boolean;
  tracking_tag_name?: string;
  configuration_set_name?: string;
  last_verified_at?: string;
  last_error_code?: string;
  disconnected_at?: string;
  created_at: string;
  updated_at: string;
  version: number;
  capabilities?: DeliveryProviderCapabilities;
  rate_per_second?: number;
  daily_quota?: number;
  webhook?: {
    signing_secret_configured?: boolean;
    public_key_configured?: boolean;
    receipt_verified_at?: string;
    receipt_pending?: boolean;
    configured: boolean;
    endpoint: string;
    token_hint?: string;
    token_version?: number;
    configured_at?: string;
    last_authenticated_at?: string;
    last_event_at?: string;
    revoked_at?: string;
  };
};

export const deliveryTestStatuses = [
  "pending",
  "processing",
  "accepted",
  "failed",
  "unknown",
] as const;

export type DeliveryTestStatus = (typeof deliveryTestStatuses)[number];

export type DeliveryTestAttempt = {
  id: string;
  workspace_id: string;
  channel_id: string;
  status: DeliveryTestStatus;
  recipient_hint?: string;
  provider_request_hint?: string;
  provider_event_hint?: string;
  error_category?: string;
  error_code?: string;
  started_at?: string;
  completed_at?: string;
  created_at: string;
};

/** @deprecated 仅 DirectMail E2E 与旧测试使用 */
export type DirectMailRegionLegacy = DirectMailRegion;
