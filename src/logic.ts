// Dates are local "YYYY-MM-DD" strings, so a log never shifts with time zones.
export type HabitType = 'tick' | 'number' | 'calories' | 'time' | 'distance'

export interface Goal {
  from: string // "YYYY-MM": applies from this month until the next goal
  month?: number // monthly target: days for tick habits, otherwise the total (minutes for time)
  weekly?: number // days in a week that make it a great week
  weeklyTotal?: number // distance habits instead: km in a week that make it a great week
  daily?: number // what a day needs to count; for limits, the most a day should average
}
export interface Habit {
  id: string
  name: string
  type: HabitType
  unit?: string
  icon: string
  color: string
  limit?: boolean // staying at or under the daily amount is the win, judged on the month's average
  goals: Goal[]
  createdAt: number
  /** Place in the list, set once habits are dragged. Until then the oldest comes first. */
  order?: number
}
export interface Log { id: string; habitId: string; date: string; value: number }
export type Status = 'progress' | 'scheduled' | 'posted'
export interface Post { id: string; title: string; page: string; date: string /* the day it went out once posted; any day in its month once scheduled; empty in progress */; status: Status; notes: string }
export interface Page { id: string; name: string; color: string; order: number }
/** Posts a month for a page, from this month until the next goal. 0 means no goal. */
export interface PageGoal { id: string; page: string; from: string; target: number }

const pad = (n: number) => String(n).padStart(2, '0')
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d ?? 1, 12)
}
export const addDays = (key: string, n: number) => {
  const d = toDate(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number)
  return toKey(new Date(y, m - 1 + n, 1, 12)).slice(0, 7)
}
export const weekStart = (key: string) => addDays(key, -((toDate(key).getDay() + 6) % 7))
export const weekDays = (key: string) => {
  const s = weekStart(key)
  return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}
/** Monday-first weeks covering a month. */
export const monthWeeks = (month: string) => {
  const weeks: string[][] = []
  for (let s = weekStart(`${month}-01`); s.slice(0, 7) <= month; s = addDays(s, 7)) weeks.push(weekDays(s))
  return weeks
}

export type DayTotals = Map<string, number>
export const indexLogs = (logs: Log[]) => {
  const out = new Map<string, DayTotals>()
  for (const l of logs) {
    const days = out.get(l.habitId) ?? new Map<string, number>()
    days.set(l.date, (days.get(l.date) ?? 0) + l.value)
    out.set(l.habitId, days)
  }
  return out
}

const sorted = (habit: Habit) => [...habit.goals].sort((a, b) => a.from.localeCompare(b.from))
/** The goal in force for a month. Months before the first goal have none. */
export const monthGoal = (habit: Habit, month: string) => sorted(habit).filter(g => g.from <= month).at(-1)
/** A week uses the goal of the month it starts in. Weeks before the first goal use the first goal. */
export const goalFor = (habit: Habit, date: string): Goal | undefined =>
  monthGoal(habit, weekStart(date).slice(0, 7)) ?? sorted(habit)[0]

export const isHit = (habit: Habit, date: string, value: number | undefined) => {
  if (value === undefined) return false
  const daily = goalFor(habit, date)?.daily
  if (habit.limit) return daily === undefined || value <= daily
  return daily === undefined ? value > 0 : value >= daily
}

export const weekStatus = (habit: Habit, date: string, days: DayTotals = new Map()) => {
  const g = goalFor(habit, date)
  const byTotal = habit.type === 'distance'
  const goal = byTotal ? g?.weeklyTotal : g?.weekly
  const raw = byTotal ? weekDays(date).reduce((sum, d) => sum + (days.get(d) ?? 0), 0)
    : weekDays(date).filter(d => isHit(habit, d, days.get(d))).length
  const done = Math.round(raw * 100) / 100
  return { goal, done, great: !!goal && done >= goal }
}

/** The main tracker. Every month starts from zero on its own. */
export const monthStatus = (habit: Habit, month: string, days: DayTotals = new Map()) => {
  const values = [...days].filter(([d]) => d.startsWith(month)).map(([, v]) => v)
  const sum = values.reduce((a, v) => a + v, 0)
  const logged = values.length
  const raw = habit.type === 'tick' ? logged : habit.limit ? (logged ? sum / logged : 0) : sum
  const done = Math.round(raw * 100) / 100
  const g = monthGoal(habit, month)
  const goal = habit.limit ? g?.daily : g?.month
  return { goal, done, logged, reached: goal !== undefined && (habit.limit ? logged > 0 && done <= goal : done >= goal) }
}

/** Great weeks in a row. The current week adds to the streak but never breaks it. */
export const weekStreak = (isGreat: (weekStartDate: string) => boolean, today: string) => {
  let w = weekStart(today)
  let n = isGreat(w) ? 1 : 0
  for (w = addDays(w, -7); isGreat(w); w = addDays(w, -7)) n++
  return n
}

