import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarCheck, CalendarDays, Grid3x3, Home } from 'lucide-react'
import '@fontsource-variable/figtree/index.css'
import './style.css'
import { Habit, indexLogs } from './logic'
import { useData } from './store'
import { startCloud } from './cloud'
import { useToday } from './ui'
import { Today } from './Today'
import { CalendarView, Habits } from './Overview'
import { Content } from './Content'
import { HabitForm } from './HabitForm'

const TABS = [['home', 'Home', Home], ['calendar', 'Calendar', CalendarCheck], ['habits', 'Habits', Grid3x3], ['content', 'Content', CalendarDays]] as const

/** Android app only: from web engine 140 the page shows behind the phone's bars, so their icons must suit the look. */
const matchPhoneBars = (theme: string) => {
  const native = (window as { Capacitor?: { nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown> } }).Capacitor?.nativePromise
  if (native && Number(navigator.userAgent.match(/Chrome\/(\d+)/)?.[1]) >= 140) native('SystemBars', 'setStyle', { style: theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {})
}

function App() {
  const { habits, logs, posts, pageGoals, pages } = useData()
  const today = useToday()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('home')
  const [picked, setPicked] = useState<string | null>(null) // null follows today
  const [listOpen, setListOpen] = useState(false) // Home starts with the habits tucked away
  const [editing, setEditing] = useState<Habit | 'new' | null>(null)
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') ?? 'dark')
  const index = useMemo(() => indexLogs(logs), [logs])
  const setDate = (d: string) => setPicked(d === today ? null : d)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#dfe3fb')
    localStorage.setItem('theme', theme)
    matchPhoneBars(theme)
  }, [theme])
  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  const shared = { habits, index, today }
  return (
    <>
      <nav className="tabs glass" aria-label="Main">{TABS.map(([id, label, Icon]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon size={20} aria-hidden />{label}</button>)}</nav>
      <main>
        {tab === 'home' && <Today {...shared} logs={logs} date={picked ?? today} setDate={setDate} open={listOpen} setOpen={setListOpen} theme={theme} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} onNew={() => setEditing('new')} />}
        {tab === 'calendar' && <CalendarView {...shared} onPick={d => { setDate(d); setListOpen(true); setTab('home') }} />}
        {tab === 'habits' && <Habits {...shared} onEdit={setEditing} />}
        {tab === 'content' && <Content posts={posts} pageGoals={pageGoals} pages={pages} today={today} />}
      </main>
      {editing && <HabitForm habit={editing === 'new' ? undefined : editing} logCount={editing === 'new' ? 0 : logs.filter(l => l.habitId === editing.id).length} today={today} onClose={() => setEditing(null)} />}
    </>
  )
}

startCloud()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
