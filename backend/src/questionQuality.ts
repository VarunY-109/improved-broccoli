export interface QuestionQualityFlag {
  code:
    | 'double-barrelled'
    | 'leading'
    | 'vague-frequency'
    | 'absolute-language'
    | 'too-long'
    | 'statement-scale'
  severity: 'info' | 'warning'
  message: string
}

const VAGUE_FREQUENCY =
  /\b(often|usually|regularly|frequently|rarely|sometimes|occasionally|generally|normally)\b/i
const ABSOLUTE = /\b(always|never|everyone|everybody|all of|none of|completely|totally)\b/i
const LEADING =
  /\b(don'?t you|isn'?t it|wouldn'?t you|obviously|clearly|surely|everyone knows|of course)\b/i

export function analyzeQuestionText(
  text: string,
  type: 'mcq' | 'statement',
): QuestionQualityFlag[] {
  const flags: QuestionQualityFlag[] = []
  const trimmed = text.trim()
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length

  if (/\b(and|or)\b/i.test(trimmed) && wordCount >= 14) {
    flags.push({
      code: 'double-barrelled',
      severity: 'warning',
      message:
        'Possible double-barrelled wording — asks about more than one idea. Split into separate questions.',
    })
  }
  if (LEADING.test(trimmed)) {
    flags.push({
      code: 'leading',
      severity: 'warning',
      message: 'Leading phrasing detected — neutral wording gets more honest answers.',
    })
  }
  if (VAGUE_FREQUENCY.test(trimmed)) {
    flags.push({
      code: 'vague-frequency',
      severity: 'info',
      message:
        'Vague frequency word (e.g. often/usually) — use a concrete time frame or defined options.',
    })
  }
  if (ABSOLUTE.test(trimmed)) {
    flags.push({
      code: 'absolute-language',
      severity: 'info',
      message:
        'Absolute wording (always/never/all) can invite agreement or disagreement for the wrong reason.',
    })
  }
  if (trimmed.length > 160) {
    flags.push({
      code: 'too-long',
      severity: 'info',
      message: 'Long question — shorter items are read more accurately and reduce satisficing.',
    })
  }
  if (type === 'statement') {
    flags.push({
      code: 'statement-scale',
      severity: 'info',
      message:
        'Rating statements can raise acquiescence bias; ask a question with item-specific labels when possible.',
    })
  }
  return flags
}

export interface QuestionnaireQualityCheck {
  questionIndex: number
  text: string
  flags: QuestionQualityFlag[]
}

export function checkQuestionnaireQuality(
  questions: { text: string; type: 'mcq' | 'statement' }[],
): { flags: QuestionnaireQualityCheck[]; totalFlags: number } {
  const flags = questions.map((question, index) => ({
    questionIndex: index,
    text: question.text,
    flags: analyzeQuestionText(question.text, question.type),
  }))
  return { flags, totalFlags: flags.reduce((sum, item) => sum + item.flags.length, 0) }
}
