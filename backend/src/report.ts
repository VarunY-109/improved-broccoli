import { PROFILE_DOMAINS, PROFILE_FUNCTIONS, PROFILE_REGIONS } from './profile'
import { analyzeQuestionText } from './questionQuality'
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
    domain?: string | null
    functionArea?: string | null
    region?: string | null
    site?: string | null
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
      domain: submission.domain,
      functionArea: submission.functionArea,
      region: submission.region,
      site: submission.site,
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

// ---------- Dashboard bias / quality analysis ----------

export interface BiasFlag {
  category: 'design' | 'sample' | 'response' | 'analysis'
  severity: 'low' | 'medium' | 'high'
  title: string
  detail: string
}

export interface ResponseQuality {
  totalResponses: number
  straightLiners: number
  acquiescent: number
  centralTendency: number
  extremeResponders: number
  missingRationales: number
}

export interface SimpsonFlag {
  questionId: string
  questionText: string
  detail: string
}

export interface DashboardAnalysis {
  biasFlags: BiasFlag[]
  responseQuality: ResponseQuality
  simpsonParadox: SimpsonFlag[]
}

function statementValues(submission: Submission, questionId: string): number | null {
  const value = submission.answers[questionId]
  if (value === undefined) return null
  const numeric = Number(value)
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= 5 ? numeric : null
}

