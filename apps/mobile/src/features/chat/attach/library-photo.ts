import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Asset } from "expo-media-library";
import type { LocalFile } from "../../files/local-files";
import { fitWithin, isLibraryUri, LIBRARY_MAX_SIDE, UPLOAD_QUALITY } from "./photo-file";

/** One JPEG per library photo, started once (at the latest when it goes up) and shared by everything that sends it. */
const jobs = new Map<string, Promise<LocalFile>>();
/** The JPEGs made: the phone's own copy of a sent photo is that file, not the library's address. */
const made = new Map<string, string>();

/**
 * The file to upload for one waiting in the field: a photo from the library (`ph://…`) as a JPEG in the cache (the
 * original's full size from the library, downloaded from iCloud if it lives there, made no larger than
 * `LIBRARY_MAX_SIDE`); anything else as it is. A failure is forgotten, so the next try starts over.
 */
export function readyToUpload(file: LocalFile): Promise<LocalFile> {
  if (!isLibraryUri(file.uri)) return Promise.resolve(file);
  const known = jobs.get(file.uri);
  if (known) return known;
  const job = toJpeg(file).catch((error: unknown) => {
    jobs.delete(file.uri);
    throw error;
  });
  jobs.set(file.uri, job);
  return job;
}

/** The phone's own copy of a file it sent: the JPEG made from a library photo once there is one. */
export const sentCopyOf = (uri: string) => made.get(uri) ?? uri;

async function toJpeg(file: LocalFile): Promise<LocalFile> {
  const original = await new Asset(file.uri).getUri();
  const context = ImageManipulator.manipulate(original);
  try {
    const size = fitWithin(file.width, file.height, LIBRARY_MAX_SIDE);
    if (size) context.resize(size);
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: UPLOAD_QUALITY });
      made.set(file.uri, saved.uri);
      const bytes = new File(saved.uri).size;
      return {
        ...file,
        uri: saved.uri,
        type: "image/jpeg",
        width: saved.width,
        height: saved.height,
        ...(bytes ? { size: bytes } : {}),
      };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
