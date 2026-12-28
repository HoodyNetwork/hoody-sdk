// Usage: what this account has used against its plan's limits, card by card (addresses, sending today, storage,
// automation, forwarding, plan rules). A count the server did not send is "unknown", never 0. While the usage read is
// out, every card shows the kit's loading state in its place; when it failed, the page shows one failed state with one
// Try again (never one per card).
import { useFreePlanStatus } from '@core';
import { DashboardPage, DetailPage, Facts, Link, Meter, Notice, PageLinkTo, Row, RowNote, Skeleton, Stack, StatusPill, SubSection, Tag, Widget, formatBinaryBytes, formatNumber, keepUnits, usePageLink, useShellData, useStrings, type Fact } from '@kit';
import { LIMIT_KEYS, freeServerMailboxes, freeServerSends, limitState, needsServer, sendingMode, type LimitKey, type Usage, type UsageItem } from '../logic';
import type { ReactNode } from 'react';
import { links as homeLinks } from '../../home/links';
import { links as billingLinks } from '../../billing/links';
import strings from '../strings.en.json';
import { MailServerChoice, ShowAllRealms, StoppedBand, useMailCtx, when } from './common';
import { useCanUpgradePlan } from './upgrade';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** The terminal's least card width here (the kit's is 38): a mailbox's address and its "4 of 250" share a line. */
const USAGE_CARD_MIN = 44;

// The cards that can carry a warning (sending today and storage, per mailbox) come first, so a near limit is never below the fold.
const CARDS = [
  { id: 'sending', keys: ['sends_per_account_per_day', 'sends_per_mailbox_per_day'] },
  { id: 'storage', keys: ['storage_per_account_mb', 'mail_cache_mb'] },
  { id: 'addresses', keys: ['max_mailboxes', 'max_base_addresses', 'max_aliases', 'max_throwaways', 'throwaways_per_day', 'max_custom_domains'] },
  { id: 'automation', keys: ['max_hooks', 'hook_calls_per_day', 'ai_filter_calls_per_day'] },
  { id: 'forwarding', keys: ['max_forward_destinations', 'forwards_per_day'] },
] as const satisfies readonly { id: string; keys: readonly LimitKey[] }[];

const FEATURES = {
  subdomain_granted: 'usage.feature.subdomain_granted',
  custom_domains_allowed: 'usage.feature.custom_domains_allowed',
  catch_all_allowed: 'usage.feature.catch_all_allowed',
  plus_addressing_allowed: 'usage.feature.plus_addressing_allowed',
  ai_filter_allowed: 'usage.feature.ai_filter_allowed',
  forwarding_allowed: 'usage.feature.forwarding_allowed',
  auto_reply_allowed: 'usage.feature.auto_reply_allowed',
  sharing_allowed: 'usage.feature.sharing_allowed',
} as const;
// Some use is never an empty bar: 37 of 10,000 lights the first segment.
// An amount is one piece: "1.9 GB of 2 GB" never breaks inside (a tag before it wraps above it on a narrow row).
const whole = (s: string) => s.replace(/ /g, '\u00A0');
const pct = (used: number, max: number) => (max > 0 ? Math.min(100, used > 0 ? Math.max(1, Math.round((used / max) * 100)) : 0) : 0);

/** A count against its ceiling, as a row's value: its tags (when it has any), "used of max", then its bar. The bar
 *  comes last and is one width, so every bar of a card starts and ends on the same two edges whatever the amount's
 *  length. The amount and its bar are a pair: on a narrow row the tags go above the pair first, and only a row too
 *  narrow for the pair itself (a long amount in a half-width card, an 80-column terminal) puts the bar under its amount. */
function counted(pctOf: number, amount: string, label: string, tags?: ReactNode, tone?: 'neutral', href?: string): ReactNode {
  return (
    <Row justify="end" gap={1} wrap>
      {tags}
      <Row justify="end" gap={1} wrap>
        {href ? <Link href={href} variant="nav">{whole(amount)}</Link> : whole(amount)}
        <Meter value={pctOf} label={label} {...(tone ? { tone } : {})} />
      </Row>
    </Row>
  );
}

