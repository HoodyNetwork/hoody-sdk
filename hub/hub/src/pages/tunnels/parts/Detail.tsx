// The tunnel inspector shows one address and its session.
// The peer stays masked until Show and is absent for shared access.
import { hostEnv, type ComputerShownState } from '@core';
import { AddressField, AddressText, Band, Button, CodeLine, ComputerStatePill, CopyButton, CountryFlag, DetailPage, Disclosure, FaqLink, Facts, InlineActions, Notice, PixelSign, QrButton, SettingRow, Stack, StatusPill, SubSection, TextButton, When, Why, formatNumber, formatRelative, openOutside, useStrings, type Fact, type MenuEntry, type RowActionEntry } from '@kit';
import { Area, Areas } from '@kit/look';
import { useState } from 'react';
import type { SessionDisconnect } from '../disconnect';
import { pageFaq } from '../faq';
import { hostPort, maskIp, shortSession, type SessionGroup, type TunnelRow } from '../logic';
import { useLinkWho } from '../../computers/links';
import strings from '../strings.en.json';
import { accessActions } from './access';
import { Line } from './Row';
import s from './Tunnels.module.css';

/** Navigation callbacks for actions available from a tunnel row's inspector. */
export interface DetailLinks {
  board?: ((port: number) => void) | undefined;
  /** The entry "Logs" of one shared port (logs/links.ts): the calls to its web address. */
  logs?: ((port: number) => readonly RowActionEntry[]) | undefined;
  alias?: ((port: number) => void) | undefined;
  access?: (() => void) | undefined;
  keys?: (() => void) | undefined;
}

/** Props for the tunnel detail inspector. */
export interface DetailProps {
  row: TunnelRow;
  group?: SessionGroup;
  /** The row's address: the web address (EXPOSE) or host:port inside the computer (PULL); '' for none. */
  address: string;
  /** The computer's name. */
  computer: string;
  /** The computer's flag, its state and the way to it (the web page's own line). */
  on?: { id: string; flag: string | null; state: ComputerShownState; open?: (() => void) | undefined };
  /** A reconnecting listener: when this tab first saw it. */
  seen: number | null;
  /** An account session (the connection address may show). */
  showPeer: boolean;
  links: DetailLinks;
  resetKey: string;
  /** The last refresh failed: the snapshot timestamp shown in the header pill (the warning band lives once at page level). */
  stale?: { at: number } | null;
  /** The row's session can be disconnected: its state, the press (opens the confirm), Check
   *  again, and Disconnect again (opens the warned confirm for the hold shown). */
  disconnect?: SessionDisconnect & { onDisconnect: () => void; onAgain: (hold: string) => void; onCheck: () => void };
}

