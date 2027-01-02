import { z } from 'zod'
import { config } from './config'
import { HttpError } from './errors'

export interface GeneratedQuestionnaireDraft {
  title: string
  description: string
  questions: { type: 'mcq' | 'statement'; text: string; options: string[] }[]
}

const draftSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  questions: z
    .array(
      z.object({
        type: z.enum(['mcq', 'statement']),
        text: z.string().trim().min(5),
        options: z.array(z.string().trim().min(1)).optional(),
      }),
    )
    .min(4)
    .max(10),
})

interface ChatResponse {
  model?: string
  choices?: { message?: { content?: string } }[]
  error?: { message?: string }
}

// The only place the OpenRouter key is used. Server-side only.
export async function callOpenRouter(
  messages: { role: string; content: string }[],
  maxTokens: number,
  temperature = 0.3,
): Promise<{ reply: string; model: string }> {
  if (!config.openRouter.apiKey) {
    throw new HttpError(503, 'OPENROUTER_API_KEY is not configured on the backend')
  }
  const response = await fetch(config.openRouter.baseUrl + '/chat/completions', {
    signal: AbortSignal.timeout(60_000),
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.openRouter.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.openRouter.model,
      messages,
      max_tokens: maxTokens,
      temperature,
      reasoning: { effort: 'low' },
    }),
  })
  const json = (await response.json().catch(() => null)) as ChatResponse | null
  if (!response.ok) {
    throw new HttpError(
      502,
      'OpenRouter request failed: ' + (json?.error?.message ?? response.status),
    )
  }
  return {
    reply: json?.choices?.[0]?.message?.content ?? '',
    model: json?.model ?? config.openRouter.model,
  }
}

function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new HttpError(502, 'AI did not return a questionnaire. Please try again.')
  }
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown
  } catch {
    throw new HttpError(502, 'AI returned malformed output. Please try again.')
  }
}

// Voice transcripts must end up in English. Every final transcript fragment is
// normalised through the server-side OpenRouter configuration; already-English
// text comes back unchanged, other languages are translated. On error the
// original text is kept so conversation is never lost.
export async function translateToEnglish(text: string): Promise<string> {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  try {
    const result = await callOpenRouter(
      [
        {
          role: 'system',
          content:
            'You normalise interview transcript text to natural English. If the text is already English, return it unchanged. Otherwise translate it to natural English. Return only the resulting English text, with no notes or quotes.',
        },
        { role: 'user', content: trimmed },
      ],
      512,
      0,
    )
    const translated = result.reply.trim()
    // Strip accidental surrounding quotes the model may add.
    return translated.replace(/^["']|["']$/g, '').trim() || trimmed
  } catch {
    return trimmed
  }
}

// Generates a reviewable draft questionnaire from a process title + context
// blob. Callers (manual AI panel, ADO story) must let the FDE edit the draft.
export async function generateQuestionnaireDraft(
  processTitle: string,
  processContext: string,
): Promise<{ draft: GeneratedQuestionnaireDraft; model: string }> {
  const prompt = [
    'You design a short discovery questionnaire for subject matter experts (SMEs).',
    'An FDE (forward deployed engineer) will review and edit your draft before publishing, so favour clear,',
    'neutral questions an SME can answer from their own real cases in about five minutes total.',
    '',
    'Process title: ' + processTitle,
    'Process context provided by the FDE:',
    processContext,
    '',
    'Design 6 questions in total:',
    '- 3 MCQ questions about how the work actually happens (actual steps, workarounds,',
    '  exceptions, tools used, where judgement is needed). Each MCQ needs 3-5 short,',
    '  mutually exclusive options in plain language.',
    '- 3 statement questions the SME rates from 1 (strongly disagree) to 5 (strongly agree),',
    '  covering documentation accuracy, how common exceptions are, and automation suitability.',
    'Avoid leading questions. Avoid asking about AI hype; ask about the current real process.',
    'Where the context shows experts disagree, ask questions that surface the difference',
    '(e.g. by site, role or case type) instead of assuming one true process.',
    '',
    'Respond with ONLY a JSON object, no markdown fences, in exactly this shape:',
    '{"title": "<short questionnaire title>", "description": "<2-3 sentences telling SMEs to answer privately from their own experience, about 5 minutes>", "questions": [{"type": "mcq", "text": "...", "options": ["...", "..."]}, {"type": "statement", "text": "..."}]}',
  ].join('\n')

  const result = await callOpenRouter(
    [
      { role: 'system', content: 'You return only valid JSON matching the requested shape.' },
      { role: 'user', content: prompt },
    ],
    3072,
  )

  const parsed = draftSchema.safeParse(extractJsonObject(result.reply))
  if (!parsed.success) {
    throw new HttpError(502, 'AI returned an invalid questionnaire. Please try again.')
  }
  const questions = parsed.data.questions.map((question) => {
    if (question.type === 'mcq' && (!question.options || question.options.length < 2)) {
      throw new HttpError(502, 'AI returned an MCQ without enough options. Please try again.')
    }
    return {
      type: question.type,
      text: question.text,
      options: question.type === 'mcq' ? (question.options ?? []) : [],
    }
  })
  return {
    draft: {
      title: parsed.data.title?.trim() || processTitle,
      description:
        parsed.data.description?.trim() ||
        'Please answer privately from your own recent experience. This takes about five minutes.',
      questions,
    },
    model: result.model,
  }
}

const biasInsightsSchema = z.object({
  headline: z.string().trim().min(3).max(300),
  biasSignals: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        detail: z.string().trim().min(5).max(1200),
        severity: z.enum(['low', 'medium', 'high']),
      }),
    )
    .max(8)
    .default([]),
  segmentPatterns: z
    .array(
      z.object({
        segment: z.string().trim().min(1).max(160),
        observation: z.string().trim().min(3).max(800),
      }),
    )
    .max(10)
    .default([]),
  recommendations: z.array(z.string().trim().min(3).max(500)).max(8).default([]),
})

