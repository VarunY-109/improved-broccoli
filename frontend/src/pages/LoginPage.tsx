import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import EngineeringIcon from '@mui/icons-material/Engineering'
import LockIcon from '@mui/icons-material/Lock'
import MailIcon from '@mui/icons-material/Mail'
import PsychologyIcon from '@mui/icons-material/Psychology'
import { Alert, Box, Button, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ThemeModeToggle } from '../components/ThemeModeToggle'
import { MonoLabel, Panel, SignalMark } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { dashboardPathForRole } from '../lib/api'
import { colors, fonts, shadows } from '../theme'
import type { Role } from '../types'

const demoCredentials: Record<Role, { email: string; password: string }> = {
  fde: { email: 'fde@demo.local', password: 'Fde@123' },
  sme: { email: 'sme@demo.local', password: 'Sme@123' },
}

const methodSteps = [
  {
    title: 'Capture privately',
    description:
      'Five minutes, one expert at a time. No group call, and no senior voice anchoring the room.',
  },
  {
    title: 'Keep the context',
    description:
      'Years in the field and AI familiarity travel with every answer, so no view is just a vote.',
  },
  {
    title: 'Compare, don’t average',
    description:
      'Agreement becomes the process. Disagreement becomes the next question worth asking.',
  },
]

const portals: Record<Role, { name: string; note: string; icon: typeof EngineeringIcon }> = {
  fde: { name: 'FDE', note: 'Requirement lead', icon: EngineeringIcon },
  sme: { name: 'SME', note: 'Subject expert', icon: PsychologyIcon },
}

