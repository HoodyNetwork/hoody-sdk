// Who and what has access, in one list, sorted by how much each can do: a signed-in device and a key with full rights
// can do everything; other keys and the people a realm is shared with only a part. Each with its last use and one press
// to end or pause it. The full lists stand in Sign-in sessions, on the Keys page and under Shared access.
import { Button, Icon, Link, LinkButton, Skeleton, TextButton, When, usePageLink, useStrings } from '@kit';
import { Area, Rows, StateWord, ThingRow } from '@kit/look';
import { useMemo, useState, type ReactNode } from 'react';
import { links as keyLinks } from '../../keys/links';
import { accessText } from '../../keys/parts/words.pure';
import keyStrings from '../../keys/strings.en.json';
import { useAccessKeys, usePressKey, type AccessKey, type SharedWith } from '../access';
import { useSessions, type Session } from '../data';
import { otherActiveCount, sessionRows, type SessionRow } from '../logic';
import strings from '../strings.en.json';
import { countryName } from './place';
import s from './Review.module.css';

const DEVICES = 3;
const KEYS = 4;

export function Access({ onEnd, onEndOthers }: { onEnd: (row: Session) => void; onEndOthers: () => void }) {
  const t = useStrings(strings);
  const linked = Boolean(usePageLink('keys'));
  const q = useSessions('active');
  const { keys, shared, tied, showAll, truncated, error, pending, retry } = useAccessKeys();
  const stop = usePressKey();
  // This browser first, then the one seen last.
  const devices = useMemo(
    () =>
      q.data &&
      sessionRows(q.data.sessions, t)
        .filter((r) => r.session.active)
        .sort((a, b) => Number(b.session.current) - Number(a.session.current) || (b.when ?? '').localeCompare(a.when ?? '')),
    [q.data, t],
  );
  const others = q.data ? otherActiveCount(q.data.sessions) : 0;
  const reach = (r: AccessKey['reach']) => keys?.filter((k) => k.state === 'active' && k.reach === r) ?? [];
  const row = (k: AccessKey) => <KeyRow key={k.id} k={k} stop={stop} linked={linked} />;
  const unknown = reach('unknown');
  // A paused or ended key opens nothing: it stands apart, where it can be resumed.
  const idle = keys?.filter((k) => k.state !== 'active') ?? [];
  return (
    <Area
      sign="key"
      title={t('who.title')}
      action={linked && <LinkButton size="sm" icon="plus" href={keyLinks.create}>{t('access.newKey')}</LinkButton>}
      foot={
        <>
          {others > 0 && <Button size="sm" tone="danger" icon="logout" chip={false} onPress={onEndOthers}>{t('s.endOthers')}</Button>}
          {tied && <Button size="sm" chip={false} onPress={showAll}>{t('access.showAll')}</Button>}
          <Link href="/account?section=history">{t('who.history')}</Link>
          <Link href={linked ? keyLinks.ssh : '/account?section=ssh'}>{t(linked ? 'k.title' : 'access.ssh')}</Link>
        </>
      }
    >
      <div className={s.groups}>
        <Group title={t('who.full')} why={t('who.fullWhy')}>
          {(q.isPending || pending) && !q.error && !error && <Skeleton rows={4} variant="list" />}
          {q.error && !devices ? <span>{t('s.failed')} <TextButton onPress={() => void q.refetch()}>{t('sum.tryAgain')}</TextButton></span> : null}
          {error && !keys ? <span>{t('access.keysFailed')} <TextButton onPress={retry}>{t('sum.tryAgain')}</TextButton></span> : null}
          {(devices || keys) && (
            <Rows label={t('who.full')}>
              {devices?.slice(0, DEVICES).map((r) => <DeviceRow key={r.session.id} r={r} onEnd={onEnd} />)}
              {devices && devices.length > DEVICES && (
                <ThingRow sign="list" name={t(q.data?.hasMore ? 'who.moreDevicesPlus' : 'who.moreDevices', { count: devices.length - DEVICES })} href="/account?section=sessions" actions={<Icon name="chevron-right" size="sm" />} />
              )}
              <Few items={reach('full')} row={row} />
            </Rows>
          )}
        </Group>
        {(keys || shared) && (
          <Group
            title={t('who.part')}
            why={t('who.partWhy')}
          >
            {reach('part').length + (shared?.length ?? 0) > 0 ? (
              <Rows label={t('who.part')}>
                {shared?.slice(0, KEYS).map((x) => <PersonRow key={x.id} x={x} linked={linked} />)}
                <Few items={reach('part')} row={row} />
              </Rows>
            ) : <span>{keys?.length === 0 ? t('access.noKeys') : t('who.partNone')}</span>}
            {linked && <Link href={keyLinks.list}>{t('access.allKeys')}</Link>}
          </Group>
        )}
        {unknown.length > 0 && <Group title={t('who.unknown')} why={t('who.unknownWhy')}><Rows label={t('who.unknown')}><Few items={unknown} row={row} /></Rows></Group>}
        {idle.length > 0 && <Group title={t('who.idle')} why={t('who.idleWhy')}><Rows label={t('who.idle')}><Few items={idle} row={row} /></Rows></Group>}
        {truncated && <span>{t('access.keysCut')}</span>}
      </div>
    </Area>
  );
}

