import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicMarketingPath } from "@/lib/seo";
import {
  authCookieName,
  isConfigured,
  supabaseConfig,
} from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // 公开静态营销页（无论是否携带会话 Cookie）直接放行，避免触发服务端认证往返与 private, no-store 缓存头。
  if (isPublicMarketingPath(pathname)) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  if (!isConfigured()) return response;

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
