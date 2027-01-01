import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import { API_BASE_URL, createMcpKey, fetchMcpKeys, revokeMcpKey } from '../lib/api'
import { colors, fonts } from '../theme'
import type { McpKeyMetadata } from '../types'
import { MonoLabel } from './ui'

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const textarea = document.createElement('textarea')
  textarea.value = text
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
  return Promise.resolve()
}

function formatTime(value: string | null): string {
  if (!value) return 'Never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function codeBlockSx() {
  return {
    mt: 0.75,
    p: 1.5,
    border: '1px solid ' + colors.borderSoft,
    bgcolor: colors.surfaceSubtle,
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 1.6,
    color: 'text.secondary',
    whiteSpace: 'pre-wrap' as const,
    wordBreak: 'break-word' as const,
    overflowX: 'auto' as const,
    maxHeight: 220,
  }
}

export function McpKeysDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [keys, setKeys] = useState<McpKeyMetadata[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [name, setName] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [newKey, setNewKey] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')

  const endpoint = API_BASE_URL.replace(/\/$/, '') + '/api/mcp'

  const loadKeys = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setKeys(await fetchMcpKeys())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load MCP keys')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void loadKeys()
  }, [open, loadKeys])

  async function handleCreate() {
    if (name.trim().length < 2) return
    setIsCreating(true)
    setError('')
    try {
      const created = await createMcpKey(name.trim())
      setNewKey(created.key)
      setName('')
      await loadKeys()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create MCP key')
    } finally {
      setIsCreating(false)
    }
  }

  async function handleRevoke(id: string) {
    setError('')
    try {
      await revokeMcpKey(id)
      await loadKeys()
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : 'Could not revoke key')
    }
  }

  async function copy(label: string, text: string) {
    await copyText(text)
    setCopied(label)
    window.setTimeout(() => setCopied((current) => (current === label ? '' : current)), 1800)
  }

  const keyPlaceholder = newKey || '<YOUR_MCP_KEY>'
  const opencodeSnippet = JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      mcp: {
        expertsignal: {
          type: 'remote',
          url: endpoint,
          headers: { Authorization: 'Bearer ' + keyPlaceholder },
        },
      },
    },
    null,
    2,
  )
  const copilotSnippet = JSON.stringify(
    {
      servers: {
        expertsignal: {
          type: 'http',
          url: endpoint,
          headers: { Authorization: 'Bearer ' + keyPlaceholder },
        },
      },
    },
    null,
    2,
  )
  const genericSnippet = 'POST ' + endpoint + '\nAuthorization: Bearer ' + keyPlaceholder

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 22 }}>
        MCP keys
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <Box>
            <MonoLabel sx={{ fontSize: 9.5 }}>MCP endpoint (Streamable HTTP)</MonoLabel>
            <Stack
              direction="row"
              spacing={1}
              sx={{
                mt: 0.75,
                alignItems: 'center',
                border: '1px solid ' + colors.border,
                bgcolor: colors.surfaceSubtle,
                px: 1.5,
                py: 1,
              }}
            >
              <Typography
                sx={{
                  flexGrow: 1,
                  fontFamily: fonts.mono,
                  fontSize: 12,
                  color: colors.ink,
                  wordBreak: 'break-all',
                }}
              >
                {endpoint}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<ContentCopyIcon sx={{ fontSize: 15 }} />}
                onClick={() => void copy('endpoint', endpoint)}
              >
                {copied === 'endpoint' ? 'Copied' : 'Copy'}
              </Button>
            </Stack>
            <Typography
              sx={{ mt: 0.75, fontSize: 11.5, lineHeight: 1.55, color: 'text.secondary' }}
            >
              Create a personal key below and send it as{' '}
              <code>Authorization: Bearer &lt;key&gt;</code>. Tools act as your account and respect
              your role and project access. Import Context (projects, ADO, additional files) stays
              in the UI; MCP covers Create and Questionnaires.
            </Typography>
          </Box>

          {error ? <Alert severity="error">{error}</Alert> : null}

          <Box>
            <MonoLabel sx={{ fontSize: 9.5 }}>Create a key</MonoLabel>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 0.75 }}>
              <TextField
                size="small"
                label="Key name"
                placeholder="e.g. OpenCode laptop"
                value={name}
                onChange={(event) => setName(event.target.value)}
                sx={{ flexGrow: 1 }}
                slotProps={{ htmlInput: { maxLength: 80 } }}
              />
              <Button
                variant="contained"
                disabled={isCreating || name.trim().length < 2}
                onClick={() => void handleCreate()}
              >
                {isCreating ? 'Creating…' : 'Create MCP key'}
              </Button>
            </Stack>
            {newKey ? (
              <Alert severity="success" sx={{ mt: 1.5 }}>
                <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
                  New key created — copy it now, it will not be shown again.
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center' }}>
                  <Box
                    sx={{
                      flexGrow: 1,
                      fontFamily: fonts.mono,
                      fontSize: 12,
                      wordBreak: 'break-all',
                      bgcolor: colors.surface,
                      border: '1px solid ' + colors.borderSoft,
                      px: 1,
                      py: 0.75,
                    }}
                  >
                    {newKey}
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ContentCopyIcon sx={{ fontSize: 15 }} />}
                    onClick={() => void copy('new-key', newKey)}
                  >
                    {copied === 'new-key' ? 'Copied' : 'Copy key'}
                  </Button>
                </Stack>
              </Alert>
            ) : null}
          </Box>

          <Box>
            <MonoLabel sx={{ fontSize: 9.5 }}>
              Your keys · {isLoading ? '…' : keys.length}
            </MonoLabel>
            {keys.length === 0 && !isLoading ? (
              <Typography sx={{ mt: 0.75, fontSize: 12.5, color: 'text.secondary' }}>
                No MCP keys yet. Create one above to connect GitHub Copilot, OpenCode or another MCP
                client.
              </Typography>
            ) : (
              <Stack spacing={1} sx={{ mt: 0.75 }}>
                {keys.map((key) => (
                  <Box
                    key={key.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      border: '1px solid ' + colors.borderSoft,
                      bgcolor: colors.surfaceSubtle,
                      px: 1.5,
                      py: 1,
                    }}
                  >
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>
                        {key.name}
                      </Typography>
                      <MonoLabel sx={{ fontSize: 8.5 }}>
                        {key.keyPrefix}… · created {formatTime(key.createdAt)} · last used{' '}
                        {formatTime(key.lastUsedAt)}
                      </MonoLabel>
                    </Box>
                    <IconButton
                      size="small"
                      aria-label={'Revoke ' + key.name}
                      title={'Revoke ' + key.name}
                      onClick={() => void handleRevoke(key.id)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
              </Stack>
            )}
          </Box>

          <Box>
            <MonoLabel sx={{ fontSize: 9.5 }}>Connect a client</MonoLabel>
            <Typography sx={{ mt: 0.5, fontSize: 11.5, color: 'text.secondary' }}>
              Replace <code>&lt;YOUR_MCP_KEY&gt;</code> with a key you created (a freshly created
              key is filled in automatically).
            </Typography>

            {[
              { id: 'opencode', title: 'OpenCode (opencode.json)', snippet: opencodeSnippet },
              {
                id: 'copilot',
                title: 'GitHub Copilot / VS Code (.vscode/mcp.json)',
                snippet: copilotSnippet,
              },
              { id: 'generic', title: 'Generic MCP client (HTTP)', snippet: genericSnippet },
            ].map((item) => (
              <Box key={item.id} sx={{ mt: 1.5 }}>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                >
                  <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>
                    {item.title}
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<ContentCopyIcon sx={{ fontSize: 14 }} />}
                    onClick={() => void copy(item.id, item.snippet)}
                  >
                    {copied === item.id ? 'Copied' : 'Copy'}
                  </Button>
                </Stack>
                <Box sx={codeBlockSx()}>{item.snippet}</Box>
              </Box>
            ))}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
