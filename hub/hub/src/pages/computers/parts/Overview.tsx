// Launchers come first on both screens. The web pairs status with work on this computer.
// A terminal keeps the plate in one column so its figures fit below the launchers.
// The live meters share the usage query. Missing readings leave their figures unadorned.
import {
  ActionBar,
  AnatomySection,
  Band,
  CopyButton,
  ErrorState,
  Facts,
  FeaturePlate,
  Row,
  RowNote,
  formatTime,
  formatShortDateTime,
  formatElapsed,
  Stack,
  StatusPill,
  formatBinaryBytes,
  formatDateTime,
  formatMemory,
  formatStorage,
  SignText,
  Icon,
  IconButton,
  IdChip,
  InfoTip,
  Link,
  Meter,
  ShutOutCheck,
  Skeleton,
  Switch,
  UpgradeLink,
  useCanUpgrade,
  useComputerStateWord,
  useGo,
  useRestartGoesOn,
  useStrings,
  When,
  type ActionSpec,
  type Fact,
  type PlateStat,
  type SectionState,
} from '@kit';
import { ServerHover } from '@kit/thing';
import { COMPUTER_STATE_TONE, useComputerLight } from '@kit/data/ComputerRow.pure';
import { placeLine } from '@kit/pure';
import { type VersionFact, computerColor, computerSel, computerShownState, hostEnv, imageWords, listingRules, serverFragment } from '@core';
import type { ReactNode } from 'react';
import { Areas, Reading, Readings } from '@kit/look';
import { subjectOf, targetOf, useAccessLock, useCpuReread, useShownRealm, useUsage } from '../data';
import { links as billingLinks } from '../../billing/links';
import {
  access as accessOf,
  bucket,
  coresText,
  createdOf,
  dateOf,
  dayText,
  diskGbOf,
  failureOf,
  handleOf,
  selOf,
  hasSshKey,
  secondsSince,
  serverKindOf,
  serverLabel,
  sizeParts,
  sshHost,
  usageOfText,
  usageReadings,
  type UsageId,
} from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { links } from '../links';
import { AccessLock, ColourButton, Flag, ServerLabel } from './Bits';
import accessStrings from './AccessDrawer.strings.en.json';
import copyStrings from './CopyRules.strings.en.json';
import { OnThis } from './Elsewhere';
import { LoginRow } from './LoginRow';
import { OpenOn } from './OpenOn';
import { RealmsLine } from './RealmsLine';
import { Environment } from './Env';
import { Features } from './Features';
import { computerUpgrade, upgradeReadings } from './upgrade';
import { serverShown } from './serverShown';
import { useRestartSays } from './restarting';
import { useOut } from './useOut';
import { useServerOf } from './useServerOf';
import { IdRow, Mono } from './PartBits';
import { End, Keep, TabColumn, TabCols } from './TabA';
import { FactRow, FactRows } from './TabRows';
import { useZoneShown } from './ZoneShown';
import s from './parts.module.css';
import { Part } from './wall/Part';
import { Stage } from './wall/Stage';
import wall from './wall/wall.module.css';

