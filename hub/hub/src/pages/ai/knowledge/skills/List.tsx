// AI → Knowledge → Skills, installed: the computer's skills in this realm as a list, and one skill's
// detail with its on/off switch. A row is the skill's name with what it does under it, one state (logic.ts statusOf joins on/off
// and trust for the eye; the row keeps both facts) and where it came from; the skills that need the person stand first, under
// their own heading, only while there are some. The switch never changes trust (enable ≠ trust): an untrusted skill that is on
// says agents see only its name. On/off is sent once; a lost answer is "may have gone through" with Check
// again (a read) until a fresh list shows the value, never sent again on its own. Search, filters, sort, page and the open
// skill live in the URL (useDataView). Mounted by the /ai routes; it reads the top bar's computer and realm, and the
// tab passes the shown computer's record (name, handle, running) for the skill's files (Files.tsx). Adding one: Add.tsx.
import {
  Icon, artSkill, Band, Button, CellLines, ComputerRequired, DataTable, DetailPage, Drawing, EmptyState, ListDetailPage, MarkCell, RowNote,
  createColumnHelper, useDataView, useGo, useSearchParam, useStrings, type IconName,
} from '@kit';
import { useCurrentComputer } from '@core';
import { useMemo, useState } from 'react';
import { AddSkill, OtherWays, useWriter, type AddPanel } from './Add';
import addStrings from './add.strings.en.json';
import { type SkillsAt, useSkills, useSkillsAt } from './data';
import { SkillBody, SkillStatusPill } from './Detail';
import type { ShownComputer } from './Files';
import { FromLink } from './FromLink';
import { SkillHub } from './Hub';
import { SkillImport } from './Import';
import { type Root, type SkillRow, type SkillSource, type SkillState, type SkillStatus, needsYou, sourceOf, statusOf } from './logic';
import newStrings from './new.strings.en.json';
import { NewSkill } from './NewSkill';
import strings from './strings.en.json';
import { chatBack } from '../../links';
import { useAiRealm } from '../../aiRealm';
import { pageFaq } from '../../faq';
import aiStrings from '../../strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const col = createColumnHelper<SkillRow>();
const STATES: readonly SkillState[] = ['on', 'off', 'shadowed', 'broken'];
const ROOTS: readonly Root[] = ['project', 'user', 'config', 'bundled', 'other'];
/** Every state a row can say, the ones that need the person first: the order of the State column. */
const STATUSES: readonly SkillStatus[] = ['broken', 'onChanged', 'offChanged', 'onUntrusted', 'on', 'off', 'shadowed'];
/** A row's mark says where the skill came from, as its From does. */
const SOURCE_ICON: Record<SkillSource, IconName> = { bundled: 'logo', claude: 'claude', codex: 'openai', hub: 'market', project: 'files', here: 'skill', config: 'files', other: 'files' };
const words = (r: SkillRow): readonly string[] => [r.name, r.description];
const GROUPS = ['needs', 'rest'] as const;

/** Opened from a message ("Manage skills" in its "/" list): the way back to it, where the draft still stands. */
function BackToMessage({ to }: { to: string }) {
  const t = useStrings(newStrings);
  const go = useGo();
  return <Band tone="neutral" actions={<Button size="sm" variant="secondary" onPress={() => go(to)}>{t('back')}</Button>}>{t('backLine')}</Band>;
}

/** Where a skill came from, in words: the address an install recorded, else what its folder says. */
function fromWords(row: SkillRow, t: T): string {
  const { kind, address } = sourceOf(row);
  return kind === 'hub' && address ? address : t(`from.${kind}`);
}

export default function SkillsView({ computer: shown }: { computer?: ShownComputer } = {}) {
  const t = useStrings(strings);
  const computer = useCurrentComputer();
  const at = useSkillsAt();
  const { deciding } = useAiRealm();
  const header = { title: t('title'), subtitle: t('subtitle') };
  if (!computer) return <ComputerRequired state="none" header={header} />;
  // Under All realms, while the computer's realms are read (aiRealm.ts): loading, not the realm question.
  if (!at && deciding) return <ListDetailPage header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
  if (!at) return <ListDetailPage header={header} state={{ kind: 'notHere', icon: 'realm', title: t('allRealms.title'), body: t('allRealms.body') }} list={null} detail={null} />;
  // Keyed by computer and realm: a switch's local state and outcome belong to one place, never carried to another computer
  // whose list has a skill in the same folder.
  return <SkillsList key={`${at.target.container.id}\u0000${at.realm}`} at={at} computer={shown} />;
}

