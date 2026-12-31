// One app on the shelf, and what a press on it does. The whole tile is its first button: Open, or Show for one that runs.
// One that runs also has New: a second copy in a place of its own. A web app of the catalogue listens at one fixed address
// (the run kit's starter.json), so its second copy can never start: it has no New, and Show says why when pointed at. A
// coding agent that is not there has nothing to open: its button is Install, and the computer's agent does it.
import { useState } from 'react';
import { maskAddress } from '@core';
import { ActionMenu, Button, LinkButton, Tooltip, askOn, openOutside, useGo, useStrings, type MenuEntry } from '@kit';
import { StateWord } from '@kit/look';
import type { AgentBadge } from '../agents';
import { keepsApart } from '../launch/apart';
import { hrefFor } from '../launch/RowPrimary';
import { openable } from '../launch/pick';
import type { Apps } from '../launch/useApps';
import { heldOpen, type OpenApp } from '../logic';
import { useAppLogs } from './appLogs';
import { copiesOf, wordsOf } from './copies';
import { useFocusOnce } from './focusOnce';
import { installByAgent, useInstalling, useJustMissing } from './installs';
import { canStop } from './OpenedRows';
import strings from './strings.en.json';
import { appHref, type Thing } from './things';
import { TileFrame } from './TileFrame';
import s from './shelf.module.css';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** What every place that opens apps from the shelf needs. */
export interface Shelving {
  a: Apps;
  computer: string;
  /** Its id, for the link and the sign at its name. */
  cid: string | undefined;
  badges: Record<string, AgentBadge | null>;
  openAgent: (id: string) => void;
  /** Shows the app on the Board, opened first when it does not run. */
  onBoard?: ((x: Thing) => void) | undefined;
}

const works = (r: OpenApp): boolean => r.state === 'ready' || r.state === 'running';

/** Opens one more copy of an app. The launcher holds it back over a copy that is still on its way. */
export const openNew = ({ a, openAgent }: Pick<Shelving, 'a' | 'openAgent'>, x: Thing): void => (x.agent ? openAgent(x.agent.id) : a.open(x.item));

/** A web app of the catalogue listens at one fixed address: there is never a second one. */
export const onlyOne = (x: Thing): boolean => x.item?.type === 'starter' && x.item.opensIn === 'web';

/** Why no second copy can start right now, or undefined when one can. */
export const noSecond = (t: T, x: Thing, copies: readonly OpenApp[]): string | undefined => (copies.some(heldOpen) ? t('new.wait', { name: x.name }) : undefined);

/** What the computer's agent is asked, to install a coding agent. It runs on that computer: "this computer", never its name. */
export const installText = (t: T, x: Thing): string => t('view.installAsk', { name: x.name, guide: x.agent?.guide ?? '', command: x.agent?.exe ?? '' });

/** New: one more copy. One that starts with a data folder of its own (launch/apart.ts) says so when pointed at. */
export function NewButton({ x, why, busy = false, size, className, onPress }: { x: Thing; why: string | undefined; busy?: boolean; size?: 'sm' | 'md'; className?: string | undefined; onPress: () => void }) {
  const t = useStrings(strings);
  return (
    <Tooltip content={t('new.apart', { name: x.name })} isDisabled={!!why || !x.item || !keepsApart(x.item)}>
      <Button {...(size ? { size } : {})} chip={false} {...(className ? { className } : {})} busy={busy} isDisabled={!!why} {...(why ? { disabledReason: why } : {})} aria-label={t('newName', { name: x.name })} onPress={onPress}>{t('new')}</Button>
    </Tooltip>
  );
}

