import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { MonoLabel, PageFooter, Panel, Stamp } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { updateProfile } from '../lib/api'
import {
  AI_TOOL_LEVELS,
  PROFILE_DOMAINS,
  PROFILE_FUNCTIONS,
  PROFILE_REGIONS,
  PROFILE_SITES,
} from '../lib/profileOptions'
import { colors } from '../theme'
import type { AiToolExperience, ProfileInput } from '../types'

const NOT_SET = ''

export function ProfilePage() {
  const { user, updateUser } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [title, setTitle] = useState(user?.title ?? '')
  const [domain, setDomain] = useState(user?.domain ?? NOT_SET)
  const [functionArea, setFunctionArea] = useState(user?.functionArea ?? NOT_SET)
  const [region, setRegion] = useState(user?.region ?? NOT_SET)
  const [site, setSite] = useState(user?.site ?? NOT_SET)
  const [years, setYears] = useState(
    user?.yearsExperience != null ? String(user.yearsExperience) : '',
  )
  const [aiLevel, setAiLevel] = useState<string>(user?.aiToolExperience ?? '')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  if (!user) return null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const yearsValue = years.trim() === '' ? null : Number(years)
    if (
      yearsValue !== null &&
      (!Number.isInteger(yearsValue) || yearsValue < 0 || yearsValue > 60)
    ) {
      setError('Years of experience must be a whole number between 0 and 60.')
      return
    }
    const input: ProfileInput = {
      name: name.trim(),
      title: title.trim(),
      yearsExperience: yearsValue,
      aiToolExperience: (aiLevel || null) as AiToolExperience | null,
      domain: domain || null,
      functionArea: functionArea || null,
      region: region || null,
      site: site || null,
    }
    setIsSaving(true)
    try {
      const result = await updateProfile(input)
      updateUser(result.user, result.token)
      setSuccess('Profile saved. Your grouping and questionnaire targeting now use these values.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your profile')
    } finally {
      setIsSaving(false)
    }
  }

  const selectProps = {
    fullWidth: true,
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppHeader />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: '100%',
          maxWidth: 860,
          mx: 'auto',
          px: { xs: 2, md: 4 },
          py: { xs: 2.5, md: 3.5 },
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
          <Button
            size="small"
            variant="text"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(user.role === 'fde' ? '/fde' : '/sme')}
          >
            Back to workspace
          </Button>
          <Stamp label={user.role === 'fde' ? 'FDE profile' : 'SME profile'} color="primary.main" />
        </Stack>

        <Typography
          component="h1"
          sx={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', color: colors.ink }}
        >
          My profile
        </Typography>
        <Typography
          sx={{
            mt: 0.75,
            fontSize: 13.5,
            lineHeight: 1.6,
            color: 'text.secondary',
            maxWidth: '62ch',
          }}
        >
          {user.role === 'fde'
            ? 'Your domain and function decide which questionnaires you share with teammates. SMEs receive questionnaires targeted at their domain, function, region, site, experience and AI familiarity — all at once.'
            : 'These predefined values group your answers in FDE reports and decide which questionnaires (and individual questions) you receive. Everything you pick must match an FDE’s audience rule for that part to reach you.'}
        </Typography>

        <Panel sx={{ mt: 3, p: { xs: 2.25, md: 3 } }}>
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Stack spacing={2.25}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Full name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  sx={{ flexGrow: 1 }}
                  slotProps={{ htmlInput: { maxLength: 80 } }}
                />
                <TextField
                  label="Job title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  sx={{ flexGrow: 1 }}
                  slotProps={{ htmlInput: { maxLength: 120 } }}
                />
              </Stack>

              <Box>
                <MonoLabel sx={{ fontSize: 9.5 }}>Grouping profile — predefined options</MonoLabel>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  select
                  label="Domain"
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  {...selectProps}
                  helperText="Industry domain used for grouping and targeting"
                >
                  <MenuItem value={NOT_SET}>Not set</MenuItem>
                  {PROFILE_DOMAINS.map((option) => (
                    <MenuItem key={option} value={option}>
                      {option}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Function"
                  value={functionArea}
                  onChange={(event) => setFunctionArea(event.target.value)}
                  {...selectProps}
                  helperText={
                    user.role === 'fde'
                      ? 'Same domain + function FDEs share questionnaires'
                      : 'Your functional area'
                  }
                >
                  <MenuItem value={NOT_SET}>Not set</MenuItem>
                  {PROFILE_FUNCTIONS.map((option) => (
                    <MenuItem key={option} value={option}>
                      {option}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  select
                  label="Region"
                  value={region}
                  onChange={(event) => setRegion(event.target.value)}
                  {...selectProps}
                >
                  <MenuItem value={NOT_SET}>Not set</MenuItem>
                  {PROFILE_REGIONS.map((option) => (
                    <MenuItem key={option} value={option}>
                      {option}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Site"
                  value={site}
                  onChange={(event) => setSite(event.target.value)}
                  {...selectProps}
                >
                  <MenuItem value={NOT_SET}>Not set</MenuItem>
                  {PROFILE_SITES.map((option) => (
                    <MenuItem key={option} value={option}>
                      {option}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Years of experience"
                  type="number"
                  value={years}
                  onChange={(event) => setYears(event.target.value)}
                  placeholder="e.g. 12"
                  slotProps={{ htmlInput: { min: 0, max: 60, step: 1 } }}
                  sx={{ flexGrow: 1 }}
                />
                <TextField
                  select
                  label="AI tool familiarity"
                  value={aiLevel}
                  onChange={(event) => setAiLevel(event.target.value)}
                  sx={{ flexGrow: 1 }}
                >
                  <MenuItem value={NOT_SET}>Not set</MenuItem>
                  {AI_TOOL_LEVELS.map((option) => (
                    <MenuItem key={option} value={option}>
                      {option === 'none'
                        ? 'None'
                        : option.charAt(0).toUpperCase() + option.slice(1)}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>

              {error ? <Alert severity="error">{error}</Alert> : null}
              {success ? <Alert severity="success">{success}</Alert> : null}

              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={isSaving || name.trim().length < 2 || title.trim().length < 2}
                  startIcon={isSaving ? <CircularProgress size={15} color="inherit" /> : undefined}
                >
                  {isSaving ? 'Saving…' : 'Save profile'}
                </Button>
                <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                  {user.email} · answers already submitted keep the profile they were sent with
                </Typography>
              </Stack>
            </Stack>
          </Box>
        </Panel>
      </Box>
      <PageFooter note="Grouping fields never rank expertise — they only decide who receives which part of a questionnaire." />
    </Box>
  )
}
