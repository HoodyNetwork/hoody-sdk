// Deleting a realm. There is no such call: a realm is there while something carries it or it has a name. So the window moves its
// computers to another realm and then clears the name; what the page cannot move (projects, servers, keys, Vault entries)
// stands in a list with the way to it, and Delete waits until that list is empty. Everything is read again at the press.
import { loadRealms, useRealms } from '@core';
import { Band, Button, ConfirmDialog, Link, PixelSign, Skeleton, useGo, useStrings, type PixelSignName } from '@kit';
import { PickField, RealmHelp, RealmPick } from '@kit/pick';
import { useEffect, useState } from 'react';
import { links as computerLinks } from '../../computers/links';
import { links as keyLinks } from '../../keys/links';
import { links as vaultLinks } from '../../vault/links';
import { inRealm, links } from '../links';
import type { PickRow } from '../logic';
import { allDone, anyUnknown, cameIn } from '../move';
import { readHolders, useVaultCount } from '../reach';
import strings from '../strings.en.json';
import type { RealmWorld, Room } from '../account';
import { MoveList, realmChoices, useMoves } from './MoveWindow';
import { NewRealm } from './NewRealm';
import s from './realms.module.css';

/** How long the window waits for its facts before it opens without them. */
const WAIT = 1500;

type End ='unread' | 'held' | 'name' | 'nameUnknown' | null;