export function analyzeAssessment(
  summary: AssessmentSummaryPayload,
  submissions: Submission[],
): DashboardAnalysis {
  const biasFlags: BiasFlag[] = []
  const statementQuestions = summary.questions.filter((item) => item.question.type === 'statement')

  // Design flags from question wording.
  for (const [index, item] of summary.questions.entries()) {
    for (const flag of analyzeQuestionText(item.question.text, item.question.type)) {
      if (flag.severity === 'warning') {
        biasFlags.push({
          category: 'design',
          severity: 'medium',
          title: 'Question ' + (index + 1) + ': ' + flag.message.split(' — ')[0],
          detail: flag.message,
        })
      }
    }
  }

  // Sample flags.
  if (summary.totalSubmissions > 0 && summary.totalSubmissions < 8) {
    biasFlags.push({
      category: 'sample',
      severity: 'medium',
      title: 'Small overall sample (n=' + summary.totalSubmissions + ')',
      detail:
        'With fewer than 8 responses, percentages move a lot from one person. Treat differences as directional.',
    })
  }
  const smallSegments = new Set<string>()
  for (const item of summary.questions) {
    for (const [dimension, segments] of Object.entries(item.segments)) {
      for (const segment of segments) {
        if (segment.total > 0 && segment.total < 3) {
          smallSegments.add(dimension + ':' + segment.label + ' (n=' + segment.total + ')')
        }
      }
    }
  }
  for (const entry of [...smallSegments].slice(0, 6)) {
    biasFlags.push({
      category: 'sample',
      severity: 'low',
      title: 'Small segment sample — ' + entry.split(':')[1],
      detail:
        'Segments with fewer than 3 responses are unstable; avoid drawing conclusions from them.',
    })
  }

  // Response-style flags.
  const statementIds = statementQuestions.map((item) => item.question.id)
  let straightLiners = 0
  let acquiescent = 0
  let centralTendency = 0
  let extremeResponders = 0
  let missingRationales = 0
  for (const submission of submissions) {
    if (Object.values(submission.rationales).every((text) => !text.trim())) missingRationales++
    const values = statementIds
      .map((id) => statementValues(submission, id))
      .filter((value): value is number => value !== null)
    if (values.length < 3) continue
    if (new Set(values).size === 1) straightLiners++
    if (values.filter((value) => value >= 4).length / values.length >= 0.8) acquiescent++
    if (values.filter((value) => value === 3).length / values.length >= 0.6) centralTendency++
    if (values.every((value) => value === 1 || value === 5)) extremeResponders++
  }
  if (straightLiners > 0) {
    biasFlags.push({
      category: 'response',
      severity: 'high',
      title: straightLiners + ' response(s) straight-lined the rating questions',
      detail:
        'Giving every statement the same score can be satisficing rather than a genuine view. Weigh those responses lightly.',
    })
  }
  if (acquiescent > 0) {
    biasFlags.push({
      category: 'response',
      severity: 'medium',
      title: acquiescent + ' response(s) show acquiescence (agreeing with almost every statement)',
      detail: 'Acquiescence can inflate agreement; check whether item wording invites yes-saying.',
    })
  }
  if (centralTendency > 0) {
    biasFlags.push({
      category: 'response',
      severity: 'low',
      title: centralTendency + ' response(s) clustered on the neutral midpoint',
      detail: 'Central tendency can mask real disagreement; compare their rationales.',
    })
  }
  if (extremeResponders > 0) {
    biasFlags.push({
      category: 'response',
      severity: 'low',
      title: extremeResponders + ' response(s) used only the extreme ends of the scale',
      detail: 'Extreme response style can exaggerate spreads.',
    })
  }
  if (submissions.length > 0 && missingRationales / submissions.length >= 0.5) {
    biasFlags.push({
      category: 'response',
      severity: 'low',
      title: 'Most responses have no written rationale',
      detail:
        'Numbers show what happened, not why. Ask for short rationales or use voice interviews.',
    })
  }

  // Simpson's paradox / mix-effect detector.
  const simpsonParadox: SimpsonFlag[] = []
  for (const item of summary.questions) {
    if (item.question.type !== 'statement' || item.average === null || item.total < 4) continue
    const dimensionGroups: [string, SegmentSummary[]][] = [
      ['years of experience', item.segments.byExperience],
      ['AI familiarity', item.segments.byAiExperience],
      ['region', item.segments.byRegion],
    ]
    for (const [dimensionLabel, segments] of dimensionGroups) {
      const populated = segments.filter(
        (segment) => segment.total >= 2 && segment.average !== null,
      ) as (SegmentSummary & { average: number })[]
      if (populated.length < 2) continue
      const overall = item.average
      const minSeg = [...populated].sort((a, b) => a.average - b.average)[0]
      const maxSeg = [...populated].sort((a, b) => b.average - a.average)[0]
      const overallHigh = overall >= 3.5
      const overallLow = overall <= 2.5
      const reversalHigh = overallHigh && minSeg.average <= 2.5
      const reversalLow = overallLow && maxSeg.average >= 3.5
      if (reversalHigh || reversalLow) {
        simpsonParadox.push({
          questionId: item.question.id,
          questionText: item.question.text,
          detail:
            'Overall average is ' +
            overall.toFixed(1) +
            ' / 5, but by ' +
            dimensionLabel +
            ' the segments range from ' +
            minSeg.label +
            ' (' +
            minSeg.average.toFixed(1) +
            ', n=' +
            minSeg.total +
            ') to ' +
            maxSeg.label +
            ' (' +
            maxSeg.average.toFixed(1) +
            ', n=' +
            maxSeg.total +
            '). Segment mix can reverse the overall read.',
        })
        biasFlags.push({
          category: 'analysis',
          severity: 'high',
          title: 'Possible mix effect / Simpson’s paradox on: ' + item.question.text,
          detail:
            'Overall average hides a segment reversal by ' +
            dimensionLabel +
            ' (' +
            minSeg.label +
            ' ' +
            minSeg.average.toFixed(1) +
            ' vs ' +
            maxSeg.label +
            ' ' +
            maxSeg.average.toFixed(1) +
            ').',
        })
        break
      }
    }
  }

  return {
    biasFlags,
    responseQuality: {
      totalResponses: submissions.length,
      straightLiners,
      acquiescent,
      centralTendency,
      extremeResponders,
      missingRationales,
    },
    simpsonParadox,
  }
}
