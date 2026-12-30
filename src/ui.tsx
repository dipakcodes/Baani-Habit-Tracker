import { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react'
import { Bike, BookOpen, Brain, ChevronLeft, ChevronRight, Code, Droplet, Dumbbell, Flame, Footprints, HeartPulse, Languages, Moon, Music, PersonRunning, Salad, Smartphone, Timer, X } from 'lucide-react'
import { DayTotals, formatValue, Habit, level, toDate, toKey } from './logic'

export const ICONS = {
  run: PersonRunning, gym: Dumbbell, steps: Footprints, language: Languages, phone: Smartphone, study: BookOpen,
  food: Salad, water: Droplet, sleep: Moon, bike: Bike, mind: Brain, code: Code, music: Music, health: HeartPulse, timer: Timer, flame: Flame,
}
export const COLORS = ['#ff8a5c', '#a78bff', '#5aa9ff', '#3fd6bd', '#ff7eb0', '#f5c24c', '#7ed957', '#e07bff']
export const HabitIcon = ({ name, size = 18 }: { name: string; size?: number }) => {
  const I = ICONS[name as keyof typeof ICONS] ?? Flame
  return <I size={size} aria-hidden />
}
export const tint = (color: string) => ({ '--c': color }) as CSSProperties
export const fmt = (key: string, o: Intl.DateTimeFormatOptions) => toDate(key).toLocaleDateString('en-GB', o)
export const monthName = (m: string) => fmt(`${m}-01`, { month: 'long', year: 'numeric' })
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Today's date, refreshed when the app is reopened or midnight passes. */
export const useToday = () => {
  const [today, set] = useState(() => toKey(new Date()))
  useEffect(() => {
    const check = () => set(toKey(new Date()))
    const t = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check) }
  }, [])
  return today
}

export function Sheet({ title, onClose, children, color }: { title: string; onClose: () => void; children: ReactNode; color?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    const field = ref.current?.querySelector<HTMLInputElement>('[data-focus]')
    field?.focus()
    field?.select()
  }, [])
  return (
    <dialog ref={ref} className="sheet" style={color ? tint(color) : undefined} aria-label={title} onClose={onClose}
      onMouseDown={e => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}><X size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export const Stepper = ({ label, onStep, unit }: { label: ReactNode; onStep: (n: number) => void; unit: string }) => (
  <div className="stepper">
    <button className="icon-btn" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)}><ChevronLeft size={20} /></button>
    <h1 aria-live="polite">{label}</h1>
    <button className="icon-btn" aria-label={`Next ${unit}`} onClick={() => onStep(1)}><ChevronRight size={20} /></button>
  </div>
)

/** Weeks as columns, Monday to Sunday as rows, like a GitHub graph. */
export function Graph({ habit, weeks, days, month, today }: { habit: Habit; weeks: string[][]; days?: DayTotals; month?: string; today: string }) {
  const max = Math.max(0, ...(days?.values() ?? []))
  const shown = weeks.flat().filter(d => !month || d.startsWith(month))
  const logged = shown.filter(d => days?.has(d)).length
  return (
    <div className="graph" role="img" aria-label={`${habit.name}: ${logged} of ${shown.length} days logged`} style={{ gridTemplateColumns: `repeat(${weeks.length}, 1fr)` }}>
      {weeks.flat().map(d => {
        const v = days?.get(d)
        const out = month && !d.startsWith(month)
        return <i key={d} data-level={level(habit, d, v, max)} data-out={out || undefined} data-today={d === today || undefined}
          title={out ? undefined : `${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${v === undefined ? 'not logged' : formatValue(habit, v)}`} />
      })}
    </div>
  )
}

/** The dotted ring: it fills as the day's habits are logged. */
export function Ring({ done, total, children }: { done: number; total: number; children: ReactNode }) {
  const spokes = 64
  const lit = total ? Math.round((done / total) * spokes) : 0
  return (
    <div className="ring">
      <svg viewBox="-50 -50 100 100" role="img" aria-label={`${done} of ${total} habits logged`}>
        {Array.from({ length: spokes }, (_, i) => [0, 1, 2].map(r => {
          const a = ((i + r * 0.5) / spokes) * Math.PI * 2 - Math.PI / 2
          const rad = 47 - r * 4.2
          return <circle key={`${i}-${r}`} cx={Math.cos(a) * rad} cy={Math.sin(a) * rad} r={1.1 - r * 0.24}
            className={i < lit ? 'lit' : ''} style={{ transitionDelay: `${i * 6}ms` }} />
        }))}
      </svg>
      {children}
    </div>
  )
}
