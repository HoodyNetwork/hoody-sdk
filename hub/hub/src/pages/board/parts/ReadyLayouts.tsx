// The start of an empty Board: three ready Boards as large pictures of what opens (a press opens it), the others one press
// away. The window "Start with a ready Board" of the Boards menu offers all of them, with the computer and the Bots to choose.
import { useEffect, useRef, useState } from 'react';
import { capture, computerState, realmLabel, useComputerBots } from '@core';
import {
  Button, CardGrid, Checkbox, ComputerMark, CopyButton, Dialog, FreePlanAvailability, Icon, PixelSign, Row, SignText, TextButton, noServerYet, useComputerChoice, useContributions,
  useConversationList, useIsPhone, usePageShown, useServerStep, useShellData, type PixelSignName,
} from '@kit';
import { ThingTiles } from '@kit/look';
import { ComputerPick } from '../../../kit/pick';
import { idTail } from '../../ai/links';
import { readLiveFor } from '../addNew';
import { handleOf, type BoardComputer, type BoardComputers } from '../computers';
import { hubOrigin, newConvTile } from '../links';
import { boardTarget } from '../termSessions';
import { usePitched } from '../../noserver/links';
import { ADD_WAIT_MS } from './addLinks';
import { layoutLink, layouts, partsFor, type Arrangement, type Layout, type Part } from './arrange';
import { BoardPitch } from './BoardPitch';
import { ComputerStart } from './ComputerStart';
import { Inside } from './Inside';
import { useT as useOptionWords } from '../options/Rows.pure';
import type { Power } from './lifecycle';
import type { HeldFromLink } from './Tile';
import { prepareBrowser } from './prepareBrowser';
import { programSigns } from './programSigns';
import { useT } from './text';
import s from './ready.module.css';

const signs: Record<Part, PixelSignName> = { ...programSigns, bot: 'bot', agent: 'chat' };
const marks: Record<Layout, PixelSignName> = { site: 'web', chat: 'chat', farm: 'window', watch: 'bot', shells: 'terminal' };
const STARTS = layouts.slice(0, 3);
const OTHERS = layouts.slice(3);

export interface ReadyProps {
  initial: Layout;
  close?: () => void;
  /** Opens the window on one ready Board: where something is to be chosen first (which Bots). */
  more: (layout: Layout) => void;
  openComputer?: (() => void) | undefined;
  power: (c: BoardComputer | null) => Power | null;
  heldFrom: (power: Power | null, c: BoardComputer | null) => HeldFromLink | null;
  covered?: boolean;
  computer: BoardComputer | undefined;
  choose: (id: string) => void;
  computers: BoardComputers;
  /** Reads the further pages of a longer list: asked for when the list of computers opens. */
  readRest: () => void;
  realm: string;
  realmName: string;
  another: boolean;
  blocked: string | undefined;
  canLaunch: () => boolean;
  open: (choice: Arrangement) => Promise<void>;
}

