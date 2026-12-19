import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, Button, IconButton, Stack } from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { colors } from '../theme'
import { MonoLabel } from './ui'

export interface DashboardSection {
  id: string
  label: string
  group: string
  icon?: ReactNode
  fallbackId?: string
}

function useSectionNavigation(sections: DashboardSection[]) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? '')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id)
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
    )
    for (const section of sections) {
      const element = document.getElementById(section.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])

  const goTo = useCallback(
    (id: string) => {
      setActiveId(id)
      const section = sections.find((entry) => entry.id === id)
      const target =
        document.getElementById(id) ??
        (section?.fallbackId ? document.getElementById(section.fallbackId) : null)
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    [sections],
  )

  return { activeId, goTo }
}

function groupedSections(
  sections: DashboardSection[],
): { group: string; items: DashboardSection[] }[] {
  const groups: { group: string; items: DashboardSection[] }[] = []
  for (const section of sections) {
    const existing = groups.find((entry) => entry.group === section.group)
    if (existing) existing.items.push(section)
    else groups.push({ group: section.group, items: [section] })
  }
  return groups
}

const NAV_STORAGE_KEY = 'expert-signal-nav-collapsed'

/** Sticky left-hand rail (large screens): grouped section links that smooth-scroll. Collapsible to an initials rail so the content column can widen when the workspace needs room. When `embedded`, it gives up its own stickiness/height cap and scrolls internally within its flex parent. */
export function SectionNavigator({
  sections,
  embedded = false,
}: {
  sections: DashboardSection[]
  embedded?: boolean
}) {
  const { activeId, goTo } = useSectionNavigation(sections)
  const groups = useMemo(() => groupedSections(sections), [sections])
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(NAV_STORAGE_KEY) === 'collapsed'
    } catch {
      return false
    }
  })

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current
      try {
        window.localStorage.setItem(NAV_STORAGE_KEY, next ? 'collapsed' : 'expanded')
      } catch {
        // Preference persistence is a nicety; the in-memory state still applies.
      }
      return next
    })
  }, [])

  return (
    <Box
      component="nav"
      aria-label="Dashboard sections"
      sx={{
        display: { xs: 'none', lg: 'block' },
        width: collapsed ? 62 : embedded ? '100%' : 240,
        flexShrink: embedded ? 1 : 0,
        minHeight: embedded ? 0 : undefined,
        position: embedded ? 'static' : 'sticky',
        top: embedded ? undefined : 96,
        alignSelf: embedded ? 'stretch' : 'flex-start',
        maxHeight: embedded ? undefined : 'calc(100vh - 112px)',
        overflowY: 'auto',
        overflowX: 'hidden',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: colors.borderSoft,
        borderRadius: '8px',
        p: collapsed ? 1 : 1.5,
        transition: 'width 180ms ease',
      }}
    >
      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between' }}
      >
        {collapsed ? null : (
          <MonoLabel sx={{ fontSize: 9.5, px: 0.75 }}>Sections · jump to</MonoLabel>
        )}
        <IconButton
          size="small"
          aria-label={collapsed ? 'Expand section navigation' : 'Collapse section navigation'}
          title={collapsed ? 'Expand sections' : 'Collapse sections'}
          onClick={toggleCollapsed}
          sx={{
            color: 'text.secondary',
            border: '1px solid',
            borderColor: colors.borderSoft,
            bgcolor: colors.surfaceSubtle,
            '&:hover': { color: colors.spruceDark, bgcolor: colors.spruceSoft },
          }}
        >
          {collapsed ? <ChevronRightIcon fontSize="small" /> : <ChevronLeftIcon fontSize="small" />}
        </IconButton>
      </Stack>
      {collapsed ? (
        <Stack spacing={0.5} sx={{ mt: 1.5, alignItems: 'center' }}>
          {sections.map((section, index) => {
            const isActive = section.id === activeId
            const isGroupStart = index > 0 && sections[index - 1].group !== section.group
            return (
              <Box
                key={section.id}
                component="button"
                type="button"
                title={section.label}
                aria-label={section.label}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => goTo(section.id)}
                sx={{
                  all: 'unset',
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  width: 38,
                  height: 38,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: '8px',
                  borderTop: isGroupStart ? '1px solid' : undefined,
                  borderColor: colors.borderSoft,
                  mt: isGroupStart ? 1.25 : undefined,
                  pt: isGroupStart ? 1.25 : undefined,
                  fontFamily: 'inherit',
                  fontSize: 14,
                  fontWeight: 600,
                  bgcolor: isActive ? colors.spruceSoft : 'transparent',
                  color: isActive ? colors.spruceDeep : 'text.secondary',
                  '&:hover': {
                    bgcolor: isActive ? colors.spruceSoft : colors.surfaceTint,
                    color: isActive ? colors.spruceDeep : colors.ink,
                  },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: colors.spruceBright,
                    outlineOffset: 1,
                  },
                }}
              >
                {section.icon ?? section.label.charAt(0)}
              </Box>
            )
          })}
        </Stack>
      ) : (
        <Stack spacing={2} sx={{ mt: 0.75 }}>
          {groups.map((group) => (
            <Box key={group.group}>
              <MonoLabel sx={{ fontSize: 9, color: 'text.secondary', px: 0.75 }}>
                {group.group}
              </MonoLabel>
              <Stack spacing={0.25} sx={{ mt: 0.75 }}>
                {group.items.map((section) => {
                  const isActive = section.id === activeId
                  return (
                    <Box
                      key={section.id}
                      component="button"
                      type="button"
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => goTo(section.id)}
                      sx={{
                        all: 'unset',
                        boxSizing: 'border-box',
                        cursor: 'pointer',
                        width: '100%',
                        textAlign: 'left',
                        fontFamily: 'inherit',
                        fontSize: 13,
                        fontWeight: isActive ? 600 : 500,
                        lineHeight: 1.4,
                        px: 1.25,
                        py: 0.85,
                        borderRadius: '6px',
                        borderLeft: '3px solid',
                        borderColor: isActive ? colors.spruce : 'transparent',
                        bgcolor: isActive ? colors.spruceSoft : 'transparent',
                        color: isActive ? colors.spruceDeep : 'text.secondary',
                        transition: 'background-color 120ms ease, color 120ms ease',
                        '&:hover': {
                          bgcolor: isActive ? colors.spruceSoft : colors.surfaceTint,
                          color: isActive ? colors.spruceDeep : colors.ink,
                        },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: colors.spruceBright,
                          outlineOffset: 1,
                        },
                      }}
                    >
                      {section.label}
                    </Box>
                  )
                })}
              </Stack>
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  )
}

/** Horizontally scrollable chip bar (small screens) shown under the header area. */
export function SectionChipBar({ sections }: { sections: DashboardSection[] }) {
  const { activeId, goTo } = useSectionNavigation(sections)

  return (
    <Box
      component="nav"
      aria-label="Dashboard sections"
      sx={{
        display: { xs: 'flex', lg: 'none' },
        gap: 0.75,
        overflowX: 'auto',
        py: 1.25,
        mb: 0.5,
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {sections.map((section) => (
        <Button
          key={section.id}
          type="button"
          size="small"
          variant={section.id === activeId ? 'contained' : 'outlined'}
          aria-current={section.id === activeId ? 'true' : undefined}
          onClick={() => goTo(section.id)}
          sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          {section.label}
        </Button>
      ))}
    </Box>
  )
}
