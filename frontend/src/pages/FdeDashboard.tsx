import { Alert, Box, Button, Link, MenuItem, Tab, Tabs, TextField, Typography } from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { EmptyState, MonoLabel, Panel } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import {
  createAssessment,
  createProject as createProjectRequest,
  fetchAssessments,
  fetchProjects,
  setProjectEpic as setProjectEpicRequest,
  fetchSummary,
  fetchUsers,
  generateQuestionnaireDraft,
  generateQuestionnaireFromStory,
  pingAi,
} from '../lib/api'
import { emptyAudience, normalizeAudience, profileComplete } from '../lib/profileOptions'
import { colors, fonts } from '../theme'
import type {
  Assessment,
  AssessmentStatus,
  AssessmentSummary,
  AudienceRule,
  GeneratedQuestionnaireDraft,
  Project,
  PublicUser,
  QuestionDraft,
} from '../types'
import { CreateQuestionnaireTab } from './fde/CreateQuestionnaireTab'
import { ImportContextTab } from './fde/ImportContextTab'
import { QuestionnairesTab } from './fde/QuestionnairesTab'
import type { AttachedStory, FdeTab } from './fde/types'

const emptyQuestion: QuestionDraft = { type: 'statement', text: '', optionsText: '' }
const ACTIVE_PROJECT_STORAGE_KEY = 'expert-signal-active-project'

interface DraftCheckpoint {
  id: string
  label: string
  at: string
  title: string
  description: string
  questions: QuestionDraft[]
  attachedStory: AttachedStory | null
  audience: AudienceRule
}

