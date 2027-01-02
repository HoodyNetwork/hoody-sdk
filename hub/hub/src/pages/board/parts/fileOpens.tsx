// What a Board saved as a file gives away: an address in it opens a computer's program for whoever has the file, where the
// computer's access rules let anyone in, or where the address carries a key or a password of its own. Said before the file is
// made, and only where somebody could get in.
import { useEffect, useState } from 'react';
import { computerOfPortUrl, familyDomains, proxyDomain } from '@core';
import { useLinkCan, type LinkCan, type LinkTo } from '../../computers/links';
import type { T } from './text';

/** `carries`: a key link, or a name and password in the address itself. It can open a computer that lets only some people in. */
export interface FileAddress { readonly key: string; readonly computer: string; readonly to: LinkTo; readonly carries: boolean }

/** The computers' addresses among these texts, each computer and port once. Any other address, or text, is left out. */
export function fileAddresses(texts: readonly unknown[]): FileAddress[] {
  const found = new Map<string, FileAddress>();
  const left = [...texts];
  for (const text of left) {
    if (typeof text !== 'string') continue;
    let url: URL;
    try { url = new URL(text); } catch { continue; }
    // A browser tile's address holds the address of the page it shows, which can be another computer's.
    left.push(...url.searchParams.values());
    const carries = url.username !== '' || url.password !== '' || url.searchParams.has('hub_key');
    url.username = '';
    url.password = '';
    // A computer's programs are served under two sister domains; the reader below knows the one this Hub uses.
    const used = proxyDomain().toLowerCase(), sister = familyDomains(used).find((d) => d !== used && url.hostname.endsWith(`.${d}`));
    if (sister) url.hostname = url.hostname.slice(0, -sister.length) + used;
    const computer = computerOfPortUrl(url.href);
    if (!computer) continue;
    const [, program = '', number = ''] = /-([a-z][a-z0-9]*)-(\d{1,5})\./.exec(url.hostname) ?? [];
    const port = Number(number);
    const to: LinkTo = program === 'http' ? port : program === 'https' ? { https: port } : 'kit';
    const key = `${computer} ${to === 'kit' ? to : `${program} ${port}`}${carries ? ' with its key' : ''}`;
    found.set(key, { key, computer, to, carries });
  }
  return [...found.values()];
}

type Can = LinkCan | null | undefined;

/** Reads one address's rules (one hook for each address, so each has a component of its own). */
function Check({ a, onCan }: { a: FileAddress; onCan: (key: string, can: Can) => void }) {
  const can = useLinkCan(a.computer, a.to, true, true);
  useEffect(() => onCan(a.key, can), [a.key, can, onCan]);
  return null;
}

type OnCan = (key: string, can: Can) => void;

/** Draws nothing: it reads the rules of the addresses useFileOpens asks about. */
export function FileOpensReads({ of, onCan }: { of: readonly FileAddress[]; onCan: OnCan }) {
  return of.map((a) => <Check key={a.key} a={a} onCan={onCan} />);
}

/** `reads` and `onCan` are for a FileOpensReads, which has to be drawn. `settled`: every address is read, or cannot be. `lines`:
 *  what to say, none where nobody gets in by the file. Rules that are not read, or cannot be summed up, get the sentence that
 *  holds either way. */
export function useFileOpens(addresses: readonly FileAddress[], on: boolean, nameOf: (computer: string) => string, t: T): { reads: readonly FileAddress[]; onCan: OnCan; lines: string[]; settled: boolean } {
  const [cans, setCans] = useState<Readonly<Record<string, Can>>>({});
  const [onCan] = useState(() => (key: string, can: Can) => setCans((was) => (key in was && was[key] === can ? was : { ...was, [key]: can })));
  useEffect(() => { if (!on) setCans({}); }, [on]);
  if (!on) return { reads: [], onCan, lines: [], settled: false };
  const computers = (which: (a: FileAddress, can: Can) => boolean) => [...new Set(addresses.filter((a) => which(a, cans[a.key])).map((a) => a.computer))];
  const open = computers((_, can) => can === 'anyone');
  const maybe = computers((a, can) => a.carries || can === 'own' || can == null).filter((c) => !open.includes(c));
  const names = (of: readonly string[]) => of.map(nameOf).join(', ');
  return {
    reads: addresses,
    onCan,
    lines: [...(open.length ? [t('file.opens', { names: names(open) })] : []), ...(maybe.length ? [t('file.mayOpen', { names: names(maybe) })] : [])],
    settled: addresses.every((a) => cans[a.key] !== undefined),
  };
}
