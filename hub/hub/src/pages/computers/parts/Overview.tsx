// Overview shows status, available launchers and the computer's settings. In a terminal the launchers come first: what
// the person came for stands on the first screen of 24 rows, and the plate's facts share one column under it.
// The live meters share the usage query. Missing readings leave their figures unadorned.
import {
  ActionBar,
  AnatomySection,
  Band,
  CodeLine,
  ComputerMark,
  CopyButton,
  ErrorState,
  Facts,
  FeaturePlate,
  Row,
  RowNote,
  Stack,
  formatBinaryBytes,
  formatDateTime,
  formatMemory,
  formatStorage,
  Icon,
  IconButton,
  IdChip,
  InfoTip,
  Link,
  Meter,
  Skeleton,
  Switch,
  UpgradeLink,
  useCanUpgrade,
  useComputerStateWord,
  useGo,
  useStrings,
  When,
  type ActionSpec,
  type Fact,
  type PlateStat,
  type SectionState,
} from '@kit';
import { computerColor, computerSel, computerShownState, hostEnv, imageWords, serverFragment } from '@core';
import type { ReactNode } from 'react';
import { useCpuReread, useShownRealm, useUsage } from '../data';
import { links as billingLinks } from '../../billing/links';
import {
  access as accessOf,
  bucket,
  coresText,
  createdOf,
  dateOf,
  dayText,
  diskGbOf,
  handleOf,
  selOf,
  hasSshKey,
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
import { AccessLock, ColourButton, Flag, ServerLabel } from './Bits';
import copyStrings from './CopyRules.strings.en.json';
import { OnThis } from './Elsewhere';
import { LoginRow } from './LoginRow';
import { OpenOn } from './OpenOn';
import { RealmsLine } from './RealmsLine';
import { Environment } from './Env';
import { Features } from './Features';
import { computerUpgrade, upgradeReadings } from './upgrade';
import { serverShown } from './serverShown';
import { useOut } from './useOut';
import { useServerOf } from './useServerOf';
import { IdRow, Mono } from './PartBits';
import { End, Keep, TabColumn, TabCols } from './TabA';
import { FactRow, FactRows } from './TabRows';
import s from './parts.module.css';

const READY: SectionState = { kind: 'ready' };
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
  onSshKey,
  onColour,
  current = false,
  busy = false,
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
  /** Opens the SSH key window (the one the menu's "SSH key…" opens); absent when the key can't be changed here. */
  onSshKey?: () => void;
  /** Opens the colour dialog; absent when the colour can't be changed here. */
  onColour?: () => void;
  /** This computer is the top bar's: following a page that acts on the current computer changes nothing first. */
  current?: boolean;
  /** A start, stop or restart is out: the header says that ("Starting…"), so the plate says the state itself. */
  busy?: boolean;
}) {
  const t = useStrings(strings);
  const copyWords = useStrings(copyStrings);
  const go = useGo();
  const out = useOut();
  const web = hostEnv().browserPage === true;
  const shownRealm = useShownRealm();
  const b = bucket(c.status);
  const running = b === 'running';
  const handle = selOf(c);
  const usage = useUsage(c.id, usageOn && running);
  useCpuReread(c.id, usageOn && running, usage);
  // The server's own name (a paid plan's server is not named by the machine it runs on) and its panel's link, by the
  // row's server id (parts/serverShown.ts).
  const own = useServerOf(c);
  const shown = serverShown(c, own);
  const server = shown.name;
  // On a whole machine the CPU says "4 dedicated cores": the machine is the person's own, and what shares it are their
  // computers. "None is reserved for this one" right under it read as the opposite; it is for shared hardware.
  const sharedNote = sizeParts(c).kind === 'dedicated' ? t('create.dedicatedHelp') : server ? t('usage.shared', { server }) : t('usage.sharedNoServer');
  // The size upgrade is the server's: beside the size, or under the usage tiles when one of them is at 75 % or more.
  // One place per tab, never both. The tiles' own condition (drawn only for a settled, successful read), so a pending
  // or failed refetch that keeps an old reading never moves the link to tiles that are not drawn. The CPU counts only
  // once it stayed high (upgradeReadings).
  const tilesShown = usageOn && running && !usage.isPending && !usage.isError && Boolean(usage.data);
  const tiles = tilesShown && usage.data ? upgradeReadings(usage.data).map((r) => r.v) : [];
  const up = computerUpgrade(own, tiles);
  const canUp = useCanUpgrade(up.available);
  const upAtUsage = tiles.some((v) => v !== null && v >= 75);
  const upLink = up.available === 'none' ? null : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('ov.upgrade')} />;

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
        {/* A terminal has no arrow in a link and no space wide enough to part the two: "1 vCPU · Get more power ›".
            Only where the link is drawn, so neither sign ever stands alone. */}
        {!web && canUp ? `${words} ·` : words}
        {upLink}
        {!web && canUp ? '›' : null}
      </IdRow>
    ) : (
      words
    );
  // The plate: the state is its sentence, the size its figures (each with its live reading while Usage shows), the
  // rest its quiet facts.
  const stateWord = useComputerStateWord();
  const state = computerShownState(c);
  // The dot of the state's pill in the header above it.
  const leadTone = state === 'running' ? 'ok' : state === 'failed' || state === 'expired' ? 'danger' : state === 'unknown' ? 'warn' : 'neutral';
  const readings = reading ? usageReadings(reading) : [];
  // A total of 0 with a use is a computer with no disk size set of its own (on a dedicated server): its server's disk is the
  // limit, so the figure is the part of it in use. With a use of 0 too the host could not measure: nothing is said. Never
  // "of 0 GB".
  const diskRead = reading?.diskBytes ?? null;
  const unsized = diskRead !== null && diskRead.total === 0;
  const ofServer = unsized && diskRead.used > 0 ? formatBinaryBytes(diskRead.used) : null;
  const readingOf = (id: UsageId): ReactNode => {
    if (id === 'disk' && unsized) return disk === null || ofServer === null ? undefined : <span className={s.tileBars}>{ofServer}</span>;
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
  // A whole machine's figure is its number of cores, as short as the memory and disk beside it ("4 dedicated cores" broke
  // into two large lines); "dedicated cores" is the quiet line under it, above the live reading, as on the server's card.
  const dedicated = sz.cores !== null && sz.kind === 'dedicated' && web;
  const cpuNow = readingOf('cpu');
  addFigure(
    'cpu',
    t('ov.cpu'),
    sz.cores === null ? null : dedicated ? String(sz.cores) : coresText(sz.cores, sz.kind, t),
    dedicated ? <Stack gap={0}><RowNote>{t('card.dedicated', { count: sz.cores ?? 0 })}</RowNote>{cpuNow}</Stack> : cpuNow,
  );
  addFigure('memory', t('ov.memory'), sz.ramGb === null ? null : formatMemory(sz.ramGb), readingOf('mem'));
  addFigure('disk', t('ov.disk'), disk !== null ? formatStorage(disk) : ofServer === null ? null : t('usage.ofServer', { used: ofServer }), readingOf('disk'));
  const leadFacts: Fact[] = [
    ...(upFor !== null ? [{ label: t('ov.upFor'), value: upText(upFor, t) }] : []),
    ...(reading && typeof reading.processes === 'number' ? [{ label: t('ov.processes'), value: String(reading.processes) }] : []),
  ];
  // SSH, whole on one row. Without a key: the address, and the button that adds one right beside it (the Connect tab's
  // window). With one: the command ready to paste, that the key is set, and where it is managed.
  const keyOn = hasSshKey(c);
  const command = `ssh ${host}`;
  const sshLabel = keyOn ? t('ov.sshCommand') : t('ov.sshAddress');
  const sshText = keyOn ? command : host;
  const sshCopy = <CopyButton text={sshText} label={t('copy.what', { what: sshLabel })} />;
  const sshShown: Fact = { label: sshLabel, value: <CodeLine value={sshText} copyLabel={t('copy.what', { what: sshLabel })} /> };
  const keyAdd: ActionSpec | undefined = !keyOn && onSshKey ? { id: 'ssh-key', label: t('ov.sshAdd'), icon: 'key', opens: 'dialog', onPress: onSshKey } : undefined;
  // Only for who may change a key: the Keys page tells anyone else that keys are managed from the account.
  const keyChange: ActionSpec | undefined = !keyOn || !onSshKey
    ? undefined
    : out.has.keys
      ? { id: 'ssh-keys', label: t('ssh.key.manage'), onPress: () => out.sshKeys(computerSel(c)) }
      : { id: 'ssh-key', label: t('ssh.key.replace'), icon: 'key', opens: 'dialog', onPress: onSshKey };
  const keyAction = keyAdd ?? keyChange;
  const keyBar = keyAction ? <ActionBar label={t('ssh.title')} size="sm" secondary={[keyAction]} /> : null;
  // Beside its own "Add SSH key" button "Not set" would say the same thing twice.
  const keyFact: Fact | null = keyAdd ? null : { label: t('ssh.fact.key'), value: t(keyOn ? 'ssh.key.on' : 'ssh.key.off') };
  const footFacts: Fact[] = [
    ...(shared ? [{ label: t('ov.cpuMemory'), value: t('ov.sharedCompute') }] : []),
    ...(failure ? [{ label: t('ov.failed'), value: t(`ov.failed.${failure}` as 'ov.failed.CREATE_FAILED'), wide: true }] : []),
    // The API doesn't say which step of a copy failed. Its firewall rules can be the reason, and a copy without them has a price.
    ...(failure === 'COPY_FAILED' ? [{ label: copyWords('failed.again'), value: copyWords('failed.why'), wide: true }] : []),
  ];
  const stateItem: PlateStat = {
    id: 'state',
    dot: leadTone,
    label: t('ov.state'),
    value: stateWord(state),
    detail: web && leadFacts.length ? <Facts items={leadFacts} layout="line" label={t('ov.state')} /> : null,
  };
  // In a terminal every fact is a row of its own, so all the labels share one column. The header above says the state in
  // the same word, so the plate leaves it out; while a start, stop or restart is out the header says that instead
  // ("Starting…"), and the plate says the state.
  const stateInHead = !busy;
  const asItem = (f: Fact): PlateStat => ({ label: f.label, value: f.value, detail: f.copy ? <CopyButton text={f.copy} label={t('copy.what', { what: f.label })} /> : undefined });
  const sshItems: PlateStat[] = !host
    ? []
    : keyFact
      ? [{ label: sshLabel, value: sshText, detail: sshCopy }, { label: keyFact.label, value: keyFact.value, detail: keyBar }]
      : [{ label: sshLabel, value: sshText, detail: <Row gap={1} wrap>{sshCopy}{keyBar}</Row> }];
  const plateItems: PlateStat[] = web ? [stateItem, ...figures] : [...(stateInHead ? [] : [stateItem]), ...figures, ...leadFacts.map(asItem), ...sshItems, ...footFacts.map(asItem)];
  const usageReload: ReactNode = usageOn && running ? <IconButton icon="reload" size="sm" label={t('usage.reload')} onPress={() => void usage.refetch()} /> : null;

  // ── Access ───────────────────────────────────────────────────────────────────────────────────────────────────
  const acc = accessOf(c);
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
      <LoginRow computer={c} />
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
        <End beside>
          {shown.href ? (
            // No own name known yet (a paid plan's server): the link still opens its panel, named "Server".
            <Link variant="nav" href={shown.href}>
              {server ? <ServerLabel computer={c} place={false} name={server} whole /> : t('fact.server')}
            </Link>
          ) : (
            <ServerLabel computer={c} place={false} name={server} whole />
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
  // Created: the exact date and time in words (the header says how long ago), in a <time> with the moment.
  const created = createdOf(c);
  const comment = typeof c.comment === 'string' ? c.comment.trim() : '';
  const details: Fact[] = [
    { label: t('fact.computer'), id: c.id },
    { label: t('fact.image'), value: <ImageFact image={c.computer_image} /> },
    ...(created ? [{ label: t('fact.created'), value: <When at={created} text={formatDateTime(created)} /> }] : []),
    ...(comment ? [{ label: t('ov.note'), value: comment, wide: true }] : []),
  ];

  const openOn = <OpenOn c={c} current={current} canStart={canStart} onStart={onStart} />;

  return (
    <TabColumn>
      {c.server_expired ? <Band tone="warn">{expiredAt ? t('ov.expiredBand', { name: c.name, date: dayText(expiredAt) }) : t('ov.expiredBandNoDate', { name: c.name })}</Band> : null}

      {web ? null : openOn}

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
        items={plateItems}
        footer={
          <Stack gap={1}>
            {web && host ? (
              <Row gap={3} wrap>
                <Facts items={keyFact ? [sshShown, keyFact] : [sshShown]} layout="line" label={t('ssh.title')} />
                {keyBar}
              </Row>
            ) : null}
            {web && footFacts.length > 0 ? <Facts items={footFacts} layout="line" label={t('ov.status')} /> : null}
            <RowNote>{sharedNote}</RowNote>
          </Stack>
        }
      >
        {upLink && !upAtUsage && sizeFirst === null ? upLink : null}
        {/* What the switch shows when there is no reading to draw under the figures. Loading and failure stay here,
            under the figures, never in place of them. */}
        {!usageOn ? (
          // The switch on the title line says it on the web; a terminal's reader meets the switch after the figures.
          web ? null : <RowNote>{t('usage.off')}</RowNote>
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
            <Icon name="hourglass" size="sm" />
            {t('usage.none')}
          </Row>
        )}
      </FeaturePlate>

      {web ? openOn : null}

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
