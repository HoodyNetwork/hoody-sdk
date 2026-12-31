// Who waits at the door: the emails the checks held back, each with why, answered where it stands. Let in, let in for good,
// or keep out. An answered line stays with what was done, so nothing jumps and nothing asks twice.
import { useMailSummary } from '@core';
import { ActionMenu, Button, SrOnly, useShellData, useStrings, When, formatDateTime, formatShortDateTime, type MenuEntry } from '@kit';
import { Area } from '@kit/look';
import { Link } from '@kit/controls/Link';
import { useState } from 'react';
import { source, useAllPages, useWrite, type ListParams, type MsgRef, type MsgSet } from '../data';
import type { Address, MessageDetail, MessageRow, Paged } from '../logic';
import strings from '../strings.en.json';
import { HeldWrites, manageOff, roleAllows, tell, useMailCtx } from './common';
import s from './HeldMail.module.css';

type Answer = 'in' | 'always' | 'blocked' | 'spam';
type RuleVars = { mailbox?: string; list: 'block' | 'allow'; match: 'address' | 'domain'; value: string; note?: string };
/** As many as one looks at in one go; the rest stands in Held. */
const SHOWN = 5;

const keyOf = (r: MessageRow) => encodeURIComponent(`${r.mailboxId}/${r.threadId}`);
const heldHref = (r: MessageRow) => `/mail?box=held&sel=${keyOf(r)}`;
const inboxHref = (r: MessageRow) => `/mail?sel=${keyOf(r)}`;

export function HeldMail() {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // The menu says how many are held: it counts again after each answer.
  const summary = useMailSummary();
  const q = source.useQuery<Paged<MessageRow>, ListParams>('messages', { folder: 'held' }, { enabled: ctx.canRead && (ctx.mailboxes?.length ?? 0) > 0 });
  // An answered email leaves the folder with the next read: its line stays here with the answer until the page is left.
  const [done, setDone] = useState<readonly { row: MessageRow; answer: Answer; place: number }[]>([]);
  const open = (q.data?.items ?? []).filter((r) => !done.some((d) => d.row.key === r.key));
  const rows: { row: MessageRow; answer?: Answer }[] = open.slice(0, SHOWN).map((row) => ({ row }));
  for (const d of [...done].sort((a, b) => a.place - b.place)) rows.splice(Math.min(d.place, rows.length), 0, d);
  if (rows.length === 0) return null;
  const more = open.length > SHOWN || q.data?.next != null;
  return (
    <Area sign="lock" title={open.length ? t('door.title') : t('door.done')} count={open.length || undefined}
      action={more ? <Link href="/mail?box=held" variant="nav">{t('door.all')}</Link> : undefined}>
      <ul className={s.list}>
        {rows.map(({ row, answer }, i) => (
          <HeldRow key={row.key} row={row} answer={answer} onAnswer={(a) => { setDone((d) => [...d, { row, answer: a, place: i }]); summary.refetch(); }} />
        ))}
      </ul>
    </Area>
  );
}

