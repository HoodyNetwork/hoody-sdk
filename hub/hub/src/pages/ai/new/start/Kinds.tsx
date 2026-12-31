// The top of the page "New": an agent or a Bot, each with the one sentence that tells them apart (KindStrip); under it the
// way to the whole difference.
import { SrOnly, TextButton, usePageShortcuts, useStrings } from '@kit';
import { useId, useState } from 'react';
import { KINDS, KindStrip } from './KindStrip';
import type { Kind } from './useKind';
import strings from './start.strings.en.json';
import s from './start.module.css';

export interface KindsProps {
  kind: Kind;
  onChoose: (kind: Kind) => void;
  /** Something of the one that stands there is on its way, or is shown only once. */
  isDisabled?: boolean;
  /** The part of the page the choice changes. */
  panelId: string;
}

export function Kinds({ kind, onChoose, isDisabled = false, panelId }: KindsProps) {
  const t = useStrings(strings);
  const id = useId();
  const [told, setTold] = useState(false);
  usePageShortcuts(KINDS.map((k, i) => ({ key: String(i + 1), label: t(`kind.${k}.key`), run: () => onChoose(k), enabled: !isDisabled })));
  return (
    <div className={s.top}>
      <KindStrip kind={kind} onChoose={onChoose} isDisabled={isDisabled} panelId={panelId} />
      <div className={s.line}>
        <TextButton aria-expanded={told} aria-controls={`${id}-told`} onPress={() => setTold(!told)}>{t('diff')}</TextButton>
      </div>
      <div id={`${id}-told`} hidden={!told}>{told && <Difference />}</div>
    </div>
  );
}

/** The whole difference, in three rows. */
function Difference() {
  const t = useStrings(strings);
  return (
    <table className={s.diff}>
      <thead><tr><td><SrOnly>{t('diff')}</SrOnly></td><th scope="col">{t('kind.agent')}</th><th scope="col">{t('kind.bot')}</th></tr></thead>
      <tbody>
        {(['long', 'who', 'does'] as const).map((row) => (
          <tr key={row}><th scope="row">{t(`diff.${row}`)}</th><td>{t(`diff.${row}.agent`)}</td><td>{t(`diff.${row}.bot`)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
