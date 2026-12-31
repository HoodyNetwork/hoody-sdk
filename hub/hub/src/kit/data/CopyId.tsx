// The id of the thing a page is about, small and quiet under its name: its first and last four characters, and one press
// anywhere on it copies the whole. IdChip (Ids.tsx) is the same id as a value in a list of facts, with a copy button of its own.
import { cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Icon } from '../icons';
import { Tooltip } from '../overlays/Popover';
import copyStrings from '../overlays/copyEntry.strings.en.json';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { CopyStatus, useCopy } from './Ids';
import { maskId } from './Ids.pure';
import idStrings from './Ids.strings.en.json';
import s from './CopyId.module.css';

export interface CopyIdProps {
  /** The full id; it is shown masked and copied whole. */
  id: string;
  /** Which id it is: its name for a screen reader and in the tooltip, whose second line says what it is for. */
  kind: 'computerId';
}

export function CopyId({ id, kind }: CopyIdProps) {
  const t = useStrings(kitStrings);
  const ti = useStrings(idStrings);
  const tc = useStrings(copyStrings);
  const label = tc(kind);
  const [state, copy] = useCopy();
  const shown = maskId(id);
  return (
    <span className={s.root}>
      <Tooltip content={label} lines={[tc('idTip')]} placement="bottom">
        <TextButton look="name" literal className={s.press ?? ''} aria-label={ti('copy.value', { label: `${label} ${shown}` })} onPress={() => copy(id)}>
          <span className={s.words}>
            <span className={cx(s.id, state !== 'idle' && s.away)} translate="no">{shown}</span>
            <span className={cx(s.said, state === 'idle' && s.away)} aria-hidden="true">{state === 'failed' ? ti('copy.failedShort') : t('action.copied')}</span>
          </span>
          <Icon name={state === 'copied' ? 'check' : state === 'failed' ? 'warn' : 'copy'} size="sm" />
        </TextButton>
      </Tooltip>
      <CopyStatus state={state} />
    </span>
  );
}
