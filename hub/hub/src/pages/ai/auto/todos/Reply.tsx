// The answer to what a TODO asks the person: one box, on its card in the list and in the opened TODO. Both write the same kept
// text (answer.ts), so a text begun on the card stands in the opened TODO too.
import { Button, Outcome, Row, StatusLine, TextField, useStrings } from '@kit';
import strings from '../cards.strings.en.json';
import s from '../cards.module.css';
import { useKept, useView } from '../kept';
import { refreshTodos } from './Actions';
import { ANSWER_MAX, createAnswerStore, type AnswerStore } from './answer';
import { useNamedRealm } from './data';
import type { TodoRow } from './logic';

export function Reply({ row, lead }: { row: TodoRow; lead: boolean }) {
  const t = useStrings(strings);
  const shown = useNamedRealm();
  // Per question: words for an earlier one, or a lost send of them, never stand under the next.
  const store = useKept<AnswerStore>(`answer\n${shown ?? ''}\n${row.key}\n${row.question}`,(ctx) => createAnswerStore({ id: row.id, realm: shown ?? row.realm, question: row.question ?? '', ctx, done: refreshTodos }));
  const v = useView(store);
  const empty = v.text.trim() === '';
  return (
    <div className={s.reply}>
      <TextField aria-label={t('todo.your')} placeholder={t('todo.example')} description={t('todo.effect')} value={v.text} onChange={store.write} multiline rows={2} maxLength={ANSWER_MAX} isDisabled={v.phase === 'sending'} />
      {v.phase === 'unsure' && <Outcome variant="block" outcome="pending" title={t('todo.unsure')} error={v.refusal?.error} onCheck={refreshTodos} />}
      {v.phase === 'refused' && <Outcome variant="block" outcome="failed" title={t('todo.refused')} error={v.refusal?.error} />}
      <Row wrap>
        <Button variant={lead ? 'primary' : 'secondary'} isDisabled={empty || v.phase === 'sending'} onPress={() => void store.send()}>{v.phase === 'unsure' ? t('todo.again') : t('todo.send')}</Button>
      </Row>
      <StatusLine>{v.phase === 'sending' ? t('todo.sending') : ''}</StatusLine>
    </div>
  );
}
