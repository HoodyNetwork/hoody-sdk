// A chat whose sent messages carry what their "@" name. Only the text that leaves is changed (kit mentionsPacked): the box, its attempts and
// Send it now keep the typed words. It goes around a source that adds more to the text (pageSource.ts), so the list stands right under the
// words.
import { useMemo, useRef } from 'react';
import { mentionsIn, mentionsPacked, mentionsUnpacked, type ActiveSource, type Mentioned, type MentionHost } from '@kit';

/** The words with the list of what they mention. A sent message that goes again has its list already; a list that only came with pasted
 *  words names none of the draft's own mentions, so theirs is added. */
export function withMentions(text: string, host: Pick<MentionHost, 'known'> | null | undefined): string {
  if (!host || host.known.size === 0) return text;
  const sent = mentionsUnpacked(text);
  const same = (a: Mentioned, b: Mentioned) => a.text === b.text && a.kind === b.kind && a.computer.id === b.computer.id && a.path === b.path && a.id === b.id;
  const own = mentionsIn(`${sent.words}\n${sent.rest}`, host.known);
  return own.every((m) => sent.list.some((x) => same(x, m))) ? text : mentionsPacked(text, own);
}

/** A sent message's own words, without that list. */
export const ownWords = (sent: string): string => { const m = mentionsUnpacked(sent); return m.words + m.rest; };

export function useMentionSource(source: ActiveSource, host: MentionHost | null): ActiveSource {
  const now = useRef(host);
  now.current = host;
  return useMemo(() => {
    const send: ActiveSource['send'] = (d, ...rest) => source.send({ ...d, text: withMentions(d.text, now.current) }, ...rest);
    return new Proxy(source, { get: (target, key) => (key === 'send' ? send : Reflect.get(target, key)) });
  }, [source]);
}
