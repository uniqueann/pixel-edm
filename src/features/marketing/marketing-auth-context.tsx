"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { browserClient } from "@/lib/supabase/client";
import {
  hasBrowserSupabaseAuthCookie,
  isConfigured,
} from "@/lib/supabase/config";

type MarketingAuthContextValue = {
  /** 当前公开营销页访问者是否处于已登录状态。 */
  isSignedIn: boolean;
};

const MarketingAuthContext = createContext<MarketingAuthContextValue>({
  isSignedIn: false,
});

/**
 * 公开营销页非阻塞客户端登录态提供器：
 * - 首屏与静态 SSR 保持一致为匿名态，零水合不匹配；
 * - 匿名访客未携带 Supabase 会话 Cookie 时同步短路，0 网络请求、0 状态切换、0 闪烁；
 * - 存在会话 Cookie 时先本地解码会话立即切换 CTA，再后台非阻塞校准有效性并监听会话变更；
 * - 标签页重新聚焦或恢复可见时检查会话 Cookie 变化，确保跨标签页登录/登出可自动同步。
 */
export function MarketingAuthProvider({ children }: { children: ReactNode }) {
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    if (!isConfigured()) {
      return;
    }

    let cancelled = false;
    let syncing = false;
    let client: ReturnType<typeof browserClient> | null = null;
    let subscription: { unsubscribe: () => void } | null = null;

    const ensureClientSubscribed = () => {
      if (!client) {
        client = browserClient();
        const authSubscription = client.auth.onAuthStateChange(
          (_event, session) => {
            if (!cancelled) {
              setIsSignedIn(Boolean(session?.user));
            }
          },
        );
        subscription = authSubscription.data.subscription;
      }
      return client;
    };

    const syncAuthFromCookie = async () => {
      if (cancelled) return;
      if (!hasBrowserSupabaseAuthCookie(document.cookie)) {
        setIsSignedIn(false);
        return;
      }
      if (syncing) return;
      syncing = true;

      try {
        const supabase = ensureClientSubscribed();

        // 先读取本地 Cookie 会话（0 远程 RTT），立即响应已登录用户 CTA 切换。
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!cancelled && session?.user) {
          setIsSignedIn(true);
        }

        // 后台非阻塞校验服务端用户有效性；仅明确未登录或 401/403 失效时回落匿名态。
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();
        if (cancelled) return;
        if (user) {
          setIsSignedIn(true);
        } else if (!error || error.status === 401 || error.status === 403) {
          setIsSignedIn(false);
        }
      } catch {
        // 瞬态网络故障保留本地会话态，避免公开页按钮来回闪烁。
      } finally {
        syncing = false;
      }
    };

    const handleWindowFocus = () => {
      void syncAuthFromCookie();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void syncAuthFromCookie();
      }
    };

    void syncAuthFromCookie();
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      subscription?.unsubscribe();
    };
  }, []);

  return (
    <MarketingAuthContext.Provider value={{ isSignedIn }}>
      {children}
    </MarketingAuthContext.Provider>
  );
}

/** 读取公开营销页非阻塞客户端登录态。 */
export function useMarketingAuth(): MarketingAuthContextValue {
  return useContext(MarketingAuthContext);
}
