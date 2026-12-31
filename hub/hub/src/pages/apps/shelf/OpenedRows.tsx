// Opened apps as rows: the app, how it is (with the reason when it stopped with an error), its next step as a button
// (Show, Start again, or what its state asks for: Check again, Options, Open again from Files), and the rest in its menu.
// A press on the row leads to the app's own view.
import { ActionMenu, Button, LinkButton, Tooltip, When, useGo, usePageLink, useStrings, type MenuEntry } from '@kit';
import { Rows, StateWord, ThingRow, type ThingState } from '@kit/look';
import { useState } from 'react';
import { LIVE, useFixtureBoard } from '../data';
import { LINK_ACTIONS, cellActionOf, hrefFor } from '../launch/RowPrimary';
import type { Apps } from '../launch/useApps';
import { heldOpen, marked, type OpenApp } from '../logic';
import { boardOffer } from '../parts/board';
import { isOpening } from '../parts/live';
import { ACTION_KEY, launchOf, opensWord } from '../parts/words';
import { AppLogo } from './AppLogo';
import { useAppLogs } from './appLogs';
import { copiesOf } from './copies';
import { useFocusOnce } from './focusOnce';
import { NoteWay } from './NoteWay';
import s from './shelf.module.css';
import strings from './strings.en.json';
import { noSecond, onlyOne, openNew, type Shelving } from './Tile';
import { appHref, type Thing } from './things';

const STATE: Record<ReturnType<typeof launchOf>['tone'], ThingState['tone']> = { ok: 'on', busy: 'soon', warn: 'unsure', bad: 'bad', off: 'off' };

/** The thing a row of the opened apps is, when the shelf has it. */
export const thingOf = (things: readonly Thing[], r: OpenApp): Thing | undefined => things.find((x) => (x.agent ? r.agent === x.agent.id : r.catalogId === x.key));

/** Stop and Restart need a launch the computer knows, and no other change of it on its way. */
const reachable = (a: Apps, r: OpenApp): boolean =>
  (r.state === 'running' || r.state === 'ready' || r.state === 'started' || r.state === 'unknown') && (!LIVE || a.snap.runs.has(r.key)) && (a.snap.patches.get(r.key)?.busy ?? 'check') === 'check';
/** A record that names another launch is only checked, never stopped. */
export const canStop = (a: Apps, r: OpenApp): boolean => reachable(a, r) && r.code !== 'foreign_record';
/** A Files launch restarts only through its plan, and never while it is held. */
export const canRestart = (a: Apps, r: OpenApp): boolean => reachable(a, r) && !(marked(r) && (!r.planned || heldOpen(r)));

/** A press in a row that was refused (a stop, a restart, a removal) is said in that row. Its place is there before its words:
 *  a screen reader reads what comes into a live region, not always one that comes with its words. */
export function RowSaid({ a, r }: { a: Apps; r: OpenApp }) {
  const note = a.noteOf(r);
  return <>
    <span className={s.whole} role="status" /* reason: one line on the last press in this row, no outcome or retry of its own */>{note ? <span>{a.t(`note.${note}` as 'note.held')}</span> : null}</span>
    <NoteWay a={a} r={r} />
  </>;
}

/** `full`: a row also says where it opened and when. `seeOpen`: what "See open apps" does on the list of them all. `focus`: the row
 *  (its app's key) whose button takes the focus as the list is first drawn. */
