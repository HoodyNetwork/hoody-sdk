// MarkdownViewer's limits and the words it compares against, shared by the web viewer and its terminal sibling.

/** Past this many UTF-8 bytes a document shows as text only, with a line saying it is too long to render. */
export const VIEWER_RENDER_MAX = 256 * 1024;
/** Download refuses a file past this size (core save's cap): a document the viewer holds, not a stream. */
export const VIEWER_SAVE_MAX = 16 * 1024 * 1024;

export type ViewerView = 'rendered' | 'raw';
export const viewerBytes = (t: string): number => new TextEncoder().encode(t).length;

// What scrubSecrets leaves of a text it hid whole. Copy and Download then hold only this, so the viewer says so.
export const VIEWER_WITHHELD = '[hidden]';

/** The longest Download name, in characters: core save's own cap on a file name (safeName). */
export const VIEWER_NAME_MAX = 120;
const EXT_MAX = 16;
/** The Download name, cut to VIEWER_NAME_MAX characters from the end of its stem, never from its extension: a long name keeps the
 *  caller's `.md`, so the end of a name the caller does not control cannot become the file's type (`<115 characters>.html-body.md`
 *  cut to `….html`). A name with no extension (or one over 16 characters) is cut at the end. */
export function viewerSaveName(file: string): string {
  const cs = Array.from(file);
  if (cs.length <= VIEWER_NAME_MAX) return file;
  const dot = cs.lastIndexOf('.');
  const ext = dot > 0 && cs.length - dot <= EXT_MAX ? cs.slice(dot) : [];
  return [...cs.slice(0, VIEWER_NAME_MAX - ext.length), ...ext].join('');
}
