// ThinkLevel: how hard the model thinks, set where the person types. One chip in the composer's tools row names the level the
// next message runs with, in one word; a press opens the levels that model takes, each with a line on what it means for time,
// cost and care; one press sets it.
//   - Only the model's own levels. `levels` is what the computer's agent lists for the model in use, lowest first. A model that
//     takes none, or whose levels are not read, has no chip: a level the model would drop is never offered. Where a chat or a Bot is
//     started the chip stands there all the same, off, and says why (`off`).
//   - What it shows is the caller's read ('' is the model's own setting, null: not known yet), never a wish: a change shows as
//     working until the caller's read says it.
//   - A level that is still set from another model, and that this one does not have, does not count: it shows "Default", and that row
//     says which level is set. A press on it takes the level away.
//   - The menu's title says from when a change counts: a chat not started yet, or a chat (its next message; a reply that runs keeps its
//     level). In a list of the models of a Bot's helpers it says that it is theirs (ThinkLevelLine `helpersOn`).
//   - A change that cannot be made now keeps the chip readable and says why at the top of the menu (`why`).
//   - A change that did not go through is never silent (`failed`): the chip has the warning mark, and its name and the menu say so.
//   - Where the row has no room for the word the chip is its icon, and its tooltip, its spoken name and the menu say the level: the AI
//     panel (`bare`), and a Bot's one-row message box (Composer `inline`) on a phone.
// The chip and the menu are the kit's own (Button, ActionMenu), as the approval mode beside it.
// ThinkLevelLine is the same menu in a list of models (ModelRows `think`): one quiet line in the chosen model's own row, "Thinking:
// Medium", there at once when another model is chosen.
// ThinkLevelSelect is the same choice where a model is set for later and stands in a row of its own (an agent's page, a Feed's): the
// list of a settings row, with the same words, the same lines and the same levels. ThinkLevelField is that list with its row.
import { Button, IconButton } from '../controls/Button';
import { RowNote } from '../data/Display';
import { Select } from '../forms/Select';
import { SettingGroup } from '../forms/SettingGroup';
import { SettingRow, type SettingRowProps } from '../forms/SettingRow';
import outcomes from '../forms/forms.strings.en.json';
import { Stack } from '../layouts/Stack';
import { ActionMenu } from '../overlays/Menu';
import type { MenuGroup } from '../overlays/Menu.model';
import { useIsPhone } from '../overlays/shared';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { useStrings, type Translate } from '../strings';
import strings from './ThinkLevel.strings.en.json';

type Unset = 'own' | 'least';
/** Whether the level that is set is none of this model's, so that the model's own setting counts. Not said while no level is listed (it
 *  may not be read yet), nor of a plain on or off, which is no level. */
export const lacksLevel = (levels: ThinkLevelProps['levels'], held: ThinkingLevel | null): boolean =>
  held !== null && held !== '' && held !== 'off' && held !== 'on' && levels.length > 0 && !levels.includes(held);
/** What counts of the level that is set: what the computer says it runs with, else the level itself, or the model's own setting where the
 *  model does not have it. */
const countsOf = (levels: ThinkLevelProps['levels'], held: ThinkingLevel | null, runs?: ThinkingLevel): ThinkingLevel | null =>
  held && runs !== undefined ? runs : lacksLevel(levels, held) ? '' : held;
/** Why another level counts than the one that is set. */
const lacksLine = (t: Translate<typeof strings>, held: ThinkingLevel | null, counts: ThinkingLevel | null = ''): string =>
  t(counts ? 'tl.runs' : 'tl.lacks', { level: t(`tl.${held || 'default'}`), runs: t(`tl.${counts || 'default'}`) });

/** The rows of both: the model's own setting, its levels, and last a plain on or off held from another model, or a level while none is
 *  listed, so it can be seen and left. Where another level is set than the one that counts, the row of the latter says so. */
