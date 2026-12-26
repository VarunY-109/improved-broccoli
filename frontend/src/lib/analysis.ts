import type { AssessmentSummary, QuestionSummary, SegmentSummary } from '../types'

export type SignalVerdict = 'aligned' | 'leaning' | 'fault-line'

export interface SegmentGap {
  dimension: 'experience' | 'ai'
  label: string
  segmentA: string
  valueA: number
  segmentB: string
  valueB: number
  delta: number
}

export interface QuestionInsight {
  index: number
  questionId: string
  text: string
  type: 'mcq' | 'statement'
  total: number
  consensus: number
  verdict: SignalVerdict
  summaryLine: string
  gap: SegmentGap | null
  probe: string
}

export interface SignalBrief {
  totalResponses: number
  questionCount: number
  alignedCount: number
  leaningCount: number
  faultLineCount: number
  insights: QuestionInsight[]
  biggestGap: SegmentGap | null
  headline: string
  coverage: { label: string; count: number }[]
}

const verdictLabels: Record<SignalVerdict, string> = {
  aligned: 'Aligned',
  leaning: 'Leaning',
  'fault-line': 'Fault line',
}

export function verdictLabel(verdict: SignalVerdict): string {
  return verdictLabels[verdict]
}

function stdDev(values: number[]): number {
  if (values.length === 0) return 0
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / values.length
  return Math.sqrt(variance)
}

function statementInsight(
  item: QuestionSummary,
  index: number,
  gap: SegmentGap | null,
): QuestionInsight {
  const numeric = item.distribution.flatMap((entry) =>
    Array.from({ length: entry.count }, () => Number(entry.label)),
  )
  const spread = stdDev(numeric)
  const divergence = Math.min(1, spread / 2)
  const consensus = Number((1 - divergence).toFixed(3))
  const verdict: SignalVerdict = spread < 0.7 ? 'aligned' : spread < 1.15 ? 'leaning' : 'fault-line'
  const averageText = item.average !== null ? item.average.toFixed(1) : '—'
  const summaryLine =
    verdict === 'aligned'
      ? 'Strong agreement (avg ' + averageText + ' / 5, ' + stdDevLabel(spread) + ').'
      : verdict === 'leaning'
        ? 'Leaning toward agreement (avg ' + averageText + ' / 5, ' + stdDevLabel(spread) + ').'
        : 'Answers spread across the scale (avg ' +
          averageText +
          ' / 5, ' +
          stdDevLabel(spread) +
          ').'

  let probe: string
  if (gap) {
    probe =
      verdict === 'fault-line'
        ? 'Lead with this fault line: ' +
          gap.segmentA +
          ' (' +
          gap.valueA.toFixed(1) +
          ') and ' +
          gap.segmentB +
          ' (' +
          gap.valueB.toFixed(1) +
          ') read this differently. Ask each side to walk through a recent case where the difference shows up.'
        : 'When time allows, check whether ' +
          gap.segmentA +
          ' and ' +
          gap.segmentB +
          ' mean the same thing by this (gap of ' +
          gap.delta.toFixed(1) +
          ').'
  } else if (verdict === 'aligned') {
    probe =
      'Treat this as settled process. Ask what would have to change for it to stop being true.'
  } else {
    probe = 'Ask for a recent exception: where does this hold, and where did the workaround go?'
  }

  return {
    index,
    questionId: item.question.id,
    text: item.question.text,
    type: 'statement',
    total: item.total,
    consensus,
    verdict,
    summaryLine,
    gap,
    probe,
  }
}

function stdDevLabel(value: number): string {
  return 'σ ' + value.toFixed(2)
}

function mcqInsight(item: QuestionSummary, index: number, gap: SegmentGap | null): QuestionInsight {
  const sorted = [...item.distribution].sort((a, b) => b.count - a.count)
  const topShare = item.total > 0 ? sorted[0].count / item.total : 0
  const runnerUp = sorted[1]
  const verdict: SignalVerdict =
    topShare >= 0.6 ? 'aligned' : topShare >= 0.4 ? 'leaning' : 'fault-line'
  const consensus = Number(topShare.toFixed(3))
  const summaryLine =
    item.total === 0 || !sorted[0]
      ? 'No responses yet.'
      : verdict === 'aligned'
        ? Math.round(topShare * 100) + '% chose “' + sorted[0].label + '”.'
        : verdict === 'leaning'
          ? Math.round(topShare * 100) +
            '% chose “' +
            sorted[0].label +
            '”, with “' +
            (runnerUp?.label ?? '—') +
            '” close behind.'
          : 'Split: “' +
            sorted[0].label +
            '” (' +
            Math.round(topShare * 100) +
            '%) vs “' +
            (runnerUp?.label ?? '—') +
            '” (' +
            Math.round(item.total > 0 && runnerUp ? (runnerUp.count / item.total) * 100 : 0) +
            '%).'

  let probe: string
  if (gap) {
    probe =
      'Ask ' +
      gap.segmentA +
      ' and ' +
      gap.segmentB +
      ' to describe the cases behind their choice — the gap is ' +
      Math.round(gap.delta * 100) +
      ' points.'
  } else if (verdict === 'fault-line') {
    probe =
      'The room is split. Ask what kind of case pushes someone into “' +
      (runnerUp?.label ?? 'the other option') +
      '” instead of “' +
      (sorted[0]?.label ?? 'the leading option') +
      '”.'
  } else {
    probe = 'Confirm the path behind this answer with one concrete example, then move on.'
  }

  return {
    index,
    questionId: item.question.id,
    text: item.question.text,
    type: 'mcq',
    total: item.total,
    consensus,
    verdict,
    summaryLine,
    gap,
    probe,
  }
}

