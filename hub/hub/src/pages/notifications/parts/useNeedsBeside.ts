// What needs the person and is no notice of this page: a computer that failed, and what Billing says is due. The shell reads
// both once for the whole Hub (shell/needNotices.tsx); this page takes its answer, so every place counts the same. A computer and the
// notice about it are one row, the notice's: it stands for as long as the computer is down, read or not. Billing's rows are always their own:
// a notice about money does not say whether it means what is due today, so none takes their place.
import { useMemo } from 'react';
import { computerSel } from '@core';
import { usePageLink, useShellData, useStrings, type PixelSignName, type ShellComputer } from '@kit';
import { links as computerLinks } from '../../computers/links';
import type { Notice } from '../data';
import { needAbout } from '../needs';
import { subjectOf } from '../rowDetail';
import strings from '../strings.en.json';

export interface Beside { key: string; sign: PixelSignName; name: string; line: string; href: string; go: string }
type Request = Beside & ({ computer: ShellComputer } | { billing: 'payment' | 'renew' });

/** What a notice may call a computer's server: to compare with its words, never an address (core's routingNode). */
const serverNamesOf = (c: ShellComputer): readonly string[] => [c.server?.name, c.server?.host].filter((x): x is string => !!x);
/** Whether a notice's words are this computer on its own server. */
const onServer = (c: ShellComputer, subject: string): boolean => serverNamesOf(c).some((place) => subject === `${c.name} on ${place}`);

/** Whether Billing has a row on the matter of this notice: the notice then stands at its day, as the shell counts it (needNotices.logic.ts). */
const isBilled = (n: Notice, requests: readonly Request[]): boolean => {
  const about = needAbout(n);
  return requests.some((r) => 'billing' in r && r.billing === about);
};

/** The computers a notice tells of. Any doubt is none. */
function toldBy(n: Notice, requests: readonly Request[]): readonly Request[] {
  if (!requests.length || n.from || n.global) return [];
  if (needAbout(n) !== 'failed' && n.title !== 'Computers Expired') return [];
  const subject = subjectOf(n);
  if (!subject) return [];
  // One server that ended can take several computers with it: the notice stands for each of them.
  if (n.title === 'Computers Expired') return requests.filter((r) => 'computer' in r && r.computer.state === 'expired' && serverNamesOf(r.computer).includes(subject));
  const named = requests.filter((r) => {
    if (!('computer' in r) || !r.name || r.computer.state !== 'failed') return false;
    if (subject === r.name) return true;
    // A server the person named, whose exact name is not known, cannot be told from the notice's words.
    const { server } = r.computer;
    return subject.startsWith(`${r.name} on `) && (!server || (!!server.saved && !server.host) || onServer(r.computer, subject));
  });
  if (named.length <= 1) return named;
  const exact = named.filter((r) => 'computer' in r && onServer(r.computer, subject));
  return exact.length === 1 ? exact : [];
}

/** `rows`: what no notice tells of, so it has a row of its own. `shared`: by its id, the newest notice about each of the others, and what it
 *  stands for. `covered`: every notice about one of them or about what Billing's row says; one that is not in `shared` stands at its day. */
export function shareRequests(notices: readonly Notice[], requests: readonly Request[]): { rows: readonly Beside[]; shared: ReadonlyMap<string, readonly Beside[]>; covered: ReadonlySet<string> } {
  const timeOf = (n: Notice): number => Date.parse(n.at ?? '') || 0;
  const newest = new Map<string, Notice>();
  const covered = new Set<string>();
  for (const n of notices) {
    if (isBilled(n, requests)) covered.add(n.id);
    for (const r of toldBy(n, requests)) {
      const before = newest.get(r.key);
      if (!before || timeOf(n) > timeOf(before)) newest.set(r.key, n);
      covered.add(n.id);
    }
  }
  const shared = new Map<string, Beside[]>();
  const rows: Beside[] = [];
  for (const r of requests) {
    const notice = newest.get(r.key);
    if (notice) shared.set(notice.id, [...(shared.get(notice.id) ?? []), r]);
    else rows.push(r);
  }
  return { rows, shared, covered };
}

/** `notices`: every notice of the page; without them each request has a row of its own. */
export function useNeedsBeside(notices?: readonly Notice[]): ReturnType<typeof shareRequests> {
  const t = useStrings(strings);
  const { computers, needNotices, due } = useShellData();
  const showsComputers = !!usePageLink('computers') && needNotices !== undefined;
  return useMemo(() => {
    const down = showsComputers ? computers.filter((c) => c.state === 'failed' || c.state === 'expired') : [];
    const pays = due ? [due, ...(due.also ? [due.also] : [])] : [];
    return shareRequests(notices ?? [], [
      ...down.map((c): Request => ({ computer: c, key: `pc:${c.id}`, sign: 'computer', name: c.name, line: t(c.state === 'expired' ? 'needs.pcExpired' : 'needs.pcFailed'), href: computerLinks.item(computerSel(c)), go: t('action.openNamed', { name: c.name }) })),
      ...pays.map((p, i): Request => ({ billing: p.about ?? 'payment', key: `pay:${i}`, sign: 'wallet', name: t('needs.pay'), line: p.text, href: p.href, go: t('action.subscriptions') })),
    ]);
  }, [notices, showsComputers, computers, due, t]);
}
