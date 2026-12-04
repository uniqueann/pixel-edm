import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  MoveHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { DirectMailPublicPrimaryLink } from "@/features/marketing/marketing-auth-cta";
import {
  getDirectMailGuide,
  type DirectMailDnsReferenceRow,
  type DirectMailGuideStep,
  type HelpLocale,
  type LocalizedDirectMailGuide,
} from "./docs-data";
import { InlineCodeText } from "./inline-code";

function DnsReferenceBlock({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: LocalizedDirectMailGuide["dnsTableHeaders"];
  rows: DirectMailDnsReferenceRow[];
}) {
  return (
    <div className="mt-4 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-border bg-muted/25">
      <div className="border-b border-border bg-muted/60 px-3.5 py-2 text-xs font-medium text-muted-foreground">
        {title}
      </div>
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-left text-xs leading-5">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="px-3.5 py-2 font-medium">{headers.recordType}</th>
              <th className="px-3.5 py-2 font-medium">{headers.purpose}</th>
              <th className="px-3.5 py-2 font-medium">{headers.hostExample}</th>
              <th className="px-3.5 py-2 font-medium">{headers.valueSource}</th>
              <th className="px-3.5 py-2 font-medium">
                {headers.verificationRule}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.recordType}-${row.purpose}`}
                className="border-b border-border/70 last:border-b-0"
              >
                <td className="px-3.5 py-2.5 font-mono font-medium whitespace-nowrap text-foreground">
                  {row.recordType}
                </td>
                <td className="px-3.5 py-2.5 whitespace-nowrap text-foreground/90">
                  {row.purpose}
                </td>
                <td className="px-3.5 py-2.5 text-foreground/90">
                  <InlineCodeText text={row.hostExample} />
                </td>
                <td className="px-3.5 py-2.5 text-foreground/85">
                  <InlineCodeText text={row.valueSource} />
                </td>
                <td className="px-3.5 py-2.5 text-muted-foreground">
                  <InlineCodeText text={row.verificationRule} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StepCard({
  step,
  guide,
}: {
  step: DirectMailGuideStep;
  guide: LocalizedDirectMailGuide;
}) {
  return (
    <li className="list-none w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-card p-4.5 transition-colors sm:p-6">
      <article
        className="w-full min-w-0 max-w-full"
        aria-labelledby={`directmail-step-${step.number}`}
      >
        <div className="flex items-start gap-3.5 sm:gap-4">
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-xs font-semibold text-primary-foreground sm:size-10 sm:rounded-xl sm:text-sm"
            aria-hidden="true"
          >
            {step.number}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id={`directmail-step-${step.number}`}
                className="m-0 text-base font-semibold tracking-tight sm:text-lg"
              >
                {step.title}
              </h3>
              <Badge
                variant="outline"
                className="border-border text-xs font-normal text-muted-foreground"
              >
                {step.place}
              </Badge>
            </div>
            <p className="mt-1.5 mb-0 text-sm leading-relaxed text-foreground/90 sm:leading-7">
              <InlineCodeText text={step.description} />
            </p>
          </div>
        </div>

        <ol className="mt-3.5 mb-0 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/85 sm:mt-4 sm:space-y-2 sm:pl-6 sm:leading-7">
          {step.actions.map((action) => (
            <li key={action}>
              <InlineCodeText text={action} />
            </li>
          ))}
        </ol>

        {step.number === "02" && (
          <DnsReferenceBlock
            title={guide.dnsTableTitle}
            headers={guide.dnsTableHeaders}
            rows={guide.dnsRows}
          />
        )}

        {step.illustration && (
          <figure className="mt-5 mb-0 w-full min-w-0 max-w-full overflow-hidden">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground sm:hidden">
              <span className="inline-flex items-center gap-1 font-medium">
                <MoveHorizontal className="size-3.5" aria-hidden="true" />
                {guide.swipeHint}
              </span>
              <a
                href={step.illustration.lightSrc}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 px-1 font-medium underline underline-offset-2 hover:text-foreground dark:hidden"
              >
                {guide.viewOriginalLabel}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
              <a
                href={step.illustration.darkSrc}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-11 items-center gap-1 px-1 font-medium underline underline-offset-2 hover:text-foreground dark:inline-flex"
              >
                {guide.viewOriginalLabel}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>
            <div className="w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain touch-pan-x rounded-xl border border-border bg-muted/40 p-1">
              <Image
                src={step.illustration.lightSrc}
                width={step.illustration.width}
                height={step.illustration.height}
                alt={step.illustration.alt}
                loading="eager"
                className="block h-auto min-w-[560px] rounded-lg dark:hidden sm:w-full sm:min-w-0"
              />
              <Image
                src={step.illustration.darkSrc}
                width={step.illustration.width}
                height={step.illustration.height}
                alt={step.illustration.alt}
                loading="eager"
                className="hidden h-auto min-w-[560px] rounded-lg dark:block sm:w-full sm:min-w-0"
              />
            </div>
            <figcaption className="mt-2 text-xs text-muted-foreground">
              {step.illustration.caption}
            </figcaption>
          </figure>
        )}

        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0 flex items-start gap-2 text-sm font-medium text-[var(--green)]">
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0 text-[var(--green)]"
              aria-hidden="true"
            />
            <span>
              {guide.donePrefix}
              {step.done}
            </span>
          </p>
          {step.reference && (
            <a
              href={step.reference.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg border border-border bg-background/80 px-3 py-1.5 text-xs text-foreground/90 transition-colors hover:bg-muted sm:min-h-0 sm:shrink-0 sm:self-auto sm:text-sm sm:whitespace-nowrap"
            >
              <span>{step.reference.label}</span>
              <ExternalLink
                className="size-3.5 shrink-0 opacity-70"
                aria-hidden="true"
              />
            </a>
          )}
        </div>
      </article>
    </li>
  );
}

export function DirectMailSetupGuide({
  locale = "zh-CN",
  mode = "workspace",
}: {
  locale?: HelpLocale;
  mode?: "workspace" | "public";
}) {
  const guide = getDirectMailGuide(locale);

  return (
    <section
      id="help-directmail-setup"
      className="scroll-mt-24 space-y-6 w-full min-w-0 max-w-full overflow-hidden sm:overflow-visible"
    >
      {mode === "workspace" ? (
        <div className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-border bg-[var(--auth-aside)] px-5 py-6 text-[var(--auth-aside-foreground)] sm:px-8 sm:py-7">
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--auth-aside-foreground)] sm:text-2xl">
            {guide.heading}
          </h2>
          <p className="mt-2 mb-0 max-w-2xl text-sm leading-relaxed text-[var(--auth-aside-muted)] sm:leading-7">
            {guide.lead}
          </p>
          <div className="mt-4 flex w-full min-w-0 max-w-full gap-2 overflow-x-auto px-0.5 pb-1 text-xs scrollbar-none sm:flex-wrap">
            {guide.chips.map((label, index) => (
              <span
                key={label}
                className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-medium text-[var(--auth-aside-foreground)]"
              >
                {index + 1}. {label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="w-full min-w-0 max-w-full border-y border-border py-3.5">
          <div className="flex w-full min-w-0 max-w-full gap-2 overflow-x-auto pb-1 text-xs scrollbar-none sm:flex-wrap sm:pb-0">
            {guide.chips.map((label, index) => (
              <span
                key={label}
                className="shrink-0 rounded-full border border-border bg-card px-3 py-1 font-medium text-foreground/85"
              >
                <span className="mr-1 font-mono text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {label}
              </span>
            ))}
          </div>
        </div>
      )}

      <Notice tone="warning" className="m-0">
        <InlineCodeText text={guide.securityWarning} />
      </Notice>

      <div className="w-full min-w-0 max-w-full">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="m-0 text-base font-semibold tracking-tight sm:text-lg">
            {guide.stage1Title}
          </h3>
          <Badge variant="success">{guide.stage1Badge}</Badge>
        </div>
        <ol className="m-0 flex w-full min-w-0 max-w-full flex-col gap-3.5 p-0 sm:gap-4">
          {guide.requiredSteps.map((step) => (
            <StepCard key={step.number} step={step} guide={guide} />
          ))}
        </ol>
      </div>

      <div className="w-full min-w-0 max-w-full">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="m-0 text-base font-semibold tracking-tight sm:text-lg">
            {guide.stage2Title}
          </h3>
          <Badge variant="secondary">{guide.stage2Badge}</Badge>
        </div>
        <ol className="m-0 flex w-full min-w-0 max-w-full flex-col gap-3.5 p-0 sm:gap-4">
          {guide.advancedSteps.map((step) => (
            <StepCard key={step.number} step={step} guide={guide} />
          ))}
        </ol>
      </div>

      <div className="w-full min-w-0 max-w-full rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h3 className="mt-0 mb-2.5 text-base font-semibold tracking-tight sm:text-lg">
          {guide.acceptanceTitle}
        </h3>
        <ol className="m-0 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/85 sm:space-y-2 sm:leading-7">
          {guide.acceptanceSteps.map((item) => (
            <li key={item}>
              <InlineCodeText text={item} />
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          {mode === "workspace" ? (
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px] bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:min-h-10"
            >
              {guide.ctaPrimaryWorkspace}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <DirectMailPublicPrimaryLink
              signedInLabel={guide.ctaPrimaryPublicSignedIn}
              anonymousLabel={guide.ctaPrimaryPublicAnonymous}
            />
          )}
          <a
            href={guide.ctaEventsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[11px] border border-border bg-background/60 px-3.5 py-2 text-sm text-foreground/90 transition-colors hover:bg-muted sm:min-h-10"
          >
            {guide.ctaEventsLinkLabel}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
