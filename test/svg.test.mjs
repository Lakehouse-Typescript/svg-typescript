import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { Image, Surface, Matrix } from "skia-typescript"
import { PDFDocument, PDFName } from "pdf-lib"
import { parseSVG, SVGDocument } from "svg-typescript"
const require = createRequire(import.meta.url)
let pdf = true
try {
  require.resolve("pdf-typescript")
} catch {
  pdf = false
}
const source = '<svg viewBox="10 20 40 20"><rect x="10" y="20" width="40" height="20" fill="coral"/></svg>'
const rgba = {
  coral: [255, 127, 80, 255],
  blue: [0, 0, 255, 255],
  empty: [0, 0, 0, 0],
  green: [0, 128, 0, 255],
  red: [255, 0, 0, 255],
}

test("intrinsic dimensions, physical lengths, independent renders and aspect-ratio fitting", () => {
  const doc = parseSVG(source)
  assert.ok(doc instanceof SVGDocument)
  assert.deepEqual([doc.width, doc.height, doc.hasText], [40, 20, false])
  assert.deepEqual(doc.viewBox, { left: 10, top: 20, right: 50, bottom: 40 })
  const image = doc.toImage({ width: 50, height: 50, scale: 2 })
  assert.deepEqual(image.getPixel(2, 20), rgba.empty)
  assert.deepEqual(image.getPixel(95, 30), rgba.coral)
  const png = Image.fromEncoded(doc.toPNG({ height: 40, background: "#fff" }))
  assert.equal(png.width, 80)
  assert.deepEqual(png.getPixel(0, 0), rgba.coral)
  assert.equal(doc.toImage().width, 40)
  assert.equal(parseSVG('<svg width="2.54cm" viewBox="0 0 4 3"/>').height, 72)
  assert.equal(parseSVG('<svg height="72pt" viewBox="0 0 4 3"/>').width, 128)
  assert.equal(parseSVG('<svg width="1in"/>').width, 96)
  assert.deepEqual(
    parseSVG(source.replace("<svg", '<svg preserveAspectRatio="none"'))
      .toImage({ width: 40, height: 40 })
      .getPixel(0, 0),
    rgba.coral,
  )
})

test("viewport clip and matrix are isolated across repeated picture playback and direct draw", () => {
  const doc = parseSVG(
    '<svg viewBox="0 0 20 40" preserveAspectRatio="xMidYMax slice"><rect y="20" width="20" height="50" fill="blue"/></svg>',
  )
  const s = new Surface(60, 32),
    c = s.getCanvas()
  c.translate(7, 3)
  doc.draw(c, { width: 20, height: 20 })
  assert.deepEqual(c.getTotalMatrix(), Matrix.translate(7, 3))
  c.translate(24, 0)
  const p = doc.toPicture({ width: 20, height: 20 })
  assert.deepEqual(p.cullRect, { left: 0, top: 0, right: 20, bottom: 20 })
  p.playback(c)
  const image = s.makeImageSnapshot()
  for (const x of [7, 26, 31, 50]) assert.deepEqual(image.getPixel(x, 22), rgba.blue)
  for (const x of [6, 27, 30, 51]) assert.deepEqual(image.getPixel(x, 22), rgba.empty)
  assert.deepEqual(image.getPixel(31, 23), rgba.empty)
})

test("cascade, importance, local use and symbol instances each inherit their own color", () => {
  const image = parseSVG(`<svg width="90" height="40">
  <style>svg > g use { fill:currentColor } #b {fill:blue!important} .hide{display:none} svg .a{color:green} @media print{rect{fill:yellow}}</style>
  <defs><symbol id="s" viewBox="0 0 10 10"><rect width="100%" height="100%"/></symbol></defs>
  <g color="red"><use width="30" height="40" href="#s"/><use x="30" class="a" width="30" height="40" href="#s"/>
  <use x="60" id="b" width="30" height="40" style="fill:yellow" href="#s"/></g>
  <rect class="hide" width="100%" height="100%"/></svg>`).toImage()
  for (const [x, color] of [
    [15, "red"],
    [45, "green"],
    [75, "blue"],
  ])
    assert.deepEqual(image.getPixel(x, 20), rgba[color])
  assert.deepEqual(image.getPixel(12, 2), rgba.empty)
})

test("gradient links, quoted URLs, object clips and transformed use", () => {
  const doc = parseSVG(`<svg width="90" height="54">
    <style>.hot{stop-color:red} .cool{stop-color:blue}</style>
    <defs><linearGradient id="base"><stop class="hot"/><stop class="cool" offset="1"/></linearGradient>
    <linearGradient id="color" href="#base" gradientTransform="rotate(90 .5 .5)"/>
    <rect id="middle" x=".2" width=".6" height="1"/>
    <clipPath id="c" clipPathUnits="objectBoundingBox"><use href="#middle"/></clipPath></defs>
    <rect x="10" y="2" width="70" height="50" style="fill:url('#color');clip-path:url('#c')"/>
  </svg>`)
  const i = doc.toImage()
  assert.deepEqual(i.getPixel(16, 25), rgba.empty)
  assert.ok(i.getPixel(45, 4)[0] > 230)
  assert.ok(i.getPixel(45, 49)[2] > 230)
})

