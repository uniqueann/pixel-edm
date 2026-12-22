"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serverClient } from "@/lib/supabase/server";
import { getContext } from "@/lib/workspace";
import type { AiSettingsSaveResult } from "@/features/ai/model";

const aiSettingsInput = z.object({
  workspace_id: z.uuid(),
  ai_detection_enabled: z.boolean(),
  ai_optimization_enabled: z.boolean(),
  expected_version: z.number().int().positive(),
});

/** 识别数据库迁移尚未应用导致的缺函数/缺列错误。 */
function isAiSettingsSchemaMissing(error: {
  code?: string | null;
  message?: string | null;
}) {
  const code = error.code ?? "";
  const message = error.message ?? "";
  return (
    ["PGRST202", "PGRST204", "42883", "42703"].includes(code) ||
    /Could not find the function|update_workspace_ai_settings.*does not exist|ai_settings_version.*does not exist/i.test(
      message,
    )
  );
}

/** 保存工作区 AI 助手开关：仅管理员可改，带乐观版本校验。 */
export async function saveWorkspaceAiSettings(
  input: unknown,
): Promise<AiSettingsSaveResult> {
  const parsed = aiSettingsInput.safeParse(input);
  if (!parsed.success) {
    // 旧页面在缺列时会拿不到 expected_version，明确提示迁移未应用而非泛化参数错误。
    const raw = input as Record<string, unknown> | null;
    if (
      raw !== null &&
      typeof raw === "object" &&
      (raw.expected_version === undefined || raw.expected_version === null)
    ) {
      return {
        ok: false,
        error: "AI 设置的数据库迁移尚未应用，暂时无法保存。",
        errorCode: "schemaMissing",
      };
    }
    return {
      ok: false,
      error: "设置参数无效，请刷新后重试。",
      errorCode: "invalidInput",
    };
  }
  const context = await getContext();
  if (context.workspace.id !== parsed.data.workspace_id) {
    return {
      ok: false,
      error: "工作区已切换，请刷新后重试。",
      errorCode: "invalidInput",
    };
  }
  if (context.role !== "admin") {
    return {
      ok: false,
      error: "仅管理员可以修改 AI 设置。",
      errorCode: "forbidden",
    };
  }
  const db = await serverClient();
  const { data, error } = await db.rpc("update_workspace_ai_settings", {
    payload: parsed.data,
  });
  if (error || !data) {
    const message = error?.message ?? "";
    if (error && isAiSettingsSchemaMissing(error)) {
      return {
        ok: false,
        error: "AI 设置的数据库迁移尚未应用，暂时无法保存。",
        errorCode: "schemaMissing",
      };
    }
    if (message.includes("已被其他管理员修改")) {
      return {
        ok: false,
        error: message,
        errorCode: "versionConflict",
      };
    }
    return {
      ok: false,
      error: message || "保存 AI 设置失败，请重试。",
      errorCode: "failed",
    };
  }
  const saved = data as unknown as {
    ai_detection_enabled: boolean;
    ai_optimization_enabled: boolean;
    ai_settings_version: number;
  };
  revalidatePath("/settings");
  revalidatePath("/templates");
  revalidatePath("/campaigns");
  return {
    ok: true,
    settings: {
      ai_detection_enabled: Boolean(saved.ai_detection_enabled),
      ai_optimization_enabled: Boolean(saved.ai_optimization_enabled),
      ai_settings_version: Number(saved.ai_settings_version),
    },
  };
}
