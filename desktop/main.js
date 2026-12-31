import { app, BrowserWindow, net, protocol, session, shell } from 'electron'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The app is served from its own address, baani://app, so the saved logs keep one fixed home.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist-app')
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
protocol.registerSchemesAsPrivileged([{ scheme: 'baani', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

const open = () => {
  const win = new BrowserWindow({ width: 1100, height: 860, minWidth: 360, minHeight: 560, title: 'Baani', backgroundColor: '#000000', autoHideMenuBar: true, webPreferences: { sandbox: true } })
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('baani://app/')) e.preventDefault() })
  win.loadURL('baani://app/index.html')
}

// A second copy running at once could overwrite the first one's logs.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { const [win] = BrowserWindow.getAllWindows(); if (win) { if (win.isMinimized()) win.restore(); win.focus() } else open() })
  app.whenReady().then(() => {
    protocol.handle('baani', async req => {
      const file = path.join(root, decodeURIComponent(new URL(req.url).pathname))
      if (!file.startsWith(root + path.sep)) return new Response('Not found', { status: 404 })
      const res = await net.fetch(pathToFileURL(file).href).catch(() => new Response('Not found', { status: 404 }))
      const headers = new Headers(res.headers)
      headers.set('Content-Security-Policy', CSP)
      return new Response(res.body, { status: res.status, headers })
    })
    session.defaultSession.setPermissionRequestHandler((_, __, done) => done(false))
    open()
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
