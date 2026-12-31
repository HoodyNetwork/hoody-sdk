// Home widget "Your computer": the selected computer at a glance, with its five programs one click away.
import { computerBeingMade, computerLifecycle, computersPage, hostEnv, reachOf, useChangesVersion } from '@core';
import { ComputerLink, ComputerReads, Button, EmptyState, ErrorState, OutcomeBanner, PageLinkTo, Row, RowNote, ShutOutBand, Skeleton, StatusPill, UnreachableState, compactFootprint, openOutside, useCardFootprint, usePageLink, useShutOut, useStrings, type IconName, type OutcomeKind } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { useEffect, useMemo, useState } from 'react';
import { forgetCpuReads, subjectOf, useBotsHere, useCurrentComputerId, usePrograms } from './data';
import { PROGRAMS, PROGRAM_ATTENTION, bucket, uptimeParts, type ProgramLink } from './logic';
import { programUrl } from './urls';
import strings from './strings.en.json';
import { OwnServerLabel, StatePill } from './parts/Bits';
import { computerKey, forgetComputer } from './parts/desktopSlots';
import { FactSep } from './parts/FactSep';
import { Held } from './parts/Held';
import { ProgramStrip } from './parts/ProgramStrip';
import { dismissShownLifecycle, lifecycleElsewhere, lifecycleHeldOf, useWaking } from './parts/ops';
import { asUnknown, useShownRealm } from './parts/runner';
import { links } from './links';
import { links as botsLinks } from '../bots/links';
import { links as programsLinks } from '../programs/links';
import type { Computer } from './types';
import s from './parts/parts.module.css';

const PROGRAM_ICON: Record<ProgramLink, IconName> = { terminal: 'terminal', screen: 'display', files: 'kit-files', browser: 'browser' };

