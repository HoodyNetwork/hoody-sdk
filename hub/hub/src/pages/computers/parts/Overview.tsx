// Overview shows status, available launchers and the computer's settings.
// The live meters share the usage query. Missing readings leave their figures unadorned.
import {
  AnatomySection,
  Band,
  ComputerMark,
  CopyButton,
  ErrorState,
  Facts,
  FeaturePlate,
  Row,
  RowNote,
  Stack,
  formatMemory,
  formatStorage,
  Icon,
  IconButton,
  IdChip,
  InfoTip,
  Link,
  Meter,
  openOutside,
  QrButton,
  qrReachOf,
  Skeleton,
  Switch,
  UpgradeLink,
  useGo,
  usePageLink,
  followPageLink,
  useStrings,
  type Fact,
  type IconName,
  type PlateStat,
  type SectionState,
} from '@kit';
import { chooseComputer, computerColor, imageWords, serverFragment } from '@core';
import type { ReactNode } from 'react';
import { subjectOf, useShownRealm, useUsage } from '../data';
import { BoardAddButton } from '../../board/links';
import { links as aiLinks } from '../../ai/links';
import { links as billingLinks } from '../../billing/links';
import {
  type ProgramLink,
  SLUG,
  access as accessOf,
  type UseId,
  USES,
  bucket,
  coresText,
  dateOf,
  dayText,
  diskGbOf,
  handleOf,
  hasSshKey,
  readinessOf,
  secondsSince,
  serverKindOf,
  serverLabel,
  sizeParts,
  sshHost,
  upText,
  usageOfText,
  usageReadings,
  type UsageId,
} from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { links } from '../links';
import { desktopDisplay } from '../desktop';
import { desktopUrl, programUrl } from '../urls';
import { AccessLock, ColourButton, Flag, ServerLabel, STATE_TONE } from './Bits';
import { OnThis } from './Elsewhere';
import { RealmsLine } from './RealmsLine';
import { Environment } from './Env';
import { Features } from './Features';
import { computerUpgrade } from './upgrade';
import { serverShown } from './serverShown';
import { useServerOf } from './useServerOf';
import { IdRow, Mono } from './PartBits';
import { End, Keep, PressRow, Rows, TabColumn, TabCols } from './TabA';
import { FactRow, FactRows, RowActions } from './TabRows';
import s from './parts.module.css';

const READY: SectionState = { kind: 'ready' };
const USE_ICON: Record<UseId, IconName> = {
  terminal: 'terminal',
  screen: 'display',
  files: 'files',
  browser: 'browser',
  agent: 'agent',
  site: 'globe',
  ssh: 'key',
};
const USE_PROGRAM: Partial<Record<UseId, ProgramLink>> = {
  terminal: 'terminal',
  screen: 'screen',
  files: 'files',
  browser: 'browser',
};
const FAILURES = new Set(['CREATE_NOT_STARTED', 'CREATE_FAILED', 'COPY_FAILED']);

