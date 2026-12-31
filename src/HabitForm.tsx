import { FormEvent, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { addMonths, Goal, Habit, HabitType, parseAmount } from './logic'
import { deleteHabit, newId, saveHabit } from './store'
import { COLORS, HabitIcon, ICONS, monthName, Sheet, tint } from './ui'

const TYPES: [HabitType, string, string][] = [
  ['tick', 'Tick', 'Done or not done'], ['number', 'Number', 'Steps, pages, glasses'], ['calories', 'Calories', 'Energy in kcal'],
  ['time', 'Time', 'Hours and minutes'], ['distance', 'Distance', 'Kilometres per run'],
]
interface Row { from: string; month: string; weekly: string; daily: string }

export function HabitForm({ habit, logCount, today, onClose }: { habit?: Habit; logCount: number; today: string; onClose: () => void }) {
  const month = today.slice(0, 7)
  const [name, setName] = useState(habit?.name ?? '')
  const [type, setType] = useState<HabitType>(habit?.type ?? 'tick')
  const [unit, setUnit] = useState(habit?.unit ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? 'study')
  const [color, setColor] = useState(habit?.color ?? COLORS[5])
  const [limit, setLimit] = useState(!!habit?.limit)
  // Time goals are typed in hours and stored in minutes.
  const scale = type === 'time' ? 60 : 1
  const show = (n?: number) => (n === undefined ? '' : String(Math.round((n / (habit?.type === 'time' ? 60 : 1)) * 100) / 100))
  const [rows, setRows] = useState<Row[]>(() => [...(habit?.goals ?? [])].sort((a, b) => a.from.localeCompare(b.from))
    .map(g => ({ from: g.from, month: show(g.month), weekly: String(g.weeklyTotal ?? g.weekly ?? ''), daily: show(g.daily) })))
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  const word = type === 'time' ? 'hours' : type === 'distance' ? 'km' : type === 'calories' ? 'kcal' : unit || 'amount'
  const canLimit = type !== 'tick' && type !== 'distance'
  const capped = canLimit && limit
  const edit = (i: number, patch: Partial<Row>) => setRows(prev => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const addRow = () => {
    const last = rows.at(-1)
    setRows([...rows, last ? { ...last, from: addMonths(last.from < month ? month : last.from, last.from < month ? 0 : 1) }
      : { from: month, month: '', weekly: '', daily: '' }])
  }
  const options = (from: string) => {
    const list = Array.from({ length: 25 }, (_, i) => addMonths(month, i - 12))
    return list.includes(from) ? list : [from, ...list].sort()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Give the habit a name.')
    const goals: Goal[] = []
    for (const r of rows) {
      const read = (t: string) => (t.trim() ? parseAmount(t, type === 'time' || type === 'distance') || NaN : undefined)
      const perMonth = capped ? undefined : read(r.month), weekly = read(r.weekly), daily = type === 'tick' ? undefined : read(r.daily)
      if ([perMonth, weekly, daily].some(Number.isNaN)) return setError('Goals must be numbers above zero, or left empty.')
      if (type !== 'distance' && weekly && (weekly > 7 || weekly % 1)) return setError('Days for a great week must be a whole number from 1 to 7.')
      if (type === 'tick' && perMonth && (perMonth > 31 || perMonth % 1)) return setError('Days a month must be a whole number from 1 to 31.')
      if (capped && !daily) return setError('A limit needs a daily amount to stay under.')
      if (!perMonth && !weekly && !daily) return setError(`Fill in a goal for ${monthName(r.from)}, or remove it.`)
      goals.push({ from: r.from, ...(perMonth ? { month: Math.round(perMonth * scale * 100) / 100 } : {}), ...(weekly ? (type === 'distance' ? { weeklyTotal: weekly } : { weekly }) : {}), ...(daily ? { daily: Math.round(daily * scale * 100) / 100 } : {}) })
    }
    if (capped && !goals.length) return setError('Add a goal with the daily amount to stay under.')
    if (new Set(goals.map(g => g.from)).size < goals.length) return setError('Two goals start in the same month. Change or remove one.')
    saveHabit({
      id: habit?.id ?? newId(), createdAt: habit?.createdAt ?? Date.now(), ...(habit?.order ? { order: habit.order } : {}), name: name.trim(), type, icon, color, goals,
      ...(type === 'number' && unit.trim() ? { unit: unit.trim() } : {}), ...(canLimit && limit ? { limit: true } : {}),
    })
    onClose()
  }

  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose} color={color}>
      <form onSubmit={submit} className="form" noValidate>
        <label>Name<input value={name} onChange={e => setName(e.target.value)} placeholder="Study" maxLength={40} data-focus={!habit || undefined} /></label>

        {habit ? <p className="hint">Type: {TYPES.find(t => t[0] === type)![1].toLowerCase()}. This stays fixed so your old logs keep their meaning.</p> : (
          <fieldset><legend>What will you log?</legend>
            <div className="types">{TYPES.map(([t, label, hint]) => (
              <label key={t} className="type"><input type="radio" name="type" checked={type === t} onChange={() => { setType(t); setRows([]); setLimit(false) }} />
                <b>{label}</b><small>{hint}</small></label>))}</div>
          </fieldset>)}
        {type === 'number' && <label>Unit<input value={unit} onChange={e => setUnit(e.target.value)} placeholder="steps" maxLength={16} /></label>}

        <fieldset><legend>Icon</legend><div className="picks">{Object.keys(ICONS).map(k => (
          <button type="button" key={k} className="pick" aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)}><HabitIcon name={k} /></button>))}</div></fieldset>
        <fieldset><legend>Colour</legend><div className="picks">{COLORS.map((c, i) => (
          <button type="button" key={c} className="swatch" style={tint(c)} aria-label={`Colour ${i + 1}`} aria-pressed={color === c} onClick={() => setColor(c)} />))}</div></fieldset>

        <fieldset><legend>Goals</legend>
          {canLimit && <label className="check"><input type="checkbox" checked={limit} onChange={e => setLimit(e.target.checked)} />Staying under a daily amount is the win</label>}
          {rows.map((r, i) => (
            <div className="goal" key={i}>
              <label className="full">From<select value={r.from} onChange={e => edit(i, { from: e.target.value })}>{options(r.from).map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
              {!capped && <label>{type === 'tick' ? 'Days a month' : `${word} a month`}<input inputMode="decimal" value={r.month} placeholder="none" onChange={e => edit(i, { month: e.target.value })} /></label>}
              {capped && <label>Max {word} a day<input inputMode="decimal" value={r.daily} onChange={e => edit(i, { daily: e.target.value })} /></label>}
              <label>{type === 'distance' ? 'km for a great week' : 'Days for a great week'}<input inputMode="decimal" value={r.weekly} placeholder="none" onChange={e => edit(i, { weekly: e.target.value })} /></label>
              {!capped && type !== 'tick' && <label className="full">Least {word} for a day to count<input inputMode="decimal" value={r.daily} placeholder="any amount" onChange={e => edit(i, { daily: e.target.value })} /></label>}
              <button type="button" className="icon-btn" aria-label={`Remove goal from ${monthName(r.from)}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={16} /></button>
            </div>))}
          <button type="button" className="ghost" onClick={addRow}><Plus size={16} />{rows.length ? 'Change goal from a later month' : 'Add a goal'}</button>
          {rows.length > 0 && <p className="hint">A goal carries on every month until you change it. Past months keep the goal they had.</p>}
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">{habit ? 'Save changes' : 'Create habit'}</button>
        {habit && (confirming
          ? <div className="confirm"><p>Delete {habit.name}{logCount ? ` and its ${logCount} ${logCount === 1 ? 'log' : 'logs'}` : ''}? This can't be undone.</p>
              <button type="button" className="ghost" onClick={() => setConfirming(false)}>Keep habit</button>
              <button type="button" className="danger" onClick={() => { deleteHabit(habit.id); onClose() }}>Delete habit</button></div>
          : <button type="button" className="danger quiet" onClick={() => setConfirming(true)}><Trash2 size={16} />Delete habit</button>)}
      </form>
    </Sheet>
  )
}
