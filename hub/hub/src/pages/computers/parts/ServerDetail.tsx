// The server detail panel: one server's plan, place, its size (a shared plan's limits, a dedicated server's hardware),
// live usage (shared by every computer on it), its computers, the server's control commands, and its renewal and billing state. The one change it sends is a server
// command (ServerDetail.commands.tsx, send once); its other actions are links into the places that own them (billing). Mounted by the Servers view when a server's row, or a paid subscription's row, is opened.
// Payment status takes precedence in the summary. Keep any failed read visible (detail unreadable, not listed,
// full, or the room left); every block is the one Section kind (AnatomySection, as Server control is); the loose
// fallback lines became Facts rows, a Section note or a Section state.
import { useState, type ReactNode } from 'react';
import { RenameServer } from './RenameServer';
import { serverDisplay, useCore, commerceRules, listingRules, paidPlaceable, useCan, hostEnv } from '@core';
import { CardScope, CopyButton, IdChip, maskId, Row, hubLocale, usePageLink, AnatomySection, Button, Drawer, Facts, GaugeRows, InfoTip, ItemList, Link, Meter, NotifyHint, Stack, formatMemory, formatStorage, keepUnits, StatusPill, UpgradeLink, useStrings, useWindowTitleDetail, PanelSummary, Verdict, VerdictMark, type Fact, type SectionState } from '@kit';
import { links as billingLinks } from '../../billing/links';
import { links as support, putPrefill } from '../../support/links';
import { serverPresentation, coresText, cpuKind, nextRenewalFact, pctText, scheduledTerm, serverFull, stopSoon, subOf, subView, unpaidSince } from '../logic';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import type { Computer, Server, Subscription } from '../types';
import { Flag } from './Bits';
import type { ComputersListProps } from './ComputersList';
import { ServerRoomLine } from './room/Room';
import { RoomHere, ServerComputers } from './ServerComputers';
import { ServerAiInside, useAiBrief, type AiRead } from './ServerAi';
import { ServerFold } from './ServerFold';
import { ServerHardware, useHardwareWords } from './ServerHardware';
import { ServerStop } from './ServerStop';
import folded from './ServerFold.module.css';
import { ServerControl } from './ServerDetail.commands';
import { useServerFacts, useServerRuntime } from './ServerDetail.data';
import { capFull, planLimits, sizedByPlan, type PlanLimits, type ServerFacts, type ServerRuntime } from './ServerDetail.logic';
import detailStrings from './ServerDetail.strings.en.json';
import serversStrings from './servers/Servers.strings.en.json';
import { roomUpgrade, type Upgrade } from './upgrade';
import { useOut } from './useOut';
import s from './parts.module.css';

// One table: the panel's own words and the page's (usage, servers and subscription words are reused, never copied).
const strings = { ...pageStrings, ...detailStrings };
/** A billing term's standalone name (a fact's value, never inside a sentence): the common lengths by name, any other as
 *  a count of months. */
const TERM_NAMES: Readonly<Record<number, 'sub.term.monthly' | 'sub.term.quarterly' | 'sub.term.semiAnnual' | 'sub.term.yearly' | 'sub.term.twoYear'>> = {
  1: 'sub.term.monthly',
  3: 'sub.term.quarterly',
  6: 'sub.term.semiAnnual',
  12: 'sub.term.yearly',
  24: 'sub.term.twoYear',
};
const termKey = (months: number) => TERM_NAMES[months] ?? 'sub.term.months';
type T = ReturnType<typeof useStrings<typeof strings>>;

// The rental's status in words (the API's rental states); any other value shows no row, never the raw word.
const STATUS_KEY = { active: 'sd.status.active', hold: 'sd.status.hold', expired: 'sd.status.expired', terminated: 'sd.status.terminated' } as const;
const statusKey = (v: string): (typeof STATUS_KEY)[keyof typeof STATUS_KEY] | null => (Object.hasOwn(STATUS_KEY, v) ? STATUS_KEY[v as keyof typeof STATUS_KEY] : null);

const date = (iso: string | null | undefined): string | null => {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : null;
};

