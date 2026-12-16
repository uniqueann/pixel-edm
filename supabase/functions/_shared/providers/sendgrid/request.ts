export type SendGridRequestInput = {
  requestContext?: { kind: "test" | "task"; id: string };
  senderAddress: string;
  senderAlias: string;
  replyToAddress?: string | null;
  recipientEmail: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  trackingEnabled: boolean;
  headers?: Record<string, string>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveSendGridApiBaseUrl(apiHost: unknown) {
  const host =
    typeof apiHost === "string" && apiHost.trim() ? apiHost.trim() : "global";
  if (host === "eu") return "https://api.eu.sendgrid.com";
  if (host === "global") return "https://api.sendgrid.com";
  throw new Error("SENDGRID_API_HOST_INVALID");
}

function mailHeaders(headers?: Record<string, string>) {
  if (!headers) return undefined;
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (
      !/^[A-Za-z0-9-]{1,126}$/.test(name) ||
      !value ||
      value.length > 870 ||
      /[\r\n]/.test(value)
    )
      throw new Error("SENDGRID_HEADER_INVALID");
    result[name] = value;
  }
  return Object.keys(result).length ? result : undefined;
}

export function buildSendGridMailPayload(input: SendGridRequestInput) {
  if (input.trackingEnabled && !input.htmlBody)
    throw new Error("TRACKING_HTML_BODY_REQUIRED");
  if (input.requestContext && !UUID_PATTERN.test(input.requestContext.id))
    throw new Error("SENDGRID_INVALID_INPUT");

  const senderAddress = input.senderAddress.trim();
  const senderAlias = input.senderAlias.trim();
  const recipientEmail = input.recipientEmail.trim();
  const replyToAddress = input.replyToAddress?.trim() || undefined;
  if (
    !senderAddress ||
    !senderAlias ||
    !recipientEmail ||
    !input.subject ||
    [
      senderAddress,
      senderAlias,
      recipientEmail,
      input.subject,
      replyToAddress,
    ].some((value) => value && /[\r\n]/.test(value))
  ) {
    throw new Error("SENDGRID_INVALID_INPUT");
  }

  const content = [{ type: "text/plain", value: input.textBody }];
  if (input.htmlBody)
    content.push({ type: "text/html", value: input.htmlBody });

  const payload: Record<string, unknown> = {
    personalizations: [
      {
        to: [{ email: recipientEmail }],
        subject: input.subject,
      },
    ],
    from: { email: senderAddress, name: senderAlias },
    content,
    // 显式下发追踪与 ASM 开关，防止账号级默认设置覆盖未开启追踪的邮件或测试信。
    tracking_settings: {
      click_tracking: input.trackingEnabled
        ? { enable: true, enable_text: false }
        : { enable: false, enable_text: false },
      open_tracking: { enable: input.trackingEnabled },
      subscription_tracking: { enable: false },
    },
  };
  if (input.requestContext) {
    payload.custom_args = {
      [`edm_${input.requestContext.kind}`]: input.requestContext.id,
    };
  }
  if (replyToAddress) payload.reply_to = { email: replyToAddress };
  const headers = mailHeaders(input.headers);
  if (headers) payload.headers = headers;
  return payload;
}
