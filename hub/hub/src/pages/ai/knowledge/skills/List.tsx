// AI → Knowledge → Skills, installed: the computer's skills in this realm as a list, and one skill's
// detail with its on/off switch. A row is the skill's name with what it does under it, one state (logic.ts statusOf joins on/off
// and trust for the eye; the row keeps both facts) and where it came from; the skills that need the person stand first, under
// their own heading, only while there are some. The switch never changes trust (enable ≠ trust): an untrusted skill that is on
// says agents see only its name. On/off is sent once; a lost answer is "may have gone through" with Check
// again (a read) until a fresh list shows the value, never sent again on its own. Search, filters, sort, page and the open
// skill live in the URL (useDataView). Mounted by the /ai routes; it reads the top bar's computer and realm, and the
// tab passes the shown computer's record (name, handle, running) for the skill's files (Files.tsx). Adding one: Add.tsx.
import {
  Icon, artSkill, Button, CellLines, ComputerRequired, ConfirmDialog, DataTable, DetailPage, Disclosure, Drawing, EmptyState, Facts, ListDetailPage, MarkCell, Outcome, RowNote, SettingGroup, SettingRow,
  SettingSwitch, Stack, StatusPill, createColumnHelper, useDataView, useStrings, type Fact, type IconName, type Tone,
} from '@kit';
import { refusal, useCurrentComputer } from '@core';
import { useMemo, useState } from 'react';
import { AddSkill, OtherWays, useWriter, type AddPanel } from './Add';
import addStrings from './add.strings.en.json';
import { type SkillsAt, useSkills, useSkillsAt, useToggle } from './data';
import { SkillFiles, type ShownComputer } from './Files';
import { SkillHub } from './Hub';
import { SkillImport } from './Import';
import { type Root, type SkillRow, type SkillSource, type SkillState, type SkillStatus, canSwitch, needsYou, sourceOf, statusOf } from './logic';
import strings from './strings.en.json';
import { SkillTrust } from './Trust';
import { useAiRealm } from '../../aiRealm';
import { pageFaq } from '../../faq';
import aiStrings from '../../strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const col = createColumnHelper<SkillRow>();
const STATES: readonly SkillState[] = ['on', 'off', 'shadowed', 'broken'];
const ROOTS: readonly Root[] = ['project', 'user', 'config', 'bundled', 'other'];
/** Every state a row can say, the ones that need the person first: the order of the State column. */
const STATUSES: readonly SkillStatus[] = ['broken', 'onChanged', 'offChanged', 'onUntrusted', 'on', 'off', 'shadowed'];
const STATUS_TONE: Record<SkillStatus, Tone> = { on: 'ok', off: 'neutral', onUntrusted: 'warn', onChanged: 'danger', offChanged: 'danger', shadowed: 'neutral', broken: 'danger' };
/** A row's mark says where the skill came from, as its From does. */
const SOURCE_ICON: Record<SkillSource, IconName> = { bundled: 'logo', claude: 'claude', codex: 'openai', hub: 'market', project: 'files', here: 'skill', config: 'files', other: 'files' };
const words = (r: SkillRow): readonly string[] => [r.name, r.description];
const GROUPS = ['needs', 'rest'] as const;

function Status({ row, t }: { row: SkillRow; t: T }) {
  const s = statusOf(row);
  return <StatusPill tone={STATUS_TONE[s]} dot>{t(`state.${s}`)}</StatusPill>;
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
        cell: (c) => <Status row={c.row.original} t={t} />,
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
  const writer = useWriter(at);
  const openIt = (id: string) => { setAdding(null); view.open(id); };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = rows?.length === 0 && !skills.error;
  return (
    <>
    <ListDetailPage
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
    </>
  );
}

/** One skill, in the order a person decides: what it does (under its name), whether agents can use it, whether it is trusted with
 *  the commands that would allow, its files, and the technical facts in a fold. */
