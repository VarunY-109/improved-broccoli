import AddIcon from '@mui/icons-material/Add'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ChecklistIcon from '@mui/icons-material/Checklist'
import DeleteIcon from '@mui/icons-material/Delete'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  Radio,
  RadioGroup,
  Select,
  Switch,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { MonoLabel, Panel, Stamp } from '../../components/ui'
import { colors, fonts } from '../../theme'
import { analyzeQuestionText } from '../../lib/questionQuality'
import { audienceSummary, emptyAudience, isEmptyAudience } from '../../lib/profileOptions'
import type {
  AssessmentStatus,
  AudienceRule,
  Project,
  PublicUser,
  QuestionDraft,
} from '../../types'
import { AudiencePicker } from './AudiencePicker'
import type { AttachedStory } from './types'

export interface CreateFormState {
  title: string
  description: string
  status: AssessmentStatus
  questions: QuestionDraft[]
  validQuestionCount: number
  missionReady: boolean
  checklist: { label: string; detail: string; done: boolean }[]
  attachedStory: AttachedStory | null
  project: Project | null
  projects: Project[]
  draftHistory: { id: string; label: string; at: string }[]
  onRestoreCheckpoint: (id: string) => void
  onSaveCheckpoint: () => void
  onMoveDraftProject: (projectId: string) => void
  audience: AudienceRule
  onAudienceChange: (audience: AudienceRule) => void
  users?: PublicUser[]
  onTitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onStatusChange: (status: AssessmentStatus) => void
  onQuestionChange: (index: number, patch: Partial<QuestionDraft>) => void
  onAddQuestion: () => void
  onRemoveQuestion: (index: number) => void
}

export interface CreateAiState {
  processTitle: string
  processContext: string
  isGenerating: boolean
  generateError: string
  generateSuccess: string
  aiReply: string
  aiError: string
  isPinging: boolean
  isGeneratingFromStory: boolean
  onGenerateFromStory: () => void
  onProcessTitleChange: (value: string) => void
  onProcessContextChange: (value: string) => void
  onGenerate: () => void
  onPing: () => void
}

