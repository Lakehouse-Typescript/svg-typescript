import { readFileSync } from "node:fs"
import { isArrayBuffer, isUint8Array } from "node:util/types"
import { Typeface } from "skia-typescript"

/** XML text, UTF-8 bytes, or UTF-16 bytes with a byte-order mark. */
export type SVGSource = string | Uint8Array | ArrayBuffer

export function markup(source: SVGSource) {
  if (typeof source === "string") return source
  const bytes = isArrayBuffer(source) ? new Uint8Array(source) : source
  if (!isUint8Array(bytes)) throw new TypeError("Expected SVG text, Uint8Array or ArrayBuffer")
  const bom = (bytes[0] << 8) | bytes[1]
  const encoding = bom === 0xfeff ? "utf-16be" : bom === 0xfffe ? "utf-16le" : "utf-8"
  // Bound input before allocating the decoded string. Skia applies the exact
  // character limit after decoding, including for multibyte text.
  const limit = 8 * 1024 * 1024
  if (bytes.byteLength > (encoding === "utf-8" ? 3 * limit + 3 : 2 * limit + 2))
    throw new RangeError("SVG markup exceeds 8 Mi characters")
  return new TextDecoder(encoding, { fatal: true }).decode(bytes)
}

let fallbackFace: Typeface | undefined

const faces = new WeakMap<Uint8Array, { bytes: Buffer; face: Typeface }>()

export function typeface(data?: Uint8Array) {
  if (data) {
    const cached = faces.get(data)
    if (cached?.bytes.equals(data)) return cached.face
    // A caller can refill the same buffer between preview and print.
    const bytes = Buffer.from(data)
    const face = Typeface.fromData(bytes)
    faces.set(data, { bytes, face })
    return face
  }
  return (fallbackFace ??= Typeface.fromData(
    readFileSync(new URL("../fonts/LiberationSans-Regular.ttf", import.meta.url)),
  ))
}