/** Show this computer's state, launchers, placement and access. */
export function Overview({
  c,
  projects,
  realms,
  usageOn,
  onUsageOn,
  canStart,
  onStart,
  onRealms,
  onColour,
  current = false,
}: {
  c: Computer;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  usageOn: boolean;
  onUsageOn: (on: boolean) => void;
  canStart: boolean;
  onStart: () => void;
  /** Opens the computer's Realms drawer (the one Advanced opens); absent when realms can't be changed here. */
  onRealms?: () => void;
  /** Opens the colour dialog; absent when the colour can't be changed here. */
  onColour?: () => void;
  /** This computer is the top bar's: following a page that acts on the current computer changes nothing first. */
  current?: boolean;
}) {
  const t = useStrings(strings);
  const go = useGo();
  const shownRealm = useShownRealm();
  const b = bucket(c.status);
  const running = b === 'running';
  const handle = handleOf(c);
  const usage = useUsage(c.id, usageOn && running);
  // The server's own name (a paid plan's server is not named by the machine it runs on) and its panel's link, by the
  // row's server id (parts/serverShown.ts).
  const own = useServerOf(c);
  const shown = serverShown(c, own);
  const server = shown.name;
  const sharedNote = server ? t('usage.shared', { server }) : t('usage.sharedNoServer');
  // The size upgrade is the server's: beside the size, or under the usage tiles when one of them is at 75 % or more.
  // One place per tab, never both. The tiles' own condition (drawn only for a settled, successful read), so a pending
  // or failed refetch that keeps an old reading never moves the link to tiles that are not drawn.
  const tilesShown = usageOn && running && !usage.isPending && !usage.isError && Boolean(usage.data);
  const tiles = tilesShown && usage.data ? usageReadings(usage.data).map((r) => r.v) : [];
  const up = computerUpgrade(own, tiles);
  const upAtUsage = tiles.some((v) => v !== null && v >= 75);
  const upLink = up.available === 'none' ? null : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('ov.upgrade')} />;

  // The Agent tile starts a conversation in the Hub's own AI page, which talks to the current computer's agent: this one
  // is made current first when it is not. No AI page served = no Agent tile.
  const aiLink = usePageLink('ai');
  const address = (use: UseId): string => {
    if (use === 'screen') return desktopUrl(c, 1);
    const program = USE_PROGRAM[use];
    return program ? programUrl(c, program) : '';
  };
  const open = (use: UseId) => {
    const prog = USE_PROGRAM[use];
    if (prog) {
      const u = address(use);
      if (u) openOutside(u);
    } else if (use === 'agent') {
      if (!aiLink) return;
      if (!current) chooseComputer(c);
      if (aiLink.kind === 'hub') go(aiLinks.newChat); else followPageLink(aiLink, go);
    } else if (use === 'ssh') go(links.connect(handle));
    else go(links.ports(handle));
  };

  // ── Status and usage ──────────────────────────────────────────────────────────────────────────────────────────
  const sz = sizeParts(c);
  const disk = diskGbOf(c);
  const shared = c.server?.specs?.shared_compute === true;
  const host = sshHost(c);
  const reading = tilesShown && usage.data ? usage.data : null;
  const upFor = reading ? secondsSince(reading.started, Date.now()) : null;
  const expiredAt = dateOf(c.server_expired_at);
  const failure = b === 'failed' && c.failure_reason?.code && FAILURES.has(c.failure_reason.code) ? c.failure_reason.code : null;
  // The size upgrade sits beside the first size the row gives (CPU, else memory, else disk), as one value with it.
  const sizeFirst = sz.cores !== null ? 'cpu' : sz.ramGb !== null ? 'memory' : disk !== null ? 'disk' : null;
  const withUp = (id: 'cpu' | 'memory' | 'disk', words: string): ReactNode =>
    upLink && !upAtUsage && sizeFirst === id ? (
      <IdRow>
        {words}
        {upLink}
      </IdRow>
    ) : (
      words
    );
  // The plate: the state is its sentence, the size its figures (each with its live reading while Usage shows), the
  // rest its quiet facts.
  const stateTone = STATE_TONE[b] ?? 'neutral';
  const leadTone = stateTone === 'ok' || stateTone === 'warn' || stateTone === 'danger' ? stateTone : 'neutral';
  const readings = reading ? usageReadings(reading) : [];
  const readingOf = (id: UsageId): ReactNode => {
    const r = readings.find((x) => x.id === id);
    if (!r) return undefined;
    const size = id === 'cpu' ? null : reading?.[id];
    const pct = `${r.text}%`;
    return (
      <span className={s.tileBars}>
        {r.v === null || r.text === null ? '—' : (
          <>
            <Meter value={r.v} label={t(`usage.${id}`, { pct: r.text })} />
            <strong>{pct}</strong>
          </>
        )}
        {size && id !== 'cpu' ? usageOfText(id, size, t) : null}
      </span>
    );
  };
  const figures: PlateStat[] = [];
  const addFigure = (id: 'cpu' | 'memory' | 'disk', label: string, value: string | null, detail: ReactNode) => {
    if (value !== null || detail) figures.push({ id, label, value: value === null ? '—' : withUp(id, value), detail });
  };
  addFigure('cpu', t('ov.cpu'), sz.cores === null ? null : coresText(sz.cores, sz.kind, t), readingOf('cpu'));
  addFigure('memory', t('ov.memory'), sz.ramGb === null ? null : formatMemory(sz.ramGb), readingOf('mem'));
  addFigure('disk', t('ov.disk'), disk === null ? null : formatStorage(disk), readingOf('disk'));
  const leadFacts: Fact[] = [
    ...(upFor !== null ? [{ label: t('ov.upFor'), value: upText(upFor, t) }] : []),
    ...(reading && typeof reading.processes === 'number' ? [{ label: t('ov.processes'), value: String(reading.processes) }] : []),
  ];
  const footFacts: Fact[] = [
    ...(host ? [{ label: t('ov.sshAddress'), value: host, mono: true, copy: host }] : []),
    ...(shared ? [{ label: t('ov.cpuMemory'), value: t('ov.sharedCompute') }] : []),
    ...(failure ? [{ label: t('ov.failed'), value: t(`ov.failed.${failure}` as 'ov.failed.CREATE_FAILED'), wide: true }] : []),
  ];
  const usageReload: ReactNode = usageOn && running ? <IconButton icon="reload" size="sm" label={t('usage.reload')} onPress={() => void usage.refetch()} /> : null;

  // ── Access ───────────────────────────────────────────────────────────────────────────────────────────────────
  const acc = accessOf(c);
  const keyOn = hasSshKey(c);
  const fingerprint = keyOn && typeof c.ssh_key_fingerprint === 'string' && c.ssh_key_fingerprint ? c.ssh_key_fingerprint : null;
  const keyAt = keyOn ? dateOf(c.ssh_key_installed_at) : null;
  // Access is read here and changed elsewhere, each with one link: who can open it on the Permissions tab, the SSH key
  // on the Connect tab (its one place to add or replace it). "Learn more" is in the padlock.
  const toPermissions = links.permissions(handle);
  const toKey = (
    <Link variant="nav" href={links.connect(handle)} iconEnd="chevron-right">
      {t(keyOn ? 'ov.keyLink.replace' : 'ov.keyLink.set')}
    </Link>
  );
  // Two rows: the padlock leads the first (its popover is "Learn more"), a key the second; each row's link is the one
  // place that changes it.
  const keyAddedWords = keyAt ? `${t('ov.keyAdded')} ${dayText(keyAt)}` : null;
  const accessRows = (
    <FactRows label={t('fact.access')}>
      <FactRow
        lead={<AccessLock computer={c} onView={() => go(toPermissions)} />}
        name={t('ov.who')}
        end={
          <Link variant="nav" href={toPermissions} iconEnd="chevron-right">
            {t('fact.accessLink')}
          </Link>
        }
      >
        {t(`access.word.${acc.state}`)}
      </FactRow>
      <FactRow lead={<Icon name="key" />} name={t('ssh.fact.key')} end={toKey}>
        {fingerprint ? (
          <InfoTip text={fingerprint} subject={t('ov.fingerprint')}>
            <Mono>{shortFingerprint(fingerprint)}</Mono>
          </InfoTip>
        ) : (
          t(keyOn ? 'ssh.key.on' : 'ssh.key.off')
        )}
        {keyAddedWords ? <Keep>{keyAddedWords}</Keep> : null}
      </FactRow>
    </FactRows>
  );

  // ── Where it runs ────────────────────────────────────────────────────────────────────────────────────────────
  const serverId = c.server_id ?? c.server?.id;
  const kind = serverKindOf(c);
  const sv = c.server;
  const placeWords = [serverFragment(sv?.city), serverFragment(sv?.country_name)]
    .filter((x): x is string => typeof x === 'string' && x !== '')
    .filter((x, i, a) => a.indexOf(x) === i && !server.split(' · ').includes(x))
    .join(', ');
  const dc = typeof sv?.datacenter === 'string' && sv.datacenter ? sv.datacenter : '';
  const ends = kind === 'free' ? null : dateOf(sv?.expires_at);
  const endsPassed = ends !== null && ends.getTime() < Date.now();
  const colour = computerColor(c);
  const where: Fact[] = [
    {
      label: t('fact.server'),
      // A known server goes to its panel in Servers (links.server, by its id); its id is copy-only, never shown raw.
      value: (
        <End>
          {shown.href ? (
            // No own name known yet (a paid plan's server): the link still opens its panel, named "Server".
            <Link variant="nav" href={shown.href}>
              {server ? <ServerLabel computer={c} place={false} name={server} /> : t('fact.server')}
            </Link>
          ) : (
            <ServerLabel computer={c} place={false} name={server} />
          )}
          {serverId ? <CopyButton text={serverId} size="md" label={t('copy.what', { what: t('fact.serverId') })} /> : null}
        </End>
      ),
    },
    ...(kind ? [{ label: t('ov.kind'), value: t(`ov.kind.${kind}`) }] : []),
    ...(placeWords
      ? [
          {
            label: t('ov.location'),
            value: (
              <End>
                <Flag cc={serverLabel(c).cc}>{placeWords}</Flag>
              </End>
            ),
          },
        ]
      : []),
    ...(dc ? [{ label: t('ov.datacenter'), value: dc, mono: true }] : []),
    ...(ends
      ? [
          {
            label: t(endsPassed ? 'ov.paidUntil.passed' : 'ov.paidUntil'),
            value: (
              <End>
                {endsPassed ? <Icon name="warn" size="sm" /> : null}
                {dayText(ends)}
              </End>
            ),
          },
        ]
      : []),
    { label: t('fact.project'), value: <ProjectFact id={c.project_id} projects={projects} /> },
    ...(colour
      ? [
          {
            label: t('detail.colour'),
            // The colour as a swatch AND its #RRGGBB text (colour is never the only cue); a press opens the colour dialog.
            value: onColour ? (
              <ColourButton c={c} colour={colour} onPress={onColour}>
                <ComputerMark color={colour} size="md" />
                <code>{colour}</code>
              </ColourButton>
            ) : (
              <End>
                <ComputerMark color={colour} size="md" />
                <code>{colour}</code>
              </End>
            ),
          },
        ]
      : []),
    { label: t('fact.realms'), value: <RealmsLine ids={c.realm_ids ?? []} realms={realms} shown={shownRealm} name={c.name} onManage={onRealms} /> },
  ];

  // ── Details ──────────────────────────────────────────────────────────────────────────────────────────────────
  const created = dateOf(c.created_at);
  const comment = typeof c.comment === 'string' ? c.comment.trim() : '';
  const details: Fact[] = [
    { label: t('fact.computer'), id: c.id },
    { label: t('fact.image'), value: <ImageFact image={c.computer_image} /> },
    ...(created ? [{ label: t('fact.created'), value: dayText(created) }] : []),
    ...(comment ? [{ label: t('ov.note'), value: comment, wide: true }] : []),
  ];

  return (
    <TabColumn>
      {c.server_expired ? <Band tone="warn">{expiredAt ? t('ov.expiredBand', { name: c.name, date: dayText(expiredAt) }) : t('ov.expiredBandNoDate', { name: c.name })}</Band> : null}

      {/* The tab's one feature plate: state, size, live usage, SSH address. The usage switch sits on its title line,
          with Reload beside it while readings can show. */}
      <FeaturePlate
        id="status"
        label={t('ov.status')}
        title={t('ov.status')}
        tools={
          <Row gap={1} wrap>
            <Switch label={t('usage.show')} isSelected={usageOn} onChange={onUsageOn} />
            {usageReload}
          </Row>
        }
        items={[
          {
            id: 'state',
            dot: leadTone,
            label: t('ov.state'),
            value: t(`state.${b}`),
            detail: leadFacts.length ? <Facts items={leadFacts} layout="line" label={t('ov.state')} /> : null,
          },
          ...figures,
        ]}
        footer={
          <Stack gap={1}>
            {footFacts.length > 0 ? <Facts items={footFacts} layout="line" label={t('ov.status')} /> : null}
            <RowNote>{sharedNote}</RowNote>
          </Stack>
        }
      >
        {upLink && !upAtUsage && sizeFirst === null ? upLink : null}
        {/* What the switch shows when there is no reading to draw under the figures. Loading and failure stay here,
            under the figures, never in place of them. */}
        {!usageOn ? (
          <RowNote>{t('usage.off')}</RowNote>
        ) : !running ? (
          <Row gap={1} wrap>
            <Icon name="stop" size="sm" />
            {t('usage.notRunning', { name: c.name })}
          </Row>
        ) : usage.isPending ? (
          <Skeleton variant="text" rows={1} />
        ) : usage.isError ? (
          <ErrorState size="sm" title={t('usage.failed')} error={usage.error} onRetry={() => void usage.refetch()} />
        ) : usage.data ? (
          upLink && upAtUsage ? upLink : null
        ) : (
          <Row gap={1} wrap>
            <Icon name="clock" size="sm" />
            {t('usage.none')}
          </Row>
        )}
      </FeaturePlate>

      <AnatomySection headingStyle="group" id="uses" title={t('uses.title', { name: c.name })} state={READY} flush>
        <Rows label={t('uses.title', { name: c.name })} across={2}>
          {USES.filter((u) => u !== 'agent' || aiLink).map((u) => {
            const st = readinessOf(u, c);
            const press = st === 'ready' ? () => open(u) : st === 'start' ? onStart : () => open('ssh');
            const prog = USE_PROGRAM[u];
            // What pressing does: a program opens in a new browser tab; Website and SSH go to a tab of this page; Agent
            // to a new conversation.
            // An expired computer can never start again (409 COMPUTER_EXPIRED): its rows say so, never Start.
            const word = st === 'ready' ? (prog ? t('use.newTab') : t(`use.${u}.action`)) : st === 'start' ? (c.server_expired ? t('use.expired') : t('menu.start')) : t('use.ssh.setup');
            const mark: IconName | null = st === 'ready' ? (prog ? 'external' : 'chevron-right') : st === 'key' ? 'chevron-right' : null;
            const url = st === 'ready' ? address(u) : '';
            return (
              <PressRow
                key={u}
                icon={USE_ICON[u]}
                name={t(`use.${u}.name`)}
                title={t(`use.${u}.body`)}
                isDisabled={st === 'start' && !canStart}
                onPress={press}
                meta={
                  <>
                    {word}
                    {mark ? <Icon name={mark} size="sm" /> : null}
                  </>
                }
                // The address actions sit at the row's end: nothing floats over the row, nothing appears or moves on
                // hover (they only brighten), and an open QR keeps its anchor.
                actions={
                  url ? (
                    <RowActions label={t('use.actions', { what: t(`use.${u}.name`) })}>
                      <CopyButton text={url} size="md" label={t('copy.what', { what: t(`use.${u}.name`) })} />
                      <QrButton url={url} name={t(`use.${u}.name`)} size="md" reach={qrReachOf(u === 'screen' ? 'desktop' : prog ? SLUG[prog] : '')} resetKey={c.id} />
                      <BoardAddButton computer={subjectOf(c)} program={prog} session={u === 'screen' ? desktopDisplay(1) : 1} what={t(`use.${u}.name`)} size="md" />
                    </RowActions>
                  ) : undefined
                }
              />
            );
          })}
        </Rows>
      </AnatomySection>

      {/* Two columns of groups on a wide tab (what is on it and its features on the start side; access, placement,
          environment and details on the end side); one column below that, in the same reading order. */}
      <TabCols>
        <Stack>
          <OnThis c={c} current={current} />
          {/* Keyed by the computer: an open question or a shown refusal never carries over to another computer. */}
          <Features key={`${c.id}-features`} c={c} projects={projects} />
        </Stack>
        <Stack>
          <AnatomySection headingStyle="group" id="access" title={t('fact.access')} state={READY} flush>
            {accessRows}
          </AnatomySection>
          <AnatomySection headingStyle="group" id="placement" title={t('ov.where')} state={READY}>
            <Facts items={where} layout="spec" columns={1} label={t('ov.where')} />
          </AnatomySection>
          {/* Keyed by the computer: typed values and a shown report never carry over to another computer. */}
          <Environment key={`${c.id}-env`} c={c} />
          <AnatomySection headingStyle="group" id="facts" title={t('facts.title')} state={READY}>
            <Facts items={details} layout="spec" columns={1} label={t('facts.title')} />
          </AnatomySection>
        </Stack>
      </TabCols>
    </TabColumn>
  );
}

