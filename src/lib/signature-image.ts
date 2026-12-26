/** Part of a picture, in pixels. */
export type PixelArea = { x: number; y: number; width: number; height: number };

/**
 * The part of a picture that has something drawn in it, or `null` when it is
 * empty. `pixels` are the RGBA values of a canvas, row by row.
 */
export function drawnArea(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): PixelArea | null {
  let left = width;
  let right = -1;
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // every fourth value says how opaque the pixel is
      if (!pixels[(y * width + x) * 4 + 3]) continue;
      if (top < 0) top = y;
      bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  if (bottom < 0) return null;
  return {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}

/**
 * A signature as a PNG data URL, without the empty space around it.
 *
 * `getTrimmedCanvas` of react-signature-canvas does the same, but fails in
 * the bundled app: its ES module calls the export of `trim-canvas` wrongly.
 */
export function signatureImage(canvas: HTMLCanvasElement): string {
  const pixels = canvas
    .getContext("2d")
    ?.getImageData(0, 0, canvas.width, canvas.height).data;
  const area = pixels && drawnArea(pixels, canvas.width, canvas.height);
  if (!area) return canvas.toDataURL("image/png");

  const cropped = document.createElement("canvas");
  cropped.width = area.width;
  cropped.height = area.height;
  cropped.getContext("2d")?.drawImage(canvas, -area.x, -area.y);
  return cropped.toDataURL("image/png");
}