const levelRows = (t: Translate<typeof strings>, levels: ThinkLevelProps['levels'], held: ThinkingLevel | null, unset: Unset, runs?: ThinkingLevel) => {
  const counts = countsOf(levels, held, runs);
  return (['', ...levels, ...(counts && !levels.includes(counts) ? [counts] : [])] as ThinkingLevel[]).map((level) => ({
    level,
    id: level || 'default',
    label: t(`tl.${level || 'default'}`),
    description: level === counts && counts !== held ? lacksLine(t, held, counts) : t(`tl.${level || (unset === 'least' ? 'defaultLeast' : 'default')}.line`),
  }));
};

/** What a row of its own says where another level counts than the one that is set (`runs`: what the computer says it runs with);
 *  undefined where there is nothing to say. */
export function useLacksLine(): (levels: ThinkLevelProps['levels'], held: ThinkingLevel | null, runs?: ThinkingLevel) => string | undefined {
  const t = useStrings(strings);
  return (levels, held, runs) => {
    const counts = countsOf(levels, held, runs);
    return counts === held ? undefined : lacksLine(t, held, counts);
  };
}

/** A level's name as the control writes it ('' the model's own setting): for a sentence or a read-only fact that names one. */
export function useLevelName(): (level: ThinkingLevel) => string {
  const t = useStrings(strings);
  return (level) => t(`tl.${level || 'default'}`);
}

export interface ThinkLevelProps {
  /** The levels the model in use takes, lowest first, without its own setting. Empty: no chip. */
  levels: readonly Exclude<ThinkingLevel, ''>[];
  /** The level in use; '' the model's own setting, null: not known yet. */
  value: ThinkingLevel | null;
  /** One press on another level. */
  onPick: (level: ThinkingLevel) => void;
  /** A chat not started yet, or one that runs: from when a change counts. `model`: a model set for later. */
  of?: 'start' | 'chat' | 'model';
  /** What no level set ('') means here: the model's own setting, or the least thinking it can do (a Bot's helpers on a Hoody model). */
  unset?: Unset;
  /** Why it cannot be changed now. */
  why?: string | undefined;
  /** A change is being saved. */
  busy?: boolean;
  /** The last change was refused or not sent: the level shown is still the one before it. */
  failed?: boolean;
  /** Why it was refused, in a sentence (levelRefusal). */
  refused?: string | undefined;
  /** The level that really runs, where the computer says it beside `value` ('' the model's own setting). */
  runs?: ThinkingLevel | undefined;
  /** A narrow message box: the icon alone; `phone`: only on a phone. */
  bare?: boolean | 'phone';
  /** The Hub's message box: its sign alone while the level is not known, its sign and the level else. */
  always?: boolean;
  /** Off with the rest of a form that was sent. */
  isDisabled?: boolean | undefined;
  /** Where a new chat or a Bot is started: with no level to choose it stands there all the same, off, and says why (levelsWhy). */
  off?: LevelsWhy | undefined;
  /** Its name stands over it, in a row with the model and the computer: as high as they are, with their arrow, and off it says "Default"
   *  instead of its own name once more. */
  titled?: boolean;
}

/** Why there is no level to choose: the model takes none, the computer's agent is too old for the setting, or it is not known yet. */
export type LevelsWhy = 'none' | 'old' | 'unread';

/** The one rule of the Hub: a model that takes levels shows one beside its name, everywhere; one that takes none (Hoody Free: the agent
 *  refuses a level for it) shows none, for there is nothing to choose. Only where a chat or a Bot is started it stands there off (`off`):
 *  who has not started yet would take the setting for missing. */
const showsLevel = (levels: readonly string[]): boolean => levels.length > 0;

/** Show the thinking level and the levels the model takes. */
export function ThinkLevel({ always = false, off, titled = false, ...p }: ThinkLevelProps) {
  if (off) return <LevelOff off={off} titled={titled} value={p.value} isDisabled={p.isDisabled} />;
  return !showsLevel(p.levels) ? null : <LevelMenu {...p} titled={titled} signFirst={always} />;
}

