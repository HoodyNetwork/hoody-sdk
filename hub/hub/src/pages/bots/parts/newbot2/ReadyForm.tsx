// The form of a ready-made Bot in the New Bot window: all its questions at once, each with a short name, an example in the box or
// its usual answers to press. Which questions there are, what is sent and what is wrong with it come from ready/asks.ts, unchanged.
// "What it may do" under them holds its rights (Intro.tsx); the window's foot has them in short while they are folded.
import { Button, Disclosure, followPageLink, Row, RowNote, TextField, useGo, usePageLink, useStrings, type ComputerChoice, type PickerAdd } from '@kit';
import type { ReactNode, RefObject } from 'react';
import { ComputerPick, type PickTile } from '../../../../kit/pick';
import { ShortField, ShortForm, ShortPair, ShortPick, ShortSwitch } from '../../../../kit/shortform';
import { links as computerLinks } from '../../../computers/links';
import { LONGEST, OTHER, alone, computerPart, helpFor, nearLongest, questionText, sources, zoneLine, type AllSaid, type Around, type Said } from '../../ready/asks';
import type { ReadyBot } from '../../ready/catalogue';
import readyWords from '../../ready/Ready.strings.en.json';
import pageStrings from '../../strings.en.json';
import { Rights } from './Intro';
import strings from './strings.en.json';

type Key = keyof typeof strings;
type Question = ReadyBot['ask'][number];

/** By the Bot's slug and the question's id: its short name, the example in the empty box, and what the name alone leaves open. A
 *  question that is missing here is asked in full, as on the Bot's own page. */
const SHORT: Readonly<Record<string, { label: Key; eg?: Key; tip?: Key }>> = {
  'site-guard.address': { label: 'q.site', eg: 'eg.site' },
  'page-watch.address': { label: 'q.page', eg: 'eg.page' },
  'page-watch.value': { label: 'q.value', eg: 'eg.value', tip: 'tip.value' },
  'website-builder.about': { label: 'q.about', eg: 'eg.about' },
  'website-builder.old': { label: 'q.old', eg: 'eg.site' },
  'morning-brief.sources': { label: 'q.sources', eg: 'eg.sources' },
  'morning-brief.time': { label: 'q.when', eg: 'eg.when' },
  'morning-brief.place': { label: 'q.place', eg: 'eg.place', tip: 'tip.place' },
  'daily-desk.time': { label: 'q.when', eg: 'eg.when' },
  'daily-desk.pace': { label: 'q.changed' },
  'backup-keeper.source': { label: 'q.folder', eg: 'eg.folder' },
  'second-brain.subjects': { label: 'q.keep', eg: 'eg.keep' },
  'second-brain.weekly': { label: 'q.weekly', eg: 'eg.weekly', tip: 'tip.earlier' },
  'meeting-notes.meeting': { label: 'q.meeting', eg: 'eg.meeting' },
  'meeting-notes.weekly': { label: 'q.weekly', eg: 'eg.weekly', tip: 'tip.tasks' },
  'invoice-desk.country': { label: 'q.country', eg: 'eg.country' },
};

export interface ReadyFormProps {
  bot: ReadyBot;
  said: AllSaid;
  onSaid: (question: string, next: Said) => void;
  around: Around;
  /** The computers a Bot can use now, and the others, each with its reason: where a folder is copied from. */
  rows: readonly ComputerChoice[];
  offRows: readonly ComputerChoice[];
  /** "New computer" for the folder of that question. */
  addFor: (question: string) => PickerAdd | undefined;
  /** Said under that computer while the new one starts. */
  waits: string | undefined;
  /** By question, and by computerPart for the computer of a folder. */
  errors: Readonly<Record<string, string>>;
  /** What the focus goes to when that part needs the person. */
  onPart: (part: string, el: HTMLElement | null) => void;
  /** "What it may do" is unfolded. The rights in the window's foot open it too, and lead to its title. */
  may: boolean;
  onMay: (open: boolean) => void;
  mayRef: RefObject<HTMLButtonElement | null>;
}

