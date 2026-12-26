import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { Alert, Box, Button, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ThemeModeToggle } from '../components/ThemeModeToggle'
import { MonoLabel, SignalMark } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { dashboardPathForRole } from '../lib/api'
import { colors, fonts } from '../theme'
import type { Role } from '../types'

const demoCredentials: Record<Role, { email: string; password: string }> = {
  fde: { email: 'fde@demo.local', password: 'Fde@123' },
  sme: { email: 'sme@demo.local', password: 'Sme@123' },
}

const methodSteps = [
  {
    title: 'Collect separately, on purpose',
    description:
      'Each expert answers alone, in writing or by voice. No group call, no senior voice anchoring the room.',
  },
  {
    title: 'Carry the context with the answer',
    description:
      'Years in the field and AI familiarity stay attached to every response, so disagreement can be read as a difference in vantage point — not noise.',
  },
  {
    title: 'Turn friction into the next question',
    description:
      'Agreement confirms the process. A fault line between groups becomes the next probe worth asking.',
  },
]

const specimenQuestions = [
  {
    label: 'Q1 · Documented steps match reality',
    values: [5, 4, 4, 5, 4, 5, 4, 5],
    verdict: 'Aligned',
  },
  {
    label: 'Q2 · Exceptions are handled the same way',
    values: [2, 1, 4, 5, 1, 3, 5, 2],
    verdict: 'Fault line',
  },
  {
    label: 'Q3 · Workarounds live in spreadsheets',
    values: [4, 4, 3, 4, 3, 4, 4, 3],
    verdict: 'Leaning',
  },
]

