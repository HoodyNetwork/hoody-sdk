// A chat drawn in the AI panel beside a page sends what the page shows with the person's next message. Only the text that leaves is
// changed (the page's context block, as the panel's new chat sends it): the box, its attempts and Send it now keep the typed words, and
// every rule of when a message may go stays the source's own. Shaped as the read-only view of a Bot's task (readOnlySource.ts).
// A queued message goes with what was open when it was queued, and is refused once that is no more.
import { useQueuedSend, type ActiveSource } from '@kit';
import { aboutIn, type KeptAbout } from '@kit/askAbout.pure';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

interface Held { wrap: (text: string) => string | null; /** Why a message has no room for its page. */ noRoom?: (text: string) => string | null; went: () => void; /** The line over the box names it until the answered function is called. */ show?: () => () => void }
export interface PageText { wrap: (text: string) => string; noRoom?: Held['noRoom']; went: () => void; hold?: () => Held; /** Why a message is held back whose page is no more. */ ended?: string; /** What the chat is about, read from its messages (a note it was started on). */ keep?: (about: KeptAbout | null) => void }

/** `target`: the chat's own key, under which its box queues a message (kit queuedSend). */
export function usePageSource(source: ActiveSource, page: PageText | undefined, target: string): ActiveSource {
  const now = useRef(page);
  now.current = page;
  const queued = useQueuedSend(target);
  const held = useRef<{ target: string; page: Held } | null>(null);
  if (queued !== 'on' && queued !== 'stopped') held.current = null;
  else if (held.current?.target !== target) held.current = page?.hold ? { target, page: page.hold() } : null;
  const holds = held.current;
  useEffect(() => holds?.page.show?.(), [holds]);
  const on = page !== undefined;
  // As text, so that a stream's many snapshots draw nothing anew. A message that never left says nothing about the chat.
  const read = useCallback(() => {
    if (!on) return '';
    const about = aboutIn(source.snapshot().blocks.flatMap((b) => (b.k === 'user' && !b.note?.bad ? [b.text] : [])));
    return about ? JSON.stringify(about) : '';
  }, [source, on]);
  const about = useSyncExternalStore(source.subscribe, read, read);
  useEffect(() => { if (about) now.current?.keep?.(JSON.parse(about) as KeptAbout); }, [about]);
  return useMemo(() => {
    if (!on) return source;
    const send: ActiveSource['send'] = (d, ...rest) => {
      // Still the held one here: the box clears its mark and sends at once, before anything is drawn again.
      const p = held.current?.page ?? now.current;
      const text = p ? p.wrap(d.text) : d.text;
      const why = now.current?.ended;
      if (text === null) return Promise.resolve({ k: 'refused', code: 'page_ended', ...(why ? { why } : {}) });
      const long = p?.noRoom?.(d.text);
      if (long) return Promise.resolve({ k: 'refused', code: 'page_too_long', why: long });
      const sent = source.send(p ? { ...d, text } : d, ...rest);
      void sent.then((o) => { if (o.k === 'done') p?.went(); }, () => undefined);
      return sent;
    };
    return new Proxy(source, { get: (target, key) => (key === 'send' ? send : Reflect.get(target, key)) });
  }, [source, on]);
}
