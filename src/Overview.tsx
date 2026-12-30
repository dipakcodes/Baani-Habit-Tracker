import { useState } from 'react'
import { Check, Flame, Pencil, Plus } from 'lucide-react'
import { addMonths, DayTotals, formatMonth, formatValue, Habit, isHit, monthStatus, monthWeeks, weekStart, weekStatus, weekStreak } from './logic'
import { DAY_LETTERS, fmt, Graph, HabitIcon, monthName, Stepper, tint } from './ui'

interface Props { habits: Habit[]; index: Map<string, DayTotals>; today: string }

export function CalendarView({ habits, index, today, onPick }: Props & { onPick: (d: string) => void }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const [only, setOnly] = useState<string | null>(null)
  const shown = habits.some(h => h.id === only) ? habits.filter(h => h.id === only) : habits
  const isGreat = (w: string) => shown.some(h => weekStatus(h, w, index.get(h.id)).great)
  const streak = weekStreak(isGreat, today)
  const weeks = monthWeeks(month)
  return (
    <section className="page narrow">
      <Stepper unit="month" label={monthName(month)} onStep={n => setMonth(addMonths(month, n))} />
      <div className="chips" role="group" aria-label="Show habit">
        <button aria-pressed={shown.length === habits.length && !only} onClick={() => setOnly(null)}>All</button>
        {habits.map(h => <button key={h.id} style={tint(h.color)} aria-pressed={only === h.id} onClick={() => setOnly(h.id)}><HabitIcon name={h.icon} size={15} />{h.name}</button>)}
      </div>
      <div className="glass streak-cal">
        <div className="cal-grid">
          {DAY_LETTERS.map((d, i) => <span className="cal-letter" key={i}>{d}</span>)}
          {weeks.flat().map(d => {
            const hit = shown.filter(h => isHit(h, d, index.get(h.id)?.get(d)))
            const names = hit.map(h => h.name).join(', ')
            return <button key={d} className="cal-day" style={hit[0] && tint(hit[0].color)} data-hit={hit.length > 0 || undefined} data-out={!d.startsWith(month) || undefined} data-today={d === today || undefined}
              aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}${names ? `: ${names}` : ''}`} title={names || undefined} onClick={() => onPick(d)}>
              {hit[0] ? <HabitIcon name={hit[0].icon} size={20} /> : Number(d.slice(8))}{hit.length > 1 && <em aria-hidden />}</button>
          })}
        </div>
        <div className="streak" style={{ gridTemplateRows: `var(--letter) repeat(${weeks.length}, 1fr)` }}>
          <span className="streak-count" title="Great weeks in a row"><Flame size={18} aria-hidden />{streak}</span>
          {weeks.map(w => <span key={w[0]} className="streak-week" data-great={isGreat(w[0]) || undefined} role="img" aria-label={`Week of ${fmt(w[0], { day: 'numeric', month: 'long' })}: ${isGreat(w[0]) ? 'great week' : 'goal not hit'}`}>{isGreat(w[0]) && <Check size={14} strokeWidth={3} />}</span>)}
        </div>
      </div>
      <p className="hint">{only && !shown[0]?.goals.some(g => g.weekly || g.weeklyTotal) ? 'This habit has no great week set, so its weeks are not ticked.' : only ? 'A week gets a tick when it is a great week for this habit.' : 'A week gets a tick when it is a great week for at least one habit. A dot means more than one habit that day.'} Tap a day to open it.</p>
    </section>
  )
}

export function Habits({ habits, index, today, onEdit }: Props & { onEdit: (h: Habit | 'new') => void }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const weeks = monthWeeks(month)
  return (
    <section className="page">
      <Stepper unit="month" label={monthName(month)} onStep={n => setMonth(addMonths(month, n))} />
      <div className="months">{habits.map(h => {
        const days = index.get(h.id)
        const now = monthStatus(h, month, days), before = monthStatus(h, addMonths(month, -1), days)
        // A week belongs to the month it starts in, the same rule the goals use.
        const own = weeks.filter(w => w[0].startsWith(month) && w[0] <= weekStart(today) && weekStatus(h, w[0]).goal)
        const great = own.filter(w => weekStatus(h, w[0], days).great).length
        const diff = Math.round((now.done - before.done) * 100) / 100
        const short = (m: string) => fmt(`${m}-01`, { month: 'long' })
        const stats: [string, string][] = [[short(addMonths(month, -1)), before.logged ? formatMonth(h, before.done) : 'No logs']]
        if (now.logged && before.logged) stats.push(['Difference', diff ? `${formatMonth(h, Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}` : 'Same'])
        if (own.length) stats.push(['Great weeks', `${great} of ${own.length}`])
        const share = now.goal ? Math.min(1, now.done / now.goal) : 0
        return (
          <article key={h.id} className="month glass" style={tint(h.color)}>
            <div className="card-title"><HabitIcon name={h.icon} /><h2>{h.name}</h2>
              <button className="icon-btn small" aria-label={`Edit ${h.name}`} onClick={() => onEdit(h)}><Pencil size={15} /></button></div>
            <div className="total"><p><b>{now.logged ? formatMonth(h, now.done) : h.limit ? 'No logs yet' : formatMonth(h, 0)}</b>
              <span>{h.limit ? (now.goal ? `daily average, limit ${formatValue(h, now.goal)}` : 'daily average') : now.goal ? `of ${formatMonth(h, now.goal)}` : `in ${short(month)}`}</span></p>
              {now.goal && <div className="bar" data-over={(h.limit && now.done > now.goal) || undefined}><i style={{ width: `${share * 100}%` }} /></div>}
              {now.reached && !h.limit && <small>Monthly goal reached</small>}</div>
            <div className="month-body"><div className="day-letters" aria-hidden>{DAY_LETTERS.map((d, i) => <span key={i}>{d}</span>)}</div>
              <Graph habit={h} weeks={weeks} days={days} month={month} today={today} />
              <dl>{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
          </article>)
      })}
        <button className="new-card" onClick={() => onEdit('new')}><Plus size={20} />New habit</button></div>
    </section>
  )
}
