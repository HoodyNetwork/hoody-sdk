// One realm: its computers, who and which key can reach it, and what else lives in it. Its windows (add, move, delete) are
// kept in the address (?win=, ?c=), so each has a link of its own.
import { useState, type ReactNode } from 'react';
import { ActionMenu, Button, ErrorState, followPageLink, Link, Skeleton, useCopyEntry, useGo, useRenameRealms, useSearchParam, useStrings, useWindowTitleDetail, type MenuAction } from '@kit';
import { Area, Areas, EmptyScene, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import { usePageLink } from '@kit';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { links as botLinks } from '../../bots/links';
import { links as computerLinks } from '../../computers/links';
import { links as keyLinks } from '../../keys/links';
import { links as vaultLinks } from '../../vault/links';
import { computersIn, inRealm } from '../links';
import type { PickRow } from '../logic';
import { useVaultCount } from '../reach';
import strings from '../strings.en.json';
import type { RealmWorld, Room } from '../account';
import { RealmSquare } from './ColourSquares';
import { DeleteWindow } from './DeleteWindow';
import { AddWindow, MoveWindow } from './MoveWindow';
import { botWords, ComputerLine, WhoRows } from './rows';

export function OneRealm({ world, room, questions }: { world: RealmWorld; room: Room; questions: ReactNode }) {
  const t = useStrings(strings);
  const go = useGo();
  const rename = useRenameRealms();
  const copyEntry = useCopyEntry();
  const mail = usePageLink('mail');
  const [win, setWin] = useSearchParam('win');
  const [which, setWhich] = useSearchParam('c');
  useWindowTitleDetail(room.name);
  const vault = useVaultCount(room.id);
  const inUse = world.selected === room.id;
  const list = room.computers;
  // The address holds the computer's id. A name works too once every computer is read and only one here has it. The window keeps its
  // computer until it is closed: the change takes it out of this list, and what became of it is still to be read.
  const named = world.picker.more || world.picker.partial ? undefined : list?.filter((c) => c.name === which);
  const found = win === 'move' && which ? list?.find((c) => c.id === which) ?? (named?.length === 1 ? named[0] : undefined) : undefined;
  const [kept, setKept] = useState<{ which: string; c: PickRow }>();
  if (win === 'move' && which && found && kept?.which !== which) setKept({ which, c: found });
  else if (win !== 'move' && kept) setKept(undefined);
  const moving = win === 'move' && kept?.which === which ? kept?.c : undefined;
  // `gone`: the window has asked by then, or what it was for is done.
  const close = () => { setWin(undefined, { gone: true }); setWhich(undefined, { replace: true }); };
  const add = () => setWin('add');
  const menu: MenuAction[] = [
    ...(rename ? [{ id: 'rename', label: t('one.rename'), icon: 'pen' as const, onAction: () => rename(room.id) }] : []),
    ...copyEntry([{ kind: 'realmId', value: room.id, field: 'id' }, { kind: 'realmName', value: room.name, field: 'name' }]),
    { id: 'delete', label: t('one.delete'), icon: 'trash' as const, tone: 'danger' as const, opens: true, onAction: () => setWin('delete') },
  ];
  const projects = room.usage?.projects;
  const entries = vault.data;
  return (
    <LookPage>
      <PageLead
        title={room.name}
        why={t(inUse ? 'one.whyNow' : world.selected === 'all' ? 'one.whyAll' : 'one.why')}
        mark={<RealmSquare tint={room.tint} />}
        more={<NamedMenu label={t('one.menu', { name: room.name })} about={{ name: room.name, sign: 'office' }} items={menu} />}
        short={inUse ? undefined : t('one.use')} shortStays
        action={inUse ? <Button variant="primary" icon="plus" onPress={add}>{t('one.add')}</Button> : <Button variant="primary" onPress={() => go(computersIn(room.id))}>{t('one.use')}</Button>}
      />
      <Areas split="2-1">
        <Area title={t('summary.computers')} sign="computer" {...(list ? { count: list.length } : {})} flush={list?.length === 0}
          {...(list?.length && !inUse ? { action: <Button size="sm" onPress={add}>{t('one.add')}</Button> } : {})}>
          {world.picker.error ? <ErrorState size="sm" error={world.picker.error} title={t('all.error')} onRetry={world.again} />
            : !list ? <Skeleton variant="list" rows={3} />
            : list.length === 0 ? <EmptyScene scene="computers" title={t('one.emptyTitle')} why={t('one.emptyWhy')} action={<><Button onPress={add}>{t('one.add')}</Button><Button onPress={() => go(computersIn(room.id, true))}>{t('pick.getComputer')}</Button></>} />
            : (
              <Rows label={t('all.computersIn', { name: room.name })}>
                {list.map((c) => {
                  const also = c.realms.filter((r) => r !== room.id).map((r) => world.rooms?.find((x) => x.id === r)?.name ?? '').filter(Boolean).join(', ');
                  return (
                    <ComputerLine key={c.id} c={c} realm={room.id} place line={also ? t('one.alsoIn', { realms: also }) : undefined}
                      actions={<ActionMenu label={t('one.menu', { name: c.name })} about={{ name: c.name, sign: 'computer' }} items={[{ id: 'move', label: t('one.move'), icon: 'share', onAction: () => { setWhich(c.id); setWin('move'); } }]} />} />
                  );
                })}
              </Rows>
            )}
        </Area>
        <Area title={t('who.title')} sign="key" action={<Button size="sm" onPress={() => go(keyLinks.shareRealm(room.id))}>{t('one.share')}</Button>} foot={<Link variant="nav" href={keyLinks.list}>{t('who.keys')}</Link>}>
          <WhoRows world={world} room={room} />
        </Area>
      </Areas>
      <Area title={t('in.title')}>
        <Rows label={t('in.title')}>
          <ThingRow sign="folder" name={t('in.projects')} end={projects == null ? undefined : t('in.projectsN', { count: projects })} href={inRealm(computerLinks.projects, room.id)} />
          <ThingRow sign="lock" name={t('in.vault')} end={entries && t(entries.more ? 'in.vaultMore' : 'in.vaultN', { count: entries.n })} href={inRealm(vaultLinks.list, room.id)} />
          <ThingRow sign="bot" name={t('in.bots')} end={botWords(t, room.bots)} href={inRealm(botLinks.list, room.id)} />
          {mail && <ThingRow sign="mail" name={t('in.mail')} onPress={() => (mail.kind === 'hub' ? go(inRealm(mail.href, room.id)) : followPageLink(mail, go))} />}
        </Rows>
      </Area>
      {questions}
      {moving && <MoveWindow world={world} room={room} computer={moving} onClose={close} />}
      {win === 'add' && <AddWindow world={world} room={room} onClose={close} />}
      {win === 'delete' && <DeleteWindow world={world} room={room} onClose={close} />}
    </LookPage>
  );
}
