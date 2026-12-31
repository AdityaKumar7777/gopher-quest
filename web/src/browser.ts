type Level = { id: string; xp: number; starter: string }
type Saved = Record<string, { code: string; done: boolean }>
const key = 'gopher-quest.world1.v1'
let levels: Level[]
let compiled: Promise<WebAssembly.Module> | undefined
function loadRunner() {
  if (!compiled)
    compiled = fetch('./go.bin')
      .then(async (res) => {
        if (!res.ok || !res.body) throw Error('Runner download failed')
        const bytes = await new Response(
          res.body.pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
        return WebAssembly.compile(bytes)
      })
      .catch(() => {
        compiled = undefined
        throw Error(
          'Could not load the Go runner. Check your connection and use a current browser.',
        )
      })
  return compiled
}
async function execute(id: string, mode: string, code: string) {
  const module = await loadRunner()
  return new Promise<{ ok: boolean; output: string }>((resolve, reject) => {
    const worker = new Worker('./worker.js')
    const timeout = setTimeout(() => {
      worker.terminate()
      resolve({ ok: false, output: 'Time limit reached. Check that every loop can finish.' })
    }, 5000)
    function stop() {
      clearTimeout(timeout)
      worker.terminate()
    }
    worker.onerror = () => {
      stop()
      reject(Error('The browser could not start the sandbox. Reload and try again.'))
    }
    worker.onmessage = (event) => {
      stop()
      resolve(event.data)
    }
    worker.postMessage({ compiled: module, request: { id, mode, code } })
  })
}
function read(): Saved {
  return JSON.parse(localStorage.getItem(key) ?? '{}')
}
export async function browserApi(path: string, code?: string) {
  const saved = read()
  if (path === 'game') {
    const response = await fetch('./levels.json')
    if (!response.ok) throw Error('Could not load World 1.')
    levels = await response.json()
    void loadRunner().catch(() => {})
    return { levels, saved }
  }
  const [, id, mode] = path.split('/')
  const index = levels.findIndex((level) => level.id === id)
  if (index < 0 || (index > 0 && !saved[levels[index - 1].id]?.done))
    throw Error('Finish the previous level first.')
  if (code === undefined || new TextEncoder().encode(code).length > 32768)
    throw Error('Use a Go file under 32 KiB.')
  saved[id] = { code, done: saved[id]?.done ?? false }
  localStorage.setItem(key, JSON.stringify(saved))
  if (mode === 'save') return
  const result = await execute(id, mode, code)
  let xp = 0
  if (mode === 'test' && result.ok) {
    const current = read()
    if (!current[id].done) {
      current[id].done = true
      xp = levels[index].xp
      localStorage.setItem(key, JSON.stringify(current))
    }
  }
  return { ...result, xp }
}
