import "server-only";

/** Leading bytes of the image formats a profile picture may use. */
const MAGIC_BYTES: Record<string, (bytes: Buffer) => boolean> = {
  "image/png": (bytes) =>
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/jpeg": (bytes) =>
    bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  "image/webp": (bytes) =>
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP",
};

/**
 * Whether a data URL (already checked by `avatarDataUrl`) really holds an
 * image of the type it declares, so no other content is served as one.
 */
export function isImageDataUrl(dataUrl: string): boolean {
  const match = /^data:(image\/[a-z]+);base64,(.*)$/.exec(dataUrl);
  if (!match) return false;
  const check = MAGIC_BYTES[match[1]!];
  return check ? check(Buffer.from(match[2]!, "base64")) : false;
}