function SkillDetail({ row, rows, at, computer }: { row: SkillRow; rows: readonly SkillRow[]; at: SkillsAt; computer: ShownComputer | undefined }) {
  const t = useStrings(strings);
  return (
    <DetailPage header={{ title: row.name, meta: <Status row={row} t={t} />, subtitle: row.description ? <bdi>{row.description}</bdi> : undefined }}>
      <Stack gap={4}>
        <Use row={row} rows={rows} at={at} t={t} />
        <SkillTrust row={row} at={at} />
        <SkillFiles row={row} at={at} computer={computer} />
        <Disclosure title={t('facts.title')} description={t('facts.line')}>
          <Facts items={factsOf(row, t)} layout="spec" columns={1} featured={0} />
        </Disclosure>
      </Stack>
    </DetailPage>
  );
}

function factsOf(row: SkillRow, t: T): Fact[] {
  const list = (xs: readonly string[]) => (xs.length ? xs.join(', ') : t('none'));
  const out: Fact[] = [{ label: t('fact.where'), value: t(`where.${row.root}`) }, { label: t('fact.folder'), value: row.id, copy: row.id, wide: true }];
  // The parser's own text is never shown (Errors rule): a fixed sentence says it could not be read.
  if (row.parseErr) out.push({ label: t('fact.error'), value: t('fact.errorValue'), wide: true });
  else {
    if (row.model) out.push({ label: t('fact.model'), value: row.model, mono: true });
    out.push({ label: t('fact.tools'), value: list(row.allowedTools) });
  }
  return out;
}

/** The on/off switch (only the copy in use, parsed), its words, and the change's outcome. */
function Use({ row, rows, at, t }: { row: SkillRow; rows: readonly SkillRow[]; at: SkillsAt; t: T }) {
  const runner = useToggle(at, row.name);
  const [asked, setAsked] = useState(false);
  // The value the last press sent: "Turned on/off" names it, whatever the list shows while it is re-read.
  const [last, setLast] = useState<boolean | null>(null);
  const held = runner.outcome?.kind === 'pending';
  if (!canSwitch(row)) {
    const used = rows.find((r) => r.name === row.name && canSwitch(r));
    const text = row.state === 'broken' ? t('use.broken') : t('use.shadowed', { where: used ? t(`where.${used.root}`) : t('where.other') });
    return <SettingGroup label={t('use.title')}><SettingRow label={t('use.not')} help={text} /></SettingGroup>;
  }
  const on = row.disabled === false;
  const waits = row.trust === 'untrusted' || row.trust === 'changed';
  const sent = runner.held as { disabled?: unknown } | null;
  const heldState = sent && typeof sent.disabled === 'boolean' ? t(sent.disabled ? 'use.off' : 'use.on') : '';
  return (
    <Stack gap={2}>
      <SettingGroup label={t('use.title')}>
        <SettingSwitch
          label={t('use.switch')}
          help={t(!waits ? 'use.note' : on ? 'use.untrustedOn' : 'use.untrustedOff')}
          isSelected={on}
          isDisabled={runner.busy || held}
          onChange={(next) => { setLast(next); void runner.run({ ...at, name: row.name, disabled: !next }); }}
        />
      </SettingGroup>
      <Outcome
        outcome={runner.outcome}
        onCheck={held ? runner.check : undefined}
        doneText={t((last ?? on) ? 'use.done.on' : 'use.done.off')}
        detail={held ? (runner.elsewhere ? t('use.heldElsewhere', { name: row.name }) : heldState ? t('use.held', { name: row.name, state: heldState }) : undefined) : undefined}
        error={refusal(runner.outcome)}
      />
      {held && !runner.elsewhere && (
        <Button size="sm" variant="ghost" onPress={() => setAsked(true)}>{t('use.dismiss')}</Button>
      )}
      <ConfirmDialog
        overlayId="ai-skill-toggle-stop"
        isOpen={asked}
        onOpenChange={setAsked}
        title={t('use.dismissTitle')}
        body={t('use.dismissBody')}
        confirmLabel={t('use.dismiss')}
        onConfirm={() => { setAsked(false); void runner.dismiss(); }}
      />
    </Stack>
  );
}
