// "Have a code?": whether a discount code the person holds is one of this account's, and what became of it. A code belongs
// to one account and is applied by itself (the plans already show its price), so nothing is sent: the account's own list
// is read again and compared here. CodeField folds it away under the plans; Wallet > Codes shows CodeCheck open.
import { hostEnv } from '@core';
import { Disclosure, Notice, Outcome, Stack, TextButton, TextField, formatDate, useShellData, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { usePlanCodes } from '../data';
import { codeTyped } from '../logic';
import type { PlanCode } from '../types';
import { Announced } from './Announced';
import type { T } from './Bits';
import outStrings from './MayBuy.strings.en.json';

interface CodeProps {
  t: T;
  /** A code of this account opens a plan now: the plans are read again. */
  onUsable: () => void;
}

/** What became of one of the account's codes, in a sentence. `usable`: what a code that works says where it is shown. */
export const codeWords = (t: T, c: PlanCode, usable: string): string =>
  c.state === 'usable' ? usable
    : c.state === 'ended' ? t('code.ended', { code: c.code })
      : c.state === 'unavailable' ? t('code.unavailable', { code: c.code })
        : c.usedAt ? t('code.usedOn', { code: c.code, date: formatDate(c.usedAt) })
          : t('code.used', { code: c.code });

export function CodeCheck({ t, onUsable, usableWords }: CodeProps & { usableWords?: (code: string) => string }) {
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const read = usePlanCodes(asked !== null);
  const ts = useStrings(outStrings);
  const { signOut } = useShellData();
  // "Sign in with the address our email went to" begins with the shell's Sign out. In a terminal that only leaves the Hub: no button there.
  const out = hostEnv().browserPage === true ? signOut : undefined;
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
  const words = found === undefined ? null
    : found === null ? t('code.unknown')
      : codeWords(t, found, usableWords?.(found.code) ?? t('code.usable', { code: found.code }));
  return (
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
      {words !== null && (usable ? <Notice width="measure" icon="check">{words}</Notice> : <Notice width="measure" level="warn">{words}{found === null && out && <> <TextButton look="sentence" onPress={out}>{ts('signOut')}</TextButton></>}</Notice>)}
      <Announced words={words} />
    </Stack>
  );
}

/** `open`: asked for from elsewhere (the payment window's "Have a code?"), so it stands open. */
export function CodeField({ t, open, ...check }: CodeProps & { open?: boolean; usableWords?: (code: string) => string }) {
  return (
    <Disclosure key={open ? 'open' : 'shut'} title={t('code.title')} defaultExpanded={open}>
      <CodeCheck t={t} {...check} />
    </Disclosure>
  );
}
