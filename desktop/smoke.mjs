// Opens a built desktop app and checks that the five starter habits show. Usage: node desktop/smoke.mjs <path to the app>
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const app = spawn(process.argv[2], ['--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'baani-'))}`], { stdio: 'inherit' })
let count = 0
for (let i = 0; i < 40 && count !== 5; i++) {
  await new Promise(r => setTimeout(r, 1000))
  try {
    const page = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find(t => t.url.startsWith('baani://app/'))
    const ws = new WebSocket(page.webSocketDebuggerUrl)
    count = await new Promise((done, fail) => {
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: "document.querySelector('.show-habits[aria-expanded=false]')?.click(); new Promise(r => setTimeout(() => r(document.querySelectorAll('#habit-list:not([hidden]) .row').length), 300))", awaitPromise: true } }))
      ws.onmessage = m => {
        const { result } = JSON.parse(m.data)
        // The page can still be loading, which ends the question early. Then ask again.
        if (result?.result) done(result.result.value)
        else fail(new Error('Still loading'))
      }
      ws.onclose = fail
      ws.onerror = fail
    })
    ws.close()
  } catch { /* not open yet */ }
}
app.kill()
console.log(`Habits shown: ${count}`)
process.exit(count === 5 ? 0 : 1)
