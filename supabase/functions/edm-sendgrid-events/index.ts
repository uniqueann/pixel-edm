import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { handleSendGridEvents, type SendGridEventsAdmin } from "./handler.ts";

// 入口仅负责注入 Deno 环境与 Supabase 客户端，便于 handler 在 Node 测试中直接复用。
Deno.serve((request) =>
  handleSendGridEvents(request, {
    getEnv: (key) => Deno.env.get(key),
    createAdmin: (supabaseUrl, serviceRoleKey) =>
      createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        db: { schema: "edm" },
      }) as unknown as SendGridEventsAdmin,
  }),
);
