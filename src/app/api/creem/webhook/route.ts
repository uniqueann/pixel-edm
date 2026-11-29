import { NextRequest } from "next/server";
import { Webhook } from "@creem_io/nextjs";
import { getCreemWebhookSecret } from "@/lib/billing/creem";
import {
  handleCreemGrantAccess,
  handleCreemRevokeAccess,
  handleCreemScheduledCancel,
  handleCreemSubscriptionCanceled,
} from "@/lib/billing/creem-webhook";
import { hasServiceRoleEnv } from "@/lib/supabase/service-role";

export const runtime = "nodejs";

function createEdmCreemWebhookHandler() {
  return Webhook({
    webhookSecret: getCreemWebhookSecret(),
    onGrantAccess: async (context) => {
      await handleCreemGrantAccess(context);
    },
    onRevokeAccess: async (context) => {
      // @creem_io/nextjs 0.6.0 起，subscription.canceled 会先触发 onRevokeAccess。
      // 取消续费的宽限逻辑由 onSubscriptionCanceled 统一处理（周期未结束时保留权益），
      // 这里跳过取消事件，避免到期前被提前降级为 free。
      if (context.reason === "subscription_canceled") return;
      await handleCreemRevokeAccess(context);
    },
    onSubscriptionPastDue: async (context) => {
      await handleCreemGrantAccess(context);
    },
    onSubscriptionScheduledCancel: async (context) => {
      await handleCreemScheduledCancel(context);
    },
    onSubscriptionCanceled: async (context) => {
      await handleCreemSubscriptionCanceled(context);
    },
    onSubscriptionUnpaid: async (context) => {
      await handleCreemRevokeAccess(context);
    },
  });
}

export async function POST(request: NextRequest) {
  if (!hasServiceRoleEnv()) {
    return new Response("Supabase 服务端密钥未配置。", { status: 500 });
  }
  const handler = createEdmCreemWebhookHandler();
  return handler(request);
}
