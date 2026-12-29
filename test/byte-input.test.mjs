import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import test from "node:test"
import { PDFDocument } from "pdf-lib"
import { Typeface } from "skia-typescript"
import { parseSVG, SVGDocument } from "svg-typescript"

const chart = '<svg viewBox="10 20 90 30" width="1.25in"><text x="12" y="40">Zürich</text></svg>'
const utf16 = Buffer.from("\ufeff" + chart, "utf16le")
const bigEndian = Buffer.from(utf16).swap16()
const padded = Buffer.concat([Buffer.from([0xff, 0, 1]), Buffer.from(chart), Buffer.from([0xff, 0])])
const slice = padded.subarray(3, padded.length - 2)

test("file bytes, a sliced response and UTF-16 XML keep the same viewport and glyphs", () => {
  const reference = parseSVG(chart)
  for (const source of [
    slice,
    new Uint8Array(slice.buffer, slice.byteOffset, slice.byteLength),
    Uint8Array.from(slice).buffer,
    Buffer.from("\ufeff" + chart),
    utf16,
    bigEndian,
  ]) {
    const doc = new SVGDocument(source)
    assert.deepEqual(doc.viewBox, reference.viewBox)
    assert.deepEqual([doc.width, doc.height], [120, 40])
    assert.deepEqual(doc.toPNG({ width: 240 }), reference.toPNG({ width: 240 }))
    assert.deepEqual(doc.toPicture().cullRect, { left: 0, top: 0, right: 120, bottom: 40 })
  }
})

test("invalid byte encodings fail before XML parsing and decoded markup keeps its limits", () => {
  const invalid = Buffer.concat([
    Buffer.from("<svg><text>"),
    Buffer.from([0xff]),
    Buffer.from("</text></svg>"),
  ])
  assert.throws(() => parseSVG(invalid), TypeError)
  assert.throws(() => parseSVG(utf16.subarray(0, -1)), TypeError)
  assert.throws(() => parseSVG(new Uint16Array([1])), TypeError)
  assert.throws(() => parseSVG(new Uint8Array(8 * 1024 * 1024 + 1)), /8 Mi characters/)
  assert.throws(() => parseSVG(Buffer.from("\ufeff<!DOCTYPE svg><svg/>", "utf16le")), /standalone/)
})

test("a repeated font is parsed once, and edits to the same bytes take effect", (t) => {
  const fontData = readFileSync("fonts/LiberationSans-Regular.ttf")
  const load = t.mock.method(Typeface, "fromData")
  const doc = parseSVG(slice)
  const expected = doc.toPNG({ fontData })
  doc.toPicture({ width: 240, fontData })
  parseSVG(chart).toImage({ fontData })
  assert.equal(load.mock.callCount(), 1)
  const original = fontData[0]
  fontData[0] = 0xff
  assert.throws(() => doc.toPicture({ fontData }))
  assert.equal(load.mock.callCount(), 2)
  fontData[0] = original
  assert.deepEqual(doc.toPNG({ fontData }), expected)
})

const hasPDF = (() => {
  try {
    return !!createRequire(import.meta.url).resolve("pdf-typescript")
  } catch {
    return false
  }
})()
test("print converts the decoded viewport from CSS pixels to PDF points", { skip: !hasPDF }, async () => {
  const pdf = await PDFDocument.load(await parseSVG(bigEndian).toPDF({ fallback: "error" }))
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 90, height: 30 })
})

test("CLI reads the same encoded XML bytes from standard input", () => {
  const run = spawnSync(process.execPath, ["dist/cli.js", "inspect", "-"], { input: bigEndian })
  assert.equal(run.status, 0, run.stderr.toString())
  const { width, height, hasText } = JSON.parse(run.stdout)
  assert.deepEqual([width, height, hasText], [120, 40, true])
})
