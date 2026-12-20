import type { Server } from 'node:http'
import WebSocket, { WebSocketServer } from 'ws'
import { translateToEnglish } from '../ai'
import { config } from '../config'
import { logger } from '../logger'
import { consumeVoiceTicket } from '../sharedState'
import { getAssessmentById, getVoiceSession, pauseVoiceSession, resumeVoiceSession } from '../store'
import {
  appendVoiceTranscript,
  buildVoiceSystemPrompt,
  executeVoiceTool,
  getVoiceSessionState,
} from './sessionService'

// Browser <-> this bridge <-> Gemini Live.
// The bridge exists so (1) the Gemini key never leaves the backend and
// (2) tool calls execute server-side against the database, never trusting
// the browser. Audio itself is never stored — only transcript + answers.

interface GeminiInlinePart {
  inlineData?: { data?: string; mimeType?: string }
  text?: string
}

interface GeminiMessage {
  setupComplete?: unknown
  goAway?: unknown
  serverContent?: {
    inputTranscription?: { text?: string }
    outputTranscription?: { text?: string }
    modelTurn?: { parts?: GeminiInlinePart[] }
    turnComplete?: boolean
    generationComplete?: boolean
    interrupted?: boolean
  }
  toolCall?: {
    functionCalls?: { id?: string; name?: string; args?: unknown }[]
  }
}

interface BrowserMessage {
  type?: string
  data?: string
  mimeType?: string
  text?: string
  mode?: string
}

async function buildSetup(sessionId: string) {
  const session = await getVoiceSession(sessionId)
  const assessment = session ? await getAssessmentById(session.assessmentId) : undefined
  if (!session || !assessment) throw new Error('Voice session context missing')
  const smeName = 'the SME'
  const stateLines: string[] = []
  const answered = assessment.questions.filter(
    (question) => session.draftAnswers[question.id] !== undefined,
  )
  if (answered.length > 0) {
    stateLines.push(
      'Session state — already recorded answers (never ask these again): ' +
        answered
          .map(
            (question) => '"' + question.text + '" => ' + String(session.draftAnswers[question.id]),
          )
          .join(' | '),
    )
  }
  const nextQuestion = assessment.questions.find(
    (question) => session.draftAnswers[question.id] === undefined,
  )
  if (nextQuestion) {
    stateLines.push(
      'Current unanswered question: "' +
        nextQuestion.text +
        '"' +
        (nextQuestion.options.length > 0 ? ' Options: ' + nextQuestion.options.join(' | ') : ''),
    )
  }
  const systemText =
    buildVoiceSystemPrompt(assessment, smeName) +
    (stateLines.length > 0 ? '\n\n' + stateLines.join('\n') : '')
  return {
    setup: {
      model: 'models/' + config.gemini.liveModel,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: config.gemini.voiceName } },
        },
      },
      systemInstruction: { parts: [{ text: systemText }] },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      sessionResumption: {},
      tools: [
        {
          functionDeclarations: [
            {
              name: 'get_current_question',
              description: 'Get the next unanswered questionnaire question to ask aloud.',
              parameters: { type: 'OBJECT', properties: {} },
            },
            {
              name: 'search_question_context',
              description:
                'Search the questionnaire and attached ADO story material (description, comments, attachments) for snippets relevant to a query. Use to ground neutral probes; never read long extracts aloud.',
              parameters: {
                type: 'OBJECT',
                properties: { query: { type: 'STRING', description: 'Short keyword query' } },
                required: ['query'],
              },
            },
            {
              name: 'record_answer',
              description:
                'Record the SME confirmed answer for the current question. Only call after the SME explicitly confirmed your interpretation.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  questionId: { type: 'STRING' },
                  value: { description: 'MCQ option text, or statement score 1-5 / level words' },
                  confirmed: { type: 'BOOLEAN' },
                  rationale: {
                    type: 'STRING',
                    description: 'One-line summary of the SME reasoning',
                  },
                },
                required: ['questionId', 'value', 'confirmed'],
              },
            },
            {
              name: 'record_perspective',
              description:
                'Record a confirmed post-debate perspective after discussing a differing view on a question. Only call after the SME explicitly confirms your paraphrase.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  questionId: { type: 'STRING' },
                  counterpoint: {
                    type: 'STRING',
                    description:
                      'Brief neutral paraphrase of the contrasting view you raised, without names, roles or quotes',
                  },
                  responseSummary: {
                    type: 'STRING',
                    description:
                      'Neutral summary of how the SME responded, their reasoning and conditions',
                  },
                  stance: { type: 'STRING', enum: ['held', 'adjusted', 'conditional'] },
                  conditions: {
                    type: 'STRING',
                    description: 'When or under what circumstances their view applies',
                  },
                  updatedValue: {
                    type: 'STRING',
                    description:
                      'Only if the SME clearly lands on a specific new option or statement score',
                  },
                  confirmed: { type: 'BOOLEAN' },
                },
                required: ['questionId', 'counterpoint', 'responseSummary', 'stance', 'confirmed'],
              },
            },
            {
              name: 'get_interview_progress',
              description:
                'Get the current interview progress: answered count, remaining questions and current question.',
              parameters: { type: 'OBJECT', properties: {} },
            },
            {
              name: 'get_recorded_answer',
              description:
                'Read a previously recorded answer and rationale so the SME can review it. Omit ids to get the current question.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  questionId: { type: 'STRING' },
                  questionNumber: { type: 'INTEGER', description: '1-based question number' },
                },
              },
            },
            {
              name: 'revise_answer',
              description:
                'Correct a previously recorded answer. Only call after the SME explicitly confirms the corrected answer.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  questionId: { type: 'STRING' },
                  value: { description: 'Corrected MCQ option text or statement score 1-5' },
                  confirmed: { type: 'BOOLEAN' },
                  rationale: {
                    type: 'STRING',
                    description: 'Optional updated one-line rationale',
                  },
                },
                required: ['questionId', 'value', 'confirmed'],
              },
            },
            {
              name: 'get_prior_perspective',
              description:
                'Get anonymous differing prior views for a question when the SME asks what others said. Never reveal names, roles, counts or quotes.',
              parameters: {
                type: 'OBJECT',
                properties: {
                  questionId: {
                    type: 'STRING',
                    description: 'Optional; defaults to the current question',
                  },
                },
              },
            },
            {
              name: 'complete_questionnaire',
              description:
                'Submit the questionnaire. Only call after the SME explicitly confirms submission.',
              parameters: {
                type: 'OBJECT',
                properties: { confirmed: { type: 'BOOLEAN' } },
                required: ['confirmed'],
              },
            },
          ],
        },
      ],
    },
  }
}

