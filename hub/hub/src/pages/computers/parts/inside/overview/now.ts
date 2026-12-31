// What goes on on one computer now, from reads of its own: what waits for the person first, then what failed, the work under way,
// the programs, what is open on its desktop and in its terminals, and what runs next. A read that did not answer adds no row.
import { formatElapsed, formatRelative, hubLocale, useStrings, type PixelSignName } from '@kit';
import { chatWaits, subjectOf, targetOf, useBotActivity, useComputerBots } from '@core';
import { useMemo } from 'react';
import { chatLink } from '../../../../ai/links';
import { links as bots } from '../../../../bots/links';
import { links as schedules } from '../../../../schedules/links';
import { usePrograms, useRuntime } from '../../../data';
import { links } from '../../../links';
import { handleOf, selOf } from '../../../logic';
import type { Computer } from '../../../types';
import { useChatsOn, useNextRuns, useOpenedHere } from './reads';
import strings from './strings.en.json';

export interface NowRow {
  id: string;
  sign?: PixelSignName;
  bot?: string;
  name: string;
  line: string;
  /** The Hub's one lamp: working, needs you, failed; without one the words stand alone. */
  state?: { lamp?: 'working' | 'needs' | 'failed'; label: string };
  href: string;
}

/** `bots`: how many Bots are known to live here, listed as rows or not. */
export function useNow(c: Computer, on: boolean): { rows: NowRow[]; reading: boolean; failed: boolean; bots: number } {
  const t = useStrings(strings);
  const sel = selOf(c);
  const programs = usePrograms(c, on);
  const chats = useChatsOn(c, on);
  const open = useOpenedHere(c.id, on);
  const runtime = useRuntime(c.id, on);
  const next = useNextRuns(c, on);
  const { id, project, server } = subjectOf(c);
  const target = useMemo(() => (on && id && project && server ? targetOf({ id, project, server }) : null), [on, id, project, server]);
  const here = useComputerBots(target);
  const active = useBotActivity()?.find((x) => x.computer === c.id);
  const rows: NowRow[] = [];
  if (!on) return { rows, reading: false, failed: false, bots: 0 };

  const named = (bot: string) => here.bots?.find((b) => b.id === bot)?.name;
  const botRows = (active?.state === 'ok' ? active.bots : []).map((b) => ({
    waits: b.waits,
    row: {
      id: `bot:${b.key}`, bot: b.name, name: b.name, href: bots.item(b.key),
      line: b.at ? t('now.bot.last', { when: formatRelative(b.at) }) : t('now.bot'),
      ...(b.waits ? { state: { lamp: 'needs' as const, label: t('now.waits') } } : {}),
    } satisfies NowRow,
  }));
  const chatRows = (chats ?? []).filter((x) => x.agent !== 'bot' && (chatWaits(x) || x.state === 'running')).map((x) => {
    const waits = chatWaits(x);
    const by = x.origin ? named(x.origin.botId) : undefined;
    return {
      waits,
      row: {
        id: `chat:${x.realm}:${x.id}`, sign: 'chat' as const,
        name: (x.name ?? x.firstMessage ?? '').split('\n')[0]?.trim() || t('now.chat'),
        line: x.origin ? (by ? t('now.chat.by', { name: by }) : t('now.chat.byBot')) : t(x.claude ? 'now.chat.claude' : 'now.chat'),
        state: waits ? { lamp: 'needs' as const, label: t('now.waits') } : { lamp: 'working' as const, label: t('now.works') },
        href: chatLink({ computer: handleOf(c), realm: x.realm, sid: x.id, id: c.id }) || '/ai',
      } satisfies NowRow,
    };
  });
  const mine = programs.data?.filter((p) => !p.system) ?? [];
  const bad = (p: (typeof mine)[number]) => p.state === 'failed' || p.state === 'ended';
  // What really listens on its port ("node"), where the computer says so and it is not the program's own name again.
  const lineOf = (p: (typeof mine)[number]): string => {
    const port = p.ports[0];
    if (port === undefined) return t('now.program');
    const what = runtime.data?.yours.find((l) => l.port === port)?.program;
    return what && what !== p.name ? t('now.program.what', { what, port: String(port) }) : t('now.program.port', { port: String(port) });
  };
  const programRow = (p: (typeof mine)[number]): NowRow => ({
    id: `program:${p.id}`, sign: 'program', name: p.name, href: links.programs(sel),
    line: lineOf(p),
    state: bad(p) ? { lamp: 'failed', label: t('now.failed') } : { lamp: 'working', label: p.uptimeSeconds ? t('now.up', { for: formatElapsed(p.uptimeSeconds) }) : t('now.runs') },
  });
  rows.push(...botRows.filter((b) => b.waits).map((b) => b.row), ...chatRows.filter((x) => x.waits).map((x) => x.row));
  rows.push(...mine.filter(bad).map(programRow));
  rows.push(...chatRows.filter((x) => !x.waits).map((x) => x.row), ...mine.filter((p) => p.state === 'running').map(programRow));
  if (open?.windows.length) {
    rows.push({
      id: 'desktop', sign: 'screen', name: t('now.desktop'), href: links.desktop(sel),
      line: new Intl.ListFormat(hubLocale(), { style: 'short', type: 'unit' }).format(open.windows.slice(0, 3)),
      ...(open.viewers > 0 ? { state: { label: t('now.viewers', { count: open.viewers }) } } : {}),
    });
  }
  if (open?.terminals) {
    rows.push({
      id: 'terminals', sign: 'terminal', name: t('now.terminals', { count: open.terminals }),
      // A place of the Hub: the kit writes the address itself in place of the words of a link that leaves it.
      href: links.programs(sel),
      line: open.typedAt ? t('now.used', { when: formatRelative(open.typedAt) }) : t('now.opened'),
    });
  }
  const soon = next?.[0];
  if (soon) rows.push({ id: 'next', sign: 'clock', name: soon.name || t('now.schedule'), line: t('now.next', { when: formatRelative(soon.at) }), href: schedules.computer(sel) });
  rows.push(...botRows.filter((b) => !b.waits).map((b) => b.row));
  // Without its server or its project the programs cannot be asked for: nothing is waited for then, and it is said.
  const asks = !!id && !!project && !!server;
  return { rows, reading: programs.isPending && asks, failed: (programs.isError || !asks) && !rows.length, bots: Math.max(botRows.length, here.bots?.length ?? 0) };
}
