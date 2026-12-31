import { FormEvent, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Moon, Plus, Sun, Trophy, X } from 'lucide-react'
import { addDays, DayTotals, formatMonth, formatValue, Habit, isHit, Log, monthStatus, parseAmount, unitOf, weekStatus } from './logic'
import { addRun, clearDay, deleteLog, moveHabit, setLog } from './store'
import { Reorder } from './Reorder'
import { SyncButton } from './SyncButton'
import { fmt, HabitIcon, Ring, Sheet, tint } from './ui'

interface Props {
  habits: Habit[]; logs: Log[]; index: Map<string, DayTotals>; date: string; today: string; theme: string
  open: boolean; setOpen: (open: boolean) => void; setDate: (d: string) => void; onTheme: () => void; onNew: () => void
}

/** Home is only for logging. Graphs and editing live in the Habits tab. */
export function Today({ habits, logs, index, date, today, theme, open, setOpen, setDate, onTheme, onNew }: Props) {
  const [logging, setLogging] = useState<Habit | null>(null)
  const done = habits.filter(h => index.get(h.id)?.has(date)).length
  const label = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : date === addDays(today, 1) ? 'Tomorrow' : fmt(date, { weekday: 'long' })
  return (
    <section className="home">
      <SyncButton />
      <button className="icon-btn theme" onClick={onTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} look`}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
      <header className="day">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={20} /></button>
        <Ring done={done} total={habits.length}>
          <h1 aria-live="polite">{label}<small>{fmt(date, { day: 'numeric', month: 'long' })}</small></h1>
          {date !== today && <button className="back" onClick={() => setDate(today)}>Back to today</button>}
        </Ring>
        <button className="icon-btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={20} /></button>
      </header>
      {habits.length > 0 && <button className="show-habits" aria-expanded={open} aria-controls="habit-list" aria-label={`Baani, ${done} of ${habits.length} habits done`} onClick={() => setOpen(!open)}>
        Baani<small>{done} of {habits.length}</small><ChevronDown size={22} aria-hidden /></button>}
      <div id="habit-list" hidden={!open && habits.length > 0}><Reorder onMove={moveHabit}>
        {habits.map(h => <Row key={h.id} habit={h} days={index.get(h.id)} date={date} onLog={() => setLogging(h)} />)}
        {!habits.length && <button className="primary" onClick={onNew}><Plus size={18} />Create your first habit</button>}
      </Reorder></div>
      {logging && <LogSheet habit={logging} date={date} today={today} days={index.get(logging.id)} logs={logs.filter(l => l.habitId === logging.id && l.date === date)} onClose={() => setLogging(null)} />}
    </section>
  )
}

function Row({ habit, days, date, onLog }: { habit: Habit; days?: DayTotals; date: string; onLog: () => void }) {
  const value = days?.get(date)
  const logged = value !== undefined
  const tick = habit.type === 'tick'
  const over = habit.limit && logged && !isHit(habit, date, value)
  const { great } = weekStatus(habit, date, days)
  const { goal, done, logged: count } = monthStatus(habit, date.slice(0, 7), days)
  const amount = formatMonth(habit, done)
  const progress = habit.limit ? (count ? `Averaging ${amount}${goal ? `, limit ${formatValue(habit, goal)}` : ''}` : goal ? `Under ${formatValue(habit, goal)} a day` : 'Nothing this month')
    : goal ? `${habit.type === 'time' ? amount : done.toLocaleString('en-US')} of ${formatMonth(habit, goal)}` : `${amount} this month`
  return (
    <button className="row glass" data-id={habit.id} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" style={tint(habit.color)} data-logged={logged || undefined} aria-pressed={tick ? logged : undefined}
      onClick={() => (tick ? setLog(habit.id, date, logged ? null : 1) : onLog())}>
      <span className="row-icon"><HabitIcon name={habit.icon} size={22} /></span>
      <span className="row-text"><b>{habit.name}</b>
        <span className="row-line"><small>{progress}</small>{great && <small className="great"><Trophy size={13} aria-hidden />Great week</small>}</span></span>
      {logged && !tick && <span className="row-value">{formatValue(habit, value)}{over && <small>over limit</small>}</span>}
      <span className="row-mark" aria-hidden>{!logged ? !tick && <Plus size={18} /> : habit.type === 'distance' ? <Plus size={18} /> : over ? null : <Check size={18} strokeWidth={3} />}</span>
    </button>
  )
}

function LogSheet({ habit, date, today, days, logs, onClose }: { habit: Habit; date: string; today: string; days?: DayTotals; logs: Log[]; onClose: () => void }) {
  const runs = habit.type === 'distance', time = habit.type === 'time'
  const current = runs ? undefined : logs[0]?.value
  const [text, setText] = useState(current === undefined ? '' : String(current))
  const [hours, setHours] = useState(current === undefined ? '' : String(Math.floor(current / 60)))
  const [mins, setMins] = useState(current === undefined ? '' : String(current % 60))
  const [error, setError] = useState('')
  const before = days?.get(addDays(date, -1))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (time) {
      const h = parseAmount(hours || '0'), m = parseAmount(mins || '0')
      if (!hours.trim() && !mins.trim()) return setError('Enter hours, minutes or both.')
      if (h === null || m === null || h % 1 || m % 1 || m > 59) return setError('Use whole hours, and minutes from 0 to 59.')
      if (h * 60 + m > 1440) return setError('A day has 24 hours at most.')
      setLog(habit.id, date, h * 60 + m)
    } else {
      const v = parseAmount(text, runs)
      if (v === null) return setError('Enter a number.')
      if (runs && !v) return setError('A run needs a distance above zero.')
      if (runs) addRun(habit.id, date, v)
      else setLog(habit.id, date, v)
    }
    onClose()
  }
  return (
    <Sheet title={habit.name} onClose={onClose} color={habit.color}>
      <form className="form" onSubmit={submit} noValidate>
        <p className="hint">{date === today ? 'Today, ' : ''}{fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {runs && logs.length > 0 && <ul className="runs">{logs.map((l, i) => <li key={l.id}><span>Run {i + 1}</span><b>{formatValue(habit, l.value)}</b>
          <button type="button" className="icon-btn small" aria-label={`Remove run ${i + 1}`} onClick={() => deleteLog(l.id)}><X size={14} /></button></li>)}</ul>}
        {time ? (
          <div className="big-input"><label><input aria-label="Hours" inputMode="numeric" placeholder="0" value={hours} onChange={e => setHours(e.target.value)} data-focus maxLength={2} />h</label>
            <label><input aria-label="Minutes" inputMode="numeric" placeholder="00" value={mins} onChange={e => setMins(e.target.value)} maxLength={2} />m</label></div>
        ) : (
          <div className="big-input"><label><input aria-label={unitOf(habit) || 'Amount'} className="wide" inputMode="decimal" placeholder="0" value={text} onChange={e => setText(e.target.value)} data-focus maxLength={9} />{unitOf(habit)}</label></div>)}
        {!runs && before !== undefined && <p className="hint center">The day before: {formatValue(habit, before)}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">{runs ? 'Add run' : 'Save'}</button>
        {logs.length > 0 && <button type="button" className="danger quiet" onClick={() => { clearDay(habit.id, date); onClose() }}>Clear this log</button>}
      </form>
    </Sheet>
  )
}
