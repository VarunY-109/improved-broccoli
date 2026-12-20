/** Browser-local calendar day key (YYYY-MM-DD) used for same-day draft/resume. */
export function localDayKey(date: Date = new Date()): string {
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  )
}