function bestGap(
  item: QuestionSummary,
  segments: SegmentSummary[],
  dimension: 'experience' | 'ai',
): SegmentGap | null {
  if (item.question.type === 'statement') {
    const populated = segments.filter(
      (segment) => segment.total > 0 && segment.average !== null,
    ) as (SegmentSummary & { average: number })[]
    let best: SegmentGap | null = null
    for (let i = 0; i < populated.length; i++) {
      for (let j = i + 1; j < populated.length; j++) {
        const delta = Math.abs(populated[i].average - populated[j].average)
        if (!best || delta > best.delta) {
          best = {
            dimension,
            label: dimension === 'experience' ? 'Years of experience' : 'AI familiarity',
            segmentA: populated[i].label,
            valueA: populated[i].average,
            segmentB: populated[j].label,
            valueB: populated[j].average,
            delta,
          }
        }
      }
    }
    return best && best.delta >= 0.25 ? best : null
  }

  const populated = segments.filter((segment) => segment.total > 0)
  if (populated.length < 2) return null
  const share = (segment: SegmentSummary, label: string): number => {
    const entry = segment.distribution.find((option) => option.label === label)
    return segment.total > 0 ? (entry?.count ?? 0) / segment.total : 0
  }
  const topLabel = [...item.distribution].sort((a, b) => b.count - a.count)[0]?.label
  if (!topLabel) return null
  let best: SegmentGap | null = null
  for (let i = 0; i < populated.length; i++) {
    for (let j = i + 1; j < populated.length; j++) {
      const valueA = share(populated[i], topLabel)
      const valueB = share(populated[j], topLabel)
      const delta = Math.abs(valueA - valueB)
      if (!best || delta > best.delta) {
        best = {
          dimension,
          label: dimension === 'experience' ? 'Years of experience' : 'AI familiarity',
          segmentA: populated[i].label,
          valueA,
          valueB,
          segmentB: populated[j].label,
          delta,
        }
      }
    }
  }
  return best && best.delta >= 0.2 ? best : null
}

export function deriveSignalBrief(summary: AssessmentSummary): SignalBrief {
  const insights: QuestionInsight[] = summary.questions.map((item, index) => {
    const experienceGap = bestGap(item, item.segments.byExperience, 'experience')
    const aiGap = bestGap(item, item.segments.byAiExperience, 'ai')
    const gap = !experienceGap
      ? aiGap
      : !aiGap
        ? experienceGap
        : item.question.type === 'statement'
          ? aiGap.delta > experienceGap.delta
            ? aiGap
            : experienceGap
          : aiGap.delta > experienceGap.delta
            ? aiGap
            : experienceGap
    return item.question.type === 'mcq'
      ? mcqInsight(item, index, gap)
      : statementInsight(item, index, gap)
  })

  const alignedCount = insights.filter((insight) => insight.verdict === 'aligned').length
  const leaningCount = insights.filter((insight) => insight.verdict === 'leaning').length
  const faultLineCount = insights.filter((insight) => insight.verdict === 'fault-line').length
  const rankedGaps = insights
    .map((insight) => insight.gap)
    .filter((gap): gap is SegmentGap => gap !== null)
    .sort((a, b) => b.delta - a.delta)
  const biggestGap = rankedGaps[0] ?? null

  const coverage = [
    ...(summary.questions[0]?.segments.byExperience.map((segment) => ({
      label: segment.label,
      count: segment.total,
    })) ?? []),
  ]

  const biggestGapQuestion = biggestGap
    ? insights.find((insight) => insight.gap === biggestGap)
    : undefined
  const headline =
    summary.totalSubmissions === 0
      ? 'No responses yet. Share the questionnaire with a few SMEs to draw the first read-out.'
      : faultLineCount > 0
        ? faultLineCount +
          ' of ' +
          insights.length +
          ' questions ' +
          (faultLineCount === 1 ? 'shows' : 'show') +
          ' a fault line in the room' +
          (biggestGap && biggestGapQuestion
            ? '; the widest gap is between ' +
              biggestGap.segmentA +
              ' and ' +
              biggestGap.segmentB +
              ' on question ' +
              (biggestGapQuestion.index + 1) +
              '.'
            : '.')
        : alignedCount === insights.length
          ? (insights.length === 1
              ? 'The single question shows agreement'
              : 'All ' + insights.length + ' questions show agreement') +
            ' — the process is settled as described.'
          : 'Mostly aligned, with a few questions still leaning. No hard fault lines yet.'

  return {
    totalResponses: summary.totalSubmissions,
    questionCount: insights.length,
    alignedCount,
    leaningCount,
    faultLineCount,
    insights,
    biggestGap,
    headline,
    coverage,
  }
}

