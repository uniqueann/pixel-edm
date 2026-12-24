import "server-only";

import { z } from "zod";
import { mailingAddressProblemCode } from "@/lib/mailing-address";
import { serverClient } from "@/lib/supabase/server";
import type { CampaignDetail } from "@/features/campaigns/model";
import {
  AI_POLICY_VERSION,
  analyzeLocalContent,
  buildOptimizationSuggestions,
} from "./rules";
import {
  mapDecisionStatus,
  reserveAndRequestDecisionReview,
} from "./decision-client";
import type { AiReviewResult } from "./model";

const reviewInput = z.object({
  workspaceId: z.uuid(),
  action: z.enum(["detect", "optimize"]),
  context: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("template"),
      id: z.uuid(),
      version: z.number().int().positive(),
    }),
    z.object({
      type: z.literal("campaign"),
      id: z.uuid(),
      version: z.number().int().positive(),
      templateVersion: z.number().int().positive(),
    }),
  ]),
  settingsVersion: z.number().int().positive(),
});

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

/**
 * POST /api/ai/review：手动触发的 AI 检测 / 优化。
 * 只接收上下文标识与版本号，服务端自行读取受控内容；强制校验登录、角色、开关与版本，
 * 外部语义调用默认关闭，失败只降级不影响本地检查。
 */
export async function handleAiReviewRequest(
  request: Request,
): Promise<Response> {
  if (request.method !== "POST") return json({ error: "invalidInput" }, 405);
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return json({ error: "invalidInput" }, 415);
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalidInput" }, 400);
  }
  const parsed = reviewInput.safeParse(payload);
  if (!parsed.success) return json({ error: "invalidInput" }, 400);
  const { workspaceId, action, context, settingsVersion } = parsed.data;

  const db = await serverClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (authError || !user) return json({ error: "forbidden" }, 401);

  const [memberResult, workspaceResult, membershipResult] = await Promise.all([
    db
      .from("members")
      .select("status,display_name,display_name_customized")
      .eq("user_id", user.id)
      .maybeSingle(),
    db.from("workspaces").select("*").eq("id", workspaceId).maybeSingle(),
    db
      .from("workspace_members")
      .select("role,status")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  const member = memberResult.data;
  const workspace = workspaceResult.data;
  const membership = membershipResult.data;
  if (
    member?.status !== "active" ||
    !workspace ||
    membership?.status !== "active"
  ) {
    return json({ error: "forbidden" }, 403);
  }
  if (membership.role !== "admin" && membership.role !== "editor") {
    return json({ error: "forbidden" }, 403);
  }
  const enabled =
    action === "detect"
      ? workspace.ai_detection_enabled
      : workspace.ai_optimization_enabled;
  if (!enabled) return json({ error: "disabled" }, 403);
  if (workspace.ai_settings_version !== settingsVersion) {
    return json(
      {
        error: "settingsChanged",
        settingsVersion: workspace.ai_settings_version,
      },
      409,
    );
  }

  let subject = "";
  let body = "";
  let category: string | undefined;
  let variables: Record<string, string | undefined> | undefined;

  if (context.type === "template") {
    const { data: template, error } = await db
      .from("templates")
      .select("category,subject,body,version")
      .eq("id", context.id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error || !template) return json({ error: "notFound" }, 404);
    if (template.version !== context.version) {
      return json({ error: "stale" }, 409);
    }
    subject = template.subject;
    body = template.body;
    category = template.category;
  } else {
    const { data, error } = await db.rpc("get_campaign", {
      payload: { workspace_id: workspaceId, id: context.id },
    });
    if (error || !data) return json({ error: "notFound" }, 404);
    const detail = data as unknown as CampaignDetail;
    if (
      detail.version !== context.version ||
      detail.template.version !== context.templateVersion
    ) {
      return json({ error: "stale" }, 409);
    }
    subject = detail.template.subject;
    body = detail.template.body;
    category = detail.template.category;
    variables = detail.variables as Record<string, string | undefined>;
  }

  if (!subject.trim() && !body.trim()) {
    return json({ error: "emptyContent" }, 400);
  }

  let senderAlias = "";
  let senderAddress = "";
  const channelResult = await db.rpc("get_delivery_channel", {
    payload: { workspace_id: workspaceId },
  });
  if (!channelResult.error && channelResult.data) {
    const channel = channelResult.data as {
      sender_alias?: string | null;
      sender_address?: string | null;
    };
    senderAlias = channel.sender_alias ?? "";
    senderAddress = channel.sender_address ?? "";
  }

  const local = analyzeLocalContent({
    subject,
    body,
    context: {
      workspaceName: workspace.name,
      mailingAddress: workspace.mailing_address,
      mailingAddressProblemCode: mailingAddressProblemCode(
        workspace.mailing_address,
      ),
      senderAlias,
      senderAddress,
      memberDisplayName: member.display_name,
      memberDisplayNameCustomized: member.display_name_customized,
      variables,
    },
  });

  // 仅在服务端配置就绪且显式允许真实文案脱敏外发（EDM_AI_DATA_MODE=real_allowed）时，
  // 先通过数据库原子配额预留再调用 Vercel AI Gateway；限流、冷却或迁移缺失均 fail-closed，
  // 只返回本地规则结果，绝不影响模板保存与邮件发送。
  const semantic = await reserveAndRequestDecisionReview({
    subject,
    body,
    category,
    sampleKind: "real",
    reserveQuota: async ({ dailyLimit, cooldownMs }) => {
      const { data, error } = await db.rpc("reserve_ai_review_request", {
        payload: {
          workspace_id: workspaceId,
          daily_limit: dailyLimit,
          cooldown_ms: cooldownMs,
        },
      });
      return { data, error };
    },
  });

  const findings = [...local.findings, ...semantic.findings];
  const result: AiReviewResult = {
    action,
    status: mapDecisionStatus(semantic.status),
    scope:
      semantic.status === "completed" || semantic.status === "partial"
        ? semantic.scope
        : "local",
    findings,
    suggestions:
      action === "optimize"
        ? buildOptimizationSuggestions({ subject, body, findings })
        : [],
    checkedAt: new Date().toISOString(),
    policyVersion: AI_POLICY_VERSION,
    cached: false,
  };
  return json(result, 200);
}