async function buildStartMessage(sessionId: string): Promise<string> {
  const session = await getVoiceSession(sessionId)
  const assessment = session ? await getAssessmentById(session.assessmentId) : undefined
  if (!session || !assessment) {
    return 'Begin the voice interview now: greet me briefly, then ask the first question.'
  }
  const answered = assessment.questions.filter(
    (question) => session.draftAnswers[question.id] !== undefined,
  )
  if (answered.length === 0) {
    return 'Begin the voice interview now: greet me briefly, then ask the first question.'
  }
  const summary = answered
    .map((question) => '- ' + question.text + ' => ' + String(session.draftAnswers[question.id]))
    .join(' | ')
  return (
    'Resume the voice interview from where the SME left off. Do not repeat the greeting. ' +
    'These answers were already confirmed and must not be asked again: ' +
    summary +
    '. Call get_current_question and ask the next unanswered question. ' +
    'If every question is already answered, ask for confirmation to submit.'
  )
}

function handleClientConnection(
  client: WebSocket,
  sessionId: string,
  initialMode: 'voice' | 'text' = 'voice',
): void {
  const geminiUrl =
    'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' +
    config.gemini.apiKey
  const gemini = new WebSocket(geminiUrl)

  let userTranscriptBuffer = ''
  let assistantTranscriptBuffer = ''
  let closed = false
  let lastSmeActivity = Date.now()
  let silenceNudged = false
  let clientMode: 'voice' | 'text' = initialMode

  const NUDGE_AFTER_MS = 90_000
  const PAUSE_AFTER_MS = 5 * 60_000
  function noteSmeActivity(): void {
    lastSmeActivity = Date.now()
    silenceNudged = false
  }

  const timeout = setTimeout(
    () => {
      closeAll(1008, 'voice session time limit')
    },
    12 * 60 * 1000,
  )

  const silenceTimer = setInterval(() => {
    if (closed || gemini.readyState !== WebSocket.OPEN) return
    const idleMs = Date.now() - lastSmeActivity
    if (idleMs >= PAUSE_AFTER_MS) {
      sendToBrowser({
        type: 'session_paused',
        message:
          'Session paused after inactivity. You can resume later today from where you left off.',
      })
      void pauseVoiceSession(sessionId).catch((error) =>
        logger.warn({ err: error, sessionId }, 'voice pause failed'),
      )
      closeAll(1000, 'paused after inactivity')
      return
    }
    if (idleMs >= NUDGE_AFTER_MS && !silenceNudged) {
      silenceNudged = true
      try {
        gemini.send(
          JSON.stringify({
            clientContent: {
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: 'The SME has been silent for a while. In one short, warm sentence ask if they are still there and ready to continue. Do not move to a new question.',
                    },
                  ],
                },
              ],
              turnComplete: true,
            },
          }),
        )
      } catch {
        // Gemini socket not ready; the next interval will retry or pause.
      }
    }
  }, 5000)

  function sendToBrowser(payload: unknown): void {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(payload))
  }

  async function flushTranscripts(): Promise<void> {
    const rawUser = userTranscriptBuffer
    const rawAssistant = assistantTranscriptBuffer
    userTranscriptBuffer = ''
    assistantTranscriptBuffer = ''
    try {
      const finals: { role: 'sme' | 'assistant'; raw: string }[] = []
      if (rawUser.trim()) finals.push({ role: 'sme', raw: rawUser })
      if (rawAssistant.trim()) finals.push({ role: 'assistant', raw: rawAssistant })
      for (const item of finals) {
        const text = await translateToEnglish(item.raw)
        if (!text.trim()) continue
        const at = new Date().toISOString()
        await appendVoiceTranscript(sessionId, item.role, text)
        sendToBrowser({ type: 'transcript', role: item.role, text, at })
      }
    } catch (error) {
      logger.warn({ err: error, sessionId }, 'voice transcript flush failed')
    }
  }

  async function sendState(): Promise<void> {
    try {
      const session = await getVoiceSession(sessionId)
      const assessment = session ? await getAssessmentById(session.assessmentId) : undefined
      if (session && assessment)
        sendToBrowser({ type: 'state', state: getVoiceSessionState(session, assessment) })
    } catch (error) {
      logger.warn({ err: error, sessionId }, 'voice state send failed')
    }
  }

  function closeAll(code: number, reason: string): void {
    if (closed) return
    closed = true
    clearTimeout(timeout)
    clearInterval(silenceTimer)
    void flushTranscripts()
    if (gemini.readyState === WebSocket.OPEN) gemini.close(code, reason)
    if (client.readyState === WebSocket.OPEN) client.close(code, reason)
  }

  gemini.on('open', () => {
    void (async () => {
      try {
        gemini.send(JSON.stringify(await buildSetup(sessionId)))
      } catch {
        sendToBrowser({ type: 'error', error: 'Could not initialise the voice session.' })
        closeAll(1011, 'setup failed')
      }
    })()
  })

  gemini.on('message', (raw) => {
    let message: GeminiMessage
    try {
      message = JSON.parse(raw.toString()) as GeminiMessage
    } catch {
      return
    }

    if (message.setupComplete) {
      sendToBrowser({ type: 'ready' })
      void sendState()
      noteSmeActivity()
      // In text mode the first typed message starts the conversation; never
      // greet with unrequested audio/text before the SME sends something.
      if (clientMode === 'voice') {
        void (async () => {
          try {
            const startText = await buildStartMessage(sessionId)
            if (gemini.readyState === WebSocket.OPEN && !closed) {
              gemini.send(
                JSON.stringify({
                  clientContent: {
                    turns: [{ role: 'user', parts: [{ text: startText }] }],
                    turnComplete: true,
                  },
                }),
              )
            }
          } catch (error) {
            logger.warn({ err: error, sessionId }, 'voice start message failed')
          }
        })()
      }
      return
    }

    if (message.toolCall?.functionCalls) {
      const calls = message.toolCall.functionCalls
      void (async () => {
        const functionResponses = []
        for (const call of calls) {
          let result: Record<string, unknown>
          try {
            result = call.name
              ? await executeVoiceTool(sessionId, call.name, call.args ?? {})
              : { error: 'Missing tool name' }
          } catch (error) {
            result = { error: error instanceof Error ? error.message : 'Tool execution failed' }
          }
          functionResponses.push({ id: call.id ?? '', name: call.name ?? '', response: { result } })
        }
        gemini.send(JSON.stringify({ toolResponse: { functionResponses } }))
        void sendState()
        const session = await getVoiceSession(sessionId)
        if (session?.status === 'completed') {
          sendToBrowser({ type: 'session_completed' })
          setTimeout(() => closeAll(1000, 'completed'), 1500)
        }
      })()
      return
    }

    const content = message.serverContent
    if (!content) return

    if (content.inputTranscription?.text) {
      const chunk = content.inputTranscription.text
      userTranscriptBuffer += chunk
      if (chunk.trim()) noteSmeActivity()
      sendToBrowser({ type: 'transcript_delta', role: 'sme', text: chunk })
    }
    if (content.outputTranscription?.text) {
      const chunk = content.outputTranscription.text
      assistantTranscriptBuffer += chunk
      sendToBrowser({ type: 'transcript_delta', role: 'assistant', text: chunk })
    }

    if (content.interrupted) {
      void (async () => {
        await flushTranscripts()
        sendToBrowser({ type: 'interrupted' })
      })()
    }

    for (const part of content.modelTurn?.parts ?? []) {
      if (part.inlineData?.data && clientMode !== 'text') {
        sendToBrowser({
          type: 'audio',
          data: part.inlineData.data,
          mimeType: part.inlineData.mimeType ?? '',
        })
      }
    }

    if (content.turnComplete || content.generationComplete) {
      void (async () => {
        await flushTranscripts()
        sendToBrowser({ type: 'turn_complete' })
        await sendState()
      })()
    }

    if (message.goAway) sendToBrowser({ type: 'goaway' })
  })

  gemini.on('error', () => {
    sendToBrowser({ type: 'error', error: 'Voice provider connection failed.' })
    closeAll(1011, 'gemini error')
  })
  gemini.on('close', () => {
    if (!closed) closeAll(1000, 'gemini closed')
  })

  client.on('message', (raw) => {
    let incoming: BrowserMessage
    try {
      incoming = JSON.parse(raw.toString()) as BrowserMessage
    } catch {
      return
    }
    if (incoming.type === 'mode') {
      if (incoming.mode === 'text' || incoming.mode === 'voice') {
        clientMode = incoming.mode
      }
      return
    }
    if (incoming.type === 'resume_voice') {
      clientMode = 'voice'
      noteSmeActivity()
      if (gemini.readyState === WebSocket.OPEN) {
        gemini.send(
          JSON.stringify({
            clientContent: {
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: 'The SME switched back to voice mode. In one short sentence confirm and continue from where you left off: ask the current question or continue with the next step.',
                    },
                  ],
                },
              ],
              turnComplete: true,
            },
          }),
        )
      }
      return
    }
    if (
      incoming.type === 'audio' &&
      incoming.data &&
      clientMode !== 'text' &&
      gemini.readyState === WebSocket.OPEN
    ) {
      gemini.send(
        JSON.stringify({
          realtimeInput: {
            audio: { data: incoming.data, mimeType: incoming.mimeType || 'audio/pcm;rate=16000' },
          },
        }),
      )
    } else if (incoming.type === 'text' && incoming.text) {
      clientMode = 'text'
      noteSmeActivity()
      const rawText = incoming.text
      void (async () => {
        try {
          const english = await translateToEnglish(rawText)
          const at = new Date().toISOString()
          await appendVoiceTranscript(sessionId, 'sme', english)
          sendToBrowser({ type: 'transcript', role: 'sme', text: english, at })
          if (gemini.readyState === WebSocket.OPEN) {
            gemini.send(JSON.stringify({ realtimeInput: { text: english } }))
          }
        } catch (error) {
          logger.warn({ err: error, sessionId }, 'typed message handling failed')
        }
      })()
    } else if (incoming.type === 'end') {
      void (async () => {
        try {
          const session = await getVoiceSession(sessionId)
          if (session?.status === 'active') await pauseVoiceSession(sessionId)
        } catch (error) {
          logger.warn({ err: error, sessionId }, 'voice session pause failed')
        }
        closeAll(1000, 'paused by SME')
      })()
    }
  })

  client.on('close', () => {
    void (async () => {
      try {
        const session = await getVoiceSession(sessionId)
        if (session?.status === 'active') await pauseVoiceSession(sessionId)
      } catch (error) {
        logger.warn({ err: error, sessionId }, 'voice session pause failed')
      }
      closeAll(1000, 'client disconnected')
    })()
  })
  client.on('error', () => closeAll(1011, 'client error'))
}

export function attachVoiceWebSocketServer(server: Server): WebSocketServer {
  const webSocketServer = new WebSocketServer({ noServer: true })
  server.on('upgrade', async (request, socket, head) => {
    try {
      const url = new URL(request.url ?? '', 'http://localhost')
      if (url.pathname !== '/api/voice/live') return
      if (!config.gemini.apiKey) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n')
        socket.destroy()
        return
      }
      const ticketRecord = await consumeVoiceTicket(url.searchParams.get('ticket') ?? '')
      const session = ticketRecord ? await getVoiceSession(ticketRecord.sessionId) : undefined
      if (
        !ticketRecord ||
        !session ||
        session.smeId !== ticketRecord.smeId ||
        (session.status !== 'active' && session.status !== 'paused')
      ) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
        socket.destroy()
        return
      }
      await resumeVoiceSession(session.id)
      const initialMode = url.searchParams.get('mode') === 'text' ? 'text' : 'voice'
      webSocketServer.handleUpgrade(request, socket, head, (client) => {
        handleClientConnection(client, session.id, initialMode)
      })
    } catch {
      socket.destroy()
    }
  })
  return webSocketServer
}
