import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicMarketingPath } from "@/lib/seo";
import {
  authCookieName,
  hasSupabaseAuthCookie,
  isConfigured,
  supabaseConfig,
} from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isConfigured()) return response;

  // 公开营销页且未携带 Supabase 会话 Cookie 时，跳过远程鉴权与私有缓存头，避免匿名访客触发无谓认证请求。
  if (
    isPublicMarketingPath(request.nextUrl.pathname) &&
    !hasSupabaseAuthCookie(request.cookies.getAll())
  ) {
    return response;
  }

  const { url, key } = supabaseConfig();
  const supabase = createServerClient(url, key, {
    cookieOptions: { name: authCookieName },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  await supabase.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|.*opengraph-image|.*twitter-image|.*\\.(?:svg|png|jpg|jpeg|gif|ico|webp|avif|woff2)$).*)",
  ],
};
