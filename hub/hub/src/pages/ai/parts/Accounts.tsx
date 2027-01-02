// Accounts, one block: Hoody AI as its first tile, the person's own three as equal tiles beside it (models/OwnAccounts.tsx; a plan and a key of
// the same maker share one tile), then a tile for every other provider this computer can use, and under them the way to all the providers
// there are (models/MoreProviders.tsx). Each says who uses it. The menu holds what its kind can do; Test shows its result in the state's
// place for 8 seconds; Disconnect and Replace key open their overlays.
import { ActionMenu, Button, createColumnHelper, DataTable, ErrorState, grokWords, MarkCell, ProviderMark, RowNote, Skeleton, StatusPill, useDataView, useStrings, type MenuEntry, type RowActionEntry } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import grokStrings from '@kit/pickers/Grok.strings.en.json';
import setupStrings from '@kit/pickers/ProviderSetup.strings.en.json';
import { providers } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import calmStrings from '../calm.strings.en.json';
import { testKey } from '../flows-key';
import { actionsFor, connectsKey, HOODY, isGrok, prefixOf, tk, usedBy, withPlans, type Account } from '../logic';
import { KEY_OF, OWN_ACCOUNTS, OwnAccounts, type OwnAccount, type OwnFacts } from '../models/OwnAccounts';
import { useGrokProblem } from '../models/grokState';
import { MoreProviders } from '../models/MoreProviders';
import n from '../models/now.module.css';
import { errorText } from '../words';
import strings from '../strings.en.json';
import { PROVIDER, USED } from './accountsWidths';
import { useAi } from './ctx';
import s from './parts.module.css';

const col = createColumnHelper<Account>();
/** Two more rows of tiles under the four; more connected providers than that are compared in a table. */
const TILES = 8;
const SHOW_MS = 8000;

type Test = { kind: 'valid' | 'invalid' | 'inconclusive' | 'none' | 'testing'; text?: string };

export interface AccountsSectionProps {
  onEdit: (a: Account) => void;
  onDisconnect: (a: Account) => void;
  onReplace: (a: Account) => void;
  /** The own account whose settings are open below the tiles, and each one's settings. */
  own: OwnAccount | null;
  onOwn: (id: OwnAccount | null) => void;
  parts: Record<OwnAccount, ReactNode>;
}

/** The tile an account belongs to; undefined for Hoody AI and every other provider. */
const tileOf = (a: Account): OwnAccount | undefined => a.plan?.member ?? (a.custom ? undefined : OWN_ACCOUNTS.find((x) => KEY_OF[x] === a.id));

/** How it connects, in words. Of Grok it is not said that a plan pays: xAI decides how it counts. */
const connects = (a: Account): string => (isGrok(a) ? grokWords('mine') : tk(connectsKey(a)));

