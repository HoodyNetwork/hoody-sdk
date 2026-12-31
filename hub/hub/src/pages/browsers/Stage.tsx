// The chosen browser: its real window with the tabs and address it brings itself, what it is, and what is inside it.
import { useState, type ReactNode } from 'react';
import { computerSel, fixtureModeActive, portAddress } from '@core';
import {
  ActionMenu, Band, Button, HeldBand, LiveView, Row, Skeleton, WaitingScreen, formatTime,
  openOutside, showErrorToast, useGo, usePageLink, useStrings,
} from '@kit';
import { Control } from './agent/Control';
import { OwnTools } from './agent/OwnTools';
import { Area, Reading, Readings, StateWord, Term, ThingTiles } from '@kit/look';
import { Lamp } from '../../kit/chat/Lamp';
import { EmptyPicture } from '../../kit/states/EmptyPicture';
import { BrowserLiveView } from '../board/browserShare';
import { links as boardLinks, useBoardAddEntry, useInlineProgramUrls } from '../board/links';
import { links } from '../computers/links';
import { check, dismiss, picture, refreshRecording, verify } from './data';
import { useBrowserEntries } from './entries';
import { LAMP, useDoing, useTitle } from './farm';
import { Signs } from './Signs';
import { Where } from './Where';
import { targetOf, type Item } from './logic';
import { useAct } from './useAct';
import { AddressBar } from './AddressBar';
import { SampleScreen } from './SampleScreen';
import { Small } from './Small';
import { useOnScreen, useStill, useStills } from './stills';
import { StartedLine } from './inside/StartWith';
import insideStrings from './inside/strings.en.json';
import strings from './strings.en.json';
import s from './browser.module.css';

export function Stage({ at, missing, openWindow, start }: {
  at: Item | undefined; missing: boolean; openWindow: (name: string) => void; start: () => void;
}) {
  const t = useStrings(strings);
  if (missing) return <Area title={t('title')} sign="web" flush><Say title={t('missingTitle')} why={t('missing')} /></Area>;
  if (!at) return <Area title={t('checking')} sign="web" flush><div className={s.screen}><div className={s.waiting}><Skeleton rows={6} /></div></div></Area>;
  return <Live at={at} openWindow={openWindow} start={start} />;
}

