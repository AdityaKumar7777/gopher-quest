import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const out = 'dist-browser/'
function go(...args) {
  return execFileSync('go', args, {
    cwd: '..',
    env: { ...process.env, GOOS: 'js', GOARCH: 'wasm' },
    encoding: 'utf8',
  }).trim()
}
// Go's WebAssembly linker emits one defined memory. Give it a hard 128 MiB
// ceiling (2048 pages). Reject other layouts instead of shipping without a cap.
function capMemory(bin) {
  let pos = 8
  function read() {
    let v = 0,
      b,
      n = 0
    do {
      b = bin[pos++]
      v |= (b & 127) << n
      n += 7
    } while (b & 128)
    return v
  }
  while (pos < bin.length) {
    const section = pos
    const id = bin[pos++],
      length = read(),
      end = pos + length
    if (id === 5) {
      if (read() !== 1 || read() !== 0) break
      const start = pos
      if (read() > 2048 || pos !== end) break
      const data = Buffer.concat([
        Buffer.from([1, 1]),
        bin.subarray(start, end),
        Buffer.from([128, 16]),
      ])
      const capped = Buffer.concat([
        bin.subarray(0, section),
        Buffer.from([5, data.length]),
        data,
        bin.subarray(end),
      ])
      if (!WebAssembly.validate(capped)) break
      return capped
    }
    pos = end
  }
  throw Error('Unsupported WebAssembly memory layout')
}
const tmp = mkdtempSync(join(tmpdir(), 'quest-'))
try {
  const wasm = join(tmp, 'go.wasm')
  go('build', '-trimpath', '-ldflags=-s -w', '-o', wasm, 'browser_wasm.go')
  writeFileSync(out + 'go.bin', gzipSync(capMemory(readFileSync(wasm)), { level: 9 }))
} finally {
  rmSync(tmp, { recursive: true })
}
const root = go('env', 'GOROOT')
copyFileSync(root + '/lib/wasm/wasm_exec.js', out + 'wasm_exec.js')
copyFileSync(root + '/LICENSE', out + 'go-license.txt')
copyFileSync(
  go('list', '-m', '-f', '{{.Dir}}', 'github.com/traefik/yaegi') + '/LICENSE',
  out + 'yaegi-license.txt',
)
copyFileSync('browser/worker.js', out + 'worker.js')
const levels = readdirSync('../levels', { withFileTypes: true })
  .filter((f) => f.isDirectory())
  .map((f) => f.name)
  .sort()
  .map((id) => {
    const level = JSON.parse(readFileSync('../levels/' + id + '/level.json', 'utf8'))
    if (level.race) throw Error('Race detection requires Docker')
    return { ...level, id }
  })
writeFileSync(out + 'levels.json', JSON.stringify(levels))
