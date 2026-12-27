import ArticleIcon from '@mui/icons-material/Article'
import AssignmentIcon from '@mui/icons-material/Assignment'
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import DeleteIcon from '@mui/icons-material/Delete'
import DescriptionIcon from '@mui/icons-material/Description'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import RefreshIcon from '@mui/icons-material/Refresh'
import ScheduleIcon from '@mui/icons-material/Schedule'
import SearchIcon from '@mui/icons-material/Search'
import SlideshowIcon from '@mui/icons-material/Slideshow'
import TableChartIcon from '@mui/icons-material/TableChart'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import {
  Alert,
  Checkbox,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { EmptyState, MonoLabel, Panel, Stamp } from '../../components/ui'
import {
  clearEpicRefreshSetting,
  createProjectFile as createProjectFileRequest,
  deleteProjectFile as deleteProjectFileRequest,
  fetchAdoEpic,
  fetchProjectFiles as fetchProjectFilesRequest,
  fetchEpicRefreshSetting,
  fetchMeetingInsights,
  fetchStoryDesign,
  fetchTeamsMeetings,
  generateQuestionnaireFromMarkdown,
  generateQuestionnaireFromMeeting,
  generateQuestionnaireFromStory,
  saveEpicRefreshSetting,
} from '../../lib/api'
import { colors, fonts } from '../../theme'
import type {
  AdoTreeNode,
  EpicRefreshSetting,
  GeneratedQuestionnaireDraft,
  MeetingInsights,
  Project,
  ProjectFile,
  StoryDesign,
  TeamsMeeting,
} from '../../types'
import type { AttachedMarkdown, AttachedMeeting, AttachedStory } from './types'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function fileIcon(fileName: string) {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.pdf')) return <PictureAsPdfIcon sx={{ fontSize: 20, color: 'error.main' }} />
  if (lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.csv'))
    return <TableChartIcon sx={{ fontSize: 20, color: 'success.main' }} />
  if (lower.endsWith('.pptx') || lower.endsWith('.ppt'))
    return <SlideshowIcon sx={{ fontSize: 20, color: 'warning.main' }} />
  if (lower.endsWith('.md') || lower.endsWith('.txt'))
    return <ArticleIcon sx={{ fontSize: 20, color: 'secondary.main' }} />
  return <DescriptionIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
}

function meetingDateParts(value: string): { day: string; month: string; time: string } {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { day: '—', month: '', time: value }
  return {
    day: String(date.getDate()).padStart(2, '0'),
    month: date.toLocaleString(undefined, { month: 'short' }).toUpperCase(),
    time: date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
  }
}

// Local YYYY-MM-DD key so native date-picker values compare directly.
function localDateKey(date: Date): string {
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  )
}

function formatUpdatedTime(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function SourceTab({
  active,
  label,
  meta,
  onClick,
}: {
  active: boolean
  label: string
  meta: string
  onClick: () => void
}) {
  return (
    <Box
      component="button"
      type="button"
      aria-pressed={active}
      onClick={onClick}
      sx={{
        all: 'unset',
        cursor: 'pointer',
        px: { xs: 1.75, md: 2.5 },
        py: 1.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.2,
        borderBottom: '2px solid',
        borderColor: active ? colors.spruce : 'transparent',
        bgcolor: active ? colors.spruceSoft : 'transparent',
        color: active ? colors.spruceDeep : 'text.primary',
        transition: 'background-color 120ms ease, border-color 120ms ease',
        '&:hover': { bgcolor: active ? colors.spruceSoft : colors.surfaceTint },
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: colors.spruceBright,
          outlineOffset: -2,
        },
      }}
    >
      <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35 }}>{label}</Typography>
      <Typography
        sx={{
          fontSize: 10.5,
          lineHeight: 1.4,
          color: active ? colors.spruceDark : 'text.secondary',
        }}
      >
        {meta}
      </Typography>
    </Box>
  )
}

