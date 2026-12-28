// "Have a code?" under the plans: whether a discount code the person holds is one of this account's, and what became of
// it. A code belongs to one account and is applied by itself (the plans above already show its price), so nothing is
// sent: the account's own list is read again and compared here.
import { Disclosure, Notice, Outcome, Stack, TextField, formatDate } from '@kit';
import { useEffect, useState } from 'react';
import { usePlanCodes } from '../data';
import { codeTyped } from '../logic';
import { Announced } from './Announced';
import type { T } from './Bits';

export function CodeField({ t, onUsable }: { t: T; /** A code of this account opens a plan now: the plans are read again. */ onUsable: () => void }) {
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const read = usePlanCodes(asked !== null);
  const check = () => {
    if (!typed.trim() || read.isFetching) return;
    if (asked !== null) void read.refetch();
    setAsked(typed);
  };
  const found = asked !== null && read.data && !read.isFetching && !read.isError ? codeTyped(read.data, asked) : undefined;
  const usable = found?.state === 'usable' ? found.code : null;
  useEffect(() => {
    if (usable) onUsable();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per code found usable
  }, [usable]);
  const words = !found
    ? found === null
      ? t('code.unknown')
      : null
    : found.state === 'usable'
      ? t('code.usable', { code: found.code })
      : found.state === 'ended'
        ? t('code.ended', { code: found.code })
        : found.state === 'unavailable'
          ? t('code.unavailable', { code: found.code })
          : found.usedAt
            ? t('code.usedOn', { code: found.code, date: formatDate(found.usedAt) })
            : t('code.used', { code: found.code });
  return (
    <Disclosure title={t('code.title')}>
      <Stack gap={3}>
        <TextField
          label={t('code.label')}
          description={t('code.help')}
          width="md"
          mono
          autoComplete="off"
          value={typed}
          onChange={(v) => {
            setTyped(v.slice(0, 60));
          }}
          onEnter={check}
          action={{ id: 'check-code', label: t('code.check'), busy: read.isFetching, disabledReason: typed.trim() ? undefined : t('code.empty'), onPress: check }}
        />
        {asked !== null && read.isError && !read.isFetching && <Outcome variant="block" outcome={{ kind: 'failed' }} title={t('code.failed')} error={read.error} onRetry={() => void read.refetch()} />}
        {words !== null && (usable ? <Notice width="measure" icon="check">{words}</Notice> : <Notice width="measure" level="warn">{words}</Notice>)}
        <Announced words={words} />
      </Stack>
    </Disclosure>
  );
}
