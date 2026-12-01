// A custom code in the terminal: the same check, create and refusal rules as CodeForm.tsx (useCodeForm, shared). The field's
// own label is the row's label ("a label element pointed at the field" has no meaning in cells); the field is sized for
// a code, with the code's shape rule as its help until the check answers (Available in the positive colour), and Create
// on the row under it. Enter in the field presses Create when Create may be pressed. Create is off, with its reason,
// while the field is empty, while a create may have gone through (core's held banner says to check it first; the hold
// lock would refuse a second one anyway) and while the field holds the code a create was just refused for. While a
// create is held the check's line steps aside: its "Available" is older than what may have happened.
import { Button, ErrorDetails, TextField, useErrorInfo } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './CodeForm';
import { ERROR_WORDS, useCodeForm } from './useCodeForm';

export const CodeForm: typeof Web.CodeForm = ({ t, create, onNote, onGone }) => {
  // As on the web: a code made empties the field (while it still holds the sent draft) and turns Create off under the
  // focus, which a terminal then drops to nowhere (term/prim/focus.ts); the focus goes back to the field.
  const { field, onChange, code, gone, words, info, refusedK, refusedNow, input, press } = useCodeForm({ create, onNote, onGone, useInfo: useErrorInfo });
  if (gone) return <Text colour="muted">{t('codes.unavailable')}</Text>;
  const held = create.held.length > 0;
  const shown = held ? null : words;
  const said = shown ? t(shown.k) : undefined;
  // A create refused for a reason about the code itself: said again under the field, where the person corrects it (the
  // page note sits above the whole card, rows away from the field in a terminal).
  const fieldRefusal = refusedK ? t(refusedK) : undefined;
  const why = !code ? t('create.empty') : held ? t('create.held') : refusedNow ? t('create.refused') : undefined;
  const canPress = why === undefined && !create.running;
  const help = shown ? (
    shown.k === 'check.available' ? <Text colour="ok">{said}</Text> : said
  ) : (
    t('tip.codeShape')
  );
  return (
    <Box dir="column" shrink={0}>
      <TextField
        label={t('create.label')}
        inputRef={input}
        value={field}
        onChange={onChange}
        mono
        width="sm"
        placeholder={t('create.placeholder')}
        maxLength={64}
        autoComplete="off"
        spellCheck="false"
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !canPress) return;
          e.preventDefault();
          void press();
        }}
        errorMessage={fieldRefusal ?? (shown && ERROR_WORDS.has(shown.k) ? said : undefined)}
        description={fieldRefusal === undefined && !(shown && ERROR_WORDS.has(shown.k)) ? help : undefined}
      />
      <Box dir="row" gap={1} shrink={0}>
        <Button variant="secondary" busy={create.running} isDisabled={why !== undefined} disabledReason={why} onPress={() => void press()}>
          {t('create.action')}
        </Button>
      </Box>
      {shown?.k === 'check.failed' && <ErrorDetails error={info} mode="button" />}
    </Box>
  );
};