/** 0 = not logged, 1 to 4 = shade in the graph. */
export const level = (habit: Habit, date: string, value: number | undefined, max: number) => {
  if (value === undefined) return 0
  if (habit.type === 'tick') return 4
  const daily = goalFor(habit, date)?.daily
  if (habit.limit && daily) return value > daily ? 1 : value > daily * 0.75 ? 3 : 4
  const ratio = value / (daily || max || 1)
  return ratio >= 1 ? 4 : ratio >= 0.66 ? 3 : ratio >= 0.33 ? 2 : 1
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const unitOf = (h: Pick<Habit, 'type' | 'unit'>) =>
  h.type === 'distance' ? 'km' : h.type === 'calories' ? 'kcal' : h.type === 'number' ? h.unit ?? '' : ''
export const formatValue = (h: Pick<Habit, 'type' | 'unit'>, v: number) => {
  if (h.type === 'tick') return v ? 'Done' : ''
  if (h.type === 'time') {
    const hours = Math.floor(v / 60), mins = Math.round(v % 60)
    return hours && mins ? `${hours}h ${mins}m` : hours ? `${hours}h` : `${mins}m`
  }
  return `${num(v)} ${unitOf(h)}`.trim()
}
/** Accepts "10,000" and, for decimals, "5,2". Returns null when it is not a usable number. */
export const parseAmount = (text: string, decimalComma = false) => {
  let t = text.trim().replace(/\s/g, '')
  t = decimalComma && !t.includes('.') ? t.replace(',', '.') : t.replace(/,/g, '')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return Number(t)
}
/** A month's amount: "12 days" for ticks, otherwise the habit's own unit. */
export const formatMonth = (h: Pick<Habit, 'type' | 'unit'>, v: number) =>
  h.type === 'tick' ? `${num(v)} ${v === 1 ? 'day' : 'days'}` : formatValue(h, v)

const inWeek = (d: string, day: string) => weekStart(d) === weekStart(day)
export type Counter = Extract<Status, 'scheduled' | 'posted'>
/** The entries behind one counter: posted is counted by day, scheduled by month. */
export const inCounter = (p: Post, status: Counter, day: string) =>
  p.status === status && (status === 'posted' ? p.date === day : p.date.slice(0, 7) === day.slice(0, 7))
/** Earlier versions saved scheduled entries without a date. They join the given day's month. */
export const dateScheduled = (posts: Post[], day: string): Post[] =>
  posts.some(p => p.status === 'scheduled' && !p.date) ? posts.map(p => (p.status === 'scheduled' && !p.date ? { ...p, date: day } : p)) : posts
/** What a page posted around a day, and what it scheduled that month. */
export const countPosts = (posts: Post[], day: string) => {
  const posted = posts.filter(p => p.status === 'posted')
  return {
    day: posts.filter(p => inCounter(p, 'posted', day)).length,
    week: posted.filter(p => p.date && inWeek(p.date, day)).length,
    month: posted.filter(p => p.date.slice(0, 7) === day.slice(0, 7)).length,
    scheduled: posts.filter(p => inCounter(p, 'scheduled', day)).length,
  }
}
export const pageTarget = (goals: PageGoal[], page: string, month: string) =>
  goals.filter(g => g.page === page && g.from <= month).sort((a, b) => a.from.localeCompare(b.from)).at(-1)?.target || undefined
/** Earlier versions had idea, shot and ready stages. */
export const upgradePost = (p: Post): Post => {
  const s = p.status as string
  return s === 'ready' && p.date ? { ...p, status: 'scheduled' } : ['idea', 'shot', 'ready'].includes(s) ? { ...p, status: 'progress' } : p
}

type OldGoal = Goal & { mode?: 'days' | 'total'; perWeek?: number }
export const isOldGoal = (habit: Habit, g: Goal) => 'mode' in g || (habit.type === 'distance' && !!g.weekly)
/** Brings goals saved by earlier versions up to date, counting a month as four weeks. */
export const upgradeGoal = (habit: Habit, g: OldGoal): Goal => {
  const daily = g.daily === undefined ? {} : { daily: g.daily }
  if (g.mode && g.perWeek) {
    if (habit.limit) return { from: g.from, ...daily }
    if (g.mode === 'total') return { from: g.from, month: g.perWeek * 4, ...(habit.type === 'distance' ? { weeklyTotal: g.perWeek } : {}) }
    if (habit.type === 'tick') return { from: g.from, month: g.perWeek * 4, weekly: g.perWeek }
    if (habit.type !== 'distance') return { from: g.from, weekly: g.perWeek, ...daily }
  } else if (!isOldGoal(habit, g)) return g
  // Distance goals once counted days for a great week. They now use a quarter of the month's distance.
  return { from: g.from, ...(g.month ? { month: g.month, weeklyTotal: Math.round(g.month * 25) / 100 } : {}), ...daily }
}

export const byPlace = (a: Habit, b: Habit) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt)
/** Moves one habit to a new place. Habits that keep their number stay the same object, so they are not synced again. */
export const reorder = (habits: Habit[], id: string, to: number): Habit[] => {
  const moved = habits.find(h => h.id === id)
  if (!moved) return habits
  const list = habits.filter(h => h.id !== id)
  list.splice(Math.max(0, Math.min(to, list.length)), 0, moved)
  return list.map((h, i) => (h.order === i + 1 ? h : { ...h, order: i + 1 }))
}