export function ReadyLayouts(p: ReadyProps) {
  const t = useT();
  // "Open atlas in Computers", as in a tile's Options.
  const optionWords = useOptionWords();
  const phone = useIsPhone();
  const shown = usePageShown() && !p.covered;
  const describe = useComputerChoice();
  const step = useServerStep()?.mode;
  const noServer = noServerYet(step);
  const pitched = usePitched();
  const listed = useShellData().computers;
  const flags = new Map(listed.map((row) => [row.id, row.flag] as const));
  const [layout, select] = useState<Layout>(p.initial);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<Layout | null>(null);
  const pending = useRef<AbortController | null>(null);
  const c = p.computer;
  const running = !!c && computerState(c.status) === 'running';
  const hasBots = useContributions().tileViews.some((v) => v.pageId === 'bots' && v.id === 'bot');
  const chats = useConversationList(null, null);
  const origin = hubOrigin();
  const watch = !!p.close && layout === 'watch';
  const bots = useComputerBots(shown && watch && hasBots && running && c ? boardTarget(c) : null);
  const choices = (bots.bots ?? []).map((bot) => ({ ...bot, key: JSON.stringify([c?.id, bot.realm, bot.id]) }));
  // Nothing chosen yet: the first Bots stand ready, so the button works at once.
  const chosen = picked ?? choices.slice(0, 4).map((b) => b.key);
  const selected = choices.filter((b) => chosen.includes(b.key)).slice(0, 4);
  const chat = c && chats.available
    ? newConvTile(origin, { computer: handleOf(c), realm: p.realm === 'all' ? 'global' : p.realm, idEnd: idTail(c.id) }, t('picker.newConv'))
    : null;
  /** Why this one cannot open now. */
  const offOf = (id: Layout) => p.blocked ?? (!c ? t('picker.computer') : !running ? t('empty.terminalOff', { name: c.name })
    : (id === 'watch' && !hasBots) || (id === 'chat' && !chat) ? t('ready.unavailable')
    : id === 'watch' && !selected.length ? t('ready.bots') : undefined);
  const off = offOf(layout);

  useEffect(() => {
    setBusy(null);
    return () => { pending.current?.abort(); pending.current = null; };
  }, [c?.id, c?.project_id, c?.server_name, running, shown, p.realm]);

  const launch = async (id: Layout) => {
    if (offOf(id) || !c || pending.current || !shown || !p.canLaunch()) return;
    const request = new AbortController();
    const from = capture();
    pending.current = request;
    setBusy(id);
    const active = () => !request.signal.aborted;
    const parts = partsFor(id, selected.length);
    const browsers = parts.filter((part) => part === 'browser');
    try {
      const live = parts.includes('terminal') ? await readLiveFor(c, request.signal, ADD_WAIT_MS) : null;
      if (active()) await Promise.all(browsers.map((_, i) => prepareBrowser(c, i + 1, active, t, from)));
      if (active()) await p.open({ layout: id, computer: c, name: t('ready.' + id), bots: selected, chat: id === 'chat' ? chat : null, live });
    } finally {
      if (active()) { pending.current = null; setBusy(null); }
    }
  };

  // Opening the list asks for its further pages, so an open list without `rest` goes on past the most pages the Hub reads.
  const { rest, rows: listRows, complete } = p.computers;
  const more = complete || !listRows?.length || rest === 'read' ? undefined
    : rest === 'reading' ? { state: 'loading' as const }
    : rest === 'failed' ? { state: 'missing' as const, error: p.computers.error, onRetry: p.computers.retry }
    : { state: 'missing' as const };
  const picker = (
    <ComputerPick
      {...(p.close ? {} : { size: 'toolbar' as const })}
      label={t('picker.computer')}
      computers={p.computers.rows?.map((row) => {
        const choice = describe(row, p.realm === 'all' ? {} : { realm: { name: p.realmName } });
        const flag = choice.flag ?? flags.get(row.id);
        return { ...choice, ...(flag ? { flag } : {}) };
      })}
      value={c?.id}
      onChange={(id) => { setPicked(null); p.choose(id); }}
      isDisabled={!!busy}
      status={p.computers.failed ? { error: p.computers.error, onRetry: p.computers.retry } : undefined}
      onOpenChange={(open) => { if (open) p.readRest(); }}
      // Said where one looks for a computer, at the end of the list; above the Boards it would speak of a list nobody sees.
      more={more}
    />
  );
  const noComputers = (
    <>
      {!p.computers.complete && p.computers.rows?.length === 0 && <p className={s.note}>{t('picker.partial')}</p>}
      {p.computers.complete && !p.computers.rows?.length && <p className={s.note}>
        {p.realm === 'all' ? t('picker.noneAll') : t('picker.none', { realm: p.realmName })}
      </p>}
    </>
  );
  // Said before anything is pressed: nothing opens on a computer that is not running, and this starts it.
  const start = c && !running && !p.computers.failed
    ? <ComputerStart key={c.id} computer={c} power={p.power(c)} heldFrom={p.heldFrom(p.power(c), c)} onReady={p.computers.retry} />
    : null;
  const picture = (id: Layout) => {
    const parts = partsFor(id, selected.length);
    return (
      <div className={s.preview} data-layout={id} data-count={parts.length}>
        {parts.map((part, i) => {
          const name = part === 'bot' ? selected[i]?.name ?? t('picker.bots') : part === 'agent' ? t('program.agent') : id === 'farm' ? t('tile.name', { program: part, session: i + 1 }) : t('program.' + part);
          return (
            <div className={s.pane} key={i} data-part={part}>
              <div className={s.paneHead}><PixelSign name={signs[part]} size={16} /><span>{name}</span></div>
              <Inside part={part} index={i} name={c?.name ?? ''} alone={id !== 'shells'} />
            </div>
          );
        })}
      </div>
    );
  };

  if (p.close) return (
    <Dialog overlayId="board-layout" size="lg" sign="board" scene="board" title={t('ready.title')}
      why={t('ready.why')} safe={origin ? t('ready.scope') : undefined} isOpen onOpenChange={(open) => { if (!open) p.close?.(); }}
      busy={!!busy} primaryLabel={t(p.another ? 'ready.new' : 'ready.open')} primaryDisabled={!!off} primaryDisabledReason={off}
      onPrimary={() => void launch(layout)} footer={origin && <CopyButton variant="secondary" label={t('ready.copy')} text={layoutLink(layout)} />}>
      <div className={s.window}>
        {picker}
        {start}
        <div className={s.choice}>
          <ThingTiles label={t('ready.title')} items={layouts.map((id) => ({
            id, sign: marks[id], name: t('ready.' + id), words: t('ready.' + id + 'Words'), selected: layout === id,
            onPress: () => { if (!busy) select(id); },
          }))} />
          {noComputers}
          {noServer && <FreePlanAvailability compact onFollow={() => p.close?.()} />}
          {watch && hasBots && running && c && (
            // noDetails: the Bot list provides a retry and a failure flag only.
            bots.failed ? <Row wrap><span>{t('picker.botsFailed')}</span><Button onPress={bots.retry}>{t('picker.botsRetry')}</Button></Row>
              : !bots.bots ? <p className={s.note}>{t('tile.dot.loading')}</p>
              : !choices.length ? <p className={s.note}>{t('picker.noBots', { computer: c.name })}</p> : (
                <div className={s.bots} role="group" aria-label={t('ready.bots')}>
                  {choices.map((b) => {
                    const realm = realmLabel(b.realm);
                    const checked = chosen.includes(b.key);
                    return <Checkbox key={b.key} label={<SignText sign={{ pixel: 'bot' }}>{b.name}</SignText>}
                      description={realm.kind === 'alias' || realm.kind === 'short' ? realm.text : t('realm.global')}
                      isSelected={checked} isDisabled={!!busy || (!checked && selected.length >= 4)}
                      onChange={(yes) => setPicked(yes ? [...chosen, b.key] : chosen.filter((id) => id !== b.key))} />;
                  })}
                </div>
              )
          )}
          {layout === 'chat' && p.realm === 'all' && <p className={s.note}>{t('picker.convGlobal')}</p>}
          {/* A phone shows one tile at a time: here the picture would take the room of the choices. */}
          {!phone && <div role="img" aria-label={t('ready.preview') + ': ' + t('ready.' + layout)} className={s.pictured}>{picture(layout)}</div>}
        </div>
      </div>
    </Dialog>
  );

  // Every ready Board opens programs of a computer: with no server none can open. `unknown`: the check failed, said with Try again.
  if (pitched || noServer || step === 'unknown') return <BoardPitch before={<section className={s.start}><FreePlanAvailability title={t('empty.first')} /></section>} />;

  const why = STARTS.map(offOf).find((x) => x !== undefined && x !== t('ready.unavailable'));
  return (
    <section className={s.start} aria-labelledby="board-start">
      <div className={s.startHead}>
        <h2 id="board-start" className={s.startTitle}>{t('start.title')}</h2>
        {c && !p.computers.failed ? (
          <span className={s.on}>
            {t('start.on')}
            <ComputerMark color={c.color} />
            {p.openComputer ? <TextButton look="name" onPress={p.openComputer} aria-label={optionWords('panel.openComputer', { computer: c.name })}>{c.name}</TextButton> : <b>{c.name}</b>}
          </span>
        ) : picker /* the top bar chooses the computer; here only while there is none */}
      </div>
      {start}
      {noComputers}
      <CardGrid
        className={s.starts}
        label={t('start.title')}
        items={STARTS}
        keyOf={(id) => id}
        textOf={(id) => [t('ready.' + id), t('ready.' + id + 'Words'), offOf(id)].filter(Boolean).join(', ')}
        onPick={(id) => void launch(id as Layout)}
        renderCard={(id) => (
          <div className={s.startCard} data-off={offOf(id) ? '' : undefined} data-busy={busy === id ? '' : undefined}>
            <div className={s.startIn}>
              <div className={s.pictured} aria-hidden="true">{picture(id)}</div>
              <div className={s.startWords}>
                <PixelSign name={marks[id]} size={24} />
                <strong>{t('ready.' + id)}</strong>
                <span>{busy === id ? t('tile.dot.loading') : t('ready.' + id + 'Words')}</span>
                <Icon name="arrow-right" />
              </div>
            </div>
          </div>
        )}
      />
      {why && c && !start && <p className={s.note}>{why}</p>}
      <div className={s.line}>
        <span className={s.lineName}>{t('start.more')}</span>
        {OTHERS.map((id) => (
          <Button key={id} chip={false} busy={busy === id} onPress={() => { if (id === 'watch' || offOf(id)) p.more(id); else void launch(id); }}>
            <SignText sign={{ pixel: marks[id] }}>{t('ready.' + id)}</SignText>
          </Button>
        ))}
      </div>
    </section>
  );
}
