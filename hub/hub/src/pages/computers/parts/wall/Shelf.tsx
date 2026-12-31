// What stands beside a server's name over its computers: where it is and what it is made of (ShelfFacts), then its free
// places and the way to it (ShelfEnd). A free place is the way to a new computer on that very server.
import { Button, LinkButton, formatMemory, formatStorage, useStrings } from '@kit';
import { links } from '../../links';
import { coresText, serverCpuKind, serverLabel, sizeParts } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Server } from '../../types';
import { Flag } from '../Flag';
import s from './wall.module.css';

interface ShelfProps { c: Computer; server: Server | undefined }

export function ShelfFacts({ c, server }: ShelfProps) {
  const t = useStrings(strings);
  const at = serverLabel(c);
  const own = sizeParts(c);
  const cores = server?.cpu ?? own.cores;
  const ram = server?.ram ?? own.ramGb;
  return (
    <span className={s.shelf}>
      {at.place ? <Flag cc={at.cc}><span>{at.place}</span></Flag> : null}
      {cores ? <span>{coresText(cores, server ? serverCpuKind(server) : own.kind, t)}</span> : null}
      {ram ? <span>{t('size.ram', { size: formatMemory(ram) })}</span> : null}
      {server?.disk ? <span>{t('create.diskSize', { size: formatStorage(server.disk) })}</span> : null}
    </span>
  );
}

export function ShelfEnd({ c, server, onGet }: ShelfProps & { onGet?: ((server: string) => void) | undefined }) {
  const t = useStrings(strings);
  const cap = server?.cap && server.cap.max > 0 && server.status === 'active' ? server.cap : null;
  const left = cap ? Math.max(0, cap.max - cap.used) : 0;
  const id = server?.id ?? c.server_id ?? c.server?.id;
  return (
    <span className={s.shelfEnd}>
      {cap && cap.max <= 16 ? (
        <span className={s.places} role="img" aria-label={`${t('strip.slots')} ${t('srv.capOf', { used: cap.used, max: cap.max })}`}>
          {Array.from({ length: cap.max }, (_, i) => <i key={i} data-taken={i < cap.used || undefined} />)}
        </span>
      ) : null}
      {cap && left === 0 ? <span>{t('srv.full')}</span> : null}
      {left > 0 && onGet && server ? <Button size="sm" variant="ghost" icon="plus" onPress={() => onGet(server.id)}>{t('create.roomLeft', { count: left })}</Button> : null}
      {id ? <LinkButton size="sm" variant="ghost" href={links.server(id)}>{t('wall.server')}</LinkButton> : null}
    </span>
  );
}
