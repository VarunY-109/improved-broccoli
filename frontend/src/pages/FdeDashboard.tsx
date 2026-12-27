import AddIcon from '@mui/icons-material/Add'
import { Alert, Box, Button, Link, Tab, Tabs } from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { PageHeader } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import {
  createAssessment,
  createProject as createProjectRequest,
  fetchAssessments,
  fetchProjects,
  fetchSummary,
  fetchUsers,
  generateQuestionnaireDraft,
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
import type { AttachedMarkdown, AttachedMeeting, AttachedStory, FdeTab } from './fde/types'

const emptyQuestion: QuestionDraft = { type: 'statement', text: '', optionsText: '' }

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
  const [generateError, setGenerateError] = useState('')
  const [generateSuccess, setGenerateSuccess] = useState('')
  const [attachedMeeting, setAttachedMeeting] = useState<AttachedMeeting | null>(null)
  const [attachedStory, setAttachedStory] = useState<AttachedStory | null>(null)
  const [attachedMarkdown, setAttachedMarkdown] = useState<AttachedMarkdown | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null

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
      .then(setProjects)
      .catch(() => undefined)
  }, [])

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
      setError(summaryError instanceof Error ? summaryError.message : 'Could not load responses')
    }
  }

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    )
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
        ...(attachedMeeting
          ? {
              teamsMeetingId: attachedMeeting.id,
              teamsMeetingTitle: attachedMeeting.title,
              teamsSource: attachedMeeting.source,
            }
          : {}),
        ...(attachedMarkdown
          ? {
              mdFileName: attachedMarkdown.fileName,
              mdTitle: attachedMarkdown.title,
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
      setAttachedMeeting(null)
      setAttachedMarkdown(null)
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

  function handleStoryDraft(result: {
    draft: GeneratedQuestionnaireDraft
    story: AttachedStory
    model: string
    attachmentsUsed: string[]
  }) {
    applyDraft(result.draft)
    setAttachedStory(result.story)
    setAttachedMeeting(null)
    setAttachedMarkdown(null)
    setGenerateError('')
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
    selectTab('create')
  }

  function handleMeetingDraft(result: {
    draft: GeneratedQuestionnaireDraft
    meeting: AttachedMeeting
    model: string
    notesUsed: number
  }) {
    applyDraft(result.draft)
    setAttachedMeeting(result.meeting)
    setAttachedStory(null)
    setAttachedMarkdown(null)
    setGenerateError('')
    setGenerateSuccess(
      'Draft from Teams meeting "' +
        result.meeting.title +
        '" loaded (' +
        result.model +
        ', ' +
        result.notesUsed +
        ' note' +
        (result.notesUsed === 1 ? '' : 's') +
        '). Review it, then publish.',
    )
    selectTab('create')
  }

  async function handleCreateProject(input: {
    name: string
    description: string
  }): Promise<Project> {
    const created = await createProjectRequest(input)
    setProjects((current) => [created, ...current])
    return created
  }

  function handleSelectProject(project: Project | null) {
    setActiveProjectId(project?.id ?? null)
    // Attached context belongs to the previously selected project root.
    setAttachedStory(null)
    setAttachedMeeting(null)
    setAttachedMarkdown(null)
  }

  function handleMarkdownDraft(result: {
    draft: GeneratedQuestionnaireDraft
    markdown: AttachedMarkdown
    model: string
    chars: number
    truncated: boolean
  }) {
    applyDraft(result.draft)
    setAttachedMarkdown(result.markdown)
    setAttachedStory(null)
    setAttachedMeeting(null)
    setGenerateError('')
    setGenerateSuccess(
      'Draft from Markdown file "' +
        result.markdown.fileName +
        '" loaded (' +
        result.model +
        ', ' +
        result.chars.toLocaleString() +
        ' characters' +
        (result.truncated ? ', truncated for generation' : '') +
        '). Review it, then publish.',
    )
    selectTab('create')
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
        <PageHeader
          eyebrow="FDE workspace"
          title="Questionnaire studio"
          description="Draft from field context, ADO, Teams or Markdown — then read where matching SMEs agree and split."
          actions={
            activeTab !== 'create' ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => selectTab('create')}
                sx={{ minHeight: 34 }}
              >
                New questionnaire
              </Button>
            ) : undefined
          }
        />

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

        <Box sx={{ borderBottom: '1px solid ' + colors.borderSoft }}>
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
                '01 · Questionnaires' + (assessments.length ? ' (' + assessments.length + ')' : '')
              }
            />
            <Tab value="create" label="02 · Create" />
            <Tab value="import" label="03 · Import context" />
          </Tabs>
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
          <QuestionnairesTab
            assessments={assessments}
            summary={summary}
            isLoading={isLoading}
            error={activeTab === 'questionnaires' ? error : ''}
            onSelect={(id) => void openSummary(id)}
            onNew={() => selectTab('create')}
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
              attachedMeeting,
              attachedMarkdown,
              project: activeProject,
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
              onProcessTitleChange: setProcessTitle,
              onProcessContextChange: setProcessContext,
              onGenerate: () => void handleGenerateAiDraft(),
              onPing: () => void handleAiPing(),
            }}
            onSubmit={() => void submitQuestionnaire()}
            onGoToImport={() => selectTab('import')}
          />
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
            attachedMeeting={attachedMeeting}
            attachedMarkdown={attachedMarkdown}
            projects={projects}
            activeProject={activeProject}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onStoryDraft={handleStoryDraft}
            onMeetingDraft={handleMeetingDraft}
            onMarkdownDraft={handleMarkdownDraft}
          />
        </Box>
      </Box>
    </Box>
  )
}