/** One limit with a known count, as a row: its name at the start; at the end a Custom limit tag when an admin set it
 *  for this account, a tag when it is near or at the limit, "used of max" and its bar. Every card draws its counts this
 *  one way (same bar, same edges). No known ceiling: the count alone, said as having no limit. */
function limitFact(t: T, k: LimitKey, it: UsageItem & { used: number }, noServer = false): Fact {
  const max = it.effectiveMax ?? it.max ?? 0;
  const unit = (n: number) => (it.kind === 'bytes' ? formatBinaryBytes(n * 1024 * 1024) : formatNumber(n));
  const label = t(`usage.label.${k}` as 'usage.label.max_mailboxes');
  // The fast-reading space is a cache: being full is normal (what is needed least makes room) and nothing stops, so it
  // is a plain row with no near or at-limit tag; 0 means no such space for this account, said as "0 MB".
  const cache = k === 'mail_cache_mb';
  if (cache && !(max > 0)) return { label, value: it.custom ? <Row justify="end" gap={1} wrap><Tag tone="neutral">{t('usage.custom')}</Tag>{keepUnits(t('usage.mb', { max: '0' }))}</Row> : keepUnits(t('usage.mb', { max: '0' })) };
  // A limit of 0 is a part the plan leaves out ("Not included"); only a ceiling the server did not set reads as no limit.
  // No mailbox without a server (needsServer): said as that, never as a part of the plan.
  if (max === 0) return { label, value: t(noServer && k === 'max_mailboxes' ? 'usage.needsServer' : 'usage.notIncluded') };
  if (!(max > 0)) return { label, value: t('usage.noLimit', { used: unit(it.used) }) };
  const amount = t('usage.of', { used: unit(it.used), max: unit(max) });
  const st = cache ? 'room' : limitState(it);
  return {
    label,
    value: counted(
      pct(it.used, max),
      amount,
      t('usage.line', { what: label, amount }),
      <>
        {it.custom ? <Tag tone="neutral">{t('usage.custom')}</Tag> : null}
        {st === 'full' ? <StatusPill tone="warn" dot>{t('usage.atLimit')}</StatusPill> : st === 'near' ? <StatusPill tone="warn" dot>{t('usage.nearLimit')}</StatusPill> : null}
      </>,
      // A full cache is its normal state: its bar never turns to a warning colour.
      cache ? 'neutral' : undefined,
    ),
  };
}

/** The account's storage in MB, summed from its mailboxes when every one of them reported it (the API sends no
 *  account-wide count); undefined otherwise. */
function accountStorageMb(u: Usage): number | undefined {
  if (u.mailboxes.length === 0 || u.mailboxes.some((m) => m.storageUsed === undefined)) return undefined;
  return u.mailboxes.reduce((n, m) => n + (m.storageUsed ?? 0), 0) / (1024 * 1024);
}
/** A card's item with its count: the server's own, else (account storage) the sum of the mailboxes, only when they are
 *  all of the account's (never on a realm view or a key limited to one realm, which see only some of them). */
function itemOf(u: Usage, k: LimitKey, partial: boolean): UsageItem | undefined {
  const it = u.items.get(k);
  if (!it || it.used !== undefined || k !== 'storage_per_account_mb' || partial) return it;
  const used = accountStorageMb(u);
  return used === undefined ? it : { ...it, used };
}

/** One limit of a card whose count the server did not send, as a label and value row (none when it has a count). A
 *  key limited to one realm is never told account-wide counts: it sees the limit alone. */
function unknownFact(t: T, k: LimitKey, u: Usage, partial: boolean): Fact | undefined {
  const it = itemOf(u, k, partial);
  // The per-mailbox daily count is drawn per mailbox (CardBody), not as one unknown total.
  if (!it || it.used !== undefined || (k === 'sends_per_mailbox_per_day' && u.mailboxes.some((m) => m.sendsMax > 0))) return undefined;
  const max = it.effectiveMax ?? it.max ?? 0;
  const unit = (n: number) => (it.kind === 'bytes' ? formatBinaryBytes(n * 1024 * 1024) : formatNumber(n));
  // No fast-reading space for this account reads "0 MB" here too, never "Unknown".
  if (k === 'mail_cache_mb' && !(max > 0)) return { label: t('usage.label.mail_cache_mb'), value: keepUnits(t('usage.mb', { max: '0' })) };
  // A limit of 0 is a part the plan leaves out, count or no count (as limitFact says it).
  if ((it.effectiveMax ?? it.max) === 0) return { label: t(`usage.label.${k}` as 'usage.label.max_mailboxes'), value: t(k === 'max_mailboxes' && needsServer(u) ? 'usage.needsServer' : 'usage.notIncluded') };
  return { label: t(`usage.label.${k}` as 'usage.label.max_mailboxes'), value: max > 0 ? t(partial ? 'usage.upTo' : 'usage.unknownOf', { max: unit(max) }) : t('usage.unknown') };
}

