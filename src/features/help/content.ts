/** 邮局内帮助文档与公开文档单源导出：与 UI 同步维护，面向管理员、运营及公开访客。 */

import { roleHelpBullets } from "@/features/team/role-descriptions";
import {
  getHelpSections,
  type HelpIconName,
  type HelpSectionId,
  type LocalizedHelpSection,
} from "./docs-data";

export {
  HELP_SECTION_IDS,
  getAdjacentHelpSections,
  getDirectMailGuide,
  getHelpSectionBySlug,
  getHelpSections,
  isHelpSectionId,
  searchHelpSections,
  stripInlineCodeTicks,
  type DirectMailDnsReferenceRow,
  type DirectMailGuideStep,
  type HelpDocCategory,
  type HelpIconName,
  type HelpLocale,
  type HelpSectionId,
  type HelpTargetRole,
  type LocalizedDirectMailGuide,
  type LocalizedHelpSection,
} from "./docs-data";

export type HelpSection = {
  id: HelpSectionId;
  title: string;
  intro?: string;
  steps?: string[];
  bullets?: string[];
  note?: string;
  warning?: string;
  links?: { label: string; href: string }[];
  targetRoleLabel?: string;
  icon?: HelpIconName;
  keywords?: string[];
};

function toLegacyHelpSection(section: LocalizedHelpSection): HelpSection {
  return {
    id: section.id,
    title: section.title,
    intro: section.intro,
    steps: section.steps,
    bullets: section.id === "roles" ? [...roleHelpBullets] : section.bullets,
    note: section.note,
    warning: section.warning,
    links: section.links,
    targetRoleLabel: section.targetRoleLabel,
    icon: section.icon,
    keywords: section.keywords,
  };
}

/** 中文默认帮助章节（与 `docs-data.ts` 单源同步，并直接绑定团队角色定义）。 */
export const helpSections: HelpSection[] =
  getHelpSections("zh-CN").map(toLegacyHelpSection);

export const helpNav = helpSections.map(({ id, title }) => ({ id, title }));
