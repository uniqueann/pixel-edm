import {
  buildSendGridMailPayload,
  resolveSendGridApiBaseUrl,
} from "./request.ts";
import { parseSendGridEvent } from "./event.ts";
import { verifySendGridWebhook } from "./webhook.ts";
import {
  classifySendGridError,
  parseSendGridRetryAfter,
  SendGridError,
  sendGridHttpFailure,
} from "./error.ts";
import type { DeliveryAdapter, DeliverySendInput } from "../types.ts";

export { classifySendGridError, sendGridHttpFailure } from "./error.ts";

export async function sendSendGrid(
  input: DeliverySendInput,
  fetcher: typeof fetch = fetch,
) {
  const apiBase = resolveSendGridApiBaseUrl(input.providerConfig.api_host);
  const payload = buildSendGridMailPayload({
    requestContext: input.requestContext,
    senderAddress: input.senderAddress,
    senderAlias: input.senderAlias,
    replyToAddress: input.replyToAddress,
    recipientEmail: input.recipientEmail,
    subject: input.subject,
    textBody: input.textBody,
    htmlBody: input.htmlBody,
    trackingEnabled: input.trackingEnabled,
    headers: input.headers,
  });

  const response = await fetcher(`${apiBase}/v3/mail/send`, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${input.credentials.accessKeySecret}`,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (response.status !== 202) {
    const body = (await response.json().catch(() => null)) as {
      errors?: { message?: string }[];
    } | null;
    const errorMessage = body?.errors?.[0]?.message;
    const retryAfter = parseSendGridRetryAfter(response.headers);
    throw new SendGridError(
      sendGridHttpFailure(response.status, errorMessage, retryAfter),
    );
  }
  const providerMessageId = response.headers.get("x-message-id")?.trim();
  if (!providerMessageId) {
    throw new SendGridError({
      status: "unknown",
      error_category: "unknown",
      error_code: "SENDGRID_RECEIPT_MISSING",
    });
  }
  return {
    providerRequestId: providerMessageId,
    providerAcceptanceId: providerMessageId,
    providerMessageId,
  };
}

export const sendGridAdapter: DeliveryAdapter = {
  provider: "sendgrid",
  capabilities: {
    supportsOpenTracking: true,
    supportsClickTracking: true,
    requiresHtmlForTracking: true,
    supportsLinkTrackingOptOut: true,
    requiresWebhookSubscriptionConfirmation: false,
  },
  send: sendSendGrid,
  classifyError: classifySendGridError,
  parseWebhookEvent: parseSendGridEvent,
  verifyWebhookSignature: verifySendGridWebhook,
};