export function FdeDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<FdeTab>('questionnaires')
  const [users, setUsers] = useState<PublicUser[]>([])
  const [audience, setAudience] = useState<AudienceRule>(() => emptyAudience())
  const [assessments, setAssessments] = useState<Assessment[]>([])
  const [summary, setSummary] = useState<AssessmentSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<AssessmentStatus>('published')
  const [questions, setQuestions] = useState<QuestionDraft[]>([{ ...emptyQuestion }])
  const [aiReply, setAiReply] = useState('')
  const [aiError, setAiError] = useState('')
  const [isPingingAi, setIsPingingAi] = useState(false)
  const [processTitle, setProcessTitle] = useState('')
  const [processContext, setProcessContext] = useState('')
  const [isGeneratingAi, setIsGeneratingAi] = useState(false)
  const [isGeneratingStory, setIsGeneratingStory] = useState(false)
  const [generateError, setGenerateError] = useState('')
  const [generateSuccess, setGenerateSuccess] = useState('')
  const [attachedStory, setAttachedStory] = useState<AttachedStory | null>(null)
  const [draftHistory, setDraftHistory] = useState<DraftCheckpoint[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY)
    } catch {
      return null
    }
  })
  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null
  const visibleAssessments = activeProject
    ? assessments.filter((assessment) => assessment.projectId === activeProject.id)
    : assessments

  const loadAssessments = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setAssessments(await fetchAssessments())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load questionnaires')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAssessments()
  }, [loadAssessments])

  useEffect(() => {
    void fetchProjects()
      .then((loaded) => {
        setProjects(loaded)
        setActiveProjectId((current) =>
          current && loaded.some((project) => project.id === current) ? current : null,
        )
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    try {
      if (activeProjectId) localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId)
      else localStorage.removeItem(ACTIVE_PROJECT_STORAGE_KEY)
    } catch {
      // Persistence is a nicety; the in-memory selection still applies.
    }
  }, [activeProjectId])

  useEffect(() => {
    void fetchUsers()
      .then(setUsers)
      .catch(() => undefined)
  }, [])

  function selectTab(tab: FdeTab) {
    setActiveTab(tab)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function openSummary(id: string) {
    setError('')
    try {
      setSummary(await fetchSummary(id))
    } catch (summaryError) {
      const message =
        summaryError instanceof Error ? summaryError.message : 'Could not load responses'
      if (/not found/i.test(message)) {
        // Stale id (e.g. data was re-seeded): refresh the list and clear selection.
        setSummary(null)
        setAssessments(await fetchAssessments().catch(() => []))
        setError('That questionnaire no longer exists — the list has been refreshed.')
      } else {
        setError(message)
      }
    }
  }

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    )
  }

  function captureDraftCheckpoint(label: string) {
    const snapshot: DraftCheckpoint = {
      id: crypto.randomUUID(),
      label,
      at: new Date().toISOString(),
      title,
      description,
      questions: questions.map((question) => ({ ...question })),
      attachedStory,
      audience,
    }
    setDraftHistory((current) => [snapshot, ...current].slice(0, 12))
  }

  function restoreDraftCheckpoint(id: string) {
    const checkpoint = draftHistory.find((item) => item.id === id)
    if (!checkpoint) return
    setTitle(checkpoint.title)
    setDescription(checkpoint.description)
    setQuestions(checkpoint.questions.map((question) => ({ ...question })))
    setAttachedStory(checkpoint.attachedStory)
    setAudience(checkpoint.audience)
    setGenerateError('')
    setGenerateSuccess('Restored draft checkpoint "' + checkpoint.label + '".')
  }

  function applyDraft(draft: GeneratedQuestionnaireDraft) {
    setTitle(draft.title)
    setDescription(draft.description)
    setQuestions(
      draft.questions.map((question) => ({
        type: question.type,
        text: question.text,
        optionsText: question.options.join(', '),
      })),
    )
  }

  const validQuestionCount = questions.filter(
    (question) =>
      question.text.trim().length >= 5 &&
      (question.type === 'statement' ||
        question.optionsText
          .split(',')
          .map((option) => option.trim())
          .filter(Boolean).length >= 2),
  ).length
  const missionReady =
    title.trim().length >= 3 && description.trim().length > 0 && validQuestionCount >= 1
  const launchChecklist = [
    {
      label: 'Title added',
      detail: title.trim().length >= 3 ? title.trim() : 'Give the questionnaire a title',
      done: title.trim().length >= 3,
    },
    {
      label: 'Description added',
      detail: description.trim()
        ? 'SMEs will see it before they start'
        : 'Add the description SMEs see first',
      done: description.trim().length > 0,
    },
    {
      label: 'Questions ready',
      detail: validQuestionCount + ' valid question' + (validQuestionCount === 1 ? '' : 's'),
      done: validQuestionCount >= 1,
    },
  ]

  async function submitQuestionnaire() {
    setError('')
    try {
      const created = await createAssessment({
        title: title.trim(),
        description: description.trim(),
        status,
        ...(attachedStory
          ? {
              adoStoryId: attachedStory.id,
              adoStoryTitle: attachedStory.title,
              adoSource: attachedStory.source,
            }
          : {}),
        ...(activeProject ? { projectId: activeProject.id } : {}),
        audience: normalizeAudience(audience),
        questions: questions.map((question) => ({
          type: question.type,
          text: question.text.trim(),
          ...(question.audience != null ? { audience: normalizeAudience(question.audience) } : {}),
          ...(question.type === 'mcq'
            ? {
                options: question.optionsText
                  .split(',')
                  .map((option) => option.trim())
                  .filter(Boolean),
              }
            : {}),
        })),
      })
      setAssessments((current) => [created, ...current])
      setTitle('')
      setDescription('')
      setQuestions([{ ...emptyQuestion }])
      setProcessTitle('')
      setProcessContext('')
      setAttachedStory(null)
      setAudience(emptyAudience())
      setGenerateError('')
      setGenerateSuccess('')
      await openSummary(created.id)
      selectTab('questionnaires')
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create assessment')
    }
  }

  async function handleAiPing() {
    setAiError('')
    setAiReply('')
    setIsPingingAi(true)
    try {
      const result = await pingAi()
      setAiReply('"' + result.reply + '" via ' + result.model)
    } catch (pingError) {
      setAiError(pingError instanceof Error ? pingError.message : 'AI ping failed')
    } finally {
      setIsPingingAi(false)
    }
  }

  // The AI returns a draft only — it lands in the builder for the FDE to
  // review and edit. Nothing is created or published without that explicit step.
  async function handleGenerateAiDraft() {
    setGenerateError('')
    setGenerateSuccess('')
    if (processTitle.trim().length < 3 || processContext.trim().length < 20) {
      setGenerateError(
        'Add a process title and at least a short paragraph of context (20+ characters) first.',
      )
      return
    }
    setIsGeneratingAi(true)
    try {
      const result = await generateQuestionnaireDraft(processTitle.trim(), processContext.trim())
      captureDraftCheckpoint('Before AI draft')
      applyDraft(result.draft)
      setGenerateSuccess(
        'Draft loaded into the form (' +
          result.model +
          '). Review and edit every question before publishing.',
      )
    } catch (generateFailure) {
      setGenerateError(
        generateFailure instanceof Error ? generateFailure.message : 'AI generation failed',
      )
    } finally {
      setIsGeneratingAi(false)
    }
  }

  function handleUseStory(story: AttachedStory) {
    setAttachedStory(story)
    setGenerateError('')
    setGenerateSuccess(
      'Story #' +
        story.id +
        ' attached as context. Use "Generate draft from story" in the AI panel to create a draft.',
    )
    selectTab('create')
  }

  async function handleGenerateFromStory() {
    if (!attachedStory) return
    setGenerateError('')
    setGenerateSuccess('')
    setIsGeneratingStory(true)
    try {
      const result = await generateQuestionnaireFromStory(attachedStory.id)
      captureDraftCheckpoint('Before story draft')
      applyDraft(result.draft)
      setGenerateSuccess(
        'Draft from story #' +
          result.story.id +
          ' loaded (' +
          result.model +
          ', ' +
          result.attachmentsUsed.length +
          ' attachment' +
          (result.attachmentsUsed.length === 1 ? '' : 's') +
          '). Review it, then publish.',
      )
    } catch (storyError) {
      setGenerateError(
        storyError instanceof Error ? storyError.message : 'Could not generate from story',
      )
    } finally {
      setIsGeneratingStory(false)
    }
  }

  async function handleCreateProject(input: {
    name: string
    description: string
  }): Promise<Project> {
    const created = await createProjectRequest(input)
    setProjects((current) => [created, ...current])
    return created
  }

  async function handlePersistProjectEpic(project: Project, epicId: string) {
    const updated = await setProjectEpicRequest(project.id, epicId)
    setProjects((current) =>
      current.map((candidate) => (candidate.id === updated.id ? updated : candidate)),
    )
  }

  function switchProject(projectId: string | null) {
    if (projectId === activeProjectId) return
    setActiveProjectId(projectId)
    // Switching project clears anything scoped to the previous one.
    setSummary(null)
    setError('')
    setTitle('')
    setDescription('')
    setQuestions([{ ...emptyQuestion }])
    setProcessTitle('')
    setProcessContext('')
    setAttachedStory(null)
    setAudience(emptyAudience())
    setGenerateError('')
    setGenerateSuccess('')
    setAiError('')
    setAiReply('')
    setDraftHistory([])
  }

  function handleMoveDraftProject(projectId: string) {
    if (!projects.some((project) => project.id === projectId)) return
    if (projectId === activeProjectId) return
    // Deliberate move from the pre-publish review: keep the draft intact.
    setActiveProjectId(projectId)
  }

  async function refreshAfterMutation(id?: string | null) {
    try {
      setAssessments(await fetchAssessments())
    } catch {
      // Keep the current list if refresh fails.
    }
    if (id === null) {
      setSummary(null)
    } else if (id) {
      await openSummary(id)
    } else if (summary) {
      await openSummary(summary.assessment.id)
    }
  }

  function handleSelectProject(project: Project | null) {
    switchProject(project?.id ?? null)
  }

  return (
    <Box
      sx={{
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: 'background.default',
      }}
    >
      <AppHeader />
      <Box
        sx={{
          flexShrink: 0,
          width: '100%',
          px: { xs: 2, md: 3 },
          pt: 1.5,
        }}
      >
        {user && !profileComplete(user) ? (
          <Alert
            severity="warning"
            sx={{ mt: 1.5 }}
            action={
              <Button size="small" onClick={() => navigate('/profile')}>
                Complete profile
              </Button>
            }
          >
            Your FDE profile is incomplete — domain and function decide which teammates’
            questionnaires you can see and co-own.{' '}
            <Link component="button" onClick={() => navigate('/profile')}>
              Set them now
            </Link>
          </Alert>
        ) : null}

        <Box
          sx={{
            borderBottom: '1px solid ' + colors.borderSoft,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_event, value: FdeTab) => selectTab(value)}
            aria-label="Workspace sections"
            variant="scrollable"
            allowScrollButtonsMobile
            sx={{
              minHeight: 0,
              '& .MuiTabs-indicator': { backgroundColor: colors.brand, height: 2 },
              '& .MuiTab-root': {
                minHeight: 42,
                minWidth: 0,
                px: { xs: 1.5, sm: 2.25 },
                textTransform: 'uppercase',
                fontFamily: fonts.mono,
                fontWeight: 500,
                fontSize: 10.5,
                letterSpacing: '0.09em',
                color: colors.slate,
                '&.Mui-selected': { color: colors.ink },
              },
            }}
          >
            <Tab
              value="questionnaires"
              label={
                '01 · Dashboard' +
                (visibleAssessments.length ? ' (' + visibleAssessments.length + ')' : '')
              }
            />
            <Tab value="create" label="02 · Create" />
            <Tab value="import" label="03 · Import context" />
          </Tabs>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              pb: 0.5,
              flexShrink: 0,
            }}
          >
            <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>Project</MonoLabel>
            <TextField
              select
              size="small"
              value={activeProjectId ?? ''}
              onChange={(event) => switchProject(event.target.value || null)}
              sx={{ minWidth: 190 }}
              slotProps={{
                select: {
                  displayEmpty: true,
                  inputProps: { 'aria-label': 'Active project' },
                },
                htmlInput: { 'aria-label': 'Active project' },
              }}
            >
              {activeTab === 'questionnaires' ? (
                <MenuItem value="">All projects</MenuItem>
              ) : activeProjectId ? null : (
                <MenuItem value="" disabled>
                  Select a project…
                </MenuItem>
              )}
              {projects.map((project) => (
                <MenuItem key={project.id} value={project.id}>
                  {project.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </Box>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minHeight: 0,
          overflowY: { xs: 'auto', lg: 'hidden' },
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          px: { xs: 2, md: 3 },
          pb: 4,
          pt: 2.5,
        }}
      >
        <Box
          sx={{
            display: activeTab === 'questionnaires' ? 'block' : 'none',
            flexGrow: { lg: 1 },
            minHeight: { lg: 0 },
            height: { lg: '100%' },
          }}
        >
          {projects.length === 0 ? (
            <Alert
              severity="info"
              sx={{ mb: 2 }}
              action={
                <Button size="small" onClick={() => selectTab('import')}>
                  Open Import context
                </Button>
              }
            >
              No projects yet. Create a project in Import context to start organising
              questionnaires.
            </Alert>
          ) : null}
          <QuestionnairesTab
            assessments={visibleAssessments}
            summary={summary}
            isLoading={isLoading}
            error={activeTab === 'questionnaires' ? error : ''}
            onSelect={(id) => void openSummary(id)}
            onNew={() => selectTab('create')}
            users={users}
            projects={projects}
            onReload={refreshAfterMutation}
          />
        </Box>

        <Box
          sx={{
            display: activeTab === 'create' ? 'block' : 'none',
            flexGrow: { lg: 1 },
            minHeight: { lg: 0 },
            height: { lg: '100%' },
          }}
        >
          {!activeProject ? (
            <Panel>
              <EmptyState
                code="No project selected"
                title="Select a project to create a questionnaire."
                traceSeed={5}
              >
                <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
                  Pick a project in the switcher above, or create a new one in Import context —
                  questionnaires are always created inside a project.
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => selectTab('import')}
                  sx={{ mt: 1.5 }}
                >
                  Go to Import context
                </Button>
              </EmptyState>
            </Panel>
          ) : (
            <CreateQuestionnaireTab
              error={error}
              form={{
                title,
                description,
                status,
                questions,
                validQuestionCount,
                missionReady,
                checklist: launchChecklist,
                attachedStory,
                project: activeProject,
                projects,
                draftHistory: draftHistory.map((item) => ({
                  id: item.id,
                  label: item.label,
                  at: item.at,
                })),
                onRestoreCheckpoint: restoreDraftCheckpoint,
                onSaveCheckpoint: () => captureDraftCheckpoint('Manual checkpoint'),
                onMoveDraftProject: handleMoveDraftProject,
                audience,
                onAudienceChange: setAudience,
                users,
                onTitleChange: setTitle,
                onDescriptionChange: setDescription,
                onStatusChange: setStatus,
                onQuestionChange: updateQuestion,
                onAddQuestion: () => setQuestions((current) => [...current, { ...emptyQuestion }]),
                onRemoveQuestion: (index) =>
                  setQuestions((current) =>
                    current.length > 1
                      ? current.filter((_, questionIndex) => questionIndex !== index)
                      : current,
                  ),
              }}
              ai={{
                processTitle,
                processContext,
                isGenerating: isGeneratingAi,
                generateError,
                generateSuccess,
                aiReply,
                aiError,
                isPinging: isPingingAi,
                isGeneratingFromStory: isGeneratingStory,
                onGenerateFromStory: () => void handleGenerateFromStory(),
                onProcessTitleChange: setProcessTitle,
                onProcessContextChange: setProcessContext,
                onGenerate: () => void handleGenerateAiDraft(),
                onPing: () => void handleAiPing(),
              }}
              onSubmit={() => void submitQuestionnaire()}
              onGoToImport={() => selectTab('import')}
            />
          )}
        </Box>

        <Box
          sx={{
            display: activeTab === 'import' ? 'block' : 'none',
            flexGrow: { lg: 1 },
            minHeight: { lg: 0 },
            height: { lg: '100%' },
          }}
        >
          <ImportContextTab
            attachedStory={attachedStory}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onPersistProjectEpic={handlePersistProjectEpic}
            onUseStory={handleUseStory}
          />
        </Box>
      </Box>
    </Box>
  )
}
