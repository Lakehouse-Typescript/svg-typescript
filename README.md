# SVG TypeScript - Render SVG drawings as PNG images and vector PDFs

Parse a static SVG once and draw it at several sizes. Use the same artwork on a Skia canvas, in a PNG or in a vector PDF.

Node.js 22.22.2+ · [Quick start](#quick-start) · [Install from source](#install-from-source) · [CLI](#command-line) · [Features](https://github.com/Lakehouse-Typescript/svg-typescript/blob/main/FEATURES.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

![Río Azul, an illustrated travel poster with a winding river beneath the mountains](examples/atlas.png)

## Quick start

The [atlas example](examples/atlas.mjs) uses three repositories side by side. Run these commands from their parent directory. Skia builds first because both the PDF and SVG packages use it.

```sh
(cd skia-typescript && npm ci && npm run build)
(cd pdf-typescript && npm ci && npm run build)
(cd svg-typescript && npm ci && npm test && npm run demo)
```

In `svg-typescript/build/`, open `atlas.png` and `atlas.pdf`. The [same drawing](examples/atlas.svg) fills a 1440 × 1800 pixel image and a 540 × 675 point PDF page.

Both `npm ci` and `npm install` link built sibling packages automatically. If you build a sibling later or use `--ignore-scripts`, run `npm run link:local` in each project that uses it.

## Install from source

### Run the local CLI

After `npm install` and `npm run build` in the repository root, use these commands to see the options and version for `svg-ts`.

```sh
npm run --silent cli -- --help
npm run --silent cli -- --version
```

### Test the npm archive

Clone [Skia](https://github.com/Lakehouse-Typescript/skia-typescript) alongside `svg-typescript`. From their parent directory, pack both libraries and render a circle in a temporary app.

```sh
app=$(mktemp -d)
for repo in skia-typescript svg-typescript; do
  (cd "$repo" && npm install && npm pack --silent --pack-destination "$app")
done
npm --prefix "$app" install "$app"/*.tgz
cd "$app"
node --input-type=module <<'JS'
import { parseSVG } from "svg-typescript"

const art = parseSVG('<svg width="16" height="16"><circle cx="8" cy="8" r="6" fill="coral"/></svg>')
console.log(art.toImage().getPixel(8, 8))
JS
```

The example prints `[ 255, 127, 80, 255 ]`, the RGBA values at the center of the coral circle. For PDF output, clone [PDF TypeScript](https://github.com/Lakehouse-Typescript/pdf-typescript) alongside the others and add `pdf-typescript` between `skia-typescript` and `svg-typescript` in the loop.

## Render your own files

To try both formats in the SVG repository, copy the [atlas drawing](examples/atlas.svg) to `poster.svg` in the repository root. Save the code as `render.mjs` there and run `node render.mjs`.

```ts
import { readFile, writeFile } from "node:fs/promises"
import { parseSVG } from "svg-typescript"

const art = parseSVG(await readFile("poster.svg", "utf8"))
console.log(art.width, art.height, art.viewBox)
await writeFile("poster.png", art.toPNG({ width: 480, scale: 2 }))
await writeFile("poster.pdf", await art.toPDF({ fallback: "error" }))
```

The script prints the original size and viewBox, then writes `poster.png` and `poster.pdf`. The PNG is 960 pixels wide because `scale: 2` doubles the requested width of 480.

## Drawing API

`parseSVG(source)` and `new SVGDocument(source)` return a reusable document with read-only `width`, `height`, `viewBox` and `hasText`. Intrinsic dimensions use CSS pixels. A viewBox is a rectangle with left, top, right and bottom edges.

| Method                  | Result                                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| `draw(canvas, options)` | Draw into a Skia drawing context and restore the caller's transform and clip. |
| `toPicture(options)`    | Record a reusable Skia Picture for playback or `PDFPage.drawPicture`.         |
| `toImage(options)`      | Return a Skia Image with `getPixel` and `readPixels` access.                  |
| `toPNG(options)`        | Encode the drawing as PNG bytes.                                              |
| `await toPDF(options)`  | Print one page at 96 CSS pixels per inch.                                     |

### Size the drawing

- Use the intrinsic size by default, or set `width` or `height` to keep the original aspect ratio.
- Set both dimensions to fit the viewBox according to the SVG’s `preserveAspectRatio` setting (`meet`, `slice` or `none`).
- Apply `scale` after sizing. Raster dimensions round to the nearest pixel.
- Supply a CSS `background` color for an opaque canvas.

### Choose fonts and PDF output

The default font is Liberation Sans Regular, distributed under the [SIL Open Font License](fonts/OFL.txt). To choose another font, pass its TrueType, OpenType or WOFF bytes as a `Uint8Array` in `fontData`. The PDF stores the letters as outlines, so they keep their shape on other machines.

For PDF output, paths, solid fills, clamped linear gradient fills, glyph outlines, affine transforms and intersecting clips remain vector. The default `fallback: "raster"` composites effects such as group opacity and radial gradients into one image. Set `rasterScale` to control its resolution, `fallback: "error"` to require vector playback and `title` to set the document title.

## Command line

Use `svg-ts` or `svg-typescript` on the command line. In the last command, the first `-` reads SVG from standard input and the second writes PNG to standard output. Run `svg-ts --help` for all options.

```sh
svg-ts inspect examples/atlas.svg
svg-ts render examples/atlas.svg atlas.png --width 720 --scale 2
svg-ts print examples/atlas.svg atlas.pdf --vector-only
cat examples/atlas.svg | svg-ts render - - --format png > atlas.png
```

From the SVG checkout, run `node dist/cli.js inspect examples/atlas.svg` to inspect the drawing before choosing an output width. Run `node dist/cli.js --version` for the build number.

## Static SVG support

- [Viewports and transforms](https://www.w3.org/TR/SVG2/coords.html) include nested SVG elements, viewBox origins, alignment, percentages and common physical units.
- [Structure and reuse](https://www.w3.org/TR/SVG2/struct.html) include groups, definitions, local use and symbol instances, text anchors, styled spans, letter spacing and clipping paths.
- Paths support curves, elliptical arcs and even-odd fills. Rectangles, circles, ellipses, lines, polygons and polylines share fill, opacity, cap, join and dash handling.
- [Paint servers](https://www.w3.org/TR/SVG2/pservers.html) include linear and centered radial gradients, linked stops, spread modes, bounding-box coordinates and gradient transforms.
- The [style cascade](https://www.w3.org/TR/SVG2/styling.html) includes presentation attributes, inline declarations, inheritance, currentColor, embedded rules for type, class, ID, universal and root selectors, descendant and child combinators, selector lists and importance.

Use standalone XML with local fragment references and the static selectors above. For input that contains document type declarations, scripts, foreign objects or image elements, export a static copy with those parts removed. Supply external font bytes through `fontData`.

| Scope                         | Capacity                                                         |
| ----------------------------- | ---------------------------------------------------------------- |
| Document                      | 8 Mi characters, 25,000 elements and 128 levels of nesting       |
| Draw call                     | 100,000 visits, 500,000 path commands and 32,768 text characters |
| Raster output or PDF fallback | 16 megapixels each                                               |

## Verification

- `npm test` checks strict TypeScript usage, viewport fitting, styles, gradients, text, references, limits, command streams and PDF structure.
- `npm run test:browser` compares nine drawings pixel by pixel with Playwright Chromium. Install the browser once with `npx playwright install chromium`.
- `npm run test:package` installs freshly packed SVG, Skia and PDF archives into a temporary consumer project, compiles the public API and exercises the CLI and example.
