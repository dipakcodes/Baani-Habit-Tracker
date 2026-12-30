// The rules for syncing, kept free of Firebase and the browser so they can be tested.
import { Habit, Log, Page, PageGoal, Post } from './logic'

export interface Data { habits: Habit[]; logs: Log[]; posts: Post[]; pageGoals: PageGoal[]; pages: Page[] }
export type Col = keyof Data
export const COLS: Col[] = ['habits', 'logs', 'posts', 'pageGoals', 'pages']
export interface Change { col: Col; id: string; value: object | null } // null deletes

/** Only what one action changed, so two devices never overwrite each other's other entries. */
export const diff = (before: Data, after: Data): Change[] => COLS.flatMap(col => {
  if (before[col] === after[col]) return []
  const was = new Map<string, object>(before[col].map(x => [x.id, x]))
  const now = new Set(after[col].map(x => x.id))
  return [
    ...after[col].filter(x => was.get(x.id) !== x).map(x => ({ col, id: x.id, value: x as object })),
    ...before[col].filter(x => !now.has(x.id)).map(x => ({ col, id: x.id, value: null })),
  ]
})
export const everything = (d: Data): Change[] => COLS.flatMap(col => d[col].map(x => ({ col, id: x.id, value: x as object })))

/**
 * What to upload the first time a device joins an account.
 * `cloud` is null for a new account. `keep` is whether to bring this device's logs and posts.
 */
export const firstUpload = (local: Data, cloud: Data | null, keep: boolean): Change[] => {
  if (!cloud) return everything(keep ? local : { ...local, logs: [], posts: [] })
  if (!keep) return []
  const has = (col: Col, id: string) => cloud[col].some(x => x.id === id)
  const logs = local.logs.filter(l => !has('logs', l.id))
  const posts = local.posts.filter(p => !has('posts', p.id))
  return everything({
    logs,
    posts,
    pages: local.pages.filter(g => !has('pages', g.id) && posts.some(p => p.page === g.id)),
    habits: local.habits.filter(h => !has('habits', h.id) && logs.some(l => l.habitId === h.id)),
    pageGoals: [],
  })
}