function Live({ at, openWindow, start }: { at: Item; openWindow: (name: string) => void; start: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const { act, locked, running } = useAct(at);
  const entries = useBrowserEntries();
  const { save, saving } = useSavePicture(at);
  const now = useDoing()(at);
  const name = useTitle()(at);
  const lamp = LAMP[now.doing];
  const toBoard = useBoardAddEntry();
  const { entry, board } = at;
  const session = entry?.error ? undefined : entry?.session;
  const hold = entry?.hold;
  const hand = session?.handoff;
  const target = targetOf(at);
  const title = t('address', { computer: at.host.name, n: at.index });
  const display = useInlineProgramUrls('browser', at.index, target)?.shareUrl;
  const [put] = toBoard(target, { program: 'browser', session: at.index });
  const active = entry?.tabs?.find(tab => tab.active);
  const cdp = portAddress(target.project, target.container, at.index, 'cdp');
  const byCdp = !!cdp && session?.cdp === cdp + '/';
  const usable = running && !hold && !hand;
  // The window would take clicks and keys at any time. While an agent works in it, it takes none until the person takes over.
  const busy = usable && session?.visible === true && now.doing === 'works';
  const onScreen = useOnScreen(at.id);
  // Without a screen a still picture stands here: at once, then as on the wall.
  const still = useStill(at);
  useStills(running && !session?.visible ? [at] : [], still ? undefined : at.id);

  let screen: ReactNode;
  if (!at.available) screen = <WaitingScreen><Say title={t('offTitle', { name: at.host.name })} why={t('offWhy')} /></WaitingScreen>;
  else if (hold) screen = <Say title={t('unknown')} why={t('pending', { action: t(`act.${hold.action}`), name: title })} />;
  else if (entry?.error) screen = <Say title={t('unread')} why={t('readError')}
    action={<Button onPress={() => { void check(at); }} busy={entry.reading === true}>{t('again')}</Button>} />;
  else if (!session) screen = <div className={s.waiting}><Skeleton rows={6} /></div>;
  else if (session.attached) screen = <Say title={t('attachedTitle')} why={t('attached')} />;
  else if (session.state === 'stopped') screen = <WaitingScreen tone="rest"><Say title={t('stoppedTitle', { n: at.index })} why={t('stoppedHelp')} action={<Button onPress={start}>{t('start')}</Button>} /></WaitingScreen>;
  else if (session.state !== 'running') screen = <Say title={t(session.state)} why={t('phaseWhy')} action={<Button onPress={() => { void check(at); }}>{t('again')}</Button>} />;
  else if (!session.visible) screen = still?.old ? <Say title={t('stillWait')} why={t('stillOf', { name })} /> : still ? <figure className={s.still}><img src={still.url} alt={t('stillOf', { name })} /><figcaption>{t('stillFrom', { time: formatTime(still.at) })}</figcaption></figure>
    : <Say title={t('headlessTitle')} why={t('headless')}
      action={<Button icon="camera" busy={saving} isDisabled={locked} onPress={() => void save()}>{t('picture')}</Button>} />;
  // This browser was opened to see it, so it starts by itself. The bar stays usable while an agent works in the browser.
  else screen = <LiveView key={at.id} kind="browser" start="self" className={s.live} color={at.host.color} title={title} address={display}
    onBoard={board ? () => go(boardLinks.boardById(board.id)) : put?.onAction} boardLabel={board ? t('openBoard') : undefined} stay={!!hand} onPicture={locked ? undefined : save}>
    {() => <div className={s.real} inert={busy}>
      {__HUB_FIXTURES__ && fixtureModeActive() ? <SampleScreen captcha={!!hand?.challenge} approval={!!hand?.approval} site={active?.site ?? ''} />
        : <Small><BrowserLiveView key={session.generation} computer={at.computer} index={at.index} title={title} /></Small>}
    </div>}
  </LiveView>;

  return (
    <Area title={name} sign="window" flush className={s.stage}
      count={<span className={s.now}>
        <Where at={at} link />
        {running && !hold ? name !== now.words && <span className={s.now}>{lamp && <Lamp state={lamp} size={12} />}{now.words}</span> : <StateWord tone={at.tone} label={at.state} />}
      </span>}
      action={<>
        <Control at={at} />
        {at.available && <ActionMenu label={t('more')} title={title} titleIsData size="sm" items={entries(at, { openWindow, act,
          board: board ? [{ id: 'board', label: t('openBoard'), icon: 'board', onAction: () => go(boardLinks.boardById(board.id)) }] : toBoard(target, { program: 'browser', session: at.index }) })} />}
      </>}
      foot={running && !hold && byCdp && session.cdp ? <OwnTools cdp={session.cdp} /> : undefined}>
      {hold && <div className={s.band}><HeldBand text={t('pending', { action: t(`act.${hold.action}`), name: title })}
        readOnly={false} attempt={hold} overlayId="browsers-dismiss" onDismiss={() => dismiss(hold)}
        onCheck={() => verify(hold).catch(error => showErrorToast(t('readError'), error))} /></div>}
      {running && !hold && !!entry?.partial && <div className={s.band}><Band tone="warn" error={entry.partial}>{t('partial')}</Band></div>}
      {running && !hold && hand && <>
        <div className={s.yours} role="status">
          <span className={s.yoursWords}><strong>{t(hand.challenge ? 'captchaDo' : 'handoffDo', { tab: hand.tab })}</strong>
            <span>{t(hand.challenge ? 'captchaHelp' : 'handoffHelp', { time: formatTime(hand.expires) })} {t(hand.private ? 'private' : 'shared')}</span></span>
        </div>
      </>}
      {running && !hold && <div className={s.under}>
        {busy && <p className={s.both}>{now.who ? t('chatWorks', { who: now.who }) : t('bothWork')}</p>}
        <Signs at={at} row />
        {!hand && entry && <StartedLine entry={entry} isDisabled={locked} onChange={() => openWindow('startwith')} />}
      </div>}
      {/* A browser with a screen brings its own tabs and address in the picture. */}
      {usable && !session?.visible && <AddressBar at={at} openWindow={openWindow} />}
      <div className={s.screen} data-live={running && !hold && session?.visible ? '' : undefined} ref={onScreen}>{screen}</div>
    </Area>
  );
}

/** The screen has nothing to show: what is the case, and the one way on. */
export function Say({ title, why, action, picture }: { title: string; why: string; action?: ReactNode; picture?: boolean }) {
  return <div className={s.check}>{picture && <EmptyPicture icon="programs" name="browsers" size="md" />}<strong>{title}</strong><span>{why}</span>{action && <div className={s.way}>{action}</div>}</div>;
}

function useSavePicture({ entry }: Item) {
  const t = useStrings(strings);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving || !entry || entry.busy || entry.reading || entry.hold) return;
    setSaving(true);
    await picture(entry).catch(error => showErrorToast(t('saveError'), error)).finally(() => setSaving(false));
  };
  return { save, saving };
}

