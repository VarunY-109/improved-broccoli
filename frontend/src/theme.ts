import { createTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'

/**
 * Shidoka-aligned design tokens for ExpertSignal.
 * Source language: @kyndryl-design-system/shidoka-foundation 2.9.x
 * Cool-gray canvas, white container surfaces, spruce primary, warm-red brand,
 * AI gradient borders, 4-8px geometry, light enterprise typography.
 */
const lightColors = {
  // Surfaces and ink
  ink: '#1d2125',
  inkSoft: '#2d3234',
  slate: '#4b5357',
  muted: '#667076',
  disabled: '#97a1a6',
  page: '#f8f9fa',
  pageAlt: '#f5f6f6',
  surface: '#ffffff',
  surfaceSubtle: '#fafbfb',
  surfaceTint: '#f6f7f9',
  border: '#d5d9db',
  borderSoft: '#e1e5e7',

  // Primary / brand
  spruce: '#2f808c',
  spruceDark: '#215763',
  spruceDeep: '#193d4b',
  spruceSoft: '#ddf0f3',
  spruceBright: '#3fadbd',
  brand: '#ff462d',
  brandDark: '#cc1800',
  brandSoft: '#fededa',

  // Status
  success: '#187e3f',
  successSoft: '#e5f7eb',
  warning: '#d86301',
  warningSoft: '#fef9e5',
  error: '#bf3223',
  errorSoft: '#f7e6e6',
  info: '#237f96',
  infoSoft: '#e9f2ff',
}

const darkColors: Record<keyof typeof lightColors, string> = {
  ink: '#edf2f3',
  inkSoft: '#dde6e8',
  slate: '#a9b6bb',
  muted: '#8fa0a6',
  disabled: '#67737a',
  page: '#101416',
  pageAlt: '#151b1e',
  surface: '#1b2124',
  surfaceSubtle: '#20272b',
  surfaceTint: '#262f34',
  border: '#3a444a',
  borderSoft: '#2c3439',
  spruce: '#57b6c4',
  spruceDark: '#8fd0db',
  spruceDeep: '#a9dde6',
  spruceSoft: '#17373f',
  spruceBright: '#74c9d6',
  brand: '#ff5a3c',
  brandDark: '#ff8266',
  brandSoft: '#3d1a12',
  success: '#4cc38a',
  successSoft: '#123324',
  warning: '#f09a3e',
  warningSoft: '#33240a',
  error: '#ff7a66',
  errorSoft: '#361a14',
  info: '#5ab0cc',
  infoSoft: '#122e3d',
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
  sans: "'Inter', 'Helvetica Neue', Arial, sans-serif",
  mono: "'Roboto Mono', ui-monospace, SFMono-Regular, monospace",
}

export const shadows = {
  card: '0px 1px 2px rgba(21, 25, 29, 0.06), 0px 2px 8px rgba(21, 25, 29, 0.04)',
  raised: '0px 2px 12px rgba(21, 25, 29, 0.10)',
  header: '0px 1px 2px rgba(21, 25, 29, 0.08), 0px 8px 24px rgba(21, 25, 29, 0.08)',
  dialog: '0px 12px 32px rgba(21, 25, 29, 0.20)',
}

export const aiGradient = 'linear-gradient(120deg, #ff6b57 0%, #ff9688 34%, #8ecfd9 100%)'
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
  return createTheme({
    palette: {
      mode,
      primary: {
        main: tokens.spruce,
        light: tokens.spruceBright,
        dark: tokens.spruceDark,
        contrastText: isDark ? '#05262e' : '#ffffff',
      },
      secondary: {
        main: tokens.brand,
        light: '#ff6b57',
        dark: tokens.brandDark,
        contrastText: '#ffffff',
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
        dark: isDark ? '#17402a' : '#0d4422',
      },
      warning: {
        main: tokens.warning,
        light: tokens.warningSoft,
        dark: isDark ? '#5c3a08' : '#643000',
      },
      error: {
        main: tokens.error,
        light: tokens.errorSoft,
        dark: isDark ? '#5c241a' : '#6a0c00',
      },
      info: {
        main: tokens.info,
        light: tokens.infoSoft,
        dark: isDark ? '#1d465e' : '#155b7f',
      },
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: fonts.sans,
      fontSize: 14,
      htmlFontSize: 16,
      h1: {
        fontSize: '2.5rem',
        fontWeight: 300,
        lineHeight: 1.12,
        letterSpacing: '-0.025em',
        color: colors.ink,
      },
      h2: {
        fontSize: '2rem',
        fontWeight: 300,
        lineHeight: 1.18,
        letterSpacing: '-0.02em',
        color: colors.ink,
      },
      h3: {
        fontSize: '1.625rem',
        fontWeight: 400,
        lineHeight: 1.25,
        letterSpacing: '-0.015em',
        color: colors.ink,
      },
      h4: {
        fontSize: '1.375rem',
        fontWeight: 500,
        lineHeight: 1.3,
        letterSpacing: '-0.01em',
        color: colors.ink,
      },
      h5: { fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.35, color: colors.ink },
      h6: { fontSize: '1rem', fontWeight: 600, lineHeight: 1.4, color: colors.ink },
      subtitle1: { fontSize: '1rem', fontWeight: 500, lineHeight: 1.5 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.5 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.65 },
      body2: { fontSize: '0.875rem', lineHeight: 1.6 },
      button: {
        fontFamily: fonts.sans,
        fontWeight: 500,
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
            color: colors.inkSoft,
            fontFamily: fonts.sans,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
          '::selection': { backgroundColor: colors.spruceSoft, color: colors.spruceDeep },
          '*': { boxSizing: 'border-box' },
          a: { color: colors.spruceDark },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 8 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 6,
            minHeight: 44,
            paddingInline: 20,
            fontSize: '0.875rem',
            fontWeight: 500,
            letterSpacing: 0,
            lineHeight: 1.4,
            textTransform: 'none',
            transition:
              'background-color 150ms ease, color 150ms ease, border-color 150ms ease, box-shadow 150ms ease',
            '&:focus-visible': {
              outline: '2px solid ' + colors.spruceBright,
              outlineOffset: 2,
            },
          },
          contained: {
            '&.MuiButton-colorPrimary': {
              backgroundColor: tokens.spruce,
              color: isDark ? '#05262e' : '#ffffff',
              '&:hover': { backgroundColor: colors.spruceDark },
              '&:active': { backgroundColor: colors.spruceDeep },
              '&.Mui-disabled': {
                backgroundColor: isDark ? '#2b3439' : '#e7eaed',
                color: tokens.disabled,
              },
            },
            '&.MuiButton-colorSecondary': {
              backgroundColor: colors.brand,
              color: '#ffffff',
              '&:hover': { backgroundColor: colors.brandDark },
              '&:active': { backgroundColor: '#9b1200' },
            },
          },
          outlined: {
            borderColor: colors.border,
            color: colors.inkSoft,
            backgroundColor: tokens.surface,
            '&:hover': {
              borderColor: colors.spruce,
              backgroundColor: colors.surfaceTint,
            },
            '&.MuiButton-colorPrimary': {
              borderColor: colors.spruce,
              color: colors.spruceDark,
              backgroundColor: 'transparent',
              '&:hover': {
                borderColor: colors.spruceDark,
                backgroundColor: colors.spruceSoft,
              },
            },
          },
          text: {
            '&.MuiButton-colorPrimary': { color: colors.spruceDark },
          },
          sizeMedium: { minHeight: 48, paddingInline: 22 },
          sizeSmall: { minHeight: 32, paddingInline: 12, fontSize: '0.8125rem', borderRadius: 4 },
          sizeLarge: { minHeight: 52, paddingInline: 26, fontSize: '0.9375rem' },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            color: colors.slate,
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
            '&:focus-visible': {
              outline: '2px solid ' + colors.spruceBright,
              outlineOffset: 2,
            },
          },
          sizeSmall: { padding: 6 },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 4,
            backgroundColor: tokens.surface,
            fontSize: '0.9375rem',
            '& fieldset': { borderColor: colors.border },
            '&:hover fieldset': { borderColor: isDark ? '#55636a' : '#b6bdc0' },
            '&.Mui-focused fieldset': {
              borderColor: colors.spruceBright,
              borderWidth: 2,
            },
            '&.Mui-disabled': { backgroundColor: isDark ? '#15191c' : '#edf1f2' },
          },
          input: { padding: '13px 16px' },
          sizeSmall: { padding: '9px 14px', fontSize: '0.875rem' },
          multiline: { padding: '13px 16px' },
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
            boxShadow: '0px 2px 12px rgba(21, 25, 29, 0.12)',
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
            '&.Mui-selected': {
              backgroundColor: colors.spruceSoft,
              color: colors.spruceDeep,
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 4,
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
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? '#14191c' : '#edf1f2',
            borderRadius: 8,
            padding: 3,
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
            padding: '7px 14px',
            fontFamily: fonts.sans,
            fontSize: '0.8125rem',
            fontWeight: 500,
            letterSpacing: 0,
            textTransform: 'none',
            color: colors.slate,
            '&.Mui-selected': {
              backgroundColor: tokens.surface,
              color: colors.spruceDeep,
              boxShadow: '0px 1px 2px rgba(21, 25, 29, 0.12)',
              '&:hover': { backgroundColor: tokens.surface, color: colors.spruceDeep },
            },
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
          },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? '#215763' : '#193d4b',
            color: '#ffffff',
            fontFamily: fonts.sans,
            fontWeight: 600,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 12,
            border: '1px solid ' + colors.borderSoft,
            boxShadow: shadows.dialog,
            overflow: 'hidden',
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: 'rgba(21, 25, 29, 0.48)' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            border: '1px solid transparent',
            alignItems: 'flex-start',
            padding: '10px 14px',
            fontSize: '0.8125rem',
          },
          icon: { padding: '3px 0', marginRight: 10, opacity: 1 },
          message: { padding: '1px 0', fontSize: '0.8125rem', lineHeight: 1.6 },
          colorSuccess: {
            backgroundColor: colors.successSoft,
            color: isDark ? tokens.success : '#0d4422',
            borderColor: isDark ? '#1f5c39' : '#c4f3d6',
            '& .MuiAlert-icon': { color: colors.success },
          },
          colorError: {
            backgroundColor: colors.errorSoft,
            color: isDark ? tokens.error : '#6a0c00',
            borderColor: isDark ? '#7a3527' : '#ffc5c5',
            '& .MuiAlert-icon': { color: colors.error },
          },
          colorWarning: {
            backgroundColor: colors.warningSoft,
            color: isDark ? tokens.warning : '#643000',
            borderColor: isDark ? '#6b4a17' : '#ffe88e',
            '& .MuiAlert-icon': { color: colors.warning },
          },
          colorInfo: {
            backgroundColor: colors.infoSoft,
            color: isDark ? tokens.info : '#155b7f',
            borderColor: isDark ? '#26536b' : '#cce1fe',
            '& .MuiAlert-icon': { color: colors.info },
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            height: 6,
            borderRadius: 3,
            backgroundColor: isDark ? '#2b3439' : '#e7eaed',
            overflow: 'hidden',
          },
          bar: { borderRadius: 3, backgroundColor: colors.spruce },
        },
      },
      MuiDivider: { styleOverrides: { root: { borderColor: colors.borderSoft } } },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: isDark ? '#e8eef0' : colors.ink,
            color: isDark ? '#101416' : '#ffffff',
            borderRadius: 4,
            fontFamily: fonts.sans,
            fontSize: '0.75rem',
            padding: '6px 10px',
            boxShadow: shadows.raised,
          },
          arrow: { color: isDark ? '#e8eef0' : colors.ink },
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: { minHeight: 60 },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: 4, backgroundColor: isDark ? '#262f34' : '#edf1f2' },
        },
      },
    },
  })
}

export const theme = createAppTheme('light')
