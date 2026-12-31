import { FormEvent, useEffect, useState } from 'react'
import { Minus, Pencil, Plus, X } from 'lucide-react'
import { addDays, addMonths, Counter, countPosts, monthWeeks, Page, PageGoal, pageTarget, parseAmount, Post } from './logic'
import { addPost, dateOldScheduled, newId, PAGE_COLORS, removePost, savePages } from './store'
import { fmt, monthName, Sheet, Stepper, tint } from './ui'

type Start = 'edit' | 'page' | 'channel'
/** Only numbers: every tap is one video, with nothing to type. */
export function Content({ posts, pageGoals, pages, today }: { posts: Post[]; pageGoals: PageGoal[]; pages: Page[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState(today)
  const [only, setOnly] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Start | null>(null)
  useEffect(() => dateOldScheduled(today), [posts, today])
  const goTo = (d: string) => { setDay(d); setMonth(d.slice(0, 7)) }
  const dayName = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : fmt(day, { weekday: 'long' })
  const shownPages = pages.filter(p => !only || p.id === only || !pages.some(x => x.id === only))
  const postedOn = (d: string) => shownPages
    .map(p => ({ ...p, n: posts.filter(x => x.page === p.id && x.status === 'posted' && x.date === d).length })).filter(p => p.n)
  return (
    <section className="page">
      <div className="post-log">
        <Stepper unit="day" onStep={n => goTo(addDays(day, n))} label={<>{dayName}<small>{fmt(day, { day: 'numeric', month: 'long' })}</small></>} />
        <div className="rows">{pages.map(p => {
          const c = countPosts(posts.filter(x => x.page === p.id), day)
          const target = pageTarget(pageGoals, p.id, day.slice(0, 7))
          const monthLong = fmt(day, { month: 'long' }), left = target ? target - c.month : 0
          const counters: [Counter, string, string, number][] = [['posted', 'Posted', day === today ? 'Today' : fmt(day, { day: 'numeric', month: 'long' }), c.day], ['scheduled', 'Scheduled', `All of ${monthLong}`, c.scheduled]]
          return (
            <article key={p.id} className="glass page-card" style={tint(p.color)}>
              <header><i aria-hidden /><h2>{p.name}</h2>{!target && <button className="set-goal" onClick={() => setSheet('edit')} aria-label={`Set a monthly goal for ${p.name}`}>Set goal</button>}</header>
              <div className="page-month">
                <p><b>{c.month}</b> {target ? `of ${target} ` : ''}posted in {monthLong}{target ? <small className={left > 0 ? undefined : 'great'}>{left > 0 ? `${left} to go` : 'Goal reached'}</small> : null}</p>
                {target && <div className="bar"><i style={{ width: `${Math.min(1, c.month / target) * 100}%` }} /></div>}
              </div>
              <div className="counters">{counters.map(([status, label, when, n]) => (
                <div key={status} className="tile" data-on={n > 0 || undefined}>
                  <button className="tile-add" disabled={status === 'posted' && day > today} aria-label={`Add one to ${label}, ${when}, ${p.name}, ${n} now`} onClick={() => addPost(p.id, status, day)}>
                    <span>{label}<small>{when}</small></span><b>{n ? `+${n}` : <Plus size={20} aria-hidden />}</b></button>
                  {n > 0 && <button className="tile-minus" aria-label={`Take one off ${label}, ${p.name}`} onClick={() => removePost(p.id, status, day)}><Minus size={15} /></button>}
                </div>))}</div>
            </article>)
        })}</div>
        {day !== today && <div className="log-actions"><button className="ghost" onClick={() => goTo(today)}>Back to today</button></div>}
        {!pages.length && <p className="hint center">Add the pages and channels you post on, then tap to count each video.</p>}
        <div className="log-actions">
          <button className="ghost" onClick={() => setSheet('page')}><Plus size={16} />Add page</button>
          <button className="ghost" onClick={() => setSheet('channel')}><Plus size={16} />Add channel</button>
          {pages.length > 0 && <button className="ghost" aria-label="Edit pages and goals" onClick={() => setSheet('edit')}><Pencil size={15} />Edit</button>}
        </div>
      </div>

      {pages.length > 0 && <>
      <Stepper unit="month" label={monthName(month)} onStep={n => setMonth(addMonths(month, n))} />
      <div className="chips" role="group" aria-label="Show page">
        <button aria-pressed={!only} onClick={() => setOnly(null)}>All pages</button>
        {pages.map(p => <button key={p.id} style={tint(p.color)} aria-pressed={only === p.id} onClick={() => setOnly(p.id)}><i />{p.name}</button>)}
      </div>
      <div className="glass content-cal">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span className="cal-letter" key={d}>{d}</span>)}
        {monthWeeks(month).flat().map(d => {
          const list = postedOn(d)
          return <button key={d} className="content-day" aria-pressed={d === day} data-out={!d.startsWith(month) || undefined} data-today={d === today || undefined}
            aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}: ${list.map(p => `${p.n} on ${p.name}`).join(', ') || 'nothing posted'}`} onClick={() => goTo(d)}>
            <span>{Number(d.slice(8))}</span>
            {list.map(p => <i key={p.id} style={tint(p.color)}>+{p.n}<b>{p.name}</b></i>)}</button>
        })}
      </div>
      <p className="hint center">The calendar shows what you posted. Tap a day to add to it or fix it.</p>
      </>}
      {sheet && <PageSheet start={sheet} pages={pages} posts={posts} pageGoals={pageGoals} month={day.slice(0, 7)} onClose={() => setSheet(null)} />}
    </section>
  )
}

function PageSheet({ start, pages, posts, pageGoals, month, onClose }: { start: Start; pages: Page[]; posts: Post[]; pageGoals: PageGoal[]; month: string; onClose: () => void }) {
  const goalText = (id: string, m: string) => String(pageTarget(pageGoals, id, m) ?? '')
  type Row = Page & { goal: string; isNew?: 'page' | 'channel' }
  const withNew = (rows: Row[], isNew: 'page' | 'channel'): Row[] => [...rows,
    { id: newId(), name: '', color: PAGE_COLORS.find(c => !rows.some(r => r.color === c)) ?? PAGE_COLORS[rows.length % PAGE_COLORS.length], order: Math.max(0, ...rows.map(r => r.order)) + 1, goal: '', isNew }]
  const [from, setFrom] = useState(month)
  const [rows, setRows] = useState<Row[]>(() => {
    const now = pages.map(p => ({ ...p, goal: goalText(p.id, month) }))
    return start === 'edit' ? now : withNew(now, start)
  })
  /** YouTube channels are told apart by a (YT) at the end of their name. */
  const fullName = (r: Row) => (r.isNew === 'channel' && !/\(yt\)$/i.test(r.name.trim()) ? `${r.name.trim()} (YT)` : r.name.trim())
  const [error, setError] = useState('')
  const edit = (id: string, change: { name?: string; goal?: string }) => setRows(prev => prev.map(r => (r.id === id ? { ...r, ...change } : r)))
  const removed = pages.filter(p => !rows.some(r => r.id === p.id))
  const lost = posts.filter(p => removed.some(r => r.id === p.page)).length
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const goals: PageGoal[] = []
    for (const r of rows) {
      const text = r.goal.trim(), n = text ? parseAmount(text) : 0
      if (!r.name.trim()) return setError('Give every page a name, or remove it.')
      if (n === null || n % 1) return setError('Goals must be whole numbers, or left empty for no goal.')
      if (text !== goalText(r.id, from)) goals.push({ id: `${r.id}_${from}`, page: r.id, from, target: n })
    }
    savePages(rows.map(r => ({ id: r.id, name: fullName(r), color: r.color, order: r.order })), goals)
    onClose()
  }
  return (
    <Sheet title="Pages and goals" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <label>Posts a month, from<select value={from} onChange={e => { const m = e.target.value; setFrom(m); setRows(prev => prev.map(r => ({ ...r, goal: goalText(r.id, m) }))) }}>{Array.from({ length: 19 }, (_, i) => addMonths(month, i - 6)).map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
        {rows.map(r => <div key={r.id} className="goal-line" style={tint(r.color)}><i aria-hidden />
          <input aria-label={r.isNew === 'channel' ? 'Channel name' : 'Page name'} placeholder={r.isNew === 'channel' ? 'Channel name' : 'Page name'} autoFocus={!!r.isNew} data-focus={r.isNew ? '' : undefined} maxLength={30} value={r.name} onChange={e => edit(r.id, { name: e.target.value })} />
          <input inputMode="numeric" aria-label={`${r.name || `New ${r.isNew ?? 'page'}`} posts a month`} placeholder="none" maxLength={4} value={r.goal} onChange={e => edit(r.id, { goal: e.target.value })} />
          <button type="button" className="icon-btn small" aria-label={`Remove ${r.name || `new ${r.isNew ?? 'page'}`}`} onClick={() => setRows(prev => prev.filter(x => x.id !== r.id))}><X size={16} /></button></div>)}
        <div className="log-actions">{(['page', 'channel'] as const).map(k => <button key={k} type="button" className="ghost" onClick={() => setRows(prev => withNew(prev, k))}><Plus size={16} />Add {k}</button>)}</div>
        <p className="hint">Goals carry on until you change them, and earlier months keep theirs.</p>
        {removed.length > 0 && <p className="error" role="alert">Saving removes {removed.map(p => p.name).join(', ')}{lost ? ` and ${lost} ${lost === 1 ? 'entry' : 'entries'}` : ''}. This can't be undone.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Save</button>
      </form>
    </Sheet>
  )
}
