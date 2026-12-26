// Accounts: one row per provider this computer can use, a person's own Claude or Google plan among them (its menu opens its
// own section, where the sign-in is). The row's menu holds what its kind can do; Test
// shows its result in the row's status cell for 8 seconds; Disconnect and Replace key open their overlays.
import { Button, createColumnHelper, DataTable, EmptyState, ErrorState, MarkCell, ProviderMark, RowNote, Stack, StatusPill, useDataView, useStrings, type MenuEntry } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { testKey } from '../flows-key';
import { actionsFor, connectsKey, onlyHoody, tk, usedBy, withPlans, type Account } from '../logic';
import { errorText } from '../words';
import strings from '../strings.en.json';
import { PROVIDER, USED } from './accountsWidths';
import { useAi } from './ctx';
import s from './parts.module.css';

const col = createColumnHelper<Account>();
const SHOW_MS = 8000;

type Test = { kind: 'valid' | 'invalid' | 'inconclusive' | 'none' | 'testing'; text?: string };

/** Show connected providers with their checks and available actions. */
export function AccountsSection({ onEdit, onDisconnect, onReplace }: { onEdit: (a: Account) => void; onDisconnect: (a: Account) => void; onReplace: (a: Account) => void }) {
  const t = useStrings(strings);
  const { m, api, reload, connect, goto } = useAi();
  const [tests, setTests] = useState<Record<string, Test>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => {
    const live = timers.current;
    return () => Object.values(live).forEach(clearTimeout);
  }, []);

  // An account that is gone (signed out elsewhere) leaves no test result behind.
  useEffect(() => {
    const ids = new Set((m.accounts ?? []).map((a) => a.id));
    setTests((x) => (Object.keys(x).every((k) => ids.has(k)) ? x : Object.fromEntries(Object.entries(x).filter(([k]) => ids.has(k)))));
  }, [m.accounts]);

  const run = async (a: Account) => {
    setTests((x) => ({ ...x, [a.id]: { kind: 'testing' } }));
    const r = await testKey(api, a.id);
    // An answer for another computer or realm than the one shown says nothing here, and leaves no busy row behind.
    if (r.stale) {
      setTests((x) => (x[a.id]?.kind === 'testing' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== a.id)) : x));
      return;
    }
    const next: Test = r.check ? { kind: r.check } : { kind: 'none', text: r.err ? errorText(r.err, { provider: a.label }).text : undefined };
    setTests((x) => ({ ...x, [a.id]: next }));
    clearTimeout(timers.current[a.id]);
    timers.current[a.id] = setTimeout(() => setTests((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== a.id))), SHOW_MS);
  };

  const all = useMemo(() => withPlans(m.accounts, m.claude, m.antigravity), [m.accounts, m.claude, m.antigravity]);
  const rows = all ?? undefined;
  const lonely = onlyHoody(all, m.claude, m.antigravity);
  const used = useCallback((a: Account) => (m.bots ? t('acc.usedBots', { count: usedBy(a, m.defaults, m.bots) }) : t('acc.usedUnknown')), [t, m.defaults, m.bots]);
  const columns = useMemo(
    () => [
      col.accessor('label', {
        id: 'provider',
        header: t('acc.provider'),
        meta: { pinned: true, list: 'primary', wraps: true, listWraps: true, ...PROVIDER },
        cell: (c) => (
          <MarkCell weight="strong" mark={<ProviderMark id={c.row.original.plan?.member === 'antigravity' ? 'google' : c.row.original.id} name={c.getValue()} size="md" />}>
            {c.getValue()}
          </MarkCell>
        ),
      }),
      col.display({
        id: 'how',
        header: t('acc.how'),
        meta: { minWidth: 180, grow: 0, list: 'meta' },
        cell: (c) => tk(connectsKey(c.row.original)),
      }),
      col.display({
        id: 'status',
        header: t('acc.status'),
        meta: { list: 'status', priority: 1, minWidth: 150, grow: 0 },
        cell: (c) => {
          const a = c.row.original;
          const test = tests[a.id];
          if (test) {
            if (test.kind === 'testing') return <StatusPill tone="info" dot>{t('acc.testing')}</StatusPill>;
            if (test.kind === 'valid') return <StatusPill tone="ok" dot>{t('acc.testValid')}</StatusPill>;
            if (test.kind === 'invalid') return <StatusPill tone="danger" dot>{t('acc.testInvalid')}</StatusPill>;
            if (test.kind === 'inconclusive') return <StatusPill tone="warn" dot>{t('acc.testInconclusive')}</StatusPill>;
            // A provider's own sentence: plain warn text, never a (capitalised) status pill.
            return test.text ? <span className={s.warnText}>{test.text}</span> : <StatusPill tone="warn" dot>{t('acc.testNone')}</StatusPill>;
          }
          if (a.plan && a.plan.state !== 'ready')
            return (
              <StatusPill tone="warn" dot>
                {a.plan.state === 'setup' ? t('acc.setup') : a.plan.state === 'unknown' ? t('cc.sign_in_unknown') : a.plan.member === 'claude' ? t('cc.outdated') : t('agy.outdated')}
              </StatusPill>
            );
          return a.ready ? <StatusPill tone="ok" dot>{t('acc.ready')}</StatusPill> : <StatusPill tone="warn" dot>{t('acc.noKey')}</StatusPill>;
        },
      }),
      col.display({
        id: 'used',
        header: t('acc.used'),
        // As wide as its longest count, or "Not known", in every language.
        meta: { size: 'fit', fitText: used, ...USED, grow: 0, list: 'meta' },
        cell: (c) => used(c.row.original),
      }),
    ],
    [t, tests, used],
  );

  const menu = (a: Account): MenuEntry[] =>
    actionsFor(a).map((x) => ({
      id: x,
      label: t(`acc.act.${x}` as never),
      icon: x === 'open' ? 'arrow-right' : x === 'edit' ? 'pen' : x === 'replace' ? 'key' : x === 'test' ? 'check-circle' : 'trash',
      tone: x === 'disconnect' ? 'danger' : 'default',
      onAction: () => (x === 'open' ? goto(a.plan?.member ?? 'claude') : x === 'edit' ? onEdit(a) : x === 'replace' ? onReplace(a) : x === 'test' ? void run(a) : onDisconnect(a)),
    }));

  const load = m.loads.accounts;
  const view = useDataView({ rows, columns, getRowId: (x: Account) => x.id, search: ['provider'], param: 'acc', pageSize: 6, more: true, isLoading: load === 'loading', error: load === 'error' ? load : undefined });
  if (load === 'error') return <ErrorState size="compact" title={t('acc.loadFailed')} onRetry={reload} />;
  return (
    <Stack>
      <DataTable
        fill={false}
        label={t('acc.title')}
        columns={columns}
        view={view}
        onRefresh={reload}
        actions={menu}
        noViewMenu
        presentation="auto"
        empty={<EmptyState size="sm" icon="key" title={t('acc.emptyTitle')} body={t('acc.emptyBody')} action={<Button variant="secondary" onPress={() => connect()}>{t('connect.open')}</Button>} />}
        countLabel={(n) => t('acc.count', { count: n })}
      />
      {/* Only Hoody AI connected: say once, under the list, what connecting another provider adds. */}
      {lonely && <RowNote>{t('acc.lonely')}</RowNote>}
    </Stack>
  );
}