export interface ServerDetailProps {
  /** The Servers view's own row: the panel shows it at once and fills in the rest from the API. */
  server: Server;
  /** The list row's own id (the rental), when the view has it: with several rows for one server, exactly the one opened. */
  rentalId?: string;
  /** The page's computers (those on this server are listed). undefined: not known (still loading, or the read failed): the panel says so. */
  computers: readonly Computer[] | undefined;
  /** `computers` was read to its end; absent: not known, and the panel says that there may be more. */
  whole?: boolean;
  /** Every computer of the account, in every realm and in none, from a list read to its end; absent: not known. */
  everyone?: readonly Computer[] | undefined;
  /** `everyone` fit one page, so none can be missing; absent: the question before a reboot says "at least". */
  sure?: boolean;
  /** The page's paid subscriptions. undefined: not known, as for computers. */
  subs: readonly Subscription[] | undefined;
  review?: string | undefined;
  /** The page's list: each computer here gets its state, its button and its menu, and a new one can be made here. */
  list?: ComputersListProps | undefined;
  /** The servers' AI use, as the Servers view reads it; absent: the window says nothing of it. */
  ai?: AiRead | undefined;
  /** Every rental of this server, this one among them, and the way to another one's window. */
  rentals?: { all: readonly Server[]; onOpen: (rental: Server) => void } | undefined;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

function detailName(server: Server, f: ServerFacts | null, sub: Subscription | null, fresh: ServerFacts | null) {
  const display = fresh?.displayName || f?.displayName || server.displayName || sub?.server_display_name || '';
  if (!display && server.shown && !server.shown.named) return server.shown;
  return serverDisplay({ ...serverPresentation(server), display, plan: sub?.plan?.title || server.planTitle,
    city: f?.city || server.place, cpu: f?.cores ?? server.cpu, ram: f?.ramGb ?? server.ram });
}

/** Whether the window says in one line of its own that this server was not renewed and when it stops (ServerStop). */
function stopInLine(sub: Subscription | null, failed: boolean, list: ComputersListProps | undefined): boolean {
  const stop = commerceRules.stopAhead(sub);
  return hostEnv().browserPage === true && !!list && !!stop && !stop.deletes && !failed;
}

/** The one button that keeps a server that was not renewed: auto-renew where it is off, else the funds it lacks. */
function KeepServer({ sub, serverId, t, out }: { sub: Subscription; serverId: string; t: T; out: ReturnType<typeof useOut> }) {
  return sub.auto_renew === false
    ? <Button variant="primary" onPress={() => out.renewal(sub.id)}>{t('sd.stop.renew')}</Button>
    : <Button variant="primary" onPress={() => out.funds(serverId ? links.server(serverId) : links.servers)}>{t('sd.stop.funds')}</Button>;
}

export function ServerDetailDrawer({ server, review, rentalId, computers, whole = false, everyone, sure = false, subs, list, ai, rentals, isOpen, onOpenChange }: ServerDetailProps) {
  const t = useStrings(strings);
  const out = useOut();
  // The same read the body makes (one query): the header line says where the server is, what kind and its rental state.
  const facts = useServerFacts({ serverId: server.id, ...(rentalId ? { rentalId } : {}) }, isOpen);
  const f: ServerFacts | null = facts.isError ? null : (facts.data ?? null);
  const stKey = statusKey(f?.status || server.status);
  const sub = ['expired', 'terminated'].includes(f?.status || server.status) ? null : subOf(server, subs);
  const shown = detailName(server, f, sub, facts.fresh);
  // A subscription that owes a payment says so wherever the server's state is named (the header line, About's Status):
  // a fact, whatever this session may do about it.
  const owes = commerceRules.owesPayment(sub);
  // Pay now is the panel's one main action while the subscription owes a payment: the footer's primary, in view
  // whatever part of the panel is scrolled to, with since when it is unpaid beside it. With nothing owed the panel has
  // no footer.
  const pay = !!sub && subView(sub).pay && out.has.buy;
  // Since when it is unpaid, only with a date to say (a held subscription may have none): never "Unpaid since " alone.
  const pt = date(sub?.paid_through);
  const unpaid = pay && sub && pt ? unpaidSince(sub, pt) : null;
  // Not renewed, still running for a day: nothing takes a payment by hand that day; the way out is what renews it by itself.
  const stop = commerceRules.stopAhead(sub);
  const place = shown.includesCity ? '' : f?.city || server.place;
  // The kind from the facts once read, else from the list row (a slice or a whole machine); unknown says nothing.
  // A free server is on shared hardware whatever else its answer says or leaves out.
  const isVm = (f?.free ?? server.free) ? true : f && f.isVm !== null ? f.isVm : server.kind === 'subserver' ? true : server.kind === 'metal' ? false : null;
  const kind = isVm === null ? null : t(isVm ? 'sd.kindSlice' : 'sd.kindMetal');
  // While owed: the one word this page uses for it (the Billing pill below and the Servers table say the same).
  const status = owes || commerceRules.stopAhead(sub) ? t('sub.stPastDue') : stKey ? t(stKey) : null;
  // One line from every known part (place, kind, status), in that order; nothing known, no line.
  const line = place
    ? kind && status
      ? t('sd.line', { place, kind, status })
      : kind
        ? t('sd.lineKind', { place, kind })
        : status
          ? t('sd.lineStatus', { place, status })
          : t('sd.linePlace', { place })
    : kind && status
      ? t('sd.lineKindStatus', { kind, status })
      : isVm !== null
        ? t(isVm ? 'sd.kindSlice' : 'sd.kindMetal')
        : status
          ? t('sd.lineStatusOnly', { status })
          : null;
  // A terminal has no box under this line that says the payment is overdue, so the words are in the danger colour here,
  // in view before any scrolling, as in About's Status.
  const at = line && status && owes && hostEnv().browserPage !== true ? line.lastIndexOf(status) : -1;
  const subtitle = !line || !status || at < 0 ? line : (
    <span className={s.muted}>{line.slice(0, at).trimEnd()}<VerdictMark tone="danger">{status}</VerdictMark>{line.slice(at + status.length)}</span>
  );
  return (
    <Drawer
      sign="server"
      overlayId="computers-server-detail-drawer"
      resizeKey="computers-server-detail"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={shown.label}
      {...(subtitle ? { subtitle } : {})}
      cancel={false}
      place="middle"
      {...(pay && sub
        ? {
            primary: (
              <Button variant="primary" onPress={() => out.pay(sub.id, server.id ? links.server(server.id) : links.servers)}>
                {t('sub.payNow')}
              </Button>
            ),
            ...(unpaid
              ? { reason: unpaid.price === null ? t('sub.unpaidSince', { date: unpaid.date }) : t('sub.unpaidSincePrice', { date: unpaid.date, price: unpaid.price }) }
              : {}),
          }
        // In the browser's window the line that says when it stops carries the button.
        : stop && sub && out.has.buy && !stopInLine(sub, facts.isError, list)
          ? { primary: <KeepServer sub={sub} serverId={server.id} t={t} out={out} /> }
          : {})}
      size="md"
    >
      {isOpen ? <ServerDetailBody review={review} server={server} {...(rentalId ? { rentalId } : {})} computers={computers} whole={whole} everyone={everyone} sure={sure} subs={subs} unpaidInFooter={!!unpaid} list={list} ai={ai} rentals={rentals} onLeave={() => onOpenChange(false)} /> : null}
    </Drawer>
  );
}

/** The Disks row's value on a whole machine with two drives or more: the disks, then the info tip about RAID 0 (the SSD
 *  and NVMe sentence only when every drive is one, the halved space only for a pair) with a link to a new support ticket
 *  that asks for RAID 1 for this server. The ticket's words travel in Support's in-memory slot, never in the address. */
function RaidNote({ t, layout, server, machine, disks }: { t: T; layout: listingRules.DiskLayout; server: string; machine: string; disks: string }) {
  const supportLink = usePageLink('support');
  const { solid: kinds, pair } = layout;
  const tip = kinds ? t(pair ? 'sd.raid.tip.solid.pair' : 'sd.raid.tip.solid', { kinds }) : t(pair ? 'sd.raid.tip.pair' : 'sd.raid.tip');
  const ticket = { category: 'servers', subject: t('sd.raid.ticket.subject', { server }), body: t('sd.raid.ticket.body', { server, machine }).trim() };
  return (
    <>
      {disks}
      <InfoTip
        text={tip}
        subject={t('sd.raid.subject')}
        {...(supportLink ? { link: { href: support.newTicket, label: t('sd.raid.ask'), onPress: () => putPrefill(ticket) } } : {})}
      />
    </>
  );
}

export function ServerDetailBody({
  server,
  rentalId,
  computers,
  whole = false,
  everyone,
  sure = false,
  subs,
  review,
  unpaidInFooter = false,
  list,
  ai,
  rentals,
  onLeave,
}: Pick<ServerDetailProps, 'review' | 'server' | 'rentalId' | 'computers' | 'whole' | 'everyone' | 'sure' | 'subs' | 'list' | 'ai' | 'rentals'> & {
  /** Closes the window: New computer here opens its own. */
  onLeave?: () => void;
  /** The drawer's footer already says since when the server is unpaid (beside Pay now): the billing facts do not say it again. */
  unpaidInFooter?: boolean;
}) {
  const t = useStrings(strings);
  const words = useStrings(serversStrings);
  const out = useOut();
  // The commands are for the person's own account (the API refuses an access token): 'account' is never part of a token's access.
  const account = useCan('account');
  const core = useCore();
  const facts = useServerFacts({ serverId: server.id, ...(rentalId ? { rentalId } : {}) }, true);
  // A failed refresh leaves the older row in the query: it is not shown as if it were current.
  const f: ServerFacts | null = facts.isError ? null : (facts.data ?? null);
  // The runtime route takes the rental id (a free slice's own server id), known once the list row is.
  const rt = useServerRuntime(f?.rentalId ?? '', !!f);

  const free = f?.free ?? server.free;
  const cap = f?.cap ?? server.cap;
  const full = f ? capFull(f) : serverFull(server);
  const onIt = (c: Computer) => c.server_id === server.id || (!!f && c.server_id === f.serverId);
  const here = (computers ?? []).filter(onIt);
  // Every computer of the person's on it, whatever realm is shown; undefined: not known.
  const total = everyone?.filter(onIt).length;
  // By the server's id, never its name (logic.ts subOf).
  const sub = ['expired', 'terminated'].includes(f?.status || server.status) ? null : subOf(server, subs);
  const shown = detailName(server, f, sub, facts.fresh);
  const cores = f?.cores ?? server.cpu;
  const ram = f?.ramGb ?? server.ram;
  const disk = f?.diskGb ?? server.disk;
  const place = f?.city || server.place;
  const cc = f?.cc || server.cc;
  const days = f ? f.days : server.days;
  // The renewal row's upgrade: near or full from the highest of its room and usage meters; a whole
  // machine (the facts say not a slice) gets none.
  const run = rt.isError ? null : (rt.data ?? null);
  // A plan still being set up takes no computer yet (0 of 0): that is not a full server to upgrade.
  const up = roomUpgrade({ free, kind: f?.isVm === false ? 'metal' : server.kind, cap }, full && sub?.state !== 'provisioning', run ? [run.cpu, run.mem, run.disk] : []);

  // The disks in the Hub's units, in the Market's disk words, from the disk groups. Without groups, the API's summary
  // as given: the one opaque fallback (the Market's listing facts do the same), never rewritten.
  const diskLine = f ? (f.disks.length ? listingRules.disksLine({ disks: f.disks, diskSummary: f.diskSummary || null, diskGb: f.diskGb }) : f.diskSummary) : '';
  // A whole machine of the account's (never free, never a slice) with two drives or more comes with RAID 0: the Disks row
  // carries the info tip that says so and links to a ticket for RAID 1. Not "RAID 0" as this server's fact: a server
  // set up again on request may differ, and no read says which. Only on a current rental (active or on hold): an ended
  // one is not set up again.
  const layout = f && !f.free && f.isVm === false && (f.status === 'active' || f.status === 'hold') ? listingRules.diskLayout({ disks: f.disks, diskSummary: f.diskSummary || null, isVm: f.isVm }) : null;
  // A shared plan (free, or a slice of a shared host: the API's own flags, else the list row's kind) is sized by its plan's
  // limits, read from the plan version its subscription holds (Free: the Free plan card's facts).
  const byPlan = sizedByPlan(free, f, server.kind);
  const limits = byPlan ? planLimits({ free, cap, plan: sub?.plan, netLimitMbps: f?.netLimitMbps ?? null }) : null;
  // Shared hardware counts vCPUs, a whole machine (the facts say not a slice) its own dedicated cores; a kind nothing
  // says keeps the plain cores.
  const hwKind = free ? 'shared' : cpuKind(f?.isVm === true ? 'subserver' : f?.isVm === false ? 'metal' : server.kind);
  const hardware = [
    cores !== null ? (hwKind === 'unknown' ? keepUnits(t('srv.cpu', { count: cores })) : coresText(cores, hwKind, t)) : null,
    ram !== null ? t('srv.ram', { size: formatMemory(ram) }) : null,
    disk !== null ? t('srv.disk', { size: formatStorage(disk) }) : null,
  ].filter(Boolean);
  const network = [
    f?.bandwidthMbps ? listingRules.bandwidthLine(f.bandwidthMbps) : null,
    f?.trafficUnlimited ? t('sd.trafficUnlimited') : f?.trafficTb != null ? keepUnits(t('sd.traffic', { tb: f.trafficTb })) : null,
  ].filter(Boolean);
  const addresses = [f?.ipv4Count != null ? t('sd.ipv4', { count: f.ipv4Count }) : null].filter(Boolean);

  const stKey = statusKey(f?.status || server.status);
  // A terminal shows what the server was opened for first, its computers, then its facts and its commands; the web keeps
  // the computers and the commands after the facts and the usage.
  const web = hostEnv().browserPage === true;
  // One sentence, the most pressing first: the detail could not be read, the server is not listed, it is full; else the
  // room left. The one coloured phrase is the part that is wrong. While its subscription is still being set up, the room
  // is not yet the server's to give.
  const settingUp = sub?.state === 'provisioning';
  const overdue = commerceRules.owesPayment(sub);
  const soon = sub ? stopSoon(sub) : null;
  const verdict = facts.isError ? (
    <VerdictMark tone="warn">{t('sd.basic')}</VerdictMark>
  ) : facts.isSuccess && !f ? (
    <VerdictMark tone="warn">{t('sd.missing')}</VerdictMark>
  ) : overdue ? null : stKey && stKey !== 'sd.status.active' ? (
    <VerdictMark tone="warn">{t('sd.lineKindStatus', { kind: t(free ? 'srv.free' : 'srv.paid'), status: t(stKey) })}</VerdictMark>
  ) : soon ? (
    // Not renewed, its computers still running: when they stop comes before the room left (it takes no new computer now).
    soon.k === 'sub.stopSoonDelete' ? t('sub.stopSoonDelete', soon.v) : soon.k === 'sub.stopSoonOff' ? t('sub.stopSoonOff', soon.v) : t('sub.stopSoon', soon.v)
  ) : list ? null /* the line under its computers says the room */ : full && !settingUp ? (
    <VerdictMark tone="warn">{t('srv.capFull')}</VerdictMark>
  ) : cap && !settingUp ? (
    t('sd.verdict.room', { count: Math.max(0, cap.max - cap.used) })
  ) : null;
  // Nothing of that to say: no plate. About's Plan and Kind rows say what the server is.
  const technical = facts.fresh?.name || f?.name || server.name;
  const masked = technical.replace(/[a-f0-9]{24}/gi, maskId);
  useWindowTitleDetail(shown.label);
  // What a person asks first (its plan, place and state, then its hardware); its technical name and id are the last rows.
  // The window's own head says the place, the kind and the state (`list`: the page's window): they are not said again below it.
  const headSays = !!list;
  // On the web the window shows the readings and the computers; the rest is folded, each part with its main fact in sight.
  const folds = web && !!list;
  // The hardware stands open in the window (ServerHardware), so its About part does not say it again.
  const spot = place ? (
    <span className={s.serverLabel}>
      <Flag cc={cc}>
        <span>{[place, f?.datacenter].filter(Boolean).join(' · ')}</span>
      </Flag>
    </span>
  ) : null;
  const ticket = { server: [shown.label, masked, maskId(server.id)].filter(Boolean).join(' · '), machine: [f?.cpuModel, diskLine, place].filter(Boolean).join(' · ') };
  const inShare = new Set(['cores', 'ram', 'disk', 'net']);
  const netLimit = limits?.facts.find((x) => x.id === 'net');
  const about: Fact[] = [
    ...(folds || (headSays && !free && f?.isVm === false) ? [] : [{ label: t('sd.plan'), value: headSays && !free && sub?.plan?.title ? <Link href={billingLinks.walletOf(sub.id)}>{sub.plan.title}</Link> : t(free ? 'srv.free' : 'srv.paid') }]),
    ...(folds || (headSays && !f?.datacenter) ? [] : [{
      label: t('sd.place'),
      value: (
        <span className={s.serverLabel}>
          <Flag cc={cc}>
            <span>{[place, f?.datacenter].filter(Boolean).join(' · ') || '—'}</span>
          </Flag>
        </span>
      ),
    }]),
    ...(headSays ? [] : commerceRules.owesPayment(sub)
      ? [{ label: t('sd.status'), value: <StatusPill tone="danger" dot>{t('sub.stPastDue')}</StatusPill> }]
      : commerceRules.stopAhead(sub)
      ? [{ label: t('sd.status'), value: <StatusPill tone="warn" dot>{t('sub.stPastDue')}</StatusPill> }]
      : stKey
        ? [{ label: t('sd.status'), value: <StatusPill tone={stKey === 'sd.status.active' ? 'ok' : stKey === 'sd.status.hold' ? 'warn' : 'danger'} dot>{t(stKey)}</StatusPill> }]
        : []),
    ...(!headSays && (free || (f && f.isVm !== null)) ? [{ label: t('sd.kind'), value: free || f?.isVm ? t('sd.kindSlice') : t('sd.kindMetal') }] : []),
    // The machine's own hardware (model, cores, memory, disks, processor, network, addresses) only for a server sized by
    // it: a shared plan's server says its plan's limits instead (the Plan limits section), never the host's hardware.
    ...(!byPlan && f?.model ? [{ label: t('sd.model'), value: f.model }] : []),
    ...(!folds && !byPlan && hardware.length ? [{ label: t('sd.hardware'), value: hardware.join(' · ') }] : []),
    ...(!folds && !byPlan && diskLine ? [{ label: t('sd.disks'), value: layout ? <RaidNote t={t} layout={layout} disks={diskLine} {...ticket} /> : diskLine }] : []),
    ...(!folds && !byPlan && f?.cpuModel
      ? [
          {
            label: t('sd.cpuModel'),
            value: f.threads !== null && f.cores !== null ? `${f.cpuModel} (${keepUnits(t('sd.threads', { cores: f.cores, threads: f.threads }))})` : f.cpuModel,
          },
        ]
      : []),
    ...(!folds && !byPlan && network.length ? [{ label: t('sd.network'), value: network.join(' · ') }] : []),
    ...(!folds && !byPlan && addresses.length ? [{ label: t('sd.addresses'), value: addresses.join(' · ') }] : []),
    // A capability with a plain answer. kvm_supported is false for every free-tier server (the API
    // refuses free and paid subserver tiers), so that is the one No reason the data proves; any other
    // No (host checks, size, rental state) shows no reason. null (not known) shows no row.
    ...(f && f.kvm !== null
      ? [
          {
            label: t('sd.kvm'),
            value: f.kvm ? (
              t('sd.kvmYes')
            ) : (
              <>
                {t('sd.kvmNo')}
                {f.free ? <span className={s.muted}> {t('sd.kvmNoFree')}</span> : null}
              </>
            ),
            ...(f.kvm || !f.free ? {} : { wide: true }),
          },
        ]
      : []),
    ...(technical ? [{ label: t('sd.technical'), value: <Row gap={1} justify="end" wrap><bdi>{masked}</bdi><CopyButton text={technical} label={t('sd.copyTechnical')} /></Row> }] : []),
    ...(server.id ? [{ label: t('sd.serverId'), value: <IdChip id={server.id} /> }] : []),
  ];

  const usageRows = run ? usageOf(run) : [];
  // Loading draws the kit's rows; otherwise the readings, or the note that none can be shown (or that they are old).
  const usageState: SectionState = !!f && rt.isPending ? { kind: 'loading', rows: 3 } : { kind: 'ready' };
  const usageNote = !usageRows.length ? t('sd.usageNone') : run?.stale ? t('sd.usageStale') : null;

  const aiBrief = useAiBrief(server.id, ai);
  const [opened, setOpened] = useState<Partial<Record<Part, boolean>>>({});
  const part = (key: Part, loud = false) => ({ isOpen: opened[key] ?? loud, onOpenChange: (open: boolean) => setOpened((all) => ({ ...all, [key]: open })) });

  // What the list below leaves out, in words. "None of yours" only when no realm holds one: a realm picked lists its own.
  const listNote = (): string | null => {
    if (computers === undefined) return t('sd.computersUnknown');
    if (!whole) return t('sd.computersPartial');
    if (core.realm === 'all') return here.length ? null : t('sd.computersNone');
    if (total === undefined) return t(here.length ? 'sd.computersRealmOnly' : 'sd.computersRealmNone');
    if (total <= here.length) return here.length ? null : t('sd.computersNone');
    return here.length ? t('sd.computersRealmPart', { count: total }) : t('sd.computersRealmElse', { count: total });
  };
  const note = listNote();
  // The room: its places, none fixed (a whole machine), or nothing to say (not known, being set up, ended).
  const gone = stKey !== null && stKey !== 'sd.status.active';
  // A plan whose paid time is over takes no new computer (the API refuses it): no room is said and none is offered.
  const room = gone || settingUp || (sub && !paidPlaceable(sub)) ? undefined : cap ?? (f?.isVm === false ? null : undefined);
  const getOn = list?.onGetOn;
  const computersHere = (
    <AnatomySection
      id="server-computers"
      title={t('sd.computers')}
      headless={folds}
      // The body is the room meter (from the server's facts) and the list: both drawn as read, so ready; computers
      // not known yet are said in the note, never as none.
      state={{ kind: 'ready' }}
      {...(note ? { note } : {})}
    >
      {cap && !list ? (
        <div className={s.roomBar}>
          <Meter value={(cap.used / Math.max(1, cap.max)) * 100} label={t('sd.capacityOf', { used: cap.used, max: cap.max })} size="fill" />
          <span className={`${s.mono} ${full ? s.warnText : ''}`}>{t('srv.capOf', { used: cap.used, max: cap.max })}</span>
        </div>
      ) : null}
      <ServerRoomLine computers={here} />
      {here.length ? <ServerComputers computers={here} list={list} /> : null}
      {list && room !== undefined ? <RoomHere cap={room} server={shown.label} onNew={getOn && server.id ? () => { onLeave?.(); getOn(server.id); } : undefined} /> : null}
    </AnatomySection>
  );
  // Only a dedicated bare-metal server (not a slice, not a server whose kind the row does not say) with a current
  // rental, never a free one; inside, the API's own answer decides what is offered. A reboot stops the
  // computers of every realm: its question states the account's number ("at least" from a list of several pages), or none
  // while that is not known.
  const control = f && account && f.status === 'active' && !f.free && f.isVm === false ? (
    <ServerControl review={review} serverId={f.serverId} rentalId={f.rentalId} serverName={shown.label} computerCount={total} sure={sure}
      {...(folds ? { fold: (block: ReactNode, loud: boolean) => <ServerFold id="server-control-fold" title={t('sd.control')} {...part('control', loud)}>{block}</ServerFold> } : {})} />
  ) : null;

  // The payment verdict precedes the computers a server change would affect.
  // With the page's list the head says Unpaid and the foot since when, beside Pay now: not a third time. A detail that could
  // not be read has no other place, so it is still said here.
  const stop = commerceRules.stopAhead(sub);
  const stopShown = stopInLine(sub, facts.isError, list);
  const plate = stopShown && sub && stop ? (
    <ServerStop sub={sub} at={stop.at} count={total ?? (whole && core.realm === 'all' ? here.length : undefined)} deleted={date(sub.delete_at)}
      action={out.has.buy ? <KeepServer sub={sub} serverId={server.id} t={t} out={out} /> : undefined} />
  ) : overdue && !(list && unpaidInFooter) ? (
    <PanelSummary label={t('sd.verdictLabel')} icon="clock" value={t('sub.stPastDue')}>
      {verdict}
    </PanelSummary>
  ) : verdict !== null ? (
    <Verdict tone="state" label={t('sd.verdictLabel')}>{verdict}</Verdict>
  ) : null;

  // With the page's list it stands right under the computers that share it, three readings side by side.
  const usage = (
    <AnatomySection
      id="server-usage"
      title={t('sd.usage')}
      // The server's own sentence (the computer's Usage tab has another): true of a plan's server, a free one and a whole machine.
      {...(list ? {} : { description: t('sd.usageShared') })}
      state={usageState}
      {...(usageNote && usageState.kind === 'ready' ? { note: usageNote } : {})}
    >
      <Usage rows={usageRows} t={t} />
    </AnatomySection>
  );

  const rename = (
    <RenameServer key={JSON.stringify([core.account, core.realm, server.id, rentalId, sub?.id, facts.fresh?.rentalId, account])}
      id={server.id} detail={account && !facts.isError ? facts.fresh : null} reading={facts.reading} refresh={facts.refreshName}
      {...(folds ? { onHeld: () => setOpened((all) => ({ ...all, about: true })) } : {})} />
  );
  const billing = (
    <Billing free={free} f={f} days={days} sub={sub} subsKnown={subs !== undefined} up={up} out={out} t={t} unpaidInFooter={unpaidInFooter} stopAbove={stopShown}
      {...(folds && !free && sub?.plan?.title ? { plan: { label: t('sd.plan'), value: <Link href={billingLinks.walletOf(sub.id)}>{sub.plan.title}</Link> } } : {})} />
  );
  if (folds) {
    const view = sub ? subView(sub) : null;
    const until = sub?.paid_through ? new Date(sub.paid_through) : f?.rentalEnd ? new Date(f.rentalEnd) : null;
    const day = until && !isNaN(until.getTime()) ? until.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short' }) : null;
    const paid = view && view.tone !== 'ok' ? t(`sub.${view.key}`, { date: date(sub?.delete_at) ?? '' })
      : day ? t(sub && sub.auto_renew !== false ? 'sub.renews' : 'sub.stops', { date: day }) : null;
    // What the person has to do stands in sight: held (it may be deleted), paid but not started, or a rental that ends within a week.
    // A percent is of the plan's share only when the reading is of that share, and of the machine only when it is of the machine.
    const sizes = (run?.scope === 'subserver') !== byPlan ? {} : {
      ...(cores !== null ? { 'usage.cpu': coresText(cores, hwKind, t) } : {}),
      ...(ram !== null ? { 'usage.mem': formatMemory(ram) } : {}),
      ...(disk !== null ? { 'usage.disk': formatStorage(disk) } : {}),
    };
    const act = sub?.state === 'held' ||(!sub && !free && days !== null && days <= 7);
    return (
      <CardScope panelSections>
        <div className={s.stack}>
          {plate}
          {usageState.kind === 'loading' ? usage : usageRows.length ? (
            <div aria-label={t('sd.usage')} role="group" id="server-usage">
              <Usage rows={usageRows} t={t} sizes={sizes} />
              {usageNote ? <p className={s.help}>{usageNote}</p> : null}
            </div>
          ) : null}
          {computersHere}
          {usageState.kind !== 'loading' && !usageRows.length ? <p className={s.help}>{usageNote}</p> : null}
          {/* A whole machine: all of its hardware once its own row is read, and until then (or without it) what the list knows. */}
          <ServerHardware
            place={spot}
            {...(byPlan
              ? { share: { cores: cores !== null ? coresText(cores, 'shared', t) : '', ramGb: ram, diskGb: disk, netMbps: netLimit && typeof netLimit.value === 'number' ? netLimit.value : null, plan: free ? t('srv.free') : sub?.plan?.title ?? '' } }
              : {
                  machine: {
                    cpuModel: f?.cpuModel ?? '', cores, threads: f?.threads ?? null, ramGb: ram, ramType: f?.ramType ?? '', ramMhz: f?.ramMhz ?? null,
                    disks: f?.disks ?? [], diskSummary: f?.diskSummary ?? '', diskGb: disk,
                    bandwidthMbps: f?.bandwidthMbps ?? null, trafficTb: f?.trafficTb ?? null, trafficUnlimited: f?.trafficUnlimited ?? false, ipv4Count: f?.ipv4Count ?? null,
                  },
                  raid: layout ? <RaidNote t={t} layout={layout} disks="" {...ticket} /> : null,
                })}
          />
          <div className={folded.folds}>
            <ServerFold id="server-billing" title={t('sd.billing')} brief={free ? t('srv.free') : [sub?.plan?.title, paid].filter(Boolean).join(' · ')} {...part('billing', act)}>{billing}</ServerFold>
            {rentals && rentals.all.length > 1 ? (
              <ServerFold id="server-rentals" title={words('history')} brief={String(rentals.all.length)} {...part('rentals')}>
                <ItemList label={words('history')} items={rentals.all.map((r, i) => {
                  const state = statusKey(r.status);
                  return {
                    id: r.rentalId ?? String(i), title: words('rental', { number: i + 1 }), ...(state ? { meta: [t(state)] as const } : {}),
                    ...(r.rentalId === rentalId ? {} : { onOpen: () => rentals.onOpen(r) }),
                  };
                })} />
              </ServerFold>
            ) : null}
            {byPlan ? (
              <ServerFold id="server-plan" title={t('sd.limits')} {...part('limits')}>
                {limits ? <Facts items={limitRows({ ...limits, facts: limits.facts.filter((x) => !inShare.has(x.id)) }, t)} label={t('sd.limits')} layout="spec" columns={1} /> : <p className={s.help}>{t('sd.limitsUnknown')}</p>}
              </ServerFold>
            ) : null}
            {ai ? <ServerFold id="server-ai" title={t('srv.col.ai')} brief={aiBrief} {...part('ai')}><div className={folded.edge}><ServerAiInside id={server.id} read={ai} /></div></ServerFold> : null}
            {control}
            <ServerFold id="server-about" title={t('sd.about')} {...part('about')}>
              {rename}
              <Facts items={about} label={t('sd.about')} layout="spec" columns={1} />
            </ServerFold>
          </div>
        </div>
      </CardScope>
    );
  }

  // The drawer is the one frame: its sections are bands of it, not cards of their own.
  return (
    <CardScope panelSections>
    <div className={s.stack}>
      {/* No frame, and nothing where the panel says it already (a payment overdue: its header; the plan: About). */}
      {!web && verdict !== null ? <Verdict framed={false} label={t('sd.verdictLabel')}>{verdict}</Verdict> : null}
      {web ? plate : null}
      {computersHere}
      {list ? usage : null}
      <AnatomySection id="server-about" title={t('sd.about')}>
        {rename}
        <Facts items={about} label={t('sd.about')} layout="spec" columns={1} />
      </AnatomySection>
      {web ? null : control}

      {byPlan ? (
        <AnatomySection
          id="server-plan"
          title={t('sd.limits')}
          {...(free ? { description: t('sd.limitsFree') } : sub?.plan?.title ? { description: t('sd.limitsOf', { plan: sub.plan.title }) } : {})}
          // Drawn as read: the plan's facts, or a note that they are not known (the subscriptions not read yet, or a plan
          // version with none), never an empty list.
          state={{ kind: 'ready' }}
          {...(limits ? {} : { note: t('sd.limitsUnknown') })}
        >
          {limits ? <Facts items={limitRows(limits, t)} label={t('sd.limits')} layout="spec" columns={1} /> : null}
        </AnatomySection>
      ) : null}

      {list ? null : usage}

      {web ? control : null}

      <AnatomySection id="server-billing" title={t('sd.billing')}>
        {billing}
      </AnatomySection>
    </div>
    </CardScope>
  );
}

type Part = 'billing' | 'rentals' |'limits' | 'ai' | 'control' | 'about';

const LIMIT_LABEL = {
  computers: 'sd.limit.computers',
  cores: 'sd.limit.cores',
  ram: 'sd.limit.ram',
  disk: 'sd.limit.disk',
  io: 'sd.limit.io',
  net: 'sd.limit.net',
  snapshots: 'sd.limit.snapshots',
  aliases: 'sd.limit.aliases',
  boturls: 'sd.limit.boturls',
  ai: 'sd.limit.ai',
} as const;
const AI_TIER = { free: 'sd.limit.aiTier.free', plus: 'sd.limit.aiTier.plus', pro: 'sd.limit.aiTier.pro' } as const;

/** A shared plan's limits as rows, in the plan cards' words and order (Computers first, the AI allowance last): sizes
 *  by the kit's formatMemory and formatStorage, the AI row as the tier with its multiple ("Plus 4×"), the tier alone, or the multiple. */
function limitRows({ facts, tier }: PlanLimits, t: T): Fact[] {
  const rows: Fact[] = [];
  let mult: number | null = null;
  for (const x of facts) {
    if (x.id === 'ai') {
      mult = x.value;
      continue;
    }
    const value =
      x.id === 'ram'
        ? formatMemory(x.value)
        : x.id === 'disk'
          ? formatStorage(x.value)
          : x.id === 'io'
          ? x.write === undefined
            ? t('sd.limit.ioValue', { n: x.value })
            : t('sd.limit.ioSplit', { r: x.value, w: x.write })
          : x.id === 'net'
            ? t('sd.limit.netValue', { n: x.value })
            : String(x.value);
    rows.push({ label: t(LIMIT_LABEL[x.id]), value });
  }
  const tierName = tier ? t(AI_TIER[tier]) : null;
  const ai = tierName && mult !== null ? t('sd.limit.aiTierMult', { tier: tierName, n: mult }) : (tierName ?? (mult !== null ? t('sd.limit.aiMult', { n: mult }) : null));
  if (ai) rows.push({ label: t(LIMIT_LABEL.ai), value: ai });
  return rows;
}

type UsageKey = 'usage.cpu' | 'usage.mem' | 'usage.disk';
function usageOf(rt: ServerRuntime): (readonly [UsageKey, number])[] {
  return (
    [
      ['usage.cpu', rt.cpu],
      ['usage.mem', rt.mem],
      ['usage.disk', rt.disk],
    ] as const
  ).filter((r): r is readonly [UsageKey, number] => r[1] !== null);
}

const USAGE_NAME = { 'usage.cpu': 'processor', 'usage.mem': 'memory', 'usage.disk': 'disk' } as const;
/** How much of the server is in use. `sizes` (the web's window): what each percent is of, where that is known; its three
 *  readings are rows with the names the hardware under them has. */
function Usage({ rows, t, sizes }: { rows: readonly (readonly [UsageKey, number])[]; t: T; sizes?: Partial<Record<UsageKey, string>> | undefined }) {
  const words = useHardwareWords();
  if (sizes) return (
    <GaugeRows label={t('sd.usage')} items={rows.map(([key, v]) => {
      const what = USAGE_NAME[key], pct = t('card.use.pct', { pct: pctText(v) }), size = sizes[key];
      return { id: key, name: what === 'disk' ? t('sd.limit.disk') : words(what), amount: size ? t('usage.of', { used: pct, total: size }) : pct, bar: { share: v, says: t(key, { pct: pctText(v) }) } };
    })} />
  );
  return <Stack gap={3}>{rows.map(([key, v]) => {
    const label = t(key, { pct: pctText(v) });
    return (
      <Stack key={key} gap={1}>
        <span>{label}</span>
        <Meter value={v} label={label} size="fill" />
      </Stack>
    );
  })}</Stack>;
}

function Billing({
  free,
  f,
  days,
  sub,
  subsKnown,
  up,
  out,
  t,
  unpaidInFooter,
  stopAbove = false,
  plan,
}: {
  free: boolean;
  f: ServerFacts | null;
  days: number | null;
  sub: Subscription | null;
  subsKnown: boolean;
  up: Upgrade;
  out: ReturnType<typeof useOut>;
  t: T;
  unpaidInFooter: boolean;
  /** The top of the window says when its computers stop (ServerStop): not said again here. */
  stopAbove?: boolean;
  /** The plan's name, first in the list, where no other part of the window says it. */
  plan?: Fact;
}) {
  const v = sub ? subView(sub) : null;
  const scheduled = sub ? scheduledTerm(sub) : null;
  const nextRenewal = sub ? nextRenewalFact(sub, date(sub.paid_through) ?? '') : null;
  // Not renewed, its computers still running: when they stop and what to do before it.
  const soon = sub ? stopSoon(sub) : null;
  const unpaid = sub ? unpaidSince(sub, date(sub.paid_through) ?? '') : null;
  // Where Change billing term closes back to: this server's panel (this page's own link; no router read, so the panel
  // renders outside one too).
  const back = sub?.server_id ? links.server(sub.server_id) : links.servers;
  const gone = sub && (commerceRules.owesPayment(sub) || soon) ? date(sub.delete_at) : null;
  const end = date(f?.rentalEnd);
  // Extend rental: a whole bare-metal machine of the account's (never free, never a slice), active or on hold, whose list
  // row names its own rental (a row without one has the server's id as its rentalId: nothing to extend by). The dialog
  // reads the rental again and offers only what the API prices; it closes back to this panel.
  const extendable = !!f && !free && f.isVm === false && (f.status === 'active' || f.status === 'hold') && /^[0-9a-f]{24}$/i.test(f.rentalId) && f.rentalId !== f.serverId && out.has.extend;
  const payShown = !!v?.pay && out.has.buy;
  const items: Fact[] = [
    ...(plan ? [plan] : []),
    ...(end ? [{ label: t('sd.paidUntil'), value: end }] : []),
    // Unpaid: the day it is deleted, as Billing says it. The time left of a paid period that is over says nothing.
    ...(gone ? [{ label: t('sd.deleted'), value: t('sd.deletedValue', { date: gone }) }]
      : days !== null && !free ? [{ label: t('sd.left'), value: t('srv.days', { count: days }) }] : []),
    ...(f?.amount ? [{ label: t('sd.amount'), value: commerceRules.usdText(f.amount) }] : []),
    ...(sub && v
      ? [
          {
            label: t('sd.sub'),
            value: (
              <StatusPill tone={v.tone} dot>
                {t(`sub.${v.key}`, { date: date(sub.delete_at) ?? '' })}
              </StatusPill>
            ),
          },
          // The billing term (its name), a switch scheduled for the next renewal, and what that renewal bills.
          ...(sub.terms ? [{ label: t('sub.fact.term'), value: t(termKey(sub.terms.termMonths), { count: sub.terms.termMonths }) }] : []),
          // Only while it will happen (scheduledTerm): auto-renew on, and the scheduled term still sold.
          ...(scheduled !== null && date(sub.paid_through)
            ? [{ label: t('sub.fact.scheduled'), value: t('sub.fact.termScheduled', { count: scheduled, date: date(sub.paid_through) ?? '' }) }]
            : []),
          // What the next renewal bills. A row that owes a payment renews nothing: it says since when it is unpaid,
          // with the plan's monthly price that Pay now charges (unpaidSince; the date alone when the price is not known).
          // Said once: when the panel's footer says it beside Pay now, this row is left out.
          // Otherwise the date, under the label that fits it: "Stops one day after" with auto-renew off, else "Renews".
          ...(date(sub.paid_through)
            ? unpaid
              ? unpaidInFooter
                ? []
                : [{ label: t('sub.fact.unpaidSince'), value: unpaid.price === null ? unpaid.date : t('sub.fact.unpaidSinceValue', { date: unpaid.date, price: unpaid.price }) }]
              : soon
              ? stopAbove ? [] : [{ label: t('sub.fact.nextRenewal'), value: t(soon.k, soon.v) }]
              : nextRenewal
              ? [{ label: t('sub.fact.nextRenewal'), value: t(nextRenewal.k, nextRenewal.v) }]
              : [{ label: t(sub.auto_renew === false ? 'sub.fact.ends' : 'sub.fact.renews'), value: date(sub.paid_through) ?? '' }]
            : []),
        ]
      : []),
  ];
  // A free server has one row: nothing to renew. A paid one with nothing else listed says so in its Subscription row
  // (not known yet, or none listed).
  const known = items.length > 0;
  const rows: Fact[] = free
    ? [{ label: t('srv.sub.renews'), value: t('sd.freeNoRenew') }]
    : [...items, ...(!subsKnown ? [{ label: t('sd.sub'), value: t('sd.subUnknown') }] : !known ? [{ label: t('sd.sub'), value: t('sd.noSub') }] : [])];
  return (
    <div className={s.stack}>
      <Facts items={rows} label={t('sd.billing')} layout="spec" columns={1} />
      {!free && known ? <NotifyHint kind="rental" /> : null}
      <div className={s.row}>
        {/* Paid, but its start did not complete: the same step as Billing's Start it again, which charges nothing. */}
        {sub && v?.key === 'stResumeFailed' && out.has.buy ? (
          <Button size="sm" variant="primary" onPress={() => out.pay(sub.id, back)}>
            {t('sd.startAgain')}
          </Button>
        ) : null}
        {extendable && f ? (
          // The one accent of the row, unless Pay now (the panel's footer) holds it.
          <Button size="sm" variant={payShown ? 'secondary' : 'primary'} onPress={() => out.extend(f.rentalId, f.serverId ? links.server(f.serverId) : links.servers)}>
            {t('sd.extend')}
          </Button>
        ) : null}
        <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />
        {!free && out.has.billing ? (
          <Button size="sm" variant="secondary" onPress={() => out.billing()}>
            {t('sd.billingOpen')}
          </Button>
        ) : null}
        {/* Change billing term: an active paid server whose plan sells a term other than monthly (monthly is always one). */}
        {sub && sub.state === 'active' && sub.terms && sub.terms.planTerms.some((x) => x.termMonths > 1) && out.has.buy ? (
          <Button size="sm" variant="secondary" onPress={() => out.termSwitch(sub.id, back)}>
            {t('sub.fact.change')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
