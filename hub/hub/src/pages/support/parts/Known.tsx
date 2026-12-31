// What the Hub knows to be wrong while somebody asks for help: a payment that is due (Billing's own reading, as the top bar
// says it), computers of the shown realm that need a look, and on the computer in use a disk nearly full and programs that
// failed. Only what was read and seen: nothing here ever says that all is well.
import {
  computerNeedsLook, computerSel, computerStatsRoute, defineQuery, isPlainRecord, programModel, programRoutes, useCurrentComputer,
  type ProgramRow, type ProgramOverviewWire, type Target,
} from '@core';
import { formatBinaryBytes, formatPercent, formatRelative, usePageLink, useShellData, useStrings, type PixelSignName } from '@kit';
import type { PartVars, StringKey } from '@kit/strings';
import { Money } from '@shell/bar/money';
import { useEffect } from 'react';
import { links as computers } from '../../computers/links';
import { logsLinkFor } from '../../logs/links';
import { links as programs } from '../../programs/links';
import { computerNote, type Along } from '../along.pure';
import type { Category } from '../logic';
import strings from '../strings.en.json';

export interface KnownThing {
  readonly id: string;
  readonly sign: PixelSignName;
  /** failed: it stopped by itself. needs: only the person can settle it. */
  readonly state: 'failed' | 'needs';
  readonly title: string;
  /** The title in parts, so that its computer stands in it with its sign: the key, its values, and the computer for `name`. */
  readonly says?: { readonly key: StringKey<typeof strings>; readonly vars?: PartVars; readonly computer: { readonly id: string; readonly name: string } };
  readonly line: string;
  /** The way to the thing itself. */
  readonly way?: { readonly href: string; readonly label: string };
  /** What an agent on the computer in use is asked, where one can help. */
  readonly ask?: string;
  /** The ticket about it. */
  readonly category: Category;
  readonly along: readonly Along[];
}

/** So many stand on the page and in the window New ticket. */
export const KNOWN_MAX = 3;
/** From this share of the disk on it is called nearly full. */
const DISK_FULL = 0.9;
const REFRESH_MS = 60_000;

const overview = defineQuery<ProgramOverviewWire, ProgramOverviewWire, Target | undefined>(programRoutes.overview, { input: () => ({ index: 1 }) });
const FAILED = new Set<ProgramRow['state']>(['fatal', 'restarting', 'ended', 'failed']);

const stats = defineQuery<unknown, { used: number; most: number } | null, string>(computerStatsRoute, {
  input: (id) => ({ params: { id } }),
  select: (raw) => {
    const at = (v: unknown, key: string): unknown => (isPlainRecord(v) ? v[key] : undefined);
    const root = at(at(at(raw, 'data'), 'disk'), 'root');
    const used = at(root, 'usage'), most = at(root, 'total');
    return typeof used === 'number' && typeof most === 'number' && most > 0 ? { used, most } : null;
  },
});

/** What Billing says is due; `about`: money, or auto-renew that is off. */
interface DueSaid { text: string; href: string; about?: 'payment' | 'renew' }

