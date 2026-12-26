// The tunnel inspector shows one address and its session.
// The peer stays masked until Show and is absent for shared access.
import { hostEnv } from '@core';
import { AddressField, Band, CodeLine, DetailPage, FaqLink, Facts, InlineActions, Notice, SettingRow, Stack, StatusPill, SubSection, TextButton, When, Why, formatNumber, formatRelative, useStrings, type Fact, type MenuEntry } from '@kit';
import { useState } from 'react';
import type { SessionDisconnect } from '../disconnect';
import { pageFaq } from '../faq';
import { hostPort, maskIp, shortSession, type SessionGroup, type TunnelRow } from '../logic';
import strings from '../strings.en.json';
import { accessActions } from './access';

/** Navigation callbacks for actions available from a tunnel row's inspector. */
export interface DetailLinks {
  board?: ((port: number) => void) | undefined;
  visits?: (() => void) | undefined;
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
export function Detail({ row, group, address, seen, showPeer, links, resetKey, stale = null, disconnect }: DetailProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  // The connection address Show was pressed for, not a yes or no: the inspector stays open while the device drops and
  // comes back, and one that comes back from another address is masked until asked again.
  const [shownPeer, setShownPeer] = useState<string | null>(null);
  const port = row.port;
  const title =
    port === null
      ? t(`kind.${row.kind}`)
      : row.kind === 'pull'
        ? t('detail.titlePull', { port })
        : t('row.title', { port, kind: t(`kind.${row.kind}`) });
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
  const topMenu: MenuEntry[] = [
    ...(address ? [{ id: 'copy', label: t('action.copy'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
    ...(web && links.board ? [{ id: 'board', label: t('action.board'), icon: 'board' as const, onAction: () => port !== null && links.board?.(port) }] : []),
    ...(web && links.visits ? [{ id: 'visits', label: t('action.visits'), icon: 'logs' as const, onAction: links.visits }] : []),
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

  return (
    <DetailPage
      {...(menu.length ? { menu } : {})}
      {...(notes ? { notice: notes } : {})}
      header={{
        title,
        meta: stale && !browser ? (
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
        ),
      }}
    >
      <Stack gap={5}>
        {row.kind === 'expose' && port !== null && (
          <SubSection id="tunnel-web" title={t('col.address')}>
            <Stack gap={3}>
              <AddressField url={address} label={t('web.label', { port })} resetKey={resetKey} />
              <Why question={t('note.title')} faq={{ item: byId.notLoading, label: t('note.more') }}>
                {t('note.why')}
              </Why>
            </Stack>
          </SubSection>
        )}
        {/* Who can open it is a part of its own: its sentence always in view, the ways to change it right under it. */}
        {row.kind === 'expose' && port !== null && (
          <SubSection id="tunnel-who" title={t('access.who')} description={t('access.line')}>
            {accessActs.length > 0 && <InlineActions label={t('access.who')} actions={accessActs} />}
          </SubSection>
        )}
        {row.kind === 'pull' && port !== null && row.addr && (
          <SubSection id="tunnel-inside" title={t('col.address')} description={t('pull.line')}>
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
      </Stack>
    </DetailPage>
  );
}
