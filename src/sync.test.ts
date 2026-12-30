import { expect, it } from 'vitest'
import { Habit } from './logic'
import { Change, Data, diff, everything, firstUpload } from './sync'

const habit = (id: string): Habit => ({ id, name: id, type: 'tick', icon: '', color: '', goals: [], createdAt: 0 })
const log = (id: string, habitId = 'gym', value = 1) => ({ id, habitId, date: '2027-01-01', value })
const data = (d: Partial<Data>): Data => ({ habits: [], logs: [], posts: [], pageGoals: [], pages: [], ...d })
/** Stands in for the cloud: entries by id, last write wins. */
const apply = (d: Data, changes: Change[]) => changes.reduce((out, c) => {
  const rest = (out[c.col] as { id: string }[]).filter(x => x.id !== c.id)
  return { ...out, [c.col]: c.value ? [...rest, c.value] : rest }
}, d)
const ids = (d: Data) => d.logs.map(l => l.id).sort()

it('sends only what changed', () => {
  const a = data({ habits: [habit('gym')], logs: [log('1'), log('2')] })
  expect(diff(a, a)).toEqual([])
  expect(diff(a, { ...a, logs: [a.logs[0], log('3')] })).toEqual([{ col: 'logs', id: '3', value: log('3') }, { col: 'logs', id: '2', value: null }])
  expect(diff(a, { ...a, logs: [log('1', 'gym', 5), a.logs[1]] })).toEqual([{ col: 'logs', id: '1', value: log('1', 'gym', 5) }])
})
it('keeps entries made on two offline devices', () => {
  const start = data({ habits: [habit('gym')], logs: [log('1')] })
  const mac = diff(start, { ...start, logs: [...start.logs, log('mac')] })
  const phone = diff(start, { ...start, logs: [log('phone')] }) // removed 1, added one
  expect(ids(apply(apply(start, mac), phone))).toEqual(['mac', 'phone'])
  expect(ids(apply(apply(start, phone), mac))).toEqual(['mac', 'phone'])
})
it('uploads all or only the setup to a new account', () => {
  const local = data({ habits: [habit('gym')], logs: [log('1')], pageGoals: [{ id: 'g', page: 'coder', from: '2027-01', target: 3 }] })
  expect(firstUpload(local, null, true)).toEqual(everything(local))
  expect(firstUpload(local, null, false).map(c => c.col)).toEqual(['habits', 'pageGoals'])
})
it('joins an existing account without overwriting or bringing back deleted habits', () => {
  const cloud = data({ habits: [habit('gym')], logs: [log('1', 'gym', 9)] })
  const local = data({ habits: [habit('gym'), habit('english'), habit('mine')], logs: [log('1'), log('2', 'mine')] })
  expect(firstUpload(local, cloud, false)).toEqual([])
  const after = apply(cloud, firstUpload(local, cloud, true))
  expect(after.logs.find(l => l.id === '1')?.value).toBe(9)
  expect(after.habits.map(h => h.id)).toEqual(['gym', 'mine'])
  expect(ids(after)).toEqual(['1', '2'])
})
