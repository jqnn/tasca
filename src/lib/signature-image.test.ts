import { describe, expect, it } from "vitest";
import { drawnArea } from "~/lib/signature-image";

/** RGBA values of a picture given as rows of text; `#` is drawn. */
function picture(...rows: string[]) {
  const pixels = rows.flatMap((row) =>
    [...row].flatMap((pixel) => [0, 0, 0, pixel === "#" ? 255 : 0]),
  );
  return [pixels, rows[0]!.length, rows.length] as const;
}

describe("drawnArea", () => {
  it("finds the smallest area with everything that is drawn", () => {
    expect(
      drawnArea(...picture("......", "..#...", "....#.", ".#....", "......")),
    ).toEqual({ x: 1, y: 1, width: 4, height: 3 });
  });

  it("reaches to the edges of the picture", () => {
    expect(drawnArea(...picture("#..", "...", "..#"))).toEqual({
      x: 0,
      y: 0,
      width: 3,
      height: 3,
    });
  });

  it("finds a single dot", () => {
    expect(drawnArea(...picture("...", "..#"))).toEqual({
      x: 2,
      y: 1,
      width: 1,
      height: 1,
    });
  });

  it("also counts pixels that are hardly visible", () => {
    const [pixels, width, height] = picture("...", "...");
    pixels[4 * 4 + 3] = 1;
    expect(drawnArea(pixels, width, height)).toEqual({
      x: 1,
      y: 1,
      width: 1,
      height: 1,
    });
  });

  it("is null for an empty picture", () => {
    expect(drawnArea(...picture("...", "..."))).toBeNull();
    expect(drawnArea([], 0, 0)).toBeNull();
  });
});
