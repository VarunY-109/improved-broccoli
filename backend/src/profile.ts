import type { AiToolExperience, AudienceRule, PublicUser } from './types'

export const PROFILE_DOMAINS = [
  'Manufacturing',
  'Healthcare',
  'Financial Services',
  'Retail & Commerce',
  'Energy & Utilities',
  'Technology',
  'Logistics & Supply Chain',
  'Telecom & Media',
  'Public Sector',
  'Other',
] as const

export const PROFILE_FUNCTIONS = [
  'Operations',
  'Engineering',
  'IT & Systems',
  'Quality & Compliance',
  'Procurement & Supply Chain',
  'Finance',
  'Human Resources',
  'Sales & Customer Experience',
  'Data & AI',
  'Leadership & Management',
  'Other',
] as const

export const PROFILE_REGIONS = ['APAC', 'EMEA', 'Americas'] as const

export const PROFILE_SITES = [
  'Head Office',
  'Plant / Site A',
  'Plant / Site B',
  'Customer Site',
  'Remote',
  'Other',
] as const

export const AI_TOOL_LEVELS = ['none', 'basic', 'regular', 'advanced'] as const

export type ProfileDomain = (typeof PROFILE_DOMAINS)[number]
export type ProfileFunction = (typeof PROFILE_FUNCTIONS)[number]
export type ProfileRegion = (typeof PROFILE_REGIONS)[number]
export type ProfileSite = (typeof PROFILE_SITES)[number]

export function isEmptyAudience(rule: AudienceRule | null | undefined): boolean {
  if (!rule) return true
  return (
    (rule.domains?.length ?? 0) === 0 &&
    (rule.functionAreas?.length ?? 0) === 0 &&
    (rule.regions?.length ?? 0) === 0 &&
    (rule.sites?.length ?? 0) === 0 &&
    (rule.aiLevels?.length ?? 0) === 0 &&
    (rule.minYears === null || rule.minYears === undefined)
  )
}

type AudienceSubject = Pick<
  PublicUser,
  'domain' | 'functionArea' | 'region' | 'site' | 'yearsExperience' | 'aiToolExperience'
>

/**
 * Attribute-based targeting: an SME matches when every non-empty dimension
 * of the rule matches their profile (AND across dimensions, OR within a
 * multi-value dimension). An empty rule matches everyone.
 */
export function matchesAudience(
  subject: AudienceSubject,
  rule: AudienceRule | null | undefined,
): boolean {
  if (isEmptyAudience(rule)) return true
  const active = rule as AudienceRule
  if (active.domains?.length && !(subject.domain && active.domains.includes(subject.domain))) {
    return false
  }
  if (
    active.functionAreas?.length &&
    !(subject.functionArea && active.functionAreas.includes(subject.functionArea))
  ) {
    return false
  }
  if (active.regions?.length && !(subject.region && active.regions.includes(subject.region))) {
    return false
  }
  if (active.sites?.length && !(subject.site && active.sites.includes(subject.site))) {
    return false
  }
  if (
    active.minYears !== null &&
    active.minYears !== undefined &&
    (subject.yearsExperience === null || subject.yearsExperience < active.minYears)
  ) {
    return false
  }
  if (
    active.aiLevels?.length &&
    !(subject.aiToolExperience && active.aiLevels.includes(subject.aiToolExperience))
  ) {
    return false
  }
  return true
}

/** FDEs share questionnaires when they sit in the same domain + function (team). */
export function fdesShareTeam(
  a: Pick<PublicUser, 'domain' | 'functionArea'>,
  b: Pick<PublicUser, 'domain' | 'functionArea'>,
): boolean {
  return Boolean(
    a.domain &&
    b.domain &&
    a.domain === b.domain &&
    a.functionArea &&
    b.functionArea &&
    a.functionArea === b.functionArea,
  )
}

export type { AiToolExperience }
