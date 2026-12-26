import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DownloadIcon from '@mui/icons-material/Download'
import { Box, Button, Stack, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { buildBriefingMarkdown, deriveSignalBrief, verdictLabel } from '../../lib/analysis'
import type { QuestionInsight, SignalVerdict } from '../../lib/analysis'
import { colors, fonts } from '../../theme'
import type { AssessmentSummary } from '../../types'
import { MonoLabel, Stamp } from '../../components/ui'

const verdictColor: Record<SignalVerdict, string> = {
  aligned: colors.success,
  leaning: colors.lime,
  'fault-line': colors.brand,
}

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
  return Promise.resolve()
}

function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'expert-signal'
  )
}

function priority(insight: QuestionInsight): number {
  const base = insight.verdict === 'fault-line' ? 2 : insight.verdict === 'leaning' ? 1 : 0
  return base * 2 + (insight.gap ? 1 : 0)
}

export function SignalBrief({
  summary,
  onJumpToQuestion,
}: {
  summary: AssessmentSummary
  onJumpToQuestion?: (questionId: string) => void
}) {
  const brief = useMemo(() => deriveSignalBrief(summary), [summary])
  const [copiedProbe, setCopiedProbe] = useState<string | null>(null)
  const [copiedAll, setCopiedAll] = useState(false)

  const probes = useMemo(
    () =>
      [...brief.insights]
        .filter((insight) => insight.total > 0)
        .sort((a, b) => priority(b) - priority(a))
        .slice(0, 4),
    [brief.insights],
  )

  async function handleCopyProbe(insight: QuestionInsight) {
    await copyText(insight.probe)
    setCopiedProbe(insight.questionId)
    window.setTimeout(
      () => setCopiedProbe((current) => (current === insight.questionId ? null : current)),
      1800,
    )
  }

  async function handleCopyAll() {
    const text = probes
      .map((insight, index) => index + 1 + '. ' + insight.text + '\n   Probe: ' + insight.probe)
      .join('\n\n')
    await copyText(text)
    setCopiedAll(true)
    window.setTimeout(() => setCopiedAll(false), 1800)
  }

  function handleExport() {
    const markdown = buildBriefingMarkdown(summary, brief)
    downloadMarkdown(slugify(summary.assessment.title) + '-briefing.md', markdown)
  }

  return (
    <Box
      sx={{
        border: '1px solid ' + colors.ink,
        bgcolor: colors.surface,
        mb: 3,
      }}
    >
      <Box
        sx={{
          px: { xs: 2.25, md: 2.75 },
          py: 1.5,
          borderBottom: '1px solid ' + colors.border,
          bgcolor: colors.surfaceSubtle,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          flexWrap: 'wrap',
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
          <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em', color: colors.brand }}>
            Signal brief
          </MonoLabel>
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
            Computed from the responses — no names, no combined score.
          </Typography>
        </Stack>
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
        >
          {probes.length > 0 ? (
            <Button
              size="small"
              variant="text"
              startIcon={<ContentCopyIcon sx={{ fontSize: 15 }} />}
              onClick={() => void handleCopyAll()}
              sx={{ minHeight: 28, px: 1 }}
            >
              {copiedAll ? 'Probes copied' : 'Copy probes'}
            </Button>
          ) : null}
          <Button
            size="small"
            variant="outlined"
            startIcon={<DownloadIcon sx={{ fontSize: 15 }} />}
            onClick={handleExport}
            sx={{ minHeight: 28, px: 1.25 }}
          >
            Export briefing (.md)
          </Button>
        </Stack>
      </Box>

      <Box sx={{ px: { xs: 2.25, md: 2.75 }, py: 2.25 }}>
        <Typography
          sx={{
            fontFamily: fonts.display,
            fontSize: { xs: 18, md: 21 },
            fontWeight: 500,
            lineHeight: 1.35,
            letterSpacing: '-0.01em',
            color: colors.ink,
            maxWidth: '72ch',
          }}
        >
          {brief.headline}
        </Typography>

        {brief.totalResponses > 0 ? (
          <>
            <Stack
              direction="row"
              sx={{
                mt: 2,
                pt: 1.75,
                borderTop: '1px solid ' + colors.borderSoft,
                gap: { xs: 2, sm: 4 },
                flexWrap: 'wrap',
              }}
            >
              {(
                [
                  ['Aligned', brief.alignedCount, colors.success],
                  ['Leaning', brief.leaningCount, colors.warning],
                  ['Fault lines', brief.faultLineCount, colors.brand],
                ] as [string, number, string][]
              ).map(([label, count, color]) => (
                <Box key={label}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                    <Typography
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: 27,
                        fontWeight: 500,
                        lineHeight: 1,
                        color,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {count}
                    </Typography>
                    <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>{label}</MonoLabel>
                  </Stack>
                </Box>
              ))}
              {brief.coverage.some((segment) => segment.count > 0) ? (
                <Box sx={{ ml: { sm: 'auto' } }}>
                  <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>
                    Respondents by experience
                  </MonoLabel>
                  <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ mt: 0.5, flexWrap: 'wrap', rowGap: 0.5 }}
                  >
                    {brief.coverage
                      .filter((segment) => segment.count > 0)
                      .map((segment) => (
                        <Typography
                          key={segment.label}
                          sx={{ fontFamily: fonts.mono, fontSize: 10, color: 'text.secondary' }}
                        >
                          {segment.label}: {segment.count}
                        </Typography>
                      ))}
                  </Stack>
                </Box>
              ) : null}
            </Stack>

            <Box
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.1fr) minmax(0, 0.9fr)' },
                gap: { xs: 2.5, lg: 3.5 },
                alignItems: 'start',
              }}
            >
              <Box>
                <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>
                  Agreement map · click a question to jump
                </MonoLabel>
                <Box sx={{ mt: 1, borderTop: '1px solid ' + colors.ink }}>
                  {brief.insights.map((insight) => (
                    <Box
                      key={insight.questionId}
                      component="button"
                      type="button"
                      onClick={() => {
                        if (onJumpToQuestion) onJumpToQuestion(insight.questionId)
                        document
                          .getElementById('question-' + insight.questionId)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                      sx={{
                        all: 'unset',
                        boxSizing: 'border-box',
                        cursor: 'pointer',
                        width: '100%',
                        display: 'grid',
                        gridTemplateColumns: '72px minmax(0, 1fr) 108px',
                        gap: 1.5,
                        alignItems: 'center',
                        py: 1.15,
                        borderBottom: '1px solid ' + colors.borderSoft,
                        '&:hover': { bgcolor: colors.surfaceTint },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: colors.brand,
                          outlineOffset: -2,
                        },
                        '@media (max-width: 520px)': {
                          gridTemplateColumns: '1fr',
                          gap: 0.5,
                        },
                      }}
                    >
                      <Box>
                        <Stamp
                          label={verdictLabel(insight.verdict)}
                          color={verdictColor[insight.verdict]}
                          sx={{ display: 'inline-flex' }}
                        />
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          sx={{
                            fontSize: 12.5,
                            fontWeight: 500,
                            lineHeight: 1.4,
                            color: colors.ink,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {String(insight.index + 1).padStart(2, '0')} · {insight.text}
                        </Typography>
                        <Typography
                          sx={{
                            mt: 0.2,
                            fontSize: 11,
                            color: 'text.secondary',
                            display: { xs: 'none', sm: '-webkit-box' },
                            WebkitLineClamp: 1,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {insight.summaryLine}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Box
                          aria-hidden
                          sx={{
                            height: 4,
                            bgcolor: colors.surfaceTint,
                            position: 'relative',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              position: 'absolute',
                              inset: 0,
                              width: Math.round(insight.consensus * 100) + '%',
                              bgcolor: verdictColor[insight.verdict],
                            }}
                          />
                        </Box>
                        <MonoLabel sx={{ fontSize: 8.5, mt: 0.4, display: 'block' }}>
                          {insight.type === 'mcq'
                            ? 'top share ' + Math.round(insight.consensus * 100) + '%'
                            : 'agreement ' + Math.round(insight.consensus * 100) + '%'}
                        </MonoLabel>
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>

              <Box>
                <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>
                  Priority probes · what to ask next
                </MonoLabel>
                <Stack spacing={1.25} sx={{ mt: 1 }}>
                  {probes.map((insight, probeIndex) => (
                    <Box
                      key={insight.questionId}
                      sx={{
                        border: '1px solid ' + colors.border,
                        borderLeft: '2px solid ' + verdictColor[insight.verdict],
                        bgcolor: colors.surfaceSubtle,
                        p: 1.5,
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <MonoLabel sx={{ fontSize: 8.5, color: colors.brand }}>
                            Probe {String(probeIndex + 1).padStart(2, '0')} · Q{insight.index + 1}
                          </MonoLabel>
                          <Typography
                            sx={{
                              mt: 0.35,
                              fontSize: 12,
                              fontWeight: 600,
                              lineHeight: 1.45,
                              color: colors.ink,
                            }}
                          >
                            {insight.text}
                          </Typography>
                        </Box>
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => void handleCopyProbe(insight)}
                          sx={{
                            minHeight: 24,
                            minWidth: 0,
                            px: 0.75,
                            fontSize: 11,
                            color: colors.slate,
                            flexShrink: 0,
                          }}
                        >
                          {copiedProbe === insight.questionId ? 'Copied' : 'Copy'}
                        </Button>
                      </Stack>
                      <Typography
                        sx={{
                          mt: 0.6,
                          fontSize: 12,
                          lineHeight: 1.6,
                          color: 'text.secondary',
                        }}
                      >
                        {insight.probe}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </Box>
            </Box>
          </>
        ) : null}
      </Box>
    </Box>
  )
}
