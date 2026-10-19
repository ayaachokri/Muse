const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
})

const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** "Today 14:02", "Yesterday", "12 Oct", "12 Oct 2025": how a ledger line dates a page. */
export function formatNoteDate(ms: number, now: number = Date.now()): string {
  const d = new Date(ms)
  const today = startOfDay(new Date(now))
  const day = startOfDay(d)
  const DAY = 24 * 60 * 60 * 1000
  if (day === today) return `Today ${TIME.format(d)}`
  // Calendar days, not 24-hour blocks, so daylight-saving changes cannot shift the label.
  const diffDays = Math.round((today - day) / DAY)
  if (diffDays === 1) return 'Yesterday'
  return d.getFullYear() === new Date(now).getFullYear()
    ? DAY_MONTH.format(d)
    : DAY_MONTH_YEAR.format(d)
}

export function formatWordCount(n: number): string {
  return n === 1 ? '1 word' : `${n} words`
}

/** "14:02": the time a page was last saved. */
export function formatClock(ms: number): string {
  return TIME.format(new Date(ms))
}
