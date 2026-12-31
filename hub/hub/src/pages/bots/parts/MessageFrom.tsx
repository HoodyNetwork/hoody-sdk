// MessageFrom: where a message came from, beside its writer's name: the app's own small sign, and on it the whole sentence ("Ana wrote
// this in Telegram, in the group Team"): a mouse resting on it, a tap, Enter or Space shows it, and it is the sign's name for a screen
// reader. At the Bot's answer the same sign says what it answers. A door without a sign has its name.
// MessageFrom.term.tsx is the terminal's: words in place of the sign.
import { Icon, InfoTip, useStrings } from '@kit';
import { signOf, type CameFrom } from '../cameFrom';
import strings from '../strings.en.json';
import { doorWord, useFromWords } from './messageFromWords';
import s from './pane.module.css';

export function MessageFrom({ from, answer = false }: { from: readonly CameFrom[]; /** It stands at the Bot's answer to these. */ answer?: boolean }) {
  return <>{from.map((f, i) => <One key={i} from={f} answer={answer} />)}</>;
}

function One({ from, answer }: { from: CameFrom; answer: boolean }) {
  const t = useStrings(strings);
  const says = useFromWords(from, answer);
  const sign = signOf(from);
  return (
    <span className={s.from} data-from={from.door}>
      <InfoTip mark={sign ? <Icon name={sign} size="sm" /> : doorWord(t, from)} name={says} subject={says} text={says} />
    </span>
  );
}
