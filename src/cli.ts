#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs"
import { parseArgs } from "node:util"
import { parseSVG, type PDFOptions } from "./index.js"

const invokedName = process.argv[1]?.split(/[\\/]/).pop()
const cliName = invokedName === "svg-typescript" ? invokedName : "svg-ts"

const usage = `Usage:
  ${cliName} inspect INPUT
  ${cliName} render INPUT OUTPUT [--format png|pdf]
  ${cliName} print INPUT OUTPUT

Use - for standard input or output. PDF export uses pdf-typescript.

  --width N           viewport width in CSS pixels
  --height N          viewport height in CSS pixels
  --scale N           multiply both dimensions
  --background COLOR  CSS color behind the drawing
  --font PATH         TrueType, OpenType or WOFF font
  --vector-only       require vector PDF playback
  -h, --help          show usage
  --version           Print the installed version

Example:
  ${cliName} render logo.svg logo.png --width 512
`
function numberOption(name: string, value?: string) {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!(n > 0 && Number.isFinite(n))) throw new RangeError("Expected a positive --" + name)
  return n
}
async function main() {
  if (process.argv.length === 3 && process.argv[2] === "--version") {
    console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version)
    return
  }
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      width: { type: "string" },
      height: { type: "string" },
      scale: { type: "string" },
      format: { type: "string" },
      background: { type: "string" },
      font: { type: "string" },
      "vector-only": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  })
  if (values.help) {
    process.stdout.write(usage)
    return
  }
  const [command, input, output] = positionals
  if (
    !["inspect", "render", "print"].includes(command) ||
    positionals.length !== (command === "inspect" ? 2 : 3)
  )
    throw new Error(usage)
  const document = parseSVG(readFileSync(input === "-" ? 0 : input))
  if (command === "inspect") {
    const { width, height, viewBox, hasText } = document
    console.log(JSON.stringify({ width, height, viewBox, hasText }))
    return
  }
  const format = values.format ?? (command === "print" || /\.pdf$/i.test(output) ? "pdf" : "png")
  if (format !== "pdf" && format !== "png") throw new Error("Expected --format png or pdf")
  if (format !== "pdf" && (command === "print" || values["vector-only"]))
    throw new Error("Expected PDF output")
  const options: PDFOptions = {
    width: numberOption("width", values.width),
    height: numberOption("height", values.height),
    scale: numberOption("scale", values.scale),
    fontData: values.font ? readFileSync(values.font) : undefined,
    background: values.background,
    fallback: values["vector-only"] ? "error" : "raster",
  }
  const bytes = format === "pdf" ? await document.toPDF(options) : document.toPNG(options)
  if (output === "-") process.stdout.write(bytes)
  else writeFileSync(output, bytes)
}
main().catch((error) => {
  let message = error instanceof Error ? error.message : String(error)
  if (error instanceof TypeError && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS_")) {
    message = `${message.split(". To specify a positional argument")[0]}\nRun ${cliName} --help for usage.`
  }
  console.error(message)
  process.exitCode = 1
})
