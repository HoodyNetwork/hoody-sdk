// Where a file handed to the composer came from, when it was read from a computer ("atlas:/etc/hosts", the kit's
// fileOriginText), and as its parts for a host that asks again whether that computer may be used. Kept beside the File object, never
// in it: the composer's add path takes plain Files, and a File from the device's own dialog has no origin. No message holds it.

/** A file on one of the person's computers. */
export interface FileAt {
  name: string;
  computer: { id: string; name: string };
  /** The whole path on that computer. */
  path: string;
  /** Bytes; null where the listing did not say. */
  size: number | null;
}

const origins = new WeakMap<File, { from: string; at?: FileAt }>();

/** `file`, remembered as read from `from`; `at`: that place in its parts. */
export function fileFrom(file: File, from: string, at?: FileAt): File {
  origins.set(file, { from, ...(at ? { at } : {}) });
  return file;
}

/** Where `file` was read from, or undefined for a file of this device. */
export const fromOf = (file: File): string | undefined => origins.get(file)?.from;

/** The computer and the path `file` was read from, or undefined for a file of this device, a note or a web page. */
export const fileAtOf = (file: File): FileAt | undefined => origins.get(file)?.at;
