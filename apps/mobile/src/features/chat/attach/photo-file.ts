/**
 * A photo picked from the library in the attachment panel, as a file (pure: tested). It waits in the field as the
 * library's own address (`ph://…`, drawn by the image view at once) and goes up as a JPEG made from it at send
 * (`readyToUpload`): the library keeps HEIC, which browsers don't show, and the JPEG carries no location.
 */

/** The library's address for a photo. */
export const isLibraryUri = (uri: string) => uri.startsWith("ph://");

/** The longest side a photo goes up at: a 48 MP original is made smaller, a 12 MP one goes as it is. */
export const LIBRARY_MAX_SIDE = 4096;

/** The JPEG's quality: the camera's own (`launchCameraAsync`). */
export const UPLOAD_QUALITY = 0.8;

/** The name it goes with: the library's file name with `.jpg` for its extension. */
export function jpegName(filename: string | null | undefined): string {
  const name = (filename ?? "").trim();
  if (!name) return "photo.jpg";
  const dot = name.lastIndexOf(".");
  return `${dot > 0 ? name.slice(0, dot) : name}.jpg`;
}

/** The size to make it, when it is larger than `max` on its longest side; null when it goes as it is. */
export function fitWithin(
  width: number | undefined,
  height: number | undefined,
  max: number,
): { width: number } | { height: number } | null {
  if (!width || !height || Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}