export function OpenedRows({ rows, things, full = false, label, seeOpen, focus, ...on }: Shelving & { rows: readonly OpenApp[]; things: readonly Thing[]; full?: boolean; label?: string; seeOpen?: () => void; focus?: string | undefined }) {
  const [focusRow] = useState(focus);
  const once = useFocusOnce(focus !== undefined);
  // A row left out of a drawing (words typed, a state chosen, one behind "more") has lost its turn: drawn again later, it takes nothing.
  if (!rows.some((r) => r.key === focusRow)) once('');
  const { a, computer } = on;
  const t = useStrings(strings);
  const go = useGo();
  const logs = useAppLogs();
  const board = usePageLink('board');
  const fxBoard = useFixtureBoard();
  return (
    <Rows {...(label ? { label } : {})}>
      {rows.map((r) => {
        const v = launchOf(r, a.rows);
        const x = thingOf(things, r);
        const key = `short.${v.key}` as 'short.st.ready';
        const word = r.state === 'exited' && r.exitCode ? t('endedWith', { code: r.exitCode }) : v.key === 'st.ready' ? a.t('filter.running') : a.t(key) === key ? a.t('short.fail') : a.t(key);
        const live = r.state === 'ready' || r.state === 'running';
        const busy = a.snap.patches.get(r.key)?.busy !== undefined;
        const show = live ? hrefFor(r, 'open') : undefined;
        const again = !live && (v.primary === 'openAgain' || v.primary === 'retry' || v.more.includes('openAgain')) && !heldOpen(r);
        const act = live || again ? null : cellActionOf(r, v, a.seeOpen);
        const href = act && LINK_ACTIONS.has(act) ? hrefFor(r, act) : undefined;
        const takes = r.key === focusRow ? once(show ? 'show' : again ? 'again' : (act ?? '')) : {};
        const why = x && live ? noSecond(t, x, copiesOf(a.rows, x)) : undefined;
        const offer = board?.kind !== 'hub' ? null : LIVE ? boardOffer(r, a.snap.runs.get(r.key), a.live.target, isOpening(r.key)) : (fxBoard[r.key] ?? null);
        const menu: MenuEntry[] = [
          ...(x && live && !onlyOne(x) ? [{ id: 'new', label: t('newName', { name: x.name }), icon: 'plus' as const, ...(why ? { isDisabled: true, disabledReason: why } : {}), onAction: () => openNew(on, x) }] : []),
          ...(offer && 'to' in offer ? [{ id: 'board', label: t('view.board'), icon: 'board' as const, onAction: () => go(offer.to) }]
            : offer ? [{ id: 'board', label: t('view.board'), icon: 'board' as const, isDisabled: true, disabledReason: a.t('board.cantTile'), onAction: () => undefined }] : []),
          ...(canRestart(a, r) ? [{ id: 'restart', label: a.t(r.asksCode ? 'act.restart' : 'menu.restart'), icon: 'reload' as const, onAction: () => void a.restart(r) }]
            : reachable(a, r) && marked(r) && !r.planned ? [{ id: 'files', label: a.t('act.files'), icon: 'files' as const, onAction: () => a.act(r, 'files') }] : []),
          ...logs(r),
          ...(canStop(a, r) ? [{ id: 'stop', label: t('view.stopName', { name: r.name }), icon: 'stop' as const, opens: true, onAction: () => a.setStopping(r) }] : []),
          // Only an unsettled opening asks back (useApps askForget); the others leave the list at once.
          { id: 'forget', label: t(heldOpen(r) ? 'view.untrack' : 'view.forget'), icon: 'trash', tone: 'danger', ...(heldOpen(r) ? { opens: true } : {}), onAction: () => a.askForget(r) },
        ];
        return (
          <ThingRow key={r.key} name={r.name} mark={<AppLogo names={[r.agent, r.catalogId, r.name]} size={24} />} href={appHref.run(r.key)}
            line={<>
              {full ? <><span data-runs=""><StateWord tone={STATE[v.tone]} label={word} /></span> · {opensWord(a.t, r.opensIn)} · <When at={r.startedAt} /></> : <span className={s.whole} data-runs=""><StateWord tone={STATE[v.tone]} label={word} /></span>}
              <RowSaid a={a} r={r} />
            </>}
            actions={<>
              {show ? <Tooltip content={t('new.oneAddress', { name: r.name, computer })} isDisabled={!x || !onlyOne(x)}><LinkButton size="sm" {...takes} href={show} iconEnd="external" aria-label={t('showName', { name: r.name })}>{t('show')}</LinkButton></Tooltip>
                : again ? <Button size="sm" {...takes} chip={false} busy={busy} aria-label={t('againName', { name: r.name })} onPress={() => a.act(r, 'openAgain')}>{t('again')}</Button>
                  : act && href ? <LinkButton size="sm" {...takes} href={href} iconEnd="external">{a.t(ACTION_KEY[act] as 'act.open')}</LinkButton>
                    : act && !LINK_ACTIONS.has(act) ? <Button size="sm" {...takes} chip={false} busy={busy} onPress={() => (act === 'apps' && seeOpen ? seeOpen() : a.act(r, act))}>{a.t(ACTION_KEY[act] as 'act.open')}</Button> : null}
              <ActionMenu size="sm" label={t('menuName', { name: r.name })} about={{ name: r.name, fact: word }} items={menu} />
            </>} />
        );
      })}
    </Rows>
  );
}
