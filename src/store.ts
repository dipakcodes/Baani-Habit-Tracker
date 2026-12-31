import { useSyncExternalStore } from 'react'
import { byPlace, dateScheduled, Goal, Habit, Counter, inCounter, isOldGoal, Page, PageGoal, Post, reorder, upgradeGoal, upgradePost } from './logic'
import { Change, Col, Data, diff } from './sync'

// The app always reads and writes this local copy, so it is instant and works offline.
// cloud.ts sends each change on and puts changes from other devices back in.
const KEY = 'habit-tracker-v1'
export const PAGE_COLORS = ['#5aa9ff', '#ff7a6b', '#f5c24c', '#3fd6bd', '#a78bff', '#ff7eb0', '#7ed957', '#ff8a5c']
export const newId = () => crypto.randomUUID()

declare const __STARTER__: { pages: Page[]; goals: Record<string, Goal[]> } | null
/** Personal starter data, present only on the owner's own computer. See vite.config.ts. */
const starter = typeof __STARTER__ === 'undefined' ? null : __STARTER__
const seed = (): Data => {
  const h = (id: string, n: number, rest: Omit<Habit, 'id' | 'createdAt' | 'goals'>): Habit => ({ id, createdAt: n, ...rest, goals: starter?.goals[id] ?? [] })
  return {
    habits: [
      h('running', 1, { name: 'Running', type: 'distance', icon: 'run', color: '#ff8a5c' }),
      h('gym', 2, { name: 'Gym', type: 'tick', icon: 'gym', color: '#a78bff' }),
      h('steps', 3, { name: 'Steps', type: 'number', unit: 'steps', icon: 'steps', color: '#5aa9ff' }),
      h('english', 4, { name: 'English practice', type: 'tick', icon: 'language', color: '#3fd6bd' }),
      h('screen', 5, { name: 'Phone screen time', type: 'time', icon: 'phone', color: '#ff7eb0', limit: true }),
    ],
    logs: [],
    posts: [],
    pageGoals: [],
    pages: starter?.pages ?? [],
  }
}

const read = (): Data => {
  const raw = localStorage.getItem(KEY)
  if (!raw) return seed()
  try {
    const d = JSON.parse(raw)
    d.pageGoals ??= []
    // Pages used to be fixed in the code. Any that already have posts must not disappear.
    d.pages ??= starter?.pages ?? [...new Set<string>((d.posts ?? []).map((p: Post) => p.page))].map((id, i) => ({ id, name: id, color: PAGE_COLORS[i % PAGE_COLORS.length], order: i + 1 }))
    if (Array.isArray(d.habits) && Array.isArray(d.logs) && Array.isArray(d.posts)) {
      const old = (h: Habit) => h.goals.some(g => isOldGoal(h, g))
      const weeklyOnly = (h: Habit) => h.goals.some(g => 'mode' in g)
      const posts = d.posts.map(upgradePost)
      if (!d.habits.some(old) && posts.every((p: Post, i: number) => p === d.posts[i])) return d
      localStorage.setItem(`${KEY}-before-${Date.now()}`, raw) // copy from before the change
      const next = { ...d, posts, habits: d.habits.map((h: Habit) => (old(h) ? { ...h, goals: (weeklyOnly(h) && starter?.goals[h.id]) || h.goals.map(g => upgradeGoal(h, g)) } : h)) }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    }
  } catch { /* handled below */ }
  localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw) // never overwrite data we could not read
  return seed()
}

let data = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

