import {
  Box,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  OutlinedInput,
  Select,
  Stack,
  Typography,
} from '@mui/material'
import type { SelectChangeEvent } from '@mui/material'
import {
  AI_TOOL_LEVELS,
  MIN_YEAR_OPTIONS,
  PROFILE_DOMAINS,
  PROFILE_FUNCTIONS,
  PROFILE_REGIONS,
  PROFILE_SITES,
  isEmptyAudience,
  matchesAudience,
} from '../../lib/profileOptions'
import { colors } from '../../theme'
import type { AudienceRule, PublicUser } from '../../types'
import { MonoLabel } from '../../components/ui'

const chipSx = { height: 22, fontSize: 10.5 }

function MultiSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly string[]
  value: string[]
  onChange: (next: string[]) => void
}) {
  function handleChange(event: SelectChangeEvent<string[]>) {
    const next = event.target.value
    onChange(typeof next === 'string' ? [next] : next)
  }
  return (
    <FormControl fullWidth size="small">
      <InputLabel id={'audience-' + label.replace(/\s+/g, '-')}>{label}</InputLabel>
      <Select
        multiple
        label={label}
        labelId={'audience-' + label.replace(/\s+/g, '-')}
        value={value}
        onChange={handleChange}
        input={<OutlinedInput label={label} />}
        renderValue={(selected) => (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {(selected as string[]).map((item) => (
              <Chip key={item} label={item} size="small" sx={chipSx} />
            ))}
          </Box>
        )}
      >
        {options.map((option) => (
          <MenuItem key={option} value={option}>
            {option}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  )
}

export function AudiencePicker({
  value,
  onChange,
  users,
  compact = false,
}: {
  value: AudienceRule
  onChange: (next: AudienceRule) => void
  users?: PublicUser[]
  compact?: boolean
}) {
  const smeUsers = users?.filter((user) => user.role === 'sme') ?? []
  const matchCount = smeUsers.filter((user) => matchesAudience(user, value)).length
  const targeted = !isEmptyAudience(value)

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { sm: 'stretch' } }}
      >
        <MultiSelect
          label="Domain"
          options={PROFILE_DOMAINS}
          value={value.domains ?? []}
          onChange={(domains) => onChange({ ...value, domains })}
        />
        <MultiSelect
          label="Function"
          options={PROFILE_FUNCTIONS}
          value={value.functionAreas ?? []}
          onChange={(functionAreas) => onChange({ ...value, functionAreas })}
        />
      </Stack>
      {!compact ? (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <MultiSelect
            label="Region"
            options={PROFILE_REGIONS}
            value={value.regions ?? []}
            onChange={(regions) => onChange({ ...value, regions })}
          />
          <MultiSelect
            label="Site"
            options={PROFILE_SITES}
            value={value.sites ?? []}
            onChange={(sites) => onChange({ ...value, sites })}
          />
        </Stack>
      ) : null}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <FormControl fullWidth size="small">
          <InputLabel id="audience-min-years">Minimum years</InputLabel>
          <Select
            labelId="audience-min-years"
            label="Minimum years"
            value={value.minYears == null ? '' : String(value.minYears)}
            onChange={(event) =>
              onChange({
                ...value,
                minYears: event.target.value === '' ? null : Number(event.target.value),
              })
            }
          >
            <MenuItem value="">Any experience</MenuItem>
            {MIN_YEAR_OPTIONS.filter((option) => option !== null).map((option) => (
              <MenuItem key={option} value={String(option)}>
                {option}+ years
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <MultiSelect
          label="AI familiarity"
          options={AI_TOOL_LEVELS}
          value={value.aiLevels ?? []}
          onChange={(aiLevels) =>
            onChange({ ...value, aiLevels: aiLevels as AudienceRule['aiLevels'] })
          }
        />
      </Stack>
      {targeted ? (
        <Box
          sx={{
            border: '1px solid ' + colors.border,
            borderLeft: '2px solid ' + colors.brand,
            bgcolor: colors.surfaceSubtle,
            px: 1.5,
            py: 1,
          }}
        >
          <MonoLabel sx={{ fontSize: 9, color: colors.brand }}>Audience rule · AND logic</MonoLabel>
          <Typography sx={{ mt: 0.4, fontSize: 12, lineHeight: 1.55, color: 'text.secondary' }}>
            Only SMEs matching every selected criterion will see this
            {users
              ? ' — currently ' + matchCount + ' of ' + smeUsers.length + ' SME profiles match.'
              : '.'}
          </Typography>
        </Box>
      ) : (
        <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
          No criteria selected — every SME receives this.
        </Typography>
      )}
    </Stack>
  )
}
