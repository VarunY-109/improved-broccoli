import AddIcon from '@mui/icons-material/Add'
import AssignmentIcon from '@mui/icons-material/Assignment'
import CloudDownloadIcon from '@mui/icons-material/CloudDownload'
import NoteAddIcon from '@mui/icons-material/NoteAdd'
import { Box, Button, Tab, Tabs } from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { PageFooter, PageHeader } from '../components/ui'
import {
  createAssessment,
  fetchAssessments,
  fetchSummary,
  generateQuestionnaireDraft,
  pingAi,
} from '../lib/api'
import { colors } from '../theme'
import type {
  Assessment,
  AssessmentStatus,
  AssessmentSummary,
  GeneratedQuestionnaireDraft,
  QuestionDraft,
} from '../types'
import { CreateQuestionnaireTab } from './fde/CreateQuestionnaireTab'
import { ImportContextTab } from './fde/ImportContextTab'
import { QuestionnairesTab } from './fde/QuestionnairesTab'
import type { AttachedMeeting, AttachedStory, FdeTab } from './fde/types'

const emptyQuestion: QuestionDraft = { type: 'statement', text: '', optionsText: '' }

export function FdeDashboard() {
  const [activeTab, setActiveTab] = useState<FdeTab>('questionnaires')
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
        questions: questions.map((question) => ({
          type: question.type,
          text: question.text.trim(),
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

  return (
    <Box>
      <AppHeader />
      <Box
        component="main"
        sx={{
          maxWidth: 1240,
          mx: 'auto',
          px: { xs: 2, md: 4 },
          py: { xs: 3, md: 4 },
        }}
      >
        <PageHeader
          eyebrow="FDE workspace"
          title="Questionnaires"
          description="Create questionnaires, import context from your tools, and read what SMEs told you."
          actions={
            activeTab !== 'create' ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => selectTab('create')}
                sx={{ minHeight: 40 }}
              >
                New questionnaire
              </Button>
            ) : undefined
          }
        />

        <Box
          sx={{
            mt: 3,
            display: 'inline-flex',
            maxWidth: '100%',
            p: 0.6,
            bgcolor: colors.surface,
            border: '1.5px solid ' + colors.ink,
            borderRadius: '999px',
            boxShadow: '4px 4px 0 0 ' + colors.shadow,
            overflow: 'hidden',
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
              '& .MuiTabs-indicator': { display: 'none' },
              '& .MuiTabs-flexContainer': { gap: 0.5 },
              '& .MuiTab-root': {
                minHeight: 40,
                minWidth: 0,
                borderRadius: '999px',
                px: { xs: 1.5, sm: 2.25 },
                textTransform: 'none',
                fontWeight: 600,
                fontSize: 13.5,
                color: colors.slate,
                transition: 'background-color 140ms ease, color 140ms ease',
                '&.Mui-selected': {
                  bgcolor: colors.spruce,
                  color: (theme) => (theme.palette.mode === 'dark' ? '#141024' : '#ffffff'),
                },
              },
            }}
          >
            <Tab
              value="questionnaires"
              label={'Questionnaires' + (assessments.length ? ' (' + assessments.length + ')' : '')}
              icon={<AssignmentIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
            />
            <Tab
              value="create"
              label="Create"
              icon={<NoteAddIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
            />
            <Tab
              value="import"
              label="Import context"
              icon={<CloudDownloadIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
            />
          </Tabs>
        </Box>

        <Box sx={{ mt: 3.5, display: activeTab === 'questionnaires' ? 'block' : 'none' }}>
          <QuestionnairesTab
            assessments={assessments}
            summary={summary}
            isLoading={isLoading}
            error={activeTab === 'questionnaires' ? error : ''}
            onSelect={(id) => void openSummary(id)}
            onNew={() => selectTab('create')}
          />
        </Box>

        <Box sx={{ mt: 3, display: activeTab === 'create' ? 'block' : 'none' }}>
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

        <Box sx={{ mt: 3, display: activeTab === 'import' ? 'block' : 'none' }}>
          <ImportContextTab
            attachedStory={attachedStory}
            attachedMeeting={attachedMeeting}
            onStoryDraft={handleStoryDraft}
            onMeetingDraft={handleMeetingDraft}
          />
        </Box>
      </Box>

      <PageFooter note="FDE workspace. Private interviews become a grouped view by experience — never a seniority ranking." />
    </Box>
  )
}