function Group({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  return (
    <section className={s.group}>
      <h3 className={s.groupHead}>{title}<span>{why}</span></h3>
      {children}
    </section>
  );
}

/** The first few keys; the rest one press away, in place. */
function Few({ items, row }: { items: readonly AccessKey[]; row: (k: AccessKey) => ReactNode }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? items : items.slice(0, KEYS)).map(row)}
      {!all && items.length > KEYS && <ThingRow sign="list" name={t('who.moreKeys', { count: items.length - KEYS })} onPress={() => setAll(true)} />}
    </>
  );
}

function DeviceRow({ r, onEnd }: { r: SessionRow; onEnd: (row: Session) => void }) {
  const t = useStrings(strings);
  const country = r.session.lastCountry;
  return (
    <ThingRow
      sign={r.session.client === 'web' ? 'window' : 'terminal'}
      name={r.device}
      line={
        <>
          {r.session.current ? <StateWord tone="on" label={t('s.this')} /> : r.when ? <>{t('access.seen')} <When at={r.when} /></> : t('access.noTime')}
          {country && <>, {countryName(country)}</>}
        </>
      }
      actions={
        r.canEnd ? (
          <Button size="sm" chip={false} aria-label={t('s.endNamed', { device: r.device })} onPress={() => onEnd(r.session)}>{t('s.end')}</Button>
        ) : undefined
      }
    />
  );
}

/** Someone a realm is shared with, by a link that ends. Pause, Stop and its rights are under Shared access. */
function PersonRow({ x, linked }: { x: SharedWith; linked: boolean }) {
  const t = useStrings(strings);
  return (
    <ThingRow
      sign="account"
      name={x.who ?? t('who.someone')}
      {...(linked ? { href: keyLinks.shared } : {})}
      line={x.paused ? <StateWord tone="off"label={t('access.state.paused')} /> : x.endsAt ? <>{t('who.ends')} <When at={x.endsAt} /></> : t('who.noEnd')}
      end={x.realms ? t('who.sharedIn', { realms: x.realms.join(', ') }) : t('who.sharedAll')}
      actions={linked ? <LinkButton size="sm" href={keyLinks.shared} chip={false}>{t('who.change')}</LinkButton> : undefined}
    />
  );
}

function KeyRow({ k, stop, linked }: { k: AccessKey; stop: ReturnType<typeof usePressKey>; linked: boolean }) {
  const t = useStrings(strings);
  const tk = useStrings(keyStrings);
  const going = stop.going.has(k.id);
  const end = stop.ended.get(k.id);
  const line = end ? (
    <span role="status">{t(`access.end.${end}`)}</span>
  ) : k.state !== 'active' ? (
    <StateWord tone={k.state === 'paused' ? 'off' : 'bad'} label={t(`access.state.${k.state}`)} />
  ) : k.usedAt ? (
    <>{t('access.used')} <When at={k.usedAt} /></>
  ) : (
    t('access.unused')
  );
  const rights = accessText(tk, k);
  return (
    <ThingRow
      sign={k.agent ? 'bot' : 'key'}
      name={k.name}
      {...(k.stored ? { hint: k.stored } : {})}
      {...(linked ? { href: keyLinks.item(k.handle) } : {})}
      line={line}
      {...(k.reach === 'part' ? { end: k.realms ? t('who.rightsIn', { rights, realms: k.realms.join(', ') }) : rights } : {})}
      actions={
        k.press && end !== 'pending' ? (
          <Button size="sm" chip={false} isDisabled={going} aria-label={t(`access.${k.press}Name`, { name: k.name })} onPress={() => void stop.press(k)}>
            {going ? t('access.going') : t(`access.${k.press}`)}
          </Button>
        ) : undefined
      }
    />
  );
}
