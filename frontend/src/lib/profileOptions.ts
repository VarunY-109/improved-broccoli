import type { AudienceRule, PublicUser } from '../types'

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

export const MIN_YEAR_OPTIONS = [null, 1, 3, 5, 10, 15, 20] as const

export function emptyAudience(): AudienceRule {
  return {
    domains: [],
    functionAreas: [],
    regions: [],
    sites: [],
    minYears: null,
    aiLevels: [],
  }
}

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

export function normalizeAudience(rule: AudienceRule | null | undefined): AudienceRule | null {
  if (isEmptyAudience(rule)) return null
  return {
    domains: rule?.domains ?? [],
    functionAreas: rule?.functionAreas ?? [],
    regions: rule?.regions ?? [],
    sites: rule?.sites ?? [],
    minYears: rule?.minYears ?? null,
    aiLevels: rule?.aiLevels ?? [],
  }
}

type AudienceSubject = Pick<
  PublicUser,
  'domain' | 'functionArea' | 'region' | 'site' | 'yearsExperience' | 'aiToolExperience'
>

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

export function audienceSummary(rule: AudienceRule | null | undefined): string {
  if (isEmptyAudience(rule)) return 'All SMEs'
  const parts: string[] = []
  if (rule?.domains?.length) parts.push(rule.domains.join(', '))
  if (rule?.functionAreas?.length) parts.push(rule.functionAreas.join(', '))
  if (rule?.regions?.length) parts.push(rule.regions.join(', '))
  if (rule?.sites?.length) parts.push(rule.sites.join(', '))
  if (rule?.minYears != null) parts.push(rule.minYears + '+ yrs')
  if (rule?.aiLevels?.length) parts.push('AI: ' + rule.aiLevels.join(', '))
  return parts.join(' · ') || 'All SMEs'
}

export function profileComplete(user: PublicUser): boolean {
  return Boolean(user.domain && user.functionArea && user.region && user.site)
}
