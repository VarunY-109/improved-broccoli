import type {
  AdoEpicResponse,
  AdoHierarchyResponse,
  Assessment,
  AssessmentVersion,
  AudienceRule,
  AssessmentDraft,
  AssessmentSummary,
  CreateAssessmentInput,
  CreateVoiceSessionResponse,
  EpicRefreshSetting,
  GeneratedQuestionnaireDraft,
  VoiceSessionDetailResponse,
  VoiceSessionSummary,
  Project,
  ProjectFile,
  StoryDesign,
  PublicUser,
  ProfileInput,
  McpKeyMetadata,
  AiBiasInsights,
  AiResponseOverview,
  Role,
} from '../types'

import { localDayKey } from './day'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000'
export const TOKEN_STORAGE_KEY = 'expert-signal-token'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function storeToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
}

interface ErrorBody {
  error?: string
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const response = await fetch(API_BASE_URL + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(init.headers ?? {}),
    },
  })
  const body = (await response.json().catch(() => null)) as (T & ErrorBody) | null
  if (!response.ok) {
    throw new Error(body?.error ?? 'Request failed with status ' + response.status)
  }
  return body as T
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<{ token: string; user: PublicUser }> {
  return request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
}

export async function updateProfile(
  input: ProfileInput,
): Promise<{ token: string; user: PublicUser }> {
  return request('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export async function fetchUsers(): Promise<PublicUser[]> {
  const data = await request<{ users: PublicUser[] }>('/api/auth/users')
  return data.users
}

export async function fetchMe(): Promise<PublicUser> {
  const data = await request<{ user: PublicUser }>('/api/auth/me')
  return data.user
}

export async function fetchProjects(): Promise<Project[]> {
  const data = await request<{ projects: Project[] }>('/api/projects')
  return data.projects
}

export async function setProjectEpic(id: string, epicId: string): Promise<Project> {
  const data = await request<{ project: Project }>(
    '/api/projects/' + encodeURIComponent(id) + '/epic',
    {
      method: 'PUT',
      body: JSON.stringify({ epicId }),
    },
  )
  return data.project
}

export async function createProject(input: {
  name: string
  description?: string
}): Promise<Project> {
  const data = await request<{ project: Project }>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.project
}

export async function fetchProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const data = await request<{ files: ProjectFile[] }>(
    '/api/projects/' + encodeURIComponent(projectId) + '/files',
  )
  return data.files
}

export async function createProjectFile(
  projectId: string,
  input: { fileName: string; title?: string; content?: string; contentBase64?: string },
): Promise<ProjectFile> {
  const data = await request<{ file: ProjectFile }>(
    '/api/projects/' + encodeURIComponent(projectId) + '/files',
    { method: 'POST', body: JSON.stringify(input) },
  )
  return data.file
}

export async function deleteProjectFile(projectId: string, fileId: string): Promise<void> {
  await request(
    '/api/projects/' + encodeURIComponent(projectId) + '/files/' + encodeURIComponent(fileId),
    {
      method: 'DELETE',
    },
  )
}

export async function fetchAssessments(): Promise<Assessment[]> {
  const data = await request<{ assessments: Assessment[] }>('/api/assessments')
  return data.assessments
}

export async function fetchMcpKeys(): Promise<McpKeyMetadata[]> {
  const data = await request<{ keys: McpKeyMetadata[] }>('/api/mcp-keys')
  return data.keys
}

export async function createMcpKey(
  name: string,
): Promise<{ key: string; metadata: McpKeyMetadata }> {
  return request('/api/mcp-keys', { method: 'POST', body: JSON.stringify({ name }) })
}

export async function revokeMcpKey(id: string): Promise<void> {
  await request('/api/mcp-keys/' + encodeURIComponent(id), { method: 'DELETE' })
}

export async function generateAiOverview(id: string): Promise<AiResponseOverview> {
  const data = await request<{ aiOverview: AiResponseOverview }>(
    '/api/assessments/' + id + '/ai-overview',
    { method: 'POST', body: JSON.stringify({}) },
  )
  return data.aiOverview
}

export async function generateAiBiasInsights(id: string): Promise<AiBiasInsights> {
  const data = await request<{ aiInsights: AiBiasInsights }>(
    '/api/assessments/' + id + '/ai-insights',
    { method: 'POST', body: JSON.stringify({}) },
  )
  return data.aiInsights
}

export async function fetchArchivedAssessments(): Promise<Assessment[]> {
  const data = await request<{ assessments: Assessment[] }>('/api/assessments/archived')
  return data.assessments
}

export async function archiveAssessment(id: string): Promise<void> {
  await request('/api/assessments/' + id, { method: 'DELETE' })
}

export async function restoreAssessment(id: string): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>('/api/assessments/' + id + '/restore', {
    method: 'POST',
    body: JSON.stringify({}),
  })
  return data.assessment
}

export async function moveAssessmentProject(id: string, projectId: string): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>('/api/assessments/' + id + '/project', {
    method: 'PATCH',
    body: JSON.stringify({ projectId }),
  })
  return data.assessment
}

export async function updateAssessmentAudience(
  id: string,
  audience: AudienceRule | null,
): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>('/api/assessments/' + id + '/audience', {
    method: 'PATCH',
    body: JSON.stringify({ audience }),
  })
  return data.assessment
}

