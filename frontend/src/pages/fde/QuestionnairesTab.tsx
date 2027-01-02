import AddIcon from '@mui/icons-material/Add'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { EmptyState, MonoLabel, Panel, Stamp } from '../../components/ui'
import { deriveSignalBrief, verdictLabel } from '../../lib/analysis'
import {
  archiveAssessment,
  createAssessmentCheckpoint,
  fetchArchivedAssessments,
  fetchAssessmentVersions,
  generateAiOverview,
  moveAssessmentProject,
  restoreAssessment,
  restoreAssessmentVersion,
  updateAssessmentAudience,
  updateAssessmentStatus,
} from '../../lib/api'
import {
  audienceSummary,
  emptyAudience,
  isEmptyAudience,
  normalizeAudience,
} from '../../lib/profileOptions'
import type { SignalVerdict } from '../../lib/analysis'
import { colors, fonts } from '../../theme'
import type {
  AiResponseOverview,
  Assessment,
  AssessmentSummary,
  AssessmentVersion,
  AudienceRule,
  Project,
  PublicUser,
} from '../../types'
import { AudiencePicker } from './AudiencePicker'
import { SignalBrief } from './SignalBrief'

type SegmentView = 'overall' | 'experience' | 'ai' | 'domain' | 'function' | 'region'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function statementSpread(distribution: { label: string; count: number }[]): {
  sigma: number
  iqr: number
} | null {
  const values = distribution.flatMap((entry) =>
    Array.from({ length: entry.count }, () => Number(entry.label)),
  )
  if (values.length === 0) return null
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / values.length
  const sorted = [...values].sort((a, b) => a - b)
  const quantile = (q: number) => {
    const pos = (sorted.length - 1) * q
    const base = Math.floor(pos)
    const rest = pos - base
    return sorted[base + 1] !== undefined
      ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
      : sorted[base]
  }
  return {
    sigma: Math.sqrt(variance),
    iqr: quantile(0.75) - quantile(0.25),
  }
}

