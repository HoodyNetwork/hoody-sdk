// The "@" list and its chips in the gallery (`/_kit?layout=mention&show=start|computer|found|reading`): the start with rows that can't be
// used, a computer opened, a search, a folder being read. Sample rows; nothing is read and nothing is sent. Sample names are not translated.
import { useState, type ReactNode } from 'react';
import { MentionChips, MentionText } from '../mention/MentionChip';
import { MentionMenu, type MentionRow } from '../mention/MentionMenu';
import type { Mentioned } from '../mention/mention.pure';
import { Stack } from '../layouts/Stack';
import { useSearchParam } from '../nav';
import { useStrings } from '../strings';
import strings from '../mention/strings.en.json';

const nothing = () => undefined;
const ATLAS = { id: '0a0a0a0a0a0a0a0a0a0a0a0a', name: 'atlas' };
const BOREALIS = { id: '0b0b0b0b0b0b0b0b0b0b0b0b', name: 'borealis' };
const LIST: Mentioned[] = [
  { kind: 'file', computer: BOREALIS, path: '/srv/api/plan.md', name: 'plan.md', text: '@plan.md' },
  { kind: 'note', computer: BOREALIS, id: 'n1', notebook: 'nb1', name: 'Release checklist', text: '@"Release checklist"' },
  { kind: 'file', computer: ATLAS, path: '/home/user/app/src/server.ts', name: 'server.ts', text: '@server.ts' },
];

function Shown({ name, children }: { name: string; children: ReactNode }) {
  return <section data-sample={name} style={{ position: 'relative', paddingBlockStart: 440, inlineSize: 720, maxInlineSize: '100%' }}><div style={{ position: 'relative', blockSize: 44, border: '1px solid var(--hx-line)', background: 'var(--hx-card)' }}>{children}</div></section>;
}

export function GalleryMention() {
  const t = useStrings(strings);
  const [at, setAt] = useState(0);
  const show = useSearchParam('show')[0] ?? 'start';
  const menu = { active: at, onActive: setAt, onPick: nothing, onBack: nothing, note: null, trail: [] as string[] };
  const start: MentionRow[] = [
    { key: 'r1', name: 'plan.md', sign: 'file', line: '/srv/api', on: 'borealis', group: t('group.recent') },
    { key: 'r2', name: 'Release checklist', sign: 'kit-notes', on: 'borealis', group: t('group.recent') },
    { key: 'f1', name: 'src', sign: 'files', group: t('group.chat'), opens: true },
    { key: 'f2', name: 'README.md', sign: 'file', group: t('group.chat') },
    { key: 'f3', name: 'package.json', sign: 'file', group: t('group.chat') },
    { key: 'c1', name: 'atlas', sign: 'computer', computer: { color: 'orange', state: 'running' }, line: t('here'), group: t('group.computers'), opens: true },
    { key: 'c2', name: 'borealis', sign: 'computer', computer: { color: 'green', state: 'running' }, group: t('group.computers'), opens: true },
    { key: 'c3', name: 'nova', sign: 'computer', computer: { color: 'blue', state: 'stopped' }, group: t('group.computers'), off: { why: t('off.stopped'), way: { label: t('start'), onPress: nothing } } },
    { key: 'c4', name: 'customer-data', sign: 'computer', computer: { color: 'red', state: 'running' }, group: t('group.computers'), off: { why: t('off.list') } },
  ];
  const inside: MentionRow[] = [
    { key: 'h', name: t('files'), sign: 'files', line: t('files.line'), opens: true },
    { key: 'n', name: t('notes'), sign: 'kit-notes', line: t('notes.line'), opens: true },
    { key: 'p', name: t('programs'), sign: 'kit-daemon', line: t('programs.line'), opens: true },
    { key: 't', name: t('terminals'), sign: 'terminal', line: t('terminals.line'), opens: true },
    { key: 'w', name: t('whole'), sign: 'computer', line: t('whole.line', { name: 'borealis' }) },
  ];
  const found: MentionRow[] = [
    { key: '1', name: 'plan.md', sign: 'file', line: '/srv/api', on: 'borealis', group: t('files') },
    { key: '2', name: 'a-very-long-name-for-a-plan-that-somebody-exported-from-another-program-2026-12-29.md', sign: 'file', line: '/home/user/exports/2026/december', on: 'borealis', group: t('files') },
    { key: '3', name: 'Launch plan', sign: 'kit-notes', on: 'nova', group: t('notes') },
    { key: '4', name: '計画 2027', sign: 'kit-notes', on: 'borealis', group: t('notes') },
  ];
  return (
    <Stack gap={4}>
      {show === 'start' && <Shown name="start"><MentionMenu {...menu} id="m1" rows={start} /></Shown>}
      {show === 'computer' && <Shown name="computer"><MentionMenu {...menu} id="m2" trail={['borealis']} rows={inside} /></Shown>}
      {show === 'found' && <Shown name="found"><MentionMenu {...menu} id="m3" rows={found} /></Shown>}
      {show === 'reading' && <Shown name="reading"><MentionMenu {...menu} id="m4" trail={['borealis', 'srv', 'api']} rows={[]} note={t('note.readingOn', { name: 'borealis' })} busy /></Shown>}
      <div data-sample="chips"><MentionChips list={LIST} onRemove={nothing} /></div>
      <p data-sample="sent"><MentionText list={LIST} hrefOf={() => '#/files'} words={'Compare @plan.md with @"Release checklist" and tell me what @server.ts still lacks.'} /></p>
    </Stack>
  );
}
