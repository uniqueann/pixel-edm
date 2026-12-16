/** 发信通道 API Key 的纯校验规则：长度与厂商前缀分开判断，便于表单与单测复用。 */

const MIN_API_KEY_LENGTH = 20;
const RESEND_KEY_PATTERN = /^re_[A-Za-z0-9_-]+$/;
const SENDGRID_KEY_PATTERN = /^SG\.[A-Za-z0-9._-]+$/;

/**
 * 返回 API Key 的校验错误码，合法时返回 null。
 * 长度不足优先提示；Resend 要求 re_ 前缀，SendGrid 要求 SG. 前缀。
 */
export function channelApiKeyIssueCode(
  secret: string,
  providerOrIsResend:
    boolean | "aliyun_directmail" | "amazon_ses" | "sendgrid" | "resend",
): string | null {
  if (secret.length < MIN_API_KEY_LENGTH)
    return "validation.channelApiKeyTooShort";
  const provider =
    typeof providerOrIsResend === "boolean"
      ? providerOrIsResend
        ? "resend"
        : "sendgrid_legacy"
      : providerOrIsResend;
  if (provider === "resend" && !RESEND_KEY_PATTERN.test(secret))
    return "validation.channelResendKeyFormat";
  if (provider === "sendgrid" && !SENDGRID_KEY_PATTERN.test(secret))
    return "validation.channelSendgridKeyFormat";
  return null;
}
