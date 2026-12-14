import type {
  NormalizedDeliveryEvent,
  VerifiedWebhook,
  VerifyWebhookInput,
} from "../types.ts";

function bytes(input: string) {
  return Uint8Array.from(atob(input), (c) => c.charCodeAt(0));
}

export async function verifyResendWebhook(
  input: VerifyWebhookInput,
): Promise<VerifiedWebhook> {
  const id = input.headers.get("svix-id");
  const ts = input.headers.get("svix-timestamp");
  const signatures = input.headers.get("svix-signature");
  const secret = input.signingSecret;
  if (
    !id ||
    id.length > 255 ||
    !ts ||
    !/^\d{10}$/.test(ts) ||
    Math.abs((input.now ?? Date.now()) / 1000 - Number(ts)) > 300 ||
    !signatures ||
    !secret?.startsWith("whsec_")
  )
    throw new Error("INVALID_SIGNATURE");
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(secret.slice(6)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const data = new TextEncoder().encode([id, ts, input.rawBody].join("."));
  for (const item of signatures.split(" ")) {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(item)) continue;
    if (await crypto.subtle.verify("HMAC", key, bytes(item.slice(3)), data)) {
      return {
        kind: "notification",
        providerEventId: id,
        payload: JSON.parse(input.rawBody),
      };
    }
  }
  throw new Error("INVALID_SIGNATURE");
}

export function parseResendEvent(
  input: VerifiedWebhook,
): NormalizedDeliveryEvent[] {
  if (input.kind !== "notification" || !input.providerEventId) return [];
  const event = input.payload as {
    type: string;
    created_at: string;
    data?: {
      email_id: string;
      to: string[];
      tags?: Record<string, string>;
      bounce?: { type?: string };
      failed?: { reason?: string };
    };
  };
  const d = event?.data;
  if (
    !d?.tags ||
    !Array.isArray(d.to) ||
    d.to.length !== 1 ||
    typeof d.to[0] !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(d.email_id) ||
    !Number.isFinite(Date.parse(event.created_at))
  )
    return [];
  const test = d.tags.edm_test;
  const task = d.tags.edm_task;
  if (Boolean(test) === Boolean(task) || !/^[0-9a-f-]{36}$/i.test(test || task))
    return [];
  const base = {
    provider_event_id: input.providerEventId,
    provider_event_type: event.type,
    provider_message_id: d.email_id,
    recipient_email: d.to[0].trim().toLowerCase(),
    occurred_at: event.created_at,
    ...(test ? { test_attempt_id: test } : { delivery_task_id: task }),
  };
  switch (event.type) {
    case "email.delivered":
      return [{ ...base, event_type: "delivery_succeeded" }];
    case "email.complained":
      return [{ ...base, event_type: "fbl_complaint" }];
    case "email.bounced": {
      const type = d.bounce?.type;
      return [
        {
          ...base,
          event_type: "delivery_failed",
          failure_class:
            type === "Permanent"
              ? "hard_bounce"
              : type === "Transient"
                ? "soft_bounce"
                : "undetermined",
        },
      ];
    }
    case "email.failed":
    case "email.suppressed":
      return [
        {
          ...base,
          event_type: "delivery_failed",
          failure_class: "undetermined",
          error_code:
            event.type === "email.suppressed"
              ? "RESEND_SUPPRESSED"
              : d.failed?.reason === "reached_daily_quota"
                ? "RESEND_DAILY_QUOTA_EXCEEDED"
                : d.failed?.reason === "reached_monthly_quota"
                  ? "RESEND_MONTHLY_QUOTA_EXCEEDED"
                  : "RESEND_SEND_FAILED",
        },
      ];
    default:
      return [];
  }
}
