// What a Feed is: name, goal, folder, Bots, tone. Settings puts these fields into its rows; the start page only says them.
import { Checkbox, CheckboxGroup, ErrorState, SegmentedControl, useStrings, type PathFieldProps, type Translate } from '@kit';
import { FolderPick, PickField } from '../../../kit/pick';
import { useMemo, useState } from 'react';
import { useFileChooserHost, type FileChooserHost, type FilesComputer } from '../../files/links';
import { useBots, useOpenToVisitors } from '../bots';
import type { At, Edit } from '../data';
import { refusedOf } from '../parse';
import { TONE } from '../words';
import { TONES, type Feed, type Tone } from '../types';
import strings from '../strings.en.json';

/** The agent takes this many Bots, and this many characters. */
export const BOTS_MOST = 8;
export const NAME_MOST = 60;
export const GOAL_MOST = 600;

/** The first words of what was typed, whole ones as long as there are any. "…" says that there is more: the Feed's goal has it all. */
export function nameOf(words: string): string {
  const line = words.trim().replace(/\s+/gu, ' ');
  if (line.length <= NAME_MOST) return line;
  // The last of them is for the "…".
  const cut = line.slice(0, NAME_MOST);
  const at = cut.lastIndexOf(' ');
  return `${cut.slice(0, at > 0 ? at : -1).replace(/[\s,;:.–-]+$/u, '')}…`;
}

export interface About {
  name: string;
  goal: string;
  folder: string;
  bots: string[];
  /** null: a tone this page does not know; it stays as it is until another is pressed. */
  tone: Tone | null;
}

export const aboutOf = (f: Feed): About => ({ name: f.name, goal: f.goal, folder: f.folder, bots: f.bots, tone: f.settings.tone });

const FIELDS = ['name', 'goal', 'folder', 'bots', 'tone'] as const;
const differs = (a: About, b: About): (typeof FIELDS)[number][] => FIELDS.filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));

/** What Start starts, on a page that stays open: the Feed's own fields, and over them what the address proposed. A field that was
 *  saved from another place since (Settings, another device) counts as saved: what was proposed before is over. */
export function useAbout(feed: Feed, proposed: Partial<About>): About {
  const stored = aboutOf(feed);
  const [seen, setSeen] = useState(stored);
  const [open, setOpen] = useState<Partial<About>>(proposed);
  const saved = differs(seen, stored);
  if (saved.length > 0) {
    setSeen(stored);
    setOpen(Object.fromEntries(Object.entries(open).filter(([f]) => !saved.some((x) => x === f))));
  }
  return { ...stored, ...open };
}

/** The chosen folder as the agent keeps it: without the "/" at its end that the field writes. */
export const folderOf =(typed: string): string => typed.trim().replace(/(.)\/+$/u, '$1');

/** Only what is different from the Feed as it is; null when nothing is. */
export function editOf(a: About, f: Feed): Edit | null {
  const e: Edit = {};
  if (a.name.trim() !== f.name) e.name = a.name.trim();
  if (a.goal.trim() !== f.goal) e.goal = a.goal.trim();
  if (folderOf(a.folder) !== f.folder) e.folder = folderOf(a.folder);
  if (JSON.stringify(a.bots) !== JSON.stringify(f.bots)) e.bots = a.bots;
  if (a.tone !== null && a.tone !== f.settings.tone) e.tone = a.tone;
  return Object.keys(e).length > 0 ? e : null;
}

export function wrongIn(a: About, t: (key: 'start.noName' | 'start.noGoal') => string): string | null {
  if (a.name.trim() === '') return t('start.noName');
  if (a.goal.trim() === '') return t('start.noGoal');
  return null;
}

/** A refusal that is about one Bot: which one, and what it says. `signIn`: it is not known only because the agent is not signed in
 *  to Hoody, and BotWaits.tsx has the words and the press for that. null: it is about something else. */
export function botRefusal(error: unknown): { bot: string; name: string; key: 'bots.visitors' | 'bots.unknown'; signIn: boolean } | null {
  const { code, bot, name, signIn } = refusedOf(error);
  return code === 'bot_has_visitors' ? { bot, name, key: 'bots.visitors', signIn: false } : code === 'bot_visitors_unknown' ? { bot, name, key: 'bots.unknown', signIn } : null;
}

