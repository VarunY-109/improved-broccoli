import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { aiGradient, colors, fonts, shadows } from '../theme'

type Sx = SxProps<Theme> | undefined

function mergeSx(base: SxProps<Theme>, sx: Sx): SxProps<Theme> {
  if (!sx) return base
  return [base, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>
}

export function MonoLabel({
  children,
  color = 'text.secondary',
  sx,
}: {
  children: ReactNode
  color?: string
  sx?: Sx
}) {
  return (
    <Typography
      component="span"
      sx={mergeSx(
        {
          display: 'inline-block',
          fontFamily: fonts.mono,
          fontSize: 10.5,
          fontWeight: 600,
          letterSpacing: '0.08em',
          lineHeight: 1.5,
          textTransform: 'uppercase',
          color,
        },
        sx,
      )}
    >
      {children}
    </Typography>
  )
}

export function SignalMark({ size = 32 }: { size?: number }) {
  return (
    <Box
      component="svg"
      viewBox="0 0 32 32"
      aria-hidden
      sx={{ width: size, height: size, display: 'block', flexShrink: 0 }}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9"
        fill={colors.spruce}
        stroke={colors.ink}
        strokeWidth="2"
      />
      <path
        d="M6.5 20.5c4.75 0 4.75-9 9.5-9s4.75 9 9.5 9"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="25.5" cy="7" r="3" fill={colors.lime} stroke={colors.ink} strokeWidth="1.6" />
    </Box>
  )
}

function tracePath(seed: number): string {
  let state = Math.max(1, Math.floor(seed)) * 9301 + 49297
  const next = () => {
    state = (state * 9301 + 49297) % 233280
    return state / 233280
  }
  let d = 'M0 30'
  for (let x = 16; x <= 320; x += 16) {
    const y = 30 + Math.sin(x / 34 + seed) * 13 + (next() - 0.5) * 12
    d += ' L' + x + ' ' + y.toFixed(1)
  }
  return d
}

export function SignalTrace({
  seed = 5,
  height = 36,
  color = colors.spruce,
  sx,
}: {
  seed?: number
  height?: number
  color?: string
  sx?: Sx
}) {
  return (
    <Box
      component="svg"
      viewBox="0 0 320 60"
      preserveAspectRatio="none"
      aria-hidden
      sx={mergeSx({ width: '100%', height, display: 'block', color, opacity: 0.6 }, sx)}
    >
      <line
        x1="0"
        y1="30"
        x2="320"
        y2="30"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeDasharray="2 6"
      />
      <path
        d={tracePath(seed)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </Box>
  )
}

export function Stamp({
  label,
  color = 'text.primary',
  rotate = 0,
  solid = false,
  sx,
}: {
  label: string
  color?: string
  rotate?: number
  solid?: boolean
  sx?: Sx
}) {
  return (
    <Typography
      component="span"
      sx={mergeSx(
        {
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 22,
          px: 1.1,
          py: 0.25,
          border: '1.5px solid',
          borderColor: solid ? colors.ink : colors.border,
          bgcolor: solid ? color : colors.surface,
          color: solid
            ? color === colors.lime
              ? '#141024'
              : '#ffffff'
            : color === 'text.primary'
              ? colors.slate
              : color,
          fontFamily: fonts.mono,
          fontSize: 10.5,
          fontWeight: 600,
          letterSpacing: '0.02em',
          lineHeight: 1.4,
          borderRadius: '999px',
          transform: rotate ? 'rotate(' + rotate + 'deg)' : 'none',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
        sx,
      )}
    >
      {label}
    </Typography>
  )
}

export function SectionHeading({
  index,
  eyebrow,
  title,
  note,
  aside,
}: {
  index: string
  eyebrow: string
  title: string
  note?: string
  aside?: ReactNode
}) {
  return (
    <Box>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5 }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Box
            aria-hidden
            sx={{
              minWidth: 32,
              height: 28,
              px: 0.9,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '8px',
              bgcolor: colors.lime,
              color: '#141024',
              border: '1.5px solid ' + colors.ink,
              fontFamily: fonts.mono,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.02em',
              flexShrink: 0,
            }}
          >
            {index}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <MonoLabel color="primary.dark" sx={{ fontSize: 10.5 }}>
              {eyebrow}
            </MonoLabel>
            <Typography
              component="h2"
              sx={{
                fontFamily: fonts.display,
                fontSize: { xs: 24, md: 28 },
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: '-0.015em',
                color: colors.ink,
                mt: 0.25,
              }}
            >
              {title}
            </Typography>
          </Box>
        </Stack>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: 'center', pb: 0.25, flexWrap: 'wrap', rowGap: 1 }}
        >
          {note ? (
            <Typography
              component="span"
              sx={{
                display: { xs: 'none', md: 'inline-block' },
                maxWidth: 400,
                textAlign: 'right',
                fontSize: 12.5,
                lineHeight: 1.5,
                color: 'text.secondary',
              }}
            >
              {note}
            </Typography>
          ) : null}
          {aside}
        </Stack>
      </Stack>
    </Box>
  )
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: string
  description?: string
  eyebrow?: string
  actions?: ReactNode
}) {
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '22px',
        border: '1.5px solid ' + colors.ink,
        boxShadow: '6px 6px 0 0 ' + colors.shadow,
        px: { xs: 2.5, md: 4 },
        py: { xs: 3, md: 3.75 },
        background: 'linear-gradient(118deg, #1b1430 0%, #3b22b8 48%, #ff5a1f 128%)',
        color: '#fff9ee',
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1.2px)',
          backgroundSize: '18px 18px',
          opacity: 0.55,
          pointerEvents: 'none',
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          width: 260,
          height: 260,
          borderRadius: '50%',
          right: -60,
          top: -110,
          background: 'radial-gradient(circle, rgba(181,227,43,0.6) 0%, rgba(181,227,43,0) 70%)',
          pointerEvents: 'none',
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          width: 180,
          height: 180,
          borderRadius: '50%',
          left: '42%',
          bottom: -120,
          background: 'radial-gradient(circle, rgba(255,90,31,0.5) 0%, rgba(255,90,31,0) 70%)',
          pointerEvents: 'none',
        }}
      />
      <Box
        sx={{
          position: 'relative',
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          gap: { xs: 2.5, sm: 3 },
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ minWidth: 0, maxWidth: 720 }}>
          {eyebrow ? (
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                px: 1.25,
                py: 0.45,
                mb: 1.75,
                borderRadius: '999px',
                bgcolor: colors.lime,
                color: '#141024',
                border: '1.5px solid #1b1430',
                fontFamily: fonts.mono,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {eyebrow}
            </Box>
          ) : null}
          <Typography
            component="h1"
            sx={{
              fontFamily: fonts.display,
              fontSize: { xs: 36, md: 50 },
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: '-0.02em',
              color: '#fff9ee',
            }}
          >
            {title}
          </Typography>
          {description ? (
            <Typography
              sx={{
                mt: 1.5,
                fontSize: { xs: 13.5, md: 15 },
                lineHeight: 1.6,
                color: 'rgba(255,249,238,0.84)',
                maxWidth: '62ch',
              }}
            >
              {description}
            </Typography>
          ) : null}
        </Box>
        {actions ? (
          <Box
            sx={{
              flexShrink: 0,
              '& .MuiButton-contained': {
                bgcolor: colors.lime,
                color: '#141024',
                border: '1.5px solid #1b1430',
                boxShadow: '3px 3px 0 0 #1b1430',
                '&:hover': { bgcolor: '#c9f04a', color: '#141024' },
              },
              '& .MuiButton-outlined': {
                border: '1.5px solid rgba(255,249,238,0.7)',
                color: '#fff9ee',
                bgcolor: 'transparent',
                '&:hover': {
                  bgcolor: 'rgba(255,255,255,0.12)',
                  borderColor: '#fff9ee',
                },
              },
            }}
          >
            {actions}
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}

export function Panel({
  children,
  ticks = false,
  sx,
  id,
}: {
  children: ReactNode
  ticks?: boolean
  sx?: Sx
  id?: string
}) {
  const accentSx = ticks
    ? {
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 5,
          background: aiGradient,
          pointerEvents: 'none',
          zIndex: 1,
        },
      }
    : {}
  return (
    <Box
      id={id}
      sx={mergeSx(
        {
          position: 'relative',
          bgcolor: 'background.paper',
          border: '1.5px solid',
          borderColor: colors.ink,
          borderRadius: '16px',
          boxShadow: shadows.card,
          overflow: 'hidden',
          ...accentSx,
        },
        sx,
      )}
    >
      {children}
    </Box>
  )
}