export function Tile({ x, first = false, focused = false, ...on }: Shelving & { x: Thing; first?: boolean; /** Its button takes the focus when it is drawn. */ focused?: boolean }) {
  const { a, badges, computer } = on;
  const t = useStrings(strings);
  const go = useGo();
  const logs = useAppLogs();
  const copies = copiesOf(a.rows, x);
  const live = copies.find(works);
  const held = live ? undefined : copies.find(heldOpen);
  // The newest copy ended with an error: the tile says so, as its row under "Opened on" does.
  const ended = copies[0]?.state === 'exited' ? copies[0].exitCode : undefined;
  const gone = !!x.agent && badges[x.agent.id] === 'missing';
  // The button said Open until this very moment: such a press leads to the app's own view, which says it is missing and has Install.
  const { turned, just } = useJustMissing();
  turned(x.key, gone);
  const unready = !!x.item && !x.item.ready;
  const why = noSecond(t, x, copies);
  const single = onlyOne(x);
  const given = useInstalling()(a.cid, x.agent?.id ?? '') && gone;
  const once = useFocusOnce(focused);
  const [menuOpen, setMenuOpen] = useState(false);
  const look = { size: 'sm' as const, className: s.main ?? '', ...once(live ? 'show' : held ? 'held' : given ? 'look' : gone ? 'install' : unready ? 'why' : 'open'), ...(first ? { variant: 'primary' as const } : {}) };
  const show = live ? hrefFor(live, 'open') : undefined;
  const board = on.onBoard;
  const main = live
    ? board ? <Button {...look} chip={false} aria-label={t('showName', { name: x.name })} onPress={() => board(x)}>{t('show')}</Button>
      : show
      ? <Tooltip content={t('new.oneAddress', { name: x.name, computer })} isDisabled={!single}><LinkButton {...look} href={show} iconEnd="external" aria-label={t('showName', { name: x.name })}>{t('show')}</LinkButton></Tooltip>
      : <LinkButton {...look} href={appHref.run(live.key)} aria-label={t('showName', { name: x.name })}>{t('show')}</LinkButton>
    : held ? <LinkButton {...look} href={appHref.run(held.key)} aria-label={t('showName', { name: x.name })}>{t('show')}</LinkButton>
      : given ? <Button {...look} chip={false} aria-label={t('lookName', { name: x.name })} onPress={() => openNew(on, x)}>{t('view.look')}</Button>
      : gone && x.agent && askOn() ? <Button {...look} chip={false} aria-label={t('installName', { name: x.name })} onPress={() => { if (just(x.key)) go(appHref.thing(x)); else installByAgent({ cid: a.cid, agent: x.agent?.id ?? '', text: installText(t, x), source: t('title') }); }}>{t('install')}</Button>
      : gone ? <LinkButton {...look} href={appHref.thing(x)} aria-label={t('installName', { name: x.name })}>{t('install')}</LinkButton>
        : unready ? <LinkButton {...look} href={appHref.thing(x)} aria-label={t('whyName', { name: x.name })}>{t('whyNot')}</LinkButton>
          : <Button {...look} chip={false} busy={a.pressed(x.item)} aria-label={t('openName', { name: x.name })} onPress={() => (board ? board(x) : openNew(on, x))}>{t('open')}</Button>;
  const menu: MenuEntry[] = [
    // As in its row under "Opened on": on a narrow card this is the only New (shelf.module.css).
    ...(live && !single ? [{ id: 'new', label: t('newName', { name: x.name }), icon: 'plus' as const, ...(why ? { isDisabled: true, disabledReason: why } : {}), onAction: () => openNew(on, x) }] : []),
    { id: 'about', label: t('about', { name: x.name }), icon: 'info', onAction: () => go(appHref.thing(x)) },
    ...(x.item && openable(x.item) && !why && !(single && live) ? [{ id: 'options', label: t('view.change'), icon: 'sliders' as const, opens: true, onAction: () => a.setOptions(x.item) }] : []),
    ...(show && board ? [{ id: 'tab', label: t('tab'), icon: 'external' as const, onAction: () => openOutside(show, { shownAs: maskAddress(show) }) }] : []),
    // Of the one that runs, else of the newest one that ended.
    ...logs(live ?? copies[0]),
    ...(live && canStop(a, live) ? [{ id: 'stop', label: t('view.stopName', { name: x.name }), icon: 'stop' as const, opens: true, onAction: () => a.setStopping(live) }] : []),
  ];
  return (
    <TileFrame first={first} runs={!!live} off={gone || unready} logo={x.agent ? [x.agent.id] : [x.item.id, x.name]} name={x.name}
      what={live ? <StateWord tone="on" label={a.t('filter.running')} /> : held ? <StateWord tone="soon" label={t('opening')} />
          : given ? <StateWord tone="soon" label={t('installing')} /> : gone ? t('missing', { what: wordsOf(t, x) }) : unready ? t('unavailable', { computer: computer || t('computer.this') })
            : ended ? <StateWord tone="bad" label={t('endedWith', { code: ended })} /> : wordsOf(t, x)}
      go={<>
        {main}
        {live && !single ? (
          <NewButton x={x} why={why} busy={a.pressed(x.item)} size="sm" className={s.new} onPress={() => openNew(on, x)} />
        ) : null}
      </>}
      menu={<ActionMenu size="sm" label={t('menuName', { name: x.name })} about={{ name: x.name, fact: wordsOf(t, x) }} items={menu} onOpenChange={setMenuOpen} />}
      menuOpen={menuOpen}
    />
  );
}
