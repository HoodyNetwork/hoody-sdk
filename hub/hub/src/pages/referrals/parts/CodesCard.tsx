// The account's own codes on the left, a new one on the right, and the rules one press below.
import { Disclosure, ExtLink, RowNote, Stack } from '@kit';
import type { ReactNode } from 'react';
import { CODE_RULES_URL, type Me } from '../logic';
import { CodeList } from './CodeList';
import s from './look.module.css';
import { Area } from '@kit/look';
import type { T } from './types';

/** The most custom codes an account keeps active at once (the "of 3" of the counter, strings codes.active). */
const MAX_ACTIVE_CODES = 3;

export interface CodesCardProps {
  t: T;
  me: Me;
  noCustom: boolean;
  release?: (code: string, close?: () => void) => ReactNode;
  form?: ReactNode;
}

export function CodesCard({ t, me, noCustom, release, form }: CodesCardProps) {
  const customs = me.codes.filter((c) => c.kind === 'vanity');
  if (!customs.length && !form && !noCustom) return null;
  const active = customs.filter((c) => c.state === 'active').length;
  const now = active === 0 ? t('codes.noneActive') : t('codes.active', { count: active });
  // The API gives remaining capacity, not a history of retired codes.
  const full = active >= MAX_ACTIVE_CODES;
  const counter = full ? t('codes.unavailableFull', { active: now })
    : noCustom ? t('codes.unavailable')
    : me.vanityLeft !== null && me.vanityLeft > 0 ? t('codes.counter', { active: now, count: me.vanityLeft }) : now;
  const entry = !noCustom && !full ? form : undefined;
  return (
    <Area id="referral-custom" sign="key" title={t('link.custom')} count={counter}>
      <div className={customs.length && entry ? s.halves : undefined}>
        {customs.length > 0 && <CodeList t={t} codes={customs} copy release={release} />}
        {entry}
      </div>
      <Disclosure title={t('tip.codeShape.subject')}>
        <Stack gap={2}>
          <RowNote>{t('codes.rule.limits')} {t('codes.rule.retired')}</RowNote>
          <RowNote>{t('codes.rule.refused')} <ExtLink url={CODE_RULES_URL}>{t('codes.limits')}</ExtLink></RowNote>
        </Stack>
      </Disclosure>
    </Area>
  );
}