/** A refusal this page can say better than the agent's general sentence: about one Bot, the folder, whose Feeds these are, or
 *  that there are as many as there can be. undefined: the agent's own words say it, or BotWaits.tsx does. */
export function refusalWords(error: unknown, t: Translate<typeof strings>): string | undefined {
  const barred = botRefusal(error);
  if (barred?.signIn) return undefined;
  if (barred) return t(barred.key, { bot: barred.name || barred.bot });
  const { code, field } = refusedOf(error);
  if (field === 'folder') return t('start.folderRefused');
  return code === 'feeds_other_account' ? `${t('other.title')} ${t('other.body')}` : code === 'too_many' ? t('begin.tooMany') : undefined;
}

/** The folder, with the folders of the computer to choose from. */
export function FolderField({ at, ...field }: { at: At } & Pick<PathFieldProps, 'label' | 'aria-label' | 'description' | 'errorMessage' | 'value' | 'onChange' | 'onCommit' | 'width'>) {
  const t = useStrings(strings);
  const folders = useFolders(at);
  const label = field.label ?? field['aria-label'] ?? t('start.folder');
  return (
    <PickField label={label} labelHidden={!field.label} description={field.description} errorMessage={field.errorMessage}>
      {(look) => (
        <FolderPick
          {...look} absolute value={field.value} onChange={(path) => field.onChange(path, 'picked')} onClear={() => field.onChange('', 'picked')}
          reads={folders} computer={at.target.container.id} refuse={(path) => (path === '' ? t('start.folderRefused') : null)}
        />
      )}
    </PickField>
  );
}

/** Which Bots are in the Feed, with why one cannot be. `named`: the row it stands in says "Bots" already. */
export function BotsField({ at, named = false, value, error, onChange }: { at: At; named?: boolean; value: readonly string[]; error?: unknown; onChange: (bots: string[]) => void }) {
  const t = useStrings(strings);
  const bots = useBots(at);
  const open = useOpenToVisitors(at);
  const refused = botRefusal(error);
  // The first Bot asks every question the Feed makes, so the order they were chosen in stays.
  const pick = (ids: string[]): void => onChange([...value.filter((b) => ids.includes(b)), ...ids.filter((b) => !value.includes(b))]);
  if (bots.failed && bots.list.length === 0) return <ErrorState size="compact" title={t('start.botsFailed')} onRetry={bots.retry} /* noDetails: core's Bots read gives no rejection */ />;
  if (bots.list.length === 0) return bots.read ? <span>{t('start.botsNone')}</span> : null;
  return (
    <CheckboxGroup {...(named ? { 'aria-label': t('start.bots') } : { label: t('start.bots') })} description={t('start.botsHelp')} value={[...value]} onChange={pick} limit={{ max: BOTS_MOST, reason: t('start.botsMost') }}>
      {bots.list.map((b) => {
        // One that is chosen already can still be taken out.
        const chosen = value.includes(b.id);
        const says = refused?.bot === b.id && !refused.signIn ? t(refused.key, { bot: b.name }) : open(b.id) ? t('bots.visitors', { bot: b.name }) : undefined;
        const barred = open(b.id) && !chosen;
        return <Checkbox key={b.id} value={b.id} label={b.name} isDisabled={barred} {...(says ? (barred ? { disabledReason: says } : { description: says }) : {})} />;
      })}
    </CheckboxGroup>
  );
}

export function ToneField({ value, onChange }: { value: Tone | null; onChange: (tone: Tone) => void }) {
  const t = useStrings(strings);
  // '' for a tone this page does not know: without a value the control would show its first one.
  return <SegmentedControl<Tone | ''> label={t('start.tone')} fit="content" items={TONES.map((id) => ({ id, label: t(TONE[id]) }))} value={value ?? ''} onChange={(tone) => { if (tone !== '') onChange(tone); }} />;
}

/** The folders of the computer, as every page that chooses one reads them (Files): with why one can't be opened, and "Try again". */
function useFolders(at: At): FileChooserHost['reads'] {
  const { container: { id, server_name = '' }, project: { id: project_id } } = at.target;
  // The Feed's own computer, which the shown realm's list may not hold.
  const computer = useMemo<FilesComputer>(() => ({ id, name: id.slice(-4), project_id, server_name, status: '', rules: 'unknown' }), [id, project_id, server_name]);
  return useFileChooserHost(computer).reads;
}
