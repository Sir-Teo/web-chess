/**
 * The Full network, taken out of the published Full engine.
 *
 * Both Full engines carry the same 98 MB network inside a 99 MB file, and the
 * package has no copy of the network by itself. Our own Full builds
 * (`scripts/engine`) carry none: they are handed this one, so it is downloaded
 * and stored once however many of them are used.
 *
 * The compiler leaves runs of zeros out of a WebAssembly file, which splits
 * the network into thousands of pieces, each with the address it belongs at.
 * They are put back where `address` says the network starts. Whoever asks
 * holds the result to the network's SHA-256.
 *
 * Self-contained on purpose: the engine worker's bootstrap carries this
 * function's own source text (`stockfishWorker.ts`).
 */
export function networkFromWasm(wasm: Uint8Array, address: number, size: number): ArrayBuffer {
  const network = new Uint8Array(size)
  let at = 8
  const number = () => {
    let value = 0
    let scale = 1
    for (;;) {
      if (at >= wasm.length) throw new Error('The engine file is damaged.')
      const byte = wasm[at++]!
      value += (byte & 127) * scale
      if (byte < 128) return value
      scale *= 128
    }
  }
  while (at < wasm.length) {
    const section = wasm[at++]
    const end = number() + at
    // The data section.
    if (section === 11) {
      for (let left = number(); left > 0; left -= 1) {
        // Memory 0 at a constant address: flags 0, i32.const, the address, end.
        if (wasm[at++] !== 0 || wasm[at++] !== 0x41) throw new Error('The engine file is not one this app can read.')
        const to = number()
        if (wasm[at++] !== 0x0b) throw new Error('The engine file is not one this app can read.')
        const length = number()
        const skip = Math.max(0, address - to)
        const stop = Math.min(length, address + size - to)
        if (skip < stop) network.set(wasm.subarray(at + skip, at + stop), to + skip - address)
        at += length
      }
      return network.buffer
    }
    at = end
  }
  throw new Error('The engine file is not one this app can read.')
}