/** The plan's rules: sizes, kept days and where mail may go. */
function rulesOf(t: T, u: Usage): Fact[] {
  const ret = u.items.get('retention_days_max')?.value;
  return [
    { label: t('usage.fact.size'), value: keepUnits(t('usage.mb', { max: String(u.items.get('max_message_size_mb')?.max ?? '') })) },
    { label: t('usage.fact.recipients'), value: String(u.items.get('recipients_per_message')?.max ?? '') },
    { label: t('usage.fact.retention'), value: ret === 'none' ? t('box.noLimit') : t('addr.days', { count: Number(ret ?? 0) }) },
    { label: t('usage.fact.trash'), value: t('addr.days', { count: Number(u.items.get('trash_days')?.value ?? 0) }) },
    { label: t('usage.fact.sending'), value: t(`usage.mode.${u.sending.mode}`) },
  ];
}

/** What the plan includes, a row a feature. A card of its own: one card for the rules and the features would be more
 *  than twice as high as any card beside it. */
function featuresOf(t: T, u: Usage): Fact[] {
  const out: Fact[] = [];
  for (const k of LIMIT_KEYS) {
    const it = u.items.get(k);
    // A feature's own label is a heading (sentence case); a key without one falls back to its in-sentence word.
    if (it?.kind === 'feature') out.push({ label: k in FEATURES ? t(FEATURES[k as keyof typeof FEATURES]) : t(`limit.what.${k}`), value: it.allowed ? t('usage.included') : t('usage.notIncluded') });
  }
  return out;
}