function SkillsList({ at, computer }: { at: SkillsAt; computer: ShownComputer | undefined }) {
  const t = useStrings(strings);
  const ts = useStrings(addStrings);
  const { items } = pageFaq(useStrings(aiStrings));
  const skills = useSkills(at);
  const rows = skills.data?.items;
  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: { pinned: true, wraps: true, list: 'primary', listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const note = r.state === 'broken' ? t('row.broken') : r.description && <bdi>{r.description}</bdi>;
          return (
            <MarkCell weight="strong" mark={<Icon name={SOURCE_ICON[sourceOf(r).kind]} size="sm" />}>
              <CellLines>{r.name}{note && <RowNote cut>{note}</RowNote>}</CellLines>
            </MarkCell>
          );
        },
      }),
      col.accessor((r) => STATUSES.indexOf(statusOf(r)), {
        id: 'state',
        header: t('col.state'),
        meta: { width: '200px', priority: 1, list: 'status' },
        cell: (c) => <SkillStatusPill row={c.row.original} />,
      }),
      col.accessor((r) => fromWords(r, t), { id: 'from', header: t('col.from'), meta: { width: '220px', priority: 2, list: false } }),
    ],
    [t],
  );
  const asks = rows?.some(needsYou) ?? false;
  const group = useMemo(
    () => (asks ? { key: (r: SkillRow) => (needsYou(r) ? 'needs' : 'rest'), order: GROUPS, label: (k: string) => t(k === 'needs' ? 'group.needs' : 'group.rest') } : undefined),
    [asks, t],
  );
  const view = useDataView<SkillRow>({
    rows,
    columns,
    getRowId: (r) => r.id,
    search: words,
    filters: [
      { id: 'state', label: t('filter.state'), value: (r) => r.state, options: STATES.map((s) => ({ value: s, label: t(`state.${s}`) })) },
      { id: 'where', label: t('filter.where'), value: (r) => r.root, options: ROOTS.map((s) => ({ value: s, label: t(`where.${s}`) })) },
    ],
    sort: 'name',
    pageSize: 50,
    ...(group ? { group } : {}),
    isLoading: skills.isPending,
    error: skills.error,
  });
  const current = rows?.find((r) => r.id === view.activeId);
  // The Skill Hub and Import drawers. "Open it" after an install shows that skill in this list.
  const [adding, setAdding] = useState<AddPanel | null>(null);
  // The link pasted as a new skill's name, read by the link's own panel.
  const [link, setLink] = useState('');
  const writer = useWriter(at);
  const openIt = (id: string) => { setAdding(null); view.open(id); };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = rows?.length === 0 && !skills.error;
  const [from] = useSearchParam('from');
  const back = chatBack(from);
  return (
    <>
    <ListDetailPage
      {...(back ? { banner: <BackToMessage to={back} /> } : {})}
      faq={{ items, on: 'skills' }}
      storageKey="ai-skills"
      header={{
        title: t('title'),
        subtitle: t('subtitle'),
        // With no skill yet the ways stand in the empty list, as buttons of their own.
        actions: none ? undefined : <AddSkill writer={writer} onPanel={setAdding} />,
      }}
      list={
        <DataTable
          label={t('title')}
          columns={columns}
          view={view}
          onRetry={() => void skills.refetch()}
          onRefresh={() => void skills.refetch()}
          noMatch={t('noMatch')}
          countLabel={(n) => t('count', { count: n })}
          onRowAction={(r) => view.open(r.id)}
          storageKey="ai-skills"
          empty={
            <EmptyState
              icon="skill"
              picture={<Drawing art={artSkill} />}
              title={ts('empty.title')}
              body={ts('empty.body')}
              action={<Button variant="primary" icon="market" onPress={() => setAdding('hub')}>{ts('way.hub')}</Button>}
              secondary={<OtherWays writer={writer} onPanel={setAdding} />}
              hint={ts('empty.hint')}
            />
          }
        />
      }
      detail={
        view.activeId === undefined ? null : current ? (
          <SkillDetail key={current.id} row={current} rows={rows ?? []} at={at} computer={computer} />
        ) : rows ? (
          <EmptyState icon="not-found" title={t('detail.notFound')} action={<Button onPress={() => view.open(undefined)}>{t('detail.back')}</Button>} />
        ) : null
      }
    />
    <SkillHub at={at} isOpen={adding === 'hub'} onOpenChange={(o) => setAdding(o ? 'hub' : null)} onOpen={openIt} />
    <SkillImport at={at} isOpen={adding === 'import'} onOpenChange={(o) => setAdding(o ? 'import' : null)} onOpen={openIt} />
    {adding === 'own' && <NewSkill at={at} computer={computer?.name ?? ''} onClose={() => setAdding(null)} onMade={(m) => openIt(m.id)} onOpen={openIt} onLink={(text) => { setLink(text); setAdding('link'); }} />}
    {adding === 'link' && <FromLink at={at} start={link} onClose={() => { setAdding(null); setLink(''); }} onAdded={(m) => { setLink(''); openIt(m.id); }} onOpen={(id) => { setLink(''); openIt(id); }} />}
    </>
  );
}

/** One skill: what it does stands under its name, the rest is Detail.tsx. */
function SkillDetail({ row, rows, at, computer }: { row: SkillRow; rows: readonly SkillRow[]; at: SkillsAt; computer: ShownComputer | undefined }) {
  return (
    <DetailPage header={{ title: row.name, meta: <SkillStatusPill row={row} />, subtitle: row.description ? <bdi>{row.description}</bdi> : undefined }}>
      <SkillBody row={row} rows={rows} at={at} computer={computer} />
    </DetailPage>
  );
}
