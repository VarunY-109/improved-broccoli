import AddIcon from '@mui/icons-material/Add'
import {
  Alert,
  Box,
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { EmptyState, Metric, MonoLabel, Panel, Stamp } from '../../components/ui'
import { deriveSignalBrief, verdictLabel } from '../../lib/analysis'
import { audienceSummary, isEmptyAudience } from '../../lib/profileOptions'
import type { SignalVerdict } from '../../lib/analysis'
import { colors, fonts } from '../../theme'
import type { Assessment, AssessmentSummary } from '../../types'
import { SignalBrief } from './SignalBrief'

type SegmentView = 'overall' | 'experience' | 'ai' | 'domain' | 'function' | 'region'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function QuestionnairesTab({
  assessments,
  summary,
  isLoading,
  error,
  onSelect,
  onNew,
}: {
  assessments: Assessment[]
  summary: AssessmentSummary | null
  isLoading: boolean
  error: string
  onSelect: (id: string) => void
  onNew: () => void
}) {
  const [segmentView, setSegmentView] = useState<SegmentView>('overall')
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
            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>All questionnaires</Typography>
            <MonoLabel sx={{ fontSize: 9.5 }}>
              {isLoading ? '…' : assessments.length + ' total'}
            </MonoLabel>
          </Box>
          {isLoading ? (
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

              <Box sx={{ px: { xs: 2.25, md: 3 }, pt: 2.5 }}>
                <SignalBrief summary={summary} />
              </Box>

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
                          <Metric label="N" value={String(item.total)} />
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
    </Box>
  )
}
