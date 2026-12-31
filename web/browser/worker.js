// Fresh worker, interpreter and capped WebAssembly memory for each request.
// No JavaScript references are exported to the interpreted Go package.
importScripts('./wasm_exec.js')
self.onmessage = async ({ data }) => {
  try {
    const go = new Go()
    self.questRequest = data.request
    const instance = await WebAssembly.instantiate(data.compiled, go.importObject)
    await go.run(instance)
    if (!self.questResponse) throw Error('Runner stopped')
    self.postMessage(JSON.parse(self.questResponse))
  } catch {
    self.postMessage({ ok: false, output: 'Program stopped. Check memory use and recursion.' })
  }
}
