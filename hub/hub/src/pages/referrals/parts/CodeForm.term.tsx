// A custom code in the terminal: the same check, create and refusal rules as CodeForm.tsx (useCodeForm, shared). The field's
// own label is the row's label ("a label element pointed at the field" has no meaning in cells), then Create and the
// code shape tip on a row under it.
import { Button, ErrorDetails, InfoTip, TextField, useErrorInfo } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './CodeForm';
import { ERROR_WORDS, useCodeForm } from './useCodeForm';

export const CodeForm: typeof Web.CodeForm = ({ t, create, onNote, onGone }) => {
  // As on the web: a code made empties the field (while it still holds the sent draft) and turns Create off under the
  // focus, which a terminal then drops to nowhere (term/prim/focus.ts); the focus goes back to the field.
  const { field, onChange, code, gone, words, info, refusedK, input, press } = useCodeForm({ create, onNote, onGone, useInfo: useErrorInfo });
  if (gone) return <Text colour="muted">{t('codes.unavailable')}</Text>;
  const said = words ? t(words.k) : undefined;
  // A create refused for a reason about the code itself: said again under the field, where the person corrects it (the
  // page note sits above the whole card, rows away from the field in a terminal).
  const fieldRefusal = refusedK ? t(refusedK) : undefined;
  return (
    <Box dir="column" shrink={0}>
      <TextField
        label={t('create.label')}
        inputRef={input}
        value={field}
        onChange={onChange}
        mono
        maxLength={64}
        autoComplete="off"
        spellCheck="false"
        reserveError
        errorMessage={fieldRefusal ?? (words && ERROR_WORDS.has(words.k) ? said : undefined)}
        description={fieldRefusal === undefined && words && !ERROR_WORDS.has(words.k) ? said : undefined}
      />
      <Box dir="row" gap={1} shrink={0}>
        <Button variant="secondary" busy={create.running} isDisabled={!code} onPress={() => void press()}>
          {t('create.action')}
        </Button>
        <InfoTip text={t('tip.codeShape')} subject={t('tip.codeShape.subject')} />
      </Box>
      {words?.k === 'check.failed' && <ErrorDetails error={info} mode="button" />}
    </Box>
  );
};
