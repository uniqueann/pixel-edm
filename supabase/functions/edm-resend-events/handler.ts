import { resendAdapter } from "../_shared/providers/resend/adapter.ts";
import {
  openCredentialEnvelope,
  type CredentialEnvelope,
} from "../_shared/credential-envelope.ts";
import { sha256Hex } from "../_shared/eventbridge-signature.mjs";

const maximumBodyBytes = 256 * 1024;

type RpcError = { message?: string; code?: string };

type RpcResult = {
  data: unknown;
  error: RpcError | null;
};

export type ResendEventsAdmin = {
  rpc: (
    name: string,
    args: { payload: Record<string, unknown> },
  ) => Promise<RpcResult>;
};

export type ResendEventsDeps = {
  getEnv: (key: string) => string | undefined;
  createAdmin: (
    supabaseUrl: string,
    serviceRoleKey: string,
  ) => ResendEventsAdmin;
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

/**
 * 处理 Resend 回执 Webhook。
 * 错误分层：体积超限 413；验签失败 401；报文格式（UTF-8/JSON）错误 400；
 * 其余异常（密钥环缺失、密文解密失败、数据库或网络异常等）一律 500，避免误报为鉴权失败。
 */
export async function handleResendEvents(
  request: Request,
  deps: ResendEventsDeps,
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
    const { data: channel, error: authorizationError } = await admin.rpc(
      "resend_webhook_secret",
      { payload: { channel_id: channelId, token_digest: tokenDigest } },
    );
    if (authorizationError) return json({ error: "回执服务暂不可用" }, 500);
    if (!channel) return json({ error: "回执鉴权失败" }, 401);
    const { workspace_id, credential } = channel as {
      workspace_id: string;
      credential: CredentialEnvelope;
    };
    const keyringSource = deps.getEnv("EDM_CREDENTIAL_KEYRING");
    if (!keyringSource) return json({ error: "回执服务配置不完整" }, 500);
    const secret = await openCredentialEnvelope({
      keyringSource,
      context: {
        workspaceId: workspace_id,
        channelId,
        credentialVersion: credential.credential_version,
        provider: "resend-webhook",
      },
      envelope: credential,
    });
    const rawBytes = await readLimitedBytes(request.body, maximumBodyBytes);
    let rawBody: string;
    try {
      rawBody = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
    } catch {
      throw new Error("INVALID_UTF8");
    }
    let verified: Awaited<
      ReturnType<typeof resendAdapter.verifyWebhookSignature>
    >;
    try {
      verified = await resendAdapter.verifyWebhookSignature({
        requestUrl: request.url,
        headers: request.headers,
        rawBody,
        providerConfig: {},
        signingSecret: secret.accessKeySecret,
      });
    } catch (error) {
      // 验签通过后才会解析 JSON；JSON 非法属于请求格式问题，其余异常按内部错误处理。
      if (error instanceof SyntaxError) throw new Error("INVALID_JSON");
      throw error;
    }
    const normalizedEvents = resendAdapter.parseWebhookEvent(verified);
    if (!normalizedEvents.length)
      return json({ received: true, count: 0, data: [] });

    const payloadSha256 = await sha256Hex(rawBytes);
    const results: unknown[] = [];
    for (const normalized of normalizedEvents) {
      const { data, error } = await admin.rpc("webhook_ingest_delivery_event", {
        payload: {
          channel_id: channelId,
          token_digest: tokenDigest,
          payload_sha256: payloadSha256,
          ...normalized,
          signing_version: credential.credential_version,
        },
      });
      if (error) {
        if (error.message?.includes("WEBHOOK_EVENT_ID_CONFLICT"))
          return json({ error: "回执事件标识冲突" }, 409);
        if (error.message?.includes("WEBHOOK_UNAUTHORIZED"))
          return json({ error: "回执鉴权失败" }, 401);
        console.error("[edm-resend-events] 回执入库失败", {
          channel_id: channelId,
          error_code: error.code,
        });
        return json({ error: "回执暂时无法处理" }, 500);
      }
      if ((data as { status?: string } | null)?.status === "retry")
        return json({ error: "等待发送结果" }, 503);
      results.push(data);
    }
    return json({ received: true, count: results.length });
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    const status =
      code === "CONTENT_TOO_LARGE"
        ? 413
        : code === "INVALID_SIGNATURE"
          ? 401
          : code === "INVALID_UTF8" || code === "INVALID_JSON"
            ? 400
            : 500;
    console.error("[edm-resend-events] 回执处理失败", {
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
