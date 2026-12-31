import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import '../dist-browser/wasm_exec.js'
const mod = await WebAssembly.compile(gunzipSync(readFileSync('dist-browser/go.bin')))
const levels = JSON.parse(readFileSync('dist-browser/levels.json'))
async function check(id, code, mode = 'test') {
  const go = new Go()
  globalThis.questRequest = { id, code, mode }
  globalThis.questResponse = undefined
  await go.run(await WebAssembly.instantiate(mod, go.importObject))
  return JSON.parse(globalThis.questResponse)
}
for (const l of levels) {
  const code = readFileSync('../levels/' + l.id + '/solution.go.txt', 'utf8')
  const reference = await check(l.id, code)
  const starter = await check(l.id, l.starter)
  const run = await check(l.id, code, 'run')
  console.log(l.id, reference, starter, run)
  assert.equal(reference.ok, true)
  assert.equal(starter.ok, false)
  assert.ok(starter.total > 0 && starter.output.includes('want'))
  assert.ok(run.ok && run.output.trim())
}
const first = levels[0].id
assert.match((await check(first, 'package main\nfunc main(){unknown()}')).output, /undefined/)
assert.match(
  (await check(first, 'package main\nimport "syscall/js"\nfunc main(){js.Global()}')).output,
  /supports only/,
)
