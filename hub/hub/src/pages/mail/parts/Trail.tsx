// What an email set off: the way it took through Hoody (the address it came to, the sender check, the AI filter, the
// programs told about it, the copies), as rows in the email's "How it arrived", and what may happen to the next one. Every
// stop is a fact the page has read: this email's own answer, or a rule of its mailbox. Nothing is guessed.
import { ActionMenu, Button, PixelSign, useGo, useShellData, useStrings, type MenuEntry, type PixelSignName, type Translate } from '@kit';
import { openAskDock } from '@kit/ask';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { useAllPages } from '../data';
import { maskUrlQuery, rulesForMailbox, type Address, type Destination, type FwdRule, type Hook, type MessageDetail } from '../logic';
import strings from '../strings.en.json';
import { useMailCtx } from './common';
import s from './Trail.module.css';

export type Tone = 'ok' | 'wait' | 'bad' | 'off';
interface Stop { id: string; sign?: PixelSignName; name: string; says: string; tone?: Tone | undefined; href?: string | undefined }

const settingsOf = (mailbox: string, section: string) => `/mail/addresses/${encodeURIComponent(mailbox)}?section=${section}`;
/** The host of a webhook's address; a token in its query never shows. */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return maskUrlQuery(url);
  }
}

/** The path of one received email, a row a stop. `owner`: only an owner's session reads the account's webhooks and
 *  forwarding. */
export function Trail({ m, next, address, arrived, checks, verdict, owner }: {
  m: MessageDetail; /** What may happen to the next one, under the path. */ next?: ReactNode; address: string; arrived: { address: string; catchAll: boolean } | null;
  checks: { tone: Tone; says: string }; verdict: (v: string) => string; owner: boolean;
}) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const { computers } = useShellData();
  const on = owner && !ctx.realmLimited;
  const hooks = useAllPages<Hook, undefined>('hooks', undefined, { enabled: on });
  const rules = useAllPages<FwdRule, undefined>('fwdRules', undefined, { enabled: on });
  const dests = useAllPages<Destination, undefined>('destinations', undefined, { enabled: on });
  const own = useAllPages<Address, undefined>('addresses', undefined, { enabled: on });
  const mine = rulesForMailbox(m.mailboxId, (own.data ?? []).filter((a) => a.mailboxId === m.mailboxId).map((a) => a.id), hooks.data ?? [], rules.data ?? []);
  // One stop for all programs told: their own computer first, the others counted.
  const told = mine.hooks.filter((h) => h.kind !== 'presend').sort((a, b) => Number(b.targetKind === 'computer') - Number(a.targetKind === 'computer'));
  const copies = mine.rules.filter((r) => r.tag === null || r.tag === m.tag);
  const decided = m.verdicts.hook !== 'none' && m.verdicts.hook !== 'not_run';
  const filtered = m.verdicts.ai !== 'none' && m.verdicts.ai !== 'not_run';
  // The one webhook at work here is the one that decided. With several, a stopped one, one that is gone or a session that
  // may not read them, the decision still stands: said as "Webhook", never put on a program that may not have made it.
  const decider = told.length === 1 && told[0]!.state !== 'failing' && told[0]!.state !== 'paused' ? told[0]!.id : undefined;
  const stops: Stop[] = [
    {
      id: 'at', sign: 'mail', name: arrived?.address ?? address, href: owner ? settingsOf(m.mailboxId, 'identity') : undefined,
      says: arrived?.catchAll ? t('arrival.catchAll') : m.tag ? t('tag', { tag: m.tag }) : t('trail.arrived'),
    },
    { id: 'checks', sign: 'shield', name: t('trail.sender'), says: checks.says, tone: checks.tone },
    ...(filtered ? [{ id: 'ai', sign: 'ai' as const, name: t('usage.feature.ai_filter_allowed'), says: verdict(m.verdicts.ai), href: owner ? settingsOf(m.mailboxId, 'filter') : undefined }] : []),
    ...(decided && decider === undefined ? [{ id: 'hook', sign: 'bolt' as const, name: t('hook.one'), says: verdict(m.verdicts.hook), href: on ? '/mail/hooks' : undefined }] : []),
    ...told.slice(0, 1).map((h): Stop => ({
      id: h.id, sign: h.targetKind === 'computer' ? 'computer' : 'bolt', href: `/mail/hooks/${encodeURIComponent(h.id)}`,
      name: (h.targetKind === 'external' ? hostOf(h.url ?? '') : computers.find((c) => c.id === h.computerId)?.name ?? t('hook.computerFallback')) + (told.length > 1 ? ' ' + t('list.others', { others: String(told.length - 1) }) : ''),
      says: h.state === 'failing' ? t('hook.state.failing') : h.state === 'paused' ? t('hook.state.paused')
        : decided && h.id === decider ? verdict(m.verdicts.hook) : h.port ? t('trail.toldPort', { port: String(h.port) }) : t('trail.told'),
      tone: h.state === 'failing' ? 'bad' : h.state === 'paused' ? 'off' : undefined,
    })),
    ...copies.slice(0, 1).map((r): Stop => ({
      id: r.id, sign: 'plug', href: '/mail/forwarding', name: dests.data?.find((d) => d.id === r.destinationIds[0])?.address ?? t('tab.forwarding'),
      says: r.effectiveState === 'paused' ? t('fwd.rule.paused') : t('trail.copy'), tone: r.effectiveState === 'paused' ? 'off' : undefined,
    })),
  ];
  return (
    <>
      <Rows label={t('trail.label')}>
        {stops.map((v) => <ThingRow key={v.id} sign={v.sign ?? 'mail'} name={v.name} line={<span className={s.says} data-tone={v.tone}>{v.says}</span>} {...(v.href ? { href: v.href } : {})} />)}
      </Rows>
      {next}
    </>
  );
}

