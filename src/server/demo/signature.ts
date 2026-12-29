import { deflateSync } from "node:zlib";

/**
 * Renders a hand-written looking signature as a PNG data URL, so completed
 * sample processes that need a signature are actually signed.
 *
 * Like a signature from the signature pad, it is cropped to its strokes and
 * black on a transparent background.
 */
export function createDemoSignature(seed = 1): string {
  const width = 560;
  const height = 176;
  /** The part of the pad the strokes below are drawn on. */
  const left = 104;
  const top = 184;
  const ink = [0, 0, 0] as const;
  const pixels = new Uint8Array(width * height * 4);

  const stamp = (cx: number, cy: number, radius: number) => {
    const reach = Math.ceil(radius + 1);
    for (let y = Math.floor(cy) - reach; y <= Math.ceil(cy) + reach; y++) {
      if (y < 0 || y >= height) continue;
      for (let x = Math.floor(cx) - reach; x <= Math.ceil(cx) + reach; x++) {
        if (x < 0 || x >= width) continue;
        const coverage = Math.min(
          1,
          Math.max(0, radius + 0.5 - Math.hypot(x - cx, y - cy)),
        );
        if (coverage === 0) continue;
        const offset = (y * width + x) * 4;
        const alpha = Math.round(coverage * 255);
        if (alpha <= pixels[offset + 3]!) continue;
        pixels[offset] = ink[0];
        pixels[offset + 1] = ink[1];
        pixels[offset + 2] = ink[2];
        pixels[offset + 3] = alpha;
      }
    }
  };

  const stroke = (
    path: (t: number) => [number, number],
    from: number,
    to: number,
    pressure: (t: number) => number,
  ) => {
    let [px, py] = path(from);
    for (let t = from; t <= to; t += 0.01) {
      const [x, y] = path(t);
      // fill gaps between samples so fast parts of the curve stay connected
      const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py)));
      for (let i = 1; i <= steps; i++) {
        stamp(
          px + ((x - px) * i) / steps - left,
          py + ((y - py) * i) / steps - top,
          pressure(t),
        );
      }
      [px, py] = [x, y];
    }
  };

  // Loops of a prolate cycloid with a drifting baseline read as cursive.
  const wobble = 0.6 + (seed % 5) * 0.08;
  stroke(
    (t) => [
      150 + t * 58 - 34 * Math.sin(t * Math.PI * 1.1),
      300 -
        8 * t * wobble -
        46 * Math.cos(t * Math.PI * 1.1) * (0.7 + 0.3 * Math.sin(t)),
    ],
    0,
    8,
    (t) => 2.2 + 1.1 * Math.sin(t * 1.7) ** 2,
  );
  // final flourish underneath
  stroke(
    (t) => [140 + t * 470, 338 - 14 * Math.sin(t * Math.PI) + 6 * t],
    0,
    1,
    (t) => 1.4 + 1.6 * Math.sin(t * Math.PI),
  );

  return `data:image/png;base64,${encodePng(width, height, pixels).toString("base64")}`;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Minimal encoder for 8-bit RGBA images (no filtering). */
function encodePng(width: number, height: number, rgba: Uint8Array) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // color type RGBA
  // compression, filter and interlace method stay 0

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type "none"
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}