export async function generateBiasInsights(
  summary: unknown,
  signalBrief: unknown,
): Promise<{
  headline: string
  biasSignals: { title: string; detail: string; severity: 'low' | 'medium' | 'high' }[]
  segmentPatterns: { segment: string; observation: string }[]
  recommendations: string[]
  model: string
}> {
  const prompt = [
    'You analyse survey responses from subject matter experts for potential bias and misleading signals.',
    'Look for: small or missing segment samples, seniority/role anchoring, AI-familiarity skew, leading or double-barrelled questions, consensus masking outliers, selection bias, and gaps between experience/domain/region segments.',
    'Be specific and cite question numbers/segments from the data. Do not invent numbers.',
    'Respond with ONLY a JSON object, no markdown fences, in exactly this shape:',
    '{"headline":"<one-sentence read-out>","biasSignals":[{"title":"...","detail":"...","severity":"low|medium|high"}],"segmentPatterns":[{"segment":"...","observation":"..."}],"recommendations":["..."]}',
    '',
    'Assessment summary JSON:',
    JSON.stringify(summary).slice(0, 24000),
    '',
    'Deterministic signal brief JSON:',
    JSON.stringify(signalBrief).slice(0, 6000),
  ].join('\n')
  const result = await callOpenRouter(
    [
      { role: 'system', content: 'You return only valid JSON matching the requested shape.' },
      { role: 'user', content: prompt },
    ],
    2500,
    0.2,
  )
  const parsed = biasInsightsSchema.safeParse(extractJsonObject(result.reply))
  if (!parsed.success) {
    throw new HttpError(502, 'AI returned invalid bias insights. Please try again.')
  }
  return { ...parsed.data, model: result.model }
}

const responseOverviewSchema = z.object({
  headline: z.string().trim().min(3).max(300),
  executiveSummary: z.string().trim().min(10).max(1500),
  consensus: z.array(z.string().trim().min(3).max(400)).max(6).default([]),
  faultLines: z.array(z.string().trim().min(3).max(400)).max(6).default([]),
  segmentInsights: z.array(z.string().trim().min(3).max(400)).max(8).default([]),
  biasCaveats: z.array(z.string().trim().min(3).max(400)).max(6).default([]),
  nextProbes: z.array(z.string().trim().min(3).max(400)).max(6).default([]),
  evidenceQuotes: z.array(z.string().trim().min(3).max(500)).max(6).default([]),
})

export async function generateResponseOverview(
  summary: unknown,
  signalBrief: unknown,
  biasAnalysis: unknown,
): Promise<Omit<import('./types').AiResponseOverview, 'generatedAt' | 'submissionCount'>> {
  const prompt = [
    'You write an executive research read-out from a private SME questionnaire.',
    'Audience: a forward deployed engineer who must decide what to do next.',
    'Synthesise the response summary, deterministic Signal Brief and bias analysis below.',
    'Rules:',
    '- Be concrete and cite question numbers/segments; never invent numbers not present in the data.',
    '- Distinguish agreement from genuine disagreement; do not average away fault lines.',
    '- Mention sample-size, straight-lining, acquiescence or wording caveats where relevant.',
    '- Suggest specific next interview probes, not generic advice.',
    '- Quote at most a few short anonymised SME rationales for evidenceQuotes.',
    '- Respond with ONLY a JSON object, no markdown fences, in exactly this shape:',
    '{"headline":"<one-sentence read-out>","executiveSummary":"<2-4 sentences>","consensus":["..."],"faultLines":["..."],"segmentInsights":["..."],"biasCaveats":["..."],"nextProbes":["..."],"evidenceQuotes":["..."]}',
    '',
    'Response summary JSON:',
    JSON.stringify(summary).slice(0, 26000),
    '',
    'Signal Brief JSON:',
    JSON.stringify(signalBrief).slice(0, 7000),
    '',
    'Bias analysis JSON:',
    JSON.stringify(biasAnalysis).slice(0, 7000),
  ].join('\n')
  const result = await callOpenRouter(
    [
      { role: 'system', content: 'You return only valid JSON matching the requested shape.' },
      { role: 'user', content: prompt },
    ],
    3000,
    0.2,
  )
  const parsed = responseOverviewSchema.safeParse(extractJsonObject(result.reply))
  if (!parsed.success) {
    throw new HttpError(502, 'AI returned an invalid response overview. Please try again.')
  }
  return { ...parsed.data, model: result.model }
}
