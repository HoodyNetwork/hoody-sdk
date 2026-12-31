// The words of a task written beside a browser. That column goes while its computer doesn't answer, so they wait, with what they mention:
// a reload of the tab finds them again (kit useKeptWords). Words on their way are not offered by a reload, as they may have arrived; but a
// column that comes back in this tab shows them until their start is known to have worked, for one that ends as not sent loses nothing.
import { keepsChanges, onBump } from '@core';
import { useKeptWords } from '@kit';
import { useCallback, useRef, useState } from 'react';

/** By browser: the words on their way. In memory only, gone with the account. */
const out = new Map<string, string>();
onBump((reason) => { if (!keepsChanges(reason)) out.clear(); });

export function useTaskWords(id: string): { words: string; setWords: (v: string) => void; onSending: (on: boolean) => void } {
  const [sending, setSending] = useState(false);
  const start = out.get(id);
  const [words, keep] = useKeptWords(`browser:${id}`, { mentions: `browser|${id}`, sending, ...(start === undefined ? {} : { start, fresh: true }) });
  const now = useRef(words);
  now.current = words;
  const went = useRef(false);
  const setWords = useCallback((v: string) => {
    if (v !== '' && went.current) out.set(id, v); else out.delete(id);
    keep(v);
  }, [id, keep]);
  const onSending = useCallback((on: boolean) => {
    if (on && now.current !== '') out.set(id, now.current);
    // It ended while the column is here: from now on the box has them.
    else if (!on && went.current) out.delete(id);
    went.current = on;
    setSending(on);
  }, [id]);
  return { words, setWords, onSending };
}