/** `reading`: a first read of the computer in use is still out, so more may be known in a moment. */
function useKnown(due: DueSaid | undefined): { readonly known: readonly KnownThing[]; readonly reading: boolean } {
  const t = useStrings(strings);
  const shell = useShellData();
  const target = useCurrentComputer();
  const here = shell.computers.find((c) => c.id === target?.container.id);
  const on = here?.running === true;
  const programRead = overview.use(undefined, { enabled: on, refetchInterval: REFRESH_MS });
  const diskRead = stats.use(here?.id ?? '', { enabled: on, refetchInterval: REFRESH_MS });
  const seesLogs = usePageLink('logs') !== null;
  const seesPrograms = usePageLink('programs') !== null;
  const seesComputers = usePageLink('computers') !== null;
  const seesBilling = usePageLink('billing') !== null;

  const out: KnownThing[] = [];
  if (due) {
    // Billing says "Low · 1 unpaid server": what is low is its own page's matter. What it says of a server that stops begins with
    // the server's name, and that stays whole.
    const text = due.about !== 'renew' && due.text.includes(' · ') ? due.text.slice(due.text.indexOf(' · ') + 3) : due.text;
    out.push({
      id: 'due', sign: 'wallet', state: 'needs', title: t('known.due'), line: text, category: 'billing',
      ...(seesBilling ? { way: { href: due.href, label: t('known.due.way') } } : {}),
      along: [{ sign: 'wallet', name: t('along.payment'), line: text, kind: 'Payment' }],
    });
  }
  for (const c of shell.computers) {
    const standing = c.lifecycle;
    if (!standing || !computerNeedsLook({ status: standing === 'expired' ? 'stopped' : standing, server_expired: standing === 'expired' })) continue;
    const word = t(standing === 'expired' ? 'known.computer.expired' : standing === 'reinstalled' ? 'known.computer.reinstalled' : standing === 'failed' ? 'known.computer.failed' : 'known.computer.look');
    out.push({
      id: `computer-${c.id}`, sign: 'computer', state: standing === 'failed' ? 'failed' : 'needs', title: t('known.computer', { name: c.name }), says: { key: 'known.computer', computer: { id: c.id, name: c.name } }, line: word, category: 'computers',
      ...(seesComputers ? { way: { href: computers.item(computerSel({ id: c.id, name: c.name })), label: t('known.computer.way', { name: c.name }) } } : {}),
      along: [{ sign: 'computer', name: t('along.computer'), line: computerNote(c), kind: 'Computer' }],
    });
  }
  if (here && on) {
    const name = here.name;
    const computer = { id: here.id, name };
    const sel = computerSel({ id: here.id, name });
    const place: Along = { sign: 'computer', name: t('along.computer'), line: computerNote(here), kind: 'Computer' };
    const disk = diskRead.data;
    if (disk && disk.used / disk.most >= DISK_FULL) {
      const share = `${formatPercent(Math.floor((disk.used / disk.most) * 100))}%`;
      const line = t('known.disk.line', { left: formatBinaryBytes(Math.max(0, disk.most - disk.used)), size: formatBinaryBytes(disk.most) });
      out.push({
        id: 'disk', sign: 'disk', state: 'needs', title: t('known.disk', { name, share }), says: { key: 'known.disk', vars: { share }, computer }, line, category: 'computers',
        ...(seesComputers ? { way: { href: `${computers.item(sel)}&tab=storage`, label: t('known.disk.way') } } : {}),
        ask: t('known.disk.ask', { share }),
        along: [place, { sign: 'disk', name: t('along.disk'), line: `${share} full, ${line}`, kind: 'Disk' }],
      });
    }
    const failed = (programRead.data === undefined ? [] : (programModel(programRead.data)?.rows ?? [])).filter((r) => FAILED.has(r.state));
    const room = Math.max(1, KNOWN_MAX - out.length);
    const single = failed.length <= room ? failed : failed.slice(0, room - 1);
    for (const p of single) out.push(programThing(p));
    const rest = failed.slice(single.length);
    if (rest.length > 0) {
      const names = rest.map((p) => p.name).join(', ');
      out.push({
        id: 'programs', sign: 'program', state: 'failed', title: t(single.length > 0 ? 'known.programsMore' : 'known.programs', { count: rest.length, name }), says: { key: single.length > 0 ? 'known.programsMore' : 'known.programs', vars: { count: rest.length }, computer }, line: names, category: 'computers',
        ...(seesPrograms ? { way: { href: programs.list, label: t('known.programs.way') } } : {}),
        ask: t('known.programs.ask', { names }),
        along: [place, { sign: 'program', name: t('along.programs'), line: rest.slice(0, 3).map(programNote).join('; '), kind: 'Program' }],
      });
    }
    function programThing(p: ProgramRow): KnownThing {
      return {
        id: `program-${p.key}`, sign: 'program', state: 'failed', title: t('known.program', { program: p.name, name }), says: { key: 'known.program', vars: { program: p.name }, computer }, line: programLine(p), category: 'computers',
        ...(seesLogs ? { way: { href: logsLinkFor({ computer: sel, program: p.id }), label: t('known.program.way') } }
          : seesPrograms ? { way: { href: programs.program(p.id), label: t('known.programs.way') } } : {}),
        ask: t('known.program.ask', { program: p.name }),
        along: [place, { sign: 'program', name: t('along.program'), line: programNote(p), kind: 'Program' }],
      };
    }
  }
  return { known: out.slice(0, KNOWN_MAX), reading: programRead.isLoading || diskRead.isLoading };

  function programLine(p: ProgramRow): string {
    const exit = p.exitCode ?? p.stop?.exit ?? null;
    const why = p.state === 'restarting' ? t('known.program.restarting') : p.state === 'fatal' || p.state === 'failed' ? t('known.program.noStart') : exit !== null ? t('known.program.exit', { n: exit }) : t('known.program.ended');
    return p.stop?.at != null ? t('known.program.when', { why, when: formatRelative(p.stop.at) }) : why;
  }
}

/** What Support is told of a program, in English. */
function programNote(p: ProgramRow): string {
  const exit = p.exitCode ?? p.stop?.exit ?? null;
  const at = p.stop?.at != null ? `, stopped ${new Date(p.stop.at).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
  return `${p.name}, ${p.state === 'restarting' ? 'keeps restarting' : p.state === 'ended' ? 'ended with an error' : 'could not start'}${exit !== null ? `, exit code ${exit}` : ''}${at}`;
}
/** Billing's part says nothing while it loads: the first look waits this long for it, and at most LOOK_MOST for all of it. */
const LOOK_LEAST = 250;
const LOOK_MOST = 1200;
/** Only the first look of a load is waited for: later ones answer from what is kept. */
let looked = false;

function Read({ due, onKnown, onLooked }: { due: DueSaid | undefined; onKnown: (known: readonly KnownThing[]) => void; onLooked: () => void }) {
  const { known, reading } = useKnown(due);
  const now = JSON.stringify(known);
  useEffect(() => onKnown(JSON.parse(now) as readonly KnownThing[]), [now, onKnown]);
  useEffect(() => {
    const done = () => { looked = true; onLooked(); };
    if (looked) { done(); return undefined; }
    const wait = setTimeout(done, reading ? LOOK_MOST : LOOK_LEAST);
    return () => clearTimeout(wait);
  }, [reading, onLooked]);
  return null;
}

/** Whether the first look is over already, for the page's first draw. */
export const hasLooked = (): boolean => looked;

/** Tells the page what is known to be wrong, at most KNOWN_MAX things. It draws nothing and holds nothing up: Billing's part
 *  loads by itself, and what somebody types meanwhile stays where it is. `onKnown` is a state setter, `onLooked` a kept function: the
 *  first look is over, so what stands under it moves no more. */
export function Known({ onKnown, onLooked }: { onKnown: (known: readonly KnownThing[]) => void; onLooked: () => void }) {
  return <Money>{({ due }) => <Read due={due} onKnown={onKnown} onLooked={onLooked} />}</Money>;
}
