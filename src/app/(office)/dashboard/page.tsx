import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { LocalDate } from "@/components/local-date";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listActivityLogs } from "@/features/audit/actions";
import { activityLabel } from "@/features/audit/model";
import {
  getWorkspaceCampaignStatistics,
  listCampaigns,
} from "@/features/campaigns/actions";
import { campaignStatusLabels } from "@/features/campaigns/model";
import { listDeliveryChannels } from "@/features/channels/actions";
import { channelSetupCopy } from "@/features/channels/channel-presentation";
import { listContacts } from "@/features/contacts/actions";
import { preparationHref } from "@/features/onboarding/links";
import {
  preparationWritePermission,
  type PreparationFacts,
} from "@/features/onboarding/model";
import { PreparationGuide } from "@/features/onboarding/preparation-guide";
import styles from "@/features/onboarding/preparation.module.css";
import { listTemplates } from "@/features/templates/actions";
import { getWorkspaceDeliveryPlan } from "@/features/workspace/delivery-plan";
import { ROOT_CLIENT_NAMESPACES } from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";
import { mailingAddressProblem } from "@/lib/mailing-address";
import { isMemberSenderNameCustomized } from "@/lib/sender-name";
import { serverClient } from "@/lib/supabase/server";
import { getContext } from "@/lib/workspace";

