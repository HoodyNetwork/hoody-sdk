/** So many letters of a long last piece stay at its end: an ending, a number, a date tell two long names apart. */
const END = 8;
const LONG = 24;
/** Arabic and Hebrew letters: such a name cut in two would show its halves the wrong way round, so it stays in one piece. */
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

/** A path as text: control characters written as \xNN, never raw (a path that has them written out already stays as it is). */
export function shownPath(path: string): string {
  return path.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0'));
}

/** A path in parts: the folders before, which give way first where there is no room; its last piece with its slash; and the end of that
 *  piece where it is long, so that it too gives way in its middle. Together they are the path, letter by letter. */
export function cutPath(path: string): { head: string; tail: string; end: string } {
  const bare = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  const at = Math.max(0, bare.lastIndexOf('/'));
  const last = Array.from(path.slice(at));
  const long = last.length > LONG && !RTL.test(path.slice(at));
  return { head: path.slice(0, at), tail: (long ? last.slice(0, -END) : last).join(''), end: long ? last.slice(-END).join('') : '' };
}