export function QuestionnairesTab({
  assessments,
  summary,
  isLoading,
  error,
  onSelect,
  onNew,
  users,
  projects,
  onReload,
}: {
  assessments: Assessment[]
  summary: AssessmentSummary | null
  isLoading: boolean
  error: string
  onSelect: (id: string) => void
  onNew: () => void
  users: PublicUser[]
  projects: Project[]
  onReload: (id?: string | null) => Promise<void>
}) {
  const [segmentView, setSegmentView] = useState<SegmentView>('overall')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [activeTab, setActiveTab] = useState<'overview' | 'questions' | 'bias' | 'evidence'>(
    'overview',
  )
  const [expandedQuestions, setExpandedQuestions] = useState<string[]>([])
  const [aiOverview, setAiOverview] = useState<AiResponseOverview | null>(null)
  const [aiOverviewError, setAiOverviewError] = useState('')
  const [isGeneratingOverview, setIsGeneratingOverview] = useState(false)
  const [overviewAttemptKey, setOverviewAttemptKey] = useState('')

  useEffect(() => {
    setAiOverview(summary?.aiOverview ?? null)
    setAiOverviewError('')
    setExpandedQuestions([])
    setActiveTab('overview')
  }, [summary?.assessment.id, summary?.aiOverview])

  async function handleGenerateOverview() {
    if (!summary) return
    setIsGeneratingOverview(true)
    setAiOverviewError('')
    try {
      const result = await generateAiOverview(summary.assessment.id)
      setAiOverview(result)
    } catch (overviewError) {
      setAiOverviewError(
        overviewError instanceof Error ? overviewError.message : 'Could not generate AI overview',
      )
    } finally {
      setIsGeneratingOverview(false)
    }
  }

  // Auto-generate the AI overview when a questionnaire opens without a fresh cached overview.
  useEffect(() => {
    if (!summary || summary.totalSubmissions === 0) return
    const stored = summary.aiOverview
    if (stored && stored.submissionCount === summary.totalSubmissions) return
    const key = summary.assessment.id + ':' + summary.totalSubmissions
    if (overviewAttemptKey === key) return
    setOverviewAttemptKey(key)
    setIsGeneratingOverview(true)
    setAiOverviewError('')
    generateAiOverview(summary.assessment.id)
      .then((result) => setAiOverview(result))
      .catch((overviewError) => {
        setAiOverviewError(
          overviewError instanceof Error ? overviewError.message : 'Could not generate AI overview',
        )
      })
      .finally(() => setIsGeneratingOverview(false))
    // Only react to the selected questionnaire/response count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary?.assessment.id, summary?.totalSubmissions, summary?.aiOverview])

  function toggleQuestionExpanded(id: string) {
    setExpandedQuestions((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const [historyOpen, setHistoryOpen] = useState(false)
  const [versions, setVersions] = useState<AssessmentVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [versionsError, setVersionsError] = useState('')
  const [busyAction, setBusyAction] = useState('')

  const [audienceOpen, setAudienceOpen] = useState(false)
  const [audienceDraft, setAudienceDraft] = useState<AudienceRule>(() => emptyAudience())

  const [moveOpen, setMoveOpen] = useState(false)
  const [moveProjectId, setMoveProjectId] = useState('')

  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archivedView, setArchivedView] = useState(false)
  const [archived, setArchived] = useState<Assessment[]>([])
  const [archivedLoading, setArchivedLoading] = useState(false)
  const [archivedError, setArchivedError] = useState('')

  async function loadVersions(id: string) {
    setVersionsLoading(true)
    setVersionsError('')
    try {
      setVersions(await fetchAssessmentVersions(id))
    } catch (loadError) {
      setVersionsError(loadError instanceof Error ? loadError.message : 'Could not load history')
    } finally {
      setVersionsLoading(false)
    }
  }

  async function openHistory() {
    if (!summary) return
    setHistoryOpen(true)
    setNotice('')
    await loadVersions(summary.assessment.id)
  }

  async function handleSaveCheckpoint() {
    if (!summary) return
    setBusyAction('checkpoint')
    setVersionsError('')
    try {
      await createAssessmentCheckpoint(summary.assessment.id, 'Manual checkpoint')
      await loadVersions(summary.assessment.id)
      setNotice('Checkpoint saved.')
    } catch (saveError) {
      setVersionsError(saveError instanceof Error ? saveError.message : 'Could not save checkpoint')
    } finally {
      setBusyAction('')
    }
  }

  async function handleRestoreVersion(version: AssessmentVersion) {
    if (!summary) return
    setBusyAction('restore-' + version.id)
    setVersionsError('')
    try {
      await restoreAssessmentVersion(summary.assessment.id, version.id)
      await loadVersions(summary.assessment.id)
      await onReload(summary.assessment.id)
      setNotice('Restored version v' + version.versionNumber + ' (' + version.label + ').')
    } catch (restoreError) {
      setVersionsError(
        restoreError instanceof Error ? restoreError.message : 'Could not restore version',
      )
    } finally {
      setBusyAction('')
    }
  }

  function openAudienceDialog() {
    if (!summary) return
    setAudienceDraft(
      summary.assessment.audience
        ? { ...emptyAudience(), ...summary.assessment.audience }
        : emptyAudience(),
    )
    setActionError('')
    setAudienceOpen(true)
  }

  async function handleSaveAudience() {
    if (!summary) return
    setBusyAction('audience')
    setActionError('')
    try {
      await updateAssessmentAudience(summary.assessment.id, normalizeAudience(audienceDraft))
      await onReload(summary.assessment.id)
      setAudienceOpen(false)
      setNotice('Audience updated — a checkpoint of the previous version was saved.')
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : 'Could not update audience')
    } finally {
      setBusyAction('')
    }
  }

  function openMoveDialog() {
    if (!summary) return
    setMoveProjectId(summary.assessment.projectId ?? '')
    setActionError('')
    setMoveOpen(true)
  }

  async function handleMoveProject() {
    if (!summary || !moveProjectId) return
    setBusyAction('move')
    setActionError('')
    try {
      await moveAssessmentProject(summary.assessment.id, moveProjectId)
      await onReload(summary.assessment.id)
      setMoveOpen(false)
      setNotice('Questionnaire moved to the new project.')
    } catch (moveError) {
      setActionError(moveError instanceof Error ? moveError.message : 'Could not move project')
    } finally {
      setBusyAction('')
    }
  }

  async function handleToggleStatus() {
    if (!summary) return
    const nextStatus = summary.assessment.status === 'published' ? 'draft' : 'published'
    setBusyAction('status')
    setActionError('')
    try {
      await updateAssessmentStatus(summary.assessment.id, nextStatus)
      await onReload(summary.assessment.id)
      setNotice(
        nextStatus === 'draft'
          ? 'Reverted to draft — SMEs can no longer see it. Existing responses are kept.'
          : 'Published — matching SMEs can see it again.',
      )
    } catch (statusError) {
      setActionError(statusError instanceof Error ? statusError.message : 'Could not change status')
    } finally {
      setBusyAction('')
    }
  }

  async function handleArchive() {
    if (!summary) return
    setBusyAction('archive')
    setActionError('')
    try {
      await archiveAssessment(summary.assessment.id)
      setArchiveOpen(false)
      await onReload(null)
      setNotice('Archived — restorable from Archived for 30 days.')
    } catch (archiveError) {
      setActionError(archiveError instanceof Error ? archiveError.message : 'Could not archive')
    } finally {
      setBusyAction('')
    }
  }

  async function loadArchived() {
    setArchivedLoading(true)
    setArchivedError('')
    try {
      setArchived(await fetchArchivedAssessments())
    } catch (loadError) {
      setArchivedError(
        loadError instanceof Error ? loadError.message : 'Could not load archived questionnaires',
      )
    } finally {
      setArchivedLoading(false)
    }
  }

  async function toggleArchivedView() {
    const next = !archivedView
    setArchivedView(next)
    if (next) await loadArchived()
  }

  async function handleRestoreArchived(item: Assessment) {
    setBusyAction('restore-archive-' + item.id)
    setArchivedError('')
    try {
      await restoreAssessment(item.id)
      await loadArchived()
      await onReload()
      setNotice('Restored "' + item.title + '" from the archive.')
    } catch (restoreError) {
      setArchivedError(
        restoreError instanceof Error ? restoreError.message : 'Could not restore questionnaire',
      )
    } finally {
      setBusyAction('')
    }
  }
  const brief = useMemo(() => (summary ? deriveSignalBrief(summary) : null), [summary])

  const verdictColors: Record<SignalVerdict, string> = {
    aligned: colors.success,
    leaning: colors.lime,
    'fault-line': colors.brand,
  }

  const publishedCount = assessments.filter(
    (assessment) => assessment.status === 'published',
  ).length
  const totalSubmissions = assessments.reduce(
    (sum, assessment) => sum + assessment.submissionCount,
    0,
  )
  const stats = [
    {
      label: 'Questionnaires',
      value: String(assessments.length),
      note: 'Created in total',
    },
    {
      label: 'Published',
      value: String(publishedCount),
      note: 'Visible to SMEs',
    },
    {
      label: 'Responses',
      value: String(totalSubmissions),
      note: 'Across all questionnaires',
    },
    {
      label: 'Fault lines in open report',
      value: brief && summary && summary.totalSubmissions > 0 ? String(brief.faultLineCount) : '—',
      note: summary ? summary.assessment.title : 'No questionnaire selected',
    },
  ]

  const coverage = summary
    ? (() => {
        const rows = summary.submissionsByExperience
        const countBy = (pick: (row: (typeof rows)[number]) => string | null | undefined) => {
          const counts = new Map<string, number>()
          for (const row of rows) {
            const key = pick(row) || 'Not set'
            counts.set(key, (counts.get(key) ?? 0) + 1)
          }
          return [...counts.entries()].map(([label, count]) => ({ label, count }))
        }
        const yearsBand = (years: number) =>
          years <= 4 ? '0–4 yrs' : years <= 9 ? '5–9 yrs' : '10+ yrs'
        const voice = summary.voiceSessionsCount ?? 0
        const last = rows.reduce(
          (latest, row) => (row.submittedAt > latest ? row.submittedAt : latest),
          '',
        )
        return {
          years: countBy((row) => yearsBand(row.yearsExperience)),
          domains: countBy((row) => row.domain),
          regions: countBy((row) => row.region),
          voice,
          typed: Math.max(0, summary.totalSubmissions - voice),
          lastSubmittedAt: last,
        }
      })()
    : null

  return (
    <Box>
      {/* Portfolio KPI strip */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' },
          borderTop: '1px solid ' + colors.ink,
          borderBottom: '1px solid ' + colors.border,
          flexShrink: 0,
        }}
      >
        {stats.map((stat, index) => (
          <Box
            key={stat.label}
            sx={{
              px: { xs: 1.5, md: 2.5 },
              py: { xs: 1.25, md: 1.5 },
              borderLeft: {
                xs: index % 2 === 0 ? 'none' : '1px solid ' + colors.borderSoft,
                lg: index === 0 ? 'none' : '1px solid ' + colors.borderSoft,
              },
              borderTop: { xs: index >= 2 ? '1px solid ' + colors.borderSoft : 'none', lg: 'none' },
            }}
          >
            <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>{stat.label}</MonoLabel>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mt: 0.4 }}>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontSize: { xs: 26, md: 32 },
                  fontWeight: 400,
                  lineHeight: 1,
                  color: colors.ink,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </Typography>
              <Typography noWrap title={stat.note} sx={{ fontSize: 11, color: 'text.secondary' }}>
                {stat.note}
              </Typography>
            </Stack>
          </Box>
        ))}
      </Box>

      {error ? (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      ) : null}

      {/* Selector + actions row */}
      <Box
        sx={{
          mt: 2.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          flexWrap: 'wrap',
          rowGap: 1,
        }}
      >
        <TextField
          select
          size="small"
          label="Questionnaire"
          value={summary?.assessment.id ?? ''}
          onChange={(event) => onSelect(event.target.value)}
          sx={{ minWidth: 300, maxWidth: { md: 560 }, flexGrow: { md: 1 } }}
          slotProps={{ select: { displayEmpty: true } }}
        >
          {assessments.length === 0 ? (
            <MenuItem value="" disabled>
              No questionnaires in this view
            </MenuItem>
          ) : null}
          {assessments.map((assessment) => (
            <MenuItem key={assessment.id} value={assessment.id}>
              {assessment.title} · {assessment.projectName ?? 'Unassigned'} (
              {assessment.submissionCount})
            </MenuItem>
          ))}
        </TextField>
        <Button
          size="small"
          variant="outlined"
          onClick={() => void toggleArchivedView()}
          sx={{ minHeight: 36 }}
        >
          Archived
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon sx={{ fontSize: 16 }} />}
          onClick={onNew}
          sx={{ minHeight: 36 }}
        >
          New questionnaire
        </Button>
        {summary ? (
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, ml: { md: 'auto' } }}
          >
            <Button size="small" variant="outlined" onClick={() => void openHistory()}>
              History
            </Button>
            <Button size="small" variant="outlined" onClick={openAudienceDialog}>
              Edit audience
            </Button>
            <Button
              size="small"
              variant="outlined"
              onClick={openMoveDialog}
              disabled={summary.totalSubmissions > 0}
              title={
                summary.totalSubmissions > 0
                  ? 'Cannot move after SME responses exist — archive and recreate instead'
                  : 'Move to another project'
              }
            >
              Move project
            </Button>
            <Button
              size="small"
              variant="outlined"
              disabled={busyAction === 'status'}
              onClick={() => void handleToggleStatus()}
            >
              {summary.assessment.status === 'published' ? 'Revert to draft' : 'Publish'}
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="error"
              onClick={() => setArchiveOpen(true)}
            >
              Archive
            </Button>
          </Stack>
        ) : null}
      </Box>

      {notice ? (
        <Alert severity="success" sx={{ mt: 1.5 }}>
          {notice}
        </Alert>
      ) : null}
      {actionError ? (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {actionError}
        </Alert>
      ) : null}

      {!summary ? (
        isLoading ? (
          <Box sx={{ mt: 3 }}>
            <Panel>
              <Box sx={{ p: 3 }}>
                <MonoLabel>Loading questionnaires…</MonoLabel>
              </Box>
            </Panel>
          </Box>
        ) : assessments.length === 0 ? (
          <Box sx={{ mt: 3 }}>
            <Panel>
              <EmptyState
                code="No questionnaires"
                title="No questionnaires in this view."
                traceSeed={7}
              >
                <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
                  Create one from scratch or draft it from an ADO story or an additional file.
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={onNew}
                  sx={{ mt: 1.5 }}
                >
                  New questionnaire
                </Button>
              </EmptyState>
            </Panel>
          </Box>
        ) : (
          <Box
            sx={{
              mt: 3,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: 2,
            }}
          >
            {assessments.map((assessment) => (
              <Box
                key={assessment.id}
                component="button"
                type="button"
                onClick={() => onSelect(assessment.id)}
                sx={{
                  all: 'unset',
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                  border: '1px solid ' + colors.border,
                  borderLeft: '3px solid ' + colors.spruce,
                  bgcolor: colors.surface,
                  p: 2.25,
                  display: 'block',
                  transition: 'background-color 140ms ease',
                  '&:hover': { bgcolor: colors.surfaceTint },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: colors.brand,
                    outlineOffset: 2,
                  },
                }}
              >
                <Stack
                  direction="row"
                  sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <MonoLabel sx={{ fontSize: 8.5 }}>
                      {assessment.projectName ?? 'Unassigned'}
                    </MonoLabel>
                    <Typography
                      sx={{
                        mt: 0.4,
                        fontFamily: fonts.display,
                        fontSize: 19,
                        fontWeight: 600,
                        lineHeight: 1.25,
                        color: colors.ink,
                      }}
                    >
                      {assessment.title}
                    </Typography>
                  </Box>
                  <Stamp
                    label={assessment.status === 'published' ? 'Published' : 'Draft'}
                    color={assessment.status === 'published' ? 'success.main' : 'text.secondary'}
                  />
                </Stack>
                <Typography
                  sx={{
                    mt: 1,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: 'text.secondary',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {assessment.description}
                </Typography>
                <MonoLabel sx={{ display: 'block', mt: 1.25, fontSize: 8.5 }}>
                  {assessment.questionCount} questions · {assessment.submissionCount} responses
                </MonoLabel>
              </Box>
            ))}
          </Box>
        )
      ) : (
        <>
          {/* Selected questionnaire header */}
          <Box
            sx={{
              mt: 3,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 2,
              flexWrap: 'wrap',
              rowGap: 1,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
              >
                <Stamp
                  label={summary.assessment.status === 'published' ? 'Published' : 'Draft'}
                  color={
                    summary.assessment.status === 'published' ? 'success.main' : 'text.secondary'
                  }
                />
                {summary.assessment.projectName ? (
                  <Stamp
                    label={'Project · ' + summary.assessment.projectName}
                    color="primary.main"
                  />
                ) : (
                  <Stamp label="Unassigned" color="text.secondary" />
                )}
                {!isEmptyAudience(summary.assessment.audience) ? (
                  <Stamp
                    label={'Audience · ' + audienceSummary(summary.assessment.audience)}
                    color="primary.main"
                  />
                ) : null}
              </Stack>
              <Typography
                component="h2"
                sx={{
                  mt: 0.75,
                  fontFamily: fonts.display,
                  fontSize: { xs: 22, md: 27 },
                  fontWeight: 600,
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                  color: colors.ink,
                }}
              >
                {summary.assessment.title}
              </Typography>
              <Typography
                sx={{
                  mt: 0.5,
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: 'text.secondary',
                  maxWidth: '80ch',
                }}
              >
                {summary.assessment.description}
              </Typography>
            </Box>
          </Box>

          {/* Selected questionnaire KPI strip: consensus, coverage, meta */}
          <Box
            sx={{
              mt: 2,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
              border: '1px solid ' + colors.border,
              bgcolor: colors.surfaceSubtle,
            }}
          >
            <Box sx={{ p: 2, borderRight: { md: '1px solid ' + colors.borderSoft } }}>
              <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>
                Responses &amp; consensus
              </MonoLabel>
              <Stack direction="row" spacing={2.5} sx={{ mt: 1, alignItems: 'flex-end' }}>
                <Box>
                  <Typography
                    sx={{
                      fontFamily: fonts.display,
                      fontSize: 34,
                      fontWeight: 400,
                      lineHeight: 1,
                      color: colors.ink,
                    }}
                  >
                    {summary.totalSubmissions}
                  </Typography>
                  <MonoLabel sx={{ fontSize: 8 }}>Responses</MonoLabel>
                </Box>
                {(
                  [
                    ['Aligned', brief?.alignedCount ?? 0, colors.success],
                    ['Leaning', brief?.leaningCount ?? 0, colors.lime],
                    ['Fault lines', brief?.faultLineCount ?? 0, colors.brand],
                  ] as [string, number, string][]
                ).map(([label, count, color]) => (
                  <Box key={label}>
                    <Typography
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: 24,
                        fontWeight: 500,
                        lineHeight: 1,
                        color,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {count}
                    </Typography>
                    <MonoLabel sx={{ fontSize: 8 }}>{label}</MonoLabel>
                  </Box>
                ))}
              </Stack>
            </Box>
            <Box
              sx={{
                p: 2,
                borderRight: { md: '1px solid ' + colors.borderSoft },
                borderTop: { xs: '1px solid ' + colors.borderSoft, md: 'none' },
              }}
            >
              <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>
                Coverage &amp; segment mix
              </MonoLabel>
              {coverage ? (
                <Box sx={{ mt: 1 }}>
                  <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 600, color: colors.ink }}>
                      Typed: {coverage.typed}
                    </Typography>
                    <Typography sx={{ fontSize: 12, fontWeight: 600, color: colors.ink }}>
                      Voice: {coverage.voice}
                    </Typography>
                  </Stack>
                  <Stack spacing={0.35} sx={{ mt: 0.75 }}>
                    {(
                      [
                        ['Years', coverage.years],
                        ['Domain', coverage.domains],
                        ['Region', coverage.regions],
                      ] as [string, { label: string; count: number }[]][]
                    ).map(([label, items]) => (
                      <Typography
                        key={String(label)}
                        noWrap
                        title={items.map((item) => item.label + ': ' + item.count).join(' · ')}
                        sx={{ fontSize: 11, color: 'text.secondary' }}
                      >
                        <strong style={{ color: colors.ink }}>{label}:</strong>{' '}
                        {items.map((item) => item.label + ' (' + item.count + ')').join(' · ') ||
                          '—'}
                      </Typography>
                    ))}
                  </Stack>
                </Box>
              ) : null}
            </Box>
            <Box
              sx={{
                p: 2,
                borderTop: { xs: '1px solid ' + colors.borderSoft, md: 'none' },
              }}
            >
              <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>
                Questionnaire meta
              </MonoLabel>
              <Stack spacing={0.5} sx={{ mt: 1 }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  <strong style={{ color: colors.ink }}>Questions:</strong>{' '}
                  {summary.questions.length}
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  <strong style={{ color: colors.ink }}>Project:</strong>{' '}
                  {summary.assessment.projectName ?? 'Unassigned'}
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  <strong style={{ color: colors.ink }}>Status:</strong> {summary.assessment.status}
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  <strong style={{ color: colors.ink }}>Last response:</strong>{' '}
                  {coverage?.lastSubmittedAt
                    ? new Date(coverage.lastSubmittedAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'}
                </Typography>
              </Stack>
            </Box>
          </Box>

          {/* Report tabs */}
          <Box sx={{ mt: 2, borderBottom: '1px solid ' + colors.borderSoft }}>
            <Tabs
              value={activeTab}
              onChange={(_event, value: typeof activeTab) => setActiveTab(value)}
              aria-label="Report sections"
              sx={{
                minHeight: 0,
                '& .MuiTabs-indicator': { backgroundColor: colors.brand, height: 2 },
                '& .MuiTab-root': {
                  minHeight: 40,
                  minWidth: 0,
                  px: 2,
                  fontFamily: fonts.mono,
                  fontSize: 10.5,
                  fontWeight: 500,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: colors.slate,
                  '&.Mui-selected': { color: colors.ink },
                },
              }}
            >
              <Tab value="overview" label="Overview" />
              <Tab value="questions" label={'Questions (' + summary.questions.length + ')'} />
              <Tab value="bias" label="Bias & AI" />
              <Tab value="evidence" label="Evidence" />
            </Tabs>
          </Box>

          {activeTab === 'overview' ? (
            <Box
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1.15fr) minmax(0, 0.85fr)' },
                gap: 3,
                alignItems: 'start',
              }}
            >
              {/* Unified AI read-out card */}
              <Box
                sx={{
                  border: '1px solid ' + colors.ink,
                  borderLeft: '3px solid ' + colors.brand,
                  bgcolor: colors.surface,
                  p: { xs: 2, md: 2.5 },
                }}
              >
                <Stack
                  direction="row"
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                    flexWrap: 'wrap',
                  }}
                >
                  <Box>
                    <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.brand }}>
                      AI read-out
                    </MonoLabel>
                    <Typography sx={{ mt: 0.3, fontSize: 12, color: 'text.secondary' }}>
                      Unified synthesis of SME responses — consensus, fault lines, caveats and next
                      probes.
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={isGeneratingOverview || summary.totalSubmissions === 0}
                    onClick={() => void handleGenerateOverview()}
                  >
                    {isGeneratingOverview
                      ? 'Analysing…'
                      : aiOverview
                        ? 'Regenerate overview'
                        : 'Generate AI overview'}
                  </Button>
                </Stack>

                {aiOverview && aiOverview.submissionCount !== summary.totalSubmissions ? (
                  <Alert severity="info" sx={{ mt: 1.5 }}>
                    New responses arrived since this overview was generated — regenerate to refresh
                    it.
                  </Alert>
                ) : null}

                {aiOverviewError && !aiOverview ? (
                  <Alert severity="warning" sx={{ mt: 1.5 }}>
                    AI overview unavailable — {aiOverviewError}. Showing the deterministic Signal
                    Brief fallback instead.
                  </Alert>
                ) : null}

                {isGeneratingOverview && !aiOverview ? (
                  <Box sx={{ mt: 2 }}>
                    <MonoLabel>Generating AI overview…</MonoLabel>
                  </Box>
                ) : null}

                {aiOverview ? (
                  <Box sx={{ mt: 2 }}>
                    <Typography
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: { xs: 19, md: 22 },
                        fontWeight: 600,
                        lineHeight: 1.3,
                        color: colors.ink,
                      }}
                    >
                      {aiOverview.headline}
                    </Typography>
                    <Typography
                      sx={{ mt: 1, fontSize: 13.5, lineHeight: 1.65, color: 'text.secondary' }}
                    >
                      {aiOverview.executiveSummary}
                    </Typography>

                    {aiOverview.consensus.length > 0 || aiOverview.faultLines.length > 0 ? (
                      <Box
                        sx={{
                          mt: 2,
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                          gap: 1.5,
                        }}
                      >
                        <Box
                          sx={{
                            border: '1px solid ' + colors.borderSoft,
                            bgcolor: colors.successSoft,
                            p: 1.5,
                          }}
                        >
                          <MonoLabel sx={{ fontSize: 8.5, color: colors.success }}>
                            Consensus
                          </MonoLabel>
                          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2 }}>
                            {aiOverview.consensus.map((item, index) => (
                              <Typography
                                component="li"
                                key={index}
                                sx={{ fontSize: 12.5, lineHeight: 1.55, color: colors.ink }}
                              >
                                {item}
                              </Typography>
                            ))}
                          </Box>
                        </Box>
                        <Box
                          sx={{
                            border: '1px solid ' + colors.borderSoft,
                            bgcolor: colors.brandSoft,
                            p: 1.5,
                          }}
                        >
                          <MonoLabel sx={{ fontSize: 8.5, color: colors.brand }}>
                            Fault lines
                          </MonoLabel>
                          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2 }}>
                            {aiOverview.faultLines.map((item, index) => (
                              <Typography
                                component="li"
                                key={index}
                                sx={{ fontSize: 12.5, lineHeight: 1.55, color: colors.ink }}
                              >
                                {item}
                              </Typography>
                            ))}
                          </Box>
                        </Box>
                      </Box>
                    ) : null}

                    {aiOverview.segmentInsights.length > 0 ? (
                      <Box sx={{ mt: 2 }}>
                        <MonoLabel sx={{ fontSize: 9 }}>Segment insights</MonoLabel>
                        <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.25 }}>
                          {aiOverview.segmentInsights.map((item, index) => (
                            <Typography
                              component="li"
                              key={index}
                              sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                            >
                              {item}
                            </Typography>
                          ))}
                        </Box>
                      </Box>
                    ) : null}

                    {aiOverview.biasCaveats.length > 0 ? (
                      <Box sx={{ mt: 2 }}>
                        <MonoLabel sx={{ fontSize: 9, color: colors.warning }}>
                          Bias &amp; confidence caveats
                        </MonoLabel>
                        <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.25 }}>
                          {aiOverview.biasCaveats.map((item, index) => (
                            <Typography
                              component="li"
                              key={index}
                              sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                            >
                              {item}
                            </Typography>
                          ))}
                        </Box>
                      </Box>
                    ) : null}

                    {aiOverview.nextProbes.length > 0 ? (
                      <Box sx={{ mt: 2 }}>
                        <MonoLabel sx={{ fontSize: 9, color: colors.brand }}>Next probes</MonoLabel>
                        <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                          {aiOverview.nextProbes.map((item, index) => (
                            <Box
                              key={index}
                              sx={{
                                borderLeft: '2px solid ' + colors.brand,
                                pl: 1.25,
                                py: 0.25,
                                fontSize: 12.5,
                                lineHeight: 1.55,
                                color: colors.ink,
                              }}
                            >
                              {item}
                            </Box>
                          ))}
                        </Stack>
                      </Box>
                    ) : null}

                    {aiOverview.evidenceQuotes.length > 0 ? (
                      <Box sx={{ mt: 2 }}>
                        <MonoLabel sx={{ fontSize: 9 }}>Key SME evidence</MonoLabel>
                        <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                          {aiOverview.evidenceQuotes.map((quote, index) => (
                            <Typography
                              key={index}
                              sx={{
                                fontSize: 12.5,
                                lineHeight: 1.6,
                                color: 'text.secondary',
                                borderLeft: '2px solid ' + colors.border,
                                pl: 1.25,
                              }}
                            >
                              “{quote}”
                            </Typography>
                          ))}
                        </Stack>
                      </Box>
                    ) : null}

                    <MonoLabel sx={{ display: 'block', mt: 2, fontSize: 8.5 }}>
                      {aiOverview.model} · {new Date(aiOverview.generatedAt).toLocaleString()} ·{' '}
                      {aiOverview.submissionCount} response
                      {aiOverview.submissionCount === 1 ? '' : 's'}
                    </MonoLabel>
                  </Box>
                ) : !isGeneratingOverview ? (
                  <Box sx={{ mt: 2 }}>
                    <Typography
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: 18,
                        fontWeight: 600,
                        lineHeight: 1.35,
                        color: colors.ink,
                      }}
                    >
                      {brief?.headline ?? 'No responses yet.'}
                    </Typography>
                    <Typography
                      sx={{ mt: 0.75, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                    >
                      {aiOverviewError
                        ? 'The deterministic Signal Brief below still shows verdicts, gaps and probes.'
                        : 'Generate an AI overview once responses are available, or read the deterministic Signal Brief alongside.'}
                    </Typography>
                  </Box>
                ) : null}
              </Box>

              {/* Deterministic Signal Brief supporting detail */}
              <SignalBrief summary={summary} />
            </Box>
          ) : null}

          {activeTab === 'questions' ? (
            <Box sx={{ mt: 2.5 }}>
              <Stack
                direction="row"
                spacing={2}
                sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, mb: 2 }}
              >
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={segmentView}
                  onChange={(_event, nextView: SegmentView | null) => {
                    if (nextView) setSegmentView(nextView)
                  }}
                  aria-label="Group answers by"
                >
                  <ToggleButton value="overall">Everyone</ToggleButton>
                  <ToggleButton value="experience">Experience</ToggleButton>
                  <ToggleButton value="ai">AI familiarity</ToggleButton>
                  <ToggleButton value="domain">Domain</ToggleButton>
                  <ToggleButton value="function">Function</ToggleButton>
                  <ToggleButton value="region">Region</ToggleButton>
                </ToggleButtonGroup>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  Click a card to expand segments, rationales and voice perspectives. Groups are
                  compared side by side; no combined score is calculated.
                </Typography>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
                  gap: 2,
                  alignItems: 'start',
                }}
              >
                {summary.questions.map((item, questionIndex) => {
                  const expanded = expandedQuestions.includes(item.question.id)
                  const insight = brief?.insights[questionIndex]
                  const maxCount = Math.max(1, ...item.distribution.map((entry) => entry.count))
                  const segments =
                    segmentView === 'experience'
                      ? item.segments.byExperience
                      : segmentView === 'ai'
                        ? item.segments.byAiExperience
                        : segmentView === 'domain'
                          ? item.segments.byDomain
                          : segmentView === 'function'
                            ? item.segments.byFunction
                            : segmentView === 'region'
                              ? item.segments.byRegion
                              : []
                  const spread =
                    item.question.type === 'statement' ? statementSpread(item.distribution) : null
                  return (
                    <Box
                      key={item.question.id}
                      sx={{
                        border: '1px solid ' + colors.border,
                        borderTop:
                          '2px solid ' + (insight ? verdictColors[insight.verdict] : colors.border),
                        bgcolor: colors.surface,
                        p: 2,
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                      >
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                        >
                          <MonoLabel sx={{ fontSize: 8.5 }}>
                            Q{pad(questionIndex + 1)} ·{' '}
                            {item.question.type === 'mcq' ? 'Multiple choice' : 'Rating 1–5'}
                          </MonoLabel>
                          {insight && item.total > 0 ? (
                            <Stamp
                              label={verdictLabel(insight.verdict)}
                              color={verdictColors[insight.verdict]}
                            />
                          ) : null}
                          {item.total > 0 && item.total < 5 ? (
                            <Stamp label={'Small n=' + item.total} color="warning.main" />
                          ) : null}
                        </Stack>
                        <Button
                          size="small"
                          variant="text"
                          endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                          onClick={() => toggleQuestionExpanded(item.question.id)}
                          sx={{ minHeight: 26, px: 0.75, fontSize: 11.5, flexShrink: 0 }}
                        >
                          {expanded ? 'Less' : 'Details'}
                        </Button>
                      </Stack>
                      <Typography
                        sx={{
                          mt: 0.75,
                          fontSize: 14,
                          fontWeight: 600,
                          lineHeight: 1.45,
                          color: colors.ink,
                        }}
                      >
                        {item.question.text}
                      </Typography>
                      {item.total === 0 ? (
                        <Typography sx={{ mt: 1, fontSize: 12, color: 'text.secondary' }}>
                          No responses yet.
                        </Typography>
                      ) : (
                        <>
                          <Stack
                            direction="row"
                            spacing={1.75}
                            sx={{ mt: 0.75, alignItems: 'baseline', flexWrap: 'wrap', rowGap: 0.5 }}
                          >
                            {item.average !== null ? (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                Avg{' '}
                                <strong style={{ color: colors.ink }}>
                                  {item.average.toFixed(1)}
                                </strong>
                              </Typography>
                            ) : null}
                            {item.agreePercent !== null ? (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                Agree 4–5{' '}
                                <strong style={{ color: colors.ink }}>{item.agreePercent}%</strong>
                              </Typography>
                            ) : null}
                            {spread ? (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                σ / IQR{' '}
                                <strong style={{ color: colors.ink }}>
                                  {spread.sigma.toFixed(2)} / {spread.iqr.toFixed(1)}
                                </strong>
                              </Typography>
                            ) : null}
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                              N <strong style={{ color: colors.ink }}>{item.total}</strong>
                            </Typography>
                          </Stack>
                          <Stack spacing={0.4} sx={{ mt: 1.25 }}>
                            {item.distribution.map((entry) => (
                              <Box
                                key={entry.label}
                                sx={{
                                  display: 'grid',
                                  gridTemplateColumns: 'minmax(0, 1fr) 84px 24px',
                                  alignItems: 'center',
                                  columnGap: 1,
                                }}
                              >
                                <Typography
                                  noWrap
                                  title={entry.label}
                                  sx={{
                                    fontFamily: fonts.mono,
                                    fontSize: 9.5,
                                    lineHeight: 1.4,
                                    color: 'text.secondary',
                                  }}
                                >
                                  {entry.label}
                                </Typography>
                                <Box
                                  sx={{
                                    height: 5,
                                    bgcolor: colors.surfaceTint,
                                    overflow: 'hidden',
                                  }}
                                >
                                  <Box
                                    sx={{
                                      height: '100%',
                                      width: Math.round((entry.count / maxCount) * 100) + '%',
                                      minWidth: entry.count > 0 ? 2 : 0,
                                      bgcolor: 'primary.main',
                                    }}
                                  />
                                </Box>
                                <Typography
                                  sx={{
                                    textAlign: 'right',
                                    fontFamily: fonts.mono,
                                    fontSize: 10,
                                    color: colors.ink,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {entry.count}
                                </Typography>
                              </Box>
                            ))}
                          </Stack>
                          {insight ? (
                            <Typography
                              sx={{
                                mt: 1,
                                fontSize: 11.5,
                                lineHeight: 1.5,
                                color: 'text.secondary',
                              }}
                            >
                              {insight.summaryLine}
                            </Typography>
                          ) : null}
                        </>
                      )}

                      {expanded ? (
                        <Box sx={{ mt: 2, pt: 1.75, borderTop: '1px solid ' + colors.borderSoft }}>
                          {segmentView !== 'overall' && segments.length > 0 ? (
                            <Box>
                              <MonoLabel sx={{ fontSize: 8.5 }}>
                                {segmentView === 'experience'
                                  ? 'Grouped by years of experience'
                                  : segmentView === 'domain'
                                    ? 'Grouped by domain'
                                    : segmentView === 'function'
                                      ? 'Grouped by function'
                                      : segmentView === 'region'
                                        ? 'Grouped by region'
                                        : 'Grouped by AI familiarity'}
                              </MonoLabel>
                              <Box
                                sx={{
                                  mt: 1,
                                  display: 'grid',
                                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                                  gap: 1,
                                }}
                              >
                                {segments.map((segment) => {
                                  const segMax = Math.max(
                                    1,
                                    ...segment.distribution.map((entry) => entry.count),
                                  )
                                  return (
                                    <Box
                                      key={segment.label}
                                      sx={{
                                        border: '1px solid ' + colors.borderSoft,
                                        bgcolor: colors.surfaceSubtle,
                                        p: 1.25,
                                      }}
                                    >
                                      <Stack
                                        direction="row"
                                        sx={{
                                          justifyContent: 'space-between',
                                          alignItems: 'baseline',
                                          gap: 1,
                                        }}
                                      >
                                        <Typography sx={{ fontWeight: 600, fontSize: 12 }}>
                                          {segment.label}
                                        </Typography>
                                        <MonoLabel
                                          sx={{
                                            fontSize: 8,
                                            color:
                                              segment.total > 0 && segment.total < 3
                                                ? colors.warning
                                                : 'text.secondary',
                                          }}
                                        >
                                          {segment.total} resp
                                          {segment.average !== null
                                            ? ' · avg ' + segment.average
                                            : ''}
                                        </MonoLabel>
                                      </Stack>
                                      {segment.total === 0 ? (
                                        <Typography
                                          sx={{ mt: 0.5, fontSize: 11, color: 'text.secondary' }}
                                        >
                                          No responses in this group.
                                        </Typography>
                                      ) : (
                                        <Stack spacing={0.35} sx={{ mt: 0.75 }}>
                                          {segment.distribution.map((entry) => (
                                            <Box
                                              key={entry.label}
                                              sx={{
                                                display: 'grid',
                                                gridTemplateColumns: 'minmax(0, 1fr) 60px 18px',
                                                alignItems: 'center',
                                                columnGap: 0.75,
                                              }}
                                            >
                                              <Typography
                                                noWrap
                                                title={entry.label}
                                                sx={{
                                                  fontFamily: fonts.mono,
                                                  fontSize: 8.5,
                                                  color: 'text.secondary',
                                                }}
                                              >
                                                {entry.label}
                                              </Typography>
                                              <Box
                                                sx={{
                                                  height: 4,
                                                  bgcolor: colors.borderSoft,
                                                  overflow: 'hidden',
                                                }}
                                              >
                                                <Box
                                                  sx={{
                                                    height: '100%',
                                                    width:
                                                      Math.round((entry.count / segMax) * 100) +
                                                      '%',
                                                    bgcolor: 'primary.main',
                                                  }}
                                                />
                                              </Box>
                                              <Typography
                                                sx={{
                                                  textAlign: 'right',
                                                  fontFamily: fonts.mono,
                                                  fontSize: 8.5,
                                                  color: 'text.secondary',
                                                }}
                                              >
                                                {entry.count}
                                              </Typography>
                                            </Box>
                                          ))}
                                        </Stack>
                                      )}
                                    </Box>
                                  )
                                })}
                              </Box>
                            </Box>
                          ) : null}

                          {item.rationales.length > 0 ? (
                            <Box sx={{ mt: 1.75 }}>
                              <MonoLabel sx={{ fontSize: 8.5 }}>
                                Why SMEs answered this way — in their words
                              </MonoLabel>
                              <Stack spacing={0.6} sx={{ mt: 0.75 }}>
                                {item.rationales.map((rationale, rationaleIndex) => (
                                  <Typography
                                    key={rationaleIndex}
                                    sx={{
                                      borderLeft: '2px solid ' + colors.border,
                                      pl: 1.25,
                                      fontSize: 12,
                                      lineHeight: 1.55,
                                      color: 'text.secondary',
                                    }}
                                  >
                                    “{rationale}”
                                  </Typography>
                                ))}
                              </Stack>
                            </Box>
                          ) : null}

                          {item.perspectives.length > 0 ? (
                            <Box sx={{ mt: 1.75 }}>
                              <MonoLabel sx={{ fontSize: 8.5 }}>
                                Other perspectives — from voice debates
                              </MonoLabel>
                              <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                                {item.perspectives.map((perspective, perspectiveIndex) => {
                                  const stanceLabel =
                                    perspective.stance === 'held'
                                      ? 'Held view'
                                      : perspective.stance === 'adjusted'
                                        ? 'Adjusted view'
                                        : 'Conditional view'
                                  return (
                                    <Box
                                      key={perspectiveIndex}
                                      sx={{
                                        border: '1px solid ' + colors.borderSoft,
                                        bgcolor: colors.surfaceSubtle,
                                        px: 1.25,
                                        py: 0.9,
                                      }}
                                    >
                                      <Stack
                                        direction="row"
                                        spacing={1}
                                        sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                                      >
                                        <Stamp
                                          label={stanceLabel}
                                          color={
                                            perspective.stance === 'held'
                                              ? 'primary.main'
                                              : perspective.stance === 'adjusted'
                                                ? 'success.main'
                                                : 'warning.main'
                                          }
                                        />
                                        {perspective.postValue !== null ? (
                                          <MonoLabel sx={{ fontSize: 8 }}>
                                            {String(perspective.initialValue)} →{' '}
                                            {String(perspective.postValue)}
                                          </MonoLabel>
                                        ) : null}
                                      </Stack>
                                      <Typography
                                        sx={{
                                          mt: 0.5,
                                          fontSize: 12,
                                          lineHeight: 1.55,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        <strong>Counterpoint:</strong> “{perspective.counterpoint}”
                                      </Typography>
                                      <Typography
                                        sx={{
                                          mt: 0.3,
                                          fontSize: 12,
                                          lineHeight: 1.55,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        <strong>SME response:</strong> “
                                        {perspective.responseSummary}”
                                      </Typography>
                                      {perspective.conditions ? (
                                        <Typography
                                          sx={{
                                            mt: 0.3,
                                            fontSize: 12,
                                            lineHeight: 1.55,
                                            color: 'text.secondary',
                                          }}
                                        >
                                          <strong>Applies when:</strong> {perspective.conditions}
                                        </Typography>
                                      ) : null}
                                    </Box>
                                  )
                                })}
                              </Stack>
                            </Box>
                          ) : null}
                        </Box>
                      ) : null}
                    </Box>
                  )
                })}
              </Box>
            </Box>
          ) : null}

          {activeTab === 'bias' ? (
            <Box
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1.1fr) minmax(0, 0.9fr)' },
                gap: 3,
                alignItems: 'start',
              }}
            >
              <Box
                sx={{
                  border: '1px solid ' + colors.border,
                  bgcolor: colors.surface,
                  p: 2.25,
                }}
              >
                <Stack
                  direction="row"
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                    flexWrap: 'wrap',
                  }}
                >
                  <Box>
                    <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.brand }}>
                      Bias &amp; response-quality checks
                    </MonoLabel>
                    <Typography sx={{ mt: 0.35, fontSize: 12, color: 'text.secondary' }}>
                      Deterministic survey-psychology checks — wording, sample size, response styles
                      and segment mix effects.
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                    {[
                      ['Responses', summary.biasAnalysis.responseQuality.totalResponses],
                      ['Straight-line', summary.biasAnalysis.responseQuality.straightLiners],
                      ['Acquiescent', summary.biasAnalysis.responseQuality.acquiescent],
                      ['Midpoint', summary.biasAnalysis.responseQuality.centralTendency],
                      ['Extreme', summary.biasAnalysis.responseQuality.extremeResponders],
                      ['No rationale', summary.biasAnalysis.responseQuality.missingRationales],
                    ].map(([label, value]) => (
                      <Box key={String(label)}>
                        <Typography
                          sx={{
                            fontFamily: fonts.display,
                            fontSize: 18,
                            fontWeight: 600,
                            lineHeight: 1,
                            color: colors.ink,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {value}
                        </Typography>
                        <MonoLabel sx={{ fontSize: 7.5, display: 'block', mt: 0.25 }}>
                          {label}
                        </MonoLabel>
                      </Box>
                    ))}
                  </Stack>
                </Stack>

                {summary.biasAnalysis.biasFlags.length === 0 ? (
                  <Typography sx={{ mt: 1.5, fontSize: 12.5, color: 'text.secondary' }}>
                    No deterministic bias flags detected.
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ mt: 1.5 }}>
                    {summary.biasAnalysis.biasFlags.map((flag, index) => (
                      <Box
                        key={index}
                        sx={{
                          border: '1px solid ' + colors.borderSoft,
                          borderLeft:
                            '2px solid ' +
                            (flag.severity === 'high'
                              ? colors.error
                              : flag.severity === 'medium'
                                ? colors.warning
                                : colors.border),
                          bgcolor: colors.surfaceSubtle,
                          px: 1.5,
                          py: 1,
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                        >
                          <Stamp
                            label={flag.category}
                            color={
                              flag.category === 'analysis'
                                ? 'error.main'
                                : flag.category === 'response'
                                  ? 'warning.main'
                                  : 'primary.main'
                            }
                          />
                          <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>
                            {flag.title}
                          </Typography>
                        </Stack>
                        <Typography
                          sx={{ mt: 0.4, fontSize: 12, lineHeight: 1.55, color: 'text.secondary' }}
                        >
                          {flag.detail}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>

              <Stack spacing={2.5}>
                <Box
                  sx={{
                    border: '1px solid ' + colors.border,
                    bgcolor: colors.surface,
                    p: 2.25,
                  }}
                >
                  <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.error }}>
                    Simpson’s paradox / mix-effect watch
                  </MonoLabel>
                  {summary.biasAnalysis.simpsonParadox.length === 0 ? (
                    <Typography
                      sx={{ mt: 0.75, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                    >
                      No overall-vs-segment reversals detected in the current responses.
                    </Typography>
                  ) : (
                    <Stack spacing={1} sx={{ mt: 1 }}>
                      {summary.biasAnalysis.simpsonParadox.map((item) => (
                        <Box
                          key={item.questionId}
                          sx={{
                            borderLeft: '2px solid ' + colors.error,
                            pl: 1.25,
                          }}
                        >
                          <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>
                            {item.questionText}
                          </Typography>
                          <Typography
                            sx={{
                              mt: 0.25,
                              fontSize: 12,
                              lineHeight: 1.55,
                              color: 'text.secondary',
                            }}
                          >
                            {item.detail}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  )}
                </Box>

                {aiOverview && aiOverview.biasCaveats.length > 0 ? (
                  <Box
                    sx={{
                      border: '1px solid ' + colors.border,
                      bgcolor: colors.surface,
                      p: 2.25,
                    }}
                  >
                    <MonoLabel
                      sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.warning }}
                    >
                      AI bias &amp; confidence caveats
                    </MonoLabel>
                    <Box component="ul" sx={{ m: 0, mt: 0.75, pl: 2.25 }}>
                      {aiOverview.biasCaveats.map((item, index) => (
                        <Typography
                          component="li"
                          key={index}
                          sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                        >
                          {item}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                ) : null}
              </Stack>
            </Box>
          ) : null}

          {activeTab === 'evidence' ? (
            <Box
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
                gap: 2.5,
                alignItems: 'start',
              }}
            >
              <Box>
                <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em' }}>
                  SME rationales by question
                </MonoLabel>
                <Stack spacing={2} sx={{ mt: 1 }}>
                  {summary.questions.filter((item) => item.rationales.length > 0).length === 0 ? (
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                      No written rationales were given.
                    </Typography>
                  ) : (
                    summary.questions.map((item, index) =>
                      item.rationales.length > 0 ? (
                        <Box
                          key={item.question.id}
                          sx={{
                            border: '1px solid ' + colors.borderSoft,
                            bgcolor: colors.surface,
                            p: 1.75,
                          }}
                        >
                          <MonoLabel sx={{ fontSize: 8.5 }}>
                            Q{pad(index + 1)} · {item.question.text}
                          </MonoLabel>
                          <Stack spacing={0.6} sx={{ mt: 0.75 }}>
                            {item.rationales.map((rationale, rationaleIndex) => (
                              <Typography
                                key={rationaleIndex}
                                sx={{
                                  borderLeft: '2px solid ' + colors.border,
                                  pl: 1.25,
                                  fontSize: 12.5,
                                  lineHeight: 1.6,
                                  color: 'text.secondary',
                                }}
                              >
                                “{rationale}”
                              </Typography>
                            ))}
                          </Stack>
                        </Box>
                      ) : null,
                    )
                  )}
                </Stack>
              </Box>
              <Box>
                <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em' }}>
                  Voice interview quotes &amp; perspectives
                </MonoLabel>
                {summary.voiceEvidence.length === 0 &&
                summary.questions.every((item) => item.perspectives.length === 0) ? (
                  <Typography sx={{ mt: 1, fontSize: 12.5, color: 'text.secondary' }}>
                    No voice evidence recorded yet.
                  </Typography>
                ) : (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    {summary.voiceEvidence.map((quote, quoteIndex) => (
                      <Box
                        key={quoteIndex}
                        sx={{
                          border: '1px solid ' + colors.borderSoft,
                          bgcolor: colors.surface,
                          px: 1.5,
                          py: 1.1,
                          fontSize: 12.5,
                          lineHeight: 1.6,
                          color: 'text.secondary',
                        }}
                      >
                        “{quote}”
                      </Box>
                    ))}
                    {summary.questions.flatMap((item, index) =>
                      item.perspectives.map((perspective, perspectiveIndex) => (
                        <Box
                          key={item.question.id + '-' + perspectiveIndex}
                          sx={{
                            border: '1px solid ' + colors.borderSoft,
                            bgcolor: colors.surfaceSubtle,
                            p: 1.5,
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                          >
                            <Stamp
                              label={
                                perspective.stance === 'held'
                                  ? 'Held view'
                                  : perspective.stance === 'adjusted'
                                    ? 'Adjusted view'
                                    : 'Conditional view'
                              }
                              color={
                                perspective.stance === 'held'
                                  ? 'primary.main'
                                  : perspective.stance === 'adjusted'
                                    ? 'success.main'
                                    : 'warning.main'
                              }
                            />
                            <MonoLabel sx={{ fontSize: 8.5 }}>
                              Q{pad(index + 1)} · voice debate
                            </MonoLabel>
                          </Stack>
                          <Typography
                            sx={{
                              mt: 0.5,
                              fontSize: 12.5,
                              lineHeight: 1.6,
                              color: 'text.secondary',
                            }}
                          >
                            <strong>Counterpoint:</strong> “{perspective.counterpoint}”
                          </Typography>
                          <Typography
                            sx={{
                              mt: 0.3,
                              fontSize: 12.5,
                              lineHeight: 1.6,
                              color: 'text.secondary',
                            }}
                          >
                            <strong>SME response:</strong> “{perspective.responseSummary}”
                          </Typography>
                          {perspective.conditions ? (
                            <Typography
                              sx={{
                                mt: 0.3,
                                fontSize: 12.5,
                                lineHeight: 1.6,
                                color: 'text.secondary',
                              }}
                            >
                              <strong>Applies when:</strong> {perspective.conditions}
                            </Typography>
                          ) : null}
                        </Box>
                      )),
                    )}
                  </Stack>
                )}
              </Box>
            </Box>
          ) : null}
        </>
      )}

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          Version history &amp; checkpoints
        </DialogTitle>
        <DialogContent dividers>
          {versionsError ? (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {versionsError}
            </Alert>
          ) : null}
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}
          >
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
              Every publish, project move, audience edit, archive and restore saves a checkpoint.
            </Typography>
            <Button
              size="small"
              variant="outlined"
              disabled={busyAction === 'checkpoint'}
              onClick={() => void handleSaveCheckpoint()}
            >
              {busyAction === 'checkpoint' ? 'Saving…' : 'Save checkpoint'}
            </Button>
          </Stack>
          {versionsLoading ? (
            <MonoLabel>Loading history…</MonoLabel>
          ) : versions.length === 0 ? (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              No checkpoints yet.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {versions.map((version) => (
                <Box
                  key={version.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    border: '1px solid ' + colors.borderSoft,
                    bgcolor: colors.surfaceSubtle,
                    px: 1.5,
                    py: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>
                      v{version.versionNumber} · {version.label}
                    </Typography>
                    <MonoLabel sx={{ fontSize: 8.5 }}>
                      {new Date(version.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </MonoLabel>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={busyAction === 'restore-' + version.id}
                    onClick={() => void handleRestoreVersion(version)}
                    sx={{ flexShrink: 0 }}
                  >
                    {busyAction === 'restore-' + version.id ? 'Restoring…' : 'Restore'}
                  </Button>
                </Box>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={audienceOpen} onClose={() => setAudienceOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          Edit audience
        </DialogTitle>
        <DialogContent dividers>
          {actionError ? (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {actionError}
            </Alert>
          ) : null}
          <AudiencePicker value={audienceDraft} onChange={setAudienceDraft} users={users} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAudienceOpen(false)} disabled={busyAction === 'audience'}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleSaveAudience()}
            disabled={busyAction === 'audience'}
          >
            {busyAction === 'audience' ? 'Saving…' : 'Save audience'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          Move to another project
        </DialogTitle>
        <DialogContent dividers>
          {actionError ? (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {actionError}
            </Alert>
          ) : null}
          <Typography sx={{ mb: 1.5, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}>
            Only questionnaires with zero SME responses can be moved. A checkpoint is saved first.
          </Typography>
          <TextField
            select
            fullWidth
            size="small"
            label="Project"
            value={moveProjectId}
            onChange={(event) => setMoveProjectId(event.target.value)}
          >
            {projects.map((project) => (
              <MenuItem key={project.id} value={project.id}>
                {project.name}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMoveOpen(false)} disabled={busyAction === 'move'}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleMoveProject()}
            disabled={!moveProjectId || busyAction === 'move'}
          >
            {busyAction === 'move' ? 'Moving…' : 'Move questionnaire'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={archiveOpen} onClose={() => setArchiveOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          Archive questionnaire?
        </DialogTitle>
        <DialogContent dividers>
          {actionError ? (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {actionError}
            </Alert>
          ) : null}
          <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
            SMEs will no longer see “{summary?.assessment.title}”. You can restore it from the
            Archived list within 30 days — responses and history are kept.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setArchiveOpen(false)} disabled={busyAction === 'archive'}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => void handleArchive()}
            disabled={busyAction === 'archive'}
          >
            {busyAction === 'archive' ? 'Archiving…' : 'Archive'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={archivedView} onClose={() => setArchivedView(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          Archived questionnaires
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ mb: 1.5, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}>
            Archived questionnaires stay restorable for 30 days — responses and history are kept.
          </Typography>
          {archivedError ? (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {archivedError}
            </Alert>
          ) : null}
          {archivedLoading ? (
            <MonoLabel>Loading archived…</MonoLabel>
          ) : archived.length === 0 ? (
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
              Nothing archived.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {archived.map((item) => (
                <Box
                  key={item.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    border: '1px solid ' + colors.borderSoft,
                    bgcolor: colors.surfaceSubtle,
                    px: 1.5,
                    py: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>
                      {item.title}
                    </Typography>
                    <MonoLabel sx={{ fontSize: 8.5 }}>
                      {item.questionCount} questions · {item.submissionCount} responses ·{' '}
                      {item.projectName ?? 'Unassigned'}
                    </MonoLabel>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={busyAction === 'restore-archive-' + item.id}
                    onClick={() => void handleRestoreArchived(item)}
                    sx={{ flexShrink: 0 }}
                  >
                    {busyAction === 'restore-archive-' + item.id ? 'Restoring…' : 'Restore'}
                  </Button>
                </Box>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setArchivedView(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
