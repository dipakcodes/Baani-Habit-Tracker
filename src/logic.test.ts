import { describe, expect, it } from 'vitest'
import { byPlace, reorder, addDays, addMonths, countPosts, dateScheduled, formatMonth, formatValue, goalFor, Habit, indexLogs, isHit, level, monthGoal, monthStatus, monthWeeks, parseAmount, pageTarget, Post, Status, upgradeGoal, upgradePost, weekDays, weekStart, weekStatus, weekStreak } from './logic'

const habit = (h: Partial<Habit>): Habit => ({ id: 'h', name: 'H', type: 'tick', icon: '', color: '', goals: [], createdAt: 0, ...h })
const run = habit({ type: 'distance', goals: [
  { from: '2027-02', month: 60, weeklyTotal: 15 }, { from: '2027-01', month: 40, weeklyTotal: 10 }] })

describe('dates', () => {
  it('starts weeks on Monday, across a year end', () => {
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(weekStart('2026-12-28')).toBe('2026-12-28')
    expect(weekDays('2026-12-31').at(-1)).toBe('2027-01-03')
  })
  it('handles leap days and month steps', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })
  it('covers every day of each month once', () => {
    for (let m = '2026-01'; m < '2029-01'; m = addMonths(m, 1)) {
      const [y, mo] = m.split('-').map(Number)
      const inMonth = monthWeeks(m).flat().filter(d => d.startsWith(m))
      expect(new Set(inMonth).size).toBe(new Date(y, mo, 0).getDate())
      expect(monthWeeks(m).every(w => w.some(d => d.startsWith(m)))).toBe(true)
    }
  })
})

describe('monthly goals', () => {
  it('raises by month, carries on, and leaves earlier months alone', () => {
    expect(monthGoal(run, '2027-01')?.month).toBe(40)
    expect(monthGoal(run, '2027-02')?.month).toBe(60)
    expect(monthGoal(run, '2027-07')?.month).toBe(60)
    expect(monthGoal(run, '2026-12')).toBeUndefined()
  })
  it('restarts from zero each month and adds several runs a day without float error', () => {
    const logs = [['2027-01-31', 39], ['2027-02-01', 3.3], ['2027-02-01', 3.3], ['2027-02-20', 3.4]]
      .map(([date, value], i) => ({ id: `${i}`, habitId: 'h', date: String(date), value: Number(value) }))
    const days = indexLogs(logs).get('h')
    expect(monthStatus(run, '2027-01', days)).toMatchObject({ done: 39, goal: 40, reached: false })
    expect(monthStatus(run, '2027-02', days)).toMatchObject({ done: 10, goal: 60, logged: 2 })
    expect(monthStatus(run, '2027-03', days).done).toBe(0)
  })
  it('counts days for ticks and averages limits', () => {
    const gym = habit({ goals: [{ from: '2027-01', month: 2, weekly: 4 }] })
    expect(monthStatus(gym, '2027-01', new Map([['2027-01-04', 1], ['2027-01-05', 1]]))).toMatchObject({ done: 2, reached: true })
    const screen = habit({ type: 'time', limit: true, goals: [{ from: '2027-01', daily: 180 }] })
    expect(monthStatus(screen, '2027-01', new Map([['2027-01-04', 240], ['2027-01-05', 100]]))).toMatchObject({ done: 170, reached: true })
    expect(monthStatus(screen, '2027-01').reached).toBe(false)
  })
})

describe('weeks and days', () => {
  it('uses the month the week starts in, and the first goal before that', () => {
    expect(goalFor(run, '2026-12-31')?.weeklyTotal).toBe(10)
    const r = habit({ goals: [{ from: '2027-03', weekly: 1 }, { from: '2027-04', weekly: 2 }] })
    expect(goalFor(r, '2027-04-02')?.weekly).toBe(1)
  })
  it('marks running great at 10 km and gym at 4 days', () => {
    expect(weekStatus(run, '2027-01-13', new Map([['2027-01-12', 6], ['2027-01-14', 3.9]])).great).toBe(false)
    expect(weekStatus(run, '2027-01-13', new Map([['2027-01-12', 6.6], ['2027-01-14', 3.4]])).great).toBe(true)
    expect(weekStatus(run, '2027-01-13', new Map([['2027-01-12', 10]])).great).toBe(true)
    expect(weekStatus(run, '2027-02-10', new Map([['2027-02-10', 10]])).great).toBe(false)
    const gym = habit({ goals: [{ from: '2027-01', month: 16, weekly: 4 }] })
    const d = new Map(['2027-01-11', '2027-01-12', '2027-01-14'].map(k => [k, 1]))
    expect(weekStatus(gym, '2027-01-11', d).great).toBe(false)
    d.set('2027-01-17', 1)
    expect(weekStatus(gym, '2027-01-11', d).great).toBe(true)
  })
  it('counts only days at the daily amount, and flips for limits', () => {
    const steps = habit({ type: 'number', goals: [{ from: '2027-01', month: 300000, daily: 10000 }] })
    expect(isHit(steps, '2027-01-12', 9000)).toBe(false)
    expect(isHit(steps, '2027-01-12', 10000)).toBe(true)
    const screen = habit({ type: 'time', limit: true, goals: [{ from: '2027-01', daily: 180 }] })
    expect(isHit(screen, '2027-01-12', 180)).toBe(true)
    expect(isHit(screen, '2027-01-12', 181)).toBe(false)
    expect(isHit(screen, '2027-01-12', undefined)).toBe(false)
    expect(level(screen, '2027-01-12', 300, 0)).toBe(1)
  })
  it('is never great without a goal', () => expect(weekStatus(habit({}), '2027-01-12').great).toBe(false))
  it('keeps a streak alive during the current week', () => {
    const great = new Set(['2026-12-28', '2027-01-04'])
    expect(weekStreak(w => great.has(w), '2027-01-13')).toBe(2)
    great.add('2027-01-11')
    expect(weekStreak(w => great.has(w), '2027-01-13')).toBe(3)
    expect(weekStreak(w => great.has(w), '2027-01-27')).toBe(0)
  })
})

