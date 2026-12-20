import { createTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'

/**
 * ExpertSignal enterprise design tokens.
 * Cool neutral slate surfaces, a single cobalt-blue accent, quiet 1px borders,
 * subtle elevation, and Inter typography. No gradients, neon highlights or
 * offset poster shadows — the interface should feel like a focused work tool.
 */
const lightColors = {
  // Surfaces and ink
  ink: '#0f172a',
  inkSoft: '#1e293b',
  slate: '#475569',
  muted: '#64748b',
  disabled: '#94a3b8',
  page: '#f4f6f9',
  pageAlt: '#eef2f6',
  surface: '#ffffff',
  surfaceSubtle: '#f8fafc',
  surfaceTint: '#f1f5f9',
  border: '#cbd5e1',
  borderSoft: '#e2e8f0',

  // Primary / secondary accents (legacy token names kept for compatibility)
  spruce: '#1d4ed8',
  spruceDark: '#1e40af',
  spruceDeep: '#1e3a8a',
  spruceSoft: '#eff6ff',
  spruceBright: '#3b82f6',
  brand: '#0f766e',
  brandDark: '#115e59',
  brandSoft: '#ecfdf5',
  lime: '#dbeafe',
  limeSoft: '#eff6ff',
  shadow: '#0f172a',

  // Status
  success: '#15803d',
  successSoft: '#dcfce7',
  warning: '#b45309',
  warningSoft: '#fef3c7',
  error: '#b91c1c',
  errorSoft: '#fee2e2',
  info: '#1d4ed8',
  infoSoft: '#dbeafe',
}

const darkColors: Record<keyof typeof lightColors, string> = {
  ink: '#f8fafc',
  inkSoft: '#e2e8f0',
  slate: '#94a3b8',
  muted: '#7b8a9e',
  disabled: '#475569',
  page: '#0b1118',
  pageAlt: '#0f172a',
  surface: '#111a24',
  surfaceSubtle: '#15202c',
  surfaceTint: '#1a2735',
  border: '#2b3a4a',
  borderSoft: '#1e2b39',

  spruce: '#2f6feb',
  spruceDark: '#60a5fa',
  spruceDeep: '#93c5fd',
  spruceSoft: '#15253d',
  spruceBright: '#60a5fa',
  brand: '#2dd4bf',
  brandDark: '#5eead4',
  brandSoft: '#0f2f2c',
  lime: '#60a5fa',
  limeSoft: '#15253d',
  shadow: '#020617',

  success: '#4ade80',
  successSoft: '#123326',
  warning: '#fbbf24',
  warningSoft: '#3a2a0a',
  error: '#f87171',
  errorSoft: '#3b1a1a',
  info: '#60a5fa',
  infoSoft: '#15253d',
}

export type ThemeMode = 'light' | 'dark'

// Component `sx` reads these tokens everywhere; each value is a CSS variable
// defined per colour scheme in MuiCssBaseline below, so existing usages switch
// with `data-es-theme` on <html> without touching every component.
export const colors = {
  ink: 'var(--es-ink)',
  inkSoft: 'var(--es-ink-soft)',
  slate: 'var(--es-slate)',
  muted: 'var(--es-muted)',
  disabled: 'var(--es-disabled)',
  page: 'var(--es-page)',
  pageAlt: 'var(--es-page-alt)',
  surface: 'var(--es-surface)',
  surfaceSubtle: 'var(--es-surface-subtle)',
  surfaceTint: 'var(--es-surface-tint)',
  border: 'var(--es-border)',
  borderSoft: 'var(--es-border-soft)',
  spruce: 'var(--es-spruce)',
  spruceDark: 'var(--es-spruce-dark)',
  spruceDeep: 'var(--es-spruce-deep)',
  spruceSoft: 'var(--es-spruce-soft)',
  spruceBright: 'var(--es-spruce-bright)',
  brand: 'var(--es-brand)',
  brandDark: 'var(--es-brand-dark)',
  brandSoft: 'var(--es-brand-soft)',
  lime: 'var(--es-lime)',
  limeSoft: 'var(--es-lime-soft)',
  shadow: 'var(--es-shadow)',
  success: 'var(--es-success)',
  successSoft: 'var(--es-success-soft)',
  warning: 'var(--es-warning)',
  warningSoft: 'var(--es-warning-soft)',
  error: 'var(--es-error)',
  errorSoft: 'var(--es-error-soft)',
  info: 'var(--es-info)',
  infoSoft: 'var(--es-info-soft)',
}

function toCssVariables(tokens: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(tokens).map(([key, value]) => [
      '--es-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()),
      value,
    ]),
  )
}

