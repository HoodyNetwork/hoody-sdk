// The same draft, availability check and field-level refusal rules as the terminal,
// with the kit's field action keeping the input, Create and any response aligned.
import { ErrorDetails, Row, RowNote, StatusPill, TextField, useErrorInfo } from '@kit';
import type { Say, Write } from '../data';
import type { T } from './types';
import { ERROR_WORDS, useCodeForm } from './useCodeForm';

export function CodeForm({ t, create, onNote, onGone }: { t: T; create: Write<{ code: string }>; onNote: Say; onGone: () => void }) {
  const { field, onChange, code, gone, words, info, refusedK, input, press } = useCodeForm({ create, onNote, onGone, useInfo: useErrorInfo });
  if (gone) return <RowNote>{t('codes.unavailable')}</RowNote>;
  const fieldRefusal = refusedK ? t(refusedK) : undefined;
  const said = words ? t(words.k) : undefined;
  const checkFailed = !fieldRefusal && words?.k === 'check.failed';
  const errorText = fieldRefusal ?? (!checkFailed && words && ERROR_WORDS.has(words.k) ? said : undefined);
  const description = checkFailed ? (
    <Row gap={2} align="center" wrap>
      <StatusPill plain tone="danger">{said}</StatusPill>
      <ErrorDetails error={info} mode="button" />
    </Row>
  ) : errorText ? undefined : words ? said : t('tip.codeShape');

  return (
    <TextField
      label={t('create.label')}
      placeholder={t('create.placeholder')}
      action={{ id: 'create', label: t('create.action'), busy: create.running, disabledReason: !code ? t('create.empty') : undefined, onPress: () => void press() }}
      inputRef={input}
      value={field}
      onChange={onChange}
      mono
      maxLength={64}
      autoComplete="off"
      spellCheck="false"
      isInvalid={Boolean(errorText) || checkFailed}
      errorMessage={errorText}
      description={description}
    />
  );
}