export function DeleteWindow({ world, room, onClose }: { world: RealmWorld; room: Room; onClose: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  useRealms();
  const vault = useVaultCount(room.id);
  const moves = useMoves();
  const [to, setTo] = useState<string>();
  const [making, setMaking] = useState(false);
  const [ending, setEnding] = useState(false);
  const [end, setEnd] = useState<End>(null);
  // The computers as they were at the first press: a moved one leaves the realm's own list at once. Before it, the live list;
  // while that is not read, nothing here says "none".
  const [pressed, setPressed] = useState<readonly PickRow[] | null>(null);
  const computers = pressed ?? room.computers ?? [];
  const only = computers.filter((c) => c.realms.length === 1);
  // A list that may lack computers proves nothing; the realm's own count must agree with it too.
  const whole = room.computers !== undefined && !world.picker.partial && (pressed !== null || room.usage?.computers == null || room.usage.computers === room.computers.length);
  const known = whole && room.usage !== null && room.keys !== undefined && vault.data !== undefined;
  const failed = vault.isError || !!world.usageError || !!world.reachError || !!world.picker.error || world.picker.partial || (!world.picker.more && room.computers !== undefined && room.usage?.computers != null && !whole);
  const holders: { id: string; sign: PixelSignName; text: string; href: string; way: string }[] = !known ? [] : [
    ...(room.usage?.projects ? [{ id: 'projects', sign: 'folder' as const, text: t('delete.projects', { count: room.usage.projects }), href: inRealm(computerLinks.projects, room.id), way: t('delete.toProjects') }] : []),
    ...(room.usage?.servers ? [{ id: 'servers', sign: 'server' as const, text: t('delete.servers', { count: room.usage.servers }), href: inRealm(computerLinks.servers, room.id), way: t('delete.toServers') }] : []),
    ...(room.keys?.length ? [{ id: 'keys', sign: 'key' as const, text: t('delete.keys', { count: room.keys.length }), href: inRealm(keyLinks.list, room.id), way: t('delete.toKeys') }] : []),
    ...(vault.data?.n ? [{ id: 'vault', sign: 'lock' as const, text: t('delete.vault', { count: vault.data.n }), href: inRealm(vaultLinks.list, room.id), way: t('delete.toVault') }] : []),
  ];
  const held = holders.length > 0;
  const target = world.rooms?.find((r) => r.id === to)?.name;
  const unknown = moves.items !== null && anyUnknown(moves.items);

  const finish = async () => {
    setEnd(null);
    setEnding(true);
    setPressed(computers);
    // Check again only reads: the realm goes with a press on Delete.
    if (unknown) { await moves.check(); return setEnding(false); }
    const now = await readHolders(room.id);
    if (!now) { setEnding(false); return setEnd('unread'); }
    // At every press the realm may hold only the computers shown here that are still to go. With one more, the window starts
    // over with the list as it is now.
    const more = cameIn(now.usage?.computers ?? 0, computers.length, moves.items);
    if (more && await moves.restart()) setPressed(null);
    if (more || now.vault || now.usage?.projects || now.usage?.servers || now.usage?.keys) { setEnding(false); world.again(); return setEnd('held'); }
    if (computers.length > 0 && !allDone(await moves.run(computers, { from: room.id, ...(to ? { to } : {}) }))) return setEnding(false);
    const r = await moves.io().setName(room.id, '');
    if (r.outcome !== 'done') { setEnding(false); return setEnd(r.outcome === 'failed' ? 'name' : 'nameUnknown'); }
    await loadRealms().catch(() => undefined);
    go(links.list);
  };
  // From the page everything is read already. By its address the window opens once it is, or after a moment that says it is still
  // reading: so it does not change its height, and its buttons their place, right after it opened.
  const ready = known || failed;
  const [shown, setShown] = useState(ready);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), ready ? 0 : WAIT);
    return () => clearTimeout(timer);
  }, [ready]);
  if (!shown && !ready) return null;
  return (<>
    <ConfirmDialog
      overlayId="realm-delete"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      scene="delete"
      sign="office"
      tone="danger"
      title={t('delete.title', { name: room.name })}
      {...(!known ? { body: t('delete.bodyReading') } : held ? { body: t('delete.bodyHeld') } : {
        lose: [{ sign: 'office' as const, text: t('delete.lose') }],
        stays: computers.length ? t(only.length ? 'delete.stays' : 'delete.staysOther', { computers: computers.map((c) => c.name).join(', ') }) : undefined,
      })}
      confirmLabel={unknown ? t('items.check') : t('one.delete')}
      confirmDisabled={!known || held || (only.length > 0 && !to)}
      confirmDisabledReason={!known ? t(failed ? 'delete.unread' : 'delete.reading') : held ? t('delete.first') : t('delete.pick')}
      busy={ending || moves.busy}
      onConfirm={() => void finish()}
    >
      <div className={s.form}>
        {!known && !failed && <Skeleton variant="list" rows={2} />}
        {failed && <Band tone="warn" error={vault.error ?? world.usageError ?? world.reachError ?? world.picker.error} actions={<Button size="sm" onPress={() => { world.again(); void vault.refetch(); }}>{t('names.retry')}</Button>}>{t('delete.unread')}</Band>}
        {held && (
          <div className={s.field}>
            <h3 className={s.fieldLabel}>{t('delete.still')}</h3>
            <ul className={s.list}>
              {holders.map((h) => <li key={h.id}><PixelSign name={h.sign} size={20} /><span>{h.text}</span><Link variant="nav" href={h.href}>{h.way}</Link></li>)}
            </ul>
          </div>
        )}
        {known && !held && only.length > 0 && !moves.items && (
          <PickField label={t('delete.moveTo', { count: only.length })} help={<RealmHelp />}>
            {(field) => <RealmPick {...field} label={t('delete.moveTo', { count: only.length })} realms={realmChoices(world, room.id)} value={to} onChange={setTo} add={{ onPress: () => setMaking(true) }} isDisabled={ending} />}
          </PickField>
        )}
        {known && !held && target && !moves.items && <p className={s.quiet}>{t('delete.says', { computers: computers.map((c) => c.name).join(', '), to: target })}</p>}
        <MoveList moves={moves} />
        {end && <Band tone="warn" /* noDetails: the page's own reading before or after the send, said in words */>{t(`delete.end.${end}`)}</Band>}
      </div>
    </ConfirmDialog>
    {making && <NewRealm onClose={() => setMaking(false)} onMade={(id) => { setTo(id); setMaking(false); }} />}
  </>);
}
