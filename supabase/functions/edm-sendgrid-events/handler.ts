import { sendGridAdapter } from "../_shared/providers/sendgrid/adapter.ts";
import { sha256Hex } from "../_shared/eventbridge-signature.mjs";

const maximumBodyBytes = 256 * 1024;

type RpcError = { message?: string; code?: string };

type RpcResult = {
  data: unknown;
  error: RpcError | null;
};

export type SendGridEventsAdmin = {
  rpc: (
    name: string,
    args: { payload: Record<string, unknown> },
  ) => Promise<RpcResult>;
};

export type SendGridEventsDeps = {
  getEnv: (key: string) => string | undefined;
  createAdmin: (
    supabaseUrl: string,
    serviceRoleKey: string,
  ) => SendGridEventsAdmin;
};

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function readLimitedBytes(
  stream: ReadableStream<Uint8Array> | null,
  maximumBytes: number,
) {
  if (!stream) return new Uint8Array();
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximumBytes) {
      await reader.cancel();
      throw new Error("CONTENT_TOO_LARGE");
    }
    chunks.push(value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

const authErrorCodes = new Set([
  "SENDGRID_SIGNATURE_HEADERS_MISSING",
  "SENDGRID_TIMESTAMP_INVALID",
  "SENDGRID_TIMESTAMP_EXPIRED",
  "SENDGRID_SIGNATURE_INVALID",
]);

const invalidPayloadCodes = new Set([
  "INVALID_UTF8",
  "INVALID_JSON",
  "SENDGRID_EVENT_INVALID",
  "SENDGRID_EVENT_RECIPIENT_INVALID",
  "SENDGRID_EVENT_TIME_INVALID",
  "SENDGRID_EVENT_MESSAGE_ID_INVALID",
  "SENDGRID_EVENT_TYPE_UNSUPPORTED",
]);

/**
 * 处理 SendGrid Signed Event Webhook 回执。
 * 错误分层：体积超限 413；验签/时间戳失败 401；UTF-8/JSON 或事件格式错误 400；
 * 发送结果尚未落库返回 503 触发重试；其余异常（配置缺失、存储公钥损坏、数据库异常）一律 500。
 */
export async function handleSendGridEvents(
  request: Request,
  deps: SendGridEventsDeps,
): Promise<Response> {
  if (request.method !== "POST") return json({ error: "请求方式无效" }, 405);
  const requestUrl = new URL(request.url);
  const channelId = requestUrl.searchParams.get("channel_id") ?? "";
  const token =
    requestUrl.searchParams.get("token") ??
    request.headers.get("x-edm-webhook-token") ??
    "";
  if (!/^[0-9a-f-]{36}$/i.test(channelId) || token.length < 32)
    return json({ error: "回执通道无效" }, 400);
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > maximumBodyBytes)
    return json({ error: "回执内容过大" }, 413);

  const supabaseUrl = deps.getEnv("SUPABASE_URL");
  const serviceRoleKey = deps.getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey)
    return json({ error: "回执服务配置不完整" }, 500);
  const admin = deps.createAdmin(supabaseUrl, serviceRoleKey);

  try {
    const tokenDigest = await sha256Hex(token);
    const { data: configData, error: configError } = await admin.rpc(
      "sendgrid_webhook_config",
      { payload: { channel_id: channelId, token_digest: tokenDigest } },
    );
    if (configError) return json({ error: "回执服务暂不可用" }, 500);
    if (!configData) return json({ error: "回执鉴权失败" }, 401);
    const config = configData as {
      workspace_id: string;
      event_webhook_public_key: string;
    };

    const rawBytes = await readLimitedBytes(request.body, maximumBodyBytes);
    let rawBody: string;
    try {
      rawBody = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
    } catch {
      throw new Error("INVALID_UTF8");
    }

    const verified = await sendGridAdapter.verifyWebhookSignature({
      requestUrl: request.url,
      headers: request.headers,
      rawBody,
      providerConfig: {
        event_webhook_public_key: config.event_webhook_public_key,
      },
    });
    const rawItems = Array.isArray(verified.payload)
      ? verified.payload
      : [verified.payload];

    const encoder = new TextEncoder();
    const results: unknown[] = [];
    for (const rawItem of rawItems) {
      const normalizedList = sendGridAdapter.parseWebhookEvent({
        kind: "notification",
        payload: [rawItem],
      });
      if (!normalizedList.length) continue;

      // 按单条事件独立计算摘要，避免 SendGrid 批重投重新打包时触发假性 EVENT_ID_CONFLICT。
      const itemSha256 = await sha256Hex(
        encoder.encode(JSON.stringify(rawItem)),
      );
      for (const normalized of normalizedList) {
        const { data, error } = await admin.rpc(
          "webhook_ingest_delivery_event",
          {
            payload: {
              channel_id: channelId,
              token_digest: tokenDigest,
              payload_sha256: itemSha256,
              ...normalized,
            },
          },
        );
        if (error) {
          if (error.message?.includes("WEBHOOK_EVENT_ID_CONFLICT"))
            return json({ error: "回执事件标识冲突" }, 409);
          if (error.message?.includes("WEBHOOK_UNAUTHORIZED"))
            return json({ error: "回执鉴权失败" }, 401);
          console.error("[edm-sendgrid-events] 回执入库失败", {
            channel_id: channelId,
            error_code: error.code,
          });
          return json({ error: "回执暂时无法处理" }, 500);
        }
        if ((data as { status?: string } | null)?.status === "retry")
          return json({ error: "等待发送结果" }, 503);
        results.push(data);
      }
    }
    return json({ received: true, count: results.length });
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    const status =
      code === "CONTENT_TOO_LARGE"
        ? 413
        : authErrorCodes.has(code)
          ? 401
          : invalidPayloadCodes.has(code)
            ? 400
            : 500;
    console.error("[edm-sendgrid-events] 回执处理失败", {
      channel_id: channelId,
      error_code: code.slice(0, 100),
    });
    return json(
      {
        error:
          status === 413
            ? "回执内容过大"
            : status === 401
              ? "回执鉴权失败"
              : status === 400
                ? "回执格式无效"
                : "回执暂时无法处理",
      },
      status,
    );
  }
}
