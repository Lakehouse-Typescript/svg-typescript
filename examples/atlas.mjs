// Run `npm run demo` from the repository root.

import { mkdir, readFile, writeFile } from "node:fs/promises"
import { parseSVG } from "svg-typescript"

const drawing = parseSVG(await readFile(new URL("atlas.svg", import.meta.url), "utf8"))
await mkdir("build", { recursive: true })
await writeFile("build/atlas.png", drawing.toPNG({ scale: 2 }))
await writeFile(
  "build/atlas.pdf",
  await drawing.toPDF({ title: "Río Azul • Field Atlas", fallback: "error" }),
)
console.log("Wrote build/atlas.png and build/atlas.pdf")
