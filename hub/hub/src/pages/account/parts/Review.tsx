// Is my account safe, and what must I do: the answer in words, then one line and one button for each thing to look at.
import { Button, LinkButton, Skeleton, TextButton, When, useGo, usePageLink, useStrings } from '@kit';
import { ActBoxes, Area, type ActBox } from '@kit/look';
import { WayLine, type Way } from '@kit/look/WayLine';
import { Lamp } from '@kit/chat/Lamp';
import { PixelSign } from '@kit/PixelSign';
import { useState, type ReactNode } from 'react';
import { links as keyLinks } from '../../keys/links';
import { useAccessKeys } from '../access';
import { useProfile, useSessions, useTwoFactor } from '../data';
import { otherActiveCount } from '../logic';
import { IDLE_DAYS, findingsOf, type Finding } from '../review';
import strings from '../strings.en.json';
import { useMailAsk } from './mailAsk';
import s from './Review.module.css';

const SHOWN = 3;

export function Review({ onOpen, waiting, signOutOpen = false }: { onOpen: (sheet: 'setup' | 'codes') => void; waiting?: ReactNode; signOutOpen?: boolean }) {
  const t = useStrings(strings);
  const twofa = useTwoFactor();
  const profile = useProfile();
  const sessions = useSessions('active');
  const access = useAccessKeys();
  const keysLinked = Boolean(usePageLink('keys'));
  const boxOf = useBoxOf(keysLinked, onOpen);
  const [all, setAll] = useState(false);
  const pending = twofa.isPending || profile.isPending || sessions.isPending || (access.pending && !access.error);
  const read = {
    signOutOpen,
    twoStep: twofa.error ? null : twofa.data,
    profile: profile.error ? null : profile.data,
    sessions: sessions.error ? null : sessions.data,
    keys: access.error ? null : access.keys,
    shared: access.error ? null : access.shared,
  };
  const found = findingsOf(read, Date.now());
  // "Nothing to do" is said only when every read answered, and whole.
  const whole = Boolean(read.twoStep && read.profile && read.sessions && read.keys) && !read.sessions?.hasMore && !access.truncated;
  const devices = read.sessions ? otherActiveCount(read.sessions.sessions) + 1 : null;
  const keys = read.keys?.filter((k) => k.state === 'active').length ?? null;
  const people = access.shared?.filter((x) => !x.paused).length ?? 0;
  // What can use the account; each opens its list.
  const who: Way[] = [
    ...(devices === null ? [] : [{ id: 'devices', icon: 'computer' as const, words: t(read.sessions?.hasMore ? 'safe.devicesMore' : 'safe.devices', { count: devices }), href: '/account?section=sessions' }]),
    ...(keys === null ? [] : [{ id: 'keys', icon: 'key' as const, words: t('safe.keys', { count: keys }), href: keysLinked ? keyLinks.list : undefined }]),
    ...(people ? [{ id: 'people', icon: 'link' as const, words: t('safe.people', { count: people }), href: keysLinked ? keyLinks.shared : undefined }] : []),
  ];
  const calm = found.length === 0;
  const shown = all ? found : found.slice(0, SHOWN);
  const retry = () => {
    void twofa.refetch();
    void profile.refetch();
    void sessions.refetch();
    access.retry();
  };
  return (
    <Area title={t('safe.title')} {...(pending || !calm ? {} : { sign: 'shield' as const })}>
      <div className={s.split}>
        <div className={s.answer}>
          {pending ? <Skeleton rows={2} /> : (
            <>
              <p className={s.verdict} data-calm={calm && whole ? '' : undefined}>
                {!calm && <Lamp state="needs" size={12} />}
                {calm ? t(whole ? 'safe.none' : 'safe.noneRead') : t('safe.count', { count: found.length })}
              </p>
              {/* With none of the three read, the line beside this says so, with the one Try again. */}
              {!(read.twoStep && read.profile && read.sessions && read.keys) && !(twofa.error && profile.error && sessions.error) && <span className={s.unread}>{t('safe.unread')} <TextButton onPress={retry}>{t('safe.again')}</TextButton></span>}
            </>
          )}
        </div>
        <div className={s.todo}>
          {/* What the profile could not say; everything it did say is a line below. Here from the start while there is no
              profile (it draws nothing while the reads are out): put in only after the failure, it read the profile again
              as it appeared, which took the failure and itself away, without end. */}
          {(!profile.data || Boolean(profile.error)) && waiting}
          {pending ? <Skeleton rows={SHOWN} variant="list" /> : calm ? (
            <p className={s.fine}><PixelSign name="shield" size={22} />{t(whole ? 'safe.noneWhy' : 'safe.noneReadWhy')}</p>
          ) : (
            <ActBoxes label={t('safe.todo')} items={shown.map((f, i) => boxOf(f, i === 0))} />
          )}
          {found.length > SHOWN && <TextButton onPress={() => setAll(!all)}>{all ? t('safe.fewer') : t('safe.more', { count: found.length - SHOWN })}</TextButton>}
        </div>
        {!pending && <WayLine items={who} label={t('safe.who')} />}
      </div>
    </Area>
  );
}