const READY: SectionState = { kind: 'ready' };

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
  version,
  rereads,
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
  version?: { fact: VersionFact | undefined; since: string | null };
  /** Set here: whether a high CPU is about to be read again by itself. */
  rereads?: { current: boolean };
}) {
  const t = useStrings(strings);
  const copyWords = useStrings(copyStrings);
  const ta = useStrings(accessStrings);
  const go = useGo();
  const out = useOut();
  const web = hostEnv().browserPage === true;
  const zone = useZoneShown(c, !web);
  const shownRealm = useShownRealm();
  const b = bucket(c.status);
  const running = b === 'running';
  const handle = selOf(c);
  const usage = useUsage(c.id, usageOn && running);
  useCpuReread(c.id, usageOn && running, usage, rereads);
  // The server's own name (a paid plan's server is not named by the machine it runs on) and its panel's link, by the
  // row's server id (parts/serverShown.ts).
  const own = useServerOf(c);
  const lock = useAccessLock(c);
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
  const fact = running ? version?.fact : undefined;
  // While it restarts, the start known so far is about to be wrong; "Up to date since" says it once the server has answered again.
  const goesOn = useRestartGoesOn(c.id);
  const goingOp = goesOn === 'back' ? null : goesOn;
  const says = useRestartSays(c.id);
  const started = goesOn || version?.since ? null : fact?.started;
  const upFor = secondsSince(started, Date.now());
  const expiredAt = dateOf(c.server_expired_at);
  const failure = failureOf(c);
  // The size upgrade sits with the first size the row gives (CPU, else memory, else disk); in the terminal as one value with it.
  const sizeFirst = sz.cores !== null ? 'cpu' : sz.ramGb !== null ? 'memory' : disk !== null ? 'disk' : null;
  const withUp = (id: 'cpu' | 'memory' | 'disk', words: string): ReactNode =>
    upLink && !upAtUsage && sizeFirst === id ? (
      <IdRow>
        {/* A terminal has no arrow in a link and no space wide enough to part the two: "1 vCPU · Get more power ›".
            Only where the link is drawn, so neither sign ever stands alone. */}
        {canUp ? `${words} ·` : words}
        {upLink}
        {canUp ? '›' : null}
      </IdRow>
    ) : (
      words
    );
  // The plate: the state is its sentence, the size its figures (each with its live reading while Usage shows), the
  // rest its quiet facts.
  const stateWord = useComputerStateWord();
  const state = useComputerLight()(computerShownState(c), c.id);
  // The dot of the state's pill in the header above it.
  const leadTone: PlateStat['dot'] = COMPUTER_STATE_TONE[state] === 'info' ? 'neutral' : COMPUTER_STATE_TONE[state];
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
    if (value === null && !detail) return;
    // In the page the figure's words go on right after it, so the link stands under the two, never between them.
    const linked = web && upLink && !upAtUsage && sizeFirst === id;
    figures.push({ id, label, value: value === null ? '—' : web ? value : withUp(id, value), detail: linked ? <Stack gap={1}>{upLink}{detail}</Stack> : detail });
  };
  // In the page only the number is large, as short as the memory and disk beside it; its words go on from it ("4 dedicated cores").
  const dedicated = sz.cores !== null && sz.kind === 'dedicated' && web;
  const cpuNow = readingOf('cpu');
  addFigure(
    'cpu',
    !web || sz.cores === null ? t('ov.cpu') : sz.kind === 'shared' ? t('ov.fig.vcpu') : t(dedicated ? 'card.dedicated' : 'ov.fig.cores', { count: sz.cores }),
    sz.cores === null ? null : web ? String(sz.cores) : coresText(sz.cores, sz.kind, t),
    cpuNow,
  );
  addFigure('memory', t(web ? 'ov.fig.memory' : 'ov.memory'), sz.ramGb === null ? null : formatMemory(sz.ramGb), readingOf('mem'));
  addFigure(
    'disk',
    t(!web ? 'ov.disk' : disk === null && ofServer !== null ? 'ov.fig.ofServer' : 'ov.fig.disk'),
    disk !== null ? formatStorage(disk) : ofServer === null || web ? ofServer : t('usage.ofServer', { used: ofServer }),
    readingOf('disk'),
  );
  const leadFacts: Fact[] = [
    ...(reading && typeof reading.processes === 'number' ? [{ label: t('ov.processes'), value: String(reading.processes) }] : []),
  ];
  // SSH, whole on one row. Without a key: the address, and the button that adds one right beside it (the Connect tab's
  // window). With one: the command ready to paste, that the key is set, and where it is managed.
  const keyOn = hasSshKey(c);
  const command = `ssh ${host}`;
  const sshLabel = keyOn ? t('ov.sshCommand') : t('ov.sshAddress');
  const sshText = keyOn ? command : host;
  const sshCopy = <CopyButton text={sshText} label={t('copy.what', { what: sshLabel })} />;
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
    ...(failure ? [{ label: t('ov.failed'), value: t(`ov.failed.${failure}`), wide: true }] : []),
    // The API doesn't say which step of a copy failed. Its firewall rules can be the reason, and a copy without them has a price.
    ...(failure === 'COPY_FAILED' ? [{ label: copyWords('failed.again'), value: copyWords('failed.why'), wide: true }] : []),
  ];
  const stateItem: PlateStat = {
    id: 'state',
    dot: goingOp ? 'neutral' : leadTone,
    label: t('ov.state'),
    value: goingOp ? t(`op.busy.${goingOp}`) : stateWord(state),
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
  const plateItems: PlateStat[] = web ? (figures.length ? figures : [stateItem]) : [...(stateInHead ? [] : [stateItem]), ...figures, ...leadFacts.map(asItem), ...sshItems, ...footFacts.map(asItem)];
  const usageReload: ReactNode = usageOn && running ? <IconButton icon="reload" size="sm" label={t('usage.reload')} onPress={() => void usage.refetch()} /> : null;

  // ── Access ───────────────────────────────────────────────────────────────────────────────────────────────────
  const accWord = lock.way ? ta('acc.way.short') : t(`access.word.${accessOf(lock.computer).state}`);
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
        lead={<AccessLock {...lock} onView={() => go(toPermissions)} />}
        name={t('ov.who')}
        end={
          <Link variant="nav" href={toPermissions} iconEnd="chevron-right">
            {t('fact.accessLink')}
          </Link>
        }
      >
        {accWord}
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
  const placeWords = [serverFragment(listingRules.cityHere(sv?.city, sv?.country)), serverFragment(listingRules.landHere(sv?.country_name, sv?.country))]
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
            <ServerHover computer={c.id} info>
              <Link variant="nav" href={shown.href}>
                {server ? <ServerLabel computer={c} place={false} name={server} whole card="around" /> : t('fact.server')}
              </Link>
            </ServerHover>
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
                <Flag cc={serverLabel(c).cc} place={placeLine(sv ?? {}, placeWords)}>{placeWords}</Flag>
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
                <SignText sign={endsPassed ? { icon: 'warn' } : undefined}>{dayText(ends)}</SignText>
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
                <SignText sign={{ colour }}><code>{colour}</code></SignText>
              </ColourButton>
            ) : (
              <End>
                <SignText sign={{ colour }}><code>{colour}</code></SignText>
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
    ...(zone ? [zone] : []),
    ...(created ? [{ label: t('fact.created'), value: <When at={created} text={formatDateTime(created)} /> }] : []),
    ...(comment ? [{ label: t('ov.note'), value: comment, wide: true }] : []),
  ];

  const openOn = web ? <Stage c={c} current={current} canStart={canStart} onStart={onStart} version={goesOn || version?.since ? undefined : fact} busy={busy} /> : <OpenOn c={c} current={current} canStart={canStart} onStart={onStart} />;

  const statusTools = (
    <Row gap={1} wrap>
      <Switch label={t('usage.show')} isSelected={usageOn} onChange={onUsageOn} />
      {usageReload}
    </Row>
  );
  const statusFoot = (
        <Stack gap={1}>
          {/* The large screen says the state; what a reading adds to it stands here. */}
          {web && figures.length > 0 && leadFacts.length > 0 ? <Facts items={leadFacts} layout="line" label={t('ov.state')} /> : null}
          {web && footFacts.length > 0 ? <Facts items={footFacts} layout="line" label={t('ov.status')} /> : null}
          {/* Not while it goes on or did not answer in time: the server knows the version long before the computer answers. */}
          {version?.since && !goingOp && !says && <StatusPill quiet>{t('ov.currentSince', { time: formatTime(version.since) })}</StatusPill>}
          {!web && started && upFor !== null && <StatusPill quiet>{t('ov.runningSince', { time: formatShortDateTime(started), duration: formatElapsed(upFor) })}</StatusPill>}
          <RowNote>{sharedNote}</RowNote>
        </Stack>
  );
  const statusBody = (
    <>
      {upLink && !upAtUsage && sizeFirst === null ? upLink : null}
      {/* What the switch shows when there is no reading to draw under the figures. Loading and failure stay here,
          under the figures, never in place of them. */}
      {!usageOn ? (
        // The switch on the title line says it on the web; a terminal's reader meets the switch after the figures.
        web ? null : <RowNote>{t('usage.off')}</RowNote>
      ) : !running ? (
        <SignText sign={{ icon: 'stop' }}>{t('usage.notRunning', { name: c.name })}</SignText>
      ) : usage.isPending ? (
        <Skeleton variant="text" rows={1} />
      ) : usage.isError ? (
        <ErrorState size="sm" title={t('usage.failed')} error={usage.error} onRetry={() => void usage.refetch()} />
      ) : usage.data ? (
        upLink && upAtUsage ? upLink : null
      ) : (
        <SignText sign={{ icon: 'hourglass' }}>{t('usage.none')}</SignText>
      )}
    </>
  );
  const status = web ? (
    <Part id="status" title={t('ov.status')} action={statusTools}>
      <Stack gap={4}>
        {/* Its state is a word, no figure to count something with. */}
        {figures.length > 0
          ? <div className={wall.three}><Readings>{figures.map((x) => <Reading key={x.id ?? x.label} label={x.label} value={x.value} means={x.detail} />)}</Readings></div>
          : <Facts items={[{ label: stateItem.label, value: stateItem.value }, ...leadFacts]} label={t('ov.state')} />}
        {statusBody}
        {statusFoot}
      </Stack>
    </Part>
  ) : (
    <FeaturePlate id="status" label={t('ov.status')} title={t('ov.status')} tools={statusTools} items={plateItems} footer={statusFoot}>{statusBody}</FeaturePlate>
  );
  const environment = <Environment key={`${c.id}-env`} c={c} />;
  const work = <OnThis c={c} current={current} />;
  // Above the launchers: the access rules that keep this Hub out, with the way to them.
  const subject = subjectOf(c);
  const shut = running && subject.server ? <ShutOutCheck target={targetOf(subject)} /> : null;

  if (web) {
    return (
      <TabColumn>
        {c.server_expired ? <Band tone="warn">{expiredAt ? t('ov.expiredBand', { name: c.name, date: dayText(expiredAt) }) : t('ov.expiredBandNoDate', { name: c.name })}</Band> : null}
        {shut}
        <Areas>
          {/* Each column keeps its own heights, so a short area leaves no blank half beside a tall one. */}
          <div className={wall.column}>
            {openOn}
            {work}
            <Features key={`${c.id}-features`} c={c} projects={projects} />
          </div>
          <div className={wall.column}>
            {status}
            {/* The SSH command stands on Connect, one press from the SSH tile and from the key's row. */}
            <Part id="access" title={t('fact.access')}>{accessRows}</Part>
            <Part id="placement" title={t('ov.where')}>
              <Facts items={where} layout="spec" columns={1} label={t('ov.where')} />
            </Part>
            {environment}
            <Part id="facts" title={t('facts.title')}>
              <Facts items={details} layout="spec" columns={1} label={t('facts.title')} />
            </Part>
          </div>
        </Areas>
      </TabColumn>
    );
  }
  return (
    <TabColumn>
      {c.server_expired ? <Band tone="warn">{expiredAt ? t('ov.expiredBand', { name: c.name, date: dayText(expiredAt) }) : t('ov.expiredBandNoDate', { name: c.name })}</Band> : null}
      {shut}
      {openOn}
      {web ? <TabCols>{status}{work}</TabCols> : status}
      <TabCols>
        <Stack>
          {!web ? work : null}
          {/* Keyed by the computer: an open question or a shown refusal never carries over to another computer. */}
          <Features key={`${c.id}-features`} c={c} projects={projects} />
          {web ? environment : null}
        </Stack>
        <Stack>
          <AnatomySection headingStyle="group" id="access" title={t('fact.access')} state={READY} flush>
            {accessRows}
          </AnatomySection>
          <AnatomySection headingStyle="group" id="placement" title={t('ov.where')} state={READY}>
            <Facts items={where} layout="spec" columns={1} label={t('ov.where')} />
          </AnatomySection>
          {!web ? environment : null}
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
export function ImageFact({ image }: { image: unknown }) {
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
    <SignText sign={{ icon: 'linux' }}>
      <InfoTip text={t('fact.imageTip', { raw })} subject={t('fact.image')}>
        {t('create.imageFixed')}
      </InfoTip>
    </SignText>
  );
}

/** The project's name, a link to its row in the Projects view, then its id copy-only (the header names the project, so the
 *  id is never shown a second time). A project not listed has only its id: the masked chip. */
export function ProjectFact({ id, projects }: { id: string; projects: Project[] | undefined }) {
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