function CardBody({ id, keys, u, partial, sumElsewhere }: { id: (typeof CARDS)[number]['id']; keys: readonly LimitKey[]; u: Usage; partial: boolean; sumElsewhere: boolean }) {
  const t = useStrings(strings);
  const canUpgrade = useCanUpgradePlan();
  // A free server would give more mailboxes (a configured zero, or the no-server plan's mailboxes full or near with a
  // free server's plan naming more), or would unlock sending. That plan fact is the API's; whether THIS account can get
  // a free server is the owner read (status.offer): only then the card leads to the free server
  // (Home's free-server panel, or in words where this load serves no Home). Otherwise no free promise: a no-server
  // account gets the paid choices, a full or receive-only one the plan's words and Get more.
  const noServer = needsServer(u);
  const freeMailboxes = id === 'addresses' && freeServerMailboxes(u);
  const freeSend = id === 'sending' && sendingMode(u) === 'none' && freeServerSends(u);
  const freeWay = id === 'addresses' && noServer;
  const availability = useFreePlanStatus(freeMailboxes || freeWay || freeSend);
  const offer = availability.status?.offer === true;
  const home = usePageLink('home');
  // A plan without sending: the Sending card says so with the way on, never counts or a growing limit that could not be
  // used (Plan rules says "Not included" too). Receive only with a free server the account can get as what unlocks
  // sending: that way (in words where this load serves no Home); any other plan without sending: the plan's words and Get more.
  if (id === 'sending' && sendingMode(u) === 'none') {
    const freeSendOffered = freeSend && offer;
    // The free server would unlock sending but this account can't get one: receive only, with the paid choices.
    if (freeSend && !offer && !availability.pending) return <MailServerChoice receiveOnly />;
    return (
      <Stack gap={3}>
        <Notice level="calm">{freeSendOffered ? t(home !== null ? 'freeServer.receiveOnly' : 'freeServer.receiveOnlyNoHome') : t('compose.offPlan')}</Notice>
        {freeSendOffered ? (home !== null ? <Row><PageLinkTo href={homeLinks.setup} variant="nav">{t('freeServer.get')}</PageLinkTo></Row> : null)
          : canUpgrade ? <Row><PageLinkTo href={billingLinks.plans} variant="nav">{t('usage.upgrade')}</PageLinkTo></Row> : null}
      </Stack>
    );
  }
  // Every limit in the card's own order, with a count or without one (a limit with no count never moves below the
  // others: Account storage stays above the fast-reading space).
  let unknown = 0;
  const items: Fact[] = keys.flatMap((k) => {
    const it = itemOf(u, k, partial);
    // Present the requirement and the next step together. The catalogue stays usable during the read.
    if (freeWay && k === 'max_mailboxes' && availability.pending) return [];
    if (it && it.used !== undefined) return [limitFact(t, k, it as UsageItem & { used: number }, noServer)];
    const f = unknownFact(t, k, u, partial);
    if (f) unknown++;
    return f ? [f] : [];
  });
  // Per mailbox (sending today, storage): a list of its own under the account's counts, each address in its own case
  // (a grid cell's label is set in small capitals), its count and bar at the row's end like every other count, and a
  // tag when it is near its limit.
  const perBox: Fact[] = [];
  let boxNear = false;
  const near = (used: number, max: number) => {
    if (used >= max * 0.9) boxNear = true;
    return used >= max ? <StatusPill tone="warn" dot>{t('usage.atLimit')}</StatusPill> : used >= max * 0.9 ? <StatusPill tone="warn" dot>{t('usage.nearLimit')}</StatusPill> : null;
  };
  // A limit still growing (a new account's sending): a quiet note under the counts, not a count of its own (the first one only).
  const ramp = keys.map((k) => u.items.get(k)).find((it) => it !== undefined && it.effectiveMax !== undefined && it.max !== undefined && it.effectiveMax < it.max);
  if (id === 'sending') {
    for (const m of u.mailboxes.filter((x) => x.sendsMax > 0)) {
      const label = m.address ?? t('box.untitled');
      const amount = t('usage.of', { used: formatNumber(m.sendsToday), max: formatNumber(m.sendsMax) });
      perBox.push({ label, value: counted(pct(m.sendsToday, m.sendsMax), amount, t('usage.line', { what: label, amount }), near(m.sendsToday, m.sendsMax)) });
    }
  }
  if (id === 'storage') {
    for (const m of u.mailboxes) {
      const label = m.address ?? t('box.untitled');
      const amount = m.storageUsed !== undefined && m.storageMax > 0 ? t('usage.of', { used: formatBinaryBytes(m.storageUsed), max: formatBinaryBytes(m.storageMax) }) : undefined;
      // Each amount opens its mailbox's Storage and data settings, where its space is cleared or its keeping set.
      const href = `/mail/addresses/${encodeURIComponent(m.id)}?section=data`;
      if (amount !== undefined) perBox.push({ label, value: counted(pct(m.storageUsed ?? 0, m.storageMax), amount, t('usage.line', { what: label, amount }), near(m.storageUsed ?? 0, m.storageMax), undefined, href) });
      else perBox.push({ label, href, value: m.storageUsed !== undefined ? formatBinaryBytes(m.storageUsed) : m.storageMax > 0 ? t('usage.unknownOf', { max: formatBinaryBytes(m.storageMax) }) : t('usage.unknown') });
    }
  }
  // The account's storage sum is not told in one realm's view: the card says where it is, so "up to 10 GB" is not a
  // riddle, with the way there.
  const sumNote = id === 'storage' && sumElsewhere && unknown > 0;
  // What the fast-reading space is, and that full is normal, in a calm line of its own (never a tip on a line alone).
  const cache = u.items.get('mail_cache_mb');
  const cacheNote = keys.includes('mail_cache_mb') && (cache?.effectiveMax ?? cache?.max ?? 0) > 0;
  const cardNote = id === 'storage'
    ? (cacheNote && sumNote ? `${t('usage.cacheHelp')} ${t('usage.sumInAll')}` : cacheNote ? t('usage.cacheHelp') : sumNote ? t('usage.sumInAll') : undefined)
    : id === 'automation' ? t('usage.aiCredit')
    // More mailboxes come with a free server this account can get, and this load serves no Home: said in words, no link.
    : freeMailboxes && offer && home === null ? t('freeServer.mailboxesNoHome')
    : ramp?.max !== undefined ? t('usage.ramp', { max: formatNumber(ramp.max) }) : undefined;
  const needsUpgrade = boxNear || keys.some((k) => k !== 'mail_cache_mb' && (limitState(itemOf(u, k, partial)) === 'full' || limitState(itemOf(u, k, partial)) === 'near'));
  // Never Get more (paid plans) beside a free server's mailboxes the account can get, nor beside the no-server choices.
  const upLink = needsUpgrade && canUpgrade && !freeWay && !(freeMailboxes && offer);
  const freeLink = (freeWay || freeMailboxes) && offer && home !== null;
  return (
    <Stack gap={3}>
      {items.length > 0 ? <Facts items={items} layout="spec" columns={1} /> : null}
      {perBox.length > 0 ? (
        <SubSection title={t(id === 'sending' ? 'usage.perBoxSends' : 'usage.perBoxStorage')}>
          <Facts items={perBox} layout="spec" columns={1} label={t(id === 'sending' ? 'usage.perBoxSends' : 'usage.perBoxStorage')} />
        </SubSection>
      ) : null}
      {cardNote || upLink || freeLink ? (
        <Row gap={2} wrap align="center">
          {cardNote ? <RowNote>{cardNote}</RowNote> : null}
          {id === 'storage' && sumNote ? <ShowAllRealms /> : null}
          {upLink ? <PageLinkTo href={billingLinks.plans} variant="nav">{t('usage.upgrade')}</PageLinkTo> : null}
          {freeLink && <PageLinkTo href={homeLinks.setup} variant="nav">{t('freeServer.get')}</PageLinkTo>}
        </Row>
      ) : null}
      {freeWay && !freeLink && <MailServerChoice />}
    </Stack>
  );
}

