import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright"
import { Image } from "skia-typescript"
import { parseSVG } from "svg-typescript"

const fixtures = [
  [
    "meet and origin",
    `<svg width="144" height="108" viewBox="10 20 90 45" preserveAspectRatio="xMaxYMax meet"><rect x="10" y="20" width="90" height="45" rx="8" fill="#087b68"/><circle cx="36" cy="35" r="9" fill="#f8b163"/></svg>`,
  ],
  [
    "slice and even-odd",
    `<svg width="144" height="108" viewBox="0 0 160 60" preserveAspectRatio="xMidYMin slice"><path d="M0 0H160V60H0ZM70 10H95V50H70Z" fill-rule="evenodd" fill="coral"/></svg>`,
  ],
  [
    "transforms and paths",
    `<svg width="144" height="108"><g transform="translate(28 14) rotate(9 20 24)" fill="#06465f" stroke="#dc6032" stroke-width="4" stroke-linejoin="round"><path d="M0 40Q35-28 64 22C90 10 80 80 20 62Z"/><path fill="none" d="M5 65a22 10 20 0 0 46 8"/></g></svg>`,
  ],
  [
    "cascade and references",
    `<svg width="144" height="108"><style>g.red { color:#db4651 } .red > use {fill:currentColor} #tile {stroke:navy;stroke-width:4} svg .blue {fill:#1289cc !important}</style><defs><rect id="tile" width="46" height="73" rx="5"/></defs><g class="red" transform="translate(14 16)"><use href="#tile"/><use class="blue" style="fill:yellow" href="#tile" x="68"/></g></svg>`,
  ],
  [
    "symbol and nested viewport",
    `<svg width="144" height="108"><symbol id="tile" viewBox="0 0 10 10"><circle cx="50%" cy="50%" r="50%"/></symbol><use x="8" y="4" width="44" height="80" href="#tile" fill="teal"/><svg x="64" y="14" width="60" height="82" viewBox="0 0 40 20" preserveAspectRatio="none"><rect width="100%" height="100%" fill="tomato"/></svg></svg>`,
  ],
  [
    "linked diagonal gradient and object clip",
    `<svg width="144" height="108"><defs><linearGradient id="a"><stop stop-color="coral"/><stop offset=".6" stop-color="yellow"/><stop offset="1" stop-color="teal"/></linearGradient><linearGradient id="b" href="#a" x2="1" y2="1"/><clipPath id="window" clipPathUnits="objectBoundingBox"><ellipse cx=".5" cy=".5" rx=".5" ry=".5"/></clipPath></defs><rect x="6" y="22" width="132" height="64" clip-path="url(#window)" fill="url(#b)"/></svg>`,
  ],
  [
    "group opacity and clipping",
    `<svg width="144" height="108"><defs><circle id="disk" r="44" cx="72" cy="54"/><clipPath id="cut"><use href="#disk"/></clipPath></defs><g opacity=".6" clip-path="url(#cut)"><rect width="96" height="80" fill="#1b4949"/><rect x="56" y="29" width="90" height="80" fill="#ed7b43"/></g></svg>`,
  ],
  [
    "styled text and anchored lines",
    `<svg width="320" height="184"><g font-size="20"><text x="160" y="65" fill="#153d40" text-anchor="middle">Río<tspan fill="#cb5841" dx=".25em">Azul</tspan><tspan x="160" dy="1.5em" font-size="150%" fill="teal">Atlas</tspan></text></g></svg>`,
  ],
  ["field atlas", await readFile(new URL("../examples/atlas.svg", import.meta.url), "utf8")],
]
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const font = await readFile(new URL("../fonts/LiberationSans-Regular.ttf", import.meta.url), "base64")
  for (const [name, source] of fixtures) {
    const drawing = parseSVG(source)
    const { width, height } = drawing
    await page.setViewportSize({ width, height })
    await page.setContent(
      `<style>@font-face{font-family:Atlas;src:url(data:font/ttf;base64,${font})} body{margin:0;font-family:Atlas}svg{display:block}</style>${source}`,
    )
    await page.evaluate(() => document.fonts.ready)
    const reference = Image.fromEncoded(await page.screenshot()).readPixels()
    const actual = drawing.toImage({ background: "#fff" }).readPixels()
    assert.equal(reference.length, actual.length)
    let total = 0,
      high = 0
    for (let i = 0; i < actual.length; i += 4) {
      let delta = 0
      for (let j = i; j < i + 3; j++) {
        const diff = Math.abs(reference[j] - actual[j])
        total += diff
        delta = Math.max(delta, diff)
      }
      if (delta > 24) high++
    }
    const mean = total / (width * height * 3),
      percent = (100 * high) / (width * height)
    console.log(name + " — mean " + mean.toFixed(3) + ", " + percent.toFixed(2) + "% over 24 levels")
    assert.ok(mean < 2.5 && percent < 3.5, name)
  }
} finally {
  await browser.close()
}