/** The email in the AI chat, unsent, for a question of the person's own. */
export function askAbout(t: Translate<typeof strings>, m: MessageDetail, address: string): void {
  openAskDock({ source: t('title'), text: t('ask.question', { address, who: m.from, subject: m.subject || t('reader.noSubject'), text: m.text.slice(0, 3000) }) });
}

/** The words that hand this email to an agent: put into the chat's field, sent by the person. */
export function handOver(t: Translate<typeof strings>, m: MessageDetail, address: string, always: boolean): void {
  openAskDock({ source: t('title'), text: t(always ? 'ask.always' : 'ask.once', { address, who: m.from, subject: m.subject || t('reader.noSubject'), text: m.text.slice(0, 3000) }) });
}

/** What may happen by itself to the next email like this one. */
export function FromNowOn({ m, address, forwarding }: { m: MessageDetail; address: string; forwarding: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const items: readonly MenuEntry[] = [
    // A sign-in code is read, not answered.
    ...(m.codes.length ? [] : [{ id: 'bot', icon: 'agent' as const, label: t('next.bot'), onAction: () => handOver(t, m, address, true) }]),
    { id: 'hook', icon: 'terminal' as const, label: t('next.program'), onAction: () => go('/mail/hooks?new=1') },
    { id: 'filter', icon: 'sparkle' as const, label: t('next.filter'), onAction: () => go(settingsOf(m.mailboxId, 'filter')) },
    ...(forwarding ? [{ id: 'forward', icon: 'forward' as const, label: t('next.copy'), onAction: () => go('/mail/forwarding') }] : []),
  ];
  return (
    <div className={s.next}>
      <ActionMenu items={items} title={t('path.next', { address })} placement="bottom start" trigger={<Button variant="ghost" iconEnd="chevron-down">{t('next.set')}</Button>} />
    </div>
  );
}

/** One rule of an overview, as the way an email takes: where it comes in, then what gets it. */
export function Way({ from, to, sign }: { from: string; to: ReactNode; sign: PixelSignName }) {
  return (
    <span className={s.way}>
      <span><PixelSign name="mail" size={20} /><bdi>{from}</bdi></span>
      <i aria-hidden="true" />
      <span><PixelSign name={sign} size={20} />{to}</span>
    </span>
  );
}
