# SVG TypeScript — Render static artwork as PNG and PDF

Parse a static SVG once. Draw it into a Skia canvas, replay its vector picture at another size, render a PNG or print a PDF. Every output uses the same geometry, styles and viewport fitting.

Node.js 22.22.2+ · [Quick start](#quick-start) · [Features](https://github.com/Lakehouse-Typescript/svg-typescript/blob/main/FEATURES.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

![Río Azul, an illustrated travel poster with a winding river beneath the mountains](examples/atlas.png)

## Quick start

Install `skia-typescript` alongside `svg-typescript`. Add the optional `pdf-typescript` peer for print output. The three work together as local archives or sibling source checkouts. For this example, save a copy of the [atlas drawing](examples/atlas.svg) as `poster.svg`.

```ts
import { readFile, writeFile } from "node:fs/promises"
import { parseSVG } from "svg-typescript"

const art = parseSVG(await readFile("poster.svg", "utf8"))
console.log(art.width, art.height, art.viewBox)
await writeFile("poster.png", art.toPNG({ width: 480, scale: 2 }))
await writeFile("poster.pdf", await art.toPDF({ fallback: "error" }))
```

For sibling checkouts, build the packages in dependency order, starting in the parent directory.

```sh
(cd skia-typescript && npm ci && npm run build)
(cd pdf-typescript && npm ci && npm run link:local && npm run build)
(cd svg-typescript && npm ci && npm run link:local && npm test && npm run demo)
```

The [atlas example](examples/atlas.mjs) creates a 1440 × 1800 PNG and a 540 × 675 point vector PDF from the [original drawing](examples/atlas.svg).

## Drawing API

`parseSVG(source)` and `new SVGDocument(source)` return a reusable document with read-only `width`, `height`, `viewBox` and `hasText`. Intrinsic dimensions use CSS pixels. A viewBox is a rectangle with left, top, right and bottom edges.

| Method                  | Result                                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| `draw(canvas, options)` | Draw into a Skia drawing context and restore the caller's transform and clip. |
| `toPicture(options)`    | Record a reusable Skia Picture for playback or `PDFPage.drawPicture`.         |
| `toImage(options)`      | Return a Skia Image with `getPixel` and `readPixels` access.                  |
| `toPNG(options)`        | Encode the drawing as PNG bytes.                                              |
| `await toPDF(options)`  | Print one page at 96 CSS pixels per inch.                                     |

All options are optional. Set `width` or `height` to preserve the intrinsic ratio. Specify both to fit the viewBox using the SVG's `preserveAspectRatio` alignment and meet, slice or none behavior. The `scale` multiplier applies after sizing. Raster dimensions round to the nearest pixel. Supply a CSS `background` color for an opaque canvas.

Text uses Liberation Sans Regular, distributed under the [SIL Open Font License](fonts/OFL.txt). Pass `fontData` as a Uint8Array of TrueType, OpenType or WOFF bytes for another typeface. Text is converted into glyph outlines, so the print result travels with the artwork.

For PDF output, paths, solid fills, clamped linear gradient fills, glyph outlines, affine transforms and intersecting clips remain vector. The default `fallback: "raster"` composites effects such as group opacity and radial gradients into one image. Set `rasterScale` to control its resolution, `fallback: "error"` to require vector playback and `title` to set the document title.

## Command line

Both `svg-ts` and `svg-typescript` support input and output streams using a dash. Run `svg-ts --help` for all options.

```sh
svg-ts inspect examples/atlas.svg
svg-ts render examples/atlas.svg atlas.png --width 720 --scale 2
svg-ts print examples/atlas.svg atlas.pdf --vector-only
cat examples/atlas.svg | svg-ts render - - --format png > atlas.png
```

## Static SVG support

- [Viewports and transforms](https://www.w3.org/TR/SVG2/coords.html) include nested SVG elements, viewBox origins, alignment, percentages and common physical units.
- [Structure and reuse](https://www.w3.org/TR/SVG2/struct.html) include groups, definitions, local use and symbol instances, text anchors, styled spans, letter spacing and clipping paths.
- Paths support curves, elliptical arcs and even-odd fills. Rectangles, circles, ellipses, lines, polygons and polylines share fill, opacity, cap, join and dash handling.
- [Paint servers](https://www.w3.org/TR/SVG2/pservers.html) include linear and centered radial gradients, linked stops, spread modes, bounding-box coordinates and gradient transforms.
- The [style cascade](https://www.w3.org/TR/SVG2/styling.html) includes presentation attributes, inline declarations, inheritance, currentColor, embedded rules for type, class, ID, universal and root selectors, descendant and child combinators, selector lists and importance.

Use standalone XML with local fragment references and the static selectors above. Keep document types, scripts, foreign objects and image elements out of the SVG so it passes validation. Supply external font bytes through `fontData`. Each document can contain up to 8 Mi characters, 25,000 elements and 128 levels of nesting. Each draw allows 100,000 visits, 500,000 path commands and 32,768 text characters. Raster output and PDF fallback each have a 16-megapixel budget.

## Verification

- `npm test` checks strict TypeScript usage, viewport fitting, styles, gradients, text, references, limits, command streams and PDF structure.
- `npm run test:browser` compares nine drawings pixel by pixel with Playwright Chromium. Install the browser once with `npx playwright install chromium`.
- `npm run test:package` installs freshly packed SVG, Skia and PDF archives into a temporary consumer project, compiles the public API and exercises the CLI and example.
