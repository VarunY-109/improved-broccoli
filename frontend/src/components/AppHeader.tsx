import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import LogoutIcon from '@mui/icons-material/Logout'
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Switch,
  Toolbar,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useThemeMode } from '../context/ThemeModeContext'
import { colors, fonts } from '../theme'
import { ThemeModeToggle } from './ThemeModeToggle'
import { MonoLabel, SignalMark } from './ui'

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function AppHeader() {
  const { user, logout } = useAuth()
  const { mode, toggleMode } = useThemeMode()
  const navigate = useNavigate()
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null)
  const [aboutOpen, setAboutOpen] = useState(false)

  if (!user) return null

  const menuOpen = Boolean(menuAnchor)
  const openProfileMenu = (event: MouseEvent<HTMLElement>) => {
    setMenuAnchor(event.currentTarget)
  }
  const closeProfileMenu = () => setMenuAnchor(null)
  const handleLogout = () => {
    closeProfileMenu()
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          top: 0,
          bgcolor: colors.surface,
          backgroundImage: 'none',
          color: colors.ink,
          borderBottom: '1.5px solid',
          borderColor: colors.ink,
          zIndex: (theme) => theme.zIndex.appBar,
          '&::before': {
            content: '""',
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: 4,
            background:
              'linear-gradient(90deg, var(--es-spruce) 0%, var(--es-brand) 48%, var(--es-lime) 100%)',
          },
        }}
      >
        <Toolbar
          disableGutters
          sx={{
            maxWidth: 1240,
            width: '100%',
            mx: 'auto',
            px: { xs: 2, md: 4 },
            minHeight: { xs: 60, md: 66 },
            pt: 0.5,
            gap: { xs: 1.5, md: 2.5 },
          }}
        >
          <Stack
            direction="row"
            spacing={1.25}
            sx={{ alignItems: 'center', flexGrow: 1, minWidth: 0 }}
          >
            <SignalMark size={34} />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontSize: 23,
                  fontWeight: 800,
                  lineHeight: 1,
                  letterSpacing: '-0.02em',
                  color: colors.ink,
                }}
              >
                Expert<span style={{ color: colors.spruce }}>Signal</span>
              </Typography>
              <MonoLabel
                sx={{
                  display: { xs: 'none', sm: 'block' },
                  fontSize: 8.5,
                  letterSpacing: '0.12em',
                  color: 'text.secondary',
                  mt: 0.35,
                }}
              >
                Private expert research
              </MonoLabel>
            </Box>

            <Box
              aria-hidden
              sx={{
                display: { xs: 'none', lg: 'block' },
                width: '1.5px',
                height: 26,
                bgcolor: colors.borderSoft,
                mx: 0.5,
              }}
            />

            <Stack
              direction="row"
              spacing={1}
              sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', minWidth: 0 }}
            >
              <Box
                sx={{
                  px: 1.1,
                  py: 0.3,
                  borderRadius: '999px',
                  bgcolor: colors.lime,
                  color: '#141024',
                  border: '1.5px solid ' + colors.ink,
                  fontFamily: fonts.mono,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  flexShrink: 0,
                }}
              >
                {user.role}
              </Box>
              <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary', maxWidth: 320 }}>
                {user.role === 'fde'
                  ? 'Questionnaire studio and segmented signal'
                  : 'Your interview, nobody else’s answers'}
              </Typography>
            </Stack>
          </Stack>

          <Stack direction="row" spacing={{ xs: 1, sm: 1.5 }} sx={{ alignItems: 'center' }}>
            <Stack spacing={0.1} sx={{ display: { xs: 'none', md: 'flex' }, textAlign: 'right' }}>
              <Typography
                sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, color: colors.ink }}
              >
                {user.name}
              </Typography>
              <Typography sx={{ fontSize: 11.5, lineHeight: 1.3, color: 'text.secondary' }}>
                {user.title}
              </Typography>
            </Stack>
            <ThemeModeToggle />
            <IconButton
              aria-label="Log out"
              onClick={handleLogout}
              sx={{
                color: 'text.secondary',
                border: '1.5px solid',
                borderColor: colors.border,
                bgcolor: colors.surface,
                '&:hover': {
                  color: colors.ink,
                  bgcolor: colors.limeSoft,
                  borderColor: colors.ink,
                },
              }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
            <IconButton
              aria-label="Profile menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={openProfileMenu}
              sx={{ p: 0.25, borderRadius: '50%' }}
            >
              <Avatar
                sx={{
                  width: 36,
                  height: 36,
                  bgcolor: colors.brand,
                  color: '#141024',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {getInitials(user.name)}
              </Avatar>
            </IconButton>
          </Stack>
        </Toolbar>
      </AppBar>

      <Menu
        anchorEl={menuAnchor}
        open={menuOpen}
        onClose={closeProfileMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: { sx: { minWidth: 300, maxWidth: 340, mt: 1.25, borderRadius: '16px' } },
        }}
      >
        <Box sx={{ px: 2, py: 1.75 }}>
          <Stack
            direction="row"
            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
          >
            <MonoLabel>Profile</MonoLabel>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: colors.success }} />
              <MonoLabel sx={{ fontSize: 9.5, color: 'success.main' }}>Verified</MonoLabel>
            </Stack>
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 1.5 }}>
            <Avatar
              sx={{
                width: 46,
                height: 46,
                bgcolor: colors.brand,
                color: '#141024',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              {getInitials(user.name)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, lineHeight: 1.25 }}>{user.name}</Typography>
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{user.title}</Typography>
              <MonoLabel sx={{ fontSize: 9, mt: 0.5 }}>
                {user.yearsExperience !== null ? user.yearsExperience + ' yrs' : 'Years unset'}
                {user.aiToolExperience ? ' · AI / ' + user.aiToolExperience : ''}
              </MonoLabel>
            </Box>
          </Stack>
          <Typography sx={{ mt: 1.75, fontSize: 12, lineHeight: 1.65, color: 'text.secondary' }}>
            Years in the field and AI familiarity only group answers. They never rank expertise.
          </Typography>
        </Box>

        <Divider />

        <Box sx={{ px: 2, pt: 1.5 }}>
          <MonoLabel>Settings</MonoLabel>
        </Box>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 2, py: 1.25 }}
        >
          <Typography sx={{ fontSize: 13.5 }}>Dark mode</Typography>
          <Switch
            size="small"
            checked={mode === 'dark'}
            onChange={toggleMode}
            slotProps={{ input: { 'aria-label': 'Toggle dark mode' } }}
          />
        </Stack>

        <Divider />

        <MenuItem
          onClick={() => {
            closeProfileMenu()
            setAboutOpen(true)
          }}
          sx={{ py: 1.25 }}
        >
          <InfoOutlinedIcon fontSize="small" sx={{ mr: 1.25, color: 'text.secondary' }} />
          About ExpertSignal
        </MenuItem>
        <MenuItem onClick={handleLogout} sx={{ py: 1.25 }}>
          <LogoutIcon fontSize="small" sx={{ mr: 1.25, color: 'text.secondary' }} />
          Log out
        </MenuItem>
      </Menu>

      <Dialog open={aboutOpen} onClose={() => setAboutOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle
          sx={{
            fontFamily: fonts.display,
            fontWeight: 800,
            fontSize: 24,
            borderBottom: '1.5px solid ' + colors.borderSoft,
          }}
        >
          About ExpertSignal
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, lineHeight: 1.7, color: 'text.secondary' }}>
            ExpertSignal collects each expert’s view privately and independently — by typed form or
            voice conversation — then compares agreement and disagreement by experience, never by
            seniority ranking.
          </Typography>
          <Typography sx={{ mt: 1.5, fontSize: 13.5, lineHeight: 1.7, color: 'text.secondary' }}>
            FDEs launch questionnaires from field context, Azure DevOps stories, or Teams meeting
            summaries, and read the segmented signal to decide what to ask next.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAboutOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
