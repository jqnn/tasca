import "server-only";

import { deflateSync, inflateSync } from "node:zlib";

/*
 * Signatures are drawn in the theme's pen colour: white strokes in dark
 * mode, which would be invisible on a white PDF page. `blackenSignature`
 * re-colours every visible pixel of the PNG black and keeps its
 * transparency, so the ink always prints. Only the PNGs a canvas produces
 * (8-bit RGBA, not interlaced) are re-coloured; anything else is returned
 * unchanged.
 */

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Re-colours the visible pixels of an RGBA PNG black (see above). */
export function blackenSignature(png: Buffer): Buffer {
  try {
    if (!png.subarray(0, 8).equals(SIGNATURE)) return png;

    let offset = 8;
    let width = 0;
    let height = 0;
    const idat: Buffer[] = [];
    while (offset < png.length) {
      const length = png.readUInt32BE(offset);
      const type = png.toString("ascii", offset + 4, offset + 8);
      const data = png.subarray(offset + 8, offset + 8 + length);
      if (type === "IHDR") {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        const [bitDepth, colorType, , , interlace] = data.subarray(8, 13);
        if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) return png;
      } else if (type === "IDAT") {
        idat.push(data);
      } else if (type === "IEND") {
        break;
      }
      offset += 12 + length;
    }
    if (width === 0 || height === 0) return png;

    const bpp = 4;
    const stride = width * bpp;
    const raw = inflateSync(Buffer.concat(idat));
    if (raw.length < height * (stride + 1)) return png;

    const pixels = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
      const filter = raw[y * (stride + 1)];
      const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      const out = y * stride;
      const prev = y * stride - stride;
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? pixels[out + x - bpp]! : 0;
        const b = y > 0 ? pixels[prev + x]! : 0;
        const c = x >= bpp && y > 0 ? pixels[prev + x - bpp]! : 0;
        const value = line[x]!;
        let decoded: number;
        switch (filter) {
          case 0:
            decoded = value;
            break;
          case 1:
            decoded = value + a;
            break;
          case 2:
            decoded = value + b;
            break;
          case 3:
            decoded = value + Math.floor((a + b) / 2);
            break;
          case 4:
            decoded = value + paeth(a, b, c);
            break;
          default:
            return png;
        }
        pixels[out + x] = decoded & 0xff;
      }
    }

    // black ink, same transparency; scanlines stored unfiltered
    const encoded = Buffer.alloc(height * (stride + 1));
    for (let y = 0; y < height; y++) {
      encoded[y * (stride + 1)] = 0;
      for (let x = 0; x < width; x++) {
        const from = y * stride + x * bpp;
        const to = y * (stride + 1) + 1 + x * bpp;
        encoded[to + 3] = pixels[from + 3]!;
      }
    }

    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8);
    return Buffer.concat([
      SIGNATURE,
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(encoded)),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  } catch {
    return png;
  }
}
