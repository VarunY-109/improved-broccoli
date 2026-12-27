import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CallEndIcon from '@mui/icons-material/CallEnd'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import PersonIcon from '@mui/icons-material/Person'
import SendIcon from '@mui/icons-material/Send'
import SmartToyIcon from '@mui/icons-material/SmartToy'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { VoiceSignal } from '../components/VoiceSignal'
import { MonoLabel, Panel, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { localDayKey } from '../lib/day'
import {
  createVoiceSession,
  deleteVoiceSession,
  fetchAssessmentDraft,
  fetchAssessments,
  fetchVoiceSession,
  fetchVoiceSessions,
  renameVoiceSession,
  voiceWebSocketUrl,
} from '../lib/api'
import { colors, fonts } from '../theme'
import type {
  AiToolExperience,
  Assessment,
  VoiceQuestionState,
  VoiceSessionDetail,
  VoiceSessionDetailResponse,
  VoiceSessionSummary,
  VoiceTranscriptEntry,
} from '../types'

type VoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'paused' | 'completed'

interface ChatMessage {
  id: string
  role: 'sme' | 'assistant'
  text: string
  at?: string
}

function encodeBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 8192
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

function decodeBase64ToSamples(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const pcmBytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const int16 = new Int16Array(pcmBytes)
  const samples = new Float32Array(new ArrayBuffer(int16.length * 4))
  for (let i = 0; i < int16.length; i++) samples[i] = int16[i] / 32768
  return samples
}

const voiceSupported =
  typeof window !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  'AudioWorkletNode' in window

function toChatMessages(transcript: VoiceTranscriptEntry[]): ChatMessage[] {
  return transcript
    .filter((entry) => entry.role !== 'system' && entry.text.trim())
    .map((entry, index) => ({
      id: 'hist-' + index + '-' + (entry.at ?? ''),
      role: entry.role === 'assistant' ? 'assistant' : 'sme',
      text: entry.text,
      at: entry.at,
    }))
}

function firstQuestionState(assessment: Assessment | null): VoiceQuestionState | null {
  const question = assessment?.questions[0]
  if (!assessment || !question) return null
  return {
    questionId: question.id,
    type: question.type,
    text: question.text,
    options: question.options,
    index: 1,
    total: assessment.questions.length,
  }
}

function formatWhen(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function sessionStatusLabel(session: VoiceSessionSummary | VoiceSessionDetail): string {
  if (
    (session.status === 'paused' || session.status === 'active') &&
    session.dayKey &&
    session.dayKey !== localDayKey()
  ) {
    return 'Expired'
  }
  if (session.status === 'active') return 'In progress'
  if (session.status === 'paused') return 'Paused'
  if (session.status === 'completed') return 'Completed'
  if (session.status === 'error') return 'Error'
  return 'Ended'
}

function sessionStatusColor(session: VoiceSessionSummary | VoiceSessionDetail): string | undefined {
  if (
    (session.status === 'paused' || session.status === 'active') &&
    session.dayKey &&
    session.dayKey !== localDayKey()
  ) {
    return 'text.secondary'
  }
  if (session.status === 'completed') return 'success.main'
  if (session.status === 'paused' || session.status === 'active') return 'warning.main'
  return 'text.secondary'
}

export function VoiceSessionPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { assessmentId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const sessionParam = searchParams.get('session')

  const [assessment, setAssessment] = useState<Assessment | null>(null)
  const [sessions, setSessions] = useState<VoiceSessionSummary[]>([])
  const [currentSession, setCurrentSession] = useState<VoiceSessionDetail | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [partialUser, setPartialUser] = useState('')
  const [partialAssistant, setPartialAssistant] = useState('')
  const [currentQuestion, setCurrentQuestion] = useState<VoiceQuestionState | null>(null)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [conversationMode, setConversationMode] = useState<'voice' | 'text'>('voice')
  const [socketConnected, setSocketConnected] = useState(false)
  const [typedText, setTypedText] = useState('')
  const [isMuted, setIsMuted] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isStarting, setIsStarting] = useState(false)
  const [renameTarget, setRenameTarget] = useState<VoiceSessionSummary | null>(null)
  const [renameText, setRenameText] = useState('')
  const [renameBusy, setRenameBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<VoiceSessionSummary | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [sidebarError, setSidebarError] = useState('')

  const socketRef = useRef<WebSocket | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const inputContextRef = useRef<AudioContext | null>(null)
  const workletNodeRef = useRef<AudioWorkletNode | null>(null)
  const playbackContextRef = useRef<AudioContext | null>(null)
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([])
  const nextPlayTimeRef = useRef(0)
  const mutedRef = useRef(false)
  const submittedRef = useRef(false)
  const modeRef = useRef<'voice' | 'text'>('voice')
  const pendingTextRef = useRef<string | null>(null)
  const threadRef = useRef<HTMLDivElement | null>(null)

  function stopPlayback() {
    for (const source of scheduledSourcesRef.current) {
      try {
        source.stop()
      } catch {
        // already finished playing
      }
    }
    scheduledSourcesRef.current = []
    const playbackContext = playbackContextRef.current
    if (playbackContext) nextPlayTimeRef.current = playbackContext.currentTime
  }

  function stopMicrophoneCapture() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    workletNodeRef.current?.disconnect()
    workletNodeRef.current = null
    void inputContextRef.current?.close().catch(() => undefined)
    inputContextRef.current = null
    mutedRef.current = false
    setIsMuted(false)
  }

  function cleanupAudio() {
    stopPlayback()
    stopMicrophoneCapture()
    void playbackContextRef.current?.close().catch(() => undefined)
    playbackContextRef.current = null
  }

  function closeActiveSocket(sendEnd: boolean) {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      if (sendEnd) socket.send(JSON.stringify({ type: 'end' }))
      socket.close()
    }
    socketRef.current = null
    setSocketConnected(false)
    cleanupAudio()
  }

  function refreshSessions() {
    void fetchVoiceSessions()
      .then((result) => setSessions(result.sessions))
      .catch(() => undefined)
  }

  function applyDetail(detail: VoiceSessionDetailResponse) {
    setCurrentSession(detail.session)
    setMessages(toChatMessages(detail.transcript))
    setPartialUser('')
    setPartialAssistant('')
    setCurrentQuestion(detail.state.currentQuestion)
    setAnsweredCount(detail.state.answeredCount)
    setTotalQuestions(detail.state.totalQuestions)
  }

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError('')
    setNotice('')
    setSidebarError('')
    void (async () => {
      try {
        const [assessmentList, sessionList] = await Promise.all([
          fetchAssessments(),
          fetchVoiceSessions(),
        ])
        if (cancelled) return
        setSessions(sessionList.sessions)
        const found = assessmentList.find((item) => item.id === assessmentId) ?? null
        setAssessment(found)
        if (!found) {
          setError('Questionnaire not found.')
          return
        }
        let targetId = sessionParam
        if (!targetId) {
          const today = localDayKey()
          const resumable = sessionList.sessions.find(
            (item) =>
              item.assessmentId === assessmentId &&
              (item.status === 'active' || item.status === 'paused') &&
              item.dayKey === today,
          )
          if (resumable) targetId = resumable.id
        }
        if (targetId) {
          try {
            const detail = await fetchVoiceSession(targetId)
            if (cancelled) return
            applyDetail(detail)
            if (detail.session.status === 'completed') {
              setStatus('completed')
            } else if (detail.session.status === 'active' || detail.session.status === 'paused') {
              setStatus('paused')
            } else {
              setStatus('idle')
            }
          } catch (sessionError) {
            if (!cancelled) {
              setCurrentSession(null)
              setMessages([])
              setTotalQuestions(found.questions.length)
              setAnsweredCount(0)
              setCurrentQuestion(null)
              setStatus('idle')
              if (sessionParam) {
                setError(
                  sessionError instanceof Error
                    ? sessionError.message
                    : 'Could not load that voice session.',
                )
              }
            }
          }
        } else {
          setCurrentSession(null)
          setMessages([])
          setPartialUser('')
          setPartialAssistant('')
          setCurrentQuestion(firstQuestionState(found))
          setAnsweredCount(0)
          setTotalQuestions(found.questions.length)
          setStatus(found.submittedByMe ? 'completed' : 'idle')
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : 'Could not load voice workspace',
          )
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // Reload when the assessment or selected session changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessmentId, sessionParam])

  useEffect(() => {
    return () => {
      const socket = socketRef.current
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'end' }))
        socket.close()
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
      void inputContextRef.current?.close().catch(() => undefined)
      void playbackContextRef.current?.close().catch(() => undefined)
    }
  }, [])

  useEffect(() => {
    const element = threadRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages, partialAssistant, partialUser, status])

  function playAudioChunk(base64: string) {
    if (modeRef.current === 'text') return
    if (!playbackContextRef.current) {
      playbackContextRef.current = new AudioContext({ sampleRate: 24000 })
      nextPlayTimeRef.current = playbackContextRef.current.currentTime
    }
    const context = playbackContextRef.current
    const samples = decodeBase64ToSamples(base64)
    if (samples.length === 0) return
    const buffer = context.createBuffer(1, samples.length, 24000)
    buffer.copyToChannel(samples, 0)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    const startTime = Math.max(context.currentTime + 0.03, nextPlayTimeRef.current)
    source.start(startTime)
    nextPlayTimeRef.current = startTime + buffer.duration
    scheduledSourcesRef.current.push(source)
    source.onended = () => {
      scheduledSourcesRef.current = scheduledSourcesRef.current.filter((item) => item !== source)
    }
    setStatus('speaking')
  }

  async function resolveVoiceProfile(): Promise<{
    yearsExperience: number
    aiToolExperience: AiToolExperience
  }> {
    let years = searchParams.get('years') ?? ''
    let ai = searchParams.get('ai') as AiToolExperience | null
    if (!years || !ai) {
      const draft = await fetchAssessmentDraft(assessmentId).catch(() => null)
      if (draft?.draft) {
        if (!years) years = draft.draft.yearsExperience
        if (!ai) ai = draft.draft.aiToolExperience
      }
    }
    let numericYears = Number(years)
    if (!Number.isInteger(numericYears) || numericYears < 0 || numericYears > 60) {
      numericYears = user?.yearsExperience ?? 0
    }
    return {
      yearsExperience: numericYears,
      aiToolExperience: ai ?? user?.aiToolExperience ?? 'basic',
    }
  }

  async function startMicrophone(socket: WebSocket): Promise<void> {
    stopMicrophoneCapture()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    streamRef.current = stream
    mutedRef.current = false
    setIsMuted(false)
    const inputContext = new AudioContext({ sampleRate: 16000 })
    inputContextRef.current = inputContext
    await inputContext.audioWorklet.addModule('/audio-worklet/pcm16-processor.js')
    const source = inputContext.createMediaStreamSource(stream)
    const node = new AudioWorkletNode(inputContext, 'pcm16-processor')
    workletNodeRef.current = node
    node.port.onmessage = (event: MessageEvent) => {
      if (mutedRef.current) return
      if (modeRef.current === 'text') return
      if (socket.readyState !== WebSocket.OPEN) return
      socket.send(JSON.stringify({ type: 'audio', data: encodeBase64(event.data as ArrayBuffer) }))
    }
    source.connect(node)
    node.connect(inputContext.destination)
  }

  async function connectSession(targetMode: 'voice' | 'text', pendingText?: string) {
    if (!assessment) return
    setError('')
    setNotice('')
    setSidebarError('')
    setIsStarting(true)
    submittedRef.current = false
    pendingTextRef.current = pendingText ?? null
    modeRef.current = targetMode
    setConversationMode(targetMode)
    try {
      closeActiveSocket(true)
      const profile = await resolveVoiceProfile()
      const created = await createVoiceSession(
        assessment.id,
        profile.yearsExperience,
        profile.aiToolExperience,
      )
      const detail = await fetchVoiceSession(created.sessionId)
      applyDetail(detail)
      if (created.resumed && !pendingText) setNotice('Resumed from where you left off.')
      refreshSessions()
      setStatus('connecting')

      const socket = new WebSocket(voiceWebSocketUrl(created.ticket, targetMode))
      socketRef.current = socket
      socket.onmessage = (event) => {
        let message: Record<string, unknown>
        try {
          message = JSON.parse(String(event.data)) as Record<string, unknown>
        } catch {
          return
        }
        if (message.type === 'ready') {
          setSocketConnected(true)
          setIsStarting(false)
          setStatus('listening')
          if (modeRef.current === 'voice') {
            void startMicrophone(socket).catch((micError) => {
              setError(
                micError instanceof Error
                  ? micError.message
                  : 'Could not access the microphone. You can type instead.',
              )
            })
          }
          const queued = pendingTextRef.current
          pendingTextRef.current = null
          if (queued) {
            socket.send(JSON.stringify({ type: 'mode', mode: 'text' }))
            socket.send(JSON.stringify({ type: 'text', text: queued }))
          }
        } else if (message.type === 'audio' && typeof message.data === 'string') {
          playAudioChunk(message.data)
        } else if (
          message.type === 'transcript_delta' &&
          typeof message.text === 'string' &&
          (message.role === 'sme' || message.role === 'assistant')
        ) {
          if (message.role === 'sme') {
            setPartialUser((current) => current + message.text)
          } else {
            setPartialAssistant((current) => current + message.text)
          }
        } else if (
          message.type === 'transcript' &&
          typeof message.text === 'string' &&
          message.text.trim()
        ) {
          const role = message.role
          const text = message.text
          const at = typeof message.at === 'string' ? message.at : new Date().toISOString()
          if (role === 'sme') {
            setPartialUser('')
            setMessages((current) => [
              ...current,
              { id: 'msg-' + Date.now() + '-sme', role: 'sme', text, at },
            ])
          } else if (role === 'assistant') {
            setPartialAssistant('')
            setMessages((current) => [
              ...current,
              { id: 'msg-' + Date.now() + '-assistant', role: 'assistant', text, at },
            ])
          }
        } else if (message.type === 'state') {
          const state = message.state as {
            currentQuestion: VoiceQuestionState | null
            answeredCount: number
            totalQuestions: number
          }
          setCurrentQuestion(state.currentQuestion)
          setAnsweredCount(state.answeredCount)
          setTotalQuestions(state.totalQuestions)
        } else if (message.type === 'interrupted') {
          stopPlayback()
          setPartialAssistant('')
          setStatus('listening')
        } else if (message.type === 'turn_complete') {
          setStatus((current) => (current === 'completed' ? current : 'listening'))
        } else if (message.type === 'session_completed') {
          submittedRef.current = true
          setStatus('completed')
          setSocketConnected(false)
          setCurrentQuestion(null)
          setPartialAssistant('')
          setPartialUser('')
          cleanupAudio()
          const finishedSocket = socketRef.current
          socketRef.current = null
          finishedSocket?.close()
          setNotice('Interview submitted. Your answers were recorded privately.')
          refreshSessions()
        } else if (message.type === 'session_paused') {
          setStatus('paused')
          setSocketConnected(false)
          setNotice(
            typeof message.message === 'string'
              ? message.message
              : 'Session paused. You can resume later today from where you left off.',
          )
          stopPlayback()
          cleanupAudio()
          refreshSessions()
        } else if (message.type === 'error') {
          setError(typeof message.error === 'string' ? message.error : 'Voice connection error.')
        }
      }
      socket.onerror = () => {
        setError(
          'Voice connection failed. Check your connection and try again, or type your answer instead.',
        )
        setSocketConnected(false)
        setIsStarting(false)
        setStatus('idle')
      }
      socket.onclose = () => {
        setSocketConnected(false)
        setIsStarting(false)
        if (!submittedRef.current) {
          setStatus((current) =>
            current === 'completed' || current === 'paused' ? current : 'idle',
          )
        }
        cleanupAudio()
        refreshSessions()
      }
    } catch (startError) {
      pendingTextRef.current = null
      setError(
        startError instanceof Error
          ? startError.message
          : 'Could not start the session. Check your connection, or use the typed sheet.',
      )
      setIsStarting(false)
      setStatus('idle')
      cleanupAudio()
    }
  }

  function sendTypedMessage() {
    const text = typedText.trim()
    if (!text || status === 'completed' || isStarting || !assessment) return
    setTypedText('')
    setError('')
    setNotice('')
    modeRef.current = 'text'
    setConversationMode('text')
    stopPlayback()
    setPartialAssistant('')
    setPartialUser('')
    stopMicrophoneCapture()

    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'mode', mode: 'text' }))
      socket.send(JSON.stringify({ type: 'text', text }))
      setStatus((current) => (current === 'completed' ? current : 'listening'))
      return
    }
    void connectSession('text', text)
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendTypedMessage()
    }
  }

  function handleVoiceButton() {
    if (status === 'completed' || !assessment || isStarting) return
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      if (modeRef.current === 'voice') {
        stopPlayback()
        setPartialAssistant('')
        stopMicrophoneCapture()
        modeRef.current = 'text'
        setConversationMode('text')
        socket.send(JSON.stringify({ type: 'mode', mode: 'text' }))
        setStatus('listening')
        setNotice('Switched to text mode. Type your reply below.')
        return
      }
      setError('')
      setNotice('')
      modeRef.current = 'voice'
      setConversationMode('voice')
      setStatus('connecting')
      socket.send(JSON.stringify({ type: 'mode', mode: 'voice' }))
      socket.send(JSON.stringify({ type: 'resume_voice' }))
      void startMicrophone(socket)
        .then(() => setStatus((current) => (current === 'connecting' ? 'listening' : current)))
        .catch((micError) => {
          setError(
            micError instanceof Error
              ? micError.message
              : 'Could not access the microphone. You can keep typing instead.',
          )
          setStatus((current) => (current === 'connecting' ? 'listening' : current))
        })
      return
    }
    void connectSession('voice')
  }

  function toggleMute() {
    const nextMuted = !isMuted
    setIsMuted(nextMuted)
    mutedRef.current = nextMuted
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted
    })
  }

  function pauseSession() {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'end' }))
      socket.close()
    }
    socketRef.current = null
    setSocketConnected(false)
    cleanupAudio()
    setStatus('paused')
    setNotice('Session paused. You can resume later today by typing or using the mic.')
    refreshSessions()
  }

  function openSession(session: VoiceSessionSummary) {
    if (socketRef.current) {
      const socket = socketRef.current
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'end' }))
      socket.close()
      socketRef.current = null
      setSocketConnected(false)
      cleanupAudio()
    }
    navigate('/sme/voice/' + session.assessmentId + '?session=' + session.id)
  }

  async function handleRename() {
    if (!renameTarget) return
    const title = renameText.trim()
    if (!title) return
    setRenameBusy(true)
    setSidebarError('')
    try {
      await renameVoiceSession(renameTarget.id, title)
      setSessions((current) =>
        current.map((item) => (item.id === renameTarget.id ? { ...item, title } : item)),
      )
      if (currentSession?.id === renameTarget.id) {
        setCurrentSession({ ...currentSession, title })
      }
      setRenameTarget(null)
    } catch (renameError) {
      setSidebarError(
        renameError instanceof Error ? renameError.message : 'Could not rename session',
      )
    } finally {
      setRenameBusy(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleteBusy(true)
    setSidebarError('')
    try {
      await deleteVoiceSession(deleteTarget.id)
      setSessions((current) => current.filter((item) => item.id !== deleteTarget.id))
      if (currentSession?.id === deleteTarget.id) {
        setCurrentSession(null)
        setMessages([])
        setPartialUser('')
        setPartialAssistant('')
        setCurrentQuestion(null)
        setAnsweredCount(0)
        setStatus('idle')
        navigate('/sme/voice/' + assessmentId, { replace: true })
      }
      setDeleteTarget(null)
    } catch (deleteError) {
      setSidebarError(
        deleteError instanceof Error ? deleteError.message : 'Could not delete session',
      )
    } finally {
      setDeleteBusy(false)
    }
  }

  const isActive = status === 'connecting' || status === 'listening' || status === 'speaking'
  const isVoiceActive = conversationMode === 'voice' && isActive
  const progressTotal = totalQuestions || assessment?.questions.length || 0
  const progressPercent =
    progressTotal > 0 ? Math.round((answeredCount / Math.max(1, progressTotal)) * 100) : 0
  const statusLabel =
    status === 'idle'
      ? currentSession
        ? sessionStatusLabel(currentSession)
        : 'Ready'
      : status === 'connecting'
        ? 'Connecting'
        : status === 'listening'
          ? conversationMode === 'text'
            ? 'Text chat'
            : 'Listening'
          : status === 'speaking'
            ? 'Speaking'
            : status === 'paused'
              ? 'Paused'
              : 'Completed'

  return (
    <Box
      sx={{
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: 'background.default',
      }}
    >
      <AppHeader />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minHeight: 0,
          overflowY: { xs: 'auto', md: 'hidden' },
          width: '100%',
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 2.5 },
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '300px minmax(0, 1fr)' },
            gap: 2.5,
            alignItems: { xs: 'start', md: 'stretch' },
            flexGrow: 1,
            minHeight: 0,
            height: { md: '100%' },
          }}
        >
          <Box
            component="aside"
            sx={{
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              height: { md: '100%' },
            }}
          >
            <Panel
              sx={{
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                height: '100%',
                overflow: 'hidden',
              }}
            >
              <Box
                sx={{
                  px: 2,
                  py: 1.75,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Button
                  size="small"
                  variant="text"
                  startIcon={<ArrowBackIcon />}
                  onClick={() => navigate('/sme')}
                  sx={{ px: 0.5, minHeight: 32 }}
                >
                  Interviews
                </Button>
                <MonoLabel sx={{ fontSize: 9.5 }}>{sessions.length} saved</MonoLabel>
              </Box>
              <Box sx={{ px: 2, py: 1.4, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography
                  component="h2"
                  sx={{ fontSize: 15, fontWeight: 600, color: colors.ink }}
                >
                  Voice sessions
                </Typography>
                <Typography
                  sx={{ mt: 0.3, fontSize: 11.5, lineHeight: 1.5, color: 'text.secondary' }}
                >
                  Your private conversation history across all questionnaires.
                </Typography>
              </Box>
              {sidebarError ? (
                <Alert severity="error" sx={{ m: 1.5 }}>
                  {sidebarError}
                </Alert>
              ) : null}
              <Box sx={{ overflowY: 'auto', flexGrow: 1, minHeight: 0 }}>
                {isLoading ? (
                  <Box sx={{ px: 2, py: 3 }}>
                    <MonoLabel>Loading history…</MonoLabel>
                  </Box>
                ) : sessions.length === 0 ? (
                  <Typography
                    sx={{
                      px: 2,
                      py: 2.5,
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      color: 'text.secondary',
                    }}
                  >
                    No voice sessions yet. Start one and it will be saved here.
                  </Typography>
                ) : (
                  sessions.map((item) => {
                    const isCurrent = currentSession?.id === item.id
                    const label = sessionStatusLabel(item)
                    return (
                      <Box
                        key={item.id}
                        sx={{
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                          bgcolor: isCurrent ? colors.spruceSoft : 'transparent',
                          boxShadow: isCurrent ? 'inset 3px 0 0 ' + colors.spruce : 'none',
                        }}
                      >
                        <Box
                          component="button"
                          type="button"
                          onClick={() => openSession(item)}
                          aria-current={isCurrent ? 'true' : undefined}
                          sx={{
                            all: 'unset',
                            boxSizing: 'border-box',
                            width: '100%',
                            cursor: 'pointer',
                            display: 'block',
                            px: 2,
                            py: 1.4,
                            '&:hover': {
                              bgcolor: isCurrent ? colors.spruceSoft : colors.surfaceTint,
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
                              fontSize: 13,
                              fontWeight: 600,
                              color: isCurrent ? colors.spruceDeep : colors.ink,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.title}
                          </Typography>
                          <Typography
                            sx={{
                              mt: 0.3,
                              fontSize: 11,
                              color: 'text.secondary',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.assessmentTitle} · {formatWhen(item.updatedAt)}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.75}
                            sx={{ mt: 0.7, alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}
                          >
                            <Stamp label={label} color={sessionStatusColor(item)} />
                            <MonoLabel sx={{ fontSize: 8.5 }}>
                              {item.answeredCount}/{item.totalQuestions} answered
                            </MonoLabel>
                          </Stack>
                          {item.preview ? (
                            <Typography
                              sx={{
                                mt: 0.5,
                                fontSize: 11.5,
                                lineHeight: 1.5,
                                color: 'text.secondary',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {item.preview}
                            </Typography>
                          ) : null}
                        </Box>
                        <Stack
                          direction="row"
                          spacing={0.25}
                          sx={{ px: 1.25, pb: 0.75, justifyContent: 'flex-end' }}
                        >
                          <IconButton
                            size="small"
                            aria-label={'Rename session ' + item.title}
                            title="Rename session"
                            onClick={() => {
                              setRenameTarget(item)
                              setRenameText(item.title)
                              setSidebarError('')
                            }}
                          >
                            <EditIcon sx={{ fontSize: 15 }} />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={'Delete session ' + item.title}
                            title="Delete session"
                            onClick={() => {
                              setDeleteTarget(item)
                              setSidebarError('')
                            }}
                          >
                            <DeleteIcon sx={{ fontSize: 15 }} />
                          </IconButton>
                        </Stack>
                      </Box>
                    )
                  })
                )}
              </Box>
            </Panel>
          </Box>

          <Box
            sx={{
              minWidth: 0,
              minHeight: 0,
              height: { md: '100%' },
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {error ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            ) : null}
            <Panel
              ticks
              sx={{
                display: 'flex',
                flexDirection: 'column',
                height: { md: '100%' },
                flexGrow: 1,
                minHeight: { xs: 480, md: 0 },
                overflow: 'hidden',
              }}
            >
              <Box
                sx={{
                  px: { xs: 2, md: 2.75 },
                  py: 1.75,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                  flexWrap: 'wrap',
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <MonoLabel color="primary.main" sx={{ fontSize: 9.5 }}>
                    Voice session
                  </MonoLabel>
                  <Typography
                    component="h1"
                    sx={{
                      mt: 0.3,
                      fontFamily: fonts.display,
                      fontSize: { xs: 20, md: 23 },
                      fontWeight: 600,
                      lineHeight: 1.25,
                      letterSpacing: '-0.02em',
                      color: colors.ink,
                    }}
                  >
                    {currentSession?.title || assessment?.title || 'Voice session'}
                  </Typography>
                  {assessment ? (
                    <Typography sx={{ mt: 0.35, fontSize: 12, color: 'text.secondary' }}>
                      {assessment.title}
                    </Typography>
                  ) : null}
                </Box>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                >
                  {progressTotal > 0 ? (
                    <MonoLabel sx={{ fontSize: 9.5 }}>
                      {answeredCount} of {progressTotal} answered
                    </MonoLabel>
                  ) : null}
                  <Stamp
                    label={statusLabel}
                    color={
                      status === 'completed'
                        ? 'success.main'
                        : isActive
                          ? 'primary.main'
                          : status === 'paused'
                            ? 'warning.main'
                            : 'text.secondary'
                    }
                    solid={isActive}
                  />
                </Stack>
              </Box>

              <Box
                ref={threadRef}
                sx={{
                  flexGrow: 1,
                  overflowY: 'auto',
                  px: { xs: 2, md: 2.75 },
                  py: 2.25,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                  minHeight: 0,
                  bgcolor: colors.surfaceSubtle,
                }}
              >
                {isLoading ? (
                  <Box sx={{ m: 'auto', textAlign: 'center' }}>
                    <CircularProgress size={22} />
                    <Typography sx={{ mt: 1, fontSize: 12.5, color: 'text.secondary' }}>
                      Loading voice session…
                    </Typography>
                  </Box>
                ) : messages.length === 0 && !partialAssistant ? (
                  <Box
                    sx={{
                      m: 'auto',
                      textAlign: 'center',
                      maxWidth: 480,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 3,
                    }}
                  >
                    <Box sx={{ width: '100%', maxWidth: 300 }}>
                      <VoiceSignal listening={false} />
                    </Box>
                    <Typography
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: { xs: 20, md: 22 },
                        fontWeight: 600,
                        lineHeight: 1.25,
                        color: colors.ink,
                      }}
                    >
                      {currentSession?.status === 'completed'
                        ? 'No transcript messages were captured.'
                        : 'Let’s talk it through.'}
                    </Typography>
                    <Typography sx={{ fontSize: 13, lineHeight: 1.7, color: 'text.secondary' }}>
                      {assessment?.submittedByMe || status === 'completed'
                        ? 'This questionnaire has already been submitted. You can review any saved session transcript here.'
                        : 'Type a message below or tap the mic to speak. Typing gives text replies; the mic switches back to voice anytime. Every answer is confirmed before it is recorded.'}
                    </Typography>
                  </Box>
                ) : (
                  <>
                    {messages.map((message) => {
                      const isUser = message.role === 'sme'
                      return (
                        <Stack
                          key={message.id}
                          direction="row"
                          spacing={1.25}
                          sx={{
                            alignItems: 'flex-start',
                            justifyContent: isUser ? 'flex-end' : 'flex-start',
                          }}
                        >
                          {!isUser ? (
                            <Box
                              aria-hidden
                              sx={{
                                width: 28,
                                height: 28,
                                flexShrink: 0,
                                display: 'grid',
                                placeItems: 'center',
                                borderRadius: '7px',
                                bgcolor: colors.spruceSoft,
                                color: colors.spruceDark,
                              }}
                            >
                              <SmartToyIcon sx={{ fontSize: 16 }} />
                            </Box>
                          ) : null}
                          <Box
                            sx={{
                              maxWidth: { xs: '86%', md: '74%' },
                              px: 1.75,
                              py: 1.25,
                              borderRadius: isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
                              border: '1px solid',
                              borderColor: 'divider',
                              bgcolor: isUser ? colors.spruceSoft : 'background.paper',
                              color: isUser ? colors.spruceDeep : 'text.primary',
                            }}
                          >
                            <Stack
                              direction="row"
                              spacing={0.75}
                              sx={{ alignItems: 'center', mb: 0.4 }}
                            >
                              <MonoLabel sx={{ fontSize: 8.5 }}>
                                {isUser ? 'You' : 'Interviewer'}
                              </MonoLabel>
                              {message.at ? (
                                <MonoLabel sx={{ fontSize: 8, color: 'text.secondary' }}>
                                  {new Date(message.at).toLocaleTimeString(undefined, {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </MonoLabel>
                              ) : null}
                            </Stack>
                            <Typography
                              sx={{
                                fontSize: 13.5,
                                lineHeight: 1.65,
                                color: 'inherit',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              {message.text}
                            </Typography>
                          </Box>
                          {isUser ? (
                            <Box
                              aria-hidden
                              sx={{
                                width: 28,
                                height: 28,
                                flexShrink: 0,
                                display: 'grid',
                                placeItems: 'center',
                                borderRadius: '7px',
                                bgcolor: colors.brandSoft,
                                color: colors.brandDark,
                              }}
                            >
                              <PersonIcon sx={{ fontSize: 16 }} />
                            </Box>
                          ) : null}
                        </Stack>
                      )
                    })}
                    {partialAssistant ? (
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
                        <Box
                          aria-hidden
                          sx={{
                            width: 28,
                            height: 28,
                            flexShrink: 0,
                            display: 'grid',
                            placeItems: 'center',
                            borderRadius: '7px',
                            bgcolor: colors.spruceSoft,
                            color: colors.spruceDark,
                          }}
                        >
                          <SmartToyIcon sx={{ fontSize: 16 }} />
                        </Box>
                        <Box
                          sx={{
                            maxWidth: { xs: '86%', md: '74%' },
                            px: 1.75,
                            py: 1.25,
                            borderRadius: '12px 12px 12px 4px',
                            border: '1px dashed',
                            borderColor: colors.spruce,
                            bgcolor: 'background.paper',
                          }}
                        >
                          <MonoLabel sx={{ fontSize: 8.5 }}>Interviewer · speaking</MonoLabel>
                          <Typography
                            sx={{
                              mt: 0.4,
                              fontSize: 13.5,
                              lineHeight: 1.65,
                              color: 'text.primary',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {partialAssistant}
                          </Typography>
                        </Box>
                      </Stack>
                    ) : null}
                  </>
                )}
              </Box>

              <Box
                sx={{
                  p: { xs: 2, md: 2.5 },
                  borderTop: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                }}
              >
                {notice ? (
                  <Alert
                    severity="info"
                    sx={{ mb: 1.5 }}
                    action={
                      <Button size="small" color="inherit" onClick={() => setNotice('')}>
                        Dismiss
                      </Button>
                    }
                  >
                    {notice}
                  </Alert>
                ) : null}
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1 }}
                >
                  <MonoLabel sx={{ fontSize: 9.5 }}>
                    {currentQuestion
                      ? 'Question ' + currentQuestion.index + ' of ' + currentQuestion.total
                      : isActive
                        ? 'Live conversation'
                        : 'Message'}
                  </MonoLabel>
                  <MonoLabel sx={{ fontSize: 9.5 }}>{progressPercent}% complete</MonoLabel>
                </Stack>
                {currentQuestion ? (
                  <Typography
                    sx={{
                      mb: 1.25,
                      fontSize: 13.5,
                      fontWeight: 600,
                      lineHeight: 1.45,
                      color: colors.ink,
                    }}
                  >
                    {currentQuestion.text}
                  </Typography>
                ) : null}

                <Box
                  sx={{
                    border: '1px solid',
                    borderColor: isVoiceActive ? colors.spruceBright : 'divider',
                    borderRadius: '12px',
                    bgcolor: colors.surfaceSubtle,
                    px: 1.25,
                    py: 1.1,
                  }}
                >
                  {isVoiceActive && partialUser ? (
                    <Stack
                      direction="row"
                      spacing={0.75}
                      sx={{ alignItems: 'center', mb: 1, px: 0.5 }}
                    >
                      <MicIcon sx={{ fontSize: 16, color: colors.spruce, flexShrink: 0 }} />
                      <Typography
                        sx={{
                          fontSize: 13,
                          lineHeight: 1.55,
                          color: 'text.secondary',
                          fontStyle: 'italic',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {partialUser}
                      </Typography>
                    </Stack>
                  ) : null}
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-end' }}>
                    <TextField
                      multiline
                      maxRows={4}
                      fullWidth
                      size="small"
                      variant="standard"
                      disabled={status === 'completed' || isStarting}
                      placeholder={
                        status === 'completed'
                          ? 'Interview completed.'
                          : isStarting
                            ? 'Connecting…'
                            : isVoiceActive
                              ? isMuted
                                ? 'Microphone muted — type here to switch to text.'
                                : 'Speak, or type here and press Enter to switch to text.'
                              : 'Type a message and press Enter — or tap the mic to speak.'
                      }
                      value={typedText}
                      onChange={(event) => setTypedText(event.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      slotProps={{
                        input: {
                          disableUnderline: true,
                          sx: { fontSize: 14, lineHeight: 1.6, py: 0.5 },
                        },
                      }}
                    />
                    {isVoiceActive ? (
                      <IconButton
                        size="small"
                        aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                        title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                        onClick={toggleMute}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: colors.surface,
                          '&:hover': { bgcolor: colors.surfaceTint, borderColor: colors.border },
                        }}
                      >
                        {isMuted ? <MicOffIcon fontSize="small" /> : <MicIcon fontSize="small" />}
                      </IconButton>
                    ) : null}
                    <IconButton
                      aria-label={isVoiceActive ? 'Switch to text mode' : 'Switch to voice mode'}
                      title={
                        isVoiceActive
                          ? 'Voice mode active — click to stop microphone and switch to text'
                          : 'Switch to voice mode'
                      }
                      onClick={handleVoiceButton}
                      disabled={status === 'completed' || !voiceSupported || isStarting}
                      sx={{
                        border: '1px solid',
                        borderColor: isVoiceActive ? colors.spruce : colors.border,
                        bgcolor: isVoiceActive ? colors.spruce : colors.surface,
                        color: isVoiceActive ? '#ffffff' : colors.spruceDark,
                        '&:hover': {
                          bgcolor: isVoiceActive ? colors.spruceDark : colors.spruceSoft,
                        },
                      }}
                    >
                      <MicIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      aria-label="Send message"
                      title="Send message (Enter)"
                      onClick={sendTypedMessage}
                      disabled={
                        !typedText.trim() || status === 'completed' || isStarting || !assessment
                      }
                      sx={{
                        border: '1px solid',
                        borderColor: colors.border,
                        bgcolor: colors.surface,
                        color: colors.spruceDark,
                        '&:hover': { bgcolor: colors.spruceSoft },
                      }}
                    >
                      {isStarting ? <CircularProgress size={16} /> : <SendIcon fontSize="small" />}
                    </IconButton>
                  </Stack>
                </Box>

                <Stack
                  direction="row"
                  spacing={1.25}
                  sx={{ mt: 1.25, alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                >
                  {isVoiceActive ? (
                    <Box sx={{ width: 110, flexShrink: 0, display: { xs: 'none', sm: 'block' } }}>
                      <VoiceSignal
                        speaking={status === 'speaking'}
                        listening={status === 'listening' || status === 'connecting'}
                        muted={isMuted}
                      />
                    </Box>
                  ) : null}
                  {socketConnected && status !== 'completed' ? (
                    <Button
                      type="button"
                      variant="text"
                      size="small"
                      color="error"
                      startIcon={<CallEndIcon />}
                      onClick={pauseSession}
                    >
                      Pause session
                    </Button>
                  ) : null}
                  {status === 'completed' ? (
                    <Button
                      type="button"
                      variant="outlined"
                      size="small"
                      onClick={() => navigate('/sme')}
                      startIcon={<ArrowBackIcon />}
                    >
                      Back to interviews
                    </Button>
                  ) : null}
                  {!voiceSupported ? (
                    <Typography sx={{ fontSize: 12, color: 'warning.main' }}>
                      This browser does not support microphone streaming. Typing still works.
                    </Typography>
                  ) : null}
                  <Typography sx={{ fontSize: 11.5, lineHeight: 1.5, color: 'text.secondary' }}>
                    {status === 'completed'
                      ? 'Interview completed.'
                      : isVoiceActive
                        ? isMuted
                          ? 'Microphone muted — the interviewer cannot hear you.'
                          : 'Live voice. Typing switches the assistant to text replies.'
                        : conversationMode === 'text' && socketConnected
                          ? 'Text chat active. Tap the mic to continue by voice.'
                          : status === 'paused'
                            ? 'Session paused — type or use the mic to resume later today.'
                            : 'Type to start a text session, or tap the mic to speak.'}
                  </Typography>
                </Stack>
              </Box>
            </Panel>
          </Box>
        </Box>
      </Box>

      <Dialog
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>Rename session</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Session title"
            value={renameText}
            onChange={(event) => setRenameText(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 120 } }}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenameTarget(null)} disabled={renameBusy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleRename()}
            disabled={renameBusy || !renameText.trim()}
          >
            {renameBusy ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>Delete session?</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, lineHeight: 1.7, color: 'text.secondary' }}>
            “{deleteTarget?.title}” will be removed from your voice history. Submitted answers stay
            recorded privately.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleteBusy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void handleDelete()}
            disabled={deleteBusy}
          >
            {deleteBusy ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