export function ImportContextTab({
  attachedStory,
  attachedMeeting,
  attachedMarkdown,
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onPersistProjectEpic,
  onStoryDraft,
  onMeetingDraft,
  onMarkdownDraft,
}: {
  attachedStory: AttachedStory | null
  attachedMeeting: AttachedMeeting | null
  attachedMarkdown: AttachedMarkdown | null
  projects: Project[]
  activeProject: Project | null
  onSelectProject: (project: Project | null) => void
  onCreateProject: (input: { name: string; description: string }) => Promise<Project>
  onPersistProjectEpic: (project: Project, epicId: string) => Promise<void>
  onStoryDraft: (result: {
    draft: GeneratedQuestionnaireDraft
    story: AttachedStory
    model: string
    attachmentsUsed: string[]
  }) => void
  onMeetingDraft: (result: {
    draft: GeneratedQuestionnaireDraft
    meeting: AttachedMeeting
    model: string
    notesUsed: number
  }) => void
  onMarkdownDraft: (result: {
    draft: GeneratedQuestionnaireDraft
    markdown: AttachedMarkdown
    model: string
    chars: number
    truncated: boolean
  }) => void
}) {
  const [sourceTab, setSourceTab] = useState<'ado' | 'teams' | 'md'>('ado')
  const [projectName, setProjectName] = useState('')
  const [projectDescription, setProjectDescription] = useState('')
  const [projectError, setProjectError] = useState('')
  const [isCreatingProject, setIsCreatingProject] = useState(false)
  const [projectRailCollapsed, setProjectRailCollapsed] = useState(false)

  async function handleCreateProject(event: { preventDefault: () => void }) {
    event.preventDefault()
    setProjectError('')
    if (projectName.trim().length < 2) {
      setProjectError('Give the project a name (at least 2 characters).')
      return
    }
    setIsCreatingProject(true)
    try {
      const created = await onCreateProject({
        name: projectName.trim(),
        description: projectDescription.trim(),
      })
      selectProject(created)
      setProjectName('')
      setProjectDescription('')
    } catch (createError) {
      setProjectError(
        createError instanceof Error ? createError.message : 'Could not create the project',
      )
    } finally {
      setIsCreatingProject(false)
    }
  }
  const mdInputRef = useRef<HTMLInputElement>(null)
  const activeProjectIdRef = useRef<string | null>(activeProject?.id ?? null)
  const [mdFiles, setMdFiles] = useState<ProjectFile[]>([])
  const [selectedMdIds, setSelectedMdIds] = useState<string[]>([])
  const [previewMdId, setPreviewMdId] = useState<string | null>(null)
  const [isLoadingMdFiles, setIsLoadingMdFiles] = useState(false)
  const [isUploadingMd, setIsUploadingMd] = useState(false)
  const [mdTitle, setMdTitle] = useState('')
  const [mdError, setMdError] = useState('')
  const [isDragOverMd, setIsDragOverMd] = useState(false)
  const [isGeneratingFromMarkdown, setIsGeneratingFromMarkdown] = useState(false)
  const [teamsSource, setTeamsSource] = useState<'demo' | 'graph'>('demo')
  const [meetings, setMeetings] = useState<TeamsMeeting[]>([])
  const [meetingDateFrom, setMeetingDateFrom] = useState('')
  const [meetingDateTo, setMeetingDateTo] = useState('')
  const [selectedMeetingId, setSelectedMeetingId] = useState('')
  const [meetingInsights, setMeetingInsights] = useState<MeetingInsights | null>(null)
  const [isLoadingMeetings, setIsLoadingMeetings] = useState(true)
  const [isLoadingInsights, setIsLoadingInsights] = useState(false)
  const [teamsError, setTeamsError] = useState('')
  const [isGeneratingFromMeeting, setIsGeneratingFromMeeting] = useState(false)
  const [adoSource, setAdoSource] = useState<'demo' | 'ado'>('demo')
  const [epicIdInput, setEpicIdInput] = useState('')
  const [epic, setEpic] = useState<AdoTreeNode | null>(null)
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const [selectedStoryId, setSelectedStoryId] = useState('')
  const [storyDesign, setStoryDesign] = useState<StoryDesign | null>(null)
  const [isLoadingAdo, setIsLoadingAdo] = useState(false)
  const [isRefreshingEpic, setIsRefreshingEpic] = useState(false)
  const [epicRefreshedAt, setEpicRefreshedAt] = useState<string | null>(null)
  const [isLoadingDesign, setIsLoadingDesign] = useState(false)
  const [adoError, setAdoError] = useState('')
  const [isGeneratingFromStory, setIsGeneratingFromStory] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState<EpicRefreshSetting | null>(null)
  const [refreshDialogOpen, setRefreshDialogOpen] = useState(false)
  const [autoRefreshHours, setAutoRefreshHours] = useState('4')
  const [autoRefreshError, setAutoRefreshError] = useState('')
  const [isSavingAutoRefresh, setIsSavingAutoRefresh] = useState(false)

  /**
   * Every source section below the project root is scoped to the active
   * project. Switching (or clearing) the project must drop the previous
   * project's loaded Epic board, story/meeting details and MD file —
   * otherwise project 1's context keeps showing under project 2.
   */
  function resetSourceContext() {
    setEpicIdInput('')
    setEpic(null)
    setExpandedIds([])
    setSelectedStoryId('')
    setStoryDesign(null)
    setAdoError('')
    setEpicRefreshedAt(null)
    setAutoRefresh(null)
    setRefreshDialogOpen(false)
    setAutoRefreshHours('4')
    setAutoRefreshError('')
    setSelectedMeetingId('')
    setMeetingInsights(null)
    setMeetingDateFrom('')
    setMeetingDateTo('')
    setTeamsError('')
    setMdFiles([])
    setSelectedMdIds([])
    setPreviewMdId(null)
    setMdTitle('')
    setMdError('')
    setIsDragOverMd(false)
  }

  function selectProject(project: Project | null) {
    activeProjectIdRef.current = project?.id ?? null
    resetSourceContext()
    onSelectProject(project)
    // The Epic number is asked once per project: re-selecting a project with
    // a saved Epic reloads its board automatically (Change Epic edits it).
    if (project?.adoEpicId) {
      void lookupEpic(project.adoEpicId)
    }
  }

  // Markdown files belong to the active project and persist server-side:
  // reload the saved list whenever the project changes (incl. after restart).
  useEffect(() => {
    const projectId = activeProject?.id
    if (!projectId) {
      setMdFiles([])
      setSelectedMdIds([])
      setPreviewMdId(null)
      return
    }
    let cancelled = false
    setIsLoadingMdFiles(true)
    fetchProjectFilesRequest(projectId)
      .then((files) => {
        if (cancelled) return
        setMdFiles(files)
        setSelectedMdIds(files.map((file) => file.id))
        setPreviewMdId(files[0]?.id ?? null)
        if (files[0]?.title) setMdTitle((current) => current || files[0].title)
      })
      .catch(() => {
        if (!cancelled) setMdError('Could not load saved Markdown files for this project.')
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMdFiles(false)
      })
    return () => {
      cancelled = true
    }
    // mdTitle is intentionally not a dependency: only seed it when empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject?.id])

  function collectAllIds(node: AdoTreeNode): string[] {
    return [node.id, ...node.children.flatMap(collectAllIds)]
  }

  function countWorkItems(node: AdoTreeNode, type: AdoTreeNode['workItemType']): number {
    return (
      (node.workItemType === type ? 1 : 0) +
      node.children.reduce((sum, child) => sum + countWorkItems(child, type), 0)
    )
  }

  // Looks up one Epic by ticket number; the backend verifies the work item is
  // an Epic and returns only its Feature -> User Story descendants.
  async function lookupEpic(rawId: string) {
    const projectAtStart = activeProjectIdRef.current
    const id = rawId.trim()
    setAdoError('')
    setStoryDesign(null)
    setSelectedStoryId('')
    setEpicRefreshedAt(null)
    if (!/^\d+$/.test(id)) {
      setEpic(null)
      setExpandedIds([])
      setAdoError('Enter a ticket number (digits only, for example 1001).')
      return
    }
    setIsLoadingAdo(true)
    try {
      const result = await fetchAdoEpic(id)
      if (activeProjectIdRef.current !== projectAtStart) return
      setAdoSource(result.source)
      setEpic(result.epic)
      setExpandedIds(collectAllIds(result.epic))
      setEpicRefreshedAt(result.refreshedAt ?? new Date().toISOString())
      const projectForEpic = projects.find((candidate) => candidate.id === projectAtStart)
      if (projectForEpic && projectForEpic.adoEpicId !== result.epic.id) {
        void onPersistProjectEpic(projectForEpic, result.epic.id).catch(() => undefined)
      }
      // A saved auto-refresh schedule belongs to the previous Epic only.
      if (autoRefresh && autoRefresh.epicId !== result.epic.id) {
        await clearEpicRefreshSetting().catch(() => undefined)
        setAutoRefresh(null)
      }
    } catch (lookupError) {
      setEpic(null)
      setExpandedIds([])
      setAdoError(
        lookupError instanceof Error ? lookupError.message : 'Could not load that Epic ticket',
      )
    } finally {
      setIsLoadingAdo(false)
    }
  }

  // Re-fetches the currently loaded Epic live (manual Refresh or scheduled
  // auto-refresh), keeping the tree visible while it updates and refreshing
  // the selected User story design if that story still exists.
  async function refreshEpic(id: string) {
    setIsRefreshingEpic(true)
    setAdoError('')
    try {
      const result = await fetchAdoEpic(id)
      const ids = collectAllIds(result.epic)
      const refreshedAt = result.refreshedAt ?? new Date().toISOString()
      setAdoSource(result.source)
      setEpic(result.epic)
      setExpandedIds(ids)
      setEpicRefreshedAt(refreshedAt)
      setAutoRefresh((previous) =>
        previous && previous.epicId === id
          ? { ...previous, lastRefreshedAt: refreshedAt }
          : previous,
      )
      if (selectedStoryId) {
        if (ids.includes(selectedStoryId)) {
          await selectStory(selectedStoryId)
        } else {
          setSelectedStoryId('')
          setStoryDesign(null)
        }
      }
    } catch (refreshError) {
      setAdoError(
        refreshError instanceof Error ? refreshError.message : 'Could not refresh Epic hierarchy',
      )
    } finally {
      setIsRefreshingEpic(false)
    }
  }

  function changeEpic() {
    setEpicIdInput(epic?.id ?? activeProject?.adoEpicId ?? '')
    setEpic(null)
    setExpandedIds([])
    setSelectedStoryId('')
    setStoryDesign(null)
    setEpicRefreshedAt(null)
    setAdoError('')
    if (autoRefresh) {
      void clearEpicRefreshSetting().catch(() => undefined)
      setAutoRefresh(null)
    }
  }

  function openAutoRefreshDialog() {
    setAutoRefreshError('')
    setAutoRefreshHours(String(autoRefresh ? autoRefresh.intervalHours : 4))
    setRefreshDialogOpen(true)
  }

  async function handleSaveAutoRefresh() {
    if (!epic) return
    const hours = Number(autoRefreshHours)
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
      setAutoRefreshError('Enter a whole number of hours between 1 and 168.')
      return
    }
    setAutoRefreshError('')
    setIsSavingAutoRefresh(true)
    try {
      const result = await saveEpicRefreshSetting(epic.id, hours)
      setAutoRefresh(result.setting)
      setRefreshDialogOpen(false)
      await refreshEpic(epic.id)
    } catch (saveError) {
      setAutoRefreshError(
        saveError instanceof Error ? saveError.message : 'Could not save auto-refresh schedule',
      )
    } finally {
      setIsSavingAutoRefresh(false)
    }
  }

  async function handleDisableAutoRefresh() {
    setIsSavingAutoRefresh(true)
    setAutoRefreshError('')
    try {
      await clearEpicRefreshSetting()
      setAutoRefresh(null)
      setRefreshDialogOpen(false)
    } catch (disableError) {
      setAutoRefreshError(
        disableError instanceof Error ? disableError.message : 'Could not turn off auto-refresh',
      )
    } finally {
      setIsSavingAutoRefresh(false)
    }
  }

  // On mount, restore the FDE's saved auto-refresh schedule and load its Epic
  // once so a returning user does not have to enter the ticket again.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await fetchEpicRefreshSetting()
        if (cancelled) return
        setAutoRefresh(result.setting)
        if (result.setting) {
          setEpicIdInput(result.setting.epicId)
          await lookupEpic(result.setting.epicId)
        }
      } catch {
        // No saved schedule (or endpoint unavailable): start with no Epic loaded.
      }
    })()
    return () => {
      cancelled = true
    }
    // Restore once on mount; lookupEpic closures use the initial state intentionally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Run the scheduled refresh while the page is open. Due time is computed
  // from the server's lastRefreshedAt, so reloads do not reset the clock.
  useEffect(() => {
    if (!epic || !autoRefresh || autoRefresh.epicId !== epic.id) return
    const intervalMs = autoRefresh.intervalHours * 60 * 60 * 1000
    const last = autoRefresh.lastRefreshedAt ? Date.parse(autoRefresh.lastRefreshedAt) : 0
    const dueIn = Math.max(1500, Math.min(last + intervalMs - Date.now(), 2_147_000_000))
    const timer = window.setTimeout(() => {
      void refreshEpic(epic.id)
    }, dueIn)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epic, autoRefresh, selectedStoryId])

  const loadTeamsMeetings = useCallback(async () => {
    setIsLoadingMeetings(true)
    setTeamsError('')
    try {
      const result = await fetchTeamsMeetings()
      setTeamsSource(result.source)
      setMeetings(result.meetings)
    } catch (meetingsError) {
      setTeamsError(
        meetingsError instanceof Error ? meetingsError.message : 'Could not load Teams meetings',
      )
    } finally {
      setIsLoadingMeetings(false)
    }
  }, [])

  useEffect(() => {
    void loadTeamsMeetings()
  }, [loadTeamsMeetings])

  async function selectMeeting(id: string) {
    const projectAtStart = activeProjectIdRef.current
    setSelectedMeetingId(id)
    setMeetingInsights(null)
    setTeamsError('')
    setIsLoadingInsights(true)
    try {
      const insights = await fetchMeetingInsights(id)
      if (activeProjectIdRef.current !== projectAtStart) return
      setMeetingInsights(insights)
    } catch (insightsError) {
      setTeamsError(
        insightsError instanceof Error
          ? insightsError.message
          : 'Could not fetch the facilitator summary',
      )
    } finally {
      setIsLoadingInsights(false)
    }
  }

  async function selectStory(id: string) {
    const projectAtStart = activeProjectIdRef.current
    setSelectedStoryId(id)
    setAdoError('')
    setIsLoadingDesign(true)
    try {
      const design = await fetchStoryDesign(id)
      if (activeProjectIdRef.current !== projectAtStart) return
      setStoryDesign(design)
    } catch (designError) {
      setStoryDesign(null)
      setAdoError(
        designError instanceof Error ? designError.message : 'Could not fetch story design',
      )
    } finally {
      setIsLoadingDesign(false)
    }
  }

  async function handleGenerateFromStory() {
    if (!selectedStoryId) return
    setAdoError('')
    setIsGeneratingFromStory(true)
    try {
      const result = await generateQuestionnaireFromStory(selectedStoryId)
      onStoryDraft(result)
    } catch (storyGenerateError) {
      setAdoError(
        storyGenerateError instanceof Error
          ? storyGenerateError.message
          : 'Could not generate from story',
      )
    } finally {
      setIsGeneratingFromStory(false)
    }
  }

  async function handleMarkdownFiles(fileList: File[]) {
    if (!activeProject) return
    const files = [...fileList]
    if (files.length === 0) return
    setMdError('')
    setIsUploadingMd(true)
    let failures = 0
    for (const file of files) {
      const lower = file.name.toLowerCase()
      if (!lower.endsWith('.md') && !lower.endsWith('.markdown')) {
        failures++
        continue
      }
      try {
        const raw = await file.text()
        if (raw.trim().length < 20) {
          failures++
          continue
        }
        const content = raw.length > 60000 ? raw.slice(0, 60000) : raw
        const heading = content
          .split('\n')
          .find((line) => line.trim().startsWith('# '))
          ?.trim()
          .replace(/^#+\s*/, '')
        const fallbackTitle = file.name.replace(/\.(md|markdown)$/i, '').replace(/[-_]+/g, ' ')
        const created = await createProjectFileRequest(activeProject.id, {
          fileName: file.name,
          title: heading || fallbackTitle,
          content,
        })
        setMdFiles((current) => [...current, created])
        setSelectedMdIds((current) =>
          current.includes(created.id) ? current : [...current, created.id],
        )
        setPreviewMdId(created.id)
        setMdTitle((current) => current || created.title)
      } catch {
        failures++
      }
    }
    setIsUploadingMd(false)
    if (failures > 0) {
      setMdError(
        failures +
          ' file(s) could not be saved. Markdown (.md) files with at least a short paragraph are supported.',
      )
    }
  }

  function onMarkdownInputChange(event: ChangeEvent<HTMLInputElement>) {
    // Copy FIRST: clearing input.value empties the live FileList, so reading
    // event.target.files afterwards silently yields zero files.
    const files = event.target.files ? [...event.target.files] : []
    event.target.value = ''
    if (files.length > 0) void handleMarkdownFiles(files)
  }

  function onMarkdownDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setIsDragOverMd(false)
    const files = [...event.dataTransfer.files]
    if (files.length > 0) void handleMarkdownFiles(files)
  }

  async function handleRemoveMdFile(file: ProjectFile) {
    if (!activeProject) return
    setMdError('')
    try {
      await deleteProjectFileRequest(activeProject.id, file.id)
      setMdFiles((current) => {
        const next = current.filter((candidate) => candidate.id !== file.id)
        setPreviewMdId((previewId) => (previewId === file.id ? (next[0]?.id ?? null) : previewId))
        return next
      })
      setSelectedMdIds((current) => current.filter((id) => id !== file.id))
    } catch {
      setMdError('Could not remove "' + file.fileName + '". Please try again.')
    }
  }

  function toggleMdSelected(fileId: string, included: boolean) {
    setSelectedMdIds((current) =>
      included
        ? current.includes(fileId)
          ? current
          : [...current, fileId]
        : current.filter((id) => id !== fileId),
    )
  }

  async function handleGenerateFromMarkdown() {
    const selected = mdFiles.filter((file) => selectedMdIds.includes(file.id))
    if (selected.length === 0) return
    setMdError('')
    setIsGeneratingFromMarkdown(true)
    try {
      const combined = selected
        .map((file) => '# ' + file.fileName + '\n\n' + file.content)
        .join('\n\n---\n\n')
      const joinedNames = selected.map((file) => file.fileName).join(', ')
      const result = await generateQuestionnaireFromMarkdown({
        fileName: joinedNames.length > 200 ? joinedNames.slice(0, 197) + '…' : joinedNames,
        title: mdTitle.trim() || undefined,
        content: combined.slice(0, 60000),
      })
      onMarkdownDraft({
        draft: result.draft,
        markdown: { fileName: result.file.fileName, title: result.file.title },
        model: result.model,
        chars: result.file.chars,
        truncated: result.file.truncated,
      })
    } catch (mdGenerateError) {
      setMdError(
        mdGenerateError instanceof Error
          ? mdGenerateError.message
          : 'Could not generate from the Markdown files',
      )
    } finally {
      setIsGeneratingFromMarkdown(false)
    }
  }

  async function handleGenerateFromMeeting() {
    if (!selectedMeeting) return
    setTeamsError('')
    setIsGeneratingFromMeeting(true)
    try {
      const result = await generateQuestionnaireFromMeeting(selectedMeeting.id)
      onMeetingDraft(result)
    } catch (meetingGenerateError) {
      setTeamsError(
        meetingGenerateError instanceof Error
          ? meetingGenerateError.message
          : 'Could not generate from meeting summary',
      )
    } finally {
      setIsGeneratingFromMeeting(false)
    }
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function workItemIcon(type: AdoTreeNode['workItemType']) {
    if (type === 'Epic') {
      return (
        <Box
          component="span"
          sx={{
            width: 20,
            height: 20,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '4px',
            bgcolor: colors.spruceSoft,
            color: colors.spruceDark,
            fontFamily: fonts.mono,
            fontSize: 9,
            fontWeight: 500,
          }}
        >
          E
        </Box>
      )
    }
    if (type === 'Feature') {
      return (
        <Box
          component="span"
          sx={{
            width: 20,
            height: 20,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '4px',
            border: '1px solid',
            borderColor: colors.borderSoft,
            color: colors.spruce,
            fontFamily: fonts.mono,
            fontSize: 9,
            fontWeight: 500,
          }}
        >
          F
        </Box>
      )
    }
    return <DescriptionIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
  }

  function renderTreeNode(node: AdoTreeNode, depth: number) {
    const expanded = expandedIds.includes(node.id)
    const isStory = node.workItemType === 'User Story'
    const isSelected = isStory && selectedStoryId === node.id
    return (
      <Box key={node.id}>
        <Box
          component="button"
          type="button"
          aria-expanded={node.children.length > 0 ? expanded : undefined}
          onClick={() => (isStory ? void selectStory(node.id) : toggleExpanded(node.id))}
          sx={{
            all: 'unset',
            boxSizing: 'border-box',
            cursor: 'pointer',
            width: '100%',
            display: 'grid',
            gridTemplateColumns: '16px 20px 1fr auto',
            gap: 1,
            alignItems: 'center',
            pl: 1 + depth * 1.5,
            pr: 1,
            py: 0.85,
            borderRadius: '4px',
            bgcolor: isSelected ? colors.spruceSoft : 'transparent',
            color: isSelected ? colors.spruceDeep : 'text.primary',
            boxShadow: isSelected ? 'inset 2px 0 0 ' + colors.spruce : 'none',
            transition: 'background-color 120ms ease',
            '&:hover': { bgcolor: isSelected ? colors.spruceSoft : colors.surfaceTint },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: colors.spruceBright,
              outlineOffset: -2,
            },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', color: 'text.secondary' }}>
            {node.children.length > 0 ? (
              expanded ? (
                <ExpandMoreIcon sx={{ fontSize: 16 }} />
              ) : (
                <ChevronRightIcon sx={{ fontSize: 16 }} />
              )
            ) : null}
          </Box>
          {workItemIcon(node.workItemType)}
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: 12.5,
                fontWeight: isStory ? 500 : 600,
                lineHeight: 1.35,
                color: 'inherit',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {node.title}
            </Typography>
            <Typography
              sx={{
                mt: 0.2,
                fontSize: 10.5,
                lineHeight: 1.4,
                color: isSelected ? colors.spruceDark : 'text.secondary',
              }}
            >
              {node.workItemType} · #{node.id} · {node.state}
            </Typography>
          </Box>
          {isStory && attachedStory?.id === node.id ? (
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'success.main' }} />
          ) : null}
        </Box>
        <Collapse in={expanded} timeout="auto" unmountOnExit>
          <Box>{node.children.map((child) => renderTreeNode(child, depth + 1))}</Box>
        </Collapse>
      </Box>
    )
  }

  const meetingsInRange = meetings.filter((meeting) => {
    const start = new Date(meeting.startDateTime)
    if (Number.isNaN(start.getTime())) return true
    const day = localDateKey(start)
    if (meetingDateFrom && day < meetingDateFrom) return false
    if (meetingDateTo && day > meetingDateTo) return false
    return true
  })
  const meetingDateFilterActive = Boolean(meetingDateFrom || meetingDateTo)
  const selectedMeeting = meetings.find((meeting) => meeting.id === selectedMeetingId) ?? null

  function refreshActiveSource() {
    if (sourceTab === 'ado') {
      if (epicIdInput.trim()) void lookupEpic(epicIdInput)
    } else if (sourceTab === 'teams') {
      void loadTeamsMeetings()
    }
  }

  return (
    <Box sx={{ height: { lg: '100%' }, minHeight: { lg: 0 } }}>
      <Box
        sx={{
          display: 'grid',
          height: { lg: '100%' },
          minHeight: { lg: 0 },
          gridTemplateColumns: {
            xs: '1fr',
            lg: projectRailCollapsed ? '52px minmax(0, 1fr)' : '320px minmax(0, 1fr)',
          },
          gap: { xs: 2.5, lg: 3 },
          alignItems: 'start',
        }}
      >
        <Box
          sx={{
            position: { lg: 'sticky' },
            top: { lg: 0 },
            minWidth: 0,
            minHeight: { lg: 0 },
            maxHeight: { lg: '100%' },
            overflowY: { lg: 'auto' },
          }}
        >
          {projectRailCollapsed ? (
            <Box
              sx={{
                border: '1px solid ' + colors.border,
                bgcolor: colors.surfaceSubtle,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1.25,
                py: 1.25,
                px: 0.75,
              }}
            >
              <IconButton
                size="small"
                aria-label="Expand project panel"
                title="Expand project panel"
                onClick={() => setProjectRailCollapsed(false)}
              >
                <ChevronRightIcon fontSize="small" />
              </IconButton>
              {activeProject ? (
                <Box
                  title={activeProject.name}
                  aria-label={'Active project: ' + activeProject.name}
                  sx={{
                    width: 36,
                    height: 36,
                    display: 'grid',
                    placeItems: 'center',
                    bgcolor: colors.spruce,
                    color: '#f5f0e3',
                    fontFamily: fonts.mono,
                    fontSize: 12,
                    fontWeight: 600,
                    borderRadius: '3px',
                  }}
                >
                  {activeProject.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((word) => word[0]?.toUpperCase() ?? '')
                    .join('')}
                </Box>
              ) : (
                <MonoLabel sx={{ fontSize: 9 }}>Root</MonoLabel>
              )}
            </Box>
          ) : (
            <Panel ticks sx={{ p: 2.25 }}>
              <Stack
                direction="row"
                sx={{
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 2,
                  flexWrap: 'wrap',
                }}
              >
                <Box>
                  <MonoLabel color="secondary.main" sx={{ fontSize: 9.5, letterSpacing: '0.14em' }}>
                    Root · Import context
                  </MonoLabel>
                  <Typography
                    component="h2"
                    sx={{
                      fontFamily: fonts.display,
                      fontSize: 17,
                      fontWeight: 600,
                      color: colors.ink,
                      mt: 0.5,
                    }}
                  >
                    Create project
                  </Typography>
                  <Typography
                    sx={{
                      mt: 0.4,
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      color: 'text.secondary',
                      maxWidth: '58ch',
                    }}
                  >
                    One project per client/engagement. Everything imported underneath it — stories,
                    meetings, MD files — and every questionnaire generated from them carries this
                    project.
                  </Typography>
                </Box>
                {activeProject ? (
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Stamp label={'Active · ' + activeProject.name} color="primary.main" solid />
                    <Button size="small" variant="text" onClick={() => selectProject(null)}>
                      Clear
                    </Button>
                    <IconButton
                      size="small"
                      aria-label="Collapse project panel"
                      title="Collapse project panel — give the sources more space"
                      onClick={() => setProjectRailCollapsed(true)}
                      sx={{ flexShrink: 0 }}
                    >
                      <ChevronLeftIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                ) : (
                  <IconButton
                    size="small"
                    aria-label="Collapse project panel"
                    title="Collapse project panel — give the sources more space"
                    onClick={() => setProjectRailCollapsed(true)}
                    sx={{ flexShrink: 0 }}
                  >
                    <ChevronLeftIcon fontSize="small" />
                  </IconButton>
                )}
              </Stack>

              <Box
                component="form"
                onSubmit={handleCreateProject}
                sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 2 }}
              >
                <TextField
                  label="Project name"
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                  placeholder="e.g. Acme Plant 2 — process discovery"
                  sx={{ width: '100%' }}
                  slotProps={{ htmlInput: { maxLength: 120 } }}
                  required
                />
                <TextField
                  label="Description (optional)"
                  value={projectDescription}
                  onChange={(event) => setProjectDescription(event.target.value)}
                  placeholder="What is this engagement about?"
                  sx={{ width: '100%' }}
                  slotProps={{ htmlInput: { maxLength: 500 } }}
                />
                <Button
                  type="submit"
                  variant="contained"
                  disabled={isCreatingProject || projectName.trim().length < 2}
                  startIcon={
                    isCreatingProject ? <CircularProgress size={15} color="inherit" /> : undefined
                  }
                  sx={{ flexShrink: 0, alignSelf: 'stretch', minHeight: 40 }}
                >
                  {isCreatingProject ? 'Creating…' : 'Create project'}
                </Button>
              </Box>
              {projectError ? (
                <Alert severity="error" sx={{ mt: 1.5 }}>
                  {projectError}
                </Alert>
              ) : null}

              <Box sx={{ mt: 2 }}>
                <MonoLabel sx={{ fontSize: 9.5 }}>
                  {projects.length
                    ? 'Your projects · select one to bifurcate context'
                    : 'No projects yet'}
                </MonoLabel>
                {projects.length === 0 ? (
                  <Typography sx={{ mt: 0.75, fontSize: 12.5, color: 'text.secondary' }}>
                    Create the first project above — the Azure DevOps, Teams and MD file sections
                    open underneath it.
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    {projects.map((project) => {
                      const selected = activeProject?.id === project.id
                      return (
                        <Box
                          key={project.id}
                          component="button"
                          type="button"
                          aria-pressed={selected}
                          onClick={() => selectProject(selected ? null : project)}
                          sx={{
                            all: 'unset',
                            cursor: 'pointer',
                            boxSizing: 'border-box',
                            width: '100%',
                            textAlign: 'left',
                            border: '1px solid ' + (selected ? colors.spruce : colors.border),
                            borderLeft: '3px solid ' + (selected ? colors.brand : colors.border),
                            bgcolor: selected ? colors.spruceSoft : colors.surfaceSubtle,
                            px: 1.5,
                            py: 1,
                            transition: 'background-color 140ms ease, border-color 140ms ease',
                            '&:hover': {
                              bgcolor: selected ? colors.spruceSoft : colors.surfaceTint,
                            },
                            '&:focus-visible': {
                              outline: '2px solid',
                              outlineColor: colors.brand,
                              outlineOffset: 2,
                            },
                          }}
                        >
                          <Typography
                            sx={{
                              fontSize: 13,
                              fontWeight: 600,
                              lineHeight: 1.35,
                              color: colors.ink,
                            }}
                          >
                            {project.name}
                          </Typography>
                          {project.description ? (
                            <Typography
                              sx={{
                                mt: 0.2,
                                fontSize: 11.5,
                                lineHeight: 1.45,
                                color: 'text.secondary',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {project.description}
                            </Typography>
                          ) : null}
                          <MonoLabel sx={{ fontSize: 8.5, mt: 0.5, display: 'block' }}>
                            {selected ? 'Active project' : 'Select project'}
                          </MonoLabel>
                        </Box>
                      )
                    })}
                  </Stack>
                )}
              </Box>
            </Panel>
          )}
        </Box>

        <Box
          sx={{
            minWidth: 0,
            minHeight: 0,
            height: { lg: '100%' },
            maxHeight: { xs: 'calc(100dvh - 170px)', lg: '100%' },
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            pr: { lg: 0.5 },
          }}
        >
          <Typography sx={{ fontSize: 13, lineHeight: 1.6, color: 'text.secondary', mb: 2 }}>
            Start at the root: create or select a project. Every source below — Azure DevOps user
            stories, Teams meetings, MD files — belongs to that project, so context stays bifurcated
            by project. Pick a story, meeting or file, then generate a draft questionnaire. The
            draft opens in Create for review. Nothing is published automatically.
          </Typography>

          <Stack
            direction="row"
            spacing={1}
            sx={{ mb: 2, flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
          >
            {activeProject ? (
              <Stamp label={'Project · ' + activeProject.name} color="primary.main" solid />
            ) : null}
            {attachedStory ? (
              <Stamp
                label={'Story #' + attachedStory.id + ' attached'}
                color="success.main"
                solid
              />
            ) : null}
            {attachedMeeting ? (
              <Stamp label="Teams meeting attached" color="success.main" solid />
            ) : null}
            {attachedMarkdown ? (
              <Stamp
                label={'Markdown · ' + attachedMarkdown.fileName + ' attached'}
                color="success.main"
                solid
              />
            ) : null}
          </Stack>

          {activeProject ? (
            <Panel ticks>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'stretch',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  flexWrap: 'wrap',
                }}
              >
                <Stack direction="row" sx={{ alignItems: 'stretch' }}>
                  <SourceTab
                    active={sourceTab === 'ado'}
                    label="Azure DevOps"
                    meta={'User stories · ' + (adoSource === 'demo' ? 'demo data' : 'live')}
                    onClick={() => setSourceTab('ado')}
                  />
                  <SourceTab
                    active={sourceTab === 'teams'}
                    label="Microsoft Teams"
                    meta={'Meetings · ' + (teamsSource === 'demo' ? 'demo data' : 'live')}
                    onClick={() => setSourceTab('teams')}
                  />
                  <SourceTab
                    active={sourceTab === 'md'}
                    label="MD files"
                    meta={
                      attachedMarkdown ? attachedMarkdown.fileName : 'Markdown · upload a .md file'
                    }
                    onClick={() => setSourceTab('md')}
                  />
                </Stack>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', px: 2, py: 1 }}>
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      bgcolor:
                        sourceTab === 'md'
                          ? 'success.main'
                          : (sourceTab === 'ado' ? adoSource : teamsSource) === 'demo'
                            ? 'warning.main'
                            : 'success.main',
                    }}
                  />
                  <MonoLabel sx={{ fontSize: 9 }}>
                    {sourceTab === 'md'
                      ? 'Local file'
                      : (sourceTab === 'ado' ? adoSource : teamsSource) === 'demo'
                        ? 'Synthetic demo'
                        : 'Connected'}
                  </MonoLabel>
                  <IconButton
                    aria-label="Refresh active source"
                    size="small"
                    onClick={refreshActiveSource}
                  >
                    <RefreshIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </Stack>
              </Box>

              {sourceTab === 'ado' ? (
                <Box>
                  {!epic ? (
                    <Box
                      component="form"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void lookupEpic(epicIdInput)
                      }}
                      sx={{
                        p: 2,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 1.25,
                        flexWrap: { xs: 'wrap', sm: 'nowrap' },
                      }}
                    >
                      <TextField
                        label="Epic ticket number"
                        placeholder="e.g. 1001"
                        size="small"
                        value={epicIdInput}
                        onChange={(event) => setEpicIdInput(event.target.value)}
                        helperText={
                          adoSource === 'demo'
                            ? 'Demo data: try Epic 1001'
                            : 'Loaded only for the Epic you enter'
                        }
                        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                        sx={{ width: { xs: '100%', sm: 240 }, flexShrink: 0 }}
                      />
                      <Button
                        type="submit"
                        variant="contained"
                        size="small"
                        startIcon={
                          isLoadingAdo ? (
                            <CircularProgress size={14} color="inherit" />
                          ) : (
                            <SearchIcon />
                          )
                        }
                        disabled={isLoadingAdo}
                        sx={{ minHeight: 40 }}
                      >
                        {isLoadingAdo ? 'Checking…' : 'Load Epic'}
                      </Button>
                      <Typography
                        sx={{
                          pt: 1.1,
                          flexGrow: 1,
                          minWidth: 180,
                          fontSize: 12,
                          lineHeight: 1.6,
                          color: 'text.secondary',
                        }}
                      >
                        We verify the ticket is an Epic, then pull only its Features and User
                        stories from Azure DevOps.
                      </Typography>
                    </Box>
                  ) : (
                    <Box
                      sx={{
                        px: 2,
                        py: 1.5,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                        flexWrap: 'wrap',
                      }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <Stamp label={'Epic #' + epic.id} color="primary.main" solid />
                        <Typography
                          noWrap
                          sx={{
                            fontSize: 12.5,
                            color: 'text.secondary',
                            maxWidth: { xs: '100%', sm: 360 },
                          }}
                        >
                          {epic.title}
                        </Typography>
                      </Stack>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                      >
                        {autoRefresh && autoRefresh.epicId === epic.id ? (
                          <Stamp
                            label={'Auto-refresh every ' + autoRefresh.intervalHours + 'h'}
                            color="success.main"
                          />
                        ) : null}
                        <Button size="small" variant="text" onClick={changeEpic}>
                          Change Epic
                        </Button>
                      </Stack>
                    </Box>
                  )}
                  {adoError ? (
                    <Alert severity="error" sx={{ m: 2 }}>
                      {adoError}
                    </Alert>
                  ) : null}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', lg: '0.82fr 1.18fr' },
                      alignItems: 'stretch',
                      height: { lg: 'min(68vh, 620px)' },
                      minHeight: 0,
                    }}
                  >
                    <Box
                      sx={{
                        borderRight: { lg: '1px solid' },
                        borderBottom: { xs: '1px solid', lg: 'none' },
                        borderColor: 'divider',
                        p: 2,
                        display: 'flex',
                        flexDirection: 'column',
                        height: { lg: '100%' },
                        maxHeight: { xs: '70vh', lg: '100%' },
                        minHeight: 0,
                        overflow: 'hidden',
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.5,
                          mb: 1.25,
                          flexShrink: 0,
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                            Epic hierarchy
                          </Typography>
                          <MonoLabel sx={{ display: 'block', mt: 0.35, fontSize: 9 }}>
                            {isLoadingAdo
                              ? '…'
                              : epic
                                ? countWorkItems(epic, 'Feature') +
                                  ' features · ' +
                                  countWorkItems(epic, 'User Story') +
                                  ' stories' +
                                  (epicRefreshedAt
                                    ? ' · updated ' + formatUpdatedTime(epicRefreshedAt)
                                    : '')
                                : 'No Epic loaded'}
                          </MonoLabel>
                        </Box>
                        {epic ? (
                          <Stack
                            direction="row"
                            spacing={0.5}
                            sx={{ alignItems: 'center', flexShrink: 0 }}
                          >
                            <IconButton
                              aria-label="Refresh Epic hierarchy"
                              title="Refresh Epic hierarchy"
                              size="small"
                              onClick={() => void refreshEpic(epic.id)}
                              disabled={isRefreshingEpic || isLoadingAdo}
                            >
                              {isRefreshingEpic ? (
                                <CircularProgress size={16} />
                              ) : (
                                <RefreshIcon sx={{ fontSize: 18 }} />
                              )}
                            </IconButton>
                            <IconButton
                              aria-label="Auto-refresh settings"
                              title={
                                autoRefresh && autoRefresh.epicId === epic.id
                                  ? 'Auto-refresh: every ' + autoRefresh.intervalHours + ' hours'
                                  : 'Auto-refresh settings'
                              }
                              size="small"
                              onClick={openAutoRefreshDialog}
                              sx={{
                                color:
                                  autoRefresh && autoRefresh.epicId === epic.id
                                    ? colors.spruce
                                    : undefined,
                              }}
                            >
                              <ScheduleIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                          </Stack>
                        ) : null}
                      </Stack>
                      <Box
                        sx={{
                          flexGrow: 1,
                          minHeight: 0,
                          overflowY: 'auto',
                          overscrollBehavior: 'contain',
                          pr: 0.5,
                        }}
                      >
                        {isLoadingAdo ? (
                          <Box sx={{ py: 2 }}>
                            <MonoLabel>Loading Epic…</MonoLabel>
                          </Box>
                        ) : !epic ? (
                          <Typography
                            sx={{ py: 2, fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                          >
                            Enter an Epic ticket number above and click Load Epic to see its
                            Features and User stories.
                          </Typography>
                        ) : (
                          <Box sx={{ display: 'grid', gap: 0.25 }}>{renderTreeNode(epic, 0)}</Box>
                        )}
                      </Box>
                      <Typography
                        sx={{
                          mt: 2,
                          pt: 1.5,
                          borderTop: '1px solid',
                          borderColor: 'divider',
                          fontSize: 11.5,
                          lineHeight: 1.65,
                          color: 'text.secondary',
                          flexShrink: 0,
                        }}
                      >
                        Epic → Feature → User story. Select a story to see its details.
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        p: { xs: 2, md: 2.75 },
                        minWidth: 0,
                        minHeight: 0,
                        height: { lg: '100%' },
                        maxHeight: { xs: '70vh', lg: '100%' },
                        overflowY: 'auto',
                        overscrollBehavior: 'contain',
                      }}
                    >
                      {isLoadingDesign ? (
                        <Box sx={{ py: 3 }}>
                          <MonoLabel>Loading story details…</MonoLabel>
                        </Box>
                      ) : !storyDesign ? (
                        <EmptyState
                          code="No story selected"
                          title="Select a story to see its details."
                          traceSeed={2}
                        >
                          Its description, acceptance criteria, comments, and attachment text appear
                          here. You can then generate a draft questionnaire from them.
                        </EmptyState>
                      ) : (
                        <Stack spacing={2.5}>
                          <Box>
                            <MonoLabel color="primary.main" sx={{ fontSize: 9.5 }}>
                              {[storyDesign.epicTitle, storyDesign.featureTitle]
                                .filter(Boolean)
                                .join(' → ') || 'Story'}
                            </MonoLabel>
                            <Typography
                              sx={{
                                fontSize: { xs: 19, md: 21 },
                                fontWeight: 600,
                                lineHeight: 1.3,
                                letterSpacing: '-0.01em',
                                mt: 0.5,
                                color: colors.ink,
                              }}
                            >
                              {storyDesign.title}
                            </Typography>
                            <Stack
                              direction="row"
                              spacing={1}
                              sx={{ mt: 1.25, flexWrap: 'wrap', gap: 1 }}
                            >
                              <Stamp label={'Story #' + storyDesign.id} />
                              <Stamp label={storyDesign.state} />
                              <Stamp
                                label={storyDesign.source === 'demo' ? 'Demo data' : 'Live ADO'}
                                color={
                                  storyDesign.source === 'demo' ? 'warning.main' : 'success.main'
                                }
                              />
                              {attachedStory?.id === storyDesign.id ? (
                                <Stamp label="Attached" color="success.main" solid />
                              ) : null}
                            </Stack>
                          </Box>

                          {storyDesign.descriptionText ? (
                            <Box>
                              <MonoLabel sx={{ fontSize: 9.5 }}>Description</MonoLabel>
                              <Typography
                                sx={{
                                  mt: 0.5,
                                  fontSize: 13,
                                  lineHeight: 1.75,
                                  color: 'text.secondary',
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {storyDesign.descriptionText}
                              </Typography>
                            </Box>
                          ) : null}

                          {storyDesign.acceptanceCriteriaText ? (
                            <Box>
                              <MonoLabel sx={{ fontSize: 9.5 }}>Acceptance criteria</MonoLabel>
                              <Typography
                                sx={{
                                  mt: 0.5,
                                  fontSize: 13,
                                  lineHeight: 1.75,
                                  color: 'text.secondary',
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {storyDesign.acceptanceCriteriaText}
                              </Typography>
                            </Box>
                          ) : null}

                          <Box>
                            <MonoLabel sx={{ fontSize: 9.5 }}>
                              Comments / {storyDesign.comments.length}
                            </MonoLabel>
                            {storyDesign.comments.length === 0 ? (
                              <Typography
                                sx={{ mt: 0.75, fontSize: 12.5, color: 'text.secondary' }}
                              >
                                No comments on this story.
                              </Typography>
                            ) : (
                              <Box sx={{ mt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                                {storyDesign.comments.map((comment, commentIndex) => (
                                  <Stack
                                    key={commentIndex}
                                    direction="row"
                                    spacing={1.25}
                                    sx={{
                                      alignItems: 'flex-start',
                                      py: 1.5,
                                      borderBottom: '1px solid',
                                      borderColor: 'divider',
                                    }}
                                  >
                                    <Avatar
                                      sx={{
                                        width: 26,
                                        height: 26,
                                        bgcolor: colors.spruceSoft,
                                        color: colors.spruceDeep,
                                        fontSize: 9,
                                        fontWeight: 600,
                                      }}
                                    >
                                      {getInitials(comment.author)}
                                    </Avatar>
                                    <Box sx={{ minWidth: 0 }}>
                                      <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                                        {comment.author}{' '}
                                        <Box
                                          component="span"
                                          sx={{ fontSize: 10.5, color: 'text.secondary' }}
                                        >
                                          {comment.createdAt}
                                        </Box>
                                      </Typography>
                                      <Typography
                                        sx={{
                                          mt: 0.3,
                                          fontSize: 12.5,
                                          lineHeight: 1.7,
                                          color: 'text.secondary',
                                          whiteSpace: 'pre-wrap',
                                        }}
                                      >
                                        {comment.text}
                                      </Typography>
                                    </Box>
                                  </Stack>
                                ))}
                              </Box>
                            )}
                          </Box>

                          <Box>
                            <MonoLabel sx={{ fontSize: 9.5 }}>
                              Attachments / {storyDesign.attachments.length}
                            </MonoLabel>
                            {storyDesign.attachments.length === 0 ? (
                              <Typography
                                sx={{ mt: 0.75, fontSize: 12.5, color: 'text.secondary' }}
                              >
                                No files attached to this story.
                              </Typography>
                            ) : (
                              <Stack spacing={1} sx={{ mt: 1 }}>
                                {storyDesign.attachments.map((attachment) => (
                                  <Box
                                    key={attachment.id}
                                    sx={{
                                      p: 1.5,
                                      border: '1px solid',
                                      borderColor: 'divider',
                                      borderRadius: '6px',
                                      bgcolor: colors.surfaceSubtle,
                                    }}
                                  >
                                    <Stack
                                      direction="row"
                                      spacing={1.25}
                                      sx={{ alignItems: 'flex-start' }}
                                    >
                                      <Box sx={{ pt: 0.15, flexShrink: 0 }}>
                                        {fileIcon(attachment.fileName)}
                                      </Box>
                                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                        <Typography
                                          sx={{
                                            fontSize: 12,
                                            fontWeight: 600,
                                            wordBreak: 'break-word',
                                          }}
                                        >
                                          {attachment.fileName}{' '}
                                          <Box
                                            component="span"
                                            sx={{
                                              fontSize: 10.5,
                                              fontWeight: 400,
                                              color: 'text.secondary',
                                            }}
                                          >
                                            {Math.max(1, Math.round(attachment.sizeBytes / 1024))}{' '}
                                            KB
                                            {attachment.truncated ? ' · truncated' : ''}
                                          </Box>
                                        </Typography>
                                        {attachment.note ? (
                                          <Typography
                                            sx={{ mt: 0.35, fontSize: 11, color: 'warning.main' }}
                                          >
                                            {attachment.note}
                                          </Typography>
                                        ) : null}
                                        {attachment.extractedText ? (
                                          <Box
                                            component="pre"
                                            sx={{
                                              mt: 1,
                                              p: 1.25,
                                              maxHeight: 170,
                                              overflow: 'auto',
                                              bgcolor: colors.surface,
                                              border: '1px solid',
                                              borderColor: 'divider',
                                              borderRadius: '4px',
                                              fontFamily: fonts.mono,
                                              fontSize: 10.5,
                                              lineHeight: 1.7,
                                              whiteSpace: 'pre-wrap',
                                              color: 'text.secondary',
                                            }}
                                          >
                                            {attachment.extractedText}
                                          </Box>
                                        ) : null}
                                      </Box>
                                    </Stack>
                                  </Box>
                                ))}
                              </Stack>
                            )}
                          </Box>

                          <Box
                            sx={{
                              pt: 2,
                              borderTop: '1px solid',
                              borderColor: 'divider',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 2,
                              flexWrap: 'wrap',
                            }}
                          >
                            <Button
                              variant="contained"
                              startIcon={
                                isGeneratingFromStory ? (
                                  <CircularProgress size={16} color="inherit" />
                                ) : (
                                  <AutoAwesomeIcon />
                                )
                              }
                              onClick={() => void handleGenerateFromStory()}
                              disabled={isGeneratingFromStory}
                            >
                              {isGeneratingFromStory
                                ? 'Generating draft…'
                                : 'Generate draft questionnaire'}
                            </Button>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                              The draft opens in Create for review.
                            </Typography>
                          </Box>
                        </Stack>
                      )}
                    </Box>
                  </Box>
                </Box>
              ) : sourceTab === 'teams' ? (
                <Box>
                  {teamsError ? (
                    <Alert severity="error" sx={{ m: 2 }}>
                      {teamsError}
                    </Alert>
                  ) : null}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', lg: '0.82fr 1.18fr' },
                      alignItems: 'stretch',
                    }}
                  >
                    <Box
                      sx={{
                        borderRight: { lg: '1px solid' },
                        borderBottom: { xs: '1px solid', lg: 'none' },
                        borderColor: 'divider',
                        p: 2,
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{
                          alignItems: 'baseline',
                          justifyContent: 'space-between',
                          gap: 2,
                          mb: 1.25,
                        }}
                      >
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                          Recent scheduled meetings
                        </Typography>
                        <MonoLabel sx={{ fontSize: 9 }}>
                          {isLoadingMeetings
                            ? '…'
                            : meetingDateFilterActive
                              ? meetingsInRange.length + ' of ' + meetings.length + ' found'
                              : meetings.length + ' found'}
                        </MonoLabel>
                      </Stack>
                      <Box
                        sx={{
                          p: 1.5,
                          mb: 1.25,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: colors.surfaceSubtle,
                        }}
                      >
                        <MonoLabel sx={{ fontSize: 9, display: 'block', mb: 1 }}>
                          Filter by meeting date
                        </MonoLabel>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                        >
                          <TextField
                            label="From"
                            type="date"
                            size="small"
                            value={meetingDateFrom}
                            onChange={(event) => setMeetingDateFrom(event.target.value)}
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: { max: meetingDateTo || undefined },
                            }}
                            sx={{ flex: '1 1 120px', minWidth: 120 }}
                          />
                          <TextField
                            label="To"
                            type="date"
                            size="small"
                            value={meetingDateTo}
                            onChange={(event) => setMeetingDateTo(event.target.value)}
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: { min: meetingDateFrom || undefined },
                            }}
                            sx={{ flex: '1 1 120px', minWidth: 120 }}
                          />
                          {meetingDateFilterActive ? (
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => {
                                setMeetingDateFrom('')
                                setMeetingDateTo('')
                              }}
                            >
                              Clear
                            </Button>
                          ) : null}
                        </Stack>
                      </Box>
                      {isLoadingMeetings ? (
                        <Box sx={{ py: 2 }}>
                          <MonoLabel>Loading meetings…</MonoLabel>
                        </Box>
                      ) : meetings.length === 0 ? (
                        <Typography sx={{ py: 2, fontSize: 12.5, color: 'text.secondary' }}>
                          No recent Teams meetings found.
                        </Typography>
                      ) : meetingsInRange.length === 0 ? (
                        <Box sx={{ py: 2 }}>
                          <Typography
                            sx={{ fontSize: 12.5, lineHeight: 1.6, color: 'text.secondary' }}
                          >
                            No meetings in this date range.
                          </Typography>
                          <Button
                            size="small"
                            variant="text"
                            sx={{ mt: 0.5, ml: -1 }}
                            onClick={() => {
                              setMeetingDateFrom('')
                              setMeetingDateTo('')
                            }}
                          >
                            Clear date filter
                          </Button>
                        </Box>
                      ) : (
                        <Stack spacing={0.5}>
                          {meetingsInRange.map((meeting) => {
                            const parts = meetingDateParts(meeting.startDateTime)
                            const isSelected = selectedMeetingId === meeting.id
                            return (
                              <Box
                                key={meeting.id}
                                component="button"
                                type="button"
                                onClick={() => void selectMeeting(meeting.id)}
                                aria-current={isSelected ? 'true' : undefined}
                                sx={{
                                  all: 'unset',
                                  boxSizing: 'border-box',
                                  width: '100%',
                                  cursor: 'pointer',
                                  display: 'grid',
                                  gridTemplateColumns: '46px 1fr auto',
                                  gap: 1.25,
                                  alignItems: 'center',
                                  px: 1.25,
                                  py: 1.25,
                                  borderRadius: '6px',
                                  bgcolor: isSelected ? colors.spruceSoft : 'transparent',
                                  boxShadow: isSelected ? 'inset 2px 0 0 ' + colors.spruce : 'none',
                                  transition: 'background-color 120ms ease',
                                  '&:hover': {
                                    bgcolor: isSelected ? colors.spruceSoft : colors.surfaceTint,
                                  },
                                  '&:focus-visible': {
                                    outline: '2px solid',
                                    outlineColor: colors.spruceBright,
                                    outlineOffset: -2,
                                  },
                                }}
                              >
                                <Box
                                  sx={{
                                    textAlign: 'center',
                                    borderRight: '1px solid',
                                    borderColor: isSelected ? colors.spruce : 'divider',
                                    pr: 1.25,
                                  }}
                                >
                                  <Typography
                                    sx={{
                                      fontSize: 19,
                                      fontWeight: 600,
                                      lineHeight: 1,
                                      color: isSelected ? colors.spruceDeep : colors.ink,
                                      fontVariantNumeric: 'tabular-nums',
                                    }}
                                  >
                                    {parts.day}
                                  </Typography>
                                  <Typography
                                    sx={{
                                      fontSize: 9.5,
                                      fontWeight: 600,
                                      letterSpacing: '0.04em',
                                      mt: 0.3,
                                      color: isSelected ? colors.spruceDark : 'text.secondary',
                                    }}
                                  >
                                    {parts.month}
                                  </Typography>
                                </Box>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography
                                    sx={{
                                      fontSize: 12.5,
                                      fontWeight: 600,
                                      lineHeight: 1.35,
                                      color: isSelected ? colors.spruceDeep : colors.ink,
                                      display: '-webkit-box',
                                      WebkitLineClamp: 2,
                                      WebkitBoxOrient: 'vertical',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    {meeting.subject}
                                  </Typography>
                                  <Typography
                                    sx={{
                                      mt: 0.3,
                                      fontSize: 10.5,
                                      color: isSelected ? colors.spruceDark : 'text.secondary',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {parts.time}
                                    {meeting.organizerDisplayName
                                      ? ' · ' + meeting.organizerDisplayName
                                      : ''}
                                  </Typography>
                                </Box>
                                <Stamp
                                  label={
                                    meeting.insightsStatus === 'available'
                                      ? 'Ready'
                                      : meeting.insightsStatus === 'pending'
                                        ? 'Pending'
                                        : 'Fetch'
                                  }
                                  color={
                                    meeting.insightsStatus === 'available'
                                      ? 'success.main'
                                      : meeting.insightsStatus === 'pending'
                                        ? 'warning.main'
                                        : undefined
                                  }
                                />
                              </Box>
                            )
                          })}
                        </Stack>
                      )}
                      <Typography
                        sx={{
                          mt: 2,
                          pt: 1.5,
                          borderTop: '1px solid',
                          borderColor: 'divider',
                          fontSize: 11.5,
                          lineHeight: 1.65,
                          color: 'text.secondary',
                        }}
                      >
                        Scheduled meetings only. Channel meetings are not supported by the insights
                        API.
                      </Typography>
                    </Box>

                    <Box sx={{ p: { xs: 2, md: 2.75 }, minWidth: 0 }}>
                      {isLoadingInsights ? (
                        <Box sx={{ py: 3 }}>
                          <MonoLabel>Loading meeting summary…</MonoLabel>
                        </Box>
                      ) : !selectedMeeting ? (
                        <EmptyState
                          code="No meeting selected"
                          title="Select a meeting to see its summary."
                          traceSeed={9}
                        >
                          Only the facilitator notes and action items are loaded — never chat,
                          recordings, or documents.
                        </EmptyState>
                      ) : !meetingInsights ? (
                        <Stack spacing={1.75} sx={{ py: 2, alignItems: 'flex-start' }}>
                          <Typography sx={{ fontSize: 18, fontWeight: 600, color: colors.ink }}>
                            {selectedMeeting.subject}
                          </Typography>
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                            {meetingDateParts(selectedMeeting.startDateTime).time}
                            {selectedMeeting.organizerDisplayName
                              ? ' · ' + selectedMeeting.organizerDisplayName
                              : ''}
                          </Typography>
                          <Button
                            variant="outlined"
                            startIcon={<RefreshIcon />}
                            onClick={() => void selectMeeting(selectedMeeting.id)}
                          >
                            Load summary
                          </Button>
                        </Stack>
                      ) : !meetingInsights.insightsAvailable ? (
                        <Stack spacing={1.75} sx={{ py: 2, alignItems: 'flex-start' }}>
                          <MonoLabel color="warning.main">Summary not ready</MonoLabel>
                          <Typography sx={{ fontSize: 20, fontWeight: 600, color: colors.ink }}>
                            This meeting has no summary yet.
                          </Typography>
                          <Typography
                            sx={{
                              fontSize: 13,
                              lineHeight: 1.7,
                              color: 'text.secondary',
                              maxWidth: '58ch',
                            }}
                          >
                            Microsoft publishes facilitator summaries after the meeting ends —
                            usually within minutes, sometimes up to about four hours — and only when
                            transcription or recording was on. Check again later.
                          </Typography>
                          <Button
                            variant="outlined"
                            startIcon={<RefreshIcon />}
                            onClick={() => void selectMeeting(selectedMeeting.id)}
                            sx={{ alignSelf: 'flex-start' }}
                          >
                            Check again
                          </Button>
                        </Stack>
                      ) : (
                        <Stack spacing={2.5}>
                          <Box>
                            <Stack
                              direction="row"
                              sx={{
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: 2,
                              }}
                            >
                              <Box sx={{ minWidth: 0 }}>
                                <MonoLabel color="primary.main">Facilitator summary</MonoLabel>
                                <Typography
                                  sx={{
                                    fontSize: { xs: 19, md: 21 },
                                    fontWeight: 600,
                                    lineHeight: 1.3,
                                    letterSpacing: '-0.01em',
                                    mt: 0.5,
                                    color: colors.ink,
                                  }}
                                >
                                  {meetingInsights.meeting.subject}
                                </Typography>
                              </Box>
                              <Box
                                sx={{
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: '6px',
                                  bgcolor: colors.surfaceSubtle,
                                  px: 1.5,
                                  py: 1,
                                  textAlign: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <Typography
                                  sx={{
                                    fontSize: 22,
                                    fontWeight: 600,
                                    lineHeight: 1,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {meetingInsights.notes.length}
                                </Typography>
                                <MonoLabel sx={{ fontSize: 8.5 }}>Notes</MonoLabel>
                              </Box>
                            </Stack>
                            <Stack
                              direction="row"
                              spacing={1}
                              sx={{ mt: 1.25, flexWrap: 'wrap', gap: 1 }}
                            >
                              <Stamp label={meetingInsights.actionItems.length + ' action items'} />
                              <Stamp
                                label={
                                  meetingInsights.source === 'demo'
                                    ? 'Demo data'
                                    : 'Live from Graph'
                                }
                                color={
                                  meetingInsights.source === 'demo'
                                    ? 'warning.main'
                                    : 'success.main'
                                }
                              />
                              {attachedMeeting?.id === meetingInsights.meeting.id ? (
                                <Stamp label="Attached" color="success.main" solid />
                              ) : null}
                            </Stack>
                          </Box>

                          <Box>
                            {meetingInsights.notes.map((note, noteIndex) => (
                              <Box
                                key={noteIndex}
                                sx={{
                                  display: 'grid',
                                  gridTemplateColumns: { xs: '26px 1fr', sm: '34px 1fr' },
                                  gap: { xs: 1.5, sm: 2 },
                                  py: 2,
                                  borderTop: '1px solid',
                                  borderColor: 'divider',
                                }}
                              >
                                <Box
                                  aria-hidden
                                  sx={{
                                    width: 24,
                                    height: 24,
                                    display: 'grid',
                                    placeItems: 'center',
                                    borderRadius: '4px',
                                    bgcolor: colors.spruceSoft,
                                    color: colors.spruceDark,
                                    fontFamily: fonts.mono,
                                    fontSize: 10,
                                  }}
                                >
                                  {pad(noteIndex + 1)}
                                </Box>
                                <Box>
                                  <Typography
                                    sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.45 }}
                                  >
                                    {note.title}
                                  </Typography>
                                  <Typography
                                    sx={{
                                      mt: 0.4,
                                      fontSize: 12.5,
                                      lineHeight: 1.7,
                                      color: 'text.secondary',
                                      whiteSpace: 'pre-wrap',
                                    }}
                                  >
                                    {note.text}
                                  </Typography>
                                  {note.subpoints.length > 0 ? (
                                    <Box
                                      sx={{
                                        mt: 1,
                                        pl: 1.5,
                                        borderLeft: '2px solid',
                                        borderColor: colors.borderSoft,
                                      }}
                                    >
                                      {note.subpoints.map((subpoint, subIndex) => (
                                        <Typography
                                          key={subIndex}
                                          sx={{
                                            fontSize: 11.5,
                                            lineHeight: 1.65,
                                            color: 'text.secondary',
                                            '& + &': { mt: 0.5 },
                                          }}
                                        >
                                          <Box
                                            component="span"
                                            sx={{
                                              fontSize: 10.5,
                                              fontWeight: 600,
                                              color: 'text.secondary',
                                              mr: 0.75,
                                            }}
                                          >
                                            {subpoint.title}
                                          </Box>
                                          {subpoint.text}
                                        </Typography>
                                      ))}
                                    </Box>
                                  ) : null}
                                </Box>
                              </Box>
                            ))}
                          </Box>

                          {meetingInsights.actionItems.length > 0 ? (
                            <Box>
                              <MonoLabel sx={{ fontSize: 9.5 }}>
                                Action items / {meetingInsights.actionItems.length}
                              </MonoLabel>
                              <Box
                                sx={{
                                  mt: 1,
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: '6px',
                                  overflow: 'hidden',
                                }}
                              >
                                {meetingInsights.actionItems.map((item, itemIndex) => (
                                  <Box
                                    key={itemIndex}
                                    sx={{
                                      display: 'grid',
                                      gridTemplateColumns: '20px 1fr auto',
                                      gap: 1.25,
                                      alignItems: 'flex-start',
                                      px: 1.5,
                                      py: 1.25,
                                      borderTop: itemIndex === 0 ? 'none' : '1px solid',
                                      borderColor: 'divider',
                                    }}
                                  >
                                    <AssignmentIcon
                                      sx={{ fontSize: 15, color: 'primary.main', mt: 0.15 }}
                                    />
                                    <Box sx={{ minWidth: 0 }}>
                                      <Typography
                                        sx={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.4 }}
                                      >
                                        {item.title}
                                      </Typography>
                                      <Typography
                                        sx={{
                                          mt: 0.25,
                                          fontSize: 11.5,
                                          lineHeight: 1.65,
                                          color: 'text.secondary',
                                        }}
                                      >
                                        {item.text}
                                      </Typography>
                                    </Box>
                                    {item.ownerDisplayName ? (
                                      <Stamp label={item.ownerDisplayName} />
                                    ) : null}
                                  </Box>
                                ))}
                              </Box>
                            </Box>
                          ) : null}

                          <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              pt: 2,
                              borderTop: '1px solid',
                              borderColor: 'divider',
                            }}
                          >
                            <Button
                              variant="contained"
                              startIcon={
                                isGeneratingFromMeeting ? (
                                  <CircularProgress size={16} color="inherit" />
                                ) : (
                                  <AutoAwesomeIcon />
                                )
                              }
                              onClick={() => void handleGenerateFromMeeting()}
                              disabled={isGeneratingFromMeeting}
                            >
                              {isGeneratingFromMeeting
                                ? 'Generating draft…'
                                : 'Generate draft questionnaire'}
                            </Button>
                            {meetingInsights.recapUrl ? (
                              <Button
                                component="a"
                                href={meetingInsights.recapUrl}
                                target="_blank"
                                rel="noreferrer"
                                variant="outlined"
                                startIcon={<OpenInNewIcon />}
                              >
                                Open recap
                              </Button>
                            ) : null}
                          </Stack>
                        </Stack>
                      )}
                    </Box>
                  </Box>
                </Box>
              ) : null}

              {sourceTab === 'md' ? (
                <Box sx={{ p: { xs: 2, md: 2.5 } }}>
                  <Stack spacing={2}>
                    <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
                      Upload Markdown files — process guides, SOPs, handover docs. Files are saved
                      to this project on the server, so they persist after restarts: tick the ones
                      to include, preview any of them, remove what you no longer need, then generate
                      a draft questionnaire from the selection. Generation uses the first 12,000
                      characters combined.
                    </Typography>

                    {mdError ? <Alert severity="error">{mdError}</Alert> : null}

                    <Box
                      onDragOver={(event) => {
                        event.preventDefault()
                        setIsDragOverMd(true)
                      }}
                      onDragLeave={() => setIsDragOverMd(false)}
                      onDrop={onMarkdownDrop}
                      sx={{
                        border: '1px dashed',
                        borderColor: isDragOverMd ? colors.brand : colors.border,
                        bgcolor: isDragOverMd ? colors.brandSoft : colors.surfaceSubtle,
                        px: 3,
                        py: 4,
                        textAlign: 'center',
                        transition: 'background-color 140ms ease, border-color 140ms ease',
                      }}
                    >
                      <UploadFileIcon sx={{ fontSize: 30, color: colors.brand }} />
                      <Typography sx={{ mt: 1, fontSize: 14, fontWeight: 600, color: colors.ink }}>
                        {isUploadingMd
                          ? 'Saving files…'
                          : mdFiles.length === 0
                            ? 'Drop .md files here'
                            : mdFiles.length + ' file(s) saved to this project'}
                      </Typography>
                      <Typography sx={{ mt: 0.4, fontSize: 12, color: 'text.secondary' }}>
                        or browse your files — Markdown only, multiple allowed
                      </Typography>
                      <input
                        ref={mdInputRef}
                        type="file"
                        multiple
                        accept=".md,.markdown,text/markdown"
                        onChange={onMarkdownInputChange}
                        style={{ display: 'none' }}
                        aria-label="Choose Markdown files"
                      />
                      <Button
                        variant="outlined"
                        sx={{ mt: 1.75 }}
                        disabled={isUploadingMd}
                        startIcon={isUploadingMd ? <CircularProgress size={15} /> : undefined}
                        onClick={() => mdInputRef.current?.click()}
                      >
                        {isUploadingMd ? 'Saving…' : 'Add .md files'}
                      </Button>
                    </Box>

                    {isLoadingMdFiles ? (
                      <MonoLabel>Loading saved files…</MonoLabel>
                    ) : mdFiles.length > 0 ? (
                      <>
                        <Box>
                          <MonoLabel sx={{ fontSize: 9.5 }}>
                            Saved files · {selectedMdIds.length} of {mdFiles.length} included
                          </MonoLabel>
                          <Stack spacing={1} sx={{ mt: 1 }}>
                            {mdFiles.map((file) => {
                              const included = selectedMdIds.includes(file.id)
                              const isPreview = previewMdId === file.id
                              return (
                                <Box
                                  key={file.id}
                                  sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    border: '1px solid ' + colors.border,
                                    borderLeft:
                                      '2px solid ' + (isPreview ? colors.brand : colors.border),
                                    bgcolor: isPreview ? colors.surfaceSubtle : colors.surface,
                                    px: 1.25,
                                    py: 0.75,
                                  }}
                                >
                                  <Checkbox
                                    size="small"
                                    checked={included}
                                    onChange={(event) =>
                                      toggleMdSelected(file.id, event.target.checked)
                                    }
                                    slotProps={{
                                      input: {
                                        'aria-label': 'Include ' + file.fileName + ' in generation',
                                      },
                                    }}
                                  />
                                  {fileIcon(file.fileName)}
                                  <Box
                                    component="button"
                                    type="button"
                                    onClick={() => setPreviewMdId(file.id)}
                                    sx={{
                                      all: 'unset',
                                      cursor: 'pointer',
                                      flexGrow: 1,
                                      minWidth: 0,
                                      textAlign: 'left',
                                      '&:focus-visible': {
                                        outline: '2px solid',
                                        outlineColor: colors.brand,
                                        outlineOffset: 2,
                                      },
                                    }}
                                  >
                                    <Typography
                                      noWrap
                                      sx={{
                                        fontSize: 13,
                                        fontWeight: 600,
                                        color: colors.ink,
                                      }}
                                      title={file.fileName}
                                    >
                                      {file.fileName}
                                    </Typography>
                                    <Typography
                                      noWrap
                                      sx={{ fontSize: 11.5, color: 'text.secondary' }}
                                      title={file.title}
                                    >
                                      {file.title} · {file.content.length.toLocaleString()} chars
                                    </Typography>
                                  </Box>
                                  <Button
                                    size="small"
                                    variant={isPreview ? 'contained' : 'text'}
                                    onClick={() => setPreviewMdId(file.id)}
                                    sx={{ flexShrink: 0, minHeight: 28, px: 1 }}
                                  >
                                    {isPreview ? 'Previewing' : 'Preview'}
                                  </Button>
                                  <IconButton
                                    size="small"
                                    aria-label={'Remove ' + file.fileName}
                                    title={'Remove ' + file.fileName}
                                    onClick={() => void handleRemoveMdFile(file)}
                                    sx={{ flexShrink: 0 }}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </Box>
                              )
                            })}
                          </Stack>
                        </Box>

                        <TextField
                          label="Process title for generation"
                          value={mdTitle}
                          onChange={(event) => setMdTitle(event.target.value)}
                          helperText="Defaults to the first saved file's heading. Used as the questionnaire draft title."
                          slotProps={{ htmlInput: { maxLength: 200 } }}
                        />

                        {(() => {
                          const previewFile =
                            mdFiles.find((file) => file.id === previewMdId) ?? mdFiles[0]
                          const combinedChars = mdFiles
                            .filter((file) => selectedMdIds.includes(file.id))
                            .reduce((sum, file) => sum + file.content.length, 0)
                          return previewFile ? (
                            <>
                              {combinedChars > 12000 ? (
                                <Alert severity="info">
                                  Selected files total {combinedChars.toLocaleString()} characters —
                                  generation will use the first 12,000. Tick fewer files or put the
                                  most relevant sections first.
                                </Alert>
                              ) : null}
                              <Box>
                                <MonoLabel sx={{ fontSize: 9.5 }}>
                                  Preview · {previewFile.fileName}
                                </MonoLabel>
                                <Box
                                  sx={{
                                    mt: 1,
                                    maxHeight: 320,
                                    overflowY: 'auto',
                                    border: '1px solid ' + colors.borderSoft,
                                    bgcolor: colors.surfaceSubtle,
                                    p: 2,
                                    fontFamily: fonts.mono,
                                    fontSize: 12,
                                    lineHeight: 1.65,
                                    color: 'text.secondary',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {previewFile.content}
                                </Box>
                              </Box>
                            </>
                          ) : null
                        })()}

                        <Stack
                          direction="row"
                          spacing={1.25}
                          sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
                        >
                          <Button
                            variant="contained"
                            startIcon={
                              isGeneratingFromMarkdown ? (
                                <CircularProgress size={16} color="inherit" />
                              ) : (
                                <AutoAwesomeIcon />
                              )
                            }
                            onClick={() => void handleGenerateFromMarkdown()}
                            disabled={isGeneratingFromMarkdown || selectedMdIds.length === 0}
                          >
                            {isGeneratingFromMarkdown
                              ? 'Generating draft…'
                              : 'Generate draft from ' + selectedMdIds.length + ' file(s)'}
                          </Button>
                          <Button
                            variant="text"
                            onClick={() => setSelectedMdIds([])}
                            disabled={selectedMdIds.length === 0}
                          >
                            Clear selection
                          </Button>
                        </Stack>
                      </>
                    ) : null}
                  </Stack>
                </Box>
              ) : null}
            </Panel>
          ) : (
            <Panel>
              <EmptyState
                code="No project selected"
                title="Create or select a project first."
                traceSeed={4}
              >
                <Typography sx={{ fontSize: 13, lineHeight: 1.65, color: 'text.secondary' }}>
                  The project is the root of Import context. Azure DevOps stories, Teams meetings
                  and MD files all sit underneath it, so each client’s context stays bifurcated by
                  project instead of mixing together.
                </Typography>
              </EmptyState>
            </Panel>
          )}
        </Box>
      </Box>

      <Dialog
        open={refreshDialogOpen}
        onClose={() => setRefreshDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>Auto-refresh Epic hierarchy</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, lineHeight: 1.7, color: 'text.secondary' }}>
            Automatically re-fetch this Epic’s Features and User stories from Azure DevOps while
            this page is open. The schedule is saved to your account.
          </Typography>
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <Box>
              <MonoLabel sx={{ fontSize: 9.5, display: 'block', mb: 0.75 }}>Quick pick</MonoLabel>
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                {[1, 2, 4, 6, 12, 24].map((hours) => (
                  <Button
                    key={hours}
                    type="button"
                    size="small"
                    variant={autoRefreshHours === String(hours) ? 'contained' : 'outlined'}
                    onClick={() => {
                      setAutoRefreshHours(String(hours))
                      setAutoRefreshError('')
                    }}
                    sx={{ minWidth: 48 }}
                  >
                    {hours}h
                  </Button>
                ))}
              </Stack>
            </Box>
            <TextField
              label="Refresh every (hours)"
              type="number"
              size="small"
              value={autoRefreshHours}
              onChange={(event) => {
                setAutoRefreshHours(event.target.value)
                setAutoRefreshError('')
              }}
              slotProps={{ htmlInput: { min: 1, max: 168, step: 1 } }}
              helperText="Whole number from 1 to 168 hours."
            />
            {autoRefreshError ? <Alert severity="error">{autoRefreshError}</Alert> : null}
            {autoRefresh && autoRefresh.epicId === epic?.id ? (
              <Typography sx={{ fontSize: 12, lineHeight: 1.6, color: 'text.secondary' }}>
                Currently every {autoRefresh.intervalHours} hours
                {autoRefresh.lastRefreshedAt
                  ? ' · last refreshed ' + formatUpdatedTime(autoRefresh.lastRefreshedAt)
                  : ''}
                .
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{
            px: 3,
            pb: 2.5,
            justifyContent: 'space-between',
            gap: 1,
            flexWrap: 'wrap',
          }}
        >
          <Box>
            {autoRefresh && autoRefresh.epicId === epic?.id ? (
              <Button
                color="error"
                onClick={() => void handleDisableAutoRefresh()}
                disabled={isSavingAutoRefresh}
              >
                Turn off
              </Button>
            ) : null}
          </Box>
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setRefreshDialogOpen(false)} disabled={isSavingAutoRefresh}>
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={() => void handleSaveAutoRefresh()}
              disabled={isSavingAutoRefresh}
            >
              {isSavingAutoRefresh ? 'Saving…' : 'Save schedule'}
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