function available<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  const { workspace, role, user, member } = await getContext();
  const db = await serverClient();
  const [{ data: members, error }, deliveryPlan] = await Promise.all([
    db
      .from("workspace_members")
      .select("*")
      .eq("workspace_id", workspace.id)
      .eq("status", "active"),
    getWorkspaceDeliveryPlan(workspace.id),
  ]);

  const canViewLogs =
    role === "admin" &&
    deliveryPlan !== null &&
    deliveryPlan.activity_log_retention_days !== 0;
  const [
    contactsResult,
    subscribedResult,
    templatesResult,
    statisticsResult,
    activityResult,
    campaignsResult,
    channelsResult,
  ] = await Promise.allSettled([
    listContacts({}),
    listContacts({ subscription: "subscribed" }),
    listTemplates({}),
    getWorkspaceCampaignStatistics(),
    canViewLogs ? listActivityLogs({ pageSize: 8 }) : Promise.resolve(null),
    listCampaigns({ page: "1" }),
    listDeliveryChannels(workspace.id),
  ]);
  const contactSummary = available(contactsResult);
  const subscribedSummary = available(subscribedResult);
  const templateSummary = available(templatesResult);
  const campaignStatistics = available(statisticsResult);
  const recentActivity = available(activityResult);
  const recentCampaigns = available(campaignsResult);
  const channelSummaries = available(channelsResult);
  const statsAvailable = deliveryPlan?.allows_campaign_statistics ?? false;
  const weightedOpenRate =
    statsAvailable && campaignStatistics?.delivered
      ? `${Math.round(
          (campaignStatistics.opened / campaignStatistics.delivered) * 100,
        )}%`
      : "—";
  const primaryChannel =
    channelSummaries?.find((channel) => channel.is_primary) ?? null;
  const hasVerifiedPrimaryChannel = Boolean(
    primaryChannel?.status === "verified" &&
    primaryChannel.credential_configured,
  );
  const canWrite = preparationWritePermission(role, deliveryPlan);
  // 页头动作与空态卡头共用同一目标：无模板时先建模板，避免落到无法新建的活动页。
  const createTarget: "templates" | "campaigns" | null =
    canWrite === true
      ? templateSummary?.active_count === 0
        ? "templates"
        : "campaigns"
      : null;
  const [locale, messages, tDash, tAudit] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations("dashboard"),
    getTranslations("audit"),
  ]);
  const dashboardClientMessages = pickMessages(messages, [
    ...ROOT_CLIENT_NAMESPACES,
    "dashboard",
  ]);
  const auditActionText = (action: string) => {
    const key = `actions.${action.replaceAll(".", "_")}`;
    if (tAudit.has(key as never)) return tAudit(key as never);
    return activityLabel(action);
  };
  const createLabel =
    createTarget === "templates"
      ? tDash("createTemplate")
      : tDash("createCampaign");
  const facts: PreparationFacts = {
    role,
    canWrite,
    storeReady:
      Boolean(workspace.mailing_address.trim()) &&
      !mailingAddressProblem(workspace.mailing_address),
    signatureReady: isMemberSenderNameCustomized(member),
    channel:
      channelSummaries === null
        ? null
        : {
            ready: hasVerifiedPrimaryChannel,
            detail: primaryChannel
              ? channelSetupCopy(primaryChannel).detail
              : channelSummaries.length
                ? tDash("channelSelectPrimary")
                : channelSetupCopy(null).detail,
          },
    contacts:
      contactSummary && subscribedSummary
        ? {
            active: contactSummary.active_count,
            subscribed: subscribedSummary.total,
          }
        : null,
    templates: templateSummary?.active_count ?? null,
    campaigns: recentCampaigns?.total ?? null,
  };
  const hasCampaigns = (recentCampaigns?.total ?? 0) > 0;
  const guide = (
    <PreparationGuide
      key={`${workspace.id}:${user.id}:${role}`}
      facts={facts}
      userId={user.id}
      workspaceId={workspace.id}
      otherDataUnavailable={
        Boolean(error) ||
        deliveryPlan === null ||
        statisticsResult.status === "rejected" ||
        activityResult.status === "rejected"
      }
    />
  );

  return (
    <NextIntlClientProvider locale={locale} messages={dashboardClientMessages}>
      <PageHeader
        title={workspace.name}
        description={tDash("description")}
        actions={
          createTarget ? (
            <Button asChild>
              <Link href={preparationHref(createTarget)}>
                <Plus aria-hidden />
                {createLabel}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {!hasCampaigns && guide}
      <div className="stat-grid">
        {[
          {
            label: tDash("stats.contacts"),
            value: contactSummary ? String(contactSummary.active_count) : "—",
            href: "/contacts",
          },
          {
            label: tDash("stats.templates"),
            value: templateSummary ? String(templateSummary.active_count) : "—",
            href: "/templates",
          },
          {
            label: tDash("stats.members"),
            value: error ? "—" : String(members?.length ?? 0),
            href: "/team",
          },
          {
            label: tDash("stats.openRate"),
            value: weightedOpenRate,
            href: "/campaigns",
          },
        ].map(({ label, value, href }) => (
          <Link key={label} href={href} className="stat-card-link">
            <Card className="stat-card">
              <CardContent>
                <span>{label}</span>
                <strong>{value}</strong>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
      <p className="hint">
        {tDash("summaryPrefix")}
        {subscribedSummary
          ? tDash("subscribedCount", { count: subscribedSummary.total })
          : tDash("subscribedUnknown")}
        {tDash("summaryMiddle")}
        {statsAvailable && campaignStatistics
          ? tDash("openRateFormula", {
              opened: campaignStatistics.opened,
              delivered: campaignStatistics.delivered,
              tracked: campaignStatistics.tracked_campaigns,
            })
          : deliveryPlan === null
            ? tDash("planUnavailable")
            : statsAvailable
              ? tDash("statsUnavailable")
              : tDash("statsPaidOnly")}
      </p>
      <div className={styles.recent}>
        <Card>
          <CardContent>
            <div className="section-heading mb-3">
              <h2>{tDash("recentCampaigns.title")}</h2>
              {recentCampaigns?.items.length ? (
                <Link
                  href="/campaigns"
                  className="text-xs underline underline-offset-2"
                >
                  {tDash("recentCampaigns.viewAll")}
                </Link>
              ) : createTarget ? (
                <Link
                  href={preparationHref(createTarget)}
                  className="text-xs underline underline-offset-2"
                >
                  {createLabel}
                </Link>
              ) : null}
            </div>
            {recentCampaigns?.items.length ? (
              <div className="dashboard-campaign-list">
                {recentCampaigns.items.slice(0, 5).map((campaign) => (
                  <Link
                    key={campaign.id}
                    href={`/campaigns?q=${encodeURIComponent(campaign.name)}`}
                    className="dashboard-campaign-row"
                  >
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">
                        {campaign.name}
                      </strong>
                      <span className="hint m-0">
                        {tDash("recentCampaigns.recipients", {
                          count: campaign.recipient_count ?? 0,
                        })}
                      </span>
                    </span>
                    <Badge variant="outline">
                      {tDash.has(`campaignStatus.${campaign.status}` as never)
                        ? tDash(`campaignStatus.${campaign.status}` as never)
                        : campaignStatusLabels[campaign.status]}
                    </Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="dashboard-success">
                {recentCampaigns === null
                  ? tDash("recentCampaigns.unavailable")
                  : createTarget === "templates"
                    ? tDash("recentCampaigns.emptyNeedTemplate")
                    : canWrite === true
                      ? tDash("recentCampaigns.emptyCanWrite")
                      : tDash("recentCampaigns.emptyReadOnly")}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      {hasCampaigns && guide}
      <div className="section-heading">
        <h2>{tDash("recentActivity.title")}</h2>
        {canViewLogs && (
          <Link href="/logs" className="text-xs underline underline-offset-2">
            {tDash("recentActivity.viewAll")}
          </Link>
        )}
      </div>
      {recentActivity?.items.length ? (
        <Card>
          <CardContent className="pt-3">
            {recentActivity.items.map((item) => (
              <div className="member-row" key={item.id}>
                <span className="avatar">{item.actor_name.slice(0, 2)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    {auditActionText(item.action)}
                    {item.target_label ? ` · ${item.target_label}` : ""}
                  </p>
                  <p className="hint m-0">
                    {item.actor_name} · <LocalDate value={item.created_at} />
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : canViewLogs && activityResult.status === "rejected" ? (
        <p className="hint">{tDash("recentActivity.unavailable")}</p>
      ) : canViewLogs ? (
        <EmptyState
          title={tDash("recentActivity.emptyTitle")}
          description={tDash("recentActivity.emptyDescription")}
        />
      ) : (
        <EmptyState
          kind="restricted"
          title={
            role === "admin"
              ? deliveryPlan === null
                ? tDash("recentActivity.planCheckTitle")
                : tDash("recentActivity.noLogsTitle")
              : tDash("recentActivity.adminOnlyTitle")
          }
          description={
            role === "admin"
              ? deliveryPlan === null
                ? tDash("recentActivity.planCheckDescription")
                : tDash("recentActivity.noLogsDescription")
              : tDash("recentActivity.adminOnlyDescription")
          }
        >
          {role === "admin" && (
            <Button asChild variant="outline">
              <Link href="/settings">{tDash("recentActivity.viewPlan")}</Link>
            </Button>
          )}
        </EmptyState>
      )}
    </NextIntlClientProvider>
  );
}
