// The tiles' host: joins a dashboard's tiles with their sources (core), their buttons and the questions before them. The page
// here and Home use the same one, so a tile does the same wherever it stands.
// - Only a press reaches press(): a stop or restart asks first, everything else goes at once, a preview sends nothing.
import type { OwnConnection, OwnConnections } from '@core';
import { asksFirst, useDashboardActions } from '@core/dashboardActions';
import { useDashboardSources, type Behind } from '@core/dashboardSources';
import { choicesOf, ConfirmDialog, ConnectLine, DashboardTile, useDestinationHref, useStrings, type ActionId, type OwnEntry, type TileAct, type TileDoc, type TileSources } from '@kit';
import { useState, type ReactNode } from 'react';
import { Choose, type ChooseProps } from './Choose';
import strings from './strings.en.json';

export interface TileHostInput {
  tiles: readonly TileDoc[];
  own: readonly OwnEntry[];
  connections: OwnConnections;
  /** The ids of the entries something was connected to at any time, also when it was removed again: none of them shows its
   *  example any more. What is in `connections` counts by itself. Absent: none is known. */
  everConnected: readonly string[] | undefined;
  /** Keeps what was chosen behind an entry. Without it (a preview) a tile offers no choice and no button acts. */
  connect?: (own: string, to: OwnConnection) => Promise<boolean>;
  /** Asks the agent to make what answers an entry. */
  ask?: (own: string) => void;
  /** Whether `connections` is read already, and how to read it once more. */
  behind?: Behind;
  again?: () => void;
}
export interface TileHost {
  draw: (tile: TileDoc, shape?: 'strip' | 'compact') => ReactNode;
  /** One line about what the tiles wait for: while nothing at all is chosen it asks for all of it, in place of the tiles in
   *  `folded`, which are not drawn, and beside those that show an example; later it asks for what only stands as an example.
   *  In a preview it says when that comes, and the tiles stay. `lineAt`: the first tile it is about. */
  line: ReactNode;
  lineAt: string | undefined;
  folded: ReadonlySet<string>;
  /** The open question or choice: TileQuestions draws it, once, beside the tiles. */
  questions: Questions;
}

type Asked = { own: string; act: ActionId; name: string; computer: string };
/** The entries to choose for, one after the other, and where the person is. `computer`: the one of the choice before, so it is
 *  picked once for everything that is on it. */
type Choosing = { ids: readonly string[]; at: number; computer?: string };
type Forget = { own: string; act: ActionId; hold: string };

/** The entries nobody has chosen anything for, each with the first tile that needs it: that one asks, the others say so. */
function askersOf(tiles: readonly TileDoc[], sources: TileSources): ReadonlyMap<string, TileDoc> {
  const out = new Map<string, TileDoc>();
  for (const tile of tiles) for (const id of choicesOf(tile, sources)) if (!out.has(id)) out.set(id, tile);
  return out;
}

