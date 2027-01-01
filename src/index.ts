import { readFileSync } from "node:fs"
import { isArrayBuffer, isUint8Array } from "node:util/types"
import {
  compileSVG,
  Typeface,
  type DrawingContext,
  type Image,
  type Picture,
  type SVGOptions,
  type SVGScene,
} from "skia-typescript"

export type { DrawingContext, Image, Picture, Rect } from "skia-typescript"

/** XML text, UTF-8 bytes, or UTF-16 bytes with a byte-order mark. */
export type SVGSource = string | Uint8Array | ArrayBuffer

function markup(source: SVGSource) {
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

export interface RenderOptions {
  width?: number
  height?: number
  scale?: number
  background?: string
  /** A TrueType, OpenType or WOFF font for text outlines. */
  fontData?: Uint8Array
}
export interface PDFOptions extends RenderOptions {
  /** Require an entirely vector document, or allow one bounded raster fallback. */
  fallback?: "error" | "raster"
  /** Raster fallback resolution in pixels per SVG unit. */
  rasterScale?: number
  title?: string
}

let fallbackFace: Typeface | undefined
const faces = new WeakMap<Uint8Array, { bytes: Buffer; face: Typeface }>()
function typeface(data?: Uint8Array) {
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

/** A reusable drawing with intrinsic dimensions in CSS pixels. */
export class SVGDocument {
  readonly #scene: SVGScene
  constructor(source: SVGSource) {
    this.#scene = compileSVG(markup(source))
  }
  get width() {
    return this.#scene.width
  }
  get height() {
    return this.#scene.height
  }
  get viewBox() {
    return this.#scene.viewBox
  }
  get hasText() {
    return this.#scene.hasText
  }

  #options({ width, height, scale, background, fontData }: RenderOptions): SVGOptions {
    return { width, height, scale, background, typeface: this.hasText ? typeface(fontData) : undefined }
  }

  /** Draw into the caller's transform, restoring its clip and matrix on return. */
  draw(canvas: DrawingContext, options: RenderOptions = {}): void {
    this.#scene.draw(canvas, this.#options(options))
  }
  toPicture(options: RenderOptions = {}): Picture {
    return this.#scene.toPicture(this.#options(options))
  }
  toImage(options: RenderOptions = {}): Image {
    return this.#scene.render(this.#options(options))
  }
  toPNG(options: RenderOptions = {}): Uint8Array {
    return this.toImage(options).encodeToBytes()
  }
  /** Export one page at 96 CSS pixels per inch, using the optional PDF peer. */
  async toPDF(options: PDFOptions = {}): Promise<Uint8Array> {
    const picture = this.toPicture(options)
    const { right, bottom } = picture.cullRect
    const peer: string = "pdf-typescript"
    const { PDFDocument } = await import(peer)
    const pdf = new PDFDocument({ title: options.title })
    const page = pdf.addPage({ width: right * 0.75, height: bottom * 0.75 })
    page
      .scale(0.75, 0.75)
      .drawPicture(picture, 0, 0, { fallback: options.fallback, scale: options.rasterScale ?? 1 })
    return pdf.save()
  }
}

export function parseSVG(source: SVGSource): SVGDocument {
  return new SVGDocument(source)
}
