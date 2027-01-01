# SVG TypeScript features

[Project overview](README.md) · [Quick start](README.md#quick-start) · [CLI](README.md#command-line)

[Build the atlas](README.md#quick-start) and run `npm run demo` from the SVG checkout. The [example](examples/atlas.mjs) turns [one drawing](examples/atlas.svg) into a 1440 × 1800 pixel PNG and a 540 × 675 point PDF.

## Choose an output

- [Parse the artwork](README.md#drawing-api) once with `parseSVG`. Read its intrinsic size and viewBox, then choose a target width, height or pixel scale.
- Pass XML text, a file buffer, a `Uint8Array` slice or a response `ArrayBuffer` directly to `parseSVG`. The library and CLI read UTF-8 and byte-order-marked UTF-16 in either byte order.
- Reuse the same `fontData` buffer across previews and PDF output. The renderer shares the parsed typeface while the bytes match and picks up changes when the buffer is refilled.
- Draw directly into a Skia canvas or record a picture for repeated playback. Use `toImage` to inspect pixels and `toPNG` for encoded bytes.
- Print paths, text outlines and linear gradients as vectors with `toPDF`. For drawings with composited effects, set `rasterScale` to choose the image resolution.

## Work with existing SVG files

The [static SVG guide](README.md#static-svg-support) covers path geometry, nested viewports, local references, gradients and CSS selectors. Use the [command line](README.md#command-line) to inspect dimensions, render a thumbnail or print a page from a file or stream.
