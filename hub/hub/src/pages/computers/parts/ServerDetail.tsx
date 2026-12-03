// The server detail panel: one server's plan, place, hardware, live usage (shared by every computer on it),
// its computers, the server's control commands, and its renewal and billing state. The one change it sends is a server
// command (ServerDetail.commands.tsx, send once); its other actions are links into the places that own them (billing). Mounted by the Servers view when a server's row, or a paid subscription's row, is opened.
// A calm Verdict plate on top says what is true of the server now (detail unreadable, not listed,
// full, or the room left); every block is the one Section kind (AnatomySection, as Server control is); the loose
// fallback lines became Facts rows, a Section note or a Section state.
import { commerceRules, listingRules, useCan } from '@core';
import { hubLocale, usePageLink, AnatomySection, Button, Drawer, Facts, InfoTip, Link, Meter, NotifyHint, formatStorage, StatusPill, UpgradeLink, useStrings, Verdict, VerdictMark, type Fact, type SectionState } from '@kit';
import { links as billingLinks } from '../../billing/links';
import { links as support, putPrefill } from '../../support/links';
import { coresText, cpuKind, handleOf, nextRenewalFact, pctText, renewsLine, scheduledTerm, serverFull, subOf, subView, unpaidSince } from '../logic';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import type { Computer, Server, Subscription } from '../types';
import { Flag } from './Bits';
import { ServerControl } from './ServerDetail.commands';
import { useServerFacts, useServerRuntime } from './ServerDetail.data';
import { capFull, type ServerFacts, type ServerRuntime } from './ServerDetail.logic';
import detailStrings from './ServerDetail.strings.en.json';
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
  /** The page's paid subscriptions. undefined: not known, as for computers. */
  subs: readonly Subscription[] | undefined;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ServerDetailDrawer({ server, rentalId, computers, subs, isOpen, onOpenChange }: ServerDetailProps) {
  const t = useStrings(strings);
  const out = useOut();
  // The same read the body makes (one query): the header line says where the server is, what kind and its rental state.
  const facts = useServerFacts({ serverId: server.id, ...(rentalId ? { rentalId } : {}) }, isOpen);
  const f: ServerFacts | null = facts.isError ? null : (facts.data ?? null);
  const stKey = statusKey(f?.status || server.status);
  const sub = subOf(server, subs);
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
  const place = f?.city || server.place;
  // The kind from the facts once read, else from the list row (a slice or a whole machine); unknown says nothing.
  const isVm = f && f.isVm !== null ? f.isVm : server.kind === 'subserver' ? true : server.kind === 'metal' ? false : null;
  const kind = isVm === null ? null : t(isVm ? 'sd.kindSlice' : 'sd.kindMetal');
  // While owed: the one word this page uses for it (the Billing pill below and the Servers table say the same).
  const status = owes ? t('sub.stPastDue') : stKey ? t(stKey) : null;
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
  return (
    <Drawer
      overlayId="computers-server-detail-drawer"
      resizeKey="computers-server-detail"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={server.name}
      {...(line ? { subtitle: line } : {})}
      cancel={false}
      {...(pay && sub
        ? {
            primary: (
              <Button variant="primary" onPress={() => out.pay(sub.id, links.server(server.id || server.name))}>
                {t('sub.payNow')}
              </Button>
            ),
            ...(unpaid
              ? { reason: unpaid.price === null ? t('sub.unpaidSince', { date: unpaid.date }) : t('sub.unpaidSincePrice', { date: unpaid.date, price: unpaid.price }) }
              : {}),
          }
        : {})}
      size="md"
    >
      {isOpen ? <ServerDetailBody server={server} {...(rentalId ? { rentalId } : {})} computers={computers} subs={subs} /> : null}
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

export function ServerDetailBody({ server, rentalId, computers, subs }: Pick<ServerDetailProps, 'server' | 'rentalId' | 'computers' | 'subs'>) {
  const t = useStrings(strings);
  const out = useOut();
  // The commands are for the person's own account (the API refuses an access token): 'account' is never part of a token's access.
  const account = useCan('account');
  const facts = useServerFacts({ serverId: server.id, ...(rentalId ? { rentalId } : {}) }, true);
  // A failed refresh leaves the older row in the query: it is not shown as if it were current.
  const f: ServerFacts | null = facts.isError ? null : (facts.data ?? null);
  // The runtime route takes the rental id (a free slice's own server id), known once the list row is.
  const rt = useServerRuntime(f?.rentalId ?? '', !!f);

  const free = f?.free ?? server.free;
  const cap = f?.cap ?? server.cap;
  const full = f ? capFull(f) : serverFull(server);
  const here = (computers ?? []).filter((c) => c.server_id === server.id || (!!f && c.server_id === f.serverId));
  // By the server's id, never its name (logic.ts subOf).
  const sub = subOf(server, subs);
  const cores = f?.cores ?? server.cpu;
  const ram = f?.ramGb ?? server.ram;
  const disk = f?.diskGb ?? server.disk;
  const place = f?.city || server.place;
  const cc = f?.cc || server.cc;
  const days = f ? f.days : server.days;
  // The renewal row's upgrade: near or full from the highest of its room and usage meters; a whole
  // machine (the facts say not a slice) gets none.
  const run = rt.isError ? null : (rt.data ?? null);
  const up = roomUpgrade({ free, kind: f?.isVm === false ? 'metal' : server.kind, cap }, full, run ? [run.cpu, run.mem, run.disk] : []);

  // The disks in the Hub's units, in the Market's disk words, from the disk groups. Without groups, the API's summary
  // as given: the one opaque fallback (the Market's listing facts do the same), never rewritten.
  const diskLine = f ? (f.disks.length ? listingRules.disksLine({ disks: f.disks, diskSummary: f.diskSummary || null, diskGb: f.diskGb }) : f.diskSummary) : '';
  // A whole machine of the account's (never free, never a slice) with two drives or more comes with RAID 0: the Disks row
  // carries the info tip that says so and links to a ticket for RAID 1. Not "RAID 0" as this server's fact: a server
  // set up again on request may differ, and no read says which. Only on a current rental (active or on hold): an ended
  // one is not set up again.
  const layout = f && !f.free && f.isVm === false && (f.status === 'active' || f.status === 'hold') ? listingRules.diskLayout({ disks: f.disks, diskSummary: f.diskSummary || null, isVm: f.isVm }) : null;
  // Shared hardware counts vCPUs, a whole machine (the facts say not a slice) its own dedicated cores; a kind nothing
  // says keeps the plain cores.
  const hwKind = free ? 'shared' : cpuKind(f?.isVm === true ? 'subserver' : f?.isVm === false ? 'metal' : server.kind);
  const hardware = [
    cores !== null ? (hwKind === 'unknown' ? t('srv.cpu', { count: cores }) : coresText(cores, hwKind, t)) : null,
    ram !== null ? t('srv.ram', { size: formatStorage(ram) }) : null,
    disk !== null ? t('srv.disk', { size: formatStorage(disk) }) : null,
  ].filter(Boolean);
  const network = [
    f?.bandwidth || null,
    f?.trafficUnlimited ? t('sd.trafficUnlimited') : f?.trafficTb != null ? t('sd.traffic', { tb: f.trafficTb }) : null,
  ].filter(Boolean);
  const addresses = [f?.ipv4Count != null ? t('sd.ipv4', { count: f.ipv4Count }) : null].filter(Boolean);

  const stKey = statusKey(f?.status || server.status);
  const about: Fact[] = [
    { label: t('sd.plan'), value: free ? <StatusPill tone="info">{t('srv.free')}</StatusPill> : <StatusPill>{t('srv.paid')}</StatusPill> },
    {
      label: t('sd.place'),
      value: (
        <span className={s.serverLabel}>
          <Flag cc={cc} />
          <span>{[place, f?.datacenter].filter(Boolean).join(' · ') || '—'}</span>
        </span>
      ),
    },
    ...(commerceRules.owesPayment(sub) ? [{ label: t('sd.status'), value: t('sub.stPastDue') }] : stKey ? [{ label: t('sd.status'), value: t(stKey) }] : []),
    ...(f && f.isVm !== null ? [{ label: t('sd.kind'), value: f.isVm ? t('sd.kindSlice') : t('sd.kindMetal') }] : []),
    ...(f?.model ? [{ label: t('sd.model'), value: f.model }] : []),
    ...(hardware.length ? [{ label: t('sd.hardware'), value: hardware.join(' · ') }] : []),
    ...(diskLine ? [{ label: t('sd.disks'), value: layout ? <RaidNote t={t} layout={layout} disks={diskLine} server={server.name} machine={[f?.cpuModel, diskLine, place].filter(Boolean).join(' · ')} /> : diskLine }] : []),
    ...(f?.cpuModel
      ? [
          {
            label: t('sd.cpuModel'),
            value: f.threads !== null && f.cores !== null ? `${f.cpuModel} (${t('sd.threads', { cores: f.cores, threads: f.threads })})` : f.cpuModel,
          },
        ]
      : []),
    ...(network.length ? [{ label: t('sd.network'), value: network.join(' · ') }] : []),
    ...(addresses.length ? [{ label: t('sd.addresses'), value: addresses.join(' · ') }] : []),
    // A capability with a plain answer. kvm_supported is false for every free-tier server (the API
    // refuses free and paid subserver tiers), so that is the one No reason the data proves; any other
    // No (host checks, size, rental state) shows no reason. null (not known) shows no row.
    ...(f && f.kvm !== null
      ? [
          {
            label: t('sd.kvm'),
            value: f.kvm ? (
              <StatusPill tone="ok">{t('sd.kvmYes')}</StatusPill>
            ) : (
              <>
                <StatusPill>{t('sd.kvmNo')}</StatusPill>
                {f.free ? <span className={s.muted}> {t('sd.kvmNoFree')}</span> : null}
              </>
            ),
            ...(f.kvm || !f.free ? {} : { wide: true }),
          },
        ]
      : []),
  ];

  // One sentence, the most pressing first: the detail could not be read, the server is not listed, it is full; else the
  // room left, else its plan. The one coloured phrase is the part that is wrong. While its subscription is still being
  // set up, the room is not yet the server's to give: its plan only.
  const settingUp = sub?.state === 'provisioning';
  const verdict = facts.isError ? (
    <VerdictMark tone="warn">{t('sd.basic')}</VerdictMark>
  ) : facts.isSuccess && !f ? (
    <VerdictMark tone="warn">{t('sd.missing')}</VerdictMark>
  ) : full && !settingUp ? (
    <VerdictMark tone="warn">{t('srv.capFull')}</VerdictMark>
  ) : cap && !settingUp ? (
    t('sd.verdict.room', { count: Math.max(0, cap.max - cap.used) })
  ) : (
    t(free ? 'sd.verdict.free' : 'sd.verdict.paid')
  );
  const usageRows = run ? usageOf(run) : [];
  // Loading draws the kit's rows; otherwise the readings, or the note that none can be shown (or that they are old).
  const usageState: SectionState = !!f && rt.isPending ? { kind: 'loading', rows: 3 } : { kind: 'ready' };
  const usageNote = !usageRows.length ? t('sd.usageNone') : run?.stale ? t('sd.usageStale') : null;

  return (
    <div className={s.stack}>
      <Verdict label={t('sd.verdictLabel')}>{verdict}</Verdict>
      <AnatomySection id="server-about" title={t('sd.about')}>
        <Facts items={about} label={t('sd.about')} layout="spec" columns={1} />
      </AnatomySection>

      <AnatomySection
        id="server-usage"
        title={t('sd.usage')}
        description={t('usage.shared', { server: server.name })}
        state={usageState}
        {...(usageNote && usageState.kind === 'ready' ? { note: usageNote } : {})}
      >
        <Usage rows={usageRows} t={t} />
      </AnatomySection>

      <AnatomySection
        id="server-computers"
        title={t('sd.computers')}
        // The body is the room meter (from the server's facts) and the list: both drawn as read, so ready; computers
        // not known yet are said in the note, never as none.
        state={{ kind: 'ready' }}
        {...(computers === undefined ? { note: t('sd.computersUnknown') } : !here.length ? { note: t('sd.computersNone') } : {})}
      >
        {cap ? (
          <div className={s.roomBar}>
            <Meter value={(cap.used / Math.max(1, cap.max)) * 100} label={t('sd.capacityOf', { used: cap.used, max: cap.max })} size="fill" />
            <span className={`${s.mono} ${full ? s.warnText : ''}`}>{t('srv.capOf', { used: cap.used, max: cap.max })}</span>
          </div>
        ) : null}
        {here.length ? (
          <ul className={s.plain}>
            {here.map((c) => (
              <li key={c.id}>
                <Link variant="nav" href={links.item(handleOf(c))}>
                  {c.name} {t('nav.more')}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </AnatomySection>

      {/* Only a dedicated bare-metal server (not a slice, not a server whose kind the row does not say) with a current
          rental, never a free one; inside, the API's own answer decides what is offered. */}
      {f && account && f.status === 'active' && !f.free && f.isVm === false ? (
        <ServerControl serverId={f.serverId} rentalId={f.rentalId} serverName={server.name} computerCount={computers === undefined ? undefined : here.length} />
      ) : null}

      <AnatomySection id="server-billing" title={t('sd.billing')}>
        <Billing free={free} f={f} days={days} sub={sub} subsKnown={subs !== undefined} up={up} out={out} t={t} />
      </AnatomySection>
    </div>
  );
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

function Usage({ rows, t }: { rows: readonly (readonly [UsageKey, number])[]; t: T }) {
  return (
    <div className={s.stack}>
      {rows.map(([key, v]) => (
        <div key={key} className={s.tileBars}>
          <Meter value={v} label={t(key, { pct: pctText(v) })} size="fill" />
          <span className={s.mono}>{t(key, { pct: pctText(v) })}</span>
        </div>
      ))}
    </div>
  );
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
}: {
  free: boolean;
  f: ServerFacts | null;
  days: number | null;
  sub: Subscription | null;
  subsKnown: boolean;
  up: Upgrade;
  out: ReturnType<typeof useOut>;
  t: T;
}) {
  const v = sub ? subView(sub) : null;
  const scheduled = sub ? scheduledTerm(sub) : null;
  const nextRenewal = sub ? nextRenewalFact(sub, date(sub.paid_through) ?? '') : null;
  const unpaid = sub ? unpaidSince(sub, date(sub.paid_through) ?? '') : null;
  // Where Change billing term closes back to: this server's panel (this page's own link; no router read, so the panel
  // renders outside one too).
  const back = sub?.server_name ? links.server(sub.server_name) : links.servers;
  const end = date(f?.rentalEnd);
  // Extend rental: a whole bare-metal machine of the account's (never free, never a slice), active or on hold, whose list
  // row names its own rental (a row without one has the server's id as its rentalId: nothing to extend by). The dialog
  // reads the rental again and offers only what the API prices; it closes back to this panel.
  const extendable = !!f && !free && f.isVm === false && (f.status === 'active' || f.status === 'hold') && /^[0-9a-f]{24}$/i.test(f.rentalId) && f.rentalId !== f.serverId && out.has.extend;
  const payShown = !!v?.pay && out.has.buy;
  const items: Fact[] = [
    ...(end ? [{ label: t('sd.paidUntil'), value: end }] : []),
    ...(days !== null && !free ? [{ label: t('sd.left'), value: t('srv.days', { count: days }) }] : []),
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
          ...(date(sub.paid_through)
            ? unpaid
              ? [{ label: t('sub.fact.unpaidSince'), value: unpaid.price === null ? unpaid.date : t('sub.fact.unpaidSinceValue', { date: unpaid.date, price: unpaid.price }) }]
              : nextRenewal
              ? [{ label: t('sub.fact.nextRenewal'), value: t(nextRenewal.k, nextRenewal.v) }]
              : [
                  {
                    label: t('srv.sub.renews'),
                    value: (({ k, v }) => t(k, v))(renewsLine(sub, date(sub.paid_through) ?? '')),
                  },
                ]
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
        {extendable && f ? (
          // The one accent of the row, unless Pay now (the panel's footer) holds it.
          <Button size="sm" variant={payShown ? 'secondary' : 'primary'} onPress={() => out.extend(f.rentalId, f.name ? links.server(f.name) : links.servers)}>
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
