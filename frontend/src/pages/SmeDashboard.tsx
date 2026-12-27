import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import MicIcon from '@mui/icons-material/Mic'
import SendIcon from '@mui/icons-material/Send'
import {
  Alert,
  Box,
  Button,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AppHeader } from '../components/AppHeader'
import { EASE_OUT, MOTION_FAST_MS, MOTION_STANDARD_MS } from '../components/Reveal'
import { EmptyState, MonoLabel, PageHeader, Panel, Stamp } from '../components/ui'
import { VoiceSignal } from '../components/VoiceSignal'
import { useAuth } from '../context/AuthContext'
import {
  fetchAssessmentDraft,
  fetchAssessments,
  resetAssessmentProgress,
  saveAssessmentDraft,
  submitAssessment,
} from '../lib/api'
import { profileComplete } from '../lib/profileOptions'
import { colors, fonts, shadows } from '../theme'
import type { AiToolExperience, Assessment } from '../types'

const likertLabels = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree']
const likertShort = ['Str. disagree', 'Disagree', 'Neutral', 'Agree', 'Str. agree']

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function SmeDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [assessments, setAssessments] = useState<Assessment[]>([])
  const [listFilter, setListFilter] = useState<'todo' | 'done'>('todo')
  const [selectedId, setSelectedId] = useState('')
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [rationales, setRationales] = useState<Record<string, string>>({})
  const [yearsExperience, setYearsExperience] = useState(
    user?.yearsExperience ? String(user.yearsExperience) : '',
  )
  const [aiToolExperience, setAiToolExperience] = useState<AiToolExperience>(
    user?.aiToolExperience ?? 'basic',
  )
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [receiptTitle, setReceiptTitle] = useState('')
  const [draftHydratedFor, setDraftHydratedFor] = useState<string | null>(null)
  const [draftNotice, setDraftNotice] = useState<{
    severity: 'info' | 'warning'
    text: string
  } | null>(null)
  const [isResetting, setIsResetting] = useState(false)

  const loadAssessments = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const loaded = await fetchAssessments()
      setAssessments(loaded)
      setSelectedId((current) => current || (loaded.find((item) => !item.submittedByMe)?.id ?? ''))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load questionnaires')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAssessments()
  }, [loadAssessments])

  const selected = selectedId
    ? assessments.find((assessment) => assessment.id === selectedId)
    : undefined
  const selectedIndex = selected
    ? assessments.findIndex((assessment) => assessment.id === selected.id)
    : -1
  const answeredCount = selected
    ? selected.questions.filter((question) => answers[question.id]).length
    : 0
  const totalQuestions = selected?.questions.length ?? 0
  const currentQuestion = selected?.questions[activeQuestionIndex]
  const allAnswered = totalQuestions > 0 && answeredCount === totalQuestions
  const todoAssessments = assessments.filter((assessment) => !assessment.submittedByMe)
  const doneAssessments = assessments.filter((assessment) => assessment.submittedByMe)
  const openCount = todoAssessments.length
  const visibleAssessments = listFilter === 'todo' ? todoAssessments : doneAssessments
  const nextOpen = todoAssessments.find((assessment) => assessment.id !== selectedId)
  const progressPercent = Math.round((answeredCount / Math.max(1, totalQuestions)) * 100)
  const hasDraftProgress =
    answeredCount > 0 || Object.values(rationales).some((text) => text.trim().length > 0)

  // Restore a same-day typed draft when a questionnaire is opened; drafts from
  // previous days come back as expired and the sheet starts fresh.
  useEffect(() => {
    if (!selected || selected.submittedByMe || receiptTitle) {
      setDraftHydratedFor(null)
      return
    }
    let cancelled = false
    setDraftHydratedFor(null)
    setDraftNotice(null)
    void (async () => {
      try {
        const result = await fetchAssessmentDraft(selected.id)
        if (cancelled) return
        if (result.draft) {
          setAnswers(result.draft.answers)
          setRationales(result.draft.rationales)
          setActiveQuestionIndex(result.draft.currentIndex)
          setYearsExperience(result.draft.yearsExperience)
          setAiToolExperience(result.draft.aiToolExperience)
          setDraftNotice({ severity: 'info', text: 'Resumed where you left off earlier today.' })
        } else {
          setAnswers({})
          setRationales({})
          setActiveQuestionIndex(0)
          setYearsExperience(user?.yearsExperience ? String(user.yearsExperience) : '')
          setAiToolExperience(user?.aiToolExperience ?? 'basic')
          if (result.expired) {
            setDraftNotice({
              severity: 'warning',
              text: 'Your unfinished draft was from a previous day and has been discarded. Starting fresh with the latest questions.',
            })
          }
        }
      } catch {
        if (cancelled) return
        setAnswers({})
        setRationales({})
        setActiveQuestionIndex(0)
      } finally {
        if (!cancelled) setDraftHydratedFor(selected.id)
      }
    })()
    return () => {
      cancelled = true
    }
    // Restore whenever the selected questionnaire changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, receiptTitle])

  // Autosave typed progress (debounced) so a refresh or same-day return resumes.
  useEffect(() => {
    if (!selected || selected.submittedByMe || receiptTitle) return
    if (draftHydratedFor !== selected.id) return
    const timer = window.setTimeout(() => {
      void saveAssessmentDraft(selected.id, {
        currentIndex: activeQuestionIndex,
        answers,
        rationales,
        yearsExperience,
        aiToolExperience,
      }).catch(() => undefined)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [
    selected,
    draftHydratedFor,
    activeQuestionIndex,
    answers,
    rationales,
    yearsExperience,
    aiToolExperience,
    receiptTitle,
  ])

  function selectAssessment(id: string) {
    setSelectedId(id)
    setActiveQuestionIndex(0)
    setError('')
    setReceiptTitle('')
    setDraftHydratedFor(null)
    setDraftNotice(null)
  }

  async function handleStartOver() {
    if (!selected || isResetting) return
    setIsResetting(true)
    setError('')
    try {
      await resetAssessmentProgress(selected.id)
      setAnswers({})
      setRationales({})
      setActiveQuestionIndex(0)
      setYearsExperience(user?.yearsExperience ? String(user.yearsExperience) : '')
      setAiToolExperience(user?.aiToolExperience ?? 'basic')
      setDraftNotice({ severity: 'info', text: 'Started over with a clean sheet.' })
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : 'Could not start over. Please try again.',
      )
    } finally {
      setIsResetting(false)
    }
  }

  function answerQuestion(questionId: string, value: string) {
    setAnswers((current) => ({ ...current, [questionId]: value }))
    setError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setError('')
    const missingIndex = selected.questions.findIndex((question) => !answers[question.id])
    if (missingIndex >= 0) {
      setActiveQuestionIndex(missingIndex)
      setError('Question ' + (missingIndex + 1) + ' is not answered yet.')
      return
    }
    const numericYears = Number(yearsExperience)
    if (!Number.isInteger(numericYears) || numericYears < 0 || numericYears > 60) {
      setError('Enter your years of experience under "About you" (0–60) before submitting.')
      document
        .getElementById('sme-about-you')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setIsSubmitting(true)
    try {
      const numericAnswers: Record<string, string | number> = {}
      for (const question of selected.questions) {
        numericAnswers[question.id] =
          question.type === 'statement' ? Number(answers[question.id]) : answers[question.id]
      }
      const trimmedRationales: Record<string, string> = {}
      for (const question of selected.questions) {
        const text = rationales[question.id]?.trim()
        if (text) trimmedRationales[question.id] = text
      }
      await submitAssessment(selected.id, {
        yearsExperience: numericYears,
        aiToolExperience,
        answers: numericAnswers,
        rationales: trimmedRationales,
      })
      setReceiptTitle(selected.title)
      setAnswers({})
      setRationales({})
      setActiveQuestionIndex(0)
      await loadAssessments()
      setSelectedId('')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit your answers')
    } finally {
      setIsSubmitting(false)
    }
  }

  function openVoiceMode() {
    if (!selected || selected.submittedByMe) return
    const numericYears = Number(yearsExperience)
    if (!Number.isInteger(numericYears) || numericYears < 0 || numericYears > 60) {
      setError(
        'Enter your years of experience under "About you" first. Voice mode uses it to group your answers, the same as the typed form.',
      )
      document
        .getElementById('sme-about-you')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setError('')
    navigate(
      '/sme/voice/' +
        selected.id +
        '?years=' +
        encodeURIComponent(String(numericYears)) +
        '&ai=' +
        encodeURIComponent(aiToolExperience),
    )
  }

  function renderOptions() {
    if (!selected || !currentQuestion) return null

    const optionSx = (checked: boolean) => ({
      all: 'unset' as const,
      boxSizing: 'border-box' as const,
      cursor: 'pointer',
      border: '1px solid',
      borderColor: checked ? colors.spruce : colors.border,
      bgcolor: checked ? colors.spruceSoft : colors.surface,
      color: checked ? colors.spruceDeep : 'text.primary',
      borderRadius: '6px',
      transition: 'border-color 120ms ease, background-color 120ms ease',
      '&:hover': { borderColor: checked ? colors.spruce : colors.spruceBright },
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: colors.spruceBright,
        outlineOffset: 2,
      },
    })

    if (currentQuestion.type === 'mcq') {
      return (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {currentQuestion.options.map((option, optionIndex) => {
            const checked = answers[currentQuestion.id] === option
            return (
              <Box
                key={option}
                component="button"
                type="button"
                aria-pressed={checked}
                onClick={() => answerQuestion(currentQuestion.id, option)}
                sx={{
                  ...optionSx(checked),
                  px: 2,
                  py: 1.35,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  textAlign: 'left',
                  width: '100%',
                }}
              >
                <Box
                  aria-hidden
                  sx={{
                    width: 26,
                    height: 26,
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '4px',
                    border: '1px solid',
                    borderColor: checked ? colors.spruce : colors.border,
                    bgcolor: checked ? colors.spruce : colors.surface,
                    color: checked ? '#ffffff' : colors.slate,
                    fontFamily: fonts.mono,
                    fontSize: 11,
                    fontWeight: 500,
                  }}
                >
                  {String.fromCharCode(65 + optionIndex)}
                </Box>
                <Typography sx={{ fontSize: 14, fontWeight: 500, flexGrow: 1, lineHeight: 1.4 }}>
                  {option}
                </Typography>
                {checked ? (
                  <CheckCircleIcon sx={{ fontSize: 19, color: 'primary.main', flexShrink: 0 }} />
                ) : (
                  <Box
                    aria-hidden
                    sx={{
                      width: 16,
                      height: 16,
                      flexShrink: 0,
                      borderRadius: '50%',
                      border: '1px solid',
                      borderColor: colors.border,
                    }}
                  />
                )}
              </Box>
            )
          })}
        </Box>
      )
    }

    return (
      <Box>
        <Box
          role="group"
          aria-label="Rate from 1, strongly disagree, to 5, strongly agree"
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: { xs: 0.75, sm: 1 },
          }}
        >
          {likertShort.map((shortLabel, index) => {
            const value = String(index + 1)
            const checked = answers[currentQuestion.id] === value
            return (
              <Box
                key={value}
                component="button"
                type="button"
                aria-pressed={checked}
                aria-label={likertLabels[index]}
                onClick={() => answerQuestion(currentQuestion.id, value)}
                sx={{
                  ...optionSx(checked),
                  px: { xs: 0.25, sm: 0.75 },
                  py: { xs: 1.35, sm: 1.6 },
                  width: '100%',
                  textAlign: 'center',
                  bgcolor: checked ? colors.spruce : colors.surface,
                  color: checked ? '#ffffff' : 'text.primary',
                  borderColor: checked ? colors.spruce : colors.border,
                  '&:hover': { borderColor: checked ? colors.spruce : colors.spruceBright },
                }}
              >
                <Typography
                  component="span"
                  sx={{
                    display: 'block',
                    fontSize: { xs: 22, sm: 26 },
                    fontWeight: 500,
                    lineHeight: 1,
                    color: checked ? '#ffffff' : colors.ink,
                  }}
                >
                  {index + 1}
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    display: 'block',
                    mt: 0.75,
                    fontSize: { xs: 8.5, sm: 10 },
                    fontWeight: 500,
                    lineHeight: 1.25,
                    letterSpacing: '0.01em',
                    color: checked ? 'rgba(255,255,255,0.82)' : 'text.secondary',
                  }}
                >
                  {shortLabel}
                </Typography>
              </Box>
            )
          })}
        </Box>
        <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 1, gap: 1 }}>
          <MonoLabel sx={{ fontSize: 9 }}>Strongly disagree</MonoLabel>
          <MonoLabel sx={{ fontSize: 9, textAlign: 'right' }}>Strongly agree</MonoLabel>
        </Stack>
      </Box>
    )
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
      <Box sx={{ flexShrink: 0, width: '100%', px: { xs: 2, md: 3 }, pt: 1.5 }}>
        <PageHeader
          eyebrow="SME workspace"
          title="My interviews"
          description="Answer privately from your own experience. Each questionnaire takes about five minutes."
          actions={
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
            >
              <Stamp
                label={openCount + ' to do'}
                color={openCount > 0 ? 'primary.main' : undefined}
              />
              <Stamp label={doneAssessments.length + ' completed'} />
            </Stack>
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
            Complete your profile (domain, function, region, site) so FDEs can target questionnaires
            to the right groups — and you only receive the parts meant for you.
          </Alert>
        ) : null}
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minHeight: 0,
          overflowY: 'auto',
          width: '100%',
          px: { xs: 2, md: 3 },
          pb: 4,
          pt: 2.5,
        }}
      >
        {selected && !selected.submittedByMe ? (
          <Box
            component="section"
            aria-label="Voice interview"
            sx={{
              mt: 3,
              p: { xs: 2.5, md: 3 },
              borderRadius: '12px',
              border: '1px solid ' + colors.borderSoft,
              bgcolor: colors.surface,
              boxShadow: shadows.card,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 300px' },
              gap: { xs: 2.5, md: 3 },
              alignItems: 'center',
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
                <Box
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '6px',
                    bgcolor: colors.spruceSoft,
                    color: colors.spruceDark,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MicIcon sx={{ fontSize: 16 }} />
                </Box>
                <MonoLabel color="primary.main" sx={{ fontSize: 10 }}>
                  Voice interview
                </MonoLabel>
              </Stack>
              <Typography
                component="h2"
                sx={{
                  fontFamily: fonts.display,
                  fontSize: { xs: 23, md: 27 },
                  fontWeight: 600,
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                  color: colors.ink,
                }}
              >
                Talk it through.
              </Typography>
              <Typography
                sx={{
                  mt: 1,
                  maxWidth: '58ch',
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  color: 'text.secondary',
                }}
              >
                Answer “{selected.title}” by voice — one question at a time, about five minutes.
                Every answer is confirmed before it is recorded, and you can type instead anytime.
              </Typography>
              <Stack
                direction="row"
                spacing={1.25}
                sx={{ mt: 2, alignItems: 'center', flexWrap: 'wrap', gap: 1.25 }}
              >
                <Button
                  type="button"
                  variant="contained"
                  startIcon={<MicIcon />}
                  onClick={openVoiceMode}
                  sx={{ minHeight: 44, px: 2.5, fontSize: 14 }}
                >
                  Answer by voice
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  onClick={() =>
                    document
                      .getElementById('sme-typed-sheet')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  sx={{ minHeight: 44 }}
                >
                  Type instead
                </Button>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  Private · no audio stored
                </Typography>
              </Stack>
            </Box>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: { xs: 1.5, md: 2 },
                borderRadius: '8px',
                border: '1px solid',
                borderColor: colors.borderSoft,
                bgcolor: colors.surfaceSubtle,
              }}
            >
              <VoiceSignal listening />
            </Box>
          </Box>
        ) : null}

        <Box
          sx={{
            mt: 3,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '320px minmax(0, 1fr)' },
            gap: 3,
            alignItems: 'start',
          }}
        >
          <Box sx={{ position: { lg: 'sticky' }, top: { lg: 88 }, minWidth: 0 }}>
            <Panel>
              <Box
                sx={{
                  px: 2.25,
                  py: 1.75,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                }}
              >
                <Typography
                  component="h2"
                  sx={{ fontSize: 15, fontWeight: 600, color: colors.ink }}
                >
                  Assignments
                </Typography>
                <MonoLabel sx={{ fontSize: 9.5 }}>{assessments.length} total</MonoLabel>
              </Box>

              <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  fullWidth
                  value={listFilter}
                  onChange={(_event, next: 'todo' | 'done' | null) => {
                    if (next) setListFilter(next)
                  }}
                  aria-label="Filter assignments"
                >
                  <ToggleButton value="todo" sx={{ textTransform: 'none' }}>
                    To do ({openCount})
                  </ToggleButton>
                  <ToggleButton value="done" sx={{ textTransform: 'none' }}>
                    Completed ({doneAssessments.length})
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>

              {isLoading ? (
                <Box sx={{ px: 2.25, py: 4 }}>
                  <MonoLabel>Loading assignments…</MonoLabel>
                </Box>
              ) : visibleAssessments.length === 0 ? (
                <Box sx={{ p: 2.25 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink }}>
                    {listFilter === 'todo'
                      ? 'Nothing open right now.'
                      : 'No completed interviews yet.'}
                  </Typography>
                  <Typography
                    sx={{ mt: 0.5, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                  >
                    {listFilter === 'todo'
                      ? 'New questionnaires will appear here when an FDE publishes them.'
                      : 'Submitted interviews appear here for your records.'}
                  </Typography>
                </Box>
              ) : (
                <Box>
                  {visibleAssessments.map((assessment) => {
                    const isSelected = assessment.id === selectedId
                    const done = assessment.submittedByMe
                    const number = assessments.findIndex((item) => item.id === assessment.id) + 1
                    return (
                      <Box
                        key={assessment.id}
                        component="button"
                        type="button"
                        disabled={done}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => selectAssessment(assessment.id)}
                        sx={{
                          all: 'unset',
                          boxSizing: 'border-box',
                          cursor: done ? 'default' : 'pointer',
                          display: 'grid',
                          gridTemplateColumns: '28px minmax(0, 1fr) auto',
                          gap: 1.25,
                          alignItems: 'center',
                          width: '100%',
                          px: 2.25,
                          py: 1.6,
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                          bgcolor: isSelected ? colors.spruceSoft : 'transparent',
                          boxShadow: isSelected ? 'inset 3px 0 0 ' + colors.spruce : 'none',
                          color: 'text.primary',
                          transition: 'background-color 120ms ease, box-shadow 120ms ease',
                          '&:hover': {
                            bgcolor: done
                              ? 'transparent'
                              : isSelected
                                ? colors.spruceSoft
                                : colors.surfaceTint,
                          },
                          '&:focus-visible': {
                            outline: '2px solid',
                            outlineColor: colors.spruceBright,
                            outlineOffset: -2,
                          },
                        }}
                      >
                        <Typography
                          sx={{
                            fontFamily: fonts.mono,
                            fontSize: 10.5,
                            color: isSelected ? colors.spruceDark : 'text.secondary',
                          }}
                        >
                          {pad(number)}
                        </Typography>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            sx={{
                              fontSize: 13.5,
                              fontWeight: isSelected ? 600 : 500,
                              lineHeight: 1.35,
                              color: isSelected ? colors.spruceDeep : colors.ink,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {assessment.title}
                          </Typography>
                          <Typography
                            sx={{
                              mt: 0.4,
                              fontSize: 11.5,
                              color: isSelected ? colors.spruceDark : 'text.secondary',
                            }}
                          >
                            {assessment.questionCount} questions · ~5 min
                          </Typography>
                        </Box>
                        <Stamp
                          label={done ? 'Completed' : isSelected ? 'Open' : 'To do'}
                          color={done ? 'success.main' : isSelected ? colors.spruce : undefined}
                          solid={isSelected}
                        />
                      </Box>
                    )
                  })}
                </Box>
              )}
              <Box sx={{ px: 2.25, py: 1.5, bgcolor: colors.surfaceSubtle }}>
                <Typography sx={{ fontSize: 11.5, lineHeight: 1.6, color: 'text.secondary' }}>
                  Each questionnaire can be answered once. Your answers are never shown with your
                  name.
                </Typography>
              </Box>
            </Panel>
          </Box>

          <Box sx={{ minWidth: 0 }}>
            {error ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            ) : null}

            <Panel ticks id="sme-typed-sheet" sx={{ scrollMarginTop: 96 }}>
              {!selected ? (
                receiptTitle ? (
                  <Box sx={{ p: { xs: 3, md: 4.5 } }}>
                    <Stack direction="row" spacing={1.75} sx={{ alignItems: 'center' }}>
                      <Box
                        sx={{
                          width: 46,
                          height: 46,
                          display: 'grid',
                          placeItems: 'center',
                          borderRadius: '50%',
                          bgcolor: colors.successSoft,
                          color: 'success.main',
                          flexShrink: 0,
                        }}
                      >
                        <CheckCircleIcon />
                      </Box>
                      <Box>
                        <MonoLabel color="success.main">Submission receipt</MonoLabel>
                        <Typography
                          component="h2"
                          sx={{
                            fontFamily: fonts.display,
                            fontSize: { xs: 22, md: 26 },
                            fontWeight: 600,
                            lineHeight: 1.2,
                            letterSpacing: '-0.02em',
                          }}
                        >
                          Response submitted.
                        </Typography>
                      </Box>
                    </Stack>
                    <Typography
                      sx={{
                        mt: 2.5,
                        color: 'text.secondary',
                        fontSize: 14,
                        lineHeight: 1.75,
                        maxWidth: '58ch',
                      }}
                    >
                      Thank you. Your answers to <strong>{receiptTitle}</strong> were recorded
                      privately. Nobody sees your individual responses, and this questionnaire
                      cannot be submitted again.
                    </Typography>
                    <Box sx={{ mt: 3, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                      <MonoLabel sx={{ fontSize: 9.5 }}>
                        Receipt · private, no individual answers exposed
                      </MonoLabel>
                    </Box>
                    <Button
                      variant="outlined"
                      sx={{ mt: 3 }}
                      onClick={() => {
                        setReceiptTitle('')
                        if (nextOpen) selectAssessment(nextOpen.id)
                      }}
                    >
                      {nextOpen ? 'Open next questionnaire' : 'Back to assignments'}
                    </Button>
                  </Box>
                ) : (
                  <EmptyState
                    code={isLoading ? 'Loading assignments…' : 'No questionnaire selected'}
                    title="Choose a questionnaire from the list to start."
                    traceSeed={4}
                  >
                    Rating questions use a 1 (strongly disagree) to 5 (strongly agree) scale. Answer
                    from your own day-to-day experience — you can also answer by voice.
                  </EmptyState>
                )
              ) : (
                <Box component="form" onSubmit={handleSubmit}>
                  <Box
                    sx={{
                      p: { xs: 2.5, md: 3 },
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={2}
                      sx={{
                        alignItems: { sm: 'flex-start' },
                        justifyContent: 'space-between',
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <MonoLabel color="primary.main">
                          Questionnaire {pad(selectedIndex + 1)} of {pad(assessments.length)}
                        </MonoLabel>
                        <Typography
                          component="h2"
                          sx={{
                            fontFamily: fonts.display,
                            fontSize: { xs: 22, md: 26 },
                            fontWeight: 600,
                            lineHeight: 1.2,
                            letterSpacing: '-0.02em',
                            mt: 0.75,
                            color: colors.ink,
                          }}
                        >
                          {selected.title}
                        </Typography>
                        <Typography
                          sx={{
                            mt: 1,
                            fontSize: 13.5,
                            lineHeight: 1.7,
                            color: 'text.secondary',
                            maxWidth: '70ch',
                          }}
                        >
                          {selected.description}
                        </Typography>
                      </Box>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ flexShrink: 0, alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                      >
                        <Button
                          type="button"
                          variant="outlined"
                          startIcon={<MicIcon />}
                          onClick={openVoiceMode}
                          sx={{ minHeight: 42 }}
                        >
                          Answer by voice
                        </Button>
                        {hasDraftProgress ? (
                          <Button
                            type="button"
                            variant="text"
                            color="warning"
                            onClick={() => void handleStartOver()}
                            disabled={isResetting}
                            sx={{ minHeight: 42 }}
                          >
                            {isResetting ? 'Resetting…' : 'Start over'}
                          </Button>
                        ) : null}
                      </Stack>
                    </Stack>

                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ mt: 2, alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                    >
                      <Stamp label={totalQuestions + ' questions'} />
                      <Stamp label="About 5 min" />
                      <Stamp label="Private · one submission" />
                    </Stack>

                    {draftNotice ? (
                      <Alert
                        severity={draftNotice.severity}
                        sx={{ mt: 2 }}
                        action={
                          <Button size="small" color="inherit" onClick={() => setDraftNotice(null)}>
                            Dismiss
                          </Button>
                        }
                      >
                        {draftNotice.text}
                      </Alert>
                    ) : null}

                    <Box sx={{ mt: 2.5 }}>
                      <Stack
                        direction="row"
                        sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 0.75 }}
                      >
                        <MonoLabel sx={{ fontSize: 10, color: 'primary.dark' }}>
                          {answeredCount} of {totalQuestions} answered
                        </MonoLabel>
                        <MonoLabel sx={{ fontSize: 10 }}>{progressPercent}%</MonoLabel>
                      </Stack>
                      <LinearProgress
                        variant="determinate"
                        value={progressPercent}
                        sx={{ height: 6, borderRadius: '3px' }}
                      />
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(' + Math.max(1, totalQuestions) + ', 1fr)',
                          gap: 0.5,
                          mt: 1,
                        }}
                      >
                        {selected.questions.map((question, index) => {
                          const answered = Boolean(answers[question.id])
                          const current = index === activeQuestionIndex
                          return (
                            <Box
                              key={question.id}
                              component="button"
                              type="button"
                              title={'Go to question ' + (index + 1)}
                              aria-label={'Go to question ' + (index + 1)}
                              aria-current={current ? 'true' : undefined}
                              onClick={() => setActiveQuestionIndex(index)}
                              sx={{
                                all: 'unset',
                                cursor: 'pointer',
                                height: 8,
                                borderRadius: '4px',
                                bgcolor: answered
                                  ? colors.spruce
                                  : current
                                    ? colors.spruceSoft
                                    : colors.borderSoft,
                                transition: 'background-color 120ms ease',
                                '&:hover': {
                                  bgcolor: answered ? colors.spruceDark : colors.spruceBright,
                                },
                                '&:focus-visible': {
                                  outline: '2px solid',
                                  outlineColor: colors.spruceBright,
                                  outlineOffset: 2,
                                },
                              }}
                            />
                          )
                        })}
                      </Box>
                    </Box>
                  </Box>

                  <Box
                    id="sme-about-you"
                    sx={{
                      p: { xs: 2.5, md: 3 },
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                      bgcolor: colors.surfaceSubtle,
                      scrollMarginTop: 96,
                    }}
                  >
                    <Typography
                      component="h3"
                      sx={{ fontSize: 14, fontWeight: 600, color: colors.ink }}
                    >
                      About you
                    </Typography>
                    <Typography
                      sx={{ mt: 0.35, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                    >
                      Saved with your answers so results can be grouped by experience. Never shown
                      with your name.
                    </Typography>
                    <Box
                      sx={{
                        mt: 2,
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                        gap: 2,
                      }}
                    >
                      <TextField
                        label="Years of experience in this field"
                        type="number"
                        slotProps={{ htmlInput: { min: 0, max: 60 } }}
                        value={yearsExperience}
                        onChange={(event) => setYearsExperience(event.target.value)}
                        required
                      />
                      <FormControl fullWidth>
                        <InputLabel id="ai-experience-label">Experience with AI tools</InputLabel>
                        <Select
                          labelId="ai-experience-label"
                          label="Experience with AI tools"
                          value={aiToolExperience}
                          onChange={(event) =>
                            setAiToolExperience(event.target.value as AiToolExperience)
                          }
                        >
                          <MenuItem value="none">Never used them</MenuItem>
                          <MenuItem value="basic">Tried them a little</MenuItem>
                          <MenuItem value="regular">Use them regularly</MenuItem>
                          <MenuItem value="advanced">Use AI tools deeply / often</MenuItem>
                        </Select>
                      </FormControl>
                    </Box>
                  </Box>

                  {currentQuestion ? (
                    <Box sx={{ p: { xs: 2.5, md: 3.5 } }}>
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={currentQuestion.id}
                          initial={{ opacity: 0 }}
                          animate={{
                            opacity: 1,
                            transition: { duration: MOTION_STANDARD_MS, ease: EASE_OUT },
                          }}
                          exit={{
                            opacity: 0,
                            transition: { duration: MOTION_FAST_MS, ease: EASE_OUT },
                          }}
                        >
                          <Stack
                            direction="row"
                            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
                          >
                            <MonoLabel color="primary.main">
                              Question {pad(activeQuestionIndex + 1)} of {pad(totalQuestions)}
                            </MonoLabel>
                            <Stamp
                              label={currentQuestion.type === 'mcq' ? 'Choose one' : 'Rate 1–5'}
                            />
                          </Stack>
                          <Typography
                            component="h3"
                            sx={{
                              fontFamily: fonts.display,
                              fontSize: { xs: 19, md: 23 },
                              fontWeight: 600,
                              lineHeight: 1.3,
                              letterSpacing: '-0.015em',
                              mt: 1,
                              maxWidth: '38ch',
                              color: colors.ink,
                            }}
                          >
                            {currentQuestion.text}
                          </Typography>
                          <Box sx={{ mt: 2.5 }}>{renderOptions()}</Box>

                          <TextField
                            label="Why? Add a recent example (optional)"
                            placeholder="One or two sentences in your own words. This helps the FDE understand your answer, without your name attached."
                            multiline
                            minRows={2}
                            fullWidth
                            sx={{ mt: 2.5 }}
                            slotProps={{ htmlInput: { maxLength: 1000 } }}
                            value={rationales[currentQuestion.id] ?? ''}
                            onChange={(event) =>
                              setRationales((current) => ({
                                ...current,
                                [currentQuestion.id]: event.target.value,
                              }))
                            }
                          />

                          <Box
                            sx={{
                              mt: 3,
                              pt: 2.5,
                              borderTop: '1px solid',
                              borderColor: 'divider',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1.5,
                              flexWrap: 'wrap',
                            }}
                          >
                            <Button
                              type="button"
                              variant="outlined"
                              startIcon={<ArrowBackIcon />}
                              disabled={activeQuestionIndex === 0}
                              onClick={() =>
                                setActiveQuestionIndex((index) => Math.max(0, index - 1))
                              }
                            >
                              Previous
                            </Button>
                            {activeQuestionIndex < totalQuestions - 1 ? (
                              <Button
                                type="button"
                                variant="contained"
                                endIcon={<ArrowForwardIcon />}
                                onClick={() =>
                                  setActiveQuestionIndex((index) =>
                                    Math.min(totalQuestions - 1, index + 1),
                                  )
                                }
                              >
                                Next
                              </Button>
                            ) : (
                              <MonoLabel
                                color={allAnswered ? 'success.main' : undefined}
                                sx={{ fontSize: 9.5 }}
                              >
                                {allAnswered
                                  ? 'All questions answered — submit below'
                                  : 'Last question'}
                              </MonoLabel>
                            )}
                          </Box>
                        </motion.div>
                      </AnimatePresence>
                    </Box>
                  ) : null}

                  <Box
                    sx={{
                      px: { xs: 2.5, md: 3.5 },
                      py: 2.5,
                      borderTop: '1px solid',
                      borderColor: 'divider',
                      bgcolor: allAnswered ? colors.successSoft : colors.surfaceSubtle,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box sx={{ maxWidth: '58ch' }}>
                      <MonoLabel color={allAnswered ? 'success.main' : undefined}>
                        {allAnswered ? 'Ready to submit' : 'Submit'}
                      </MonoLabel>
                      <Typography
                        sx={{
                          mt: 0.35,
                          fontSize: 12.5,
                          lineHeight: 1.6,
                          color: 'text.secondary',
                        }}
                      >
                        {allAnswered
                          ? 'All questions answered. Your responses are final once submitted.'
                          : 'Answer all ' +
                            totalQuestions +
                            ' questions to submit. ' +
                            (totalQuestions - answeredCount) +
                            ' still open.'}
                      </Typography>
                    </Box>
                    <Button
                      type="submit"
                      variant="contained"
                      startIcon={<SendIcon />}
                      disabled={!allAnswered || isSubmitting}
                    >
                      {isSubmitting ? 'Submitting…' : 'Submit responses'}
                    </Button>
                  </Box>
                </Box>
              )}
            </Panel>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