/** Inspector detail for one shared tunnel address and its parent session. */
export function Detail({ row, group, address, computer, on, seen, showPeer, links, resetKey, stale = null, disconnect }: DetailProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  // The connection address Show was pressed for, not a yes or no: the inspector stays open while the device drops and
  // comes back, and one that comes back from another address is masked until asked again.
  const [shownPeer, setShownPeer] = useState<string | null>(null);
  const port = row.port;
  const name = { name: computer };
  const kind = t(`kind.${row.kind}`, name);
  const title =
    port === null
      ? kind
      : row.kind === 'pull'
        ? t('detail.titlePull', { port, ...name })
        : t('row.title', { port, kind });
  const peer = showPeer ? (group?.session.peer ?? null) : null;
  const shown = peer !== null && shownPeer === peer;
  const sessionId = group?.id ?? row.sessionId ?? null;
  const sessionTip = sessionId ? t('group.sessionShort', { id: shortSession(sessionId) }) : undefined;

  const facts: Fact[] = group
    ? [
        { label: t('fact.streams'), value: formatNumber(group.session.streams) },
        ...(group.session.protocol ? [{ label: t('fact.protocol'), value: group.session.protocol, mono: true }] : []),
      ]
    : [];

  const d = disconnect;
  const dState = d?.state ?? 'idle';
  const check = d ? <TextButton onPress={d.onCheck} isDisabled={d.checking}>{t('disc.check')}</TextButton> : undefined;
  const hold = d?.again;
  const pendingActions =
    d && hold ? (
      <>
        {check}
        <TextButton onPress={() => d.onAgain(hold)}>{t('disc.again')}</TextButton>
      </>
    ) : (
      check
    );
  // What happened to the session's disconnect, at the top with the other notes (never in the button row).
  const discBand =
    !d || dState === 'idle' ? null : dState === 'sending' || dState === 'closing' ? (
      <Band tone="neutral" size="table">{t('disc.closing.line')}</Band>
    ) : dState === 'still' ? (
      <Band tone="warn" size="table" actions={check} /* noDetails: the kit accepted the disconnect; the session is just still listed */>
        {t('disc.still.line')}
      </Band>
    ) : dState === 'pending' ? (
      <Band tone="neutral" size="table" actions={pendingActions}>
        {t(hold ? 'disc.pending.listed' : 'disc.pending.line')}
      </Band>
    ) : dState === 'already' ? (
      <Band tone="neutral" size="table">{t('disc.already.line')}</Band>
    ) : d.notSent ? (
      <Band tone="warn" size="table" error={d.error}>
        {t('disc.notSent.line')}
      </Band>
    ) : (
      <Band tone="danger" size="table" error={d.error}>
        {t('disc.failed.line')}
      </Band>
    );

  const browser = hostEnv().browserPage === true;
  const web = row.kind === 'expose' && port !== null;
  const log = (web && links.logs?.(port)) || [];
  const openLog = log.find((x) => x !== '-');
  const who = useLinkWho(on?.id, port, web);
  const topMenu: MenuEntry[] = [
    ...(address ? [{ id: 'copy', label: t('action.copy'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
    ...(web && links.board ? [{ id: 'board', label: t('action.board'), icon: 'board' as const, onAction: () => port !== null && links.board?.(port) }] : []),
    ...log,
    ...(web && links.alias ? [{ id: 'alias', label: t('action.alias'), icon: 'link' as const, onAction: () => port !== null && links.alias?.(port) }] : []),
    ...(sessionId ? [{ id: 'copy-session', label: t('detail.copySession'), icon: 'copy' as const, copy: sessionId, onAction: () => undefined }] : []),
  ];
  const menu: MenuEntry[] = [
    ...topMenu,
    ...(d?.canSend && topMenu.length > 0 ? ['-' as const] : []),
    ...(d?.canSend ? [{ id: 'disconnect', label: t('disc.menu'), icon: 'x' as const, tone: 'danger' as const, opens: true, onAction: d.onDisconnect }] : []),
  ];
  // The web address's access links: the buttons under the sentence that says who can open it (one or two).
  const accessActs = accessActions(t, links.access, links.keys);
  const notes =
    discBand || (row.reconnecting && seen !== null) ? (
      <>
        {discBand}
        {row.reconnecting && seen !== null && (
          <Band tone="neutral" size="table" actions={<FaqLink item={byId.reconnecting}>{t('held.more')}</FaqLink>}>
            {/* A terminal's moment is a box of its own: there it carries the whole sentence, which then wraps as one. */}
            {browser ? <>{t('held.linePrefix')} <When at={seen} />{t('sentenceEnd')}</> : <When at={seen} text={`${t('held.linePrefix')} ${formatRelative(seen)}${t('sentenceEnd')}`} />}
          </Band>
        )}
      </>
    ) : undefined;
  // Words only: the terminal's tip reads the pill's text, and a component inside it has none. The same words as the web's
  // pill: `status.asOf` is made for a clock time.
  const staleWords = stale ? `${t('status.asOfPrefix')} ${formatRelative(stale.at)}` : '';

  const placed = browser && port !== null && address !== '';
  const statePill = stale && !browser ? (
      <StatusPill tone="neutral" {...(sessionTip ? { tip: sessionTip } : {})}>
        {staleWords}
      </StatusPill>
    ) : stale ? (
      <StatusPill tone="neutral" {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('status.asOfPrefix')} <When at={stale.at} />
      </StatusPill>
    ) : dState === 'sending' || dState === 'closing' ? (
      <StatusPill tone="warn" dot {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('disc.closing')}
      </StatusPill>
    ) : dState === 'still' ? (
      <StatusPill tone="warn" {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('disc.still')}
      </StatusPill>
    ) : dState === 'pending' ? (
      <StatusPill tone="neutral" {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('disc.pending')}
      </StatusPill>
    ) : dState === 'already' ? (
      <StatusPill tone="neutral" {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('disc.already')}
      </StatusPill>
    ) : dState === 'failed' ? (
      <StatusPill tone={d?.notSent ? 'warn' : 'danger'} {...(sessionTip ? { tip: sessionTip } : {})}>
        {t(d?.notSent ? 'disc.notSent' : 'disc.failed')}
      </StatusPill>
    ) : row.reconnecting ? (
      <StatusPill tone="warn" dot {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('status.reconnecting')}
      </StatusPill>
    ) : (
      <StatusPill tone="ok" dot {...(sessionTip ? { tip: sessionTip } : {})}>
        {t('status.connected')}
      </StatusPill>
    );

  // Two cards: the address with who can open it, then the device behind it. One kind of line all through: its sign, its name,
  // what it says under it, and its button at the one right edge.
  const reach = placed ? (
    <Area title={kind} sign={web ? 'web' : 'lock'}>
      <div>
        <div className={s.top}>
          {statePill}
          <span className={s.who}>{web ? who : t('reach.pull', { name: computer })}</span>
          {web && links.access ? <Button size="sm" chip={false} aria-label={t('access.settings')} onPress={links.access}>{t('open.whoGo')}</Button> : null}
        </div>
        <div className={s.address}>
          {web ? <AddressText url={address} className={s.url} /> : <bdi dir="ltr" className={s.url}>{address}</bdi>}
          <span className={s.lineActs}>
            <CopyButton text={address} label={t('action.copy')} />
            {web ? <>
              <Button size="sm" iconEnd="external" isDisabled={row.reconnecting} {...(row.reconnecting ? { disabledReason: t('open.away') } : {})} onPress={() => openOutside(address)}>{t('open.go')}</Button>
              <QrButton url={address} name={t('web.label', { port })} size="sm" resetKey={resetKey} />
            </> : null}
          </span>
        </div>
        {on ? <Line sign="computer" label={t('open.computer')} value={<span className={s.where}><CountryFlag code={on.flag} computer={on.id}>{computer}</CountryFlag><ComputerStatePill state={on.state} id={on.id} /></span>}>
          {on.open ? <Button size="sm" chip={false} onPress={on.open}>{t('open.computerGo')}</Button> : null}
        </Line> : null}
        {web && links.alias ? <Line sign="sign" label={t('open.name')} value={t('open.nameNone')}><Button size="sm" chip={false} onPress={() => links.alias?.(port)}>{t('open.nameGo')}</Button></Line> : null}
        {web && links.board ? <Line sign="board" label={t('open.board')} value={t('open.boardWhy')}><Button size="sm" chip={false} onPress={() => links.board?.(port)}>{t('action.board')}</Button></Line> : null}
        {web && openLog ? <Line sign="logs" label={t('open.visits')} value={t('open.visitsWhy', { name: t('row.port', { port }) })}><Button literal size="sm" chip={false} onPress={openLog.onAction}>{openLog.label}</Button></Line> : null}
        {web && links.keys ? <Line sign="key" label={t('open.keys')} value={t('open.keysWhy')}><Button size="sm" chip={false} onPress={links.keys}>{t('access.keys')}</Button></Line> : null}
        {web ? <div className={s.whyLine}><Why question={t('note.title')} faq={{ item: byId.notLoading, label: t('note.more') }}>{t('note.why', name)}</Why></div> : null}
      </div>
    </Area>
  ) : null;
  const device = (
    <Area title={t('open.device')} sign="laptop">
      <div>
        {peer ? (
          <Line sign="map" label={t('open.device.label')} value={shown ? peer : maskIp(peer)}>
            <Button size="sm" chip={false} aria-label={t(shown ? 'from.hideLabel' : 'from.showLabel')} onPress={() => setShownPeer(shown ? null : peer)}>{t(shown ? 'from.hide' : 'from.show')}</Button>
          </Line>
        ) : null}
        <Line sign="clock" label={t('open.held')} value={t('open.heldWhy')} />
        {d?.canSend ? <Line sign="door" label={t('open.end')} value={t('open.endWhy')}><Button size="sm" variant="danger" onPress={d.onDisconnect}>{t('disc.action')}</Button></Line> : null}
        {/* What only a programmer asks for: folded, never beside what one can do. */}
        {group ? (
          <div className={s.whyLine}>
            <Disclosure title={t('open.details')}>
              <Line sign="pulse" label={t('open.streams')} tip={t('open.streamsTip')} value={group.maxStreams === null ? formatNumber(group.session.streams) : t('open.streamsOf', { count: formatNumber(group.session.streams), max: formatNumber(group.maxStreams) })} />
              {group.session.protocol ? <Line sign="plug" label={t('fact.protocol')} tip={t('open.protocolTip')} value={group.session.protocol} /> : null}
            </Disclosure>
          </div>
        ) : null}
      </div>
    </Area>
  );
  const opened = (
    <div className={s.open}>
      {row.kind === 'idle' ? <Notice>{t('idle.line')}</Notice> : null}
      {reach ? <Areas split="1-1">{reach}{device}</Areas> : device}
    </div>
  );

  return (
    <DetailPage
      {...(menu.length ? { menu } : {})}
      {...(notes ? { notice: notes } : {})}
      header={{
        title: browser && port !== null ? t('row.port', { port }) : title,
        // The head of every page: its sign, its name, one sentence.
        ...(placed ? { leading: <PixelSign name={web ? 'web' : 'lock'} size={32} />, subtitle: t(web ? 'open.why.web' : 'open.why.inside', { name: computer }) } : {}),
        meta: placed ? undefined : statePill,
      }}
    >
      {browser ? opened : <Stack gap={5}>
        {row.kind === 'expose' && port !== null && (
          <SubSection id="tunnel-web" title={t('col.address')}>
            <Stack gap={3}>
              <AddressField url={address} label={t('web.label', { port })} resetKey={resetKey} />
              <Why question={t('note.title')} faq={{ item: byId.notLoading, label: t('note.more') }}>
                {t('note.why', name)}
              </Why>
            </Stack>
          </SubSection>
        )}
        {/* Who can open it is a part of its own: its sentence always in view, the ways to change it right under it. */}
        {row.kind === 'expose' && port !== null && (
          <SubSection id="tunnel-who" title={t('access.who')} description={who}>
            {accessActs.length > 0 && <InlineActions label={t('access.who')} actions={accessActs} />}
          </SubSection>
        )}
        {row.kind === 'pull' && port !== null && row.addr && (
          <SubSection id="tunnel-inside" title={t('col.address')} description={t('pull.line', name)}>
            <CodeLine value={hostPort(row.addr, port)} copyLabel={t('action.copy')} />
          </SubSection>
        )}
        {row.kind === 'idle' && <Notice>{t('idle.line')}</Notice>}
        {facts.length > 0 && (
          <SubSection id="tunnel-session" title={t('detail.facts')}>
            {/* The one fact with a button comes last: right after the sheet the kit draws it as the sheet's next line. */}
            <Stack gap={1}>
              <Facts layout="spec" columns={1} items={facts} label={t('detail.facts')} />
              {peer ? (
                <SettingRow
                  fact
                  label={t('fact.from')}
                  actions={
                    <TextButton onPress={() => setShownPeer(shown ? null : peer)} aria-label={t(shown ? 'from.hideLabel' : 'from.showLabel')}>
                      {t(shown ? 'from.hide' : 'from.show')}
                    </TextButton>
                  }
                >
                  <CodeLine value={shown ? peer : maskIp(peer)} copy={peer} copyLabel={t('action.copy')} />
                </SettingRow>
              ) : null}
            </Stack>
          </SubSection>
        )}
      </Stack>}
    </DetailPage>
  );
}