/** One card of the page. Every card takes one track, so the page is even rows of cards and a row's name is never a
 *  screen's width away from its count. */
function UsageCard({ c, u, partial, sumElsewhere }: { c: (typeof CARDS)[number]; u: Usage | null | undefined; partial: boolean; sumElsewhere: boolean }) {
  const t = useStrings(strings);
  return (
    // Tall: a card as high as all its rows (the mailboxes, notes and Get more), never cut by the card's height cap.
    <Widget title={t(`usage.card.${c.id}`)} size="s" fit tall>
      {u ? <CardBody id={c.id} keys={c.keys} u={u} partial={partial} sumElsewhere={sumElsewhere} /> : <Skeleton variant="widget" />}
    </Widget>
  );
}

export function UsageScreen() {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const u = ctx.usage;
  const failed = !u && ctx.usageError ? ctx.usageError : null;
  // A realm view or a key limited to one realm sees only some mailboxes: no account-wide sums, the limit alone.
  const shell = useShellData();
  const partial = ctx.realmLimited || shell.realmId !== 'all';
  // The usage read failed (the mailboxes are on hand, so the page drew): one failed state for the page, one Try again.
  if (failed) return <DetailPage header={{ title: t('tab.usage') }} notice={<StoppedBand />} state={{ kind: 'failed', error: failed, onRetry: ctx.refetch }} />;
  return (
    // A frozen or closing account says so above the cards (nothing here can be changed then, and the limits still count).
    // Terminal: 44-column cards, so at 80 columns each card has its own row and a long address is never cut mid-word.
    <DashboardPage header={{ size: 'md', title: t('tab.usage'), subtitle: u?.resetsAt ? t('usage.resets', { when: when(u.resetsAt) }) : undefined }} notice={<StoppedBand />} cardMin={USAGE_CARD_MIN}>
      {CARDS.map((c) => (
        <UsageCard key={c.id} c={c} u={u} partial={partial} sumElsewhere={!ctx.realmLimited && shell.realmId !== 'all'} />
      ))}
      <Widget title={t('usage.card.rules')} size="s" fit tall>
        {u ? <Facts items={rulesOf(t, u)} layout="spec" columns={2} /> : <Skeleton variant="widget" />}
      </Widget>
      {/* The last card: it takes the rest of its row, its features side by side where there is room. */}
      <Widget title={t('usage.card.features')} size="s" fit tall>
        {u ? <Facts items={featuresOf(t, u)} layout="spec" columns={3} /> : <Skeleton variant="widget" />}
      </Widget>
    </DashboardPage>
  );
}
