/** Lets the browser save `content` as a file. Client only. */
export function downloadFile(
  fileName: string,
  content: BlobPart,
  type = "application/octet-stream",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // some browsers start the download only after the click handler returned
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** A file name made of `name`: letters, digits, `.`, `_` and `-`. */
export function safeFileName(name: string, fallback = "download") {
  const base = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-.]+|-+$/g, "")
    .slice(0, 80);
  return base === "" ? fallback : base;
}