export function useTileHost({ tiles, own, connections, connect, ask, behind, again, everConnected }: TileHostInput): TileHost {
  const t = useStrings(strings);
  const open = useDestinationHref();
  const actions = useDashboardActions();
  const data = useDashboardSources(tiles, own, connections, open, actions.shown, behind, everConnected);
  // A tile that shows an example asks for nothing itself, so no other tile points to it.
  const askers = askersOf(tiles.filter((x) => !data.showsExample(x)), data.sources);
  const examples = askersOf(tiles.filter(data.showsExample), data.sources);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [forget, setForget] = useState<Forget | null>(null);

  const go = (id: string, act: ActionId): void => {
    const at = data.targetOf(id, act);
    if (at) actions.press(id, act, at);
  };
  const onAct = (a: TileAct): void => {
    switch (a.act) {
      case 'again': if (behind === 'failed') again?.(); else data.again(a.own); return;
      case 'choose': setChoosing({ ids: [a.own], at: 0 }); return;
      case 'ask': ask?.(a.own); return;
      case 'check': { const at = data.targetOf(a.own, a.do, true); if (at) actions.check(a.own, a.do, at); return; }
      case 'forget': setForget({ own: a.own, act: a.do, hold: a.hold }); return;
      case 'do': {
        if (!asksFirst(a.do)) { go(a.own, a.do); return; }
        const b = data.sources.button(a.own, a.do);
        if (b.s === 'ok') setAsked({ own: a.own, act: a.do, name: b.v.name, computer: b.v.computer ?? '' });
      }
    }
  };

  const entry = choosing ? own.find((e) => e.id === choosing.ids[choosing.at]) : undefined;
  // A choice that is made leads to the next one still open; closing the question ends them all.
  const close = (chose?: OwnConnection): void => {
    setChoosing((c) => (c && chose && c.at + 1 < c.ids.length ? { ids: c.ids, at: c.at + 1, computer: chose.computer } : null));
  };
  const waits = askers.size > 0 || examples.size > 0;
  const bare = connect !== undefined && waits && own.every((e) => connections[e.id] === undefined);
  const later = connect === undefined && waits;
  // Once something is connected each tile asks for itself, but one that shows an example cannot: the line does.
  const needs = connect ? own.filter((e) => (bare && askers.has(e.id)) || (examples.has(e.id) && (bare || !askers.has(e.id)))) : [];
  const about = (tile: TileDoc): boolean => choicesOf(tile, data.sources).some((id) => later || needs.some((e) => e.id === id));
  return {
    draw: (tile, shape) => (
      <DashboardTile
        tile={tile}
        shape={shape}
        sources={data.sources}
        onAct={connect ? onAct : undefined}
        canAsk={ask !== undefined}
        waitsFor={(id) => { const by = askers.get(id); return by && by.id !== tile.id ? by.title : undefined; }}
      />
    ),
    line: needs.length > 0 ? <ConnectLine text={t(bare && askers.size > 0 ? 'connect.line' : 'connect.examples', { list: needs.map((e) => e.says).join(' · ') })} onConnect={() => setChoosing({ ids: needs.map((e) => e.id), at: 0 })} />
      : later ? <ConnectLine text={t('connect.later')} /> : null,
    lineAt: needs.length > 0 || later ? tiles.find(about)?.id : undefined,
    folded: new Set(bare ? tiles.filter((x) => !data.showsExample(x) && choicesOf(x, data.sources).length > 0).map((x) => x.id) : []),
    questions: {
      choice: entry && connect && {
        entry,
        now: connections[entry.id],
        computer: choosing?.computer,
        step: choosing && choosing.ids.length > 1 ? { nr: choosing.at + 1, count: choosing.ids.length } : undefined,
        onClose: close,
        onChoose: (to) => connect(entry.id, to),
      },
      asked,
      onAsked: (yes) => { setAsked(null); if (yes && asked) go(asked.own, asked.act); },
      forgets: forget !== null,
      onForget: (yes) => {
        setForget(null);
        if (!yes || !forget) return;
        const at = data.targetOf(forget.own, forget.act, true);
        if (at) actions.dismiss(forget.own, forget.act, at, forget.hold);
      },
    },
  };
}

export interface Questions {
  /** The choice that is open. */
  choice?: ChooseProps;
  /** The stop or restart that waits for a yes. */
  asked: Asked | null;
  onAsked: (yes: boolean) => void;
  /** Asks whether a change that may have gone through is no longer tracked. */
  forgets: boolean;
  onForget: (yes: boolean) => void;
}
/** The questions before a choice, a stop or restart, and before a change is no longer tracked. */
export function TileQuestions({ questions: { choice, asked, onAsked, forgets, onForget } }: { questions: Questions }) {
  const t = useStrings(strings);
  const stop = asked?.act.endsWith('.stop');
  const program = asked?.act.startsWith('program.');
  const about = { name: asked?.name ?? '', computer: asked?.computer ?? '' };
  return (
    <>
      {choice && <Choose key={choice.entry.id} entry={choice.entry} now={choice.now} computer={choice.computer} step={choice.step} onClose={choice.onClose} onChoose={choice.onChoose} />}
      {asked && (
        <ConfirmDialog
          overlayId="dashboards-ask"
          isOpen
          onOpenChange={(is) => { if (!is) onAsked(false); }}
          title={stop ? t(program ? 'ask.stop.program' : 'ask.stop.computer', about) : t(program ? 'ask.restart.program' : 'ask.restart.computer', about)}
          body={stop ? t(program ? 'ask.stop.programBody' : 'ask.stop.computerBody', about) : t(program ? 'ask.restart.programBody' : 'ask.restart.computerBody', about)}
          confirmLabel={t(stop ? 'ask.stop' : 'ask.restart')}
          tone="danger"
          onConfirm={() => onAsked(true)}
        />
      )}
      {forgets && (
        <ConfirmDialog
          overlayId="dashboards-forget"
          isOpen
          onOpenChange={(is) => { if (!is) onForget(false); }}
          title={t('ask.forget.title')}
          body={t('ask.forget.body')}
          confirmLabel={t('ask.forget')}
          tone="danger"
          onConfirm={() => onForget(true)}
        />
      )}
    </>
  );
}
