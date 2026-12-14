/** 发信通道 API Key 的纯校验规则：长度与 Resend 前缀分开判断，便于表单与单测复用。 */

const MIN_API_KEY_LENGTH = 20;
const RESEND_KEY_PATTERN = /^re_[A-Za-z0-9_-]+$/;

/**
 * 返回 API Key 的校验错误码，合法时返回 null。
 * 长度不足优先提示；仅 Resend 额外要求 re_ 前缀，SendGrid 不受影响。
 */
export function channelApiKeyIssueCode(
  secret: string,
  isResend: boolean,
): string | null {
  if (secret.length < MIN_API_KEY_LENGTH)
    return "validation.channelApiKeyTooShort";
  if (isResend && !RESEND_KEY_PATTERN.test(secret))
    return "validation.channelResendKeyFormat";
  return null;
}
