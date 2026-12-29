import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { PDFDocument } from "pdf-lib"
import { Image } from "skia-typescript"

const cwd = mkdtempSync(join(tmpdir(), "svg-typescript-consumer-"))
const run = (file, args, input) => execFileSync(file, args, { cwd, input, maxBuffer: 16 * 1024 * 1024 })
const json = (file, value) => writeFileSync(join(cwd, file), JSON.stringify(value))
try {
  const packs = ["../skia-typescript", "../pdf-typescript", "."].map(
    (dir) =>
      JSON.parse(
        execFileSync("npm", ["pack", "--silent", "--json", "--pack-destination", cwd], {
          cwd: dir,
          encoding: "utf8",
        }),
      )[0],
  )
  const files = new Set(packs[2].files.map((f) => f.path))
  for (const file of [
    "dist/index.js",
    "dist/index.d.ts",
    "dist/cli.js",
    "examples/atlas.svg",
    "examples/atlas.png",
    "examples/atlas.mjs",
    "fonts/LiberationSans-Regular.ttf",
    "fonts/OFL.txt",
    "README.md",
    "LICENSE",
  ])
    assert.ok(files.has(file), "Missing " + file)
  for (const file of files) assert.doesNotMatch(file, /^(test|src|build|node_modules|scripts)\//)
  json("package.json", { name: "svg-consumer", private: true, type: "module" })
  run("npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "--ignore-scripts",
    "--prefer-offline",
    ...packs.map((p) => join(cwd, p.filename)),
  ])
  copyFileSync("test/api.ts", join(cwd, "consumer.ts"))
  json("tsconfig.json", {
    compilerOptions: {
      strict: true,
      module: "NodeNext",
      target: "ES2023",
      lib: ["ES2023"],
      types: [],
      verbatimModuleSyntax: true,
      noEmitOnError: true,
    },
    files: ["consumer.ts"],
  })
  run(resolve("node_modules/.bin/tsc"), ["--project", "tsconfig.json"])
  run(process.execPath, ["consumer.js"])
  const bin = (name) => join(cwd, "node_modules/.bin", name)
  const examples = join(cwd, "node_modules/svg-typescript/examples")
  const input = join(examples, "atlas.svg")
  const description = JSON.parse(run(bin("svg-ts"), ["inspect", input]))
  assert.equal(description.width, 720)
  const png = run(bin("svg-typescript"), ["render", "-", "-", "--height", "750"], readFileSync(input))
  const entry = pathToFileURL(join(cwd, "node_modules/svg-typescript/dist/index.js"))
  const { parseSVG } = await import(entry.href)
  const api = parseSVG(readFileSync(input)).toPNG({ height: 750 })
  assert.ok(png.equals(api), "Packed CLI and API produced different PNG bytes")
  // PNG encoders can choose different compression for identical pixels.
  // Keep diagnostics bounded even for a full-size image.
  const actual = Image.fromEncoded(png)
  const expected = Image.fromEncoded(readFileSync(join(examples, "atlas.png")))
  assert.deepEqual([actual.width, actual.height], [expected.width, expected.height])
  assert.ok(
    Buffer.from(actual.readPixels()).equals(Buffer.from(expected.readPixels())),
    "Atlas pixels differ",
  )
  const pdf = await PDFDocument.load(run(bin("svg-ts"), ["print", input, "-", "--vector-only"]))
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 540, height: 675 })
  run(process.execPath, [join(examples, "atlas.mjs")])
  assert.equal(Image.fromEncoded(readFileSync(join(cwd, "build/atlas.png"))).width, 1440)
  assert.equal((await PDFDocument.load(readFileSync(join(cwd, "build/atlas.pdf")))).getPageCount(), 1)
  console.log(
    "Fresh consumer verified strict types, PNG bytes, PDF output, both commands and the atlas example.",
  )
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
