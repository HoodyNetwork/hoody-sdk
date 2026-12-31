import { useState } from 'react';
import { ConfirmDialog, Fieldset, ChoiceCards, Drawing, useFieldLock, useStrings } from '@kit';
import strings from '../../ready/HowFree.strings.en.json';
import { artFreeAll, artFreeBuild, artFreeTools } from './freedomArt';

type Freedom = 'own_tools' | 'build' | 'no_limits';

export interface HowFreeProps {
  value: Freedom;
  onChange: (value: Freedom) => void;
  botName: string;
  confirmed: boolean;
  needs?: string;
  madeBy?: string;
  isDisabled?: boolean;
}

/** Only for an Agent that accepts a freedom level. Automatic approval is a separate setting. */
export function HowFree({ value, onChange, botName, confirmed, needs, madeBy, isDisabled }: HowFreeProps) {
  const t = useStrings(strings);
  const locked = useFieldLock(isDisabled);
  const [pending, setPending] = useState<Pick<HowFreeProps, 'value' | 'botName' | 'madeBy' | 'needs'> | null>(null);
  const open = pending !== null && !locked && !confirmed && pending.value === value &&
    pending.botName === botName && pending.madeBy === madeBy && pending.needs === needs;
  if (pending && !open) setPending(null);

  function choose(next: Freedom) {
    if (locked) return;
    if (next === 'no_limits' && !confirmed) setPending({ value, botName, needs, madeBy });
    else onChange(next);
  }

  return (
    <>
      <Fieldset label={t('title')} description={t('note')}>
        <ChoiceCards<Freedom> label={t('title')} value={value} onChange={choose} isDisabled={locked} options={[
          { value: 'own_tools', name: t('tools'), line: t('tools.line'), cue: <Drawing art={artFreeTools} grain={1} /> },
          { value: 'build', name: t('build'), line: t('build.line'), cue: <Drawing art={artFreeBuild} grain={1} /> },
          { value: 'no_limits', name: t('all'), line: t('all.line'), cue: <Drawing art={artFreeAll} grain={1} /> },
        ]} />
      </Fieldset>
      <ConfirmDialog
        sign="shield"
        overlayId="bots-no-limits"
        isOpen={open}
        onOpenChange={(show) => { if (!show) setPending(null); }}
        title={t('confirm.title', { name: botName })}
        body={t('confirm.body')}
        consequences={[madeBy, needs].filter((line): line is string => Boolean(line))}
        confirmLabel={t('confirm.yes')}
        cancelLabel={t('cancel')}
        onConfirm={() => {
          if (!open) return;
          setPending(null);
          onChange('no_limits');
        }}
      />
    </>
  );
}
