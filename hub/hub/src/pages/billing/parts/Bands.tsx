// Page bands above the sections: the payment return, a purchase that may have gone through, a suspended account.
// Inline first: these stay on the page until the person reads them, never fade like a toast.
import { Button, Stack, When, formatRelative } from '@kit';
import { useEffect, useState } from 'react';
import { useGo, useLocationHash, useSearch } from '@kit';
import { type UnknownCheckout, dropPaymentReturn, useBalance, usePaymentReturn, usePlans, useResume, useSubs, walletCredited } from '../data';
import { type SubRow, centsFromUsd, displayHost, heldRef, heldRows, returnView, subRows, usd, utcMoment } from '../logic';
import { type BillingView, links, viewOf } from '../links';
import type { ReturnState, Word } from '../types';
import { usePlace } from '../pagelinks';
import { Band, type T, say } from './Bits';
import s from './parts.module.css';

/** The view these bands are drawn in: a checkout they open keeps it behind the drawer and returns to it. */
function useHereView(): BillingView {
  const q = useSearch();
  const anchor = useLocationHash();
  return viewOf(q.view, anchor ? '#' + anchor : '');
}

/** How many held servers the collapsed band names one by one, each with its own deletion date. */
const HELD_LINES = 3;

type HeldRow = ReturnType<typeof heldRows>[number];

/** One held server's words: its name and when it is deleted, in days and as the exact UTC date (a phone shows no hover
 *  title), or its state when no deletion time is known. */
function HeldWords({ r, t, all }: { r: HeldRow; t: T; all: Parameters<typeof displayHost>[2] }) {
  const host = displayHost(r, t, all);
  const date = r.deleteAt ? utcMoment(r.deleteAt) : null;
  return r.deleteAt && date ? (
    <When at={r.deleteAt} text={t('subs.heldBandRelative', { name: host, when: formatRelative(r.deleteAt), date })} />
  ) : (
    <>{t('subs.heldBand', { name: host, state: say(t, r.words) })}</>
  );
}

/**
 * Servers on hold, on every Billing view: one band covers one server (named, with Pay now / Start it again) or collapses
 * multiple held servers into one summary band with the earliest deletion time, each server's own line and deletion
 * time (the first HELD_LINES, then a count), and one action (never linking to the
 * Wallet tab when already on it). On a suspended account, BannedBand alone speaks.
 * A failed refresh keeps the last read's band and says it may be out of date, except on Wallet & usage, whose
 * subscriptions list already says so with its own Retry. A list cut short (partial) says a held server may be missing,
 * except on Wallet & usage.
 */
