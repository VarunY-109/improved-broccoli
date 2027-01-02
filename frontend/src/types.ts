export type Role = 'fde' | 'sme'
export type AiToolExperience = 'none' | 'basic' | 'regular' | 'advanced'
export type QuestionType = 'mcq' | 'statement'
export type AssessmentStatus = 'draft' | 'published'

export interface PublicUser {
  id: string
  name: string
  email: string
  role: Role
  title: string
  yearsExperience: number | null
  aiToolExperience: AiToolExperience | null
  domain: string | null
  functionArea: string | null
  region: string | null
  site: string | null
}

export interface ProfileInput {
  name: string
  title: string
  yearsExperience: number | null
  aiToolExperience: AiToolExperience | null
  domain: string | null
  functionArea: string | null
  region: string | null
  site: string | null
}

/** Attribute-based audience rule; empty/absent matches every SME. */
export interface AudienceRule {
  domains?: string[]
  functionAreas?: string[]
  regions?: string[]
  sites?: string[]
  minYears?: number | null
  aiLevels?: AiToolExperience[]
}

export interface Question {
  id: string
  type: QuestionType
  text: string
  options: string[]
  audience: AudienceRule | null
}

export interface Project {
  id: string
  name: string
  description: string
  adoEpicId: string | null
  createdBy: string
  createdAt: string
}

export interface ProjectFile {
  id: string
  projectId: string
  fileName: string
  title: string
  content: string
  createdBy: string
  createdAt: string
}

