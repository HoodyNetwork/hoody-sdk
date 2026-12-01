// The mark before a held change's "Saving…" words. On the web the kit Spinner turns; the terminal's copy
// (WorkingMark.term.tsx) draws the pending mark, so the note shows one mark and the words, never a spinner frame
// beside a word that ends in its own dots.
import { Spinner } from '@kit';

export function WorkingMark() {
  return <Spinner />;
}
