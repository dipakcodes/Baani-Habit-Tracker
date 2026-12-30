import { useSyncExternalStore } from 'react'
import type { Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import { ACCOUNT, backUpLocal, connect, forgetAccount, getData, receive } from './store'
import { Change, Col, COLS, Data, firstUpload } from './sync'

const env = import.meta.env
const config = { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID }
export const cloudOn = !!(config.apiKey && config.projectId)

/** ask: this device has entries of its own, and the user decides whether to bring them. */
type State = { status: 'loading' | 'out' | 'joining' | 'ask' | 'syncing' | 'offline' | 'synced'; email?: string; error?: string }
let state: State = { status: 'loading' }
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach(l => l()) }
export const useCloud = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => state)

let auth: Auth, db: Firestore
let fire: typeof import('firebase/firestore'), authLib: typeof import('firebase/auth')
let stops: (() => void)[] = []
let answer: ((keep: boolean) => void) | null = null
export const answerKeep = (keep: boolean) => answer?.(keep)

const message = (e: unknown) => {
  const code = (e as { code?: string }).code ?? ''
  if (code.includes('popup-closed') || code.includes('cancelled-popup')) return undefined
  if (code.includes('popup-blocked')) return 'The sign-in window was blocked. Allow pop-ups for this app and try again.'
  if (code.includes('unavailable') || code.includes('network')) return 'You need an internet connection to sign in the first time.'
  if (code.includes('unauthorized-domain')) return 'This address is not on the list of allowed domains in Firebase.'
  if (code.includes('permission-denied') || code.includes('admin-restricted')) return 'This Google account is not allowed to use this app.'
  if (code.includes('resource-exhausted')) return 'The free daily limit is used up. Syncing continues tomorrow, and new logs are kept on this device.'
  return `Syncing hit a problem (${code || String(e)}). Your logs are safe on this device.`
}

const write = async (uid: string, changes: Change[]) => {
  for (let i = 0; i < changes.length; i += 450) {
    const batch = fire.writeBatch(db)
    for (const c of changes.slice(i, i + 450)) {
      const ref = fire.doc(db, 'users', uid, c.col, c.id)
      if (c.value) batch.set(ref, c.value); else batch.delete(ref)
    }
    await batch.commit()
  }
}

/** First sign-in on this device: decide what goes up before anything comes down. */
const join = async (uid: string) => {
  set({ status: 'joining' })
  const account = fire.doc(db, 'users', uid)
  let cloud: Data | null = null
  if ((await fire.getDocFromServer(account)).exists()) {
    const lists = await Promise.all(COLS.map(c => fire.getDocsFromServer(fire.collection(db, 'users', uid, c))))
    cloud = Object.fromEntries(COLS.map((c, i) => [c, lists[i].docs.map(d => d.data())])) as unknown as Data
  }
  const local = getData()
  let keep = true
  if (local.logs.length || local.posts.length) {
    set({ status: 'ask' })
    keep = await new Promise<boolean>(resolve => { answer = resolve })
    set({ status: 'joining' })
    backUpLocal()
  } else if (cloud) keep = false
  await write(uid, firstUpload(getData(), cloud, keep))
  if (!cloud) await fire.setDoc(account, { createdAt: Date.now() })
  if (!keep) { receive('logs', []); receive('posts', []) }
  localStorage.setItem(ACCOUNT, uid)
}

const listen = (uid: string) => {
  connect(changes => { write(uid, changes).catch(e => set({ error: message(e) })) })
  const live = new Map<Col, 'syncing' | 'offline' | 'synced'>()
  stops = COLS.map(col => {
    let first = true
    return fire.onSnapshot(fire.collection(db, 'users', uid, col), { includeMetadataChanges: true }, snap => {
      const { fromCache, hasPendingWrites } = snap.metadata
      // An empty cache only means nothing has loaded yet, so it must not clear the screen.
      if (!(fromCache && snap.empty) && (first || snap.docChanges().length)) { receive(col, snap.docs.map(d => d.data())); first = false }
      live.set(col, fromCache ? (navigator.onLine ? 'syncing' : 'offline') : hasPendingWrites ? 'syncing' : 'synced')
      const all = COLS.map(c => live.get(c) ?? 'syncing')
      const status = all.includes('offline') ? 'offline' : all.includes('syncing') ? 'syncing' : 'synced'
      set({ status, ...(status === 'synced' ? { error: undefined } : {}) })
    }, e => set({ error: message(e) }))
  })
}
const stop = () => { stops.forEach(s => s()); stops = []; connect(null) }

export const startCloud = async () => {
  if (!cloudOn) return
  try {
    const [app, a, f] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
    authLib = a; fire = f
    const instance = app.initializeApp(config)
    auth = a.getAuth(instance)
    db = f.initializeFirestore(instance, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }), ignoreUndefinedProperties: true })
    a.onAuthStateChanged(auth, async user => {
      stop()
      if (!user) return set({ status: 'out', email: undefined })
      set({ email: user.email ?? 'your Google account', status: 'syncing', error: undefined })
      try {
        if (localStorage.getItem(ACCOUNT) !== user.uid) await join(user.uid)
        listen(user.uid)
      } catch (e) {
        await a.signOut(auth)
        set({ status: 'out', error: message(e) })
      }
    })
  } catch (e) { set({ status: 'out', error: message(e) }) }
}

export const signIn = async () => {
  set({ error: undefined })
  try { await authLib.signInWithPopup(auth, new authLib.GoogleAuthProvider()) } catch (e) { set({ error: message(e) }) }
}
/** Leaves only when everything has reached the account, because this device's copy is cleared. */
export const signOut = async () => {
  set({ error: undefined })
  const sent = await Promise.race([fire.waitForPendingWrites(db).then(() => true), new Promise<boolean>(r => setTimeout(() => r(false), 5000))])
  if (!sent) return set({ error: 'Some logs have not synced yet. Connect to the internet, then sign out.' })
  stop()
  await authLib.signOut(auth)
  await fire.terminate(db)
  await fire.clearIndexedDbPersistence(db).catch(() => {}) // fails only while another tab is open
  forgetAccount()
  location.reload()
}