export interface McpKeyMetadata {
  id: string
  name: string
  keyPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

export interface AiBiasSignal {
  title: string
  detail: string
  severity: 'low' | 'medium' | 'high'
}

export interface AiResponseOverview {
  headline: string
  executiveSummary: string
  consensus: string[]
  faultLines: string[]
  segmentInsights: string[]
  biasCaveats: string[]
  nextProbes: string[]
  evidenceQuotes: string[]
  model: string
  generatedAt: string
  submissionCount: number
}

export interface AiBiasInsights {
  headline: string
  biasSignals: AiBiasSignal[]
  segmentPatterns: { segment: string; observation: string }[]
  recommendations: string[]
  model: string
  generatedAt: string
}

export interface AssessmentVersion {
  id: string
  assessmentId: string
  versionNumber: number
  label: string
  createdBy: string
  createdAt: string
}

export interface Assessment {
  id: string
  title: string
  description: string
  status: AssessmentStatus
  createdBy: string
  projectId: string | null
  projectName: string | null
  adoStoryId: string | null
  adoStoryTitle: string | null
  adoSource: string | null
  mdFileName: string | null
  mdTitle: string | null
  audience: AudienceRule | null
  questions: Question[]
  createdAt: string
  questionCount: number
  submissionCount: number
  submittedByMe: boolean
}

export interface QuestionDraft {
  type: QuestionType
  text: string
  optionsText: string
  audience?: AudienceRule | null
}

export interface CreateAssessmentInput {
  title: string
  description: string
  status: AssessmentStatus
  questions: {
    type: QuestionType
    text: string
    options?: string[]
    audience?: AudienceRule | null
  }[]
  adoStoryId?: string
  adoStoryTitle?: string
  adoSource?: 'demo' | 'ado'
  mdFileName?: string
  mdTitle?: string
  projectId?: string
  audience?: AudienceRule | null
}

export interface SegmentSummary {
  label: string
  total: number
  distribution: { label: string; count: number }[]
  average: number | null
  agreePercent: number | null
}

export type PerspectiveStance = 'held' | 'adjusted' | 'conditional'

export interface PerspectiveSummary {
  counterpoint: string
  responseSummary: string
  stance: PerspectiveStance
  conditions: string | null
  initialValue: string | number
  postValue: string | number | null
  createdAt: string
}

export interface QuestionSummary {
  question: Question
  total: number
  distribution: { label: string; count: number }[]
  average: number | null
  agreePercent: number | null
  rationales: string[]
  perspectives: PerspectiveSummary[]
  segments: {
    byExperience: SegmentSummary[]
    byAiExperience: SegmentSummary[]
    byDomain: SegmentSummary[]
    byFunction: SegmentSummary[]
    byRegion: SegmentSummary[]
  }
}

export interface GeneratedQuestionnaireDraft {
  title: string
  description: string
  questions: { type: QuestionType; text: string; options: string[] }[]
}

export interface BiasFlag {
  category: 'design' | 'sample' | 'response' | 'analysis'
  severity: 'low' | 'medium' | 'high'
  title: string
  detail: string
}

export interface ResponseQuality {
  totalResponses: number
  straightLiners: number
  acquiescent: number
  centralTendency: number
  extremeResponders: number
  missingRationales: number
}

export interface SimpsonFlag {
  questionId: string
  questionText: string
  detail: string
}

export interface DashboardAnalysis {
  biasFlags: BiasFlag[]
  responseQuality: ResponseQuality
  simpsonParadox: SimpsonFlag[]
}

export interface AssessmentSummary {
  assessment: Assessment
  totalSubmissions: number
  questions: QuestionSummary[]
  voiceEvidence: string[]
  submissionsByExperience: {
    yearsExperience: number
    aiToolExperience: AiToolExperience
    domain?: string | null
    functionArea?: string | null
    region?: string | null
    site?: string | null
    submittedAt: string
  }[]
  voiceSessionsCount?: number
  aiInsights: AiBiasInsights | null
  aiOverview: AiResponseOverview | null
  biasAnalysis: DashboardAnalysis
}

export type AdoWorkItemType = 'Epic' | 'Feature' | 'User Story'

export interface AdoTreeNode {
  id: string
  workItemType: AdoWorkItemType
  title: string
  state: string
  parentId: string | null
  children: AdoTreeNode[]
}

export interface StoryComment {
  author: string
  text: string
  createdAt: string
}

export interface StoryAttachment {
  id: string
  fileName: string
  sizeBytes: number
  extractedText: string
  truncated: boolean
  note?: string
}

export interface StoryDesign {
  source: 'demo' | 'ado'
  id: string
  title: string
  workItemType: AdoWorkItemType
  state: string
  epicTitle: string | null
  featureTitle: string | null
  descriptionText: string
  acceptanceCriteriaText: string
  comments: StoryComment[]
  attachments: StoryAttachment[]
}

export interface AdoEpicResponse {
  source: 'demo' | 'ado'
  epic: AdoTreeNode
  refreshedAt?: string
}

export interface EpicRefreshSetting {
  epicId: string
  intervalHours: number
  lastRefreshedAt: string | null
}

export interface AdoHierarchyResponse {
  source: 'demo' | 'ado'
  epics: AdoTreeNode[]
}

export interface VoiceQuestionState {
  questionId: string
  type: QuestionType
  text: string
  options: string[]
  index: number
  total: number
}

export interface VoiceSessionState {
  sessionId: string
  status: string
  currentQuestion: VoiceQuestionState | null
  draftAnswers: Record<string, string | number>
  answeredCount: number
  totalQuestions: number
}

export interface CreateVoiceSessionResponse {
  sessionId: string
  ticket: string
  model: string
  wsPath: string
  ticketExpiresInSeconds: number
  resumed?: boolean
  dayKey?: string
}

export type VoiceSessionStatus = 'active' | 'paused' | 'completed' | 'ended' | 'error'

export interface VoiceTranscriptEntry {
  role: 'sme' | 'assistant' | 'system'
  text: string
  at: string
}

export interface VoiceSessionSummary {
  id: string
  assessmentId: string
  assessmentTitle: string
  title: string
  status: VoiceSessionStatus
  answeredCount: number
  totalQuestions: number
  dayKey: string
  preview: string
  createdAt: string
  updatedAt: string
}

export interface VoiceSessionDetail {
  id: string
  assessmentId: string
  assessmentTitle: string
  title: string
  status: VoiceSessionStatus
  dayKey: string
  answeredCount: number
  totalQuestions: number
  createdAt: string
  updatedAt: string
}

export interface VoiceSessionDetailResponse {
  session: VoiceSessionDetail
  state: VoiceSessionState
  transcript: VoiceTranscriptEntry[]
}

export interface AssessmentDraft {
  currentIndex: number
  answers: Record<string, string>
  rationales: Record<string, string>
  yearsExperience: string
  aiToolExperience: AiToolExperience
  updatedAt: string
}
