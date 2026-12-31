// The AI of a new task: the Hub's one model list (kit/pick ModelField), with the thinking level beside the model and the sign-in or the
// key of a provider one press behind it. Under it: that each run costs something of the person's own, and an AI that can't run here.
import { providers } from '@core';
import { ModelInstead, RowNote, useStrings } from '@kit';
import { ModelField } from '@kit/pick';
import { useState } from 'react';
import strings from '../strings.en.json';
import type { NewForm } from './newForm';
import s from './Window.module.css';

const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
const RULES = providers.rulesFor('default', { plans: true });

export function AiField({ f, locked }: { f: NewForm; locked: boolean }) {
  const t = useStrings(strings);
  const { ai } = f;
  const [begin, setBegin] = useState<{ readonly spec: string } | null>(null);
  const { instead } = ai;
  const list = (open: boolean) => { if (open) ai.look(); ai.setOpen(open); };
  return (
    <div className={s.field}>
      <span className={s.label} aria-hidden="true">{t('nw.ai')}</span>
      <ModelField
        label={t('nw.ai')}
        value={ai.value.spec}
        name={ai.name}
        level={ai.value.thinking}
        levels={LEVELS}
        catalogue={ai.catalogue}
        computer={ai.computer}
        rules={RULES}
        purpose="default"
        defaultSpec={providers.FREE}
        isDisabled={locked}
        isOpen={ai.isOpen}
        begin={begin}
        onOpenChange={list}
        onPick={(c, level) => { if (c.kind === 'model') ai.set({ spec: c.spec, thinking: level }); }}
      />
      {instead && ai.computer ? (
        <RowNote><ModelInstead of={{ model: instead.name, computer: ai.computer.name, free: providers.FREE_NAME, why: instead.why, onPress: () => { if (instead.why === 'out') setBegin({ spec: instead.spec }); else list(true); } }} /></RowNote>
      ) : ai.own && !f.begun ? <RowNote>{t('nw.uses')}</RowNote> : null /* what each run costs stands among the steps too, once something is written */}
    </div>
  );
}