/** The control without a level to choose: quiet, and a press or pointing at it says why. A level that goes along unread is still named. */
function LevelOff({ off, titled, value, isDisabled = false }: { off: LevelsWhy; titled: boolean } & Pick<ThinkLevelProps, 'value' | 'isDisabled'>) {
  const t = useStrings(strings);
  const held = off === 'unread' && value ? value : titled ? 'default' : null;
  return (
    <Button
      variant="ghost" size={titled ? 'toolbar' : 'sm'} icon="gauge" literal shrink isDisabled data-think-level=""
      {...(isDisabled ? {} : { disabledReason: t(off === 'none' ? 'tl.refusedNone' : `tl.why.${off}`) })}
      {...(held ? { 'aria-label': t('tl.chip', { level: t(`tl.${held}`) }) } : {})}
    >
      {held ? t(`tl.${held}`) : t('tl.title')}
    </Button>
  );
}

/** The control and its menu; `line`: the words of a model's row in place of the chip. */
function LevelMenu({ levels, value, onPick, of = 'chat', helpersOn, unset = 'own', why, busy = false, failed = false, refused, runs, bare = false, line = false, signFirst = false, titled = false, isDisabled = false }: ThinkLevelProps & Pick<ThinkLevelLineProps, 'helpersOn' | 'isDisabled'> & { line?: boolean; signFirst?: boolean }) {
  const t = useStrings(strings);
  const said = useStrings(outcomes);
  const phone = useIsPhone();
  const counts = countsOf(levels, value, runs);
  // In the message box a word stands there only when it is the level: a chat that sleeps does not tell its own, and its sign says the rest.
  const small = bare === true || (phone && bare === 'phone') || (signFirst && counts === null);
  // A level that is not read yet is not said: the control then carries its own name alone.
  const word = counts === null ? t('tl.title') : t(`tl.${counts || 'default'}`);
  const lost = failed && !busy;
  const lead = !lost ? '' : refused ? `${refused} ` : `${said('outcome.failedShort')} · `;
  const name = lead + (counts === null ? word : t(line ? 'tl.line' : 'tl.chip', { level: word }));
  const says = lead + (helpersOn !== undefined ? t('tl.menu.helpers', { model: helpersOn }) : t(`tl.menu.${of}`));
  const icon = lost ? 'warn' : 'gauge';
  const group: MenuGroup = {
    id: 'think-level',
    select: 'one',
    current: counts === null ? null : counts || 'default',
    label: says,
    ...(why ? { note: why } : {}),
    items: levelRows(t, levels, value, unset, runs).map(({ level, ...row }) => ({
      ...row,
      isDisabled: why !== undefined,
      onAction: () => { if (level !== value && why === undefined && !busy) onPick(level); },
    })),
  };
  return (
    <ActionMenu
      label={says}
      title={t('tl.title')}
      placement={line ? 'bottom start' : 'top start'}
      items={[group]}
      trigger={
        small ? <IconButton icon={icon} size="sm" label={name} busy={busy} /> : line ? (
          <Button variant="ghost" size="xs" icon={icon} iconEnd="chevron-down" literal busy={busy} isDisabled={isDisabled} aria-label={name} data-think-level>
            {counts === null ? word : t('tl.line', { level: word })}
          </Button>
        ) : (
          <Button variant="ghost" size={titled ? 'toolbar' : 'sm'} icon={icon} {...(titled ? { iconEnd: 'chevron-down' as const } : {})} literal shrink busy={busy} isDisabled={isDisabled} aria-label={name} data-think-level>
            {word}
          </Button>
        )
      }
    />
  );
}

/** The level of the chosen model in a list of models. */
export interface ThinkLevelLineProps extends Pick<ThinkLevelProps, 'levels' | 'value' | 'onPick' | 'of' | 'unset' | 'busy' | 'refused' | 'runs'> {
  /** Given: it is the thinking of a Bot's helpers, and this is the name of the model they run on; the menu says so. */
  helpersOn?: string;
  isDisabled?: boolean | undefined;
}

/** Whether that line has something to say: the model has levels, or one is held that can then be taken away. */
export const hasLevelLine = (p: ThinkLevelLineProps | null | undefined): p is ThinkLevelLineProps => p != null && !nothingToSet(p);

