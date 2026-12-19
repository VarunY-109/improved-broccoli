import { createTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'

/**
 * ExpertSignal "Signal Ink" design tokens.
 * A bold print-poster look: warm cream paper, deep violet ink, electric violet
 * primary, tangerine brand and acid-lime highlights. Thick ink outlines, hard
 * offset shadows, display serif headings (Fraunces) over Space Grotesk body.
 */
const lightColors = {
  // Surfaces and ink
  ink: '#1b1430',
  inkSoft: '#2a2242',
  slate: '#5c5473',
  muted: '#7a7291',
  disabled: '#a9a3b9',
  page: '#f4eee1',
  pageAlt: '#ece4d3',
  surface: '#fffcf5',
  surfaceSubtle: '#f9f4e9',
  surfaceTint: '#f1e9d9',
  border: '#c9bea9',
  borderSoft: '#e5dccb',

  // Primary / brand / highlight
  spruce: '#5b3df5',
  spruceDark: '#3d24c9',
  spruceDeep: '#2a1894',
  spruceSoft: '#ebe5ff',
  spruceBright: '#7c5cff',
  brand: '#ff5a1f',
  brandDark: '#cc3d07',
  brandSoft: '#ffe3d4',
  lime: '#b5e32b',
  limeSoft: '#f1fad0',
  shadow: '#1b1430',

  // Status
  success: '#0f9f6e',
  successSoft: '#dcf6ea',
  warning: '#d98200',
  warningSoft: '#fff0c9',
  error: '#e0245e',
  errorSoft: '#ffe0ea',
  info: '#0e8fb8',
  infoSoft: '#dcf3fd',
}

const darkColors: Record<keyof typeof lightColors, string> = {
  ink: '#f8f2e6',
  inkSoft: '#efe7d8',
  slate: '#c0b8d2',
  muted: '#9c94b1',
  disabled: '#6a6282',
  page: '#0f0c1b',
  pageAlt: '#151124',
  surface: '#1b1630',
  surfaceSubtle: '#221c3a',
  surfaceTint: '#2a2347',
  border: '#4a416e',
  borderSoft: '#2e2750',
  spruce: '#8e7bff',
  spruceDark: '#c7bbff',
  spruceDeep: '#e4deff',
  spruceSoft: '#2c2359',
  spruceBright: '#a996ff',
  brand: '#ff7a45',
  brandDark: '#ffa37d',
  brandSoft: '#40211a',
  lime: '#d3f26b',
  limeSoft: '#283319',
  shadow: '#07050f',
  success: '#3edc98',
  successSoft: '#0f3325',
  warning: '#ffb347',
  warningSoft: '#3b2b0c',
  error: '#ff6b8b',
  errorSoft: '#40161f',
  info: '#4fc9f0',
  infoSoft: '#0e2b3a',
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
  sans: "'Space Grotesk', 'Helvetica Neue', Arial, sans-serif",
  display: "'Fraunces', 'Georgia', 'Times New Roman', serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
}

export const shadows = {
  card: '4px 4px 0 0 ' + colors.shadow,
  raised: '6px 6px 0 0 ' + colors.shadow,
  header: '0px 2px 0 0 ' + colors.shadow,
  dialog: '8px 8px 0 0 ' + colors.shadow,
}

export const aiGradient =
  'linear-gradient(100deg, #ff5a1f 0%, #ffb347 32%, #b5e32b 64%, #5b3df5 100%)'
export const aiBorderSx = {
  border: '1.5px solid transparent',
  background:
    'linear-gradient(var(--es-surface), var(--es-surface)) padding-box, ' +
    aiGradient +
    ' border-box',
  borderRadius: '16px',
} as const

export function createAppTheme(mode: ThemeMode): Theme {
  const isDark = mode === 'dark'
  const tokens = isDark ? darkColors : lightColors
  const inkOnAccent = '#141024'
  return createTheme({
    palette: {
      mode,
      primary: {
        main: tokens.spruce,
        light: tokens.spruceBright,
        dark: tokens.spruceDark,
        contrastText: isDark ? inkOnAccent : '#ffffff',
      },
      secondary: {
        main: tokens.brand,
        light: '#ff8a5c',
        dark: tokens.brandDark,
        contrastText: inkOnAccent,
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
        dark: isDark ? '#17402a' : '#0b6b4a',
      },
      warning: {
        main: tokens.warning,
        light: tokens.warningSoft,
        dark: isDark ? '#5c3a08' : '#7a4a00',
      },
      error: {
        main: tokens.error,
        light: tokens.errorSoft,
        dark: isDark ? '#5c1a2b' : '#8c0f32',
      },
      info: {
        main: tokens.info,
        light: tokens.infoSoft,
        dark: isDark ? '#14455a' : '#0a5a75',
      },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: fonts.sans,
      fontSize: 14,
      htmlFontSize: 16,
      h1: {
        fontFamily: fonts.display,
        fontSize: '2.75rem',
        fontWeight: 800,
        lineHeight: 1.05,
        letterSpacing: '-0.02em',
        color: colors.ink,
      },
      h2: {
        fontFamily: fonts.display,
        fontSize: '2.125rem',
        fontWeight: 800,
        lineHeight: 1.1,
        letterSpacing: '-0.015em',
        color: colors.ink,
      },
      h3: {
        fontFamily: fonts.display,
        fontSize: '1.625rem',
        fontWeight: 700,
        lineHeight: 1.2,
        letterSpacing: '-0.01em',
        color: colors.ink,
      },
      h4: {
        fontFamily: fonts.display,
        fontSize: '1.375rem',
        fontWeight: 700,
        lineHeight: 1.25,
        letterSpacing: '-0.01em',
        color: colors.ink,
      },
      h5: {
        fontFamily: fonts.display,
        fontSize: '1.125rem',
        fontWeight: 700,
        lineHeight: 1.3,
        color: colors.ink,
      },
      h6: { fontSize: '1rem', fontWeight: 600, lineHeight: 1.4, color: colors.ink },
      subtitle1: { fontSize: '1rem', fontWeight: 500, lineHeight: 1.5 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.5 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.65 },
      body2: { fontSize: '0.875rem', lineHeight: 1.6 },
      button: {
        fontFamily: fonts.sans,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: 0,
        fontSize: '0.875rem',
      },
      overline: {
        fontFamily: fonts.mono,
        fontSize: '0.6875rem',
        fontWeight: 600,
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
            backgroundImage: 'radial-gradient(' + colors.borderSoft + ' 1px, transparent 1.2px)',
            backgroundSize: '22px 22px',
            backgroundAttachment: 'fixed',
            color: colors.inkSoft,
            fontFamily: fonts.sans,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
          '::selection': { backgroundColor: colors.lime, color: '#141024' },
          '*': { boxSizing: 'border-box' },
          a: { color: colors.spruceDark },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 16 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 12,
            minHeight: 44,
            paddingInline: 18,
            fontSize: '0.875rem',
            fontWeight: 600,
            letterSpacing: 0,
            lineHeight: 1.4,
            textTransform: 'none',
            transition:
              'background-color 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease',
            '&:focus-visible': {
              outline: '2px solid ' + colors.spruceBright,
              outlineOffset: 2,
            },
          },
          contained: {
            border: '1.5px solid ' + colors.ink,
            boxShadow: '0 3px 0 0 ' + colors.shadow,
            '&:active': { transform: 'translateY(2px)', boxShadow: 'none' },
            '&.MuiButton-colorPrimary': {
              backgroundColor: tokens.spruce,
              color: isDark ? inkOnAccent : '#ffffff',
              '&:hover': {
                backgroundColor: tokens.spruceBright,
                transform: 'translateY(1px)',
                boxShadow: '0 2px 0 0 ' + colors.shadow,
              },
              '&:active': { backgroundColor: tokens.spruceDark },
              '&.Mui-disabled': {
                backgroundColor: isDark ? '#241e3d' : '#ece5d8',
                borderColor: isDark ? '#3a3358' : '#d6ccba',
                color: tokens.disabled,
                boxShadow: 'none',
              },
            },
            '&.MuiButton-colorSecondary': {
              backgroundColor: colors.brand,
              color: inkOnAccent,
              '&:hover': { backgroundColor: colors.brandDark },
            },
          },
          outlined: {
            border: '1.5px solid ' + colors.border,
            color: colors.inkSoft,
            backgroundColor: tokens.surface,
            '&:hover': {
              borderColor: colors.ink,
              backgroundColor: colors.limeSoft,
            },
            '&.MuiButton-colorPrimary': {
              borderColor: colors.ink,
              color: colors.ink,
              backgroundColor: 'transparent',
              '&:hover': {
                backgroundColor: colors.spruce,
                color: isDark ? inkOnAccent : '#ffffff',
              },
            },
            '&.Mui-disabled': {
              borderColor: colors.borderSoft,
              color: tokens.disabled,
            },
          },
          text: {
            '&.MuiButton-colorPrimary': { color: colors.spruceDark },
          },
          sizeSmall: {
            minHeight: 32,
            paddingInline: 12,
            fontSize: '0.8125rem',
            borderRadius: 10,
          },
          sizeLarge: { minHeight: 50, paddingInline: 24, fontSize: '0.9375rem' },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            color: colors.slate,
            '&:hover': { backgroundColor: colors.limeSoft, color: colors.ink },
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
            borderRadius: 12,
            backgroundColor: tokens.surface,
            fontSize: '0.9375rem',
            '& fieldset': { borderColor: colors.border, borderWidth: 1.5 },
            '&:hover fieldset': { borderColor: colors.ink },
            '&.Mui-focused fieldset': {
              borderColor: colors.spruceBright,
              borderWidth: 2,
            },
            '&.Mui-disabled': { backgroundColor: isDark ? '#151124' : '#f0e9dc' },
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
            marginTop: 6,
            border: '1.5px solid ' + colors.ink,
            boxShadow: shadows.raised,
            borderRadius: 16,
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
            borderRadius: 999,
            height: 24,
            fontFamily: fonts.mono,
            fontSize: '0.6875rem',
            fontWeight: 600,
            letterSpacing: '0.03em',
          },
          outlined: { borderColor: colors.border },
          sizeSmall: { height: 20, fontSize: '0.625rem' },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: {
            height: 3,
            borderRadius: 3,
            backgroundColor: colors.brand,
          },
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
            minHeight: 44,
            '&.Mui-selected': { color: colors.spruceDeep },
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: {
            backgroundColor: colors.surface,
            borderRadius: 999,
            padding: 3,
            gap: 2,
            border: '1.5px solid ' + colors.ink,
          },
          grouped: { border: 0, borderRadius: 999 + ' !important' },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            border: 0,
            padding: '7px 14px',
            fontFamily: fonts.sans,
            fontSize: '0.8125rem',
            fontWeight: 600,
            letterSpacing: 0,
            textTransform: 'none',
            color: colors.slate,
            '&.Mui-selected': {
              backgroundColor: tokens.spruce,
              color: isDark ? inkOnAccent : '#ffffff',
              '&:hover': { backgroundColor: tokens.spruceBright },
            },
            '&:hover': { backgroundColor: colors.surfaceTint, color: colors.ink },
          },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: {
            backgroundColor: colors.brand,
            color: inkOnAccent,
            border: '1.5px solid ' + colors.ink,
            fontFamily: fonts.sans,
            fontWeight: 700,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 18,
            border: '1.5px solid ' + colors.ink,
            boxShadow: shadows.dialog,
            overflow: 'hidden',
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: 'rgba(15, 8, 34, 0.58)' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            border: '1.5px solid transparent',
            alignItems: 'flex-start',
            padding: '10px 14px',
            fontSize: '0.8125rem',
          },
          icon: { padding: '3px 0', marginRight: 10, opacity: 1 },
          message: { padding: '1px 0', fontSize: '0.8125rem', lineHeight: 1.6 },
          colorSuccess: {
            backgroundColor: colors.successSoft,
            color: isDark ? tokens.success : '#0b5a3f',
            borderColor: isDark ? '#1f5c39' : '#9be3c5',
            '& .MuiAlert-icon': { color: colors.success },
          },
          colorError: {
            backgroundColor: colors.errorSoft,
            color: isDark ? tokens.error : '#8c0f32',
            borderColor: isDark ? '#7a3145' : '#ffa8be',
            '& .MuiAlert-icon': { color: colors.error },
          },
          colorWarning: {
            backgroundColor: colors.warningSoft,
            color: isDark ? tokens.warning : '#6d4500',
            borderColor: isDark ? '#6b4a17' : '#f0cf8a',
            '& .MuiAlert-icon': { color: colors.warning },
          },
          colorInfo: {
            backgroundColor: colors.infoSoft,
            color: isDark ? tokens.info : '#0a5a75',
            borderColor: isDark ? '#26536b' : '#a5dcf3',
            '& .MuiAlert-icon': { color: colors.info },
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            height: 10,
            borderRadius: 999,
            backgroundColor: isDark ? '#2a2347' : '#ece5d8',
            border: '1px solid ' + colors.borderSoft,
            overflow: 'hidden',
          },
          bar: {
            borderRadius: 999,
            background: 'linear-gradient(90deg, ' + colors.spruce + ', ' + colors.brand + ')',
          },
        },
      },
      MuiDivider: { styleOverrides: { root: { borderColor: colors.borderSoft } } },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: isDark ? '#f8f2e6' : '#1b1430',
            color: isDark ? '#141024' : '#fff9ee',
            borderRadius: 8,
            border: '1.5px solid ' + colors.ink,
            fontFamily: fonts.sans,
            fontSize: '0.75rem',
            padding: '6px 10px',
          },
          arrow: { color: isDark ? '#f8f2e6' : '#1b1430' },
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: { minHeight: 60 },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: 8, backgroundColor: isDark ? '#262047' : '#ece5d8' },
        },
      },
    },
  })
}

export const theme = createAppTheme('light')