export function HeldServerBands({ t, banned }: { t: T; banned: boolean }) {
  const subs = useSubs();
  const plans = usePlans();
  const go = useGo();
  const here = useHereView();
  if (banned) return null;
  // The server deleted first stands first, so the one the band's own time is about is always among the named ones; those
  // with no deletion time come last. Equal times keep the list's order.
  const deletedAt = (r: HeldRow): number => (r.deleteAt === null ? Number.MAX_VALUE : Date.parse(r.deleteAt));
  const rows = subs.data ? [...heldRows(subs.data.subs, plans.data)].sort((a, b) => deletedAt(a) - deletedAt(b)) : [];
  const stale = here !== 'wallet' && subs.isError && subs.data !== undefined && rows.length > 0;
  const partial = here === 'wallet' ? null : (subs.data?.partial ?? null);
  const first = rows.length === 1 ? rows[0]! : null;
  const label = first?.pay === 'retry' ? t('subs.resumeRetry') : t('subs.payNow');
  const all = subs.data ? subRows(subs.data.subs, plans.data) : undefined;
  const earliestDelete = rows[0]?.deleteAt ?? null;
  return (
    <>
      {stale && (
        <Band
          tone="warn"
          dataAttr="held-stale" /* noDetails: a refresh that failed, the band below is the last read */
          actions={
            <Button variant="secondary" size="sm" onPress={() => void subs.refetch()}>
              {t('action.tryAgain')}
            </Button>
          }
        >
          {t('subs.heldStale')}
        </Band>
      )}
      {first && (
        <Band
          tone={first.tone === 'danger' ? 'danger' : 'warn'}
          dataAttr="held-server" /* noDetails: a server on hold is a state of the account, not a rejection */
          actions={
            <Button
              variant="secondary"
              icon={first.pay === 'retry' ? 'reload' : 'wallet'}
              size="sm"
              literal
              onPress={() => go(links.checkout('pay', { sub: first.id, view: 'wallet' }))}
              aria-label={t('subs.payNamed', { action: label, title: first.title, host: displayHost(first, t, all) })}
            >
              {label}
            </Button>
          }
        >
          <HeldWords r={first} t={t} all={all} />
        </Band>
      )}
      {rows.length > 1 && (
        <Band
          tone={rows.some((r) => r.tone === 'danger') ? 'danger' : 'warn'}
          dataAttr="held-server" /* noDetails: servers on hold are a state of the account, not a rejection */
          actions={
            here !== 'wallet' ? (
              <Button variant="secondary" size="sm" onPress={() => go(links.subscriptions)}>
                {t('subs.reviewHeld')}
              </Button>
            ) : undefined
          }
        >
          <Stack gap={1}>
            <span>
              {earliestDelete ? (
                <When at={earliestDelete} text={t('subs.heldManyDeleted', { count: rows.length, when: formatRelative(earliestDelete) })} />
              ) : (
                t('subs.heldMany', { count: rows.length })
              )}
            </span>
            {/* Each held server keeps its own line and deletion date (the HELD_LINES deleted first; the rest are counted). */}
            {rows.slice(0, HELD_LINES).map((r) => (
              <span key={r.id} data-held-line="">
                <HeldWords r={r} t={t} all={all} />
              </span>
            ))}
            {rows.length > HELD_LINES && <span>{t('subs.heldMore', { count: rows.length - HELD_LINES })}</span>}
          </Stack>
        </Band>
      )}
      {partial && (
        <Band
          tone="warn"
          dataAttr="held-partial" /* noDetails: the server list was cut short, not a rejection */
          actions={
            <Button variant="secondary" size="sm" onPress={() => void subs.refetch()}>
              {t('action.tryAgain')}
            </Button>
          }
        >
          {t('subs.heldPartial', { shown: partial.shown, total: partial.total })}
        </Band>
      )}
    </>
  );
}

/** The payment-return band: checking, received, in review, failed, cancelled, processing, could not verify. */
export function ReturnBand({ t }: { t: T }) {
  const ret = usePaymentReturn();
  const resume = useResume();
  const go = useGo();
  const view = useHereView();
  const market = usePlace('market');
  const [dismissed, setDismissed] = useState(false);
  // A verified credit changes the wallet: read the balance again (Billing's and Bare metal's) rather than wait out the
  // stale window.
  const balance = useBalance();
  // A verified credit, or a review that already credited: both changed the wallet.
  const credited = ret.data?.state === 'received' || (ret.data?.state === 'review' && ret.data.credited);
  // Only a balance read that started after the credit is the wallet with the payment in it: the band's own read
  // (walletCredited), never the answer of a read that was already out. Once that read has ended, the balance as read
  // is from after the credit; a read that failed shows no amount.
  const [readAfter, setReadAfter] = useState(false);
  useEffect(() => {
    if (!credited) return;
    let live = true;
    void walletCredited(balance).then(
      () => {
        if (live) setReadAfter(true);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credited]);
  if (dismissed || ret.isError) return null;
  const st: ReturnState | null = ret.isPending ? { state: 'checking' } : (ret.data ?? null);
  if (!st || st.state === 'gone') return null;
  const v = returnView(st);
  const received = st.state === 'received';
  const r = resume.data ?? null;
  // The received band ends with the wallet as it is now, once it was read again after the credit: never the amount from
  // before the payment, and nothing while that read is on its way or failed.
  const walletNow = received && readAfter && balance.data && !balance.isError ? balance.data.general : null;
  return (
    <Band
      tone={v.tone}
      positive={received}
      dataAttr={`return-${st.state}`}
      outcome={st.state === 'failed' ? 'failed' : undefined}
      actions={
        <>
          {/* Only a verified credit offers the way back, and only to the purchase that was waiting. */}
          {received && r?.kind === 'buy' && (
            <Button variant="secondary" size="sm" onPress={() => go(links.checkout('buy', { plan: r.plan, view }))}>
              {t('market.continuePurchase')}
            </Button>
          )}
          {received && r?.kind === 'pay' && (
            <Button variant="secondary" size="sm" onPress={() => go(links.checkout('pay', { sub: r.sub, view }))}>
              {t('subs.continuePay')}
            </Button>
          )}
          {/* Add funds left from a domain's checkout or renewal: back to it (its choices ride the path). */}
          {received && r?.kind === 'domain' && (
            <Button variant="secondary" size="sm" literal={!!r.title} onPress={() => go(r.path)}>
              {r.title ? t('ret.backToDomain', { name: r.title }) : t('ret.backToDomains')}
            </Button>
          )}
          {received && r?.kind === 'market' && market && (
            <Button variant="secondary" size="sm" onPress={market.open}>
              {t('toMarket')}
            </Button>
          )}
          {/* The press reads the payment's status again and sends nothing else: it says Check again, as the words beside it do. */}
          {v.refresh && (
            <Button size="sm" icon="reload" onPress={() => void ret.refetch()}>
              {t('buy.checkAgain')}
            </Button>
          )}
          {!v.busy && (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                dropPaymentReturn();
                setDismissed(true);
              }}
            >
              {t('dismiss')}
            </Button>
          )}
        </>
      }
    >
      <Stack gap={1}>
        <bdi>{say(t, v.word)}</bdi>
        {walletNow !== null && centsFromUsd(walletNow) !== null && <bdi className={s.money}>{t('ret.receivedBalance', { balance: usd(walletNow) })}</bdi>}
      </Stack>
    </Band>
  );
}