export const fonts = {
  sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  display: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
}

export const shadows = {
  card: '0 1px 2px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.04)',
  raised: '0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.05)',
  header: '0 1px 2px rgba(15, 23, 42, 0.06)',
  dialog: '0 18px 48px rgba(15, 23, 42, 0.18)',
}

export const aiGradient = 'linear-gradient(90deg, #1d4ed8 0%, #3b82f6 60%, #60a5fa 100%)'
export const aiBorderSx = {
  border: '1px solid transparent',
  background:
    'linear-gradient(var(--es-surface), var(--es-surface)) padding-box, ' +
    aiGradient +
    ' border-box',
  borderRadius: '8px',
} as const

export function createAppTheme(mode: ThemeMode): Theme {
  const isDark = mode === 'dark'
  const tokens = isDark ? darkColors : lightColors
  const primaryContrast = '#ffffff'
  return createTheme({
    palette: {
      mode,
      primary: {
        main: tokens.spruce,
        light: tokens.spruceBright,
        dark: tokens.spruceDark,
        contrastText: primaryContrast,
      },
      secondary: {
        main: tokens.brand,
        light: isDark ? '#5eead4' : '#14b8a6',
        dark: tokens.brandDark,
        contrastText: isDark ? '#042f2e' : '#ffffff',
      },
      background: {
        default: tokens.page,
        paper: tokens.surface,
      },
      text: {
        primary: tokens.inkSoft,
        secondary: tokens.slate,
        disabled: tokens.disabled,
      },
      divider: tokens.borderSoft,
      success: {
        main: tokens.success,
        light: tokens.successSoft,
        dark: isDark ? '#166534' : '#166534',
      },
      warning: {
        main: tokens.warning,
        light: tokens.warningSoft,
        dark: isDark ? '#78350f' : '#92400e',
      },
      error: {
        main: tokens.error,
        light: tokens.errorSoft,
        dark: isDark ? '#7f1d1d' : '#991b1b',
      },
      info: {
        main: tokens.info,
        light: tokens.infoSoft,
        dark: isDark ? '#1e3a8a' : '#1e40af',
      },
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: fonts.sans,
      fontSize: 14,
      htmlFontSize: 16,
      h1: {
        fontFamily: fonts.display,
        fontSize: '2rem',
        fontWeight: 600,
        lineHeight: 1.15,
        letterSpacing: '-0.025em',
        color: colors.ink,
      },
      h2: {
        fontFamily: fonts.display,
        fontSize: '1.625rem',
        fontWeight: 600,
        lineHeight: 1.2,
        letterSpacing: '-0.02em',
        color: colors.ink,
      },
      h3: {
        fontFamily: fonts.display,
        fontSize: '1.375rem',
        fontWeight: 600,
        lineHeight: 1.25,
        letterSpacing: '-0.015em',
        color: colors.ink,
      },
      h4: {
        fontFamily: fonts.display,
        fontSize: '1.1875rem',
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: '-0.01em',
        color: colors.ink,
      },
      h5: {
        fontFamily: fonts.display,
        fontSize: '1.0625rem',
        fontWeight: 600,
        lineHeight: 1.35,
        color: colors.ink,
      },
      h6: { fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.4, color: colors.ink },
      subtitle1: { fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.5 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.5 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.6 },
      body2: { fontSize: '0.875rem', lineHeight: 1.55 },
      button: {
        fontFamily: fonts.sans,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: 0,
        fontSize: '0.875rem',
      },
      overline: {
        fontFamily: fonts.sans,
        fontSize: '0.6875rem',
        fontWeight: 600,
        letterSpacing: '0.06em',
        lineHeight: 1.5,
        textTransform: 'uppercase',
      },
      caption: { fontSize: '0.75rem', lineHeight: 1.45 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ':root': { ...toCssVariables(lightColors), colorScheme: 'light' },
          'html[data-es-theme="dark"]': { ...toCssVariables(darkColors), colorScheme: 'dark' },
          html: { backgroundColor: colors.page },
          body: {
            backgroundColor: colors.page,
            color: colors.inkSoft,
            fontFamily: fonts.sans,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
          '::selection': { backgroundColor: colors.spruceSoft, color: colors.spruceDeep },
          '*': { boxSizing: 'border-box' },
          a: { color: colors.spruce },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 10 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 6,
            minHeight: 38,
            paddingInline: 16,
            fontSize: '0.875rem',
            fontWeight: 600,
            letterSpacing: 0,
            lineHeight: 1.4,
            textTransform: 'none',
            transition: 'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
            '&:focus-visible': {
              outline: '2px solid ' + colors.spruceBright,
              outlineOffset: 2,
            },
          },
          contained: {
            '&.MuiButton-colorPrimary': {
              backgroundColor: tokens.spruce,
              color: primaryContrast,
              '&:hover': { backgroundColor: isDark ? '#3b82f6' : '#1e40af' },
              '&:active': { backgroundColor: isDark ? '#2563eb' : '#1e3a8a' },
              '&.Mui-disabled': {
                backgroundColor: isDark ? '#1c2a3d' : '#cbd5e1',
                color: isDark ? '#64748b' : '#ffffff',
              },
            },
            '&.MuiButton-colorSecondary': {
              backgroundColor: colors.brand,
              color: isDark ? '#042f2e' : '#ffffff',
              '&:hover': { backgroundColor: colors.brandDark },
            },
          },
          outlined: {
            border: '1px solid ' + colors.border,
            color: colors.inkSoft,
            backgroundColor: colors.surface,
            '&:hover': { borderColor: colors.spruceBright, backgroundColor: colors.surfaceTint },
            '&.MuiButton-colorPrimary': {
              borderColor: colors.spruce,
              color: colors.spruceDark,
              backgroundColor: 'transparent',
              '&:hover': { backgroundColor: colors.spruceSoft },
            },
            '&.Mui-disabled': { borderColor: colors.borderSoft, color: tokens.disabled },
          },
          text: {
            '&.MuiButton-colorPrimary': { color: colors.spruceDark },
          },
          sizeSmall: { minHeight: 30, paddingInline: 12, fontSize: '0.8125rem', borderRadius: 6 },
          sizeLarge: { minHeight: 44, paddingInline: 20, fontSize: '0.9375rem' },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            color: colors.slate,
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
            '&:focus-visible': { outline: '2px solid ' + colors.spruceBright, outlineOffset: 2 },
          },
          sizeSmall: { padding: 6 },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            backgroundColor: tokens.surface,
            fontSize: '0.9375rem',
            '& fieldset': { borderColor: colors.border, borderWidth: 1 },
            '&:hover fieldset': { borderColor: isDark ? '#3d5064' : '#94a3b8' },
            '&.Mui-focused fieldset': { borderColor: colors.spruceBright, borderWidth: 2 },
            '&.Mui-disabled': { backgroundColor: isDark ? '#0f172a' : '#f1f5f9' },
          },
          input: { padding: '11px 13px' },
          sizeSmall: { padding: '8px 11px', fontSize: '0.875rem' },
          multiline: { padding: '11px 13px' },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            fontFamily: fonts.sans,
            fontSize: '0.875rem',
            color: colors.slate,
            '&.Mui-focused': { color: colors.spruceDark },
          },
          sizeSmall: { fontSize: '0.8125rem' },
        },
      },
      MuiFormHelperText: {
        styleOverrides: { root: { fontSize: '0.75rem' } },
      },
      MuiSelect: {
        styleOverrides: { select: { fontSize: '0.9375rem' } },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            marginTop: 4,
            border: '1px solid ' + colors.borderSoft,
            boxShadow: shadows.raised,
            borderRadius: 8,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            fontFamily: fonts.sans,
            fontSize: '0.875rem',
            minHeight: 40,
            '&:hover': { backgroundColor: colors.surfaceTint },
            '&.Mui-selected': { backgroundColor: colors.spruceSoft, color: colors.spruceDeep },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            height: 24,
            fontFamily: fonts.sans,
            fontSize: '0.75rem',
            fontWeight: 500,
            letterSpacing: 0,
          },
          outlined: { borderColor: colors.border },
          sizeSmall: { height: 20, fontSize: '0.6875rem' },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { height: 2, borderRadius: 2, backgroundColor: colors.spruce },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            fontFamily: fonts.sans,
            fontWeight: 600,
            fontSize: '0.875rem',
            textTransform: 'none',
            color: colors.slate,
            minHeight: 42,
            '&.Mui-selected': { color: colors.spruceDeep },
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            backgroundColor: colors.surfaceTint,
            borderRadius: 8,
            padding: 2,
            gap: 2,
            border: '1px solid ' + colors.borderSoft,
          },
          grouped: { border: 0, borderRadius: 6 + ' !important' },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            border: 0,
            padding: '6px 12px',
            fontFamily: fonts.sans,
            fontSize: '0.8125rem',
            fontWeight: 500,
            letterSpacing: 0,
            textTransform: 'none',
            color: colors.slate,
            '&.Mui-selected': {
              backgroundColor: tokens.surface,
              color: colors.spruceDeep,
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
              '&:hover': { backgroundColor: tokens.surface, color: colors.spruceDeep },
            },
            '&:hover': { backgroundColor: colors.surface, color: colors.ink },
          },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: {
            backgroundColor: colors.spruceSoft,
            color: colors.spruceDeep,
            fontFamily: fonts.sans,
            fontWeight: 600,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 10,
            border: '1px solid ' + colors.borderSoft,
            boxShadow: shadows.dialog,
            overflow: 'hidden',
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: 'rgba(15, 23, 42, 0.45)' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            border: '1px solid transparent',
            alignItems: 'flex-start',
            padding: '9px 13px',
            fontSize: '0.8125rem',
          },
          icon: { padding: '2px 0', marginRight: 8, opacity: 1 },
          message: { padding: '1px 0', fontSize: '0.8125rem', lineHeight: 1.55 },
          colorSuccess: {
            backgroundColor: colors.successSoft,
            color: isDark ? tokens.success : '#14532d',
            borderColor: isDark ? '#1e4d33' : '#bbf7d0',
            '& .MuiAlert-icon': { color: colors.success },
          },
          colorError: {
            backgroundColor: colors.errorSoft,
            color: isDark ? tokens.error : '#7f1d1d',
            borderColor: isDark ? '#5b2424' : '#fecaca',
            '& .MuiAlert-icon': { color: colors.error },
          },
          colorWarning: {
            backgroundColor: colors.warningSoft,
            color: isDark ? tokens.warning : '#78350f',
            borderColor: isDark ? '#5a4213' : '#fde68a',
            '& .MuiAlert-icon': { color: colors.warning },
          },
          colorInfo: {
            backgroundColor: colors.infoSoft,
            color: isDark ? tokens.info : '#1e3a8a',
            borderColor: isDark ? '#1e3a5f' : '#bfdbfe',
            '& .MuiAlert-icon': { color: colors.info },
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            height: 6,
            borderRadius: 3,
            backgroundColor: isDark ? '#1e2b39' : '#e2e8f0',
            overflow: 'hidden',
          },
          bar: { borderRadius: 3, backgroundColor: colors.spruce },
        },
      },
      MuiDivider: { styleOverrides: { root: { borderColor: colors.borderSoft } } },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: isDark ? '#e2e8f0' : '#0f172a',
            color: isDark ? '#0f172a' : '#ffffff',
            borderRadius: 6,
            fontFamily: fonts.sans,
            fontSize: '0.75rem',
            padding: '6px 10px',
            boxShadow: shadows.raised,
          },
          arrow: { color: isDark ? '#e2e8f0' : '#0f172a' },
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: { minHeight: 60 },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: 6, backgroundColor: isDark ? '#1a2735' : '#e2e8f0' },
        },
      },
    },
  })
}

export const theme = createAppTheme('light')
