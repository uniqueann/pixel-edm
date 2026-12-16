"use server";

import {
  createHash,
  createPublicKey,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/workspace";
import { serverClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";
import {
  AppError,
  buildActionError,
  mapChannelActionError,
} from "@/lib/errors";
import { resolveValidationMessage } from "@/lib/validation-messages";
import { credentialStorageReady, sealProviderCredentials } from "./credentials";
import {
  createDeliveryChannelInput,
  createDeliveryTrackingInput,
  type DeliveryChannel,
  type DeliveryTestAttempt,
} from "./model";
import {
  mergeProviderRecord,
  type DeliveryChannelSummary,
  type DeliveryProviderRecord,
} from "./registry";

function validateSendGridPublicKey(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  if (!stripped || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    throw new AppError("errors.channels.sendgridPublicKeyInvalid");
  }
  const pem = `-----BEGIN PUBLIC KEY-----\n${stripped.replace(/(.{64})/g, "$1\n").trimEnd()}\n-----END PUBLIC KEY-----`;
  try {
    const key = createPublicKey(pem);
    if (
      key.asymmetricKeyType !== "ec" ||
      key.asymmetricKeyDetails?.namedCurve !== "prime256v1"
    ) {
      throw new AppError("errors.channels.sendgridPublicKeyInvalid");
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("errors.channels.sendgridPublicKeyInvalid");
  }
  return trimmed;
}

function deliveryWebhookFunction(provider: string) {
  if (provider === "resend") return "edm-resend-events";
  if (provider === "amazon_ses") return "edm-ses-events";
  if (provider === "sendgrid") return "edm-sendgrid-events";
  return "edm-directmail-events";
}

async function adminWorkspace(workspaceId: string) {
  const context = await getContext();
  if (context.workspace.id !== workspaceId)
    throw new AppError("errors.common.workspaceSwitched");
  if (context.role !== "admin") throw new AppError("errors.channels.adminOnly");
  return serverClient();
}

function actionError(error: unknown) {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return buildActionError(
      issue?.message || "errors.channels.invalidConfig",
      resolveValidationMessage(issue?.message, undefined, "发信通道配置无效。"),
    );
  }
  return mapChannelActionError(error);
}

function normalizeChannel(
  channel: DeliveryChannel,
  baseUrl: string,
): DeliveryChannel {
  const providerConfig = channel.provider_config ?? {};
  const apiHost =
    typeof providerConfig.api_host === "string"
      ? providerConfig.api_host
      : undefined;
  return {
    ...channel,
    region:
      channel.provider === "resend"
        ? ""
        : channel.region ||
          (channel.provider === "sendgrid" && apiHost
            ? apiHost
            : channel.region),
    configuration_set_name:
      typeof providerConfig.configuration_set_name === "string"
        ? providerConfig.configuration_set_name
        : undefined,
    tracking_tag_name:
      channel.tracking_tag_name ??
      (typeof providerConfig.tracking_tag_name === "string"
        ? providerConfig.tracking_tag_name
        : undefined),
    webhook: channel.webhook
      ? {
          ...channel.webhook,
          endpoint: `${baseUrl.replace(/\/+$/, "")}/functions/v1/${deliveryWebhookFunction(channel.provider)}?channel_id=${channel.id}`,
        }
      : undefined,
  };
}

async function loadChannel(
  db: Awaited<ReturnType<typeof serverClient>>,
  workspaceId: string,
  channelId?: string,
) {
  const { data, error } = await db.rpc("get_delivery_channel", {
    payload: {
      workspace_id: workspaceId,
      ...(channelId ? { channel_id: channelId } : {}),
    },
  });
  if (error) throw new Error("发信通道加载失败，请重试。");
  const channel = data as unknown as DeliveryChannel | null;
  if (!channel) return null;
  const { url } = supabaseConfig();
  return normalizeChannel(channel, url);
}

export async function listDeliveryProviders() {
  const db = await serverClient();
  const { data, error } = await db.rpc("list_delivery_providers");
  if (error) throw new Error("发信服务商列表加载失败，请重试。");
  return ((data as unknown as DeliveryProviderRecord[] | null) ?? []).map(
    mergeProviderRecord,
  );
}

export async function listDeliveryChannels(workspaceId: string) {
  const { workspace, role } = await getContext();
  if (workspace.id !== workspaceId)
    throw new Error("工作区已切换，请刷新后重试。");
  const db = await serverClient();
  const { data, error } = await db.rpc("list_delivery_channels", {
    payload: { workspace_id: workspaceId },
  });
  if (error) throw new Error("发信通道列表加载失败，请重试。");
  const channels = (data as unknown as DeliveryChannelSummary[] | null) ?? [];
  if (role !== "admin") {
    return channels.map((channel) => ({
      ...channel,
      credential_hint: undefined,
    }));
  }
  return channels;
}

export async function getDeliveryChannel(channelId?: string) {
  const { workspace } = await getContext();
  const db = await serverClient();
  return loadChannel(db, workspace.id, channelId);
}

export async function getDeliveryTestSummary(channelId: string) {
  const { workspace, role } = await getContext();
  if (role !== "admin") return null;
  const db = await serverClient();
  const { data, error } = await db.rpc("get_delivery_test_summary", {
    payload: { workspace_id: workspace.id, channel_id: channelId },
  });
  if (error) throw new Error("测试发送结果加载失败，请重试。");
  return data as unknown as DeliveryTestAttempt | null;
}

export async function saveDeliveryChannel(input: unknown) {
  try {
    const providers = await listDeliveryProviders();
    const providerName =
      typeof input === "object" &&
      input !== null &&
      "provider" in input &&
      typeof (input as { provider?: unknown }).provider === "string"
        ? (input as { provider: DeliveryProviderRecord["provider"] }).provider
        : "aliyun_directmail";
    const provider = providers.find((row) => row.provider === providerName);
    if (!provider) throw new Error("不支持的发信服务商");
    if (!provider.enabled) throw new Error("该发信服务商暂未开放");

    const parsed = createDeliveryChannelInput({
      provider: provider.provider,
      senderAliasMaxLength: provider.sender_alias_max_length,
      requiresSenderDomain: provider.requires_sender_domain,
    }).parse(input);

    const db = await adminWorkspace(parsed.workspace_id);
    if (!credentialStorageReady())
      throw new Error("服务器尚未配置 EDM 凭据加密密钥。");

    const current = parsed.id
      ? await loadChannel(db, parsed.workspace_id, parsed.id)
      : null;
    if (current && current.provider !== parsed.provider)
      throw new Error("已配置通道不允许修改发信服务商。");
    if (current && current.version !== parsed.expected_version)
      throw new Error("发信通道已被修改，请重新加载后重试。");

    const channelId = current?.id ?? randomUUID();
    const accessKeySecret = parsed.access_key_secret?.trim();
    const accessKeyId =
      parsed.provider === "sendgrid" || parsed.provider === "resend"
        ? accessKeySecret
          ? parsed.provider
          : undefined
        : parsed.access_key_id?.trim();
    const credential =
      accessKeyId && accessKeySecret
        ? sealProviderCredentials({
            provider: parsed.provider,
            workspaceId: parsed.workspace_id,
            channelId,
            credentialVersion: (current?.credential_version ?? 0) + 1,
            accessKeyId,
            accessKeySecret,
          })
        : undefined;

    const sendgridPublicKey =
      parsed.provider === "sendgrid" && parsed.event_webhook_public_key
        ? validateSendGridPublicKey(parsed.event_webhook_public_key)
        : undefined;

    const currentConfig = current?.provider_config ?? {};
    const providerConfig =
      parsed.provider === "resend"
        ? {}
        : parsed.provider === "sendgrid"
          ? {
              api_host: parsed.region,
              region: parsed.region,
              ...(sendgridPublicKey
                ? {
                    event_webhook_public_key: sendgridPublicKey,
                  }
                : typeof currentConfig.event_webhook_public_key === "string"
                  ? {
                      event_webhook_public_key: String(
                        currentConfig.event_webhook_public_key,
                      ),
                    }
                  : {}),
            }
          : {
              region: parsed.region,
              ...(parsed.sns_topic_arn
                ? { sns_topic_arn: parsed.sns_topic_arn }
                : typeof currentConfig.sns_topic_arn === "string"
                  ? { sns_topic_arn: String(currentConfig.sns_topic_arn) }
                  : {}),
            };

    const { data, error } = await db.rpc("save_delivery_channel", {
      payload: {
        workspace_id: parsed.workspace_id,
        id: channelId,
        provider: parsed.provider,
        expected_version: current?.version,
        region: parsed.region,
        provider_config: providerConfig,
        sender_domain: parsed.sender_domain || null,
        sender_address: parsed.sender_address,
        sender_alias: parsed.sender_alias,
        reply_to_address: parsed.reply_to_address,
        credential,
      },
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    revalidatePath("/logs");
    revalidatePath("/dashboard");
    const saved = data as unknown as DeliveryChannel;
    const { url } = supabaseConfig();
    return { data: normalizeChannel(saved, url) };
  } catch (error) {
    return actionError(error);
  }
}

const disconnectInput = z.object({
  workspace_id: z.uuid(),
  id: z.uuid(),
  expected_version: z.number().int().positive(),
});

export async function disconnectDeliveryChannel(input: unknown) {
  try {
    const parsed = disconnectInput.parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const { data, error } = await db.rpc("disconnect_delivery_channel", {
      payload: parsed,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    revalidatePath("/logs");
    revalidatePath("/dashboard");
    const { url } = supabaseConfig();
    return {
      data: normalizeChannel(data as unknown as DeliveryChannel, url),
    };
  } catch (error) {
    return actionError(error);
  }
}

const setPrimaryInput = z.object({
  workspace_id: z.uuid(),
  channel_id: z.uuid(),
  expected_version: z.number().int().positive(),
});

export async function setPrimaryDeliveryChannel(input: unknown) {
  try {
    const parsed = setPrimaryInput.parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const { data, error } = await db.rpc("set_primary_delivery_channel", {
      payload: parsed,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    revalidatePath("/campaigns");
    revalidatePath("/dashboard");
    return {
      data: (data as unknown as DeliveryChannelSummary[] | null) ?? [],
    };
  } catch (error) {
    return actionError(error);
  }
}

const deliveryWebhookInput = z.object({
  workspace_id: z.uuid(),
  channel_id: z.uuid(),
  expected_token_version: z.number().int().positive().optional(),
});

export async function configureDeliveryWebhook(input: unknown) {
  try {
    const parsed = deliveryWebhookInput.parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const current = await loadChannel(
      db,
      parsed.workspace_id,
      parsed.channel_id,
    );
    if (!current) throw new Error("发信通道已被修改，请重新加载后重试。");
    if (current.webhook?.token_version !== parsed.expected_token_version) {
      throw new Error("Webhook 配置已变化，请重新加载后重试。");
    }

    const token = randomBytes(32).toString("base64url");
    const tokenDigest = createHash("sha256").update(token).digest("hex");
    const { error } = await db.rpc("configure_delivery_webhook", {
      payload: {
        ...parsed,
        token_digest: tokenDigest,
        token_hint: token.slice(-4),
      },
    });
    if (error) throw new Error(error.message);
    const channel = await loadChannel(
      db,
      parsed.workspace_id,
      parsed.channel_id,
    );
    if (!channel) throw new Error("发信通道加载失败，请重试。");
    revalidatePath("/settings");
    revalidatePath("/logs");
    return { data: channel, token };
  } catch (error) {
    return actionError(error);
  }
}

export async function saveSendGridWebhookPublicKey(input: unknown) {
  try {
    const parsed = deliveryWebhookInput
      .extend({
        expected_version: z.number().int().positive(),
        public_key: z.string().trim().min(1).max(8192),
      })
      .parse(input);
    const publicKey = validateSendGridPublicKey(parsed.public_key);
    const db = await adminWorkspace(parsed.workspace_id);
    const { data, error } = await db.rpc("save_sendgrid_webhook_public_key", {
      payload: {
        workspace_id: parsed.workspace_id,
        channel_id: parsed.channel_id,
        expected_version: parsed.expected_version,
        public_key: publicKey,
      },
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    return {
      data: normalizeChannel(
        data as unknown as DeliveryChannel,
        supabaseConfig().url,
      ),
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      if (issue?.path.includes("public_key")) {
        return buildActionError("errors.channels.sendgridPublicKeyInvalid");
      }
    }
    return actionError(error);
  }
}

export async function saveResendSigningSecret(input: unknown) {
  try {
    const parsed = deliveryWebhookInput
      .extend({
        expected_version: z.number().int().positive(),
        secret: z
          .string()
          .trim()
          .max(512)
          .regex(
            /^whsec_[A-Za-z0-9+/]{20,}={0,2}$/,
            "validation.channelResendSecretInvalid",
          ),
      })
      .parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const credential = sealProviderCredentials({
      provider: "resend-webhook",
      workspaceId: parsed.workspace_id,
      channelId: parsed.channel_id,
      credentialVersion: parsed.expected_version + 1,
      accessKeyId: "resend-webhook",
      accessKeySecret: parsed.secret,
    });
    const { data, error } = await db.rpc("save_resend_signing_secret", {
      payload: {
        workspace_id: parsed.workspace_id,
        channel_id: parsed.channel_id,
        expected_version: parsed.expected_version,
        credential,
      },
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    return {
      data: normalizeChannel(
        data as unknown as DeliveryChannel,
        supabaseConfig().url,
      ),
    };
  } catch (error) {
    return actionError(error);
  }
}

const revokeWebhookInput = deliveryWebhookInput.extend({
  expected_token_version: z.number().int().positive(),
});

export async function revokeDeliveryWebhook(input: unknown) {
  try {
    const parsed = revokeWebhookInput.parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const { error } = await db.rpc("revoke_delivery_webhook", {
      payload: parsed,
    });
    if (error) throw new Error(error.message);
    const channel = await loadChannel(
      db,
      parsed.workspace_id,
      parsed.channel_id,
    );
    if (!channel) throw new Error("发信通道加载失败，请重试。");
    revalidatePath("/settings");
    revalidatePath("/logs");
    return { data: channel };
  } catch (error) {
    return actionError(error);
  }
}

export async function configureDeliveryTracking(input: unknown) {
  try {
    const providerName =
      typeof input === "object" &&
      input !== null &&
      "provider" in input &&
      typeof (input as { provider?: unknown }).provider === "string"
        ? (input as { provider: DeliveryProviderRecord["provider"] }).provider
        : "aliyun_directmail";
    const parsed = createDeliveryTrackingInput(providerName).parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const { data, error } = await db.rpc("configure_delivery_tracking", {
      payload: {
        workspace_id: parsed.workspace_id,
        channel_id: parsed.channel_id,
        expected_version: parsed.expected_version,
        tracking_enabled: parsed.tracking_enabled,
        tracking_tag_name: parsed.tracking_tag_name,
        configuration_set_name: parsed.configuration_set_name,
      },
    });
    if (error) throw new Error(error.message);
    revalidatePath("/settings");
    revalidatePath("/campaigns");
    revalidatePath("/dashboard");
    revalidatePath("/logs");
    const { url } = supabaseConfig();
    return {
      data: normalizeChannel(data as unknown as DeliveryChannel, url),
    };
  } catch (error) {
    return actionError(error);
  }
}

const deliveryTestInput = z.object({
  workspace_id: z.uuid(),
  channel_id: z.uuid(),
  expected_version: z.number().int().positive(),
  idempotency_key: z.uuid(),
});

export async function sendDeliveryChannelTest(input: unknown) {
  try {
    const parsed = deliveryTestInput.parse(input);
    const db = await adminWorkspace(parsed.workspace_id);
    const { data, error } = await db.functions.invoke("edm-delivery-test", {
      body: { ...parsed, attempt_id: parsed.idempotency_key },
    });
    if (error) throw new Error("测试邮件发送失败，请稍后重试。");
    if (!data?.data)
      throw new Error(data?.error ?? "测试邮件发送失败，请稍后重试。");
    const channel = await loadChannel(
      db,
      parsed.workspace_id,
      parsed.channel_id,
    );
    revalidatePath("/settings");
    revalidatePath("/logs");
    return { data: data.data as DeliveryTestAttempt, channel };
  } catch (error) {
    return actionError(error);
  }
}