/** What may have gone through, by name. Core keeps no name with a server payment (nor always with a reservation or rental):
 *  the payment's server is found in the list by its whole id. A server that is not listed, or has neither a name nor a plan,
 *  gets the sentence without one, never a gap or another server's name. */
function unknownWord(u: UnknownCheckout, t: T, servers: readonly SubRow[]): Word {
  if (u.title.trim()) return { k: 'band.unknownTitle', v: { title: u.title } };
  const { kind, subId } = u.target;
  const server = kind === 'pay' && subId ? servers.find((r) => r.id === subId) : undefined;
  return server && (!server.unnamed || server.title) ? { k: 'band.payTitle', v: { server: displayHost(server, t, servers) } } : { k: 'band.unnamedTitle' };
}

/** A purchase whose outcome is unknown: it may have gone through. Check again opens the checkout in check mode, which only reads and sends nothing. */
export function UnknownBands({ t, items }: { t: T; items: readonly UnknownCheckout[] }) {
  // The same reads as HeldServerBands beside it, so both name a server alike and nothing more is asked for.
  const subs = useSubs();
  const plans = usePlans();
  const servers = subs.data && items.some((u) => !u.title.trim()) ? subRows(subs.data.subs, plans.data) : [];
  const go = useGo();
  // A pay or upgrade link names its server by the whole id: an ending may be shared, or name another server once the list changes.
  const linkOf = (x: UnknownCheckout['target']) => (x.subId ? { ...x, sub: x.subId } : x);
  const view = useHereView();
  return (
    <>
      {items.map((u) => (
        <Band
          key={u.key}
          tone="warn"
          dataAttr="unknown"
          outcome="pending"
          actions={
            <Button
              size="sm"
              icon="reload"
              onPress={() =>
                void (u.target.kind === 'rent' || u.target.kind === 'reserve' ? Promise.resolve(null) : heldRef(u.key)).then(
                  (held) => go(links.checkoutFor(linkOf(u.target), { check: true, view, held })),
                  // No fingerprint (no WebCrypto): the drawer names no kept request, and opening by handle alone could pick another server's.
                  () => go(links.checkoutFor(linkOf(u.target), { check: true, view, held: 'none' })),
                )
              }
            >
              {t('buy.checkAgain')}
            </Button>
          }
        >
          <Stack gap={1}>
          <strong>{say(t, unknownWord(u, t, servers))}</strong>{' '}
          <span className={s.muted}>{u.sending ? t('band.sendingBody') : t('band.unknownBody')}</span>
          {u.persisted === false && <span className={s.muted}> {t('band.notSaved')}</span>}
          </Stack>
        </Band>
      ))}
    </>
  );
}

/** The suspended-account band. `error`: the read refused 403 ACCOUNT_BANNED behind it (its details); none when only
 * an account state says banned (no failed request to explain). */
export function BannedBand({ t, onCheck, checking, error = null }: { t: T; onCheck: () => void; checking: boolean; error?: unknown }) {
  return (
    <Band
      tone="danger"
      dataAttr="banned"
      error={error}
      actions={
        <Button size="sm" busy={checking} onPress={onCheck}>
          {t('band.checkStatus')}
        </Button>
      }
    >
      <Stack gap={1}>
        <strong>{t('band.suspendedTitle')}</strong>
        <bdi>{t('band.suspendedBody')}</bdi>
      </Stack>
    </Band>
  );
}
