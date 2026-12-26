import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { colors, fonts } from '../theme'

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
          fontWeight: 500,
          letterSpacing: '0.06em',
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
      <rect x="0.5" y="0.5" width="31" height="31" rx="2" fill={colors.spruce} />
      <rect
        x="3.5"
        y="3.5"
        width="25"
        height="25"
        rx="1"
        fill="none"
        stroke="#f5f0e3"
        strokeOpacity="0.3"
      />
      <path
        d="M5.5 20.5c3.5 0 3.5-8 7-8s3.5 8 7 8 3.5-8 7-8"
        fill="none"
        stroke="#f5f0e3"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <circle cx="23.5" cy="11.5" r="1.8" fill={colors.lime} />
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
      sx={mergeSx({ width: '100%', height, display: 'block', color, opacity: 0.45 }, sx)}
    >
      <line
        x1="0"
        y1="30"
        x2="320"
        y2="30"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeDasharray="2 6"
      />
      <path
        d={tracePath(seed)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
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
          minHeight: 20,
          px: 0.9,
          py: 0.15,
          border: '1px solid',
          borderColor: solid ? 'transparent' : colors.border,
          bgcolor: solid ? color : 'transparent',
          color: solid
            ? color === colors.lime
              ? '#1c1a15'
              : '#faf7ee'
            : color === 'text.primary'
              ? colors.slate
              : color,
          fontFamily: fonts.mono,
          fontSize: 9.5,
          fontWeight: 500,
          letterSpacing: '0.07em',
          lineHeight: 1.5,
          textTransform: 'uppercase',
          borderRadius: '2px',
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
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Box
            aria-hidden
            sx={{
              minWidth: 28,
              height: 24,
              px: 0.75,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '2px',
              bgcolor: colors.spruce,
              color: '#faf7ee',
              fontFamily: fonts.mono,
              fontSize: 10.5,
              fontWeight: 600,
              letterSpacing: '0.02em',
              flexShrink: 0,
            }}
          >
            {index}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <MonoLabel color="primary.main" sx={{ fontSize: 10 }}>
              {eyebrow}
            </MonoLabel>
            <Typography
              component="h2"
              sx={{
                fontFamily: fonts.display,
                fontSize: { xs: 20, md: 23 },
                fontWeight: 600,
                lineHeight: 1.25,
                letterSpacing: '-0.02em',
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
      component="header"
      sx={{
        borderRadius: 0,
        border: 'none',
        borderBottom: '1px solid ' + colors.ink,
        boxShadow: 'none',
        bgcolor: 'transparent',
        pt: { xs: 1.5, md: 2 },
        pb: { xs: 2, md: 2.5 },
        mb: { xs: 3, md: 4 },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0, maxWidth: 760 }}>
          {eyebrow ? (
            <Typography
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 1,
                mb: 0.75,
                fontFamily: fonts.mono,
                fontSize: 10,
                fontWeight: 500,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: colors.brand,
              }}
            >
              <Box
                component="span"
                aria-hidden
                sx={{ width: 18, height: '1px', bgcolor: colors.brand, display: 'inline-block' }}
              />
              {eyebrow}
            </Typography>
          ) : null}
          <Typography
            component="h1"
            sx={{
              fontFamily: fonts.display,
              fontSize: { xs: 30, md: 40 },
              fontWeight: 500,
              lineHeight: 1.02,
              letterSpacing: '-0.025em',
              color: colors.ink,
              fontOpticalSizing: 'auto',
            }}
          >
            {title}
          </Typography>
          {description ? (
            <Typography
              sx={{
                mt: 1.25,
                fontSize: { xs: 13.5, md: 14.5 },
                lineHeight: 1.65,
                color: 'text.secondary',
                maxWidth: '62ch',
              }}
            >
              {description}
            </Typography>
          ) : null}
        </Box>
        {actions ? <Box sx={{ flexShrink: 0 }}>{actions}</Box> : null}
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
          height: 2,
          background: colors.spruce,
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
          border: '1px solid',
          borderColor: colors.border,
          borderRadius: '4px',
          boxShadow: 'none',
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
          fontSize: { xs: 19, md: 22 },
          fontWeight: 600,
          lineHeight: 1.25,
          letterSpacing: '-0.015em',
          mt: 1,
          color: colors.ink,
          maxWidth: '28ch',
        }}
      >
        {title}
      </Typography>
      <Box sx={{ mt: 1.25, color: 'text.secondary', fontSize: 13.5, lineHeight: 1.65 }}>
        {children}
      </Box>
      <SignalTrace
        seed={traceSeed}
        height={28}
        color={colors.spruce}
        sx={{ mt: 2.5, maxWidth: 300, opacity: 0.3 }}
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
          <SignalMark size={34} />
          <Box sx={{ textAlign: 'left' }}>
            <Typography
              sx={{
                fontFamily: fonts.display,
                fontSize: 21,
                fontWeight: 700,
                lineHeight: 1.1,
                letterSpacing: '-0.02em',
                color: colors.ink,
              }}
            >
              Expert<span style={{ color: colors.spruce }}>Signal</span>
            </Typography>
            <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.1em' }}>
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
    <Box
      sx={{
        textAlign: 'right',
        borderLeft: '1px solid ' + colors.borderSoft,
        pl: 1.75,
      }}
    >
      <MonoLabel sx={{ fontSize: 9 }}>{label}</MonoLabel>
      <Typography
        sx={{
          fontFamily: fonts.display,
          fontSize: 24,
          fontWeight: 500,
          lineHeight: 1.1,
          mt: 0.25,
          color: colors.ink,
          fontVariantNumeric: 'tabular-nums',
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
        bgcolor: 'transparent',
        borderTop: '1px solid ' + colors.ink,
        mt: { xs: 7, md: 10 },
      }}
    >
      <Box
        sx={{
          maxWidth: 1240,
          mx: 'auto',
          px: { xs: 2.5, md: 4 },
          py: { xs: 3, md: 4 },
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2.5,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <SignalMark size={24} />
            <Typography
              sx={{
                fontFamily: fonts.display,
                fontSize: 16,
                fontWeight: 600,
                lineHeight: 1,
                color: colors.ink,
              }}
            >
              Expert<span style={{ color: colors.brand, fontStyle: 'italic' }}>Signal</span>
            </Typography>
          </Stack>
          <Typography
            sx={{
              mt: 1,
              maxWidth: 520,
              fontSize: 12,
              lineHeight: 1.65,
              color: 'text.secondary',
            }}
          >
            {note ??
              'Private expert interviews. Segmented by experience, never ranked by seniority.'}
          </Typography>
        </Box>
        <Stack spacing={0.3} sx={{ alignItems: { xs: 'flex-start', md: 'flex-end' } }}>
          <MonoLabel sx={{ fontSize: 9, color: 'text.disabled' }}>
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
