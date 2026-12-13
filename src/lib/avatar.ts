/** Edge length of stored profile pictures, in pixels (shown at up to 96px). */
export const AVATAR_SIZE = 256;

/**
 * Crops a picture the user chose to a centred square, scales it down to
 * {@link AVATAR_SIZE} and returns it as a WebP data URL, or JPEG where the
 * browser cannot encode WebP. Browser only. Rejects if the file is no
 * readable picture.
 */
export async function toAvatarDataUrl(file: Blob): Promise<string> {
  // applies the EXIF orientation of photos
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const size = Math.min(AVATAR_SIZE, side);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is not available.");

    context.imageSmoothingQuality = "high";
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );

    const webp = canvas.toDataURL("image/webp", 0.85);
    if (webp.startsWith("data:image/webp;")) return webp;

    // JPEG has no transparency: put transparent areas on white
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}
