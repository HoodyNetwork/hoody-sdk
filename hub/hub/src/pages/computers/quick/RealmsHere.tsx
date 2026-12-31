// The realms of one computer as a small list at its row: a check on each it is in, and a press puts it in or takes it out at once. The
// API saves the whole set, so each press reads the set first and sends it with the one realm more or less. Taking it out can end
// access for others and asks first.
import { capture, useCan, useRealms as useCoreRealms } from '@core';
import { Button, ConfirmDialog, errorSentence, PickerPanel, RealmHelp, Row, showToast, useGo, useServedPageLink, useStrings, type OutcomeKind } from '@kit';
import { Popover } from '@kit/overlays/Popover';
import { infoOf } from '@kit/states/errorDetails.pure';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { links as realmLinks } from '../../realms/links';
import { readRealmIds, useSetRealms } from '../data';
import { links } from '../links';
import { selOf } from '../logic';
import { RealmDot } from '../parts/Bits';
import { asUnknown, useRunner } from '../parts/runner';
import page from '../strings.en.json';
import type { Computer, Realm } from '../types';
import strings from './strings.en.json';

/** The way to a new realm, where this sign-in may make one. */
export function useNewRealm(): (() => void) | null {
  const go = useGo();
  const served = useServedPageLink('realms');
  const account = useCan('account');
  const { pinned } = useCoreRealms();
  return served !== null && account && pinned === null ? () => go(realmLinks.create) : null;
}

