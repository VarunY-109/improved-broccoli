import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import KeyIcon from '@mui/icons-material/Key'
import Person2OutlinedIcon from '@mui/icons-material/Person2Outlined'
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
import { McpKeysDialog } from './McpKeysDialog'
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
  const [mcpOpen, setMcpOpen] = useState(false)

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
          borderBottom: '1px solid ' + colors.ink,
          boxShadow: 'none',
          zIndex: (theme) => theme.zIndex.appBar,
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 3,
            background: colors.spruce,
          },
        }}
      >
        <Toolbar
          disableGutters
          sx={{
            maxWidth: 1440,
            width: '100%',
            mx: 'auto',
            px: { xs: 2, md: 3 },
            minHeight: { xs: 58, md: 64 },
            gap: { xs: 1.5, md: 2 },
          }}
        >
          <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center', flexGrow: 1, minWidth: 0 }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                textDecoration: 'none',
                cursor: 'pointer',
                minWidth: 0,
              }}
              onClick={() => navigate(user.role === 'fde' ? '/fde' : '/sme')}
              role="link"
              aria-label="ExpertSignal home"
            >
              <SignalMark size={34} />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  sx={{
                    fontFamily: fonts.display,
                    fontSize: 22,
                    fontWeight: 600,
                    lineHeight: 1,
                    letterSpacing: '-0.03em',
                    color: colors.ink,
                  }}
                >
                  Expert<span style={{ color: colors.brand, fontStyle: 'italic' }}>Signal</span>
                </Typography>
                <MonoLabel
                  sx={{
                    display: { xs: 'none', sm: 'block' },
                    fontSize: 8,
                    letterSpacing: '0.13em',
                    color: 'text.secondary',
                    mt: 0.35,
                  }}
                >
                  Private expert research
                </MonoLabel>
              </Box>
            </Box>

            <Box
              aria-hidden
              sx={{
                display: { xs: 'none', md: 'block' },
                width: '1px',
                height: 28,
                bgcolor: colors.border,
                ml: 0.75,
                flexShrink: 0,
              }}
            />

            <Stack
              direction="row"
              spacing={1.25}
              sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', minWidth: 0 }}
            >
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1,
                  py: 0.3,
                  borderRadius: '2px',
                  border: '1px solid ' + colors.spruce,
                  color: colors.spruceDark,
                  bgcolor: colors.spruceSoft,
                  fontFamily: fonts.mono,
                  fontSize: 9.5,
                  fontWeight: 600,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  flexShrink: 0,
                }}
              >
                <Box
                  aria-hidden
                  sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: colors.spruce }}
                />
                {user.role === 'fde' ? 'FDE workspace' : 'SME workspace'}
              </Box>
              <Typography
                noWrap
                sx={{
                  fontSize: 12.5,
                  color: 'text.secondary',
                  maxWidth: 340,
                  display: { xs: 'none', lg: 'block' },
                }}
              >
                {user.role === 'fde'
                  ? 'Context · Create · Segmented signal'
                  : 'Private interview · Nobody else’s answers'}
              </Typography>
            </Stack>
          </Stack>

          <Stack direction="row" spacing={{ xs: 1, sm: 1.25 }} sx={{ alignItems: 'center' }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<KeyIcon sx={{ fontSize: 15 }} />}
              onClick={() => setMcpOpen(true)}
              sx={{
                minHeight: 34,
                px: 1.4,
                borderRadius: '3px',
                borderColor: colors.border,
                color: colors.slate,
                fontSize: 12,
                whiteSpace: 'nowrap',
                '&:hover': {
                  borderColor: colors.brand,
                  color: colors.brand,
                  bgcolor: colors.brandSoft,
                },
              }}
            >
              MCP keys
            </Button>
            <ThemeModeToggle />
            <Box
              aria-hidden
              sx={{
                display: { xs: 'none', sm: 'block' },
                width: '1px',
                height: 26,
                bgcolor: colors.borderSoft,
                mx: 0.25,
              }}
            />
            <Box
              component="button"
              type="button"
              aria-label="Profile menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={openProfileMenu}
              sx={{
                all: 'unset',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 1.1,
                px: 1,
                py: 0.6,
                border: '1px solid ' + colors.borderSoft,
                borderRadius: '3px',
                bgcolor: colors.surfaceSubtle,
                transition: 'background-color 140ms ease, border-color 140ms ease',
                '&:hover': { bgcolor: colors.surfaceTint, borderColor: colors.border },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: colors.brand,
                  outlineOffset: 2,
                },
              }}
            >
              <Avatar
                sx={{
                  width: 30,
                  height: 30,
                  bgcolor: colors.spruce,
                  color: '#faf7ee',
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: '2px',
                }}
              >
                {getInitials(user.name)}
              </Avatar>
              <Box
                sx={{
                  display: { xs: 'none', sm: 'block' },
                  textAlign: 'left',
                  minWidth: 0,
                }}
              >
                <Typography
                  sx={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    lineHeight: 1.2,
                    color: colors.ink,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user.name}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 10.5,
                    lineHeight: 1.25,
                    color: 'text.secondary',
                    whiteSpace: 'nowrap',
                    maxWidth: 150,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {user.title}
                </Typography>
              </Box>
              <ExpandMoreIcon sx={{ fontSize: 18, color: colors.muted, flexShrink: 0 }} />
            </Box>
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
          paper: {
            sx: {
              minWidth: 350,
              maxWidth: 372,
              mt: 1.25,
              borderRadius: '4px',
              border: '1px solid ' + colors.ink,
              boxShadow: '0 18px 44px rgba(20, 18, 14, 0.28)',
              overflow: 'hidden',
            },
          },
        }}
      >
        <Box
          sx={{
            px: 2.25,
            py: 2,
            bgcolor: colors.surfaceSubtle,
            borderBottom: '1px solid ' + colors.borderSoft,
          }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}
          >
            <MonoLabel sx={{ fontSize: 9, letterSpacing: '0.12em' }}>Account</MonoLabel>
            <Box
              sx={{
                px: 0.75,
                py: 0.1,
                borderRadius: '2px',
                border: '1px solid ' + colors.spruce,
                color: colors.spruceDark,
                bgcolor: colors.spruceSoft,
                fontFamily: fonts.mono,
                fontSize: 8.5,
                fontWeight: 600,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}
            >
              {user.role === 'fde' ? 'FDE' : 'SME'}
            </Box>
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 1.5 }}>
            <Avatar
              sx={{
                width: 46,
                height: 46,
                bgcolor: colors.spruce,
                color: '#faf7ee',
                fontSize: 15,
                fontWeight: 600,
                borderRadius: '3px',
                flexShrink: 0,
              }}
            >
              {getInitials(user.name)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontSize: 17,
                  fontWeight: 600,
                  lineHeight: 1.2,
                  color: colors.ink,
                }}
              >
                {user.name}
              </Typography>
              <Typography noWrap sx={{ mt: 0.15, fontSize: 12, color: 'text.secondary' }}>
                {user.title}
              </Typography>
              <Typography
                noWrap
                sx={{ mt: 0.25, fontFamily: fonts.mono, fontSize: 9.5, color: 'text.disabled' }}
              >
                {user.email}
              </Typography>
            </Box>
          </Stack>

          <Box
            sx={{
              mt: 1.5,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 0.75,
            }}
          >
            {[
              {
                label: 'Domain',
                value: user.domain ?? 'Not set',
              },
              {
                label: 'Function',
                value: user.functionArea ?? 'Not set',
              },
              {
                label: 'Region · site',
                value: [user.region, user.site].filter(Boolean).join(' · ') || 'Not set',
              },
              {
                label: 'Experience · AI',
                value:
                  (user.yearsExperience !== null ? user.yearsExperience + ' yrs' : 'Years —') +
                  ' · ' +
                  (user.aiToolExperience ? user.aiToolExperience : 'AI —'),
              },
            ].map((item) => (
              <Box
                key={item.label}
                sx={{
                  border: '1px solid ' + colors.borderSoft,
                  bgcolor: colors.surface,
                  px: 1,
                  py: 0.6,
                  minWidth: 0,
                }}
              >
                <Typography
                  component="span"
                  sx={{
                    display: 'block',
                    fontFamily: fonts.mono,
                    fontSize: 7.5,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: 'text.disabled',
                  }}
                >
                  {item.label}
                </Typography>
                <Typography
                  noWrap
                  title={item.value}
                  sx={{ mt: 0.15, fontSize: 11.5, fontWeight: 600, color: colors.ink }}
                >
                  {item.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {!user.domain || !user.functionArea || !user.region || !user.site ? (
            <Button
              fullWidth
              size="small"
              variant="outlined"
              color="warning"
              onClick={() => {
                closeProfileMenu()
                navigate('/profile')
              }}
              sx={{ mt: 1.25, justifyContent: 'space-between', fontSize: 11.5 }}
            >
              Complete your grouping profile
              <span aria-hidden>→</span>
            </Button>
          ) : null}
          <Typography sx={{ mt: 1.25, fontSize: 10.5, lineHeight: 1.5, color: 'text.secondary' }}>
            Grouping fields only decide targeting and report segments — they never rank expertise.
          </Typography>
        </Box>

        <Box sx={{ px: 2.25, pt: 1.5, pb: 0.5 }}>
          <MonoLabel sx={{ fontSize: 8.5, letterSpacing: '0.12em' }}>Workspace</MonoLabel>
        </Box>
        <MenuItem
          onClick={() => {
            closeProfileMenu()
            navigate('/profile')
          }}
          sx={{ px: 2.25, py: 1, gap: 1.25, alignItems: 'flex-start' }}
        >
          <Person2OutlinedIcon sx={{ fontSize: 18, color: colors.slate, mt: 0.2 }} />
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
              My profile
            </Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.4 }}>
              Grouping fields and role details
            </Typography>
          </Box>
          {!user.domain ? (
            <Box
              component="span"
              sx={{
                px: 0.75,
                py: 0.1,
                borderRadius: '2px',
                bgcolor: colors.warningSoft,
                color: colors.warning,
                fontFamily: fonts.mono,
                fontSize: 8.5,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                flexShrink: 0,
              }}
            >
              Incomplete
            </Box>
          ) : null}
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeProfileMenu()
            setMcpOpen(true)
          }}
          sx={{ px: 2.25, py: 1, gap: 1.25, alignItems: 'flex-start' }}
        >
          <KeyIcon sx={{ fontSize: 18, color: colors.slate, mt: 0.2 }} />
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
              MCP keys
            </Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.4 }}>
              Endpoint and personal keys for external clients
            </Typography>
          </Box>
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeProfileMenu()
            setAboutOpen(true)
          }}
          sx={{ px: 2.25, py: 1, gap: 1.25, alignItems: 'flex-start' }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 18, color: colors.slate, mt: 0.2 }} />
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
              About ExpertSignal
            </Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.4 }}>
              How private expert interviews work
            </Typography>
          </Box>
        </MenuItem>

        <Divider sx={{ my: 1 }} />

        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 2.25, py: 1 }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
            {mode === 'dark' ? (
              <DarkModeOutlinedIcon sx={{ fontSize: 18, color: colors.slate }} />
            ) : (
              <LightModeOutlinedIcon sx={{ fontSize: 18, color: colors.slate }} />
            )}
            <Box>
              <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
                {mode === 'dark' ? 'Dark appearance' : 'Light appearance'}
              </Typography>
              <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.4 }}>
                Toggle colour scheme
              </Typography>
            </Box>
          </Stack>
          <Switch
            size="small"
            checked={mode === 'dark'}
            onChange={toggleMode}
            slotProps={{ input: { 'aria-label': 'Toggle dark mode' } }}
          />
        </Stack>

        <Divider sx={{ my: 1 }} />

        <MenuItem
          onClick={handleLogout}
          sx={{
            px: 2.25,
            py: 1.1,
            gap: 1.25,
            color: colors.error,
            '&:hover': { bgcolor: colors.errorSoft },
          }}
        >
          <LogoutIcon sx={{ fontSize: 18, color: colors.error }} />
          <Box>
            <Typography
              sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: colors.error }}
            >
              Log out
            </Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', lineHeight: 1.4 }}>
              End this session on this device
            </Typography>
          </Box>
        </MenuItem>
      </Menu>

      <Dialog open={aboutOpen} onClose={() => setAboutOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle
          sx={{
            fontFamily: fonts.display,
            fontWeight: 600,
            fontSize: 19,
            borderBottom: '1px solid ' + colors.borderSoft,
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
            FDEs launch questionnaires from field context, Azure DevOps stories, or Markdown files,
            and read the segmented signal to decide what to ask next.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAboutOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
      <McpKeysDialog open={mcpOpen} onClose={() => setMcpOpen(false)} />
    </>
  )
}
