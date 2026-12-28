import { readFileSync } from "node:fs"
import {
  compileSVG,
  Typeface,
  type DrawingContext,
  type Image,
  type Picture,
  type SVGOptions,
  type SVGScene,
} from "skia-typescript"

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
function typeface(data?: Uint8Array) {
  if (data) return Typeface.fromData(data)
  return (fallbackFace ??= Typeface.fromData(
    readFileSync(new URL("../fonts/LiberationSans-Regular.ttf", import.meta.url)),
  ))
}

/** A reusable drawing with intrinsic dimensions in CSS pixels. */
export class SVGDocument {
  readonly #scene: SVGScene
  constructor(source: string) {
    this.#scene = compileSVG(source)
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

export function parseSVG(source: string): SVGDocument {
  return new SVGDocument(source)
}
