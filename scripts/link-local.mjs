import { lstat, mkdir, readFile, realpath, stat, symlink } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const automatic = process.argv.includes("--if-available")
const modules = resolve(root, "node_modules")

for (const name of ["skia-typescript", "pdf-typescript"]) {
  const link = resolve(modules, name)
  const current = await lstat(link).catch((error) => {
    if (error.code !== "ENOENT") {
      throw error
    }
  })
  if (automatic && current) {
    continue
  }

  let source
  try {
    source = await realpath(resolve(root, "..", name))
    const entry = await stat(resolve(source, "dist/index.js"))
    const manifest = JSON.parse(await readFile(resolve(source, "package.json"), "utf8"))
    if (!entry.isFile() || manifest.name !== name) {
      throw new Error("Expected a built " + name + " at " + source)
    }
  } catch (error) {
    if (automatic || (name === "pdf-typescript" && error.code === "ENOENT")) {
      continue
    }
    throw error
  }

  if (current) {
    if (current.isSymbolicLink() && (await realpath(link)) === source) {
      continue
    }
    throw new Error("A different package already exists at " + link)
  }
  await mkdir(modules, { recursive: true })
  await symlink(source, link, process.platform === "win32" ? "junction" : "dir")
  if (!automatic) {
    console.log(name + " → " + source)
  }
}