export async function updateAssessmentStatus(
  id: string,
  status: Assessment['status'],
): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>('/api/assessments/' + id + '/status', {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  return data.assessment
}

export async function fetchAssessmentVersions(id: string): Promise<AssessmentVersion[]> {
  const data = await request<{ versions: AssessmentVersion[] }>(
    '/api/assessments/' + id + '/versions',
  )
  return data.versions
}

export async function createAssessmentCheckpoint(
  id: string,
  label?: string,
): Promise<AssessmentVersion> {
  const data = await request<{ version: AssessmentVersion }>(
    '/api/assessments/' + id + '/versions',
    {
      method: 'POST',
      body: JSON.stringify(label ? { label } : {}),
    },
  )
  return data.version
}

export async function restoreAssessmentVersion(id: string, versionId: string): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>(
    '/api/assessments/' + id + '/versions/' + versionId + '/restore',
    { method: 'POST', body: JSON.stringify({}) },
  )
  return data.assessment
}

export async function fetchSummary(id: string): Promise<AssessmentSummary> {
  return request<AssessmentSummary>('/api/assessments/' + id + '/summary')
}

export async function createAssessment(input: CreateAssessmentInput): Promise<Assessment> {
  const data = await request<{ assessment: Assessment }>('/api/assessments', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.assessment
}

export async function fetchAssessmentDraft(
  id: string,
): Promise<{ draft: AssessmentDraft | null; expired: boolean }> {
  return request('/api/assessments/' + id + '/draft?dayKey=' + encodeURIComponent(localDayKey()))
}

export async function saveAssessmentDraft(
  id: string,
  draft: {
    currentIndex: number
    answers: Record<string, string>
    rationales: Record<string, string>
    yearsExperience: string
    aiToolExperience: PublicUser['aiToolExperience']
  },
): Promise<void> {
  await request('/api/assessments/' + id + '/draft', {
    method: 'PUT',
    body: JSON.stringify({ ...draft, dayKey: localDayKey() }),
  })
}

export async function resetAssessmentProgress(id: string): Promise<void> {
  await request('/api/assessments/' + id + '/draft', { method: 'DELETE' })
}

export async function submitAssessment(
  id: string,
  input: {
    yearsExperience: number
    aiToolExperience: PublicUser['aiToolExperience']
    answers: Record<string, string | number>
    rationales?: Record<string, string>
  },
): Promise<void> {
  await request('/api/assessments/' + id + '/submit', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function pingAi(): Promise<{ reply: string; model: string }> {
  return request('/api/ai/ping', { method: 'POST', body: JSON.stringify({}) })
}

export async function generateQuestionnaireDraft(
  processTitle: string,
  processContext: string,
): Promise<{ draft: GeneratedQuestionnaireDraft; model: string }> {
  return request('/api/ai/generate-questionnaire', {
    method: 'POST',
    body: JSON.stringify({ processTitle, processContext }),
  })
}

export function dashboardPathForRole(role: Role): string {
  return role === 'fde' ? '/fde' : '/sme'
}

export async function fetchAdoHierarchy(): Promise<AdoHierarchyResponse> {
  return request<AdoHierarchyResponse>('/api/ado/hierarchy')
}

export async function fetchAdoEpic(id: string): Promise<AdoEpicResponse> {
  return request<AdoEpicResponse>('/api/ado/epics/' + encodeURIComponent(id))
}

export async function fetchEpicRefreshSetting(): Promise<{
  setting: EpicRefreshSetting | null
}> {
  return request('/api/ado/epic-refresh')
}

export async function saveEpicRefreshSetting(
  epicId: string,
  intervalHours: number,
): Promise<{ setting: EpicRefreshSetting }> {
  return request('/api/ado/epic-refresh', {
    method: 'PUT',
    body: JSON.stringify({ epicId, intervalHours }),
  })
}

export async function clearEpicRefreshSetting(): Promise<void> {
  await request('/api/ado/epic-refresh', { method: 'DELETE' })
}

export async function fetchStoryDesign(id: string): Promise<StoryDesign> {
  const data = await request<{ design: StoryDesign }>('/api/ado/stories/' + id + '/design')
  return data.design
}

export async function generateQuestionnaireFromStory(id: string): Promise<{
  draft: GeneratedQuestionnaireDraft
  model: string
  story: { id: string; title: string; source: 'demo' | 'ado' }
  attachmentsUsed: string[]
}> {
  return request('/api/ado/stories/' + id + '/generate-questionnaire', {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export async function createVoiceSession(
  assessmentId: string,
  yearsExperience: number,
  aiToolExperience: NonNullable<PublicUser['aiToolExperience']>,
): Promise<CreateVoiceSessionResponse> {
  return request('/api/voice/sessions', {
    method: 'POST',
    body: JSON.stringify({
      assessmentId,
      yearsExperience,
      aiToolExperience,
      dayKey: localDayKey(),
    }),
  })
}

export function voiceWebSocketUrl(ticket: string, mode: 'voice' | 'text' = 'voice'): string {
  const apiBase = API_BASE_URL.replace(/^http/, 'ws')
  return (
    apiBase +
    '/api/voice/live?ticket=' +
    encodeURIComponent(ticket) +
    '&mode=' +
    encodeURIComponent(mode)
  )
}

export async function fetchVoiceSessions(): Promise<{ sessions: VoiceSessionSummary[] }> {
  return request('/api/voice/sessions')
}

export async function fetchVoiceSession(id: string): Promise<VoiceSessionDetailResponse> {
  return request('/api/voice/sessions/' + encodeURIComponent(id))
}

export async function renameVoiceSession(id: string, title: string): Promise<void> {
  await request('/api/voice/sessions/' + encodeURIComponent(id), {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  })
}

export async function deleteVoiceSession(id: string): Promise<void> {
  await request('/api/voice/sessions/' + encodeURIComponent(id), { method: 'DELETE' })
}