function SectionTitle({ title, helper }: { title: string; helper: string }) {
  return (
    <Box>
      <Typography
        component="h2"
        sx={{
          fontFamily: fonts.display,
          fontSize: 18,
          fontWeight: 600,
          lineHeight: 1.25,
          letterSpacing: '-0.015em',
          color: colors.ink,
        }}
      >
        {title}
      </Typography>
      <Typography sx={{ mt: 0.35, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}>
        {helper}
      </Typography>
    </Box>
  )
}

export function CreateQuestionnaireTab({
  error,
  form,
  ai,
  onSubmit,
  onGoToImport,
}: {
  error: string
  form: CreateFormState
  ai: CreateAiState
  onSubmit: () => void
  onGoToImport: () => void
}) {
  const [reviewOpen, setReviewOpen] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setReviewOpen(true)
  }

  const hasSource = Boolean(form.project || form.attachedStory)

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      sx={{
        height: { lg: '100%' },
        minHeight: { lg: 0 },
        overflowY: { lg: 'auto' },
        pb: { lg: 1 },
      }}
    >
      {error ? (
        <Alert severity="error" sx={{ mb: 2.5 }}>
          {error}
        </Alert>
      ) : null}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Stack spacing={3} sx={{ minWidth: 0 }}>
          <Panel sx={{ p: { xs: 2.25, md: 3 } }}>
            <SectionTitle
              title="Details"
              helper="SMEs see this title and description before they open the first question."
            />
            <Stack spacing={2} sx={{ mt: 2 }}>
              <TextField
                label="Questionnaire title"
                value={form.title}
                onChange={(event) => form.onTitleChange(event.target.value)}
                placeholder="e.g. Field-service visit process discovery"
                slotProps={{ htmlInput: { maxLength: 120 } }}
                required
              />
              <TextField
                label="Description"
                value={form.description}
                onChange={(event) => form.onDescriptionChange(event.target.value)}
                placeholder="What is this about, and how will the answers be used?"
                multiline
                minRows={3}
                helperText="Shown to SMEs on the first screen."
                required
              />
              <Divider />
              <Box>
                <MonoLabel sx={{ fontSize: 9.5 }}>Who receives this questionnaire</MonoLabel>
                <Typography
                  sx={{ mt: 0.4, mb: 1.5, fontSize: 12, lineHeight: 1.55, color: 'text.secondary' }}
                >
                  Leave everything empty to send it to every SME. Pick criteria to target only
                  matching profiles — all criteria must match.
                </Typography>
                <AudiencePicker
                  value={form.audience}
                  onChange={form.onAudienceChange}
                  users={form.users}
                />
              </Box>
            </Stack>
          </Panel>

          <Panel sx={{ p: { xs: 2.25, md: 3 } }}>
            <Stack
              direction="row"
              sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}
            >
              <SectionTitle
                title="Questions"
                helper="Use multiple choice for fixed answers, or a 1–5 rating for statements. Keep the whole questionnaire close to five minutes."
              />
              <Stamp label={form.questions.length + ' total'} />
            </Stack>

            {form.questions.map((question, index) => (
              <Box
                key={index}
                sx={{
                  mt: 2,
                  p: 2,
                  border: '1px solid',
                  borderColor: colors.borderSoft,
                  borderLeft: '3px solid ' + colors.spruce,
                  borderRadius: '8px',
                  bgcolor: colors.surfaceSubtle,
                }}
              >
                <Stack
                  direction="row"
                  sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    mb: 1.5,
                  }}
                >
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                    <Box
                      sx={{
                        px: 1,
                        height: 26,
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: '6px',
                        bgcolor: colors.spruceSoft,
                        color: colors.spruceDark,
                        fontFamily: fonts.mono,
                        fontSize: 10.5,
                        fontWeight: 600,
                      }}
                    >
                      Q{index + 1}
                    </Box>
                    <FormControl size="small" sx={{ minWidth: 190 }}>
                      <Select
                        value={question.type}
                        onChange={(event) =>
                          form.onQuestionChange(index, {
                            type: event.target.value as QuestionDraft['type'],
                          })
                        }
                        slotProps={{
                          input: { 'aria-label': 'Answer type for question ' + (index + 1) },
                        }}
                      >
                        <MenuItem value="mcq">Multiple choice</MenuItem>
                        <MenuItem value="statement">Rating 1–5</MenuItem>
                      </Select>
                    </FormControl>
                  </Stack>
                  <IconButton
                    aria-label={'Remove question ' + (index + 1)}
                    size="small"
                    disabled={form.questions.length <= 1}
                    onClick={() => form.onRemoveQuestion(index)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Stack>
                <Stack spacing={1.5}>
                  <TextField
                    label="Question"
                    value={question.text}
                    onChange={(event) => form.onQuestionChange(index, { text: event.target.value })}
                    placeholder="Ask about one thing at a time"
                    required
                  />
                  {question.text.trim().length > 5 ? (
                    <Stack spacing={0.35}>
                      {analyzeQuestionText(question.text, question.type).map((flag) => (
                        <Typography
                          key={flag.code}
                          sx={{
                            fontSize: 11.5,
                            lineHeight: 1.45,
                            color: flag.severity === 'warning' ? colors.warning : 'text.secondary',
                          }}
                        >
                          {flag.severity === 'warning' ? '⚠ ' : '· '}
                          {flag.message}
                        </Typography>
                      ))}
                    </Stack>
                  ) : null}
                  {question.type === 'mcq' ? (
                    <TextField
                      label="Answer options"
                      value={question.optionsText}
                      onChange={(event) =>
                        form.onQuestionChange(index, { optionsText: event.target.value })
                      }
                      placeholder="Option A, Option B, Option C"
                      helperText="Separate options with commas. Add at least two."
                      required
                    />
                  ) : (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      SMEs rate this from 1 (strongly disagree) to 5 (strongly agree).
                    </Typography>
                  )}
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={question.audience != null}
                        onChange={(event) =>
                          form.onQuestionChange(index, {
                            audience: event.target.checked ? emptyAudience() : null,
                          })
                        }
                        slotProps={{
                          input: {
                            'aria-label': 'Limit question ' + (index + 1) + ' to an audience',
                          },
                        }}
                      />
                    }
                    label={
                      <Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>
                        Only show to a selected audience
                      </Typography>
                    }
                    sx={{ ml: 0 }}
                  />
                  {question.audience != null ? (
                    <AudiencePicker
                      compact
                      value={question.audience}
                      onChange={(audience) => form.onQuestionChange(index, { audience })}
                      users={form.users}
                    />
                  ) : null}
                  {question.audience != null && isEmptyAudience(question.audience) ? (
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                      No criteria picked yet — this still goes to everyone in the questionnaire
                      audience.
                    </Typography>
                  ) : null}
                </Stack>
              </Box>
            ))}

            <Button
              type="button"
              variant="outlined"
              fullWidth
              startIcon={<AddIcon />}
              onClick={form.onAddQuestion}
              sx={{ mt: 2, borderStyle: 'dashed' }}
            >
              Add question
            </Button>
          </Panel>
        </Stack>

        <Stack spacing={3} sx={{ position: { lg: 'sticky' }, top: { lg: 88 }, minWidth: 0 }}>
          <Panel ticks sx={{ p: 2.5 }}>
            <Typography
              component="h2"
              sx={{
                fontFamily: fonts.display,
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: '-0.015em',
                color: colors.ink,
              }}
            >
              Publish
            </Typography>

            <Stack spacing={1.25} sx={{ mt: 2 }}>
              {form.checklist.map((item) => (
                <Stack
                  key={item.label}
                  direction="row"
                  spacing={1.1}
                  sx={{ alignItems: 'center', minWidth: 0 }}
                >
                  {item.done ? (
                    <CheckCircleIcon
                      fontSize="small"
                      sx={{ color: 'success.main', flexShrink: 0 }}
                    />
                  ) : (
                    <RadioButtonUncheckedIcon
                      fontSize="small"
                      sx={{ color: 'text.secondary', flexShrink: 0 }}
                    />
                  )}
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.3 }}>
                      {item.label}
                    </Typography>
                    <Typography
                      noWrap
                      title={item.detail}
                      sx={{ fontSize: 11.5, lineHeight: 1.4, color: 'text.secondary' }}
                    >
                      {item.detail}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>

            <Divider sx={{ my: 2 }} />

            <MonoLabel sx={{ fontSize: 9.5 }}>Visibility</MonoLabel>
            <RadioGroup
              value={form.status}
              onChange={(event) => form.onStatusChange(event.target.value as AssessmentStatus)}
              sx={{ mt: 0.5 }}
            >
              <FormControlLabel
                value="published"
                control={<Radio size="small" />}
                label={
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Publish now</Typography>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                      SMEs can answer it right away.
                    </Typography>
                  </Box>
                }
                sx={{ alignItems: 'flex-start', py: 0.25 }}
              />
              <FormControlLabel
                value="draft"
                control={<Radio size="small" />}
                label={
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Save as draft</Typography>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                      Only you can see it for now.
                    </Typography>
                  </Box>
                }
                sx={{ alignItems: 'flex-start', py: 0.25 }}
              />
            </RadioGroup>

            <Divider sx={{ my: 2 }} />

            <MonoLabel sx={{ fontSize: 9.5 }}>Linked source</MonoLabel>
            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 1, flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
            >
              {form.project ? (
                <Stamp label={'Project · ' + form.project.name} color="primary.main" />
              ) : null}
              {form.attachedStory ? (
                <Stamp
                  label={'Story #' + form.attachedStory.id + ' attached'}
                  color="success.main"
                />
              ) : null}
              {!hasSource ? (
                <>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                    No source linked.
                  </Typography>
                  <Button type="button" size="small" onClick={onGoToImport}>
                    Import context
                  </Button>
                </>
              ) : null}
            </Stack>

            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={!form.missionReady}
              startIcon={<ChecklistIcon />}
              sx={{ mt: 2.5, minHeight: 46 }}
            >
              {form.status === 'published' ? 'Publish questionnaire' : 'Save draft'}
            </Button>
            {!form.missionReady ? (
              <Typography sx={{ mt: 1, fontSize: 11.5, color: 'text.secondary' }}>
                Complete the checklist above to continue.
              </Typography>
            ) : null}

            <Divider sx={{ my: 2 }} />
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
            >
              <MonoLabel sx={{ fontSize: 9.5 }}>Draft checkpoints</MonoLabel>
              <Button type="button" size="small" onClick={form.onSaveCheckpoint}>
                Save checkpoint
              </Button>
            </Stack>
            {form.draftHistory.length === 0 ? (
              <Typography
                sx={{ mt: 0.5, fontSize: 11.5, lineHeight: 1.55, color: 'text.secondary' }}
              >
                AI generation saves a checkpoint before replacing your draft.
              </Typography>
            ) : (
              <Stack spacing={0.75} sx={{ mt: 1 }}>
                {form.draftHistory.slice(0, 5).map((checkpoint) => (
                  <Stack
                    key={checkpoint.id}
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        noWrap
                        sx={{ fontSize: 11.5, fontWeight: 600, color: colors.ink }}
                      >
                        {checkpoint.label}
                      </Typography>
                      <MonoLabel sx={{ fontSize: 8.5 }}>
                        {new Date(checkpoint.at).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </MonoLabel>
                    </Box>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      onClick={() => form.onRestoreCheckpoint(checkpoint.id)}
                      sx={{ flexShrink: 0 }}
                    >
                      Restore
                    </Button>
                  </Stack>
                ))}
              </Stack>
            )}
          </Panel>

          <Panel sx={{ p: 2.5 }}>
            <Stack direction="row" spacing={0.85} sx={{ alignItems: 'center' }}>
              <AutoAwesomeIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Typography
                component="h2"
                sx={{
                  fontFamily: fonts.display,
                  fontSize: 18,
                  fontWeight: 600,
                  letterSpacing: '-0.015em',
                  color: colors.ink,
                }}
              >
                Generate with AI
              </Typography>
            </Stack>
            <Typography sx={{ mt: 0.35, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}>
              Describe the process. AI fills in the title, description, and questions on the left.
              You can edit everything before publishing.
            </Typography>
            <Stack spacing={1.5} sx={{ mt: 2 }}>
              {form.attachedStory ? (
                <Box>
                  <MonoLabel sx={{ fontSize: 9.5 }}>
                    Attached ADO context · Story #{form.attachedStory.id}
                  </MonoLabel>
                  <Button
                    type="button"
                    variant="contained"
                    fullWidth
                    startIcon={
                      ai.isGeneratingFromStory ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <AutoAwesomeIcon />
                      )
                    }
                    onClick={ai.onGenerateFromStory}
                    disabled={ai.isGeneratingFromStory}
                    sx={{ mt: 0.75 }}
                  >
                    {ai.isGeneratingFromStory
                      ? 'Generating from story…'
                      : 'Generate draft from story #' + form.attachedStory.id}
                  </Button>
                </Box>
              ) : null}
              <TextField
                label="Process title"
                value={ai.processTitle}
                onChange={(event) => ai.onProcessTitleChange(event.target.value)}
                placeholder="e.g. Laptop onboarding for new joiners"
              />
              <TextField
                label="What happens, and where it hurts"
                value={ai.processContext}
                onChange={(event) => ai.onProcessContextChange(event.target.value)}
                placeholder="Who does the work, the steps, systems used, exceptions…"
                multiline
                minRows={3}
              />
              <Button
                type="button"
                variant="outlined"
                fullWidth
                startIcon={
                  ai.isGenerating ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <AutoAwesomeIcon />
                  )
                }
                onClick={ai.onGenerate}
                disabled={ai.isGenerating}
              >
                {ai.isGenerating ? 'Generating…' : 'Generate draft'}
              </Button>
            </Stack>
            {ai.generateError ? (
              <Alert severity="error" sx={{ mt: 1.5 }}>
                {ai.generateError}
              </Alert>
            ) : null}
            {ai.generateSuccess ? (
              <Alert severity="success" sx={{ mt: 1.5 }}>
                {ai.generateSuccess}
              </Alert>
            ) : null}
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: ai.aiError
                    ? 'error.main'
                    : ai.aiReply
                      ? 'success.main'
                      : 'text.disabled',
                  flexShrink: 0,
                }}
              />
              <Button
                type="button"
                size="small"
                onClick={ai.onPing}
                disabled={ai.isPinging}
                sx={{ flexShrink: 0, textTransform: 'none' }}
              >
                {ai.isPinging ? 'Testing…' : 'Test AI connection'}
              </Button>
              {ai.aiReply ? (
                <Typography
                  noWrap
                  title={ai.aiReply}
                  sx={{ fontFamily: fonts.mono, fontSize: 10.5, color: 'text.secondary' }}
                >
                  {ai.aiReply}
                </Typography>
              ) : null}
              {ai.aiError ? (
                <Typography
                  noWrap
                  title={ai.aiError}
                  sx={{ fontFamily: fonts.mono, fontSize: 10.5, color: 'error.main' }}
                >
                  {ai.aiError}
                </Typography>
              ) : null}
            </Stack>
          </Panel>
        </Stack>
      </Box>

      <Dialog open={reviewOpen} onClose={() => setReviewOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 20 }}>
          {form.status === 'published' ? 'Review before publishing' : 'Review draft'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Box>
              <MonoLabel sx={{ fontSize: 9.5 }}>Project</MonoLabel>
              <TextField
                select
                size="small"
                fullWidth
                value={form.project?.id ?? ''}
                onChange={(event) => form.onMoveDraftProject(event.target.value)}
                sx={{ mt: 0.75 }}
                helperText="Wrong project? Change it here — your draft is kept."
              >
                {form.projects.map((project) => (
                  <MenuItem key={project.id} value={project.id}>
                    {project.name}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box>
              <MonoLabel sx={{ fontSize: 9.5 }}>Audience</MonoLabel>
              <Typography sx={{ mt: 0.5, fontSize: 13, lineHeight: 1.55, color: colors.ink }}>
                {audienceSummary(form.audience)}
              </Typography>
            </Box>
            <Box>
              <MonoLabel sx={{ fontSize: 9.5 }}>
                {form.questions.length} question{form.questions.length === 1 ? '' : 's'}
              </MonoLabel>
              <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                {form.questions.map((question, index) => (
                  <Box
                    key={index}
                    sx={{
                      border: '1px solid ' + colors.borderSoft,
                      bgcolor: colors.surfaceSubtle,
                      px: 1.25,
                      py: 0.75,
                    }}
                  >
                    <Typography sx={{ fontSize: 12.5, lineHeight: 1.45, color: colors.ink }}>
                      {index + 1}. {question.text.trim() || '(empty question)'}
                    </Typography>
                    <MonoLabel sx={{ fontSize: 8.5 }}>
                      {question.type === 'mcq' ? 'Multiple choice' : 'Rating 1–5'}
                      {question.audience != null && !isEmptyAudience(question.audience)
                        ? ' · ' + audienceSummary(question.audience)
                        : ''}
                    </MonoLabel>
                  </Box>
                ))}
              </Stack>
            </Box>
            {form.attachedStory ? (
              <Box>
                <MonoLabel sx={{ fontSize: 9.5 }}>Linked context</MonoLabel>
                <Typography sx={{ mt: 0.4, fontSize: 12.5, color: colors.ink }}>
                  ADO story #{form.attachedStory.id} — {form.attachedStory.title}
                </Typography>
              </Box>
            ) : null}
            {form.status === 'published' ? (
              <Alert severity="info">
                Publishing makes this visible to every matching SME immediately.
              </Alert>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setReviewOpen(false)}>Back to edit</Button>
          <Button
            variant="contained"
            onClick={() => {
              setReviewOpen(false)
              onSubmit()
            }}
            disabled={!form.missionReady}
          >
            {form.status === 'published' ? 'Publish questionnaire' : 'Save draft'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