export function RealmsHere({ c, at, realms, onClose, onDone, onWhole }: {
  c: Computer; at: RefObject<Element | null>; realms: readonly Realm[] | undefined;
  onClose: () => void; onDone: () => void;
  /** The API cannot read the stored set, or a change's end is not known: the whole Realms window has the way out of both. */
  onWhole: () => void;
}) {
  const go = useGo();
  const t = useStrings(strings);
  const tp = useStrings(page);
  const newRealm = useNewRealm();
  const change = useSetRealms();
  // Only for what is held: the presses below go out by themselves, also when this list was closed meanwhile.
  const set = useRunner<{ id: string; realmIds: string[]; expected?: string[] }>(change, {
    lock: 'computer.realms', change: 'setRealms', pick: (i) => i.computer === c.id,
    vars: (i) => ({ id: String(i.computer ?? ''), realmIds: Array.isArray(i.realms) ? (i.realms as string[]) : [] }),
  });
  const [inIt, setInIt] = useState<string[]>(c.realm_ids ?? []);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [leaves, setLeaves] = useState<Realm | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const going = useRef(new Set<string>());
  /** Why nothing more is sent from here: the end of the press before is not known, or the set cannot be read. */
  const stopped = useRef<string | null>(null);

  // The account and realm this list was opened in: what it tells after a switch has no way to a computer of the realm left.
  const [from] = useState(() => capture());
  const who = from.account;

  const one = async (realm: Realm, into: boolean) => {
    const words = { name: c.name, realm: realm.name };
    // Closed meanwhile: the end is told by name where every page shows it. So is one while another press waits, whose own end takes
    // the line in the list. An end nobody knows needs no message with the list open: the whole window opens and has it.
    const tell = (tone: 'ok' | 'error' | 'unknown', said: string, now?: string[]) => {
      if (capture().account !== who) return;
      if (live.current && now) setInIt(now);
      // Once stopped, the whole window takes the place of this list and its line.
      if (live.current && stopped.current === null && (tone === 'unknown' || waiting.current <= 1)) return setSaid(said);
      const look = { from, label: t('maybe.look', { name: c.name }), onAction: () => go(links.item(selOf(c))) };
      if (tone === 'ok') showToast({ tone: 'ok', title: said });
      else if (tone === 'unknown') showToast({ tone: 'unknown', title: said, action: look });
      else showToast({ tone: 'error', title: t('realm.not', words), body: said, action: look });
    };
    if (stopped.current !== null) return tell('error', stopped.current);
    const now = await readRealmIds(c.id, { own: true });
    if (now === null) return tell('error', t('realm.unread', words));
    if (now.includes(realm.id) === into) return tell('ok', t(into ? 'realm.added' : 'realm.left', words), now);
    const next = into ? [...now, realm.id] : now.filter((r) => r !== realm.id);
    if (!next.length) return tell('error', tp('realmsd.atLeastOne'), now);
    const got = await change.mutateAsync({ id: c.id, realmIds: next, expected: now }).catch(() => null);
    const r = asUnknown({ outcome: got?.outcome ?? 'pending', ...(got?.code ? { code: got.code } : {}) } as { outcome: OutcomeKind; code?: string });
    if (r.outcome === 'stale') { if (live.current) setSaid(''); return; }
    if (r.outcome === 'done') { onDone(); return tell('ok', t(into ? 'realm.added' : 'realm.left', words), next); }
    if (r.outcome === 'pending') { tell('unknown', t('realm.open', words), now); stopped.current = t('realm.behind'); return; }
    if (r.code === 'REALM_IDS_UNREADABLE') {
      stopped.current = t('realm.unread');
      if (live.current) return onWhole();
      return tell('error', stopped.current);
    }
    tell('error', r.code === 'REALM_IDS_CHANGED' ? t('realm.moved', words) : errorSentence(infoOf({ outcome: r.outcome, error: { code: r.code } })), now);
  };
  // One after the other: a second press waits for the first, and reads the set with the first in it.
  const save = (realm: Realm, into: boolean) => {
    waiting.current += 1;
    going.current.add(realm.id);
    setBusy(true);
    setSaid(t('realm.saving'));
    line.current = line.current.then(() => one(realm, into)).catch(() => undefined).then(() => {
      waiting.current -= 1;
      going.current.delete(realm.id);
      if (!live.current) return;
      if (waiting.current) setSaid(t('realm.saving'));
      else setBusy(false);
    });
  };
  const pick = (ids: string[]) => {
    // One already on its way is not sent a second time.
    const more = realms?.find((r) => ids.includes(r.id) && !inIt.includes(r.id) && !going.current.has(r.id));
    const less = realms?.find((r) => !ids.includes(r.id) && inIt.includes(r.id) && !going.current.has(r.id));
    if (more) save(more, true);
    else if (less) setLeaves(less);
  };
  // A change nobody knows the end of is looked at, or let go, in the whole Realms window: here nothing could be pressed.
  const held = set.held !== null;
  useEffect(() => { if (held && !busy) onWhole(); }, [held, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Popover trigger={null} anchor={at} placement="end top" phone="sheet" width="md" underDialog={leaves !== null}
        label={t('realm.of', { name: c.name })} title={t('realm.of', { name: c.name })} isOpen onOpenChange={(o) => { if (!o && !leaves) onClose(); }}>
        <PickerPanel label={t('realm.of', { name: c.name })} mode="multi" minPicked={1} keepOrder maxRows={8} value={inIt} onChange={pick} isDisabled={held && !busy}
          items={realms?.map((r) => ({ id: r.id, label: r.name, lead: <RealmDot color={r.color} /> }))}
          searchLabel={tp('realmsd.search')} emptyText={tp('realmsd.none')}
          summary={() => (held && !busy ? t('realm.open', { name: c.name }) : said || t('realm.how'))}
          renderCreate={() => (
            <Row gap={2} justify="between">
              {newRealm ? <Button size="sm" variant="ghost" icon="plus" onPress={() => { onClose(); newRealm(); }}>{t('realm.new')}</Button> : null}
              <RealmHelp about="computer" />
            </Row>
          )} />
      </Popover>
      <ConfirmDialog sign="projects" overlayId="computers-realm-leave" isOpen={leaves !== null} onOpenChange={(o) => { if (!o) setLeaves(null); }}
        title={t('realm.leave', { name: c.name, realm: leaves?.name ?? '' })} body={t('realm.leave.body', { realm: leaves?.name ?? '' })} confirmIcon="realm" confirmLabel={t('realm.leave.go')}
        onConfirm={() => { const r = leaves; setLeaves(null); if (r) save(r, false); }} />
    </>
  );
}
