// What a choice changed, said to a screen reader only: the status line stays mounted, its words change.
import { SrOnly, StatusLine } from '@kit';

export function Announced({ words }: { words: string | null }) {
  return <StatusLine>{words !== null && <SrOnly>{words}</SrOnly>}</StatusLine>;
}
