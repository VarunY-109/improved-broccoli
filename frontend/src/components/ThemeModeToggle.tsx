import DarkModeIcon from '@mui/icons-material/DarkMode'
import LightModeIcon from '@mui/icons-material/LightMode'
import { IconButton } from '@mui/material'
import { useThemeMode } from '../context/ThemeModeContext'
import { colors } from '../theme'

export function ThemeModeToggle() {
  const { mode, toggleMode } = useThemeMode()
  const isDark = mode === 'dark'

  return (
    <IconButton
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleMode}
      sx={{
        color: 'text.secondary',
        border: '1px solid',
        borderColor: colors.borderSoft,
        bgcolor: colors.surface,
        '&:hover': { color: colors.spruceDark, bgcolor: colors.spruceSoft },
      }}
    >
      {isDark ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
    </IconButton>
  )
}