function SpecimenReadout() {
  return (
    <Box
      sx={{
        border: '1px solid ' + colors.border,
        bgcolor: colors.surface,
        p: 2.25,
        maxWidth: 520,
      }}
    >
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}
      >
        <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>Specimen read-out</MonoLabel>
        <MonoLabel sx={{ fontSize: 9, color: 'text.disabled' }}>Illustrative · n = 8</MonoLabel>
      </Stack>
      <Stack spacing={1.5}>
        {specimenQuestions.map((question) => (
          <Box key={question.label}>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 2, mb: 0.5 }}
            >
              <Typography sx={{ fontSize: 12, color: 'text.primary', lineHeight: 1.4 }}>
                {question.label}
              </Typography>
              <MonoLabel
                sx={{
                  fontSize: 8.5,
                  color:
                    question.verdict === 'Fault line'
                      ? colors.brand
                      : question.verdict === 'Aligned'
                        ? colors.success
                        : 'text.secondary',
                  flexShrink: 0,
                }}
              >
                {question.verdict}
              </MonoLabel>
            </Stack>
            <Stack direction="row" spacing={0.35} sx={{ alignItems: 'flex-end', height: 16 }}>
              {question.values.map((value, index) => (
                <Box
                  key={index}
                  aria-hidden
                  sx={{
                    width: 5,
                    height: value * 3,
                    bgcolor: question.verdict === 'Fault line' ? colors.brand : colors.spruce,
                    opacity: 0.35 + value * 0.13,
                  }}
                />
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>
      <Typography
        sx={{
          mt: 1.75,
          pt: 1.25,
          borderTop: '1px solid ' + colors.borderSoft,
          fontFamily: fonts.mono,
          fontSize: 9.5,
          lineHeight: 1.7,
          letterSpacing: '0.02em',
          color: 'text.secondary',
        }}
      >
        Two groups, one question, opposite answers. That gap is the interview.
      </Typography>
    </Box>
  )
}

const portals: Record<Role, { name: string; note: string; mark: string }> = {
  fde: { name: 'FDE', note: 'Requirement lead', mark: 'F' },
  sme: { name: 'SME', note: 'Subject expert', mark: 'S' },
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
        height: '100vh',
        minHeight: 0,
        overflow: 'hidden',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '0.85fr 1.15fr' },
        bgcolor: 'background.default',
      }}
    >
      <Box
        component="aside"
        sx={{
          bgcolor: colors.spruce,
          color: '#f5f0e3',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 2.5, sm: 5, md: 6 },
          py: { xs: 3, md: 4 },
          position: 'relative',
          overflow: 'hidden',
          height: '100%',
          minHeight: 0,
          '@media (max-height: 700px)': { py: 2 },
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            inset: 0,
            opacity: 0.12,
            backgroundImage:
              'repeating-linear-gradient(90deg, transparent 0, transparent 47px, #f5f0e3 47px, #f5f0e3 48px)',
            pointerEvents: 'none',
          }}
        />
        <Box sx={{ width: 'min(420px, 100%)', position: 'relative' }}>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1.5 }}
          >
            <MonoLabel
              sx={{ fontSize: 9.5, letterSpacing: '0.14em', color: '#f5f0e3', opacity: 0.75 }}
            >
              Intake sheet
            </MonoLabel>
            <MonoLabel
              sx={{ fontSize: 9, letterSpacing: '0.12em', color: '#f5f0e3', opacity: 0.55 }}
            >
              Demo access
            </MonoLabel>
          </Stack>

          <Box
            sx={{
              bgcolor: colors.page,
              color: colors.ink,
              border: '1px solid ' + colors.ink,
              p: { xs: 2.5, sm: 3.25 },
              boxShadow: '8px 8px 0 rgba(10, 24, 21, 0.45)',
            }}
          >
            <Typography
              sx={{
                fontFamily: fonts.display,
                fontSize: { xs: 25, md: 29 },
                fontWeight: 500,
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
                color: colors.ink,
              }}
            >
              Sign in to your workspace
            </Typography>
            <Typography sx={{ color: 'text.secondary', mt: 1, fontSize: 13, lineHeight: 1.65 }}>
              Choose the role you were issued. FDE and SME views never mix.
            </Typography>

            <Box
              role="group"
              aria-label="Choose portal"
              sx={{
                mt: 2.5,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                border: '1px solid ' + colors.border,
              }}
            >
              {(Object.keys(portals) as Role[]).map((key, index) => {
                const item = portals[key]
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
                      gap: 1.25,
                      p: 1.4,
                      borderLeft: index === 0 ? 'none' : '1px solid ' + colors.border,
                      bgcolor: active ? colors.spruce : 'transparent',
                      color: active ? '#f5f0e3' : 'text.primary',
                      transition: 'background-color 140ms ease, color 140ms ease',
                      '&:hover': { bgcolor: active ? colors.spruce : colors.surfaceTint },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: colors.brand,
                        outlineOffset: -2,
                      },
                    }}
                  >
                    <Typography
                      aria-hidden
                      sx={{
                        fontFamily: fonts.display,
                        fontSize: 24,
                        lineHeight: 1,
                        fontWeight: 500,
                        color: active ? colors.lime : colors.brand,
                        width: 22,
                        textAlign: 'center',
                      }}
                    >
                      {item.mark}
                    </Typography>
                    <Box sx={{ textAlign: 'left', minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontFamily: fonts.mono,
                          fontWeight: 500,
                          fontSize: 11.5,
                          letterSpacing: '0.08em',
                          lineHeight: 1.2,
                        }}
                      >
                        {item.name}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 10.5,
                          color: active ? 'rgba(245,240,227,0.7)' : 'text.secondary',
                          mt: 0.25,
                          lineHeight: 1.35,
                        }}
                      >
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
                        <MonoLabel sx={{ fontSize: 9, mr: 0.25 }}>@</MonoLabel>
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
                        <MonoLabel sx={{ fontSize: 9, mr: 0.25 }}>*</MonoLabel>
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
                sx={{
                  mt: 0.5,
                  width: '100%',
                  justifyContent: 'space-between',
                  borderRadius: '2px',
                }}
              >
                {isSubmitting
                  ? 'Signing in…'
                  : 'Enter ' + (portal === 'fde' ? 'FDE' : 'SME') + ' portal'}
              </Button>
            </Box>

            <Box
              sx={{
                mt: 2.25,
                pt: 1.5,
                borderTop: '1px solid ' + colors.borderSoft,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 2,
                flexWrap: 'wrap',
              }}
            >
              <MonoLabel sx={{ fontSize: 8.5 }}>Demo credentials pre-filled</MonoLabel>
              <MonoLabel sx={{ fontSize: 8.5 }}>8h token session</MonoLabel>
            </Box>
          </Box>
          <Typography
            sx={{
              mt: 2.25,
              fontFamily: fonts.mono,
              fontSize: 9.5,
              lineHeight: 1.7,
              letterSpacing: '0.02em',
              color: '#f5f0e3',
              opacity: 0.6,
              textAlign: 'center',
            }}
          >
            Demo accounts only · Sign-up and password reset arrive later
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          px: { md: 6, xl: 10 },
          py: { md: 3.5, xl: 5 },
          minHeight: 0,
          overflow: 'hidden',
          '@media (max-height: 760px)': { py: 2.5 },
        }}
      >
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <SignalMark size={34} />
            <Box>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontSize: 22,
                  fontWeight: 600,
                  lineHeight: 1,
                  letterSpacing: '-0.025em',
                  color: colors.ink,
                }}
              >
                Expert<span style={{ color: colors.brand, fontStyle: 'italic' }}>Signal</span>
              </Typography>
              <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.12em', mt: 0.4 }}>
                Field research for expert work
              </MonoLabel>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center' }}
            >
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: colors.success }} />
              <MonoLabel sx={{ fontSize: 9, color: 'text.secondary' }}>Demo workspace</MonoLabel>
            </Stack>
            <ThemeModeToggle />
          </Stack>
        </Stack>

        <Box sx={{ mt: { md: 4, xl: 7 }, maxWidth: 640 }}>
          <MonoLabel color="secondary.main" sx={{ fontSize: 10, letterSpacing: '0.14em' }}>
            Vol. 01 — Independent expert interviews
          </MonoLabel>
          <Typography
            component="h1"
            sx={{
              fontFamily: fonts.display,
              fontSize: 'clamp(36px, 5.6vh, 60px)',
              fontWeight: 400,
              lineHeight: 1.02,
              letterSpacing: '-0.03em',
              color: colors.ink,
              mt: 1.5,
              maxWidth: '13ch',
              fontOpticalSizing: 'auto',
            }}
          >
            Every expert hears a{' '}
            <Box component="span" sx={{ color: colors.brand, fontStyle: 'italic' }}>
              different
            </Box>{' '}
            signal.
          </Typography>
          <Typography
            sx={{
              mt: 2,
              maxWidth: '52ch',
              fontSize: 14.5,
              lineHeight: 1.65,
              color: 'text.secondary',
            }}
          >
            Group calls flatten the room. ExpertSignal collects each person’s account privately and
            independently, then shows a forward deployed engineer where experts agree — and where
            experience changes the answer.
          </Typography>
        </Box>

        <Box sx={{ mt: { md: 3, xl: 4 }, maxWidth: 640 }}>
          <MonoLabel sx={{ fontSize: 9.5, letterSpacing: '0.12em' }}>The method</MonoLabel>
          <Box sx={{ mt: 0.75, borderTop: '1px solid ' + colors.ink }}>
            {methodSteps.map((step, index) => (
              <Box
                key={step.title}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '34px 1fr',
                  gap: { xs: 1.5, sm: 2 },
                  py: 1.25,
                  borderBottom: '1px solid ' + colors.borderSoft,
                }}
              >
                <Typography
                  sx={{
                    fontFamily: fonts.mono,
                    fontSize: 10.5,
                    color: colors.brand,
                    pt: 0.3,
                  }}
                >
                  0{index + 1}
                </Typography>
                <Box>
                  <Typography
                    sx={{
                      fontFamily: fonts.display,
                      fontWeight: 500,
                      fontSize: 16,
                      lineHeight: 1.3,
                      color: colors.ink,
                    }}
                  >
                    {step.title}
                  </Typography>
                  <Typography
                    sx={{
                      mt: 0.3,
                      color: 'text.secondary',
                      fontSize: 12.5,
                      lineHeight: 1.55,
                      maxWidth: '54ch',
                    }}
                  >
                    {step.description}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            mt: { md: 3, xl: 4 },
            '@media (max-height: 860px)': { display: 'none' },
          }}
        >
          <SpecimenReadout />
        </Box>

        <Box sx={{ flexGrow: 1 }} />
        <Typography
          sx={{
            mt: { md: 3, xl: 5 },
            fontFamily: fonts.mono,
            fontSize: 10,
            letterSpacing: '0.04em',
            color: 'text.disabled',
          }}
        >
          Private workspace for FDEs and SMEs · No group call required
        </Typography>
      </Box>
    </Box>
  )
}
