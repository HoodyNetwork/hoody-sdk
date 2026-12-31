// One browser in the terminal: what it does, its open pages, its address, and Stop. The page itself is a picture with clicks in it:
// one line leads to the web for that. Every change goes through the page's own guards (useAct.ts, RowWindows.tsx).
import { ActionMenu, Button, CopyButton, Handoff, HeldBand, Skeleton, Band, formatTime, showErrorToast, useGo, usePageLink, useStrings } from '@kit';
import { computerSel } from '@core';
import { Box, Text } from '@term/prim';
import { Area, StateWord } from '@kit/look';
import { links as boardLinks, useBoardAddEntry } from '../board/links';
import { links } from '../computers/links';
import { Control } from './agent/Control';
import { check, dismiss, verify } from './data';
import { useBrowserEntries } from './entries';
import { useDoing, useTitle } from './farm';
import { targetOf, type Item } from './logic';
import { openedWord } from './openedWord';
import type * as Web from './Stage';
import strings from './strings.en.json';
import { useAct } from './useAct';

export const Stage: typeof Web.Stage = ({ at, missing, openWindow, start }) => {
  const t = useStrings(strings);
  if (missing) return <Area title={t('title')} sign="web"><Say title={t('missingTitle')} why={t('missing')} /></Area>;
  if (!at) return <Area title={t('checking')} sign="web"><Skeleton rows={4} /></Area>;
  return <Live at={at} openWindow={openWindow} start={start} />;
};

function Live({ at, openWindow, start }: { at: Item; openWindow: (name: string) => void; start: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const { act, locked, running } = useAct(at);
  const entries = useBrowserEntries();
  const toBoard = useBoardAddEntry();
  const now = useDoing()(at);
  const name = useTitle()(at);
  const { entry, board } = at;
  const session = entry?.error ? undefined : entry?.session;
  const hold = entry?.hold;
  const hand = session?.handoff;
  const cdp = session?.cdp;
  const open = running && !hold;
  const title = t('address', { computer: at.host.name, n: at.index });
  const again = <Button onPress={() => { void check(at); }} busy={entry?.reading === true}>{t('again')}</Button>;

  let says = null;
  if (!at.available) says = <Say title={t('offTitle', { name: at.host.name })} why={t('offWhy')} />;
  else if (hold) says = null;
  else if (entry?.error) says = <Say title={t('unread')} why={t('readError')} action={again} />;
  else if (!session) says = <Skeleton rows={3} />;
  else if (session.attached) says = <Say title={t('attachedTitle')} why={t('attached')} />;
  else if (session.state === 'stopped') says = <Say title={t('stoppedTitle', { n: at.index })} why={t('stoppedHelp')} action={<Button onPress={start}>{t('start')}</Button>} />;
  else if (session.state !== 'running') says = <Say title={t(session.state)} why={t('phaseWhy')} action={again} />;

  return (
    <Area title={name} sign="window" count={title}
      action={at.available ? <ActionMenu label={t('more')} title={title} titleIsData size="sm" items={entries(at, { openWindow, act,
        board: board ? [{ id: 'board', label: t('openBoard'), icon: 'board', onAction: () => go(boardLinks.boardById(board.id)) }] : toBoard(targetOf(at), { program: 'browser', session: at.index }) })} /> : undefined}>
      {hold && <HeldBand text={t('pending', { action: t(`act.${hold.action}`), name: title })} readOnly={false} attempt={hold} overlayId="browsers-dismiss"
        onDismiss={() => dismiss(hold)} onCheck={() => verify(hold).catch((error: unknown) => showErrorToast(t('readError'), error))} />}
      {says}
      {open && (
        <Box dir="column" gap={1} shrink={0}>
          {!!entry?.partial && <Band tone="warn" error={entry.partial}>{t('partial')}</Band>}
          <Box dir="row" wrap gapX={2} shrink={0}>
            <StateWord tone={openedWord(now.doing)} label={now.words} />
            {now.who && <Text colour="muted">{now.who}</Text>}
            {at.time && <Text colour="muted">{[at.time, t('uptime')].join(' ')}</Text>}
          </Box>
          {hand && (
            <Box dir="column" shrink={0}>
              <Text bold>{t(hand.challenge ? 'captchaDo' : 'handoffDo', { tab: hand.tab })}</Text>
              <Text colour="muted">{[t(hand.challenge ? 'captchaHelp' : 'handoffHelp', { time: formatTime(hand.expires) }), t(hand.private ? 'private' : 'shared')].join(' ')}</Text>
            </Box>
          )}
        </Box>
      )}
      {/* Always here, drawn only while the browser is handed over: "Hand back" opens a private page again AFTER the hand-over is gone. */}
      <Box dir="row" gapX={2} shrink={0} hidden={!open || !hand}><Control at={at} /></Box>
      {open && (
        <Box dir="column" gap={1} shrink={0}>
          {!!entry?.tabs?.length && (
            <Box dir="column" shrink={0} sem={{ role: 'list', name: t('tabs') }}>
              <Text colour="muted">{t('tabs')}</Text>
              {entry.tabs.map((tab) => (
                <Box key={tab.id} dir="row" gapX={1} shrink={0} sem={{ role: 'listitem', ...(tab.active ? { current: true } : {}) }}>
                  <Text colour={tab.active ? 'acc' : 'faint'} shrink={0}>{tab.active ? '▌' : ' '}</Text>
                  <Text>{!tab.site || tab.site === 'about:blank' ? t('emptyTab') : (tab.url ?? tab.site)}</Text>
                </Box>
              ))}
            </Box>
          )}
          <Box dir="row" wrap gapX={2} shrink={0}>
            {cdp && <CopyButton secret withLabel label={t('cdp')} getValue={() => cdp} />}
            {!hand && <Button size="sm" isDisabled={locked} onPress={() => openWindow('stop')}>{t('stop')}</Button>}
            {!hand && <Button size="sm" isDisabled={locked} onPress={() => openWindow('restart')}>{t('restart')}</Button>}
          </Box>
          <Handoff size={hand ? 'block' : 'line'} reason={t('terminalHelp')} what={name} />
        </Box>
      )}
    </Area>
  );
}

export const Say: typeof Web.Say = ({ title, why, action }) => (
  <Box dir="column" shrink={0}>
    <Text bold>{title}</Text>
    <Text colour="muted">{why}</Text>
    {action && <Box dir="row" shrink={0}>{action}</Box>}
  </Box>
);

/** The way to the browser's computer. How long it runs stands above already. */
export const About: typeof Web.About = ({ at }) => {
  const t = useStrings(strings);
  const go = useGo();
  const computers = usePageLink('computers');
  if (computers?.kind !== 'hub') return <></>;
  return <Box dir="row" shrink={0}><Button size="sm" onPress={() => go(links.item(computerSel(at.computer)))}>{t('settings')}</Button></Box>;
};

/** Files, sign-ins, history and the console stand with the picture on the web: the line above leads there. */
export const Inside: typeof Web.Inside = () => null;