/** "SHA256:Xq0hF1…JkHo": the fingerprint's start and end; the whole one is in its tip. */
function shortFingerprint(f: string): string {
  return f.length > 22 ? `${f.slice(0, 14)}…${f.slice(-4)}` : f;
}

// The image name as the tooltip quotes it: long custom names are cut so the tip stays within the kit's bound.
const IMAGE_TIP_RAW = 120;

/** The image as people read it (core imageWords): the distro's mark, then "Debian 13"; the term's tip quotes the name
 *  as stored. Not known = "—" with a tip that says so, never a blank. */
function ImageFact({ image }: { image: unknown }) {
  const t = useStrings(strings);
  const w = imageWords(image);
  if (!w)
    return (
      <InfoTip text={t('fact.imageUnknown')} subject={t('fact.image')}>
        —
      </InfoTip>
    );
  const raw = w.raw.length > IMAGE_TIP_RAW ? `${w.raw.slice(0, IMAGE_TIP_RAW)}…` : w.raw;
  return (
    <IdRow>
      <Icon name={w.distro ?? 'linux'} size="sm" />
      <InfoTip text={t('fact.imageTip', { raw })} subject={t('fact.image')}>
        {w.label}
      </InfoTip>
    </IdRow>
  );
}

/** The project's name, a link to its row in the Projects view, then its id copy-only (the header names the project, so the
 *  id is never shown a second time). A project not listed has only its id: the masked chip. */
function ProjectFact({ id, projects }: { id: string; projects: Project[] | undefined }) {
  const t = useStrings(strings);
  const p = projects?.find((x) => x.id === id);
  if (!p) return <IdChip id={id} />;
  return (
    <span className={s.idRow}>
      <Link variant="nav" href={`/computers/projects?psel=${encodeURIComponent(handleOf(p))}`}>
        {p.name}
      </Link>
      <CopyButton text={id} size="md" label={t('copy.what', { what: t('fact.projectId') })} />
    </span>
  );
}
