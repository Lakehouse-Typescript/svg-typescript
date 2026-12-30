import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

test("installs restore built siblings and preserve an installed package", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "svg-typescript-links-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cwd = join(root, "checkout")
  const skia = join(root, "skia-typescript")
  const link = join(cwd, "node_modules", "skia-typescript")
  const script = join(cwd, "scripts/link-local.mjs")
  const { scripts } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"))
  await mkdir(join(cwd, "scripts"), { recursive: true })
  await copyFile(new URL("../scripts/link-local.mjs", import.meta.url), script)
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({ private: true, scripts: { prepare: scripts.prepare } }),
  )
  await mkdir(join(skia, "dist"), { recursive: true })
  const manifest = join(skia, "package.json")
  await writeFile(manifest, JSON.stringify({ name: "skia-typescript" }))

  const prepare = () => execFileSync(process.execPath, [script, "--if-available"], { cwd })
  prepare()
  await assert.rejects(lstat(link), { code: "ENOENT" })

  await writeFile(join(skia, "dist/index.js"), "")
  await writeFile(manifest, JSON.stringify({ name: "other-package" }))
  prepare()
  await assert.rejects(lstat(link), { code: "ENOENT" })

  await writeFile(manifest, JSON.stringify({ name: "skia-typescript" }))
  for (const action of ["install", "install", "ci"]) {
    const args = [action, "--offline", "--no-audit", "--no-fund"]
    if (process.env.npm_execpath) {
      execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd })
    } else {
      execFileSync("npm", args, { cwd })
    }
    assert.equal(await realpath(link), await realpath(skia))
  }

  await unlink(link)
  await mkdir(link)
  prepare()
  assert.ok((await lstat(link)).isDirectory())
  assert.throws(() => execFileSync(process.execPath, [script], { cwd, stdio: "pipe" }), /different package/)
})