export function EmptyState({
  code = 'Nothing here yet',
  title,
  children,
  traceSeed = 9,
  sx,
}: {
  code?: string
  title: string
  children: ReactNode
  traceSeed?: number
  sx?: Sx
}) {
  return (
    <Box sx={mergeSx({ p: { xs: 3, md: 4 }, position: 'relative', overflow: 'hidden' }, sx)}>
      <MonoLabel color="primary.main">{code}</MonoLabel>
      <Typography
        component="h3"
        sx={{
          fontFamily: fonts.display,
          fontSize: { xs: 23, md: 28 },
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: '-0.015em',
          mt: 1,
          color: colors.ink,
          maxWidth: '26ch',
        }}
      >
        {title}
      </Typography>
      <Box sx={{ mt: 1.25, color: 'text.secondary' }}>{children}</Box>
      <SignalTrace
        seed={traceSeed}
        height={30}
        color={colors.brand}
        sx={{ mt: 2.5, maxWidth: 320, opacity: 0.45 }}
      />
    </Box>
  )
}

export function LoadingSheet({ label }: { label: string }) {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        px: 3,
        bgcolor: 'background.default',
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 340, textAlign: 'center' }}>
        <Stack
          direction="row"
          spacing={1.25}
          sx={{ alignItems: 'center', justifyContent: 'center' }}
        >
          <SignalMark size={38} />
          <Box sx={{ textAlign: 'left' }}>
            <Typography
              sx={{
                fontFamily: fonts.display,
                fontSize: 24,
                fontWeight: 800,
                lineHeight: 1.05,
                letterSpacing: '-0.02em',
                color: colors.ink,
              }}
            >
              Expert<span style={{ color: colors.spruce }}>Signal</span>
            </Typography>
            <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.1em' }}>
              Private expert research
            </MonoLabel>
          </Box>
        </Stack>
        <Stack
          direction="row"
          spacing={1.25}
          sx={{ mt: 3, alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}
        >
          <CircularProgress size={16} thickness={5} />
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{label}</Typography>
        </Stack>
      </Box>
    </Box>
  )
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ textAlign: 'right' }}>
      <MonoLabel sx={{ fontSize: 9.5 }}>{label}</MonoLabel>
      <Typography
        sx={{
          fontFamily: fonts.display,
          fontSize: 22,
          fontWeight: 700,
          lineHeight: 1.15,
          mt: 0.25,
          color: colors.ink,
        }}
      >
        {value}
      </Typography>
    </Box>
  )
}