function HeldRow({ row, answer, onAnswer }: { row: MessageRow; answer: Answer | undefined; onAnswer: (a: Answer) => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const detail = source.useQuery<MessageDetail, MsgRef>('message', { mb: row.mailboxId, mid: row.messageId });
  const move = useWrite<MsgSet>('messageSet');
  const rule = useWrite<RuleVars>('senderRuleAdd');
  const box = ctx.mailboxes?.find((m) => m.id === row.mailboxId);
  const off = manageOff(t, ctx);
  const may = (level: 'edit' | 'delete' | 'owner') => box !== undefined && roleAllows(box.role, level);
  const inOff = off ?? (may('edit') ? undefined : t('role.needEdit'));
  // Blocking waits for all of the account's own addresses, as in the opened email: only All realms lists them all, and
  // nobody shall block an address of their own.
  const { realmId } = useShellData();
  const wide = !ctx.realmLimited && realmId === 'all';
  const own = useAllPages<Address, undefined>('addresses', undefined, { enabled: wide });
  const from = row.from.toLowerCase();
  const mine = (ctx.mailboxes ?? []).some((m) => m.address?.toLowerCase() === from) || (own.data ?? []).some((a) => a.address.toLowerCase() === from);
  const canBlock = wide && own.data !== undefined && !own.capped && row.from !== '' && !mine && may('delete');
  const busy = move.running || rule.running;
  const waits = move.held.length + rule.held.length > 0;
  const ref = { mb: row.mailboxId, mid: row.messageId };
  const to = async (folder: 'inbox' | 'spam') => tell(t, t('reader.moveFailed'), await move.run({ ...ref, folder }), () => move.check());
  const add = async (list: 'block' | 'allow') => tell(t, t(list === 'block' ? 'reader.blockFailed' : 'reader.allowFailed'), await rule.run({ mailbox: row.mailboxId, list, match: 'address', value: row.from }), () => rule.check());
  const letIn = async () => { if (await to('inbox')) onAnswer('in'); };
  const always = async () => { if (await add('allow') && await to('inbox')) onAnswer('always'); };
  const block = async () => { if (await add('block') && await to('spam')) onAnswer('blocked'); };
  // A move, as its name says: a report is made in the opened email, where its window asks what is wrong.
  const spam = async () => { if (await to('spam')) onAnswer('spam'); };
  const who = row.fromName || row.from || t('reader.noSender');
  const m = detail.data;
  const ai = m?.reasons.find((r) => r.startsWith('ai:'));
  const plain = m?.reasons.filter((r) => !r.startsWith('ai:')) ?? [];
  // Who held it, as far as the email says so; the AI's own words stand apart, they are written from the email.
  const by = !m ? undefined : plain.length ? plain.join(' ')
    : m.verdicts.ai === 'quarantine' ? t('door.byAi') : m.verdicts.hook === 'quarantine' ? t('door.byProgram')
      : m.senderFlags.includes('first_contact') ? t('flag.first_contact') : t('reader.why.held');
  const note = ai?.slice(3).trim().replace(/^"|"$/g, '');
  const menu: MenuEntry[] = [
    ...(canBlock ? [{ id: 'spam', label: t('door.spam'), icon: 'flag' as const, isDisabled: busy || waits || inOff !== undefined, disabledReason: inOff, onAction: () => void spam() }] : []),
    ...(may('owner') && row.from ? [{ id: 'always', label: t('door.always'), icon: 'check' as const, isDisabled: busy || waits || off !== undefined, disabledReason: off, onAction: () => void always() }] : []),
  ];
  return (
    <li className={s.row} data-done={answer}>
      <div className={s.words}>
        <span className={s.who}><strong><bdi>{who}</bdi></strong>{row.fromName && row.from ? <bdi>{row.from}</bdi> : null}<span className={s.when}><When at={row.at} text={(new Date(row.at).getFullYear() === new Date().getFullYear() ? formatShortDateTime : formatDateTime)(row.at)} /></span></span>
        <Link href={answer === 'in' || answer === 'always' ? inboxHref(row) : heldHref(row)} className={s.subject}>{row.subject || t('reader.noSubject')}</Link>
        {answer ? null : (
          <span className={s.why}>{by ?? t('door.reading')}{note ? <> <SrOnly>{t('reader.aiNote')}</SrOnly><q title={t('reader.aiNote')}>{note}</q></> : null}</span>
        )}
        <HeldWrites write={move as never} text={t('held.message')} />
        <HeldWrites write={rule as never} text={t('held.setting')} />
      </div>
      {answer ? <span className={s.answer} role="status">{t(`door.did.${answer}`, { who })}</span> : (
        <div className={s.acts}>
          <Button size="sm" icon="check" chip={false} busy={move.running} isDisabled={busy || waits || inOff !== undefined} disabledReason={inOff} onPress={() => void letIn()}>{t('door.in')}</Button>
          <Button size="sm" icon="x" chip={false} busy={rule.running} isDisabled={busy || waits || inOff !== undefined} disabledReason={inOff} onPress={() => void (canBlock ? block() : spam())}>{t(canBlock ? 'door.block' : 'door.spam')}</Button>
          {menu.length ? <ActionMenu items={menu} label={t('door.more', { who })} about={{ name: who, sign: 'mail' }} /> : null}
        </div>
      )}
    </li>
  );
}
