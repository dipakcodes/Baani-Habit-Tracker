import { useState } from 'react'
import { Cloud, CloudAlert, CloudCheck, CloudOff, CloudUpload } from 'lucide-react'
import { answerKeep, cloudOn, signIn, signOut, useCloud } from './cloud'
import { useData } from './store'
import { Sheet } from './ui'

const TEXT = { loading: 'Getting ready', out: 'Not syncing', joining: 'Setting up this device', ask: 'One question first', syncing: 'Syncing', offline: 'Offline. New logs sync when you reconnect.', synced: 'Everything is synced' }

export function SyncButton() {
  const { status, email, error } = useCloud()
  const { logs, posts } = useData()
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(0) // a new key reopens the sheet if the question is dismissed unanswered
  if (!cloudOn) return null
  const Icon = error ? CloudAlert : status === 'synced' ? CloudCheck : status === 'offline' ? CloudOff : status === 'out' ? Cloud : CloudUpload
  const signedIn = ['syncing', 'offline', 'synced'].includes(status)
  return (
    <>
      <button className="icon-btn sync" aria-label={`Sync: ${error ?? TEXT[status]}`} onClick={() => setOpen(true)}><Icon size={18} /></button>
      {(open || status === 'ask') && <Sheet key={`${status === 'ask'}${shown}`} title={status === 'ask' ? 'Bring these entries?' : 'Sync'} onClose={() => { setOpen(false); setShown(n => n + 1) }}>
        <div className="form">
          {status === 'ask' ? <>
            <p>This device has {logs.length} habit {logs.length === 1 ? 'log' : 'logs'} and {posts.length} content {posts.length === 1 ? 'entry' : 'entries'} from before you signed in.</p>
            <button className="primary" onClick={() => answerKeep(true)}>Keep them</button>
            <button className="ghost" onClick={() => answerKeep(false)}>They were tests, start clean</button>
          </> : <>
            <p>{status === 'out' ? 'Sign in with the same Google account on your Mac and phone to see the same logs on both.' : TEXT[status]}</p>
            {signedIn && <p className="hint">Signed in as {email}</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {status === 'out' && <button className="primary" onClick={signIn}>Sign in with Google</button>}
            {signedIn && <button className="ghost" onClick={signOut}>Sign out on this device</button>}
          </>}
        </div>
      </Sheet>}
    </>
  )
}
