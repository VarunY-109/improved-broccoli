import { createTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'

/**
 * ExpertSignal "field notebook" design tokens.
 * Warm paper surfaces, deep pine ink, clay and ochre annotation accents,
 * hairline rules and square-edged instruments. Inter carries everything at
 * a calm 14px base; JetBrains Mono only annotates.
 * The point is an editorial research tool, not a stock SaaS dashboard.
 */
const lightColors = {
  // Paper and ink
  ink: '#1c1a15',
  inkSoft: '#2b2822',
  slate: '#5b564a',
  muted: '#7d7668',
  disabled: '#a79f8e',
  page: '#f1ecdf',
  pageAlt: '#e9e2d1',
  surface: '#faf7ee',
  surfaceSubtle: '#f5f0e3',
  surfaceTint: '#ebe4d3',
  border: '#c7bca6',
  borderSoft: '#ddd4c1',

  // Primary (deep pine) / secondary (clay) tokens
  spruce: '#173f38',
  spruceDark: '#0f2d28',
  spruceDeep: '#0b241f',
  spruceSoft: '#dee8e0',
  spruceBright: '#2e6a5c',
  brand: '#b0562b',
  brandDark: '#8a4320',
  brandSoft: '#f2e0d2',
  lime: '#c79a3a',
  limeSoft: '#f4e8cd',
  shadow: '#1c1a15',

  // Status (muted ink colours, never neon)
  success: '#3e6b3f',
  successSoft: '#e0ead7',
  warning: '#96610f',
  warningSoft: '#f4e6c4',
  error: '#9b3b2a',
  errorSoft: '#f4dcd3',
  info: '#2c5a6c',
  infoSoft: '#dce7eb',
}

const darkColors: Record<keyof typeof lightColors, string> = {
  ink: '#ece4d1',
  inkSoft: '#d8cfba',
  slate: '#a59c88',
  muted: '#877f6d',
  disabled: '#585245',
  page: '#101410',
  pageAlt: '#141a15',
  surface: '#171d17',
  surfaceSubtle: '#1c241c',
  surfaceTint: '#232c23',
  border: '#3c4338',
  borderSoft: '#2b3229',

  spruce: '#3d7a66',
  spruceDark: '#a9d3c3',
  spruceDeep: '#cfe6da',
  spruceSoft: '#1d2f28',
  spruceBright: '#8bc6b2',
  brand: '#d07d53',
  brandDark: '#e6a17a',
  brandSoft: '#33241c',
  lime: '#d8af58',
  limeSoft: '#332a17',
  shadow: '#070a07',

  success: '#8ebe7e',
  successSoft: '#1c2a1a',
  warning: '#dbb65c',
  warningSoft: '#2e2716',
  error: '#e08a75',
  errorSoft: '#331b16',
  info: '#8fb8c7',
  infoSoft: '#1a262b',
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
  card: 'none',
  raised: '0 1px 0 rgba(28, 26, 21, 0.16)',
  header: 'none',
  dialog: '0 16px 40px rgba(28, 26, 21, 0.22)',
}

export const aiGradient = 'linear-gradient(90deg, #b0562b 0%, #c79a3a 100%)'
export const aiBorderSx = {
  border: '1px solid ' + colors.border,
  borderLeft: '3px solid ' + colors.brand,
  background: colors.surface,
  borderRadius: '4px',
} as const

export function createAppTheme(mode: ThemeMode): Theme {
  const isDark = mode === 'dark'
  const tokens = isDark ? darkColors : lightColors
  const primaryContrast = isDark ? '#10201b' : '#faf7ee'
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
        light: isDark ? '#e6a17a' : '#c77647',
        dark: tokens.brandDark,
        contrastText: isDark ? '#2a180f' : '#faf7ee',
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
        dark: isDark ? '#2e4a2d' : '#2c4f2d',
      },
      warning: {
        main: tokens.warning,
        light: tokens.warningSoft,
        dark: isDark ? '#5a4517' : '#704809',
      },
      error: {
        main: tokens.error,
        light: tokens.errorSoft,
        dark: isDark ? '#5e2a20' : '#7c2e20',
      },
      info: {
        main: tokens.info,
        light: tokens.infoSoft,
        dark: isDark ? '#2c4a55' : '#214654',
      },
    },
    shape: { borderRadius: 4 },
    typography: {
      fontFamily: fonts.sans,
      fontSize: 14,
      htmlFontSize: 16,
      h1: {
        fontFamily: fonts.display,
        fontSize: '1.75rem',
        fontWeight: 600,
        lineHeight: 1.15,
        letterSpacing: '-0.02em',
        color: colors.ink,
      },
      h2: {
        fontFamily: fonts.display,
        fontSize: '1.375rem',
        fontWeight: 600,
        lineHeight: 1.2,
        letterSpacing: '-0.015em',
        color: colors.ink,
      },
      h3: {
        fontFamily: fonts.display,
        fontSize: '1.1875rem',
        fontWeight: 600,
        lineHeight: 1.25,
        letterSpacing: '-0.01em',
        color: colors.ink,
      },
      h4: {
        fontFamily: fonts.display,
        fontSize: '1.0625rem',
        fontWeight: 600,
        lineHeight: 1.3,
        color: colors.ink,
      },
      h5: {
        fontFamily: fonts.display,
        fontSize: '0.9375rem',
        fontWeight: 600,
        lineHeight: 1.35,
        color: colors.ink,
      },
      h6: { fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.4, color: colors.ink },
      subtitle1: { fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.5 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.5 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.65 },
      body2: { fontSize: '0.875rem', lineHeight: 1.6 },
      button: {
        fontFamily: fonts.sans,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: '0.005em',
        fontSize: '0.875rem',
      },
      overline: {
        fontFamily: fonts.mono,
        fontSize: '0.6875rem',
        fontWeight: 500,
        letterSpacing: '0.08em',
        lineHeight: 1.5,
        textTransform: 'uppercase',
      },
      caption: { fontSize: '0.75rem', lineHeight: 1.5 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ':root': { ...toCssVariables(lightColors), colorScheme: 'light' },
          'html[data-es-theme="dark"]': { ...toCssVariables(darkColors), colorScheme: 'dark' },
          html: { backgroundColor: colors.page },
          body: {
            backgroundColor: colors.page,
            backgroundImage: isDark
              ? 'none'
              : 'repeating-linear-gradient(0deg, rgba(28,26,21,0.014) 0, rgba(28,26,21,0.014) 1px, transparent 1px, transparent 4px)',
            color: colors.inkSoft,
            fontFamily: fonts.sans,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
          '::selection': { backgroundColor: colors.brandSoft, color: colors.spruceDeep },
          '*': { boxSizing: 'border-box' },
          a: { color: colors.brand, textUnderlineOffset: '2px' },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 4 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 3,
            minHeight: 38,
            paddingInline: 16,
            fontSize: '0.875rem',
            fontWeight: 600,
            letterSpacing: '0.005em',
            lineHeight: 1.4,
            textTransform: 'none',
            transition: 'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
            '&:focus-visible': {
              outline: '2px solid ' + colors.brand,
              outlineOffset: 2,
            },
          },
          contained: {
            '&.MuiButton-colorPrimary': {
              backgroundColor: tokens.spruce,
              color: primaryContrast,
              '&:hover': { backgroundColor: isDark ? '#4c8e78' : '#0f2d28' },
              '&:active': { backgroundColor: isDark ? '#356b59' : '#0b241f' },
              '&.Mui-disabled': {
                backgroundColor: isDark ? '#1c2620' : '#c9bfa9',
                color: isDark ? '#5f5a4d' : '#f5f0e3',
              },
            },
            '&.MuiButton-colorSecondary': {
              backgroundColor: tokens.brand,
              color: isDark ? '#2a180f' : '#faf7ee',
              '&:hover': { backgroundColor: tokens.brandDark },
            },
          },
          outlined: {
            border: '1px solid ' + colors.border,
            color: colors.inkSoft,
            backgroundColor: 'transparent',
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
          sizeSmall: { minHeight: 30, paddingInline: 12, fontSize: '0.8125rem', borderRadius: 3 },
          sizeLarge: { minHeight: 44, paddingInline: 20, fontSize: '0.9375rem' },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 3,
            color: colors.slate,
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
            '&:focus-visible': { outline: '2px solid ' + colors.brand, outlineOffset: 2 },
          },
          sizeSmall: { padding: 6 },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 3,
            backgroundColor: tokens.surface,
            fontSize: '0.9375rem',
            '& fieldset': { borderColor: colors.border, borderWidth: 1 },
            '&:hover fieldset': { borderColor: isDark ? '#5a6152' : '#9d937d' },
            '&.Mui-focused fieldset': { borderColor: colors.spruceBright, borderWidth: 1 },
            '&.Mui-disabled': { backgroundColor: isDark ? '#141a15' : '#f5f0e3' },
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
            border: '1px solid ' + colors.border,
            boxShadow: shadows.dialog,
            borderRadius: 4,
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
            borderRadius: 2,
            height: 24,
            fontFamily: fonts.mono,
            fontSize: '0.6875rem',
            fontWeight: 500,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          },
          outlined: { borderColor: colors.border },
          sizeSmall: { height: 20, fontSize: '0.625rem' },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { height: 2, borderRadius: 0, backgroundColor: colors.brand },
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
            '&.Mui-selected': { color: colors.ink },
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            backgroundColor: 'transparent',
            borderRadius: 3,
            padding: 0,
            gap: 0,
            border: '1px solid ' + colors.border,
          },
          grouped: {
            border: 0,
            borderRight: '1px solid ' + colors.borderSoft,
            borderRadius: '0 !important',
            '&:last-of-type': { borderRight: 0 },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderRadius: 0,
            border: 0,
            padding: '6px 12px',
            fontFamily: fonts.sans,
            fontSize: '0.8125rem',
            fontWeight: 500,
            letterSpacing: 0,
            textTransform: 'none',
            color: colors.slate,
            '&.Mui-selected': {
              backgroundColor: tokens.spruce,
              color: primaryContrast,
              '&:hover': { backgroundColor: tokens.spruce, color: primaryContrast },
            },
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
          },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: {
            backgroundColor: colors.spruceSoft,
            color: colors.spruceDeep,
            fontFamily: fonts.mono,
            fontWeight: 500,
            borderRadius: 3,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 4,
            border: '1px solid ' + colors.border,
            boxShadow: shadows.dialog,
            overflow: 'hidden',
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: 'rgba(20, 18, 14, 0.5)' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 3,
            border: '1px solid transparent',
            borderLeftWidth: 3,
            alignItems: 'flex-start',
            padding: '9px 13px',
            fontSize: '0.8125rem',
          },
          icon: { padding: '2px 0', marginRight: 8, opacity: 1 },
          message: { padding: '1px 0', fontSize: '0.8125rem', lineHeight: 1.55 },
          colorSuccess: {
            backgroundColor: colors.successSoft,
            color: isDark ? tokens.success : '#274526',
            borderColor: isDark ? '#2c4329' : '#b9cfa9',
            '& .MuiAlert-icon': { color: colors.success },
          },
          colorError: {
            backgroundColor: colors.errorSoft,
            color: isDark ? tokens.error : '#6f271a',
            borderColor: isDark ? '#52261d' : '#d9a99a',
            '& .MuiAlert-icon': { color: colors.error },
          },
          colorWarning: {
            backgroundColor: colors.warningSoft,
            color: isDark ? tokens.warning : '#6b4609',
            borderColor: isDark ? '#4f3d18' : '#d9bf7c',
            '& .MuiAlert-icon': { color: colors.warning },
          },
          colorInfo: {
            backgroundColor: colors.infoSoft,
            color: isDark ? tokens.info : '#1d3e4b',
            borderColor: isDark ? '#27424c' : '#abc2cc',
            '& .MuiAlert-icon': { color: colors.info },
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            height: 4,
            borderRadius: 0,
            backgroundColor: isDark ? '#252c24' : '#ddd4c1',
            overflow: 'hidden',
          },
          bar: { borderRadius: 0, backgroundColor: colors.spruce },
        },
      },
      MuiDivider: { styleOverrides: { root: { borderColor: colors.borderSoft } } },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: isDark ? '#e2dac6' : '#1c1a15',
            color: isDark ? '#141a15' : '#faf7ee',
            borderRadius: 3,
            fontFamily: fonts.sans,
            fontSize: '0.75rem',
            padding: '6px 10px',
            boxShadow: shadows.raised,
          },
          arrow: { color: isDark ? '#e2dac6' : '#1c1a15' },
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: { minHeight: 60 },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: 2, backgroundColor: isDark ? '#222c23' : '#e2dac6' },
        },
      },
    },
  })
}

export const theme = createAppTheme('light')
