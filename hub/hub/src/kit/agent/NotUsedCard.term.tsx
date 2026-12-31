// NotUsedCard.term: the terminal's card for words typed for a question that was already answered (the web's rules, NotUsedCard.tsx):
// it says so, keeps the words in a read-only box to read or select, and has Close and no Send.
import { useEffect, useMemo, useRef } from 'react';
import type * as Web from './NotUsedCard';
import { Box } from '@term/prim';
import { mergeRefs, useFocusable, useFocusControl, useKeyScope, useSem, type Key } from '@term/kit';
import { addWaitingCard, messageBox } from './waitingCard.pure';
import { Button } from '../controls/Button';
import { TextField } from '../forms/fields';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { clean, scrubSecrets } from './code';
import { CardBody, CardHead } from './GateCard';
import { keysGoOn } from './GateCard.term';
import { Prose } from './Reply';
import strings from './Conversation.strings.en.json';

export type { NotUsedCardProps } from './NotUsedCard';

/** A printed key at the card itself does nothing, here or on the page: it was still meant for the question. */
const printed = (k: Key): boolean => !k.ctrl && !k.meta && [...(k.name || k.sequence)].length === 1;

/** Terminal NotUsedCard — keep words typed for a question that no longer takes an answer. */
export const NotUsedCard: typeof Web.NotUsedCard = ({ typed, typing, onClose }) => {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const fc = useFocusControl();
  const { scope, hasKeys } = useKeyScope();
  // The card itself: a place for the keyboard that is no Tab stop and presses nothing.
  const self = useFocusable({ tabStop: false, onKey: printed });
  useEffect(() => addWaitingCard(() => fc.active() && fc.containsFocus(self.ref.current)), [fc, self.ref]);
  const semRef = useSem({ name: t('agent.d.notUsed') }, { role: 'region', focus: self });
  const boxRef = useMemo(() => mergeRefs(self.ref, semRef), [self.ref, semRef]);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    // The question it stands for had the keyboard: it comes here, not to the message box.
    if (keysGoOn(fc, hasKeys, () => messageBox(scope, self.ref.current))) { self.focus(); return; } // @guard:typing
    if (!typing && !fc.fieldInUse()) self.focus(); // @guard:typing
  }, [typing, fc, self, scope, hasKeys]);
  return (
    <Box dir="column" border borderColour={self.focused ? 'focus' : 'lineStrong'} padX={1} shrink={0} boxRef={boxRef}>
      <CardHead>{t('agent.d.notUsed')}</CardHead>
      <CardBody>
        {typed.map((x) => (
          <Box key={x.n ?? 0} dir="column" shrink={0}>
            <Prose text={(x.n ? `${x.n}. ` : '') + clean(scrubSecrets(x.question), 4000).text} />
            <TextField label={x.n ? t('agent.somethingElseFieldN', { n: x.n }) : t('agent.somethingElseField')} multiline rows={2} isReadOnly value={x.text} />
          </Box>
        ))}
      </CardBody>
      <Box dir="row" shrink={0}><Button onPress={onClose}>{kt('action.close')}</Button></Box>
    </Box>
  );
};
