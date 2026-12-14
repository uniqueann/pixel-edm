import {
  directMailRegionLabels,
  type DeliveryProviderCapabilities,
  type DeliveryProviderName,
} from "./model";
import { directMailRegions, type DirectMailRegion } from "./provider";

export type { DeliveryProviderCapabilities, DeliveryProviderName };

export type DeliveryProviderRecord = {
  provider: DeliveryProviderName;
  display_name: string;
  enabled: boolean;
  sender_alias_max_length: number;
  requires_sender_domain: boolean;
  supports_open_tracking: boolean;
  supports_click_tracking: boolean;
  requires_html_for_tracking: boolean;
  supports_link_tracking_opt_out: boolean;
  requires_webhook_subscription_confirmation: boolean;
  default_rate_per_second: number;
  default_daily_quota: number;
  quota_timezone: string;
};

export type DeliveryChannelSummary = {
  id: string;
  workspace_id: string;
  provider: DeliveryProviderName;
  display_name: string;
  status: "incomplete" | "configured" | "verified" | "error" | "disconnected";
  is_primary: boolean;
  region?: string;
  sender_domain?: string;
  sender_address: string;
  sender_alias: string;
  credential_configured: boolean;
  credential_hint?: string;
  tracking_enabled: boolean;
  version: number;
  updated_at: string;
};

const awsRegionPattern = /^[a-z]{2}(-gov)?-[a-z]+-[0-9]$/;

const providerUiCopy: Record<
  DeliveryProviderName,
  {
    tagline: string;
    credentialIdLabel: string;
    credentialSecretLabel: string;
    acceptedTestLabel: string;
    sandboxNotice?: string;
  }
> = {
  aliyun_directmail: {
    tagline: "每个工作区使用自己的阿里云账号与发件域名。",
    credentialIdLabel: "AccessKey ID",
    credentialSecretLabel: "AccessKey Secret",
    acceptedTestLabel: "DirectMail 已接收",
  },
  amazon_ses: {
    tagline: "每个工作区使用自己的 AWS 账号与 SES 发信身份。",
    credentialIdLabel: "AWS 访问密钥 ID",
    credentialSecretLabel: "AWS 秘密访问密钥",
    acceptedTestLabel: "SES 已接收",
    sandboxNotice:
      "新 SES 账号默认处于沙箱：仅可向已验证邮箱发送，约 200 封/日、1 封/秒。生产权限需单独向 AWS 申请，沙箱限制不是配置错误。",
  },
  resend: {
    tagline: "使用工作区自己的 Resend 账号和已验证域名。",
    credentialIdLabel: "API Key 标识",
    credentialSecretLabel: "API Key",
    acceptedTestLabel: "Resend 已接收",
  },
  sendgrid: {
    tagline:
      "每个工作区使用自己的 SendGrid 账号与 Domain Authentication 发件域。",
    credentialIdLabel: "API Key 标识",
    credentialSecretLabel: "API Key",
    acceptedTestLabel: "SendGrid 已接收",
    sandboxNotice:
      "SendGrid 须完成 Domain Authentication 与 Event Webhook（Signed）配置；API Key 需具备 Mail Send 权限。",
  },
};

export const sendGridDataCenterOptions = [
  { value: "global", label: "全球（api.sendgrid.com）" },
  { value: "eu", label: "欧盟（api.eu.sendgrid.com）" },
] as const;

export function sendGridDataCenterLabel(value: string | undefined) {
  if (!value) return "未设置";
  return (
    sendGridDataCenterOptions.find((option) => option.value === value)?.label ??
    value
  );
}

export function mergeProviderRecord(
  record: DeliveryProviderRecord,
): DeliveryProviderRecord & (typeof providerUiCopy)[DeliveryProviderName] {
  return { ...record, ...providerUiCopy[record.provider] };
}

export function directMailRegionLabel(region: string | undefined) {
  if (!region) return "未设置";
  return directMailRegionLabels[region as DirectMailRegion] ?? region;
}

export function regionFieldKind(provider: DeliveryProviderName) {
  if (provider === "resend") return "none";
  if (provider === "aliyun_directmail" || provider === "sendgrid") {
    return "select";
  }
  return "text";
}

export function regionFieldLabel(provider: DeliveryProviderName) {
  if (provider === "resend") return "";
  if (provider === "aliyun_directmail") return "阿里云区域";
  if (provider === "sendgrid") return "SendGrid 数据中心";
  return "AWS 区域";
}

export function directMailRegionOptions() {
  return directMailRegions.map((region) => ({
    value: region,
    label: directMailRegionLabels[region],
  }));
}

export function validateProviderRegion(
  provider: DeliveryProviderName,
  region: string,
) {
  if (provider === "aliyun_directmail") {
    return (directMailRegions as readonly string[]).includes(region);
  }
  if (provider === "sendgrid") {
    return sendGridDataCenterOptions.some((option) => option.value === region);
  }
  return provider === "resend" ? region === "" : awsRegionPattern.test(region);
}

export function capabilityRows(
  provider: DeliveryProviderRecord | DeliveryProviderCapabilities,
) {
  const source =
    "supports_open_tracking" in provider && "display_name" in provider
      ? provider
      : provider;
  return [
    {
      label: "打开追踪",
      supported: source.supports_open_tracking,
      value: source.supports_open_tracking ? "支持" : "不支持",
    },
    {
      label: "点击追踪",
      supported: source.supports_click_tracking,
      value: source.supports_click_tracking ? "支持" : "不支持",
    },
    {
      label: "追踪需 HTML 正文",
      supported: source.requires_html_for_tracking,
      value: source.requires_html_for_tracking ? "需要 HTML" : "无需 HTML",
    },
    {
      label: "退订链接免追踪",
      supported: source.supports_link_tracking_opt_out,
      value: source.supports_link_tracking_opt_out ? "支持" : "不支持",
    },
    {
      label: "Webhook 订阅握手",
      supported: source.requires_webhook_subscription_confirmation,
      value: source.requires_webhook_subscription_confirmation
        ? "需要握手"
        : "无需握手",
    },
  ];
}

export function providerQuotaHint(provider: DeliveryProviderRecord) {
  const tzLabel =
    provider.quota_timezone === "Asia/Shanghai"
      ? "北京时间每日 00:00 重置"
      : `${provider.quota_timezone} 每日 00:00 重置`;
  return `默认限速 ${provider.default_rate_per_second} 封/秒、${provider.default_daily_quota} 封/日（${tzLabel}）`;
}

export function trackingFieldLabel(provider: DeliveryProviderName) {
  if (provider === "aliyun_directmail") return "DirectMail 标签";
  if (provider === "sendgrid" || provider === "resend") return null;
  return "SES 配置集名称";
}

export function trackingFieldHelp(provider: DeliveryProviderName) {
  if (provider === "resend") return "暂不支持行为追踪。";
  if (provider === "aliyun_directmail") {
    return "标签须先在当前阿里云邮件推送账号中创建，仅支持字母、数字和下划线。";
  }
  if (provider === "sendgrid") {
    return "SendGrid 在 Mail Send 请求中开关打开/点击追踪，无需额外配置字段。";
  }
  return "配置集须已在 SES 控制台创建并启用事件发布，仅支持字母、数字、下划线和连字符。";
}

export function trackingDisabledReason(
  capabilities: DeliveryProviderCapabilities,
) {
  if (
    capabilities.supports_open_tracking ||
    capabilities.supports_click_tracking
  ) {
    return null;
  }
  return `${capabilities.display_name} 不支持打开或点击追踪。`;
}