/** Changes not yet handed to Firebase. Saved, so closing the app right after a tap loses nothing. */
const OUTBOX = 'habit-tracker-outbox'
export const ACCOUNT = 'habit-tracker-account'
let send: ((changes: Change[]) => void) | null = null
export const connect = (fn: typeof send) => {
  send = fn
  const waiting = localStorage.getItem(OUTBOX)
  if (fn && waiting) { fn(JSON.parse(waiting)); localStorage.removeItem(OUTBOX) }
}
export const getData = () => data
/** Data from the cloud: replaces one list and is not sent back. */
export const receive = (col: Col, items: object[]) => {
  const next = { ...data, [col]: items } as Data
  if (col === 'habits') next.habits.sort(byPlace)
  if (col === 'pages') next.pages.sort((a, b) => a.order - b.order)
  data = next
  localStorage.setItem(KEY, JSON.stringify(data))
  emit()
}
export const backUpLocal = () => localStorage.setItem(`${KEY}-before-${Date.now()}`, JSON.stringify(data))
/** Signing out leaves nothing readable behind on this device. */
export const forgetAccount = () => {
  Object.keys(localStorage).filter(k => k.startsWith('habit-tracker')).forEach(k => localStorage.removeItem(k))
  data = seed()
  emit()
}

const commit = (next: Data) => {
  const changes = diff(data, next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    if (!send && localStorage.getItem(ACCOUNT)) localStorage.setItem(OUTBOX, JSON.stringify([...JSON.parse(localStorage.getItem(OUTBOX) ?? '[]'), ...changes]))
  } catch {
    alert('This could not be saved because browser storage is full or blocked.')
    return
  }
  data = next
  emit()
  send?.(changes)
}
window.addEventListener('storage', e => { if (e.key === KEY) { data = read(); emit() } })

export const useData = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => data)

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? item : x)) : [...list, item]

export const saveHabit = (h: Habit) => commit({ ...data, habits: upsert(data.habits, h) })
export const moveHabit = (id: string, to: number) => {
  if (data.habits.findIndex(h => h.id === id) !== to) commit({ ...data, habits: reorder(data.habits, id, to) })
}
export const deleteHabit = (id: string) =>
  commit({ ...data, habits: data.habits.filter(h => h.id !== id), logs: data.logs.filter(l => l.habitId !== id) })
/** One log per habit and day. Pass null to clear it. */
export const setLog = (habitId: string, date: string, value: number | null) => {
  const id = `${habitId}_${date}`
  commit({ ...data, logs: value === null ? data.logs.filter(l => l.id !== id) : upsert(data.logs, { id, habitId, date, value }) })
}
/** Runs are separate logs, so one day can hold several. */
export const addRun = (habitId: string, date: string, value: number) =>
  commit({ ...data, logs: [...data.logs, { id: newId(), habitId, date, value }] })
/** Clears a habit for one day, with every run on it. */
export const clearDay = (habitId: string, date: string) =>
  commit({ ...data, logs: data.logs.filter(l => l.habitId !== habitId || l.date !== date) })
export const deleteLog = (id: string) => commit({ ...data, logs: data.logs.filter(l => l.id !== id) })
/** One tap is one entry, so taps on two devices add up. Posted entries belong to a day, scheduled ones to that day's month. */
export const addPost = (page: string, status: Counter, day: string) =>
  commit({ ...data, posts: [...data.posts, { id: newId(), title: '', page, date: day, status, notes: '' }] })
export const removePost = (page: string, status: Counter, day: string) => {
  const same = data.posts.filter(p => p.page === page && inCounter(p, status, day))
  const last = same.filter(p => !p.title && !p.notes).at(-1) ?? same.at(-1) // keep older titled entries longest
  if (last) commit({ ...data, posts: data.posts.filter(p => p.id !== last.id) })
}
export const dateOldScheduled = (day: string) => {
  const posts = dateScheduled(data.posts, day)
  if (posts !== data.posts) commit({ ...data, posts })
}
/** Saves the page list. A page that is gone takes its posts and goals with it. */
export const savePages = (pages: Page[], goals: PageGoal[]) => {
  const left = (x: { page: string }) => pages.some(p => p.id === x.page)
  const same = (p: Page) => data.pages.find(o => o.id === p.id && o.name === p.name && o.color === p.color && o.order === p.order) ?? p
  commit({ ...data, pages: pages.map(same), posts: data.posts.filter(left), pageGoals: goals.reduce(upsert, data.pageGoals).filter(left) })
}