/** A finding as a box: what it is, why, and its one button. */
function useBoxOf(keysLinked: boolean, onOpen: (sheet: 'setup' | 'codes') => void) {
  const t = useStrings(strings);
  const go = useGo();
  const verify = useMailAsk('verify');
  const openKey = (handle: string) => (keysLinked ? { href: keyLinks.item(handle), action: <LinkButton size="sm" href={keyLinks.item(handle)}>{t('safe.open')}</LinkButton> } : {});
  const wordsOf = (f: Finding, first: boolean): Omit<ActBox, 'id'> => {
    switch (f.kind) {
      case 'signOut':
        return { sign: 'computer', name: t('safe.signOut'), line: t('safe.signOutWhy'), href: '/account?section=sessions', action:<LinkButton size="sm" href="/account?section=sessions">{t('safe.look')}</LinkButton> };
      case 'twoStep':
        return {
          sign: 'shield',
          name: t(f.unfinished ? 'safe.twoStepHalf' : 'safe.twoStep'),
          line: t('safe.twoStepWhy'),
          action:f.password
            ? <Button size="sm" variant={first ? 'primary' : 'secondary'} onPress={() => onOpen('setup')}>{t(f.unfinished ? '2fa.restart' : '2fa.turnOn')}</Button>
            : <Button size="sm" onPress={() => go('/account?section=password')}>{t('pw.set')}</Button>,
        };
      case 'email':
        return {
          sign: 'mail',
          name: f.pendingTo ? t('safe.emailChange') : t('safe.email'),
          line: f.pendingTo ? t('safe.emailChangeWhy', { email: f.pendingTo }) : verify.short ?? t('safe.emailWhy'),
          href: '/account?section=profile',
          action:<LinkButton size="sm" href="/account?section=profile">{t('sum.openProfile')}</LinkButton>,
        };
      case 'codes':
        return { sign: 'lock', name: t('safe.codes', { count: f.left }), line: t('safe.codesWhy'), action:<Button size="sm" onPress={() => onOpen('codes')}>{t('2fa.newCodes')}</Button> };
      case 'open':
        return { sign: 'key', name: t('safe.openKey', { name: f.key.name }), line: t('safe.openKeyWhy'), ...openKey(f.key.handle) };
      case 'idle':
        return {
          sign: 'computer',
          name: t(f.more ? 'safe.idleMore' : 'safe.idle', { count: f.count, days: IDLE_DAYS }),
          line: t('safe.idleWhy'),
          href: '/account?section=sessions',
          action:<LinkButton size="sm" href="/account?section=sessions">{t('safe.look')}</LinkButton>,
        };
      case 'ends':
        return { sign: 'clock', name: t('safe.ends', { name: f.key.name }), line: <>{t('safe.endsWhy')} <When at={f.key.endsAt!} /></>, ...openKey(f.key.handle) };
      case 'shareEnds':
        return {
          sign: 'clock',
          name: f.share.who ? t('safe.shareEnds', { who: f.share.who }) : t('safe.shareEndsAny'),
          line: <>{t('safe.shareEndsWhy')} <When at={f.share.endsAt!} /></>,
          ...(keysLinked ? { href: keyLinks.shared, action:<LinkButton size="sm" href={keyLinks.shared}>{t('safe.look')}</LinkButton> } : {}),
        };
      case 'gate':
        return { sign: 'key', name: t('safe.gate'), line: t('safe.gateWhy'), action:<Button size="sm" onPress={() => go('/account?section=two-step')}>{t('safe.look')}</Button> };
    }
  };
  return (f: Finding, first: boolean): ActBox => ({
    id: 'key' in f ? `${f.kind}.${f.key.id}` : 'share' in f ? `${f.kind}.${f.share.id}` : f.kind === 'email' && f.pendingTo ? 'email-change' : f.kind,
    ...wordsOf(f, first),
  });
}