export default function YourComputer() {
  const t = useStrings(strings);
  // A theme's footprint (none in the default Hub): at xs or s the card draws its compact form, from the same reads.
  const footprint = useCardFootprint();
  const compact = compactFootprint(footprint, 's');
  // One read decides what Home says about the computer: the card reads core's computers list (the shell's own entry,
  // which Home's header, Ask line and stale band read too), never a second request of its own. A refresh that fails
  // keeps the rows read before, under Home's band, in every part of the page alike.
  const page = computersPage.use(undefined);
  const computers = { ...page, data: page.data?.rows as Computer[] | undefined };
  // A computer the list shows not running: every claim the Desktop tab keeps about its desktops ends (as on Computers).
  useEffect(() => {
    for (const x of (page.data?.rows as Computer[] | undefined) ?? []) if (bucket(x.status) !== 'running') { forgetComputer(computerKey(x)); forgetCpuReads(x.id); }
  }, [page.data]);
  const currentId = useCurrentComputerId();
  const c = computers.data?.find((x) => x.id === currentId);
  // Made without the Hoody Kit: the four programs and the daemon that lists programs were never installed there, so the
  // card says so in place of links that lead nowhere. Only a clear false: an answer without the field hides nothing.
  const noKit = c?.hoody_kit === false;
  // Programs are read only while the computer runs (as the Programs tab does): a stopped one's daemon answers nothing.
  const programs = usePrograms(c, c ? bucket(c.status) === 'running' && !noKit : false);
  // The foot's Programs link (null where the Programs page is not shown): its pill stands beside the link, never alone.
  const programsPage = usePageLink('programs');
  // Home mounts this widget: its presses are Home's (core's sender per page), so Computers shows them read-only
  // with a link here, and the widget shows the Computers page's (or Board's, Bots') read-only with a link there.
  const lifecycle = computerLifecycle.use({ page: 'home' });
  const bots = useBotsHere();
  // The access rules keep this Hub out: no program is offered.
  const shut = useShutOut(currentId ?? undefined);
  // The hold shown is the one Dismiss frees (lifecycleHeldOf, its token), the same one Computers shows.
  const realm = useShownRealm();
  const version = useChangesVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is core's change signal
  const heldChange = useMemo(() => (currentId ? lifecycleHeldOf(currentId, realm) : null), [currentId, realm, version]);
  const held = heldChange ? ((heldChange.identity ?? {}) as Record<string, unknown>) : null;
  // The last Start press and its outcome, bound to the computer it was pressed on: after a realm or computer
  // switch the next computer shows neither its busy Start nor its banner, and its late answer lands only there.
  const [sentAt, setSentAt] = useState<{ id: string; busy: boolean; outcome?: OutcomeKind } | null>(null);
  const sent = sentAt && sentAt.id === currentId ? sentAt : { busy: false, outcome: undefined };
  const waking = useWaking({ id: c?.id ?? '', status: String(c?.status ?? '') });
  const settle = (id: string, next: { busy: boolean; outcome?: OutcomeKind } | null) =>
    setSentAt((cur) => (cur?.id === id ? (next ? { id, ...next } : null) : cur));

  if (computers.isPending) return <Skeleton rows={4} />;
  // An unreadable list with nothing read before is an error, never "no computer yet". A list read earlier stays shown
  // while a later read fails.
  if (computers.isError && computers.data === undefined) return <ErrorState size="compact" title={t('widget.listUnread')} error={computers.error} onRetry={() => void computers.refetch()} />;
  if (!c) {
    // Nothing current: with computers, pick one on Computers; with none, get one there.
    const none = (computers.data ?? []).length === 0;
    return (
      <EmptyState
        size="sm"
        icon="computer"
        title={t(none ? 'widget.noneYet' : 'widget.none')}
        action={<PageLinkTo page="computers" href={none ? links.create : links.list} variant="inline">{t(none ? 'action.get' : 'widget.pick')}</PageLinkTo>}
      />
    );
  }

  const b = bucket(c.status);
  const running = b === 'running';
  const list = programs.data ?? [];
  const up = list.filter((p) => p.state === 'running').length;
  const attention = list.filter((p) => PROGRAM_ATTENTION.has(p.state)).length;
  const longest = Math.max(0, ...list.map((p) => p.uptimeSeconds ?? 0));
  const u = uptimeParts(longest);
  const upText = u.d ? t('prog.up.dh', { d: u.d, h: u.h }) : u.h ? t('prog.up.hm', { h: u.h, m: u.m }) : u.m ? t('prog.up.m', { m: u.m }) : '';
  const start = b === 'paused' ? 'resume' : 'start';
  const startButton = b === 'stopped' || b === 'paused' ? (
    <Button
      size="sm"
      variant="primary"
      icon="play"
      busy={sent.busy || waking.waits}
      onPress={() => {
        if (sent.busy || waking.waits || sent.outcome === 'pending' || held) return;
        const id = c.id;
        setSentAt({ id, busy: true });
        const answered = waking.sending(start);
        void lifecycle
          .run({ id, op: start })
          .then((r) => asUnknown({ outcome: r.outcome as OutcomeKind, code: r.error?.code ?? undefined }).outcome)
          .catch(() => 'pending' as OutcomeKind)
          .then((outcome) => { answered(outcome === 'done'); settle(id, outcome === 'done' ? null : { busy: false, outcome }); });
      }}
    >
      {t(`menu.${start}`)}
    </Button>
  ) : null;
  // A held change, or the last press's outcome: shown in every form of the card (never hidden by a small footprint).
  const banner = held ? (
    <Held
      kind="lifecycle"
      name={c.name}
      dismissOnly={held.op === 'restart'}
      elsewhere={heldChange ? lifecycleElsewhere(heldChange, 'home') : undefined}
      onCheck={async () => { await lifecycle.readBack().catch(() => false); }}
      onDismiss={async () => {
        if (await dismissShownLifecycle(c.id, heldChange?.hold, 'home')) settle(c.id, null);
      }}
    />
  ) : sent.outcome ? <OutcomeBanner kind={sent.outcome} onCheck={() => { const id = c.id; void lifecycle.readBack().catch(() => false).then((ok) => ok && settle(id, null)); }} /> : null;

  // The compact form (a theme's xs or s footprint) keeps the computer and its state, then its main action: Start (or
  // Resume) when it is stopped, its programs when it runs (xs: Terminal alone; s: each program, one line). It leaves out
  // the server and uptime facts, the launch strip and the foot. Without a footprint the card is drawn as it always was.
  const launch: readonly ProgramLink[] = compact && running && !shut ? (footprint === 'xs' ? ['terminal'] : PROGRAMS) : [];

  return (
    <div className={s.widget} data-compact={compact ? footprint : undefined}>
      <Row wrap gap={2}>
        <strong><ComputerLink name={c.name} id={c.id} variant="quiet" dots={false} /></strong>
        <StatePill computer={c} />
        {/* FactSep draws nothing on the web (the row's gap and the facts' own shapes set them apart) and a middle dot
            in a terminal, where they are plain words in a row. */}
        {compact ? null : <><FactSep /><OwnServerLabel computer={c} place={false} cityOnly withSize /></>}
        {!compact && running && upText ? <><FactSep /><span className={s.faint}>{t('widget.up', { for: upText })}</span></> : null}
        {startButton}
      </Row>
      {banner}
      {noKit ? (
        <RowNote>{t('widget.noKit')}</RowNote>
      ) : running && shut ? (
        // In place of the programs: why none is offered, with the way on.
        <ShutOutBand size="table" computer={c.id} />
      ) : compact ? (
        launch.length > 0 && (
          <Row wrap gap={2}>
            {launch.map((p) => {
              const url = programUrl(c, p);
              return (
                <Button key={p} size="sm" variant="secondary" icon={PROGRAM_ICON[p]} isDisabled={!url} onPress={() => url && openOutside(url)}>
                  {t(`program.${p}`)}
                </Button>
              );
            })}
          </Row>
        )
      ) : (
        /* The five programs as one launch strip: joined cells over one darker actions band. */
        <ProgramStrip computer={c} running={running} />
      )}
      {compact ? null : <div className={s.widgetFoot} data-card-foot="">
        {(noKit && b !== 'starting') || (running && shut) ? null : running && programs.data ? (
          // The link is the words; the pill beside it is a status of its own, not part of the link's underline. With no
          // Programs page to link to, neither shows (the pill would stand alone, with nothing to open).
          programsPage ? <span className={s.footLink}>
            <PageLinkTo page="programs" href={programsLinks.list} variant="inline">{t('widget.programs', { count: up })}</PageLinkTo>
            {/* A terminal has no lamp: the pill's own warning mark stands there. */}
            {attention ? hostEnv().browserPage
              ? <StatusPill plain><Lamp state="needs" /> {t('widget.attention', { count: attention })}</StatusPill>
              : <StatusPill tone="warn">{t('widget.attention', { count: attention })}</StatusPill> : null}
          </span> : null
        ) : !running ? (
          // Still starting (or being made): nothing to start, so it says it is on its way, never "Start …".
          <span className={s.faint}>{b === 'starting' ? t(computerBeingMade(c.status) ? 'making.note' : 'state.starting.note') : t('widget.stopped', { name: c.name })}</span>
        ) : !subjectOf(c).server ? (
          // Running, but with no known server its programs are never read (usePrograms): say why, never "Start".
          <span className={s.faint}>{t('prog.noServer.body')}</span>
        ) : programs.error ? (
          // The programs read failed with nothing read: said, never a missing link.
          reachOf(programs.error) === 'unreachable' ? (
            <UnreachableState size="compact" computer={c.name} onRetry={() => void programs.refetch()} retrying={programs.isFetching} error={programs.error} />
          ) : (
            <ComputerReads failures={[{ id: c.id, context: t('widget.programsUnread'), error: programs.error, retry: programs.refetch, busy: programs.isFetching }]} />
          )
        ) : null}
        {/* The card's header already leads to Computers ("View all"): no second link to it here. */}
        {bots !== undefined ? <PageLinkTo page="bots" href={botsLinks.list} variant="inline">{t('widget.bots', { count: bots })}</PageLinkTo> : null}
      </div>}
    </div>
  );
}
