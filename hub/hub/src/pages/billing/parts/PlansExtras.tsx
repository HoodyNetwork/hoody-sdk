import { Button, CountryFlag, CutFrame, Icon, type IconName, Row, RowNote, Stack } from '@kit';
import s from '../concept/Showroom.module.css';
import { type ReactNode, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Rack } from '../concept/Rack';
import { bareFacts, type BareFacts } from '../plans-next';
import { usePairedListings } from '../servers/data';
import { money } from '../servers/logic';
import type { T } from './Bits';

/**
 * The Bare metal facts of one whole market read, or null. Only one whole read counts: both rails answered clean in the
 * same read cycle and are not reading again; a rail read again alone never joins the other's older answer. The hook
 * asks for the other rail once per read cycle, so one screen calls it once and hands the facts to every piece that
 * shows them (the band, the Compare plans table).
 */
export function useBareFacts(): BareFacts | null {
  const list = usePairedListings();
  const clean = list.paired;
  return useMemo(() => (clean ? bareFacts(list.data) : null), [clean, list.data]);
}

/** Where one screen keeps the Bare metal facts of its one market read: null until a whole read, and without a read. */
export interface BareFactsCell {
  get: () => BareFacts | null;
  set: (f: BareFacts | null) => void;
  subscribe: (fn: () => void) => () => void;
}

/** One cell per mounted screen. */
export function useBareFactsCell(): BareFactsCell {
  return useState((): BareFactsCell => {
    let facts: BareFacts | null = null;
    const subs = new Set<() => void>();
    return {
      get: () => facts,
      set: (f) => {
        if (f === facts) return;
        facts = f;
        for (const fn of subs) fn();
      },
      subscribe: (fn) => {
        subs.add(fn);
        return () => void subs.delete(fn);
      },
    };
  })[0];
}

/**
 * The screen's ONE market read for the Bare metal facts: useBareFacts is called once here, and only where this is
 * mounted (a screen with no way to the market mounts none and reads nothing). It draws nothing; it files the read in
 * the screen's cell before the browser paints, and empties the cell when it leaves. The pieces that show the facts (the
 * band, the Compare plans table) read the cell (useReadBareFacts), so both show the same read.
 */
export function BareFactsRead({ cell }: { cell: BareFactsCell }) {
  const facts = useBareFacts();
  useLayoutEffect(() => cell.set(facts), [cell, facts]);
  useLayoutEffect(() => () => cell.set(null), [cell]);
  return null;
}

/** The Bare metal facts filed in the screen's cell; null without a read, or while it has no whole read. */
export function useReadBareFacts(cell: BareFactsCell): BareFacts | null {
  return useSyncExternalStore(cell.subscribe, cell.get);
}

/**
 * Bare metal as the fourth offer: what a whole machine is for (privacy, isolation, power and a place of its own) in
 * words true of every machine, so they never wait for the market read; the price and the countries join once it is in.
 * `email`: the email a rented machine includes (an EmailLine, the offers' own line), true of every machine too, so it
 * keeps its place when the market's facts arrive.
 */
export function BareBand({ t, open, facts, quiet, email }: { t: T; open: () => void; facts: BareFacts | null; quiet?: boolean; email?: ReactNode }) {
  const title = t('bare.title');
  const codes = facts?.countryCodes ?? [];
  const pillars: { icon: IconName; head: string; body: string; extra?: ReactNode }[] = [
    { icon: 'eye-off', head: t('bare.privacy'), body: t('bare.privacyBody') },
    { icon: 'lock', head: t('bare.security'), body: t('bare.securityBody') },
    { icon: 'server', head: t('bare.own'), body: t('bare.ownBody') },
    {
      icon: 'globe',
      head: t('bare.where'),
      body: codes.length ? t('bare.whereBody', { count: codes.length }) : t('bare.whereBodyPlain'),
      extra: codes.length > 0 && (
        <span className={s.flags} aria-hidden="true">
          {codes.map((c) => <CountryFlag key={c} code={c} />)}
        </span>
      ),
    },
  ];
  return (
    <CutFrame role="group" aria-label={t('plans.bareMetal')} className={s.bare} innerClassName={s.bareBody}>
      <div className={s.bareHead}>
        <div className={s.bareArt}><Rack /></div>
        <div className={s.copy}>
          <Stack gap={2}>
            <div className={s.eyebrow}><bdi>{t('plans.bareMetal')}</bdi></div>
            <div className={s.name} role="heading" aria-level={3}><bdi>{title}</bdi></div>
            <bdi className={s.bareLede}>{t('bare.lede')}</bdi>
            <Row gap={1}><Icon name="clock" size="sm" /><RowNote>{t('bare.instant')}</RowNote></Row>
            {email}
          </Stack>
        </div>
        <Stack gap={3} align="end" className={s.bareAct}>
          {facts && (
            <div className={s.rate}>
              <bdi className={s.per}>{t('bare.from')}</bdi>
              <bdi className={s.amount} dir="ltr">{money(facts.fromCents)}</bdi>
              <bdi className={s.per}>{t('bare.per')}</bdi>
            </div>
          )}
          <Button variant={quiet ? 'secondary' : 'primary'} iconEnd="arrow-right" onPress={open}>{t('plans.browseMachines')}</Button>
        </Stack>
      </div>
      <div className={s.pillars}>
        {pillars.map((p) => (
          <div key={p.icon} className={s.pillar}>
            <Row gap={2}><Icon name={p.icon} size="sm" /><bdi className={s.use}>{p.head}</bdi></Row>
            <bdi className={s.per}>{p.body}</bdi>
            {p.extra}
          </div>
        ))}
      </div>
    </CutFrame>
  );
}
