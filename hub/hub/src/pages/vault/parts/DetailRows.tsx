// The details of an entry (the API's metadata) as rows of a name and a value, with JSON as the second way. The rows and
// the JSON that is saved are one draft, kept by the drawer: a terminal takes a closed fold's fields away, and what was
// typed in them must still be there. Details that rows cannot hold exactly as they are (a number, a list, something
// nested, a text over several lines) open as JSON, so nothing is changed by being looked at.
import { EnvRows, Row, Stack, TextButton, TextField, useFieldLock, useStrings, type EnvRow } from '@kit';
import { detailPairs, pairsProblem, pairsText, type PairsProblem } from '../logic';
import strings from '../strings.en.json';

export type Details = {
  /** The JSON that is saved; empty for none. */
  readonly text: string;
  /** The rows as typed, also those that cannot be saved yet. Not kept up while `asJson`. */
  readonly rows: readonly EnvRow[];
  readonly asJson: boolean;
};

let lastId = 0;
/** Rows of these pairs; without any, one empty row to type in. */
const rowsOf = (pairs: ReadonlyArray<readonly [string, string]>): EnvRow[] => (pairs.length ? pairs : [['', ''] as const]).map(([key, value]) => ({ id: ++lastId, key, value }));

/** A new draft of this JSON: as rows when they can hold it. */
export function detailsOf(text: string): Details {
  const pairs = detailPairs(text);
  return { text, rows: rowsOf(pairs ?? []), asJson: pairs === null };
}

/** What keeps the rows from being saved as they stand. */
export const detailsProblem = (d: Details): PairsProblem | null => (d.asJson ? null : pairsProblem(d.rows));

/** Edit an entry's details. */
export function DetailRows({ value, onChange, help, error }: {
  value: Details;
  onChange: (next: Details) => void;
  help: string;
  error?: string | undefined;
}) {
  const t = useStrings(strings);
  const locked = useFieldLock();
  const { text, rows, asJson } = value;
  const write = (next: readonly EnvRow[]) => onChange({ text: pairsText(next), rows: next, asJson: false });
  const example = [[t('details.eg1.name'), t('details.eg1.value')], [t('details.eg2.name'), t('details.eg2.value')]] as const;
  const exampleText = pairsText(example.map(([key, val]) => ({ key, value: val })));
  const blank = asJson ? !text.trim() : rows.every((r) => !r.key && !r.value);
  // The way back to rows, only while they can hold what is written.
  const canRows = asJson && detailPairs(text) !== null;
  return (
    <Stack gap={2}>
      {asJson ? (
        <TextField
          label={t('details.json')}
          description={help}
          placeholder={exampleText}
          value={text}
          onChange={(v) => onChange({ ...value, text: v })}
          errorMessage={error}
          multiline
          rows={5}
          mono
          autoComplete="off"
          spellCheck="false"
        />
      ) : (
        <EnvRows
          label={t('edit.advanced')}
          labelHidden
          valuesShown
          description={help}
          errorMessage={error}
          rows={rows}
          onEdit={(id, change) => write(rows.map((r) => (r.id === id ? { ...r, ...change } : r)))}
          onRemove={(id) => write(rows.filter((r) => r.id !== id))}
          onAdd={() => write([...rows, ...rowsOf([])])}
          labels={{
            key: (n) => t('details.nameN', { n }),
            value: (n) => t('details.valueN', { n }),
            remove: (n) => t('details.removeN', { n }),
            keyHint: example[0][0],
            valueHint: example[0][1],
            add: t('details.add'),
          }}
        />
      )}
      <Row gap={3} wrap>
        {blank && <TextButton isDisabled={locked} onPress={() => (asJson ? onChange({ ...value, text: exampleText }) : write(rowsOf(example)))}>{t('details.example')}</TextButton>}
        {!asJson && <TextButton isDisabled={locked || detailsProblem(value) !== null} onPress={() => onChange({ ...value, asJson: true })}>{t('details.asJson')}</TextButton>}
        {canRows && <TextButton isDisabled={locked} onPress={() => onChange(detailsOf(text))}>{t('details.asRows')}</TextButton>}
      </Row>
    </Stack>
  );
}