/** Show connected providers with their checks and available actions. */
export function AccountsSection({ onEdit, onDisconnect, onReplace, own, onOwn, parts }: AccountsSectionProps) {
  const t = useStrings(strings);
  const tc = useStrings(calmStrings);
  const kt = useStrings(grokStrings);
  const { m, api, reload, goto, connect } = useAi();
  const grokProblem = useGrokProblem();
  const ts = useStrings(setupStrings);
  const sharesGo = (a: Account) => !a.plan && providers.sharesGoKey(m.cat?.byId[a.id]);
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
  const hoody = all?.find((a) => a.id === HOODY);
  // An ended sign-in comes first: in a long table it would stand below the rows shown at first.
  const rows = useMemo(() => {
    const ended = (a: Account) => (grokProblem && isGrok(a) ? 0 : 1);
    return all?.filter((a) => a.id !== HOODY && !tileOf(a)).sort((a, b) => ended(a) - ended(b));
  }, [all, grokProblem]);
  // Who uses these accounts: new chats (on the person's plan where one is the default, else on the default model's account) and the Bots.
  const usedOf = useCallback(
    (list: readonly Account[]): string | undefined => {
      const plan = m.claude?.selected ? 'claude' : m.antigravity?.selected ? 'antigravity' : null;
      const chats = list.some((a) => (plan ? a.plan?.member === plan : !!m.defaults && prefixOf(m.defaults.helper.effective) === a.prefix));
      if (!m.bots) return chats ? tc('use.chats') : t('acc.usedUnknown');
      const count = list.reduce((sum, a) => sum + usedBy(a, m.defaults, m.bots), 0);
      const bots = t('acc.usedBots', { count });
      return chats ? (count ? tc('use.chatsBots', { bots }) : tc('use.chats')) : count ? tc('use.bots', { bots }) : undefined;
    },
    [t, tc, m.defaults, m.bots, m.claude, m.antigravity],
  );
  // A table's cell says so where nobody does; a tile then has no such line.
  const used = useCallback((a: Account) => usedOf([a]) ?? tc('use.none'), [usedOf, tc]);
  const statusOf = useCallback(
    (a: Account) => {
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
      if (isGrok(a) && grokProblem) return <span className={s.warnText}>{grokWords(`no.${grokProblem}`)}</span>;
      return a.ready ? <StatusPill tone="ok" dot>{t('acc.ready')}</StatusPill> : <StatusPill tone="warn" dot>{t('acc.noKey')}</StatusPill>;
    },
    [t, tests, grokProblem],
  );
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
        cell: (c) => connects(c.row.original),
      }),
      col.display({
        id: 'status',
        header: t('acc.status'),
        meta: { list: 'status', priority: 1, minWidth: 150, grow: 0 },
        // A short state: the tile's whole sentence is cut off here, and on a phone it takes the place of the name.
        cell: ({ row: { original: a } }) => (isGrok(a) && grokProblem && !tests[a.id] ? <StatusPill tone="warn" dot>{tc('own.out')}</StatusPill> : statusOf(a)),
      }),
      col.display({
        id: 'used',
        header: t('acc.used'),
        // As wide as its longest count, or "Not known", in every language.
        meta: { size: 'fit', fitText: used, ...USED, grow: 0, list: 'meta' },
        cell: (c) => used(c.row.original),
      }),
    ],
    [t, tc, statusOf, used, tests, grokProblem],
  );

  const menu = (a: Account): MenuEntry[] => [
    // Its sign-in ended: the way back first, as the button on its tile.
    ...(isGrok(a) && grokProblem ? [{ id: 'sign', label: grokWords('do.sign'), icon: 'account' as const, onAction: () => connect(a.id) }] : []),
    ...actionsFor(a).map((x): MenuEntry => ({
      id: x,
      label: t(`acc.act.${x}` as never),
      icon: x === 'open' ? 'arrow-right' : x === 'edit' ? 'pen' : x === 'replace' ? 'key' : x === 'test' ? 'check-circle' : 'trash',
      tone: x === 'disconnect' ? 'danger' : 'default',
      onAction: () => (x === 'open' ? goto(a.plan?.member ?? 'claude') : x === 'edit' ? onEdit(a) : x === 'replace' ? onReplace(a) : x === 'test' ? void run(a) : onDisconnect(a)),
    })),
  ];

  const load = m.loads.accounts;
  const view = useDataView({ rows, columns, getRowId: (x: Account) => x.id, search: ['provider'], param: 'acc', pageSize: 6, more: true, isLoading: load === 'loading', error: load === 'error' ? load : undefined });
  const facts = Object.fromEntries(OWN_ACCOUNTS.map((id): [OwnAccount, OwnFacts] => {
    const mine = (all ?? []).filter((a) => tileOf(a) === id);
    const key = mine.find((a) => !a.plan);
    return [id, {
      uses: mine.length ? usedOf(mine) : undefined,
      ...(key && tests[key.id] ? { status: statusOf(key) } : {}),
      menu: key ? (menu(key) as RowActionEntry[]) : [],
    }];
  })) as Record<OwnAccount, OwnFacts>;
  /** Another connected provider, in the form of the four: its state, who uses it, how many models it brings, Test (or the key it lacks), the rest in "...". */
  const tile = (a: Account) => {
    const does = actionsFor(a);
    const first = isGrok(a) && grokProblem ? 'sign' : !a.ready && does.includes('replace') ? 'replace' : does.includes('test') ? 'test' : undefined;
    const models = m.cat?.byId[a.id]?.count ?? m.models.filter((x) => prefixOf(x.spec) === a.prefix).length;
    const entries = menu(a) as RowActionEntry[];
    const press = entries.find((e) => e !== '-' && e.id === first);
    const rest = entries.filter((e) => e !== press);
    const what = a.custom ? tc('more.endpoint') : tc('more.gives', { count: models });
    const uses = usedOf([a]);
    return (
      <li key={a.id} className={n.sign} data-provider={a.id}>
        <div className={n.signTop}>
          <span className={n.mark}><ProviderMark id={a.id} name={a.label} size="md" /></span>
          <div className={n.signWords}>
            <strong className={n.signName}>{a.label}</strong>
            <span className={n.signState} data-on={a.ready ? '' : undefined}>{tests[a.id] || !a.ready || (isGrok(a) && grokProblem) ? statusOf(a) : <><Lamp state="working" />{connects(a)}</>}</span>
            <span className={n.signState}>{uses ?? what}</span>
          </div>
          {rest.length > 0 && <ActionMenu items={rest} title={a.label} titleIsData />}
        </div>
        {uses && <p className={n.gives}>{what}</p>}
        {sharesGo(a) && <RowNote>{ts('key.goShared')}</RowNote>}
        {press && press !== '-' && (
          <div className={n.signActs}>
            <Button variant="secondary" chip={false} aria-label={press.id === 'sign' ? kt('sign') : tc('more.act', { act: press.label, name: a.label })} isDisabled={tests[a.id]?.kind === 'testing'} onPress={() => press.onAction()}>{press.label}</Button>
          </div>
        )}
      </li>
    );
  };
  const tiled = load !== 'error' && rows && rows.length <= TILES ? rows : [];
  return (
    <div className={n.accounts}>
      {load === 'error' ? <ErrorState size="compact" title={t('acc.loadFailed')} onRetry={reload} />
        : load === 'loading' ? <Skeleton variant="rows" rows={1} />
          : null}
      <OwnAccounts
        open={own}
        onOpen={onOwn}
        parts={parts}
        facts={facts}
        others={tiled.map(tile)}
        {...(hoody ? { hoody: { name: hoody.label, words: hoody.ready ? tk(connectsKey(hoody)) : t('acc.noKey'), uses: used(hoody), on: hoody.ready } } : {})}
      />
      {load !== 'error' && rows && rows.length > TILES && (
        <>
          <h3 className={n.others}>{tc('acc.others')}</h3>
          {/* Once above the table: in a row's narrow cells the sentence would be cut off. */}
          {rows.some(sharesGo) && <RowNote>{ts('key.goShared')}</RowNote>}
          <DataTable
            fill={false}
            label={tc('acc.others')}
            columns={columns}
            view={view}
            onRefresh={reload}
            actions={menu}
            noViewMenu
            presentation="auto"
            countLabel={(count) => t('acc.count', { count })}
          />
        </>
      )}
      <MoreProviders />
    </div>
  );
}
