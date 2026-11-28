// A custom code: the check, create and refusal rules are useCodeForm's (shared with CodeForm.term.tsx). The code's
// shape rule is the InfoTip after Create (the visible explainer is one line). The form is the wallet's next blank
// ticket: the field written on its line, Create and the tip in the stub behind the tear line, which is why Create is
// not the field's own action.
import { Button, CutFrame, ErrorDetails, InfoTip, Row, TextField, useErrorInfo } from '@kit';
import type { Say, Write } from '../data';
import s from './parts.module.css';
import type { T } from './types';
import { ERROR_WORDS, useCodeForm } from './useCodeForm';

export function CodeForm({ t, create, onNote, onGone }: { t: T; create: Write<{ code: string }>; onNote: Say; onGone: () => void }) {
  const { field, onChange, code, gone, words, info, input, press } = useCodeForm({ create, onNote, onGone, useInfo: useErrorInfo });
  if (gone) return <p className={`${s.p} ${s.muted} ${s.small}`}>{t('codes.unavailable')}</p>;
  const said = words ? t(words.k) : undefined;
  return (
    <CutFrame
      ticket={{ kind: 'blank' }}
      footer={
        <Row gap={2} justify="center" wrap>
          <Button variant="secondary" busy={create.running} isDisabled={!code} onPress={() => void press()}>
            {t('create.action')}
          </Button>
          <InfoTip text={t('tip.codeShape')} subject={t('tip.codeShape.subject')} />
        </Row>
      }
    >
      <TextField
        appearance="line"
        label={t('create.label')}
        inputRef={input}
        value={field}
        onChange={onChange}
        mono
        maxLength={64}
        autoComplete="off"
        spellCheck="false"
        reserveError
        errorMessage={words && ERROR_WORDS.has(words.k) ? said : undefined}
        description={words && !ERROR_WORDS.has(words.k) ? said : undefined}
      />
      {words?.k === 'check.failed' && <ErrorDetails error={info} mode="button" />}
    </CutFrame>
  );
}