export function buildBriefingMarkdown(summary: AssessmentSummary, brief: SignalBrief): string {
  const lines: string[] = []
  const assessment = summary.assessment
  lines.push('# ' + assessment.title)
  lines.push('')
  lines.push(assessment.description)
  lines.push('')
  lines.push('## Read-out')
  lines.push('')
  lines.push('- Responses: ' + summary.totalSubmissions)
  lines.push('- Questions: ' + brief.questionCount)
  lines.push(
    '- Signal: ' +
      brief.alignedCount +
      ' aligned · ' +
      brief.leaningCount +
      ' leaning · ' +
      brief.faultLineCount +
      ' fault lines',
  )
  if (brief.biggestGap) {
    lines.push(
      '- Widest gap: ' +
        brief.biggestGap.segmentA +
        ' vs ' +
        brief.biggestGap.segmentB +
        ' (' +
        brief.biggestGap.label +
        ')',
    )
  }
  if (summary.submissionsByExperience.length > 0) {
    lines.push('')
    lines.push('### Who responded')
    lines.push('')
    lines.push('| Years | AI familiarity | Submitted |')
    lines.push('|---|---|---|')
    for (const row of summary.submissionsByExperience) {
      lines.push(
        '| ' +
          row.yearsExperience +
          ' | ' +
          row.aiToolExperience +
          ' | ' +
          row.submittedAt.slice(0, 10) +
          ' |',
      )
    }
  }
  lines.push('')
  lines.push('## Questions')
  for (const insight of brief.insights) {
    const item = summary.questions[insight.index]
    lines.push('')
    lines.push('### ' + (insight.index + 1) + '. ' + insight.text)
    lines.push('')
    lines.push('- Type: ' + (insight.type === 'mcq' ? 'Multiple choice' : 'Rating 1–5'))
    lines.push('- Verdict: ' + verdictLabel(insight.verdict))
    lines.push('- Summary: ' + insight.summaryLine)
    lines.push('- Responses: ' + insight.total)
    if (item?.average !== null && item?.average !== undefined) {
      lines.push(
        '- Average: ' + item.average + ' / 5 · Agree 4–5: ' + (item.agreePercent ?? '—') + '%',
      )
    }
    if (item && item.distribution.length > 0) {
      lines.push(
        '- Distribution: ' +
          item.distribution.map((entry) => entry.label + ' (' + entry.count + ')').join(', '),
      )
    }
    if (item) {
      const populatedExperience = item.segments.byExperience.filter((segment) => segment.total > 0)
      if (populatedExperience.length > 0) {
        lines.push(
          '- By experience: ' +
            populatedExperience
              .map(
                (segment) =>
                  segment.label +
                  ' n=' +
                  segment.total +
                  (segment.average !== null ? ' avg ' + segment.average : ''),
              )
              .join(' · '),
        )
      }
      const populatedAi = item.segments.byAiExperience.filter((segment) => segment.total > 0)
      if (populatedAi.length > 0) {
        lines.push(
          '- By AI familiarity: ' +
            populatedAi
              .map(
                (segment) =>
                  segment.label +
                  ' n=' +
                  segment.total +
                  (segment.average !== null ? ' avg ' + segment.average : ''),
              )
              .join(' · '),
        )
      }
      if (item.rationales.length > 0) {
        lines.push('- In their words:')
        for (const rationale of item.rationales) {
          lines.push('  > ' + rationale)
        }
      }
      if (item.perspectives.length > 0) {
        lines.push('- Voice interview notes:')
        for (const perspective of item.perspectives) {
          lines.push(
            '  - [' +
              perspective.stance +
              '] Counterpoint: ' +
              perspective.counterpoint +
              ' → Response: ' +
              perspective.responseSummary +
              (perspective.conditions ? ' (applies when: ' + perspective.conditions + ')' : ''),
          )
        }
      }
    }
    lines.push('- Suggested probe: ' + insight.probe)
  }
  if (summary.voiceEvidence.length > 0) {
    lines.push('')
    lines.push('## Quotes from voice interviews')
    lines.push('')
    for (const quote of summary.voiceEvidence) {
      lines.push('> ' + quote)
      lines.push('')
    }
  }
  lines.push('')
  lines.push('---')
  lines.push(
    'Generated by ExpertSignal from ' + summary.totalSubmissions + ' independent responses.',
  )
  return lines.join('\n')
}