/** What this browser is, and the ways to its computer. */
export function About({ at }: { at: Item }) {
  const t = useStrings(strings);
  const go = useGo();
  const computerLink = usePageLink('computers');
  const { entry, host } = at;
  const session = entry?.error ? undefined : entry?.session;
  const running = session?.state === 'running';
  const target = targetOf(at);
  const terminal = portAddress(target.project, target.container, 1, 'terminal');
  const handle = computerSel(at.computer);
  return (
    <Area title={host.name} sign="computer" className={s.about}
      action={computerLink?.kind === 'hub' ? <Button size="sm" onPress={() => go(links.item(handle))}>{t('settings')}</Button> : undefined}
      foot={at.available ? <Row wrap justify="between">
        <span className={s.memoActs}>
        {terminal && <Button size="sm" onPress={() => { openOutside(terminal); }}>{t('terminal')}</Button>}
        {computerLink?.kind === 'hub' && <Button size="sm" onPress={() => go(links.desktop(handle))}>{t('desktop')}</Button>}
        </span>
      </Row> : undefined}>
      {running ? <Readings>
        <Reading value={at.time} label={t('uptime')} means={t(session.engine ?? 'chromium')} />
        <Reading value={session.count} label={t('tabsOpen', { count: session.count })} means={entry?.checkpoint === undefined ? undefined
          : <Term tip={t(entry.checkpoint ? 'saved' : 'temporary')}>{t(entry.checkpoint ? 'savedShort' : 'temporaryShort')}</Term>} />
      </Readings> : <p className={s.quiet}>{host.place}</p>}
    </Area>
  );
}

/** What this browser holds. Every tile opens a window or does one thing. */
export function Inside({ at, openWindow }: { at: Item; openWindow: (name: string) => void }) {
  const t = useStrings(strings);
  const ti = useStrings(insideStrings);
  const { act, locked, running } = useAct(at);
  const { entry } = at;
  if (!running || !entry || entry.hold || entry.session?.handoff) return null;
  const rec = entry.recording;
  const live = rec && rec.state !== 'stopped';
  const open = (id: string) => () => openWindow(id);
  return (
    <Area title={t('inside')} sign="lens"
      count={rec && t('recordState', { state: t(`rec.${rec.state}`), count: rec.eventCount })}
      action={live ? <>
        <Button size="sm" variant="ghost" isDisabled={locked} onPress={() => {
          void refreshRecording(entry).catch(error => showErrorToast(t('readError'), error));
        }}>{t('checkRecording')}</Button>
        <Button size="sm" isDisabled={locked} onPress={() => act('finish')}>{t('finish')}</Button>
      </> : undefined}>
      <ThingTiles label={t('inside')} items={[
        { id: 'signins', sign: 'key', name: ti('signins'), words: ti('signinsWords'), onPress: open('signins') },
        { id: 'save', sign: 'book', name: ti('save'), words: ti('saveWords'), onPress: open('save') },
        { id: 'identity', sign: 'account', name: ti('identity'), words: ti('identityWords'), onPress: open('identity') },
        { id: 'network', sign: 'tunnel', name: ti('network'), words: ti('networkWords'), onPress: open('network') },
        { id: 'speed', sign: 'pulse', name: ti('speed'), words: ti('speedWords'), onPress: open('speed') },
        { id: 'files', sign: 'folder', name: t('files'), words: t('filesWords'), onPress: open('files') },
        { id: 'history', sign: 'clock', name: t('history'), words: t('historyWords'), onPress: open('history') },
        { id: 'developer', sign: 'terminal', name: t('developer'), words: t('developerWords'), onPress: open('console') },
      ]} />
    </Area>
  );
}
