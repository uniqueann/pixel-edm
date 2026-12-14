import type {
  DeliveryAdapter,
  DeliveryFailure,
  DeliverySendInput,
} from "../types.ts";
import { parseResendEvent, verifyResendWebhook } from "./webhook.ts";

class ResendError extends Error {
  readonly failure: DeliveryFailure;
  constructor(failure: DeliveryFailure) {
    super(failure.error_code);
    this.failure = failure;
    this.name = "ResendError";
  }
}

function failure(
  category: DeliveryFailure["error_category"],
  code: string,
  retryAfter?: number,
): DeliveryFailure {
  return {
    status: category === "unknown" ? "unknown" : "failed",
    error_category: category,
    error_code: code,
    ...(retryAfter && retryAfter > 0 && Number.isSafeInteger(retryAfter)
      ? { retry_after_seconds: Math.min(retryAfter, 86400) }
      : {}),
  };
}

export function classifyResendError(error: unknown): DeliveryFailure {
  if (error instanceof ResendError) return error.failure;
  if (error instanceof Error && /^CREDENTIAL_[A-Z_]+$/.test(error.message))
    return failure("configuration", error.message);
  return failure("unknown", "RESEND_RESULT_UNKNOWN");
}

export function resendHttpFailure(
  status: number,
  name: unknown,
  retryAfter?: number,
) {
  if (name === "daily_quota_exceeded" || name === "monthly_quota_exceeded")
    return failure("configuration", "RESEND_" + name.toUpperCase());
  if (name === "concurrent_idempotent_requests")
    return failure("temporary", "RESEND_IN_PROGRESS", retryAfter);
  if (name === "invalid_idempotent_request")
    return failure("configuration", "RESEND_IDEMPOTENCY_CONFLICT");
  if (status === 429)
    return failure("rate_limit", "RESEND_RATE_LIMIT", retryAfter);
  if (status >= 500)
    return failure("temporary", "RESEND_TEMPORARY", retryAfter);
  if (status === 403 && name === "validation_error")
    return failure("configuration", "RESEND_DOMAIN_INVALID");
  if (status === 401 || status === 403)
    return failure("authentication", "RESEND_KEY_DENIED");
  return failure("configuration", "RESEND_HTTP_" + status);
}

export async function sendResend(
  input: DeliverySendInput,
  fetcher: typeof fetch = fetch,
) {
  const { requestContext: ctx, senderAlias, senderAddress, headers } = input;
  if (
    !ctx ||
    !/^[a-f0-9-]{36}$/i.test(ctx.id) ||
    input.trackingEnabled ||
    [
      senderAddress,
      senderAlias,
      input.subject,
      input.replyToAddress,
      ...Object.values(headers ?? {}),
    ].some((v) => v && /[\r\n]/.test(v)) ||
    /[<>]/.test(senderAlias) ||
    Object.keys(headers ?? {}).some(
      (k) => !/^List-Unsubscribe(-Post)?$/i.test(k),
    )
  )
    throw new ResendError(failure("configuration", "RESEND_INVALID_INPUT"));
  const alias =
    '"' + senderAlias.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"';
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + input.credentials.accessKeySecret,
      "Idempotency-Key": "edm/" + ctx.kind + "/" + ctx.id,
    },
    body: JSON.stringify({
      from: alias + " <" + senderAddress + ">",
      to: [input.recipientEmail],
      reply_to: input.replyToAddress || undefined,
      subject: input.subject,
      text: input.textBody,
      headers,
      tags: [{ name: "edm_" + ctx.kind, value: ctx.id }],
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ResendError(
      resendHttpFailure(
        response.status,
        data?.name,
        Number(response.headers.get("retry-after")),
      ),
    );
  if (typeof data?.id !== "string" || !/^[a-f0-9-]{36}$/i.test(data.id))
    throw new ResendError(failure("unknown", "RESEND_RECEIPT_MISSING"));
  return {
    providerRequestId: data.id,
    providerAcceptanceId: data.id,
    providerMessageId: data.id,
  };
}

export const resendAdapter: DeliveryAdapter = {
  provider: "resend",
  capabilities: {
    supportsOpenTracking: false,
    supportsClickTracking: false,
    requiresHtmlForTracking: false,
    supportsLinkTrackingOptOut: false,
    requiresWebhookSubscriptionConfirmation: false,
  },
  send: sendResend,
  classifyError: classifyResendError,
  verifyWebhookSignature: verifyResendWebhook,
  parseWebhookEvent: parseResendEvent,
};
