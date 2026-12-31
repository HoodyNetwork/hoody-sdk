// What a talk holds for the panel beside it, read from the one chat shape: the changes as lines, the commands that ran, the pages that were
// read on the web, and the addresses of the person's computers that were named. Nothing is asked for here.
import { hostEnv, proxyDomain, readLink } from '@core';
import { diffRows, scrubSecrets as hideKeys } from '../../agent/code';
import type { EditView, StepView } from '../../agent/source';
import { stepText } from '../../agent/stepText';
import { timerSaid } from '../../agent/timerMessage';
import { oneRecord } from '../record.pure';
import { runOf, type Run, type RunGroup } from '../run/run.pure';
import type { Chat } from '../shape';
import type { CodeLine } from './CodeLines';

export type Edit = EditView;
/** What the panel needs of a chat. */
export type SideChat = Pick<Chat, 'kind' | 'key' | 'place' | 'talk' | 'edits' | 'can'> & {
  /** Earlier changes that are not in `edits`. */
  readonly more?: number;
  /** It works now: only what comes while it does is news. */
  readonly working: boolean;
};

export const VIEWS = ['changes', 'terminal', 'browser', 'files', 'desktop', 'preview', 'about'] as const;
export type SideView = (typeof VIEWS)[number];

/** Unchanged lines kept around a change. */
const AROUND = 3;

/** An edit as lines; long unchanged stretches are left out. Only a file written whole has numbers: an edit names the text it replaced, not
 *  where in the file that stood. */
export function linesOf(e: Edit): { lines: CodeLine[]; added: number; removed: number } {
  if (!e.diff) return { lines: [], added: 0, removed: 0 };
  const d = diffRows(hideKeys(e.diff.old), hideKeys(e.diff.new));
  const near = d.rows.map((r, i) => r.t !== '=' || d.rows.slice(Math.max(0, i - AROUND), i + AROUND + 1).some((x) => x.t !== '='));
  let o = 0, n = 0;
  const lines: CodeLine[] = [];
  d.rows.forEach((r, i) => {
    if (r.t !== '+') o += 1;
    if (r.t !== '-') n += 1;
    if (near[i]) lines.push({ n: e.verb === 'edited' ? null : r.t === '-' ? o : n, text: r.s, t: r.t });
  });
  return { lines, added: d.added, removed: d.removed };
}
export const countOf = (edits: readonly Edit[]) => edits.reduce((a, e) => { const x = linesOf(e); return { added: a.added + x.added, removed: a.removed + x.removed }; }, { added: 0, removed: 0 });

/** A path under the chat's folder, without that folder. */
export const short = (path: string, folder: string): string => {
  const base = folder.replace(/\/+$/u, '') + '/';
  return folder && path.startsWith(base) ? path.slice(base.length) : path;
};


const steps = (chat: SideChat): StepView[] => oneRecord(chat.talk).flatMap((b) => (b.k === 'steps' ? b.rows.filter((r) => r.kind !== 'note') : []));
/** The commands that ran in this chat, the oldest first. */
export const commandsOf = (chat: SideChat): StepView[] => steps(chat).filter((r) => stepText(r.summary).command);
/** The same commands under the request each belongs to: the person's message before it. */
export function runsOf(chat: SideChat): RunGroup[] {
  const out: { key: string; title: string; runs: Run[] }[] = [];
  let now = { key: 'start', title: '' };
  for (const b of oneRecord(chat.talk)) {
    if (b.k === 'user') { now = { key: b.key, title: hideKeys(timerSaid(b.text, b.sender)).replace(/\s+/gu, ' ').trim().slice(0, 200) }; continue; }
    if (b.k !== 'steps') continue;
    const runs = b.rows.filter((r) => r.kind !== 'note').flatMap((r) => runOf(r) ?? []);
    if (!runs.length) continue;
    const last = out.at(-1);
    if (last?.key === now.key) last.runs.push(...runs); else out.push({ ...now, runs });
  }
  return out;
}
/** A page that was read: its address, whose site it is, and what it was opened for in the agent's own words, when it gave some. */
export interface ReadPage { readonly url: string; readonly site: string; readonly why?: string; readonly failed: boolean }
/** The pages this chat read on the web, the newest first, each once: the addresses its steps name. One that opened at any time did not fail. */
export function readPagesOf(chat: SideChat): ReadPage[] {
  const out = new Map<string, ReadPage>();
  for (const r of steps(chat).reverse()) {
    const url = r.summary ?? '';
    // One that was refused, still waits or has no known end was not read.
    if (!/^https?:\/\/\S+$/u.test(url) || (r.state !== 'ok' && r.state !== 'failed')) continue;
    const was = out.get(url), why = was?.why ?? r.ran?.purpose;
    out.set(url, { url, site: /^https?:\/\/(?:[^/?#@]*@)?(?:www\.)?([^/?#]*)/u.exec(url)?.[1] ?? '', failed: r.state === 'failed' && (was?.failed ?? true), ...(why ? { why } : {}) });
  }
  return [...out.values()];
}
export const pagesOf = (chat: SideChat): string[] => readPagesOf(chat).map((p) => p.url);

/** The web addresses of the person's computers named in its answers, the newest first. */
export function addressesOf(chat: SideChat): string[] {
  const out = new Set<string>();
  for (let i = chat.talk.length - 1; i >= 0; i -= 1) {
    const b = chat.talk[i];
    if (b?.k !== 'reply') continue;
    for (const m of b.text.matchAll(/https:\/\/[^\s<>()[\]"'`]+/gu)) {
      const url = m[0].replace(/[.,;:!?]+$/u, '');
      const read = readLink(url, { proxy: proxyDomain(), origin: hostEnv().pageAddress?.origin ?? '' });
      if (!read || read.credentials) continue;
      if (read.family === 'port' || read.family === 'alias') out.add(url);
    }
  }
  return [...out].slice(0, 8);
}

/** What there is in each tab, as a number that only grows while it works. */
export type Life = Readonly<Record<SideView, number>>;
export const lifeOf = (chat: SideChat): Life => ({
  changes: chat.edits.length, terminal: commandsOf(chat).length, preview: addressesOf(chat).length, browser: pagesOf(chat).length, files: 0, desktop: 0, about: 0,
});