describe('amounts', () => {
  it('formats', () => {
    expect(formatValue({ type: 'time' }, 150)).toBe('2h 30m')
    expect(formatValue({ type: 'time' }, 120)).toBe('2h')
    expect(formatValue({ type: 'time' }, 0)).toBe('0m')
    expect(formatValue({ type: 'number', unit: 'steps' }, 10000)).toBe('10,000 steps')
  })
  it('parses', () => {
    expect(parseAmount('10,000')).toBe(10000)
    expect(parseAmount('5,2', true)).toBe(5.2)
    expect(parseAmount('5.2', true)).toBe(5.2)
    for (const bad of ['', '-3', 'abc', '1.2.3', '.']) expect(parseAmount(bad)).toBeNull()
  })
})

describe('older data', () => {
  it('turns weekly goals into monthly ones', () => {
    expect(upgradeGoal(habit({ type: 'distance' }), { from: '2027-01', mode: 'total', perWeek: 10 })).toEqual({ from: '2027-01', month: 40, weeklyTotal: 10 })
    expect(upgradeGoal(habit({ type: 'distance' }), { from: '2027-01', month: 40, weekly: 2 })).toEqual({ from: '2027-01', month: 40, weeklyTotal: 10 })
    expect(upgradeGoal(run, run.goals[0])).toBe(run.goals[0])
    expect(upgradeGoal(habit({}), { from: '2027-01', mode: 'days', perWeek: 4 })).toEqual({ from: '2027-01', month: 16, weekly: 4 })
    expect(upgradeGoal(habit({ type: 'time', limit: true }), { from: '2027-01', mode: 'days', perWeek: 7, daily: 180 })).toEqual({ from: '2027-01', daily: 180 })
    expect(upgradeGoal(habit({}), { from: '2027-01', month: 9 })).toEqual({ from: '2027-01', month: 9 })
  })
})

describe('content', () => {
  const post = (status: Status, date = ''): Post => ({ id: status + date, title: '', page: 'coder', status, date, notes: '' })
  it('counts posted by day, week and month, and scheduled by month', () => {
    const posts = [post('posted', '2027-01-13'), post('posted', '2027-01-11'), post('posted', '2027-01-02'), post('posted', '2026-12-31'),
      post('scheduled', '2027-01-20'), post('progress'), post('progress')]
    expect(countPosts(posts, '2027-01-13')).toEqual({ day: 1, week: 2, month: 3, scheduled: 1 })
    expect(formatMonth({ type: 'tick' }, 1)).toBe('1 day')
  })
  it('counts posted by day and scheduled by month', () => {
    const posts = [post('scheduled', '2026-12-31'), post('scheduled', '2027-01-01'), post('scheduled', '2027-01-01'), post('posted', '2027-01-01'), post('progress')]
    const at = (day: string) => { const c = countPosts(posts, day); return [c.scheduled, c.day] }
    expect([at('2026-12-31'), at('2027-01-01'), at('2027-01-20')]).toEqual([[1, 0], [2, 1], [2, 0]])
    expect(dateScheduled(posts, '2027-01-05')).toBe(posts)
    expect(dateScheduled([post('scheduled'), post('progress')], '2026-12-31').map(p => p.date)).toEqual(['2026-12-31', ''])
  })
  it('carries page goals forward until changed or removed', () => {
    const g = (from: string, target: number, page = 'coder') => ({ id: page + from, page, from, target })
    const goals = [g('2027-03', 0), g('2027-02', 15), g('2027-01', 12), g('2027-01', 4, 'why')]
    expect(['2026-12', '2027-01', '2027-02', '2027-05'].map(m => pageTarget(goals, 'coder', m))).toEqual([undefined, 12, 15, undefined])
    expect(pageTarget(goals, 'why', '2027-06')).toBe(4)
  })
  it('moves old stages to the new ones', () => {
    const old = (status: string, date = '') => upgradePost({ id: '', title: '', page: '', notes: '', date, status: status as Status }).status
    expect([old('idea'), old('shot'), old('ready'), old('ready', '2027-01-02'), old('posted', '2027-01-02')]).toEqual(['progress', 'progress', 'progress', 'scheduled', 'posted'])
  })
})

it('moves a habit to any place, and new habits still come last', () => {
  const list = ['a', 'b', 'c', 'd'].map((id, i) => habit({ id, createdAt: i + 1 }))
  const ids = (l: Habit[]) => l.map(h => h.id).join('')
  expect(ids(reorder(list, 'a', 2))).toBe('bcad')
  expect(ids(reorder(list, 'a', 3))).toBe('bcda')
  expect(ids(reorder(list, 'd', 0))).toBe('dabc')
  const moved = reorder(list, 'a', 2)
  expect(ids([...moved].reverse().sort(byPlace))).toBe('bcad')
  expect(ids([habit({ id: 'new', createdAt: Date.now() }), ...moved].sort(byPlace))).toBe('bcadnew')
  const again = reorder(moved, 'b', 1)
  expect(ids(again)).toBe('cbad')
  expect(again[3]).toBe(moved[3])
})