const footerYear = new Date().getFullYear()

export function PageFooter({ note }: { note?: string }) {
  const year = footerYear
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: colors.surfaceSubtle,
        borderTop: '1.5px solid ' + colors.ink,
        mt: { xs: 7, md: 10 },
      }}
    >
      <Box
        sx={{
          height: 5,
          background: aiGradient,
        }}
      />
      <Box
        sx={{
          maxWidth: 1240,
          mx: 'auto',
          px: { xs: 2.5, md: 4 },
          py: { xs: 3.5, md: 4.5 },
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2.5,
          alignItems: 'flex-start',
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <SignalMark size={28} />
            <Typography
              sx={{
                fontFamily: fonts.display,
                fontSize: 19,
                fontWeight: 800,
                lineHeight: 1,
                color: colors.ink,
              }}
            >
              Expert<span style={{ color: colors.spruce }}>Signal</span>
            </Typography>
          </Stack>
          <Typography
            sx={{
              mt: 1.25,
              maxWidth: 520,
              fontSize: 12,
              lineHeight: 1.7,
              color: 'text.secondary',
            }}
          >
            {note ??
              'Private expert interviews. Segmented by experience, never ranked by seniority.'}
          </Typography>
        </Box>
        <Stack spacing={0.4} sx={{ alignItems: { xs: 'flex-start', md: 'flex-end' } }}>
          <MonoLabel sx={{ fontSize: 9.5, color: 'text.disabled' }}>
            FDE and SME views stay separate
          </MonoLabel>
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
            © {year} ExpertSignal
          </Typography>
        </Stack>
      </Box>
    </Box>
  )
}
