import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listTeam } from "@/features/team/actions";
import { TeamManager } from "@/features/team/team-manager";
import { getWorkspaceDeliveryPlan } from "@/features/workspace/delivery-plan";
import { ROOT_CLIENT_NAMESPACES } from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";
import { serverClient } from "@/lib/supabase/server";
import { getContext } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("team");
  return { title: t("title") };
}

export default async function TeamPage() {
  const { workspace, role, user } = await getContext();
  const db = await serverClient();
  const { error } = await db
    .from("workspace_members")
    .select("*")
    .eq("workspace_id", workspace.id)
    .eq("status", "active");
  if (error) throw new Error("成员信息加载失败，请重试。");

  const deliveryPlan = await getWorkspaceDeliveryPlan(workspace.id);
  const tTeam = await getTranslations("team");

  if (!deliveryPlan?.allows_team_collaboration) {
    return (
      <>
        <PageHeader title={tTeam("title")} />
        <EmptyState
          kind="restricted"
          title={tTeam("restricted.title")}
          description={tTeam("restricted.description")}
        >
          {role === "admin" && (
            <Button asChild>
              <Link href="/settings">{tTeam("restricted.upgradeAction")}</Link>
            </Button>
          )}
        </EmptyState>
      </>
    );
  }

  const [team, teamDeliveryPlan, locale, messages] = await Promise.all([
    listTeam(workspace.id),
    getWorkspaceDeliveryPlan(workspace.id),
    getLocale(),
    getMessages(),
  ]);
  const memberCapNote =
    teamDeliveryPlan &&
    teamDeliveryPlan.active_members > teamDeliveryPlan.max_active_members
      ? tTeam("memberCapNote")
      : null;

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages, [...ROOT_CLIENT_NAMESPACES, "team"])}
    >
      <PageHeader
        title={tTeam("title")}
        meta={tTeam("metaCount", { count: team.members.length })}
        description={
          team.workspace.type === "team"
            ? tTeam("descriptionTeam")
            : tTeam("descriptionPersonal")
        }
      />
      <TeamManager
        initialData={team}
        currentUserId={user.id}
        canManage={role === "admin"}
        memberCapNote={memberCapNote}
      />
    </NextIntlClientProvider>
  );
}
