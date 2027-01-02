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

/**
 * Attribute-based audience rule (RBAC-style targeting). Every non-empty
 * dimension must match the SME's profile (AND across dimensions, OR within
 * a dimension's values). Empty/absent rule = everyone.
 */
export interface AudienceRule {
  domains?: string[]
  functionAreas?: string[]
  regions?: string[]
  sites?: string[]
  minYears?: number | null
  aiLevels?: AiToolExperience[]
}

export interface StoredUser extends PublicUser {
  passwordHash: string
}

export interface Question {
  id: string
  type: QuestionType
  text: string
  options: string[]
  audience: AudienceRule | null
}

/** Root container in Import context: context sources and questionnaires bifurcate by project. */
export interface Project {
  id: string
  name: string
  description: string
  adoEpicId: string | null
  createdBy: string
  createdAt: string
}

/** Markdown context file uploaded into a project; persisted server-side. */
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
}

export interface AssessmentSummaryItem extends Assessment {
  questionCount: number
  submissionCount: number
  submittedByMe: boolean
}

export type AnswerValue = string | number

export interface Submission {
  id: string
  assessmentId: string
  smeId: string
  yearsExperience: number
  aiToolExperience: AiToolExperience
  // Profile snapshot at submission time, used for grouped reporting.
  domain: string | null
  functionArea: string | null
  region: string | null
  site: string | null
  answers: Record<string, AnswerValue>
  // Optional free-text "why" per question id, from the typed form.
  rationales: Record<string, string>
  submittedAt: string
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express request augmentation
  namespace Express {
    interface Request {
      user?: PublicUser
    }
  }
}

export {}

export interface VoiceTranscriptEntry {
  role: 'sme' | 'assistant' | 'system'
  text: string
  at: string
}

/** Per-FDE auto-refresh schedule for one loaded ADO Epic tree. */
export interface EpicRefreshSetting {
  epicId: string
  intervalHours: number
  lastRefreshedAt: string | null
}

export interface VoiceSession {
  id: string
  smeId: string
  assessmentId: string
  title: string
  provider: string
  model: string
  status: 'active' | 'paused' | 'completed' | 'ended' | 'error'
  currentQuestionId: string | null
  yearsExperience: number
  aiToolExperience: AiToolExperience
  draftAnswers: Record<string, AnswerValue>
  rationales: Record<string, string>
  transcript: VoiceTranscriptEntry[]
  dayKey: string
  pausedAt: string | null
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  endedAt: string | null
}

export interface VoiceSessionSummary {
  id: string
  assessmentId: string
  assessmentTitle: string
  title: string
  status: VoiceSession['status']
  answeredCount: number
  totalQuestions: number
  dayKey: string
  preview: string
  createdAt: string
  updatedAt: string
}

/** Same-day in-progress typed answers for one SME + assessment. */
export interface AssessmentDraft {
  assessmentId: string
  smeId: string
  dayKey: string
  currentIndex: number
  answers: Record<string, string>
  rationales: Record<string, string>
  yearsExperience: string
  aiToolExperience: AiToolExperience
  updatedAt: string
}

export type PerspectiveStance = 'held' | 'adjusted' | 'conditional'

/** Post-debate note captured after the voice AI raised a contrasting prior view. */
export interface VoicePerspective {
  id: string
  assessmentId: string
  questionId: string
  sessionId: string
  smeId: string
  initialValue: AnswerValue
  postValue: AnswerValue | null
  counterpoint: string
  responseSummary: string
  stance: PerspectiveStance
  conditions: string | null
  createdAt: string
}
