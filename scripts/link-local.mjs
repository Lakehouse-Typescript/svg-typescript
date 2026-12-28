import { access, lstat, readlink, realpath, symlink } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
for (const name of ["skia-typescript", "pdf-typescript"]) {
  if (
    name === "pdf-typescript" &&
    !(await access(resolve(root, "..", name, "dist/index.js")).then(
      () => true,
      () => false,
    ))
  )
    continue
  const source = await realpath(resolve(root, "..", name))
  await access(resolve(source, "dist/index.js"))
  const link = resolve(root, "node_modules", name)
  const current = await lstat(link).catch((e) => {
    if (e.code !== "ENOENT") throw e
  })
  if (current) {
    if (current.isSymbolicLink() && (await realpath(link)) === source) continue
    throw new Error("A different package already exists at " + link)
  }
  await symlink(source, link, process.platform === "win32" ? "junction" : "dir")
  console.log(name + " → " + (await readlink(link)))
}