export function LoginPage() {
  const { user, isLoading, login, logout } = useAuth()
  const navigate = useNavigate()
  const [portal, setPortal] = useState<Role>('fde')
  const [email, setEmail] = useState(demoCredentials.fde.email)
  const [password, setPassword] = useState(demoCredentials.fde.password)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function selectPortal(nextPortal: Role) {
    setPortal(nextPortal)
    setEmail(demoCredentials[nextPortal].email)
    setPassword(demoCredentials[nextPortal].password)
    setError('')
  }

  if (!isLoading && user) {
    return <Navigate to={dashboardPathForRole(user.role)} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const loggedInUser = await login(email.trim(), password)
      if (loggedInUser.role !== portal) {
        logout()
        setError(
          'This account is registered as ' +
            (loggedInUser.role === 'fde' ? 'an FDE' : 'an SME') +
            '. Use the ' +
            (loggedInUser.role === 'fde' ? 'FDE' : 'SME') +
            ' portal to continue.',
        )
        return
      }
      navigate(dashboardPathForRole(loggedInUser.role), { replace: true })
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Login failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1.15fr 0.85fr' },
        bgcolor: 'background.default',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          px: { xs: 3, sm: 6, md: 8, xl: 10 },
          py: { xs: 3, md: 5 },
          minHeight: { xs: 'auto', md: '100vh' },
        }}
      >
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <SignalMark size={32} />
            <Box>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontSize: 19,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                  color: colors.ink,
                }}
              >
                Expert<span style={{ color: colors.spruce }}>Signal</span>
              </Typography>
              <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em', mt: 0.25 }}>
                Private expert research
              </MonoLabel>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Box
              sx={{
                display: { xs: 'none', sm: 'inline-flex' },
                alignItems: 'center',
                gap: 0.75,
                px: 1.1,
                py: 0.35,
                borderRadius: '999px',
                bgcolor: colors.successSoft,
                border: '1px solid',
                borderColor: colors.borderSoft,
              }}
            >
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: colors.success }} />
              <Typography sx={{ fontSize: 11.5, fontWeight: 500, color: colors.success }}>
                Demo workspace online
              </Typography>
            </Box>
            <ThemeModeToggle />
          </Stack>
        </Stack>

        <Box sx={{ mt: { xs: 6, md: 10 }, maxWidth: 620 }}>
          <MonoLabel color="primary.main" sx={{ fontSize: 10.5 }}>
            Independent expert interviews
          </MonoLabel>
          <Typography
            component="h1"
            sx={{
              fontFamily: fonts.display,
              fontSize: { xs: 34, sm: 44, md: 52 },
              fontWeight: 600,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: colors.ink,
              mt: 1.5,
              maxWidth: '14ch',
            }}
          >
            Every expert hears a{' '}
            <Box component="span" sx={{ color: 'primary.main' }}>
              different
            </Box>{' '}
            signal.
          </Typography>
          <Typography
            sx={{
              mt: 2.5,
              maxWidth: '54ch',
              fontSize: { xs: 14.5, md: 16 },
              lineHeight: 1.7,
              color: 'text.secondary',
            }}
          >
            SMEs answer privately and independently instead of being talked over on a group call.
            FDEs then read where experts genuinely agree — and where different experience leads to
            different realities.
          </Typography>
        </Box>

        <Box
          sx={{
            mt: { xs: 4, md: 6 },
            maxWidth: 620,
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          {methodSteps.map((step, index) => (
            <Box
              key={step.title}
              sx={{
                display: 'grid',
                gridTemplateColumns: '28px 1fr',
                gap: { xs: 1.5, sm: 2 },
                py: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box
                aria-hidden
                sx={{
                  width: 26,
                  height: 26,
                  borderRadius: '6px',
                  bgcolor: colors.spruceSoft,
                  color: colors.spruceDark,
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: fonts.mono,
                  fontSize: 10.5,
                  fontWeight: 500,
                  mt: 0.15,
                }}
              >
                0{index + 1}
              </Box>
              <Box>
                <Typography sx={{ fontWeight: 600, fontSize: 14, lineHeight: 1.35 }}>
                  {step.title}
                </Typography>
                <Typography
                  sx={{
                    mt: 0.35,
                    color: 'text.secondary',
                    fontSize: 13,
                    lineHeight: 1.65,
                    maxWidth: '54ch',
                  }}
                >
                  {step.description}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>

        <Box sx={{ flexGrow: 1 }} />
        <Typography
          sx={{
            mt: { xs: 5, md: 7 },
            fontSize: 11.5,
            color: 'text.disabled',
          }}
        >
          A private workspace for FDEs and SMEs · No group call required
        </Typography>
      </Box>

      <Box
        component="aside"
        sx={{
          bgcolor: colors.surfaceSubtle,
          borderLeft: { md: '1px solid' },
          borderColor: { md: colors.borderSoft },
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 2.5, sm: 5, md: 6 },
          py: { xs: 6, md: 8 },
        }}
      >
        <Box sx={{ width: 'min(400px, 100%)' }}>
          <Panel sx={{ p: { xs: 2.5, sm: 3 }, boxShadow: shadows.raised }}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
            >
              <Box>
                <MonoLabel color="primary.main">Access</MonoLabel>
                <Typography
                  sx={{
                    fontFamily: fonts.display,
                    fontSize: { xs: 21, md: 24 },
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2,
                    mt: 0.4,
                  }}
                >
                  Sign in to your workspace
                </Typography>
              </Box>
              <Box
                sx={{
                  px: 1,
                  py: 0.25,
                  borderRadius: '999px',
                  bgcolor: colors.spruceSoft,
                  color: colors.spruceDark,
                  fontSize: 10.5,
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                Demo
              </Box>
            </Stack>
            <Typography sx={{ color: 'text.secondary', mt: 1, fontSize: 13, lineHeight: 1.6 }}>
              FDE and SME accounts are separate. Choose the portal you were issued.
            </Typography>

            <Box
              role="group"
              aria-label="Choose portal"
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 0.5,
                p: 0.5,
                bgcolor: colors.surfaceTint,
                border: '1px solid',
                borderColor: colors.borderSoft,
                borderRadius: '8px',
              }}
            >
              {(Object.keys(portals) as Role[]).map((key) => {
                const item = portals[key]
                const Icon = item.icon
                const active = portal === key
                return (
                  <Box
                    key={key}
                    component="button"
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectPortal(key)}
                    sx={{
                      all: 'unset',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      p: 1.1,
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: active ? colors.borderSoft : 'transparent',
                      bgcolor: active ? colors.surface : 'transparent',
                      color: active ? colors.spruceDeep : 'text.primary',
                      boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                      transition: 'background-color 140ms ease, border-color 140ms ease',
                      '&:hover': { bgcolor: active ? colors.surface : colors.surfaceTint },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.light',
                        outlineOffset: 2,
                      },
                    }}
                  >
                    <Icon
                      sx={{ fontSize: 19, color: active ? 'primary.main' : 'text.secondary' }}
                    />
                    <Box sx={{ textAlign: 'left', minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 13, lineHeight: 1.2 }}>
                        {item.name}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: 0.15 }}>
                        {item.note}
                      </Typography>
                    </Box>
                  </Box>
                )
              })}
            </Box>

            <Box
              component="form"
              onSubmit={handleSubmit}
              sx={{ display: 'grid', gap: 1.75, mt: 2.5 }}
            >
              <TextField
                label="Email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <MailIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              {error ? <Alert severity="error">{error}</Alert> : null}
              <Button
                type="submit"
                variant="contained"
                size="large"
                endIcon={<ArrowForwardIcon />}
                disabled={isSubmitting}
                sx={{ mt: 0.5, width: '100%' }}
              >
                {isSubmitting
                  ? 'Signing in…'
                  : 'Enter ' + (portal === 'fde' ? 'FDE' : 'SME') + ' portal'}
              </Button>
            </Box>

            <Box
              sx={{
                mt: 2.25,
                pt: 1.75,
                borderTop: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 2,
                flexWrap: 'wrap',
              }}
            >
              <MonoLabel sx={{ fontSize: 9 }}>Demo credentials pre-filled</MonoLabel>
              <MonoLabel sx={{ fontSize: 9 }}>Scoped token session</MonoLabel>
            </Box>
          </Panel>
          <Typography
            sx={{
              mt: 2,
              textAlign: 'center',
              fontSize: 11.5,
              lineHeight: 1.6,
              color: 'text.secondary',
            }}
          >
            Demo accounts only. Real sign-up and password reset arrive in a later iteration.
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}
