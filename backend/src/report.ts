import { PROFILE_DOMAINS, PROFILE_FUNCTIONS, PROFILE_REGIONS } from './profile'
import { listSubmissions, listVoiceEvidenceQuotes, listVoicePerspectives } from './store'
import type { Assessment, Question, Submission } from './types'

export interface SegmentSummary {
  label: string
  total: number
  distribution: { label: string; count: number }[]
  average: number | null
  agreePercent: number | null
}

export interface QuestionSummary {
  question: Question
  total: number
  distribution: { label: string; count: number }[]
  average: number | null
  agreePercent: number | null
  rationales: string[]
  segments: {
    byExperience: SegmentSummary[]
    byAiExperience: SegmentSummary[]
    byDomain: SegmentSummary[]
    byFunction: SegmentSummary[]
    byRegion: SegmentSummary[]
  }
}

export interface AssessmentSummaryPayload {
  assessment: Assessment
  totalSubmissions: number
  questions: QuestionSummary[]
  voiceEvidence: string[]
  submissionsByExperience: {
    yearsExperience: number
    aiToolExperience: string
    submittedAt: string
  }[]
}

function summarizeQuestionBase(
  question: Question,
  submissions: Submission[],
): Omit<QuestionSummary, 'segments' | 'rationales'> {
  const values = submissions
    .map((submission) => submission.answers[question.id])
    .filter((value) => value !== undefined)
  if (question.type === 'mcq') {
    return {
      question,
      total: values.length,
      distribution: question.options.map((option) => ({
        label: option,
        count: values.filter((value) => value === option).length,
      })),
      average: null,
      agreePercent: null,
    }
  }
  const numericValues = values.map(Number)
  const agreeCount = numericValues.filter((value) => value >= 4).length
  return {
    question,
    total: values.length,
    distribution: [1, 2, 3, 4, 5].map((score) => ({
      label: String(score),
      count: numericValues.filter((value) => value === score).length,
    })),
    average:
      numericValues.length > 0
        ? Math.round(
            (numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length) * 100,
          ) / 100
        : null,
    agreePercent:
      numericValues.length > 0 ? Math.round((agreeCount / numericValues.length) * 100) : null,
  }
}

function distinctSegments(
  question: Question,
  submissions: Submission[],
  pick: (submission: Submission) => string | null,
  preferredOrder: readonly string[],
): SegmentSummary[] {
  const present = new Set(submissions.map(pick).filter((value): value is string => Boolean(value)))
  const labels = [
    ...preferredOrder.filter((label) => present.has(label)),
    ...[...present].filter((label) => !preferredOrder.includes(label as never)),
  ]
  return labels.map((label) => {
    const subset = submissions.filter((submission) => pick(submission) === label)
    const result = summarizeQuestionBase(question, subset)
    return {
      label,
      total: result.total,
      distribution: result.distribution,
      average: result.average,
      agreePercent: result.agreePercent,
    }
  })
}

function summarizeWithSegments(question: Question, submissions: Submission[]): QuestionSummary {
  const base = summarizeQuestionBase(question, submissions)
  const segment = (label: string, subset: Submission[]): SegmentSummary => {
    const result = summarizeQuestionBase(question, subset)
    return {
      label,
      total: result.total,
      distribution: result.distribution,
      average: result.average,
      agreePercent: result.agreePercent,
    }
  }
  return {
    ...base,
    rationales: submissions
      .map((submission) => submission.rationales[question.id]?.trim())
      .filter((text): text is string => Boolean(text)),
    segments: {
      byDomain: distinctSegments(question, submissions, (s) => s.domain, PROFILE_DOMAINS),
      byFunction: distinctSegments(question, submissions, (s) => s.functionArea, PROFILE_FUNCTIONS),
      byRegion: distinctSegments(question, submissions, (s) => s.region, PROFILE_REGIONS),
      byExperience: [
        segment(
          '0-4 years',
          submissions.filter((s) => s.yearsExperience <= 4),
        ),
        segment(
          '5-9 years',
          submissions.filter((s) => s.yearsExperience >= 5 && s.yearsExperience <= 9),
        ),
        segment(
          '10+ years',
          submissions.filter((s) => s.yearsExperience >= 10),
        ),
      ],
      byAiExperience: (['none', 'basic', 'regular', 'advanced'] as const).map((level) =>
        segment(
          level,
          submissions.filter((s) => s.aiToolExperience === level),
        ),
      ),
    },
  }
}

