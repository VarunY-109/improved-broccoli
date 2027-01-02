import AddIcon from '@mui/icons-material/Add'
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
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { EmptyState, Metric, MonoLabel, Panel, Stamp } from '../../components/ui'
import { deriveSignalBrief, verdictLabel } from '../../lib/analysis'
import {
  archiveAssessment,
  createAssessmentCheckpoint,
  fetchArchivedAssessments,
  fetchAssessmentVersions,
  generateAiBiasInsights,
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
  AiBiasInsights,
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
  const [aiInsights, setAiInsights] = useState<AiBiasInsights | null>(null)
  const [aiInsightsError, setAiInsightsError] = useState('')
  const [isGeneratingInsights, setIsGeneratingInsights] = useState(false)

  useEffect(() => {
    setAiInsights(summary?.aiInsights ?? null)
    setAiInsightsError('')
  }, [summary?.assessment.id, summary?.aiInsights])

  async function handleGenerateAiInsights() {
    if (!summary) return
    setIsGeneratingInsights(true)
    setAiInsightsError('')
    try {
      const result = await generateAiBiasInsights(summary.assessment.id)
      setAiInsights(result)
    } catch (insightsError) {
      setAiInsightsError(
        insightsError instanceof Error ? insightsError.message : 'Could not generate AI insights',
      )
    } finally {
      setIsGeneratingInsights(false)
    }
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

  return (
    <Box
      sx={{
        height: { lg: '100%' },
        minHeight: { lg: 0 },
        display: { lg: 'flex' },
        flexDirection: { lg: 'column' },
      }}
    >
      <Box
        sx={{
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' },
          borderTop: '1px solid ' + colors.ink,
          borderBottom: '1px solid ' + colors.border,
        }}
      >
        {stats.map((stat, index) => (
          <Box
            key={stat.label}
            sx={{
              px: { xs: 1.5, md: 2.5 },
              py: { xs: 1.75, md: 2.25 },
              borderLeft: {
                xs: index % 2 === 0 ? 'none' : '1px solid ' + colors.borderSoft,
                lg: index === 0 ? 'none' : '1px solid ' + colors.borderSoft,
              },
              borderTop: { xs: index >= 2 ? '1px solid ' + colors.borderSoft : 'none', lg: 'none' },
            }}
          >
            <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>{stat.label}</MonoLabel>
            <Typography
              sx={{
                mt: 0.75,
                fontFamily: fonts.display,
                fontSize: { xs: 30, md: 38 },
                fontWeight: 400,
                lineHeight: 1,
                letterSpacing: '-0.02em',
                color: colors.ink,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {stat.value}
            </Typography>
            <Typography
              noWrap
              sx={{ mt: 1, fontSize: 11.5, color: 'text.secondary' }}
              title={stat.note}
            >
              {stat.note}
            </Typography>
          </Box>
        ))}
      </Box>

      {error ? (
        <Alert severity="error" sx={{ mt: 2.5 }}>
          {error}
        </Alert>
      ) : null}

      <Box
        sx={{
          mt: 3,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 380px) minmax(0, 1fr)' },
          gap: 3,
          alignItems: { xs: 'start', lg: 'stretch' },
          flexGrow: { lg: 1 },
          minHeight: { lg: 0 },
        }}
      >
        <Panel
          sx={{
            height: { lg: '100%' },
            minHeight: { lg: 0 },
            overflowY: { lg: 'auto' },
          }}
        >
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
            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
              {archivedView ? 'Archived questionnaires' : 'All questionnaires'}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <MonoLabel sx={{ fontSize: 9.5 }}>
                {isLoading
                  ? '…'
                  : archivedView
                    ? archived.length + ' archived'
                    : assessments.length + ' total'}
              </MonoLabel>
              <Button size="small" variant="text" onClick={() => void toggleArchivedView()}>
                {archivedView ? 'Back to active' : 'Archived'}
              </Button>
            </Stack>
          </Box>
          {archivedView ? (
            <Box sx={{ px: 2.25, py: 1.5 }}>
              {archivedError ? (
                <Alert severity="error" sx={{ mb: 1.5 }}>
                  {archivedError}
                </Alert>
              ) : null}
              {archivedLoading ? (
                <MonoLabel>Loading archived…</MonoLabel>
              ) : archived.length === 0 ? (
                <Typography sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}>
                  Nothing archived. Archived questionnaires stay restorable for 30 days.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {archived.map((item) => (
                    <Box
                      key={item.id}
                      sx={{
                        border: '1px solid ' + colors.borderSoft,
                        bgcolor: colors.surfaceSubtle,
                        px: 1.25,
                        py: 1,
                      }}
                    >
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>
                        {item.title}
                      </Typography>
                      <Typography sx={{ mt: 0.25, fontSize: 11.5, color: 'text.secondary' }}>
                        {item.questionCount} questions · {item.submissionCount} responses ·{' '}
                        {item.projectName ?? 'Unassigned'}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        sx={{ mt: 0.75 }}
                        disabled={busyAction === 'restore-archive-' + item.id}
                        onClick={() => void handleRestoreArchived(item)}
                      >
                        {busyAction === 'restore-archive-' + item.id
                          ? 'Restoring…'
                          : 'Restore questionnaire'}
                      </Button>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>
          ) : isLoading ? (
            <Box sx={{ px: 2.25, py: 4 }}>
              <MonoLabel>Loading questionnaires…</MonoLabel>
            </Box>
          ) : assessments.length === 0 ? (
            <EmptyState
              code="Nothing yet"
              title="No questionnaires yet."
              traceSeed={2}
              sx={{ p: 2.25 }}
            >
              <Typography sx={{ fontSize: 13, lineHeight: 1.6, color: 'text.secondary' }}>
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
          ) : (
            <Box>
              {assessments.map((assessment, index) => {
                const selected = summary?.assessment.id === assessment.id
                return (
                  <Box
                    key={assessment.id}
                    component="button"
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => onSelect(assessment.id)}
                    sx={{
                      all: 'unset',
                      boxSizing: 'border-box',
                      width: '100%',
                      cursor: 'pointer',
                      display: 'grid',
                      gridTemplateColumns: '28px minmax(0, 1fr) auto',
                      gap: 1.25,
                      alignItems: 'center',
                      px: 2.25,
                      py: 1.6,
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                      bgcolor: selected ? colors.spruceSoft : 'transparent',
                      boxShadow: selected ? 'inset 3px 0 0 ' + colors.spruce : 'none',
                      transition: 'background-color 120ms ease',
                      '&:hover': {
                        bgcolor: selected ? colors.spruceSoft : colors.surfaceTint,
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
                        color: selected ? colors.spruceDark : 'text.secondary',
                      }}
                    >
                      {pad(index + 1)}
                    </Typography>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: 13.5,
                          fontWeight: selected ? 600 : 500,
                          lineHeight: 1.35,
                          color: selected ? colors.spruceDeep : colors.ink,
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
                          color: selected ? colors.spruceDark : 'text.secondary',
                        }}
                      >
                        {assessment.questionCount} questions · {assessment.submissionCount}{' '}
                        responses · {assessment.projectName ?? 'Unassigned'}
                      </Typography>
                    </Box>
                    <Stamp
                      label={assessment.status === 'published' ? 'Published' : 'Draft'}
                      color={assessment.status === 'published' ? 'success.main' : 'text.secondary'}
                      solid={selected && assessment.status === 'published'}
                    />
                  </Box>
                )
              })}
            </Box>
          )}
        </Panel>

        <Panel
          ticks
          sx={{
            height: { lg: '100%' },
            minHeight: { lg: 0 },
            overflowY: { lg: 'auto' },
          }}
        >
          {!summary ? (
            <EmptyState
              code="No questionnaire selected"
              title="Select a questionnaire to see its responses."
              traceSeed={7}
            >
              <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
                Pick a questionnaire from the list. You will see the overall answer distribution and
                the same answers grouped by years of experience and AI familiarity.
              </Typography>
            </EmptyState>
          ) : (
            <Box>
              <Box
                sx={{
                  p: { xs: 2.25, md: 3 },
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) auto',
                  gap: 2.5,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <MonoLabel color="primary.main">Responses</MonoLabel>
                  <Typography
                    component="h2"
                    sx={{
                      fontFamily: fonts.display,
                      fontSize: { xs: 21, md: 24 },
                      fontWeight: 600,
                      lineHeight: 1.2,
                      letterSpacing: '-0.02em',
                      mt: 0.75,
                      color: colors.ink,
                    }}
                  >
                    {summary.assessment.title}
                  </Typography>
                  <Typography
                    sx={{
                      mt: 0.75,
                      fontSize: 12.5,
                      lineHeight: 1.7,
                      color: 'text.secondary',
                      maxWidth: '64ch',
                    }}
                  >
                    {summary.assessment.description}
                  </Typography>
                  {!isEmptyAudience(summary.assessment.audience) ||
                  summary.assessment.mdFileName ||
                  summary.assessment.projectName ? (
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ mt: 1.25, flexWrap: 'wrap', rowGap: 0.75 }}
                    >
                      {!isEmptyAudience(summary.assessment.audience) ? (
                        <Stamp
                          label={'Audience · ' + audienceSummary(summary.assessment.audience)}
                          color="primary.main"
                        />
                      ) : null}
                      {summary.assessment.projectName ? (
                        <Stamp
                          label={'Project · ' + summary.assessment.projectName}
                          color="primary.main"
                        />
                      ) : null}
                      {summary.assessment.mdFileName ? (
                        <Stamp
                          label={'File · ' + summary.assessment.mdFileName}
                          color="success.main"
                        />
                      ) : null}
                    </Stack>
                  ) : null}
                </Box>
                <Box sx={{ textAlign: 'right', minWidth: 72 }}>
                  <Typography
                    sx={{
                      fontSize: { xs: 32, md: 38 },
                      fontWeight: 600,
                      lineHeight: 1,
                      color: colors.ink,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {summary.totalSubmissions}
                  </Typography>
                  <MonoLabel sx={{ display: 'block', mt: 0.5, fontSize: 9.5 }}>Responses</MonoLabel>
                  <Box sx={{ mt: 0.75 }}>
                    <Stamp
                      label={summary.assessment.status === 'published' ? 'Published' : 'Draft'}
                      color={
                        summary.assessment.status === 'published'
                          ? 'success.main'
                          : 'text.secondary'
                      }
                    />
                  </Box>
                </Box>
              </Box>

              <Box
                sx={{
                  px: { xs: 2.25, md: 3 },
                  py: 1.25,
                  borderTop: '1px solid ' + colors.borderSoft,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  flexWrap: 'wrap',
                  rowGap: 1,
                }}
              >
                <Button size="small" variant="outlined" onClick={() => void openHistory()}>
                  History &amp; checkpoints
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
              </Box>

              {notice ? (
                <Alert severity="success" sx={{ mx: { xs: 2.25, md: 3 }, mt: 1.5 }}>
                  {notice}
                </Alert>
              ) : null}
              {actionError ? (
                <Alert severity="error" sx={{ mx: { xs: 2.25, md: 3 }, mt: 1.5 }}>
                  {actionError}
                </Alert>
              ) : null}

              <Box sx={{ px: { xs: 2.25, md: 3 }, pt: 2.5 }}>
                <SignalBrief summary={summary} />
              </Box>

              <Box sx={{ px: { xs: 2.25, md: 3 }, pt: 2.5 }}>
                <Box
                  sx={{
                    border: '1px solid ' + colors.border,
                    borderLeft: '3px solid ' + colors.brand,
                    bgcolor: colors.surface,
                    p: 2,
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
                      <MonoLabel
                        sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.brand }}
                      >
                        AI bias insights
                      </MonoLabel>
                      <Typography sx={{ mt: 0.35, fontSize: 12, color: 'text.secondary' }}>
                        Where the sample, question framing or segments may be skewing the read-out.
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={isGeneratingInsights || summary.totalSubmissions === 0}
                      onClick={() => void handleGenerateAiInsights()}
                    >
                      {isGeneratingInsights
                        ? 'Analysing…'
                        : aiInsights
                          ? 'Regenerate insights'
                          : 'Generate AI bias insights'}
                    </Button>
                  </Stack>
                  {aiInsightsError ? (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                      {aiInsightsError}
                    </Alert>
                  ) : null}
                  {aiInsights ? (
                    <Box sx={{ mt: 1.75 }}>
                      <Typography
                        sx={{
                          fontFamily: fonts.display,
                          fontSize: 18,
                          fontWeight: 600,
                          lineHeight: 1.35,
                          color: colors.ink,
                        }}
                      >
                        {aiInsights.headline}
                      </Typography>
                      <Stack spacing={1} sx={{ mt: 1.5 }}>
                        {aiInsights.biasSignals.map((signal, index) => (
                          <Box
                            key={index}
                            sx={{
                              border: '1px solid ' + colors.borderSoft,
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
                                label={signal.severity}
                                color={
                                  signal.severity === 'high'
                                    ? 'error.main'
                                    : signal.severity === 'medium'
                                      ? 'warning.main'
                                      : 'text.secondary'
                                }
                              />
                              <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>
                                {signal.title}
                              </Typography>
                            </Stack>
                            <Typography
                              sx={{
                                mt: 0.5,
                                fontSize: 12.5,
                                lineHeight: 1.6,
                                color: 'text.secondary',
                              }}
                            >
                              {signal.detail}
                            </Typography>
                          </Box>
                        ))}
                      </Stack>
                      {aiInsights.segmentPatterns.length > 0 ? (
                        <Box sx={{ mt: 1.5 }}>
                          <MonoLabel sx={{ fontSize: 9 }}>Segment patterns</MonoLabel>
                          <Stack spacing={0.5} sx={{ mt: 0.75 }}>
                            {aiInsights.segmentPatterns.map((pattern, index) => (
                              <Typography
                                key={index}
                                sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                              >
                                <strong>{pattern.segment}:</strong> {pattern.observation}
                              </Typography>
                            ))}
                          </Stack>
                        </Box>
                      ) : null}
                      {aiInsights.recommendations.length > 0 ? (
                        <Box sx={{ mt: 1.5 }}>
                          <MonoLabel sx={{ fontSize: 9 }}>Recommendations</MonoLabel>
                          <Box component="ul" sx={{ mt: 0.5, pl: 2.25, m: 0 }}>
                            {aiInsights.recommendations.map((item, index) => (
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
                      <MonoLabel sx={{ display: 'block', mt: 1.5, fontSize: 8.5 }}>
                        {aiInsights.model} · {new Date(aiInsights.generatedAt).toLocaleString()}
                      </MonoLabel>
                    </Box>
                  ) : null}
                </Box>
              </Box>

              {summary.biasAnalysis ? (
                <Box sx={{ px: { xs: 2.25, md: 3 }, pt: 2.5 }}>
                  <Box
                    sx={{
                      border: '1px solid ' + colors.border,
                      bgcolor: colors.surface,
                      p: 2,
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
                        <MonoLabel
                          sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.brand }}
                        >
                          Bias &amp; response-quality checks
                        </MonoLabel>
                        <Typography sx={{ mt: 0.35, fontSize: 12, color: 'text.secondary' }}>
                          Deterministic survey-psychology checks — wording, sample size, response
                          styles and segment mix effects.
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
                              <Typography
                                sx={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}
                              >
                                {flag.title}
                              </Typography>
                            </Stack>
                            <Typography
                              sx={{
                                mt: 0.4,
                                fontSize: 12,
                                lineHeight: 1.55,
                                color: 'text.secondary',
                              }}
                            >
                              {flag.detail}
                            </Typography>
                          </Box>
                        ))}
                      </Stack>
                    )}
                    {summary.biasAnalysis.simpsonParadox.length > 0 ? (
                      <Box sx={{ mt: 1.5 }}>
                        <MonoLabel sx={{ fontSize: 8.5, color: colors.error }}>
                          Simpson’s paradox / mix-effect watch
                        </MonoLabel>
                        {summary.biasAnalysis.simpsonParadox.map((item) => (
                          <Typography
                            key={item.questionId}
                            sx={{
                              mt: 0.5,
                              fontSize: 12,
                              lineHeight: 1.55,
                              color: 'text.secondary',
                            }}
                          >
                            <strong>{item.questionText}</strong> — {item.detail}
                          </Typography>
                        ))}
                      </Box>
                    ) : null}
                  </Box>
                </Box>
              ) : null}

              <Box
                sx={{
                  px: { xs: 2.25, md: 3 },
                  py: 1.5,
                  bgcolor: colors.surfaceSubtle,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  flexWrap: 'wrap',
                }}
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
                  <ToggleButton value="overall" sx={{ textTransform: 'none' }}>
                    Everyone
                  </ToggleButton>
                  <ToggleButton value="experience" sx={{ textTransform: 'none' }}>
                    By experience
                  </ToggleButton>
                  <ToggleButton value="ai" sx={{ textTransform: 'none' }}>
                    By AI familiarity
                  </ToggleButton>
                  <ToggleButton value="domain" sx={{ textTransform: 'none' }}>
                    By domain
                  </ToggleButton>
                  <ToggleButton value="function" sx={{ textTransform: 'none' }}>
                    By function
                  </ToggleButton>
                  <ToggleButton value="region" sx={{ textTransform: 'none' }}>
                    By region
                  </ToggleButton>
                </ToggleButtonGroup>
                <Typography
                  sx={{
                    flexGrow: 1,
                    minWidth: 200,
                    fontSize: 12,
                    lineHeight: 1.55,
                    color: 'text.secondary',
                  }}
                >
                  Overall answers stay visible. Groups are compared side by side; no combined score
                  is calculated.
                </Typography>
              </Box>

              <Box sx={{ px: { xs: 2.25, md: 3 }, pb: { xs: 2.5, md: 3 } }}>
                {summary.questions.map((item, questionIndex) => {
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
                  const insight = brief?.insights[questionIndex]
                  return (
                    <Box
                      key={item.question.id}
                      id={'question-' + item.question.id}
                      sx={{
                        py: 2.75,
                        borderTop: questionIndex === 0 ? 'none' : '1px solid',
                        borderColor: 'divider',
                        scrollMarginTop: '84px',
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 2,
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                          >
                            <MonoLabel sx={{ fontSize: 9.5 }}>
                              Question {pad(questionIndex + 1)} ·{' '}
                              {item.question.type === 'mcq' ? 'Multiple choice' : 'Rating 1–5'}
                            </MonoLabel>
                            {insight && item.total > 0 ? (
                              <Stamp
                                label={verdictLabel(insight.verdict)}
                                color={verdictColors[insight.verdict]}
                              />
                            ) : null}
                          </Stack>
                          <Typography
                            sx={{
                              mt: 0.5,
                              fontSize: { xs: 14.5, md: 15 },
                              fontWeight: 600,
                              lineHeight: 1.5,
                              maxWidth: '52ch',
                              color: colors.ink,
                            }}
                          >
                            {item.question.text}
                          </Typography>
                          {item.total > 0 && item.total < 5 ? (
                            <MonoLabel
                              sx={{
                                display: 'block',
                                mt: 0.5,
                                fontSize: 8.5,
                                color: colors.warning,
                              }}
                            >
                              Small sample (n={item.total}) — treat percentages as directional
                            </MonoLabel>
                          ) : null}
                          <Stack
                            direction="row"
                            spacing={2}
                            sx={{ mt: 1, display: { xs: 'flex', sm: 'none' } }}
                          >
                            <MonoLabel sx={{ fontSize: 9 }}>N {item.total}</MonoLabel>
                            {item.average !== null ? (
                              <MonoLabel sx={{ fontSize: 9 }}>Avg {item.average}</MonoLabel>
                            ) : null}
                            {item.agreePercent !== null ? (
                              <MonoLabel sx={{ fontSize: 9 }}>Agree {item.agreePercent}%</MonoLabel>
                            ) : null}
                          </Stack>
                        </Box>
                        <Stack
                          direction="row"
                          spacing={{ xs: 1.5, sm: 3 }}
                          sx={{ display: { xs: 'none', sm: 'flex' }, flexShrink: 0 }}
                        >
                          {item.average !== null ? (
                            <Metric label="Average" value={item.average.toFixed(1)} />
                          ) : null}
                          {item.agreePercent !== null ? (
                            <Metric label="Agree 4–5" value={item.agreePercent + '%'} />
                          ) : null}
                          {item.question.type === 'statement'
                            ? (() => {
                                const spread = statementSpread(item.distribution)
                                return spread ? (
                                  <Metric
                                    label="Spread σ / IQR"
                                    value={spread.sigma.toFixed(2) + ' / ' + spread.iqr.toFixed(1)}
                                  />
                                ) : null
                              })()
                            : null}
                          <Metric
                            label={item.total > 0 && item.total < 5 ? 'N · small' : 'N'}
                            value={String(item.total)}
                          />
                        </Stack>
                      </Stack>

                      <Box sx={{ mt: 2 }}>
                        {item.total === 0 ? (
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                            No responses yet.
                          </Typography>
                        ) : (
                          <Box sx={{ display: 'grid', gap: 0.75 }}>
                            {item.distribution.map((entry) => (
                              <Box
                                key={entry.label}
                                sx={{
                                  display: 'grid',
                                  gridTemplateColumns: {
                                    xs: '1fr auto',
                                    sm: '240px 1fr 32px',
                                  },
                                  gridTemplateRows: { xs: 'auto auto', sm: 'auto' },
                                  columnGap: 1.25,
                                  rowGap: 0.5,
                                  alignItems: 'center',
                                }}
                              >
                                <Typography
                                  title={entry.label}
                                  sx={{
                                    gridColumn: { xs: '1', sm: '1' },
                                    gridRow: '1',
                                    fontFamily: fonts.mono,
                                    fontSize: 10.5,
                                    lineHeight: 1.45,
                                    color: 'text.secondary',
                                  }}
                                >
                                  {entry.label}
                                </Typography>
                                <Box
                                  sx={{
                                    gridColumn: { xs: '1 / -1', sm: '2' },
                                    gridRow: { xs: '2', sm: '1' },
                                    height: 6,
                                    borderRadius: '3px',
                                    bgcolor: colors.surfaceTint,
                                    overflow: 'hidden',
                                  }}
                                >
                                  <Box
                                    sx={{
                                      height: '100%',
                                      borderRadius: '3px',
                                      width: Math.round((entry.count / maxCount) * 100) + '%',
                                      minWidth: entry.count > 0 ? 3 : 0,
                                      bgcolor: 'primary.main',
                                    }}
                                  />
                                </Box>
                                <Typography
                                  sx={{
                                    gridColumn: { xs: '2', sm: '3' },
                                    gridRow: '1',
                                    textAlign: 'right',
                                    fontFamily: fonts.mono,
                                    fontSize: 11,
                                    color: colors.ink,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {entry.count}
                                </Typography>
                              </Box>
                            ))}
                          </Box>
                        )}
                      </Box>

                      {segmentView !== 'overall' && segments.length > 0 ? (
                        <Box sx={{ mt: 2.5 }}>
                          <MonoLabel sx={{ fontSize: 9.5 }}>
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
                              mt: 1.25,
                              display: 'grid',
                              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                              gap: 1.5,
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
                                    border: '1px solid',
                                    borderColor: 'divider',
                                    borderRadius: '6px',
                                    bgcolor: colors.surfaceSubtle,
                                    p: 1.5,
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
                                    <Typography sx={{ fontWeight: 600, fontSize: 12.5 }}>
                                      {segment.label}
                                    </Typography>
                                    {segment.total > 0 && segment.total < 3 ? (
                                      <Stamp label="Small n" color="warning.main" />
                                    ) : null}
                                    <Typography
                                      sx={{
                                        fontSize: 10.5,
                                        color: 'text.secondary',
                                        textAlign: 'right',
                                      }}
                                    >
                                      {segment.total} resp · avg{' '}
                                      {segment.average !== null ? segment.average : '—'} ·{' '}
                                      {segment.agreePercent !== null
                                        ? segment.agreePercent + '%'
                                        : '—'}{' '}
                                      agree
                                    </Typography>
                                  </Stack>
                                  {segment.total === 0 ? (
                                    <Typography
                                      sx={{
                                        mt: 0.75,
                                        fontSize: 11.5,
                                        color: 'text.secondary',
                                      }}
                                    >
                                      No responses in this group.
                                    </Typography>
                                  ) : (
                                    <Stack spacing={0.5} sx={{ mt: 1 }}>
                                      {segment.distribution.map((entry) => (
                                        <Box
                                          key={entry.label}
                                          sx={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr auto',
                                            columnGap: 1,
                                            rowGap: 0.35,
                                            alignItems: 'center',
                                          }}
                                        >
                                          <Typography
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
                                          <Typography
                                            sx={{
                                              textAlign: 'right',
                                              fontFamily: fonts.mono,
                                              fontSize: 9.5,
                                              color: 'text.secondary',
                                            }}
                                          >
                                            {entry.count}
                                          </Typography>
                                          <Box
                                            sx={{
                                              gridColumn: '1 / -1',
                                              height: 4,
                                              borderRadius: '2px',
                                              bgcolor: colors.borderSoft,
                                              overflow: 'hidden',
                                            }}
                                          >
                                            <Box
                                              sx={{
                                                height: '100%',
                                                borderRadius: '2px',
                                                width:
                                                  Math.round((entry.count / segMax) * 100) + '%',
                                                minWidth: entry.count > 0 ? 2 : 0,
                                                bgcolor: 'primary.main',
                                              }}
                                            />
                                          </Box>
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
                        <Box sx={{ mt: 2.5 }}>
                          <MonoLabel sx={{ fontSize: 9.5 }}>
                            Why SMEs answered this way — in their words
                          </MonoLabel>
                          <Stack spacing={0.75} sx={{ mt: 1 }}>
                            {item.rationales.map((rationale, rationaleIndex) => (
                              <Box
                                key={rationaleIndex}
                                sx={{
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: '6px',
                                  bgcolor: colors.surfaceSubtle,
                                  px: 1.5,
                                  py: 1,
                                  fontSize: 12.5,
                                  lineHeight: 1.6,
                                  color: 'text.secondary',
                                }}
                              >
                                “{rationale}”
                              </Box>
                            ))}
                          </Stack>
                        </Box>
                      ) : null}

                      {item.perspectives.length > 0 ? (
                        <Box sx={{ mt: 2.5 }}>
                          <MonoLabel sx={{ fontSize: 9.5 }}>
                            Other perspectives — from voice debates
                          </MonoLabel>
                          <Stack spacing={1} sx={{ mt: 1 }}>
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
                                    border: '1px solid',
                                    borderColor: 'divider',
                                    borderRadius: '6px',
                                    bgcolor: colors.surfaceSubtle,
                                    px: 1.5,
                                    py: 1.25,
                                  }}
                                >
                                  <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}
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
                                      <MonoLabel sx={{ fontSize: 9 }}>
                                        Initial: {String(perspective.initialValue)} → After
                                        discussion: {String(perspective.postValue)}
                                      </MonoLabel>
                                    ) : null}
                                  </Stack>
                                  <Typography
                                    sx={{
                                      mt: 0.75,
                                      fontSize: 12.5,
                                      lineHeight: 1.6,
                                      color: 'text.secondary',
                                    }}
                                  >
                                    <strong>Counterpoint raised:</strong> “
                                    {perspective.counterpoint}”
                                  </Typography>
                                  <Typography
                                    sx={{
                                      mt: 0.4,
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
                                        mt: 0.4,
                                        fontSize: 12.5,
                                        lineHeight: 1.6,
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
                  )
                })}

                {summary.voiceEvidence.length > 0 ? (
                  <Box
                    sx={{
                      mt: 1,
                      pt: 2.75,
                      borderTop: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <MonoLabel sx={{ fontSize: 9.5 }}>Quotes from voice interviews</MonoLabel>
                    <Typography
                      sx={{
                        mt: 0.75,
                        fontSize: 12,
                        lineHeight: 1.6,
                        color: 'text.secondary',
                      }}
                    >
                      What SMEs explained aloud, shown without names. Use these to understand the
                      numbers above — not as votes.
                    </Typography>
                    <Stack spacing={0.75} sx={{ mt: 1.25 }}>
                      {summary.voiceEvidence.map((quote, quoteIndex) => (
                        <Box
                          key={quoteIndex}
                          sx={{
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: '6px',
                            bgcolor: colors.surfaceSubtle,
                            px: 1.5,
                            py: 1,
                            fontSize: 12.5,
                            lineHeight: 1.6,
                            color: 'text.secondary',
                          }}
                        >
                          “{quote}”
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                ) : null}
              </Box>
            </Box>
          )}
        </Panel>
      </Box>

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
    </Box>
  )
}
