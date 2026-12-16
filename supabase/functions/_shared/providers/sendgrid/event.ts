import type { NormalizedDeliveryEvent, VerifiedWebhook } from "../types.ts";

type RecordValue = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown, code = "SENDGRID_EVENT_INVALID"): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(code);
  return value as RecordValue;
}

function string(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function recipient(value: unknown) {
  const email = string(value)?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254)
    throw new Error("SENDGRID_EVENT_RECIPIENT_INVALID");
  return email;
}

function occurredAt(value: unknown) {
  let seconds: number;
  if (typeof value === "number") seconds = value;
  else if (typeof value === "string" && /^\d+$/.test(value.trim()))
    seconds = Number(value.trim());
  else throw new Error("SENDGRID_EVENT_TIME_INVALID");
  if (!Number.isFinite(seconds) || seconds <= 0)
    throw new Error("SENDGRID_EVENT_TIME_INVALID");
  return new Date(seconds * 1000).toISOString();
}

/** SendGrid Event Webhook 的 sg_message_id 会在响应头 X-Message-Id 后追加 .filter/.recvd 段；此处剥离后缀以匹配发送记录。 */
export function normalizeSendGridMessageId(sgMessageId: string) {
  const trimmed = sgMessageId.trim();
  if (!trimmed || trimmed.length > 255)
    throw new Error("SENDGRID_EVENT_MESSAGE_ID_INVALID");
  const markerIndex = trimmed.search(/\.(?:filter|recvd)/i);
  if (markerIndex > 0) return trimmed.slice(0, markerIndex);
  const dotIndex = trimmed.indexOf(".");
  return dotIndex > 0 ? trimmed.slice(0, dotIndex) : trimmed;
}

function failureClassForBounce(event: RecordValue) {
  const bounceType = string(event.type)?.toLowerCase() ?? "";
  const reason = string(event.reason)?.toLowerCase() ?? "";
  const status = string(event.status)?.toLowerCase() ?? "";
  const classification =
    string(event.bounce_classification)?.toLowerCase() ?? "";

  if (
    classification.includes("invalid address") ||
    classification.includes("hard bounce")
  ) {
    return "hard_bounce" as const;
  }
  if (
    bounceType === "expired" ||
    /^4\./.test(status) ||
    /content|reputation|technical|frequency|volume/.test(classification)
  ) {
    return "soft_bounce" as const;
  }
  if (
    /^5\.1\.[016]$/.test(status) ||
    /invalid|user unknown|unknown user|does not exist|no such user|recipient not found|bad destination/.test(
      reason,
    )
  ) {
    return "hard_bounce" as const;
  }
  if (bounceType === "blocked" || bounceType === "bounce") {
    return "soft_bounce" as const;
  }
  return "undetermined" as const;
}

function classifyDroppedEvent(event: RecordValue) {
  const reason = (string(event.reason) ?? "").toLowerCase();
  if (reason.includes("maximum credits exceeded")) {
    return {
      failureClass: "undetermined" as const,
      failureType: "credits_exceeded",
      errorCode: "SENDGRID_CREDITS_EXCEEDED",
    };
  }
  if (reason.includes("spam")) {
    return {
      failureClass: "complaint" as const,
      failureType: string(event.type) ?? "spam_reporting_address",
      errorCode: string(event.reason)?.slice(0, 100),
    };
  }
  if (
    reason.includes("bounced") ||
    reason.includes("bounce") ||
    reason.includes("invalid")
  ) {
    return {
      failureClass: "hard_bounce" as const,
      failureType: string(event.type) ?? "dropped",
      errorCode: string(event.reason)?.slice(0, 100),
    };
  }
  return {
    failureClass: "undetermined" as const,
    failureType: string(event.type) ?? "dropped",
    errorCode: string(event.reason)?.slice(0, 100),
  };
}

