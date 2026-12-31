// Who gets into a realm, as a window over the list of realms: the person signed in, every key and every person it is shared with,
// each a way to where it is changed. Without a realm: those that reach all of them.
import { Button, Drawer, Link, useGo, useStrings } from '@kit';
import { links as keyLinks } from '../../keys/links';
import strings from '../strings.en.json';
import type { RealmWorld, Room } from '../account';
import s from './realms.module.css';
import { WhoRows } from './rows';

export function WhoWindow({ world, room, onClose }: { world: RealmWorld; room?: Room | undefined; onClose: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      overlayId="realm-who"
      resizeKey="realm-who"
      sign="key"
      height="fit"
      title={room ? t('who.of', { name: room.name }) : t('who.everywhere')}
      cancel={t('move.close')}
      {...(room ? { primary: <Button variant="primary" onPress={() => go(keyLinks.shareRealm(room.id))}>{t('one.share')}</Button> } : {})}
    >
      <div className={s.form}>
        <WhoRows world={world} room={room} />
        <p className={s.quiet}><Link variant="nav" href={keyLinks.list}>{t('who.keys')}</Link></p>
      </div>
    </Drawer>
  );
}
