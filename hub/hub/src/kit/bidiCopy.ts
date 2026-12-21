// The isolates an RTL page draws its Latin runs with (U+2066 … U+2069 around one run, kit/strings.ts isolateLatin) are for
// the eye only: a copied command, path or address must reach the clipboard without them (a shell reads "--port" wrapped
// in two invisible marks as an unknown word). Only the Hub's own isolates go (`unisolateShown`: an RTL page, an isolate
// holding exactly one such run); a directional mark that is part of a value stays, and a raw value (a secret, an id,
// anything a person stored) is copied byte-exact (data/Ids.tsx copyText `exact`). Two doors: the kit's clipboard writer
// (`stripShown`, copyText) and a person's own copy of page text on an RTL page (`installIsolateCopy`, app/lang-start.ts).
import { unisolateShown } from './strings';

/** The text without the isolates the page drew its Latin runs with; the text as it is on any other page. */
export function stripShown(text: string): string {
  return unisolateShown(text);
}

/** The page text a copy of the current selection would put on the clipboard; null when nothing is selected, when the
 *  copy is in a field or an editable area (a password, a value or a draft: the browser copies it as it is), and when
 *  the selection takes in any part of a raw value: a revealed secret (forms/Secret.tsx `data-secret="shown"`), code or
 *  typed text (`pre`, `code`, `kbd`, `samp`: a stored script, a diff, a path, an agent's code; the page's own isolates
 *  are made in its sentences, not there) or a block marked raw (`data-raw`: data/Ids.tsx CodeBlock `exact`). Those are
 *  copied byte-exact, as live always did and as their Copy buttons do: their marks, and any half pair at a cut, are the
 *  value's own. */
function selectionOf(doc: Document, target: EventTarget | null): string | null {
  const t = target as Partial<HTMLElement> | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true)) return null;
  const sel = doc.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const at = sel.anchorNode;
  const host = at && (at.nodeType === 1 ? (at as Element) : at.parentElement);
  if (host && (host.closest('input, textarea, [contenteditable]:not([contenteditable="false"])') !== null)) return null;
  const raw = doc.querySelectorAll('[data-secret="shown"], [data-raw], pre, code, kbd, samp');
  for (let i = 0; i < sel.rangeCount; i++) {
    const range = sel.getRangeAt(i);
    for (const el of Array.from(raw)) if (range.intersectsNode(el)) return null;
  }
  return sel.toString();
}

/** A selection that starts or ends inside one of the page's isolated runs carries half of its pair: the PDI after the
 *  run's first part (`g⁩ hoody-sdk`), or the LRI before its last (`install ⁦-`). Such a half closes or opens nothing in
 *  the copy, so it goes; only at the edge, and only when no space lies between it and the edge (a run has none). */
function trimCutIsolates(text: string): string {
  const isMark = (c: number) => c >= 0x2066 && c <= 0x2069;
  const hasSpace = (s: string) => s.split('').some((ch) => ch.trim() === '');
  let out = text;
  let first = -1;
  for (let i = 0; i < out.length; i++) if (isMark(out.charCodeAt(i))) { first = i; break; }
  if (first >= 0 && out.charCodeAt(first) === 0x2069 && !hasSpace(out.slice(0, first))) out = out.slice(0, first) + out.slice(first + 1);
  let last = -1;
  for (let i = out.length - 1; i >= 0; i--) if (isMark(out.charCodeAt(i))) { last = i; break; }
  if (last >= 0 && out.charCodeAt(last) === 0x2066 && !hasSpace(out.slice(last + 1))) out = out.slice(0, last) + out.slice(last + 1);
  return out;
}

/** On a copy of page text that holds the page's isolates, the clipboard gets the same text without them, as plain text
 *  only (the page's markup is never read back as HTML; a rich paste of such a selection arrives as its words). Any other
 *  copy, one in a field, or one a handler already took, is left to the browser. Returns the uninstall. */
export function installIsolateCopy(doc: Document): () => void {
  const onCopy = (e: ClipboardEvent): void => {
    if (!e.clipboardData || e.defaultPrevented) return;
    const picked = selectionOf(doc, e.target);
    if (picked === null) return;
    const plain = trimCutIsolates(stripShown(picked));
    if (plain === picked) return;
    e.clipboardData.setData('text/plain', plain);
    e.preventDefault();
  };
  doc.addEventListener('copy', onCopy, true);
  return () => doc.removeEventListener('copy', onCopy, true);
}