export function ReadyForm({ bot, said, onSaid, around, rows, offRows, addFor, waits, errors, onPart, may, onMay, mayRef }: ReadyFormProps) {
  const t = useStrings(readyWords);
  const tw = useStrings(strings);
  const ts = useStrings(pageStrings);
  const go = useGo();
  const toComputers = usePageLink('computers');
  const field = (q: Question): ReactNode => {
    const help = helpFor(bot.slug, q.id);
    const short = SHORT[`${bot.slug}.${q.id}`];
    const own = said[q.id] ?? { text: '' };
    const label = short ? tw(short.label) : questionText(t, bot.slug, q);
    const zone = help ? zoneLine(t, help, own, said, around.zone) : undefined;
    const tip = [short?.tip && tw(short.tip), zone].filter(Boolean).join(' ') || undefined;
    const box = (name: string) => {
      // Nothing is cut while it is typed: near the longest answer the box counts.
      const used = nearLongest(t, bot, q.id, said, around);
      const props = {
        'aria-label': name, value: own.text, isRequired: q.required, errorMessage: errors[q.id],
        ...(short?.eg ? { placeholder: tw(short.eg) } : {}),
        description: used === undefined ? undefined : t('add.used', { used, most: LONGEST }), onChange: (text: string) => onSaid(q.id, { ...own, text }),
      };
      return help?.long
        ? <TextField {...props} multiline rows={3} inputRef={(el) => onPart(q.id, el)} />
        : <TextField {...props} inputRef={(el) => onPart(q.id, el)} />;
    };
    const choices = help?.choices;
    // Two answers and no third: a switch, off as the form starts.
    if (choices && help?.other === false && choices.length === 2)
      return <ShortSwitch key={q.id} label={label} isOn={own.pick === choices[1]} onChange={(on) => onSaid(q.id, { ...own, pick: on ? choices[1] : choices[0] })} />;
    if (choices) {
      const words = own.pick === OTHER;
      const options: PickTile[] = choices.map((key) => ({ value: key, label: t(key) }));
      if (help?.other !== false) options.push({ value: OTHER, label: help?.hour ? tw('q.otherTime') : t('add.other'), reveal: box(t('add.other.label')) });
      return (
        <ShortField key={q.id} label={label} tip={tip} error={words ? undefined : errors[q.id]}>
          <div tabIndex={-1} ref={words ? undefined : (el) => onPart(q.id, el)}>
            <ShortPick label={label} options={options} value={own.pick} isInvalid={!words && !!errors[q.id]} onChange={(pick) => onSaid(q.id, { ...own, pick: pick === OTHER ? OTHER : choices.find((key) => key === pick) })} />
          </div>
        </ShortField>
      );
    }
    if (help?.folder) {
      const part = computerPart(q.id);
      const from = sources(own, around);
      const add = addFor(q.id);
      const all = [...rows.filter((c) => from.ids.includes(c.id)), ...offRows];
      return (
        <ShortPair key={q.id}>
          <ShortField label={tw('q.source')} error={errors[part]} note={waits}>
            {/* The field first, its note under it: the two fields of the pair stand at one height. */}
            {all.length > 0 && (
              <div tabIndex={-1} ref={(el) => onPart(part, el)}>
                <ComputerPick label={tw('q.source')} computers={all} value={from.picked} add={add} isInvalid={!!errors[part]} onChange={(computer) => onSaid(q.id, { ...own, computer })} />
              </div>
            )}
            {alone(bot, around) && (
              <>
                <RowNote>{t('ask.source.alone')}</RowNote>
                {!waits && all.length === 0 && toComputers && <Row><Button size="sm" onPress={() => (add ? add.onPress() : toComputers.kind === 'hub' ? go(computerLinks.create) : followPageLink(toComputers, go))}>{ts('list.noComputer.action')}</Button></Row>}
              </>
            )}
          </ShortField>
          <ShortField label={label} tip={tip}>{box(label)}</ShortField>
        </ShortPair>
      );
    }
    return <ShortField key={q.id} label={label} tip={tip} optional={q.required ? undefined : tw('q.optional')}>{box(label)}</ShortField>;
  };
  return (
    <ShortForm>
      {bot.ask.map(field)}
      <Disclosure title={tw('ready.fold')} isExpanded={may} onExpandedChange={onMay} triggerRef={mayRef}><Rights bot={bot} /></Disclosure>
    </ShortForm>
  );
}