function mapEventType(eventName: string) {
  switch (eventName) {
    case "delivered":
      return {
        event_type: "delivery_succeeded" as const,
        providerStatus: "delivered",
      };
    case "bounce":
      return {
        event_type: "delivery_failed" as const,
        providerStatus: "bounce",
      };
    case "dropped":
      return {
        event_type: "delivery_failed" as const,
        providerStatus: "dropped",
      };
    case "spamreport":
      return {
        event_type: "fbl_complaint" as const,
        providerStatus: "spamreport",
        failureClass: "complaint" as const,
      };
    case "unsubscribe":
    case "group_unsubscribe":
      return {
        event_type: "provider_unsubscribed" as const,
        providerStatus: eventName,
      };
    case "group_resubscribe":
      return {
        event_type: "provider_resubscribed" as const,
        providerStatus: eventName,
      };
    case "open":
      return { event_type: "opened" as const, providerStatus: "open" };
    case "click":
      return { event_type: "clicked" as const, providerStatus: "click" };
    default:
      // 忽略 processed、deferred 与未知事件类型，避免中断同批合法事件。
      return null;
  }
}

function parseSendGridEventItem(raw: unknown): NormalizedDeliveryEvent | null {
  const event = record(raw);
  const eventName = string(event.event)?.toLowerCase();
  if (!eventName) return null;
  const projection = mapEventType(eventName);
  if (!projection) return null;

  // 仅消费携带本通道 custom_args（edm_test / edm_task）的事件，过滤同账号其他应用事件。
  const testAttemptId = string(event.edm_test);
  const deliveryTaskId = string(event.edm_task);
  if (Boolean(testAttemptId) === Boolean(deliveryTaskId)) return null;
  const ownershipId = testAttemptId || deliveryTaskId || "";
  if (!UUID_PATTERN.test(ownershipId)) return null;

  const rawMessageId = string(event.sg_message_id);
  if (!rawMessageId) throw new Error("SENDGRID_EVENT_MESSAGE_ID_INVALID");
  const messageId = normalizeSendGridMessageId(rawMessageId);
  const providerEventId = (
    string(event.sg_event_id) ?? `${messageId}:${eventName}`
  ).slice(0, 255);
  const email = recipient(event.email);

  let failureClass: NormalizedDeliveryEvent["failure_class"] =
    projection.failureClass;
  let failureType = string(event.type);
  let errorCode = (string(event.reason) ?? string(event.status))?.slice(0, 100);
  if (projection.event_type === "delivery_failed") {
    if (eventName === "dropped") {
      const dropped = classifyDroppedEvent(event);
      failureClass = dropped.failureClass;
      failureType = dropped.failureType;
      errorCode = dropped.errorCode;
    } else if (eventName === "bounce") {
      failureClass = failureClassForBounce(event);
    }
  }

  return {
    ...(testAttemptId
      ? { test_attempt_id: testAttemptId }
      : { delivery_task_id: deliveryTaskId }),
    provider_event_id: providerEventId,
    provider_event_type: `sendgrid:${eventName}`,
    event_type: projection.event_type,
    provider_message_id: messageId,
    recipient_email: email,
    provider_status: projection.providerStatus,
    error_code: errorCode,
    failure_type: failureType,
    failure_class: failureClass,
    occurred_at: occurredAt(event.timestamp),
  };
}

export function parseSendGridEvent(
  input: VerifiedWebhook,
): NormalizedDeliveryEvent[] {
  if (input.kind !== "notification")
    throw new Error("SENDGRID_EVENT_TYPE_UNSUPPORTED");
  const payload = input.payload;
  const items = Array.isArray(payload) ? payload : [payload];
  if (!items.length) throw new Error("SENDGRID_EVENT_INVALID");
  const normalized: NormalizedDeliveryEvent[] = [];
  for (const item of items) {
    const event = parseSendGridEventItem(item);
    if (event) normalized.push(event);
  }
  return normalized;
}