test("text renders with the bundled and explicit font", () => {
  const doc = parseSVG(
    '<svg width="160" height="40"><text y="30" x="80" text-anchor="middle" font-size="23">Zürich</text></svg>',
  )
  assert.equal(doc.hasText, true)
  const supplied = readFileSync("fonts/LiberationSans-Regular.ttf")
  assert.deepEqual(doc.toPNG(), doc.toPNG({ fontData: supplied }))
  const pixels = doc.toImage().readPixels()
  assert.ok(pixels.filter((value, i) => i % 4 === 3 && value > 100).length > 150)
})

test("markup, geometry, expansion and output limits fail before unbounded work", () => {
  for (const source of [
    "<svg>",
    "<html/>",
    "<!DOCTYPE svg><svg/>",
    '<svg width="-10"/>',
    "<svg><script/></svg>",
    "<svg><foreignObject/></svg>",
    '<svg><image href="https://example.test/file"/></svg>',
    '<svg><use href="https://example.test/file#shape"/></svg>',
    '<svg><g id="a"><use href="#a"/></g></svg>',
    '<svg><linearGradient id="a" href="#a"/><circle r="5" fill="url(#a)"/></svg>',
    '<svg><clipPath id="a"><use href="#loop" id="loop"/></clipPath><rect width="3" height="3" clip-path="url(#a)"/></svg>',
    "<svg>" + "<g>".repeat(130) + "</g>".repeat(130) + "</svg>",
    "<svg><text>" + "a".repeat(33000) + "</text></svg>",
  ])
    assert.throws(() => parseSVG(source).toImage(), undefined, source.slice(0, 80))
  assert.throws(() => parseSVG(source).toImage({ width: 6000, height: 6000 }), /megapixels/)
  assert.throws(() => parseSVG(source).toPicture({ scale: Infinity }), /positive/)
  assert.throws(() => parseSVG(source).toImage({ scale: -1, width: -1, height: -1 }), /positive/)
})

test(
  "print preserves atlas paths, gradients and outlined text in one vector page",
  { skip: !pdf },
  async () => {
    const doc = parseSVG(readFileSync("examples/atlas.svg", "utf8"))
    const bytes = await doc.toPDF({ fallback: "error", title: "Atlas" })
    const reader = await PDFDocument.load(bytes)
    assert.equal(reader.getPageCount(), 1)
    assert.equal(reader.getTitle(), "Atlas")
    const page = reader.getPage(0)
    assert.deepEqual(page.getSize(), { width: 540, height: 675 })
    const resources = page.node.Resources()
    assert.ok(resources.lookup(PDFName.of("Pattern")).keys().length >= 3)
    assert.equal(resources.lookup(PDFName.of("XObject"))?.keys().length ?? 0, 0)
  },
)

test(
  "composited group uses a bounded PDF image or reports the strict fallback policy",
  { skip: !pdf },
  async () => {
    const doc = parseSVG(
      '<svg width="32" height="20"><g opacity=".6"><rect width="32" height="20"/></g></svg>',
    )
    await assert.rejects(doc.toPDF({ fallback: "error" }), /raster/)
    const page = (await PDFDocument.load(await doc.toPDF({ rasterScale: 2 }))).getPage(0)
    const objects = page.node.Resources().lookup(PDFName.of("XObject"))
    assert.equal(objects.lookup(objects.keys()[0]).dict.lookup(PDFName.of("Width")).asNumber(), 64)
  },
)

test("CLI streams PNG and JSON separately from diagnostics", () => {
  const run = (args) => spawnSync(process.execPath, ["dist/cli.js", ...args], { input: source })
  const png = run(["render", "-", "-", "--height", "35"])
  assert.equal(png.status, 0, png.stderr.toString())
  assert.equal(Image.fromEncoded(png.stdout).width, 70)
  assert.equal(JSON.parse(run(["inspect", "-"]).stdout).height, 20)
  const invalid = run(["render", "-", "-", "--width", "0"])
  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr.toString(), /width/)
  assert.equal(invalid.stdout.length, 0)
})
test("text spans resolve inherited sizes and style each anchored line", () => {
  const doc = parseSVG(`<svg width="150" height="90">
    <g font-size="20"><text x="75" y="26" fill="red" text-anchor="middle">A<tspan fill="blue" dx=".25em">B</tspan><tspan x="75" dy="1.5em" font-size="150%" fill="green">AB</tspan></text></g></svg>`)
  const image = doc.toImage()
  const pixels = (left, top, right, bottom, channel) => {
    let result = 0
    for (let x = left; x < right; x++)
      for (let y = top; y < bottom; y++) {
        const pixel = image.getPixel(x, y)
        if (pixel[channel] >= 120 && pixel[3] > 100) result++
      }
    return result
  }
  assert.ok(pixels(48, 0, 75, 30, 0) > 30)
  assert.ok(pixels(75, 0, 102, 30, 2) > 30)
  assert.ok(pixels(50, 42, 100, 75, 1) > 180)
  assert.equal(pixels(100, 42, 150, 75, 1), 0)
})
