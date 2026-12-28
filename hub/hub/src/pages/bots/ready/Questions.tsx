// The questions of a ready-made Bot in its Add drawer: each with an example or with its usual answers to press (asks.ts).
// The needed ones come first; the rest stand in a group of their own that says they can wait.
import { Button, ComputerPicker, FormSection, PanelHint, PickerField, RadioGroup, Row, RowNote, Stack, TextField, followPageLink, useGo, usePageLink, useStrings, type ComputerChoice, type Option, type PickerAdd } from '@kit';
import type { ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import pageStrings from '../strings.en.json';
import { LONGEST, OTHER, alone, computerPart, helpFor, nearLongest, questionText, sources, zoneLine, type AllSaid, type Around, type Said } from './asks';
import type { ReadyBot } from './catalogue';
import strings from './Ready.strings.en.json';

export interface QuestionsProps {
  bot: ReadyBot;
  said: AllSaid;
  onSaid: (question: string, next: Said) => void;
  around: Around;
  /** The computers a Bot can use now, as the picker shows them, and the others, each with its reason. */
  rows: readonly ComputerChoice[];
  offRows: readonly ComputerChoice[];
  /** "New computer" for the folder of that question (AddDrawer draws its form beside the drawer). */
  addFor: (question: string) => PickerAdd | undefined;
  /** Said under that computer while the new one starts. */
  waits: string | undefined;
  /** By question, and by computerPart for the computer of a folder. */
  errors: Readonly<Record<string, string>>;
  /** What the focus goes to when that part needs the person. */
  onPart: (part: string, el: HTMLElement | null) => void;
}

export function Questions({ bot, said, onSaid, around, rows, offRows, addFor, waits, errors, onPart }: QuestionsProps) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  const go = useGo();
  const toComputers = usePageLink('computers');
  const field = (q: ReadyBot['ask'][number]): ReactNode => {
    const help = helpFor(bot.slug, q.id);
    const own = said[q.id] ?? { text: '' };
    const label = questionText(t, bot.slug, q);
    const box = (name: string, example: string | undefined) => {
      // Nothing is cut while it is typed: from 400 characters on the box counts instead of showing its example.
      const used = nearLongest(t, bot, q.id, said, around);
      const props = {
        label: name, description: used === undefined ? example : t('add.used', { used, most: LONGEST }), value: own.text, isRequired: q.required, errorMessage: errors[q.id],
        onChange: (text: string) => onSaid(q.id, { ...own, text }),
      };
      return help?.long
        ? <TextField key={q.id} {...props} multiline rows={4} inputRef={(el) => onPart(q.id, el)} />
        : <TextField key={q.id} {...props} inputRef={(el) => onPart(q.id, el)} />;
    };
    const example = help ? help.example && t(help.example) : q.type === 'url' ? t('add.urlHint') : undefined;
    if (help?.choices) {
      const words = own.pick === OTHER;
      const options: Option[] = help.choices.map((key) => ({ value: key, label: t(key) }));
      if (help.other !== false) options.push({ value: OTHER, label: t('add.other'), reveal: box(t('add.other.label'), example) });
      return (
        <div key={q.id} tabIndex={-1} ref={words ? undefined : (el) => onPart(q.id, el)}>
          <RadioGroup
            label={label}
            description={zoneLine(t, help, own, said, around.zone)}
            errorMessage={words ? undefined : errors[q.id]}
            variant="cards"
            columns={2}
            orientation="vertical"
            isRequired={q.required}
            options={options}
            value={own.pick}
            onChange={(pick) => onSaid(q.id, { ...own, pick: pick === OTHER ? OTHER : help.choices?.find((key) => key === pick) })}
          />
        </div>
      );
    }
    if (help?.folder) {
      const part = computerPart(q.id);
      const from = sources(own, around);
      const add = addFor(q.id);
      const choices = [...rows.filter((c) => from.ids.includes(c.id)), ...offRows];
      return (
        <Stack key={q.id} gap={4}>
          {alone(bot, around) && (
            <Stack gap={2}>
              <PanelHint icon="computer">{t('ask.source.alone')}</PanelHint>
              {waits ? <RowNote>{waits}</RowNote> : toComputers && <Row><Button size="sm" onPress={() => (add ? add.onPress() : toComputers.kind === 'hub' ? go(computerLinks.create) : followPageLink(toComputers, go))}>{ts('list.noComputer.action')}</Button></Row>}
            </Stack>
          )}
          {choices.length > 0 && (
            <div tabIndex={-1} ref={(el) => onPart(part, el)}>
              <PickerField label={t('ask.source.computer')} description={waits} errorMessage={errors[part]}>
                <ComputerPicker label={t('ask.source.computer')} computers={choices} value={from.picked} add={add} onChange={(computer) => onSaid(q.id, { ...own, computer })} />
              </PickerField>
            </div>
          )}
          {box(t('ask.source.folder'), t('ask.source.folder.eg'))}
          <RowNote>{zoneLine(t, help, own, said, around.zone)}</RowNote>
        </Stack>
      );
    }
    return box(label, example);
  };
  const needed = bot.ask.filter((q) => q.required);
  const free = bot.ask.filter((q) => !q.required);
  return (
    <>
      {needed.length > 0 && <FormSection title={t('add.group.questions')}>{needed.map(field)}</FormSection>}
      {free.length > 0 && <FormSection title={t('add.group.optional')} description={t('add.later')}>{free.map(field)}</FormSection>}
    </>
  );
}
