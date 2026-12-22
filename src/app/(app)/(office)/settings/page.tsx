import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { LocaleSegmented } from "@/components/locale-switcher";
import { MemberProfileForm } from "@/components/member-profile-form";
import { PageHeader } from "@/components/page-header";
import { SettingsForm } from "@/components/settings-form";
import { SettingsSectionNav } from "@/components/settings-section-nav";
import { ThemeSegmented } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  getDeliveryChannel,
  getDeliveryTestSummary,
  listDeliveryChannels,
  listDeliveryProviders,
} from "@/features/channels/actions";
import { AiSettings } from "@/features/settings/ai-settings";
import {
  hasAiSettingsColumns,
  normalizeAiToolSettings,
} from "@/features/ai/model";
import { resolveAiRuntimeConfig } from "@/features/ai/decision-client";
import { ChannelSettings } from "@/features/channels/channel-settings";
import { credentialStorageReady } from "@/features/channels/credentials";
import { SETTINGS_SECTION_IDS } from "@/features/settings/anchors";
import { getWorkspaceBillingStatus } from "@/features/workspace/billing";
import { BillingUpgrade } from "@/features/workspace/billing-upgrade";
import { CheckoutSuccessToast } from "@/features/workspace/checkout-toast";
import { getWorkspaceDeliveryPlan } from "@/features/workspace/delivery-plan";
import { ROOT_CLIENT_NAMESPACES } from "@/i18n/config";
import { pickMessages } from "@/i18n/messages";
import { edmCheckoutAvailability } from "@/lib/billing/edm-product-config";
import { mailingAddressProblem } from "@/lib/mailing-address";
import { isMemberSenderNameCustomized } from "@/lib/sender-name";
import { getContext } from "@/lib/workspace";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("pageTitle") };
}

export default async function SettingsPage() {
  const { workspace, role, user, member } = await getContext();
  const [providers, channelSummaries, deliveryPlan, billingStatus] =
    await Promise.all([
      listDeliveryProviders(),
      listDeliveryChannels(workspace.id),
      getWorkspaceDeliveryPlan(workspace.id),
      role === "admin"
        ? getWorkspaceBillingStatus(workspace.id)
        : Promise.resolve(null),
    ]);
  const channelDetails = await Promise.all(
    channelSummaries.map((summary) => getDeliveryChannel(summary.id)),
  );
  const initialTests: Record<
    string,
    Awaited<ReturnType<typeof getDeliveryTestSummary>> | null
  > = {};
  if (role === "admin") {
    await Promise.all(
      channelSummaries.map(async (summary) => {
        initialTests[summary.id] = await getDeliveryTestSummary(summary.id);
      }),
    );
  }
  // 缺列时仍渲染安全默认值（关闭、版本 1），并交由 UI 展示迁移缺失提示。
  const aiSchemaReady = hasAiSettingsColumns(workspace);
  const aiSettings = normalizeAiToolSettings(workspace);
  const [locale, messages, tSettings] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations("settings"),
  ]);
  const settingsClientMessages = pickMessages(messages, [
    ...ROOT_CLIENT_NAMESPACES,
    "settings",
    "billing",
    "channels",
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={settingsClientMessages}>
      <PageHeader
        title={tSettings("pageTitle")}
        meta={<Badge variant="secondary">{tSettings("workspaceBadge")}</Badge>}
      />
      <Suspense fallback={null}>
        <CheckoutSuccessToast />
      </Suspense>
      <SettingsSectionNav showBilling={Boolean(deliveryPlan)} />
      <section id={SETTINGS_SECTION_IDS.store} className="settings-section">
        <Card>
          <CardContent>
            <h2 className="mb-2">{tSettings("store.title")}</h2>
            <p className="hint">{tSettings("store.description")}</p>
            <SettingsForm
              key={workspace.id}
              name={workspace.name}
              address={workspace.mailing_address}
              canEdit={role === "admin"}
            />
          </CardContent>
        </Card>
        <Card className="mt-4" id={SETTINGS_SECTION_IDS.profile}>
          <CardContent>
            <h2 className="mb-2">{tSettings("profile.title")}</h2>
            <p className="hint">{tSettings("profile.description")}</p>
            <MemberProfileForm
              key={`${member.display_name}:${member.display_name_customized}`}
              displayName={member.display_name}
              displayNameCustomized={member.display_name_customized}
            />
          </CardContent>
        </Card>
      </section>
      <section
        id={SETTINGS_SECTION_IDS.channels}
        className="settings-section mt-7 space-y-3"
      >
        <div>
          <h2>{tSettings("channels.title")}</h2>
          <p className="hint mt-2 mb-0">
            {tSettings("channels.descriptionPrefix")}{" "}
            <Link
              href="/help"
              className="inline-flex min-h-11 items-center underline underline-offset-2"
            >
              {tSettings("channels.channelGuide")}
            </Link>
            {tSettings("channels.descriptionSuffix")}
          </p>
        </div>
        <ChannelSettings
          key={`${workspace.id}:${user.id}:${role}`}
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          providers={providers}
          initialChannels={channelSummaries}
          initialChannelDetails={channelDetails.filter(
            (channel): channel is NonNullable<typeof channel> =>
              channel !== null,
          )}
          initialTests={initialTests}
          testRecipient={user.email ?? ""}
          canEdit={role === "admin"}
          canStoreCredentials={credentialStorageReady()}
          storeReady={
            Boolean(workspace.mailing_address.trim()) &&
            !mailingAddressProblem(workspace.mailing_address)
          }
          signatureReady={isMemberSenderNameCustomized(member)}
        />
      </section>
      <section
        id={SETTINGS_SECTION_IDS.ai}
        className="settings-section mt-7 space-y-3"
      >
        <div>
          <h2>{tSettings("ai.title")}</h2>
          <p className="hint mt-2 mb-0">{tSettings("ai.description")}</p>
        </div>
        <AiSettings
          key={`${workspace.id}:${role}:${aiSettings.ai_settings_version}`}
          workspaceId={workspace.id}
          initialSettings={aiSettings}
          schemaReady={aiSchemaReady}
          canEdit={role === "admin"}
          remoteReady={resolveAiRuntimeConfig().externalReady}
        />
      </section>
      {deliveryPlan && (
        <section
          id={SETTINGS_SECTION_IDS.billing}
          className="settings-section mt-7"
        >
          <BillingUpgrade
            workspaceId={workspace.id}
            deliveryPlan={deliveryPlan}
            billing={billingStatus}
            canUpgrade={role === "admin"}
            checkoutAvailability={edmCheckoutAvailability()}
          />
        </section>
      )}
      <section
        id={SETTINGS_SECTION_IDS.appearance}
        className="settings-section mt-7"
      >
        <Card>
          <CardContent className="space-y-6">
            <div>
              <h2 className="mb-2">{tSettings("appearance.title")}</h2>
              <p className="hint mb-4">{tSettings("appearance.description")}</p>
              <ThemeSegmented />
            </div>
            <div className="border-t border-border/70 pt-5">
              <h3 className="mb-2 text-base font-semibold">
                {tSettings("appearance.languageTitle")}
              </h3>
              <p className="hint mb-4">
                {tSettings("appearance.languageDescription")}
              </p>
              <LocaleSegmented />
            </div>
          </CardContent>
        </Card>
      </section>
    </NextIntlClientProvider>
  );
}
