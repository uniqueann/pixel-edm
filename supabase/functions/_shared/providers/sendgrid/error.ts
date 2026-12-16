import type { DeliveryFailure } from "../types.ts";

export class SendGridError extends Error {
  readonly failure: DeliveryFailure;

  constructor(failure: DeliveryFailure) {
    super(failure.error_code);
    this.failure = failure;
    this.name = "SendGridError";
  }
}

type SendGridHttpError = {
  name: "SendGridHttpError";
  status: number;
  code?: string;
  retryAfterSeconds?: number;
};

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

function safeToken(raw: unknown, maxLen = 80) {
  if (typeof raw !== "string" || !raw.trim()) return "";
  return raw
    .trim()
    .replace(/[^A-Za-z0-9._:-]/g, "_")
    .slice(0, maxLen);
}

/** 解析 Retry-After（秒数或 HTTP 日期）或 X-RateLimit-Reset（Unix 秒），上限 86400 秒。 */
export function parseSendGridRetryAfter(
  headers: Headers,
  nowMs = Date.now(),
): number | undefined {
  const retryAfter = headers.get("retry-after")?.trim();
  if (retryAfter) {
    if (/^\d+$/.test(retryAfter)) {
      const seconds = Number(retryAfter);
      if (Number.isSafeInteger(seconds) && seconds > 0)
        return Math.min(seconds, 86400);
    } else {
      const targetMs = Date.parse(retryAfter);
      if (Number.isFinite(targetMs)) {
        const delta = Math.ceil((targetMs - nowMs) / 1000);
        if (delta > 0) return Math.min(delta, 86400);
      }
    }
  }
  const resetAt = headers.get("x-ratelimit-reset")?.trim();
  if (resetAt && /^\d+$/.test(resetAt)) {
    const delta = Math.ceil(Number(resetAt) - nowMs / 1000);
    if (Number.isFinite(delta) && delta > 0) return Math.min(delta, 86400);
  }
  return undefined;
}

export function sendGridHttpFailure(
  status: number,
  rawMessage?: unknown,
  retryAfterSeconds?: number,
): DeliveryFailure {
  const message = typeof rawMessage === "string" ? rawMessage.trim() : "";
  const lower = message.toLowerCase();
  const suffix = safeToken(message);

  if (
    (status === 400 || status === 401 || status === 403) &&
    /maximum credits exceeded|credits exceeded/.test(lower)
  ) {
    return failure("configuration", "SENDGRID_CREDITS_EXCEEDED");
  }
  if (
    (status === 400 || status === 401 || status === 403) &&
    /verified sender identity|sender identity|domain.*not.*verified|does not match a verified/.test(
      lower,
    )
  ) {
    return failure("configuration", "SENDGRID_SENDER_NOT_VERIFIED");
  }
  if (status === 401 || status === 403) {
    return failure(
      "authentication",
      suffix ? `HTTP_${status}_${suffix}` : `HTTP_${status}`,
    );
  }
  if (status === 429) {
    return failure("rate_limit", "SENDGRID_RATE_LIMIT", retryAfterSeconds);
  }
  if (status === 400 || status === 413 || status === 422) {
    return failure(
      "configuration",
      suffix ? `HTTP_${status}_${suffix}` : `HTTP_${status}`,
    );
  }
  if (status >= 500) {
    return failure(
      "temporary",
      suffix ? `HTTP_${status}_${suffix}` : `HTTP_${status}`,
      retryAfterSeconds,
    );
  }
  if (status >= 400) {
    return failure(
      "permanent",
      suffix ? `HTTP_${status}_${suffix}` : `HTTP_${status}`,
    );
  }
  return failure("unknown", `HTTP_${status}`);
}

export function sendGridHttpError(
  status: number,
  code?: string,
  retryAfterSeconds?: number,
): SendGridHttpError {
  return { name: "SendGridHttpError", status, code, retryAfterSeconds };
}

export function classifySendGridError(error: unknown): DeliveryFailure {
  if (error instanceof SendGridError) return error.failure;
  if (error && typeof error === "object") {
    const candidate = error as {
      name?: unknown;
      status?: unknown;
      code?: unknown;
      retryAfterSeconds?: unknown;
    };
    if (
      candidate.name === "SendGridHttpError" &&
      typeof candidate.status === "number"
    ) {
      return sendGridHttpFailure(
        candidate.status,
        candidate.code,
        typeof candidate.retryAfterSeconds === "number"
          ? candidate.retryAfterSeconds
          : undefined,
      );
    }
  }

  const errorName = error instanceof Error ? error.name : "";
  const errorMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const errorCode =
    error &&
    typeof error === "object" &&
    typeof (error as { code?: unknown }).code === "string"
      ? String((error as { code: string }).code)
      : "";

  const directCode = safeToken(errorMessage, 100) || safeToken(errorCode, 100);
  if (/^CREDENTIAL_[A-Z_]+$/.test(directCode)) {
    return failure("configuration", directCode);
  }
  if (
    /^(SENDGRID_API_HOST_INVALID|SENDGRID_HEADER_INVALID|SENDGRID_INVALID_INPUT|TRACKING_HTML_BODY_REQUIRED|TRACKING_CAPABILITY_UNSUPPORTED)$/.test(
      directCode,
    )
  ) {
    return failure("configuration", directCode);
  }
  if (
    directCode === "SENDGRID_RECEIPT_MISSING" ||
    directCode === "PROVIDER_RECEIPT_INCOMPLETE"
  ) {
    return failure("unknown", "SENDGRID_RECEIPT_MISSING");
  }

  const combined = `${errorName} ${errorMessage} ${errorCode}`.toLowerCase();
  if (
    errorName === "AbortError" ||
    errorName === "TimeoutError" ||
    error instanceof TypeError ||
    /timeout|network|socket|connection|abort|requestaborted|fetch failed|econn|enotfound|etimedout/.test(
      combined,
    )
  ) {
    return failure(
      "unknown",
      errorName === "AbortError" || errorName === "TimeoutError"
        ? "SENDGRID_TIMEOUT"
        : "SENDGRID_NETWORK_ERROR",
    );
  }

  const fallback =
    safeToken(errorCode, 100) ||
    safeToken(errorMessage, 100) ||
    (errorName && errorName !== "Error" ? safeToken(errorName, 100) : "") ||
    "SENDGRID_RESULT_UNKNOWN";
  return failure("unknown", fallback);
}
