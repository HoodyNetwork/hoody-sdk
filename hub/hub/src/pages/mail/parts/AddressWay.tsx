// What happens to an email that arrives at this address, as one line: checked, sorted, handed to a program, copied on,
// answered. Every stop says how it is set now and is the way to change it; an empty stop offers what could stand there.
import { PixelSign, useShellData, useStrings, type PixelSignName } from '@kit';
import { openAskDock } from '@kit/ask';
import { Link } from '@kit/controls/Link';
import { PressWords } from '@kit/controls/PressWords';
import { useAllPages } from '../data';
import { maskUrlQuery, type AiFilter, type Destination, type FwdRule, type Hook, type Mailbox } from '../logic';
import strings from '../strings.en.json';
import { useMailCtx } from './common';
import s from './AddressWay.module.css';

interface Stop { id: string; sign: PixelSignName; name: string; says: string; on: boolean; bad?: boolean; href?: string | undefined; press?: (() => void) | undefined; act?: string | undefined }

const host = (url: string) => {
  try { return new URL(url).host; } catch { return maskUrlQuery(url); }
};

/** `add`: opens the window that makes a webhook or a forwarding rule for this address, here on its page. */
export function AddressWay({ m, filter, replies, hooks, rules, read, add }: {
  m: Mailbox; filter: AiFilter | undefined; replies: boolean; hooks: readonly Hook[]; rules: readonly FwdRule[]; read: 'ready' | 'reading' | 'failed';
  add: { hook: (() => void) | undefined; rule: (() => void) | undefined };
}) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const { computers } = useShellData();
  // The account's own list, read whole; a key limited to one realm cannot read it.
  const dests = useAllPages<Destination, undefined>('destinations', undefined, { enabled: !ctx.realmLimited });
  const told = hooks.filter((h) => h.kind !== 'presend').sort((a, b) => Number(b.targetKind === 'computer') - Number(a.targetKind === 'computer'));
  const h = told[0], r = rules[0];
  const more = (n: number) => (n > 1 ? ` ${t('list.others', { others: String(n - 1) })}` : '');
  const section = (id: string) => `/mail/addresses/${encodeURIComponent(m.id)}?section=${id}`;
  const address = m.address ?? '';
  // A stop is empty only once the rules were read; a list that did not come is said, never taken for "none".
  const empty = t(read === 'ready' ? 'path.none' : read === 'reading' ? 'path.reading' : 'path.unread');
  // Without a confirmed address there is nothing to forward to: that comes first.
  const noTarget = dests.data !== undefined && !dests.capped && !dests.data.some((d) => d.state === 'confirmed');
  const all: (Stop | null)[] = [
    { id: 'check', sign: 'shield', name: t('path.check'), says: t('path.checkOn'), on: true, href: '/mail/senders', act: t('path.senders') },
    { id: 'ai', sign: 'ai', name: t('aifilter.title'), says: !filter ? t('path.reading') : filter.enabledIn ? filter.rulesIn.trim() ? t('path.aiRules') : t('path.aiOn') : t('path.off'), on: filter?.enabledIn === true, href: section('filter'), act: !filter ? undefined : filter.enabledIn ? t('path.change') : t('path.turnOn') },
    h ? {
      id: 'hook', sign: h.targetKind === 'computer' ? 'computer' : 'bolt', on: h.state === 'active', bad: h.state === 'failing',
      name: (h.targetKind === 'external' ? host(h.url ?? '') : computers.find((c) => c.id === h.computerId)?.name ?? t('hook.computerFallback')) + more(told.length),
      says: h.state === 'active' ? h.port ? t('trail.toldPort', { port: String(h.port) }) : t('trail.told') : t(`hook.state.${h.state}`),
      href: told.length > 1 ? section('rules') : `/mail/hooks/${encodeURIComponent(h.id)}`, act: t('path.change'),
    } : ctx.realmLimited ? null : { id: 'hook', sign: 'computer', name: t('path.program'), says: empty, on: false, ...(add.hook ? { press: add.hook } : { href: '/mail/hooks' }), act: read === 'reading' ? undefined : t('path.add') },
    r ? {
      id: 'copy', sign: 'plug', on: r.effectiveState === 'active',
      name: (dests.data?.find((d) => d.id === r.destinationIds[0])?.address ?? t('tab.forwarding')) + more(rules.length),
      says: r.effectiveState === 'active' ? t(r.mode === 'keep_copy' ? 'trail.copy' : 'path.moved') : t('fwd.rule.paused'), href: '/mail/forwarding', act: t('path.change'),
    } : ctx.realmLimited || ctx.usage?.forwarding === 'off' ? null : { id: 'copy', sign: 'plug', name: t('path.copy'), says: empty, on: false, ...(add.rule && !noTarget ? { press: add.rule } : { href: noTarget ? '/mail/forwarding?new=destination' : '/mail/forwarding' }), act: read === 'reading' ? undefined : t('path.add') },
    ...(replies ? [{ id: 'reply', sign: 'mail' as const, name: t('ar.title'), says: t('path.on'), on: true, href: section('autoreply'), act: t('path.change') }] : []),
    // No setting of the server's yet: the request goes into the AI chat's field, sent by the person.
    { id: 'bot', sign: 'bot', name: t('path.bot'), says: t('path.none'), on: false, press: () => openAskDock({ source: t('title'), text: t('ask.address', { address }) }), act: t('path.ask') },
  ];
  const stops = all.filter((x): x is Stop => x !== null);
  return (
    <ol className={s.way} aria-label={t('path.title')}>
      {stops.map((x) => {
        const words = <><span className={s.name}><bdi>{x.name}</bdi></span><span className={s.says}>{x.says}</span>{x.act ? <span className={s.act}>{x.act}</span> : null}</>;
        return (
          <li key={x.id} data-on={x.on ? '' : undefined} data-bad={x.bad ? '' : undefined}>
            <span className={s.sign}><PixelSign name={x.sign} size={24} /></span>
            {x.href ? <Link href={x.href} variant="plain" className={s.stop}>{words}</Link>
              : x.press ? <PressWords className={s.stop} onPress={x.press}>{words}</PressWords> : <span className={s.stop}>{words}</span>}
          </li>
        );
      })}
    </ol>
  );
}