/** One quiet line with the level, in the row of the chosen model; under it, in a sentence, why a level was refused or does not count. */
export function ThinkLevelLine({ refused, ...p }: ThinkLevelLineProps) {
  const lacks = useLacksLine();
  if (!hasLevelLine(p)) return null;
  const note = refused ?? lacks(p.levels, p.value, p.runs);
  return (
    // Bare words: the row is the frame, so the line has no plate of its own.
    <div data-bare-words="">
      <Stack gap={1} align="start">
        <LevelMenu {...p} line />
        {note ? <RowNote>{note}</RowNote> : null}
      </Stack>
    </div>
  );
}

export interface ThinkLevelSelectProps {
  /** The row's name: whose thinking it is. */
  'aria-label': string;
  'aria-describedby'?: string | undefined;
  /** The levels the model takes, lowest first, without its own setting. */
  levels: ThinkLevelProps['levels'];
  /** The level that is set; '' the model's own setting, null: not known. */
  value: ThinkingLevel | null;
  onPick: (level: ThinkingLevel) => void;
  unset?: Unset;
  /** What is set where it is no level at all (an agent file's "adaptive"), by its name: shown as chosen until a level is picked. */
  other?: string | undefined;
  isDisabled?: boolean;
  errorMessage?: string | undefined;
}

const OTHER = 'other';
/** The thinking level of a model that is set for later, as the list of a settings row. */
export function ThinkLevelSelect({ levels, value, onPick, unset = 'own', other, ...field }: ThinkLevelSelectProps) {
  const t = useStrings(strings);
  const rows = levelRows(t, levels, value, unset);
  const none = other ?? (value === null ? t('tl.unknown') : undefined);
  const options = [...rows.map(({ id, label, description }) => ({ value: id, label, description })), ...(none ? [{ value: OTHER, label: none }] : [])];
  const counts = countsOf(levels, value) || 'default';
  return (
    <Select
      {...field}
      width="full"
      letters={false} // some of its places save at once
      descriptionSlots
      options={options}
      // A level that is set but does not count is no row's: Default stands there without being chosen, so a press on it takes that level away.
      value={none ? OTHER : lacksLevel(levels, value) ? undefined : counts}
      placeholder={rows.find((r) => r.id === counts)?.label}
      description={lacksLevel(levels, value) ? lacksLine(t, value) : undefined}
      onChange={(id) => { const row = rows.find((r) => r.id === id); if (row && (none || row.level !== value)) onPick(row.level); }}
    />
  );
}

export interface ThinkLevelFieldProps extends Omit<ThinkLevelSelectProps, 'aria-label' | 'aria-describedby' | 'other'> {
  /** The row's name; absent: "Thinking". */
  label?: string;
  /** One sentence under the name; `next`: that a change counts from the next message. */
  help?: string | undefined;
  next?: boolean;
}

export interface ThinkLevelRowProps extends ThinkLevelFieldProps {
  /** Whose thinking it is, where a page has two such rows: only the spoken name says it, the row stands under that model. */
  of?: string;
  /** How the last change of it ended, where the row saves at the pick. */
  ended?: Pick<SettingRowProps, 'outcome' | 'error' | 'detail' | 'onCheck' | 'onStop'>;
}

const nothingToSet = ({ levels, value }: Pick<ThinkLevelSelectProps, 'levels' | 'value'>): boolean => levels.length === 0 && !value;

/** That list with its name, as a row of a group that stands there already, under the row of its model. Not there for a model that takes
 *  no level, unless one is held that can then be taken away. */
export function ThinkLevelRow({ label, help, next = false, of, ended, ...list }: ThinkLevelRowProps) {
  const t = useStrings(strings);
  if (nothingToSet(list)) return null;
  const name = label ?? t('tl.title');
  const says = help ?? (next ? t('tl.menu.chat') : undefined);
  return (
    <SettingRow label={name} {...(says ? { help: says } : {})} wide {...ended}>
      {({ helpId }) => <ThinkLevelSelect aria-label={of ? `${name} · ${of}` : name} aria-describedby={helpId} {...list} />}
    </SettingRow>
  );
}

/** That row in a group of its own, right under a list of models. */
export function ThinkLevelField(p: ThinkLevelFieldProps) {
  const t = useStrings(strings);
  if (nothingToSet(p)) return null;
  return (
    <SettingGroup variant="field" label={p.label ?? t('tl.title')}>
      <ThinkLevelRow {...p} />
    </SettingGroup>
  );
}
