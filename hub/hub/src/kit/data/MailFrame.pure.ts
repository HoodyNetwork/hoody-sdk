// Pure parts of MailFrame (shared by MailFrame.tsx and its terminal sibling): the `fit` frame's guessed height.

/** MailFrame `fit`: the lowest frame height in px, and the lowest for an email with pictures. */
const FIT_MIN = 64;
const FIT_PICTURES = 240;
/** The guess: a line of text is about 22 px tall and 8 px a character, in a document with about 16 px margins. */
const FIT_LINE = 22;
const FIT_DOC = 40;

/** The frame's guessed height for `text` at `width` px (MailFrame `fit`), between FIT_MIN and `cap`. */
export function fitHeight(text: string | undefined, width: number, cap: number, opts: { remote?: boolean | undefined; clipped?: boolean | undefined } = {}): number {
  const body = (text ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/u, '');
  if (opts.clipped || body.trim() === '') return cap;
  const columns = Math.max(20, Math.floor((width - 32) / 8));
  const most = Math.ceil((cap - FIT_DOC) / FIT_LINE);
  let lines = 0;
  for (const line of body.split('\n')) {
    lines += Math.max(1, Math.ceil(line.length / columns));
    if (lines >= most) break;
  }
  const floor = opts.remote ? FIT_PICTURES : FIT_MIN;
  return Math.min(cap, Math.max(floor, FIT_DOC + FIT_LINE * lines));
}
