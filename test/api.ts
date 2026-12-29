import { SVGDocument, parseSVG, type PDFOptions, type RenderOptions, type SVGSource } from "svg-typescript"
import { Surface, type Image, type Picture } from "skia-typescript"

const svg: SVGDocument = parseSVG(
  '<svg viewBox="0 0 20 10"><rect width="20" height="10" fill="#00b658"/><text x="1" y="8" font-size="6">Hi</text></svg>',
)
const output: RenderOptions = { width: 40, scale: 2, background: "white" }
const input = Uint8Array.from([60, 115, 118, 103, 47, 62]) satisfies SVGSource
if (new SVGDocument(input.buffer).width !== parseSVG(input).width) throw new Error("Unexpected viewport")
const picture: Picture = svg.toPicture(output)
const image: Image = svg.toImage(output)
const data: Uint8Array = svg.toPNG()
const s = new Surface(80, 40)
svg.draw(s.getCanvas(), output)
picture.playback(s.getCanvas())
if (
  image.width !== 80 ||
  image.height !== 40 ||
  data[0] !== 137 ||
  !svg.hasText ||
  svg.viewBox?.right !== 20 ||
  svg.width !== 20 ||
  svg.height !== 10
)
  throw new Error("Unexpected SVG output")
const options: PDFOptions = { fallback: "error", rasterScale: 2, title: "Drawing" }
const pdf: Uint8Array = await svg.toPDF(options)
if (pdf[0] !== 37) throw new Error("Expected a PDF")
if (false) {
  // @ts-expect-error Supply font bytes.
  svg.toPicture({ fontData: "test.ttf" })
  // @ts-expect-error Intrinsic dimensions are read-only.
  svg.width = 1
}