export async function buildAssessmentSummary(
  assessment: Assessment,
): Promise<AssessmentSummaryPayload> {
  const submissions = await listSubmissions(assessment.id)
  const perspectives = await listVoicePerspectives(assessment.id)
  const perspectivesByQuestion = new Map<string, typeof perspectives>()
  for (const perspective of perspectives) {
    const list = perspectivesByQuestion.get(perspective.questionId) ?? []
    list.push(perspective)
    perspectivesByQuestion.set(perspective.questionId, list)
  }
  return {
    assessment,
    totalSubmissions: submissions.length,
    questions: assessment.questions.map((question) => ({
      ...summarizeWithSegments(question, submissions),
      perspectives: (perspectivesByQuestion.get(question.id) ?? []).map((perspective) => ({
        counterpoint: perspective.counterpoint,
        responseSummary: perspective.responseSummary,
        stance: perspective.stance,
        conditions: perspective.conditions,
        initialValue: perspective.initialValue,
        postValue: perspective.postValue,
        createdAt: perspective.createdAt,
      })),
    })) as QuestionSummary[],
    voiceEvidence: await listVoiceEvidenceQuotes(assessment.id),
    submissionsByExperience: submissions.map((submission) => ({
      yearsExperience: submission.yearsExperience,
      aiToolExperience: submission.aiToolExperience,
      submittedAt: submission.submittedAt,
    })),
  }
}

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
}

function stdDev(values: number[]): number {
  if (values.length === 0) return 0
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / values.length
  return Math.sqrt(variance)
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

export function deriveSignalBrief(summary: AssessmentSummaryPayload): SignalBrief {
  const insights: QuestionInsight[] = summary.questions.map((item, index) => {
    const experienceGap = bestGap(item, item.segments.byExperience, 'experience')
    const aiGap = bestGap(item, item.segments.byAiExperience, 'ai')
    const gap =
      !experienceGap || (aiGap && aiGap.delta > experienceGap.delta) ? aiGap : experienceGap
    if (item.question.type === 'mcq') {
      const sorted = [...item.distribution].sort((a, b) => b.count - a.count)
      const topShare = item.total > 0 ? sorted[0].count / item.total : 0
      const runnerUp = sorted[1]
      const verdict: SignalVerdict =
        topShare >= 0.6 ? 'aligned' : topShare >= 0.4 ? 'leaning' : 'fault-line'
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
                '”.'
      const probe = gap
        ? 'Ask ' +
          gap.segmentA +
          ' and ' +
          gap.segmentB +
          ' to describe the cases behind their choice — the gap is ' +
          Math.round(gap.delta * 100) +
          ' points.'
        : 'Ask for a recent case behind this answer and what would change it.'
      return {
        index,
        questionId: item.question.id,
        text: item.question.text,
        type: 'mcq',
        total: item.total,
        consensus: Number(topShare.toFixed(3)),
        verdict,
        summaryLine,
        gap,
        probe,
      }
    }
    const numeric = item.distribution.flatMap((entry) =>
      Array.from({ length: entry.count }, () => Number(entry.label)),
    )
    const spread = stdDev(numeric)
    const consensus = Number((1 - Math.min(1, spread / 2)).toFixed(3))
    const verdict: SignalVerdict =
      spread < 0.7 ? 'aligned' : spread < 1.15 ? 'leaning' : 'fault-line'
    const averageText = item.average !== null ? item.average.toFixed(1) : '—'
    const summaryLine =
      verdict === 'aligned'
        ? 'Strong agreement (avg ' + averageText + ' / 5, σ ' + spread.toFixed(2) + ').'
        : verdict === 'leaning'
          ? 'Leaning toward agreement (avg ' + averageText + ' / 5, σ ' + spread.toFixed(2) + ').'
          : 'Answers spread across the scale (avg ' +
            averageText +
            ' / 5, σ ' +
            spread.toFixed(2) +
            ').'
    const probe = gap
      ? verdict === 'fault-line'
        ? 'Lead with this fault line: ' +
          gap.segmentA +
          ' (' +
          gap.valueA.toFixed(1) +
          ') and ' +
          gap.segmentB +
          ' (' +
          gap.valueB.toFixed(1) +
          ') read this differently. Ask each side for a recent case.'
        : 'Check whether ' +
          gap.segmentA +
          ' and ' +
          gap.segmentB +
          ' mean the same thing by this (gap of ' +
          gap.delta.toFixed(1) +
          ').'
      : 'Ask for a recent exception: where does this hold, and where did the workaround go?'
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
  })
  const alignedCount = insights.filter((insight) => insight.verdict === 'aligned').length
  const leaningCount = insights.filter((insight) => insight.verdict === 'leaning').length
  const faultLineCount = insights.filter((insight) => insight.verdict === 'fault-line').length
  const biggestGap =
    insights
      .map((insight) => insight.gap)
      .filter((gap): gap is SegmentGap => gap !== null)
      .sort((a, b) => b.delta - a.delta)[0] ?? null
  const headline =
    summary.totalSubmissions === 0
      ? 'No responses yet.'
      : faultLineCount > 0
        ? faultLineCount +
          ' of ' +
          insights.length +
          ' questions show a fault line' +
          (biggestGap
            ? '; widest gap between ' + biggestGap.segmentA + ' and ' + biggestGap.segmentB + '.'
            : '.')
        : alignedCount === insights.length
          ? 'All questions show agreement.'
          : 'Mostly aligned, a few questions still leaning.'
  return {
    totalResponses: summary.totalSubmissions,
    questionCount: insights.length,
    alignedCount,
    leaningCount,
    faultLineCount,
    insights,
    biggestGap,
    headline,
  }
}
