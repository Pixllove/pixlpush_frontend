/**
 * Every picture a customer uploads is stored as WebP: smaller, same look. The browser does it, because it
 * can read every format it can show (PNG, JPEG, GIF, BMP, AVIF, SVG, TIFF/HEIC on Safari), which the
 * server cannot. Returned unchanged: WebP already, an animated GIF (a still WebP would lose the
 * animation), or a browser that cannot encode WebP (the server still converts PNG and JPEG).
 */
export async function toWebpFile(file: File | Blob, name = file instanceof File ? file.name : "image"): Promise<File | Blob> {
  if (typeof document === "undefined" || !file.type.startsWith("image/") || file.type === "image/webp") return file;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.type === "image/gif" && isAnimatedGif(bytes)) return file;
  try {
    const image = await decode(file);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    // Photos take more compression than logos and screenshots (flat colour shows artefacts): same rule as the server.
    const quality = file.type === "image/jpeg" ? 0.82 : 0.9;
    const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!webp || webp.type !== "image/webp") return file;
    return new File([webp], `${name.replace(/\.[^.]+$/, "") || "image"}.webp`, { type: "image/webp" });
  } catch {
    return file; // the server still checks and converts what it can
  }
}

/** More than one frame: two or more image descriptors after graphic control extensions. */
export function isAnimatedGif(bytes: Uint8Array): boolean {
  let frames = 0;
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04 && ++frames > 1) return true;
  }
  return false;
}

async function decode(file: Blob): Promise<{ width: number; height: number } & CanvasImageSource> {
  if (typeof createImageBitmap === "function" && file.type !== "image/svg+xml") {
    try { return await createImageBitmap(file); } catch { /* fall back to <img>, e.g. HEIC on Safari */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // An SVG without a size has no pixels to keep: draw it at a sharp default.
    if (!img.naturalWidth) { img.width = 1024; img.height = 1024; }
    return Object.assign(img, { width: img.naturalWidth || 1024, height: img.naturalHeight || 1024 });
  } finally {
    URL.revokeObjectURL(url);
  }
}
