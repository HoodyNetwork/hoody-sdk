// AtBox: PlainBox (Home's message box) that becomes the whole MessageBox when "@" is asked for. Its code loads only then, so a page that
// stands on the plain one stays as light as it is (PlainBox.tsx). The words, the keyboard and the caret stay as they stand.
//   - Until the whole box is here the plain one stays, with all that is typed meanwhile.
//   - It never takes over in the middle of a letter that is still being put together (an accent, Chinese, Japanese).
//   - Its code does not arrive: the plain box stays, and `onFailed` tells the page that there will be no list.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MentionHost } from '../mention/useMentionBox';
import type { MessageBox as MessageBoxPart } from './MessageBox';
import { PlainBox, type PlainBoxProps } from './PlainBox';

const NONE = [] as const;
const STAY = () => undefined;

export interface AtBoxProps extends PlainBoxProps {
  /** "@" was written: from here on it is the whole box, also when the "@" is taken out again. */
  whole: boolean;
  /** What "@" may name. undefined: not known yet; null: nothing now. */
  mentions: MentionHost | null | undefined;
  onFailed: () => void;
}

export function AtBox({ whole, mentions, onFailed, ...box }: AtBoxProps) {
  const { inputRef } = box;
  const [Large, setLarge] = useState<typeof MessageBoxPart | null>(null);
  const caret = useRef<number | null>(null);
  const composing = useRef(false);
  const afterwards = useRef<(() => void) | null>(null);
  const failed = useRef(onFailed);
  failed.current = onFailed;
  useEffect(() => {
    if (!whole || Large) return undefined;
    let here = true;
    const take = (part: typeof MessageBoxPart) => {
      if (!here) return;
      if (composing.current) { afterwards.current = () => take(part); return; }
      caret.current = document.activeElement === inputRef.current ? inputRef.current?.selectionStart ?? null : null;
      setLarge(() => part);
    };
    import('./MessageBox').then((m) => take(m.MessageBox), () => { if (here) failed.current(); });
    return () => { here = false; afterwards.current = null; };
  }, [whole, Large, inputRef]);
  useLayoutEffect(() => {
    const at = caret.current, field = inputRef.current;
    if (!Large || at === null || !field || document.activeElement !== document.body) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(at, at);
  }, [Large, inputRef]);
  return (
    <div
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={() => { composing.current = false; setTimeout(() => { const next = afterwards.current; afterwards.current = null; next?.(); }, 0); }}
    >
      {Large
        ? <Large {...box} goesOn mentions={mentions ?? null} notes={NONE} attachments={NONE} onRemoveAttachment={STAY} flash={false} onTyping={STAY} />
        : <PlainBox {...box} />}
    </div>
  );
}
